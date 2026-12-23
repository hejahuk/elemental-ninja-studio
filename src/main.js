/**
 * ============================================================================
 * ELEMENTAL NINJA STUDIO — MAIN APPLICATION ENTRYPOINT (v2)
 * ----------------------------------------------------------------------------
 * Wires MediaPipe HandLandmarker (2 hands) + FaceLandmarker (iris + blink +
 * mouth + temples), 6 per-hand elemental VFX, 7 Dojutsu eye styles + Dual-Eye
 * Sync + Amaterasu blink, Elemental Fusions, Shadow Clone POOF, Swipe-to-Launch
 * Projectiles, Mouth-Open Fire Breath, Jutsu Chain Banner, Chakra Color Themes,
 * Background Modes (Webcam / Dark Studio / Green Screen), 3s Timer Snapshot,
 * .webm Video Recorder, Procedural Web Audio, and clamped-dt render loop.
 * ============================================================================
 */

import {
  MEDIAPIPE_CONFIG,
  QUALITY_PRESETS,
  GESTURE_TO_EFFECT,
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  CHAKRA_THEMES,
  BACKGROUND_MODES,
  EYE_STYLES,
} from "./config.js";
import { getCoverTransform, mapLandmarkToCanvas } from "./mapping.js";
import { computePalmMetrics, classifyHandGesture } from "./gestures.js";
import {
  createHandSlot,
  assignHandsToSlots,
  updateHandSlotTracking,
  updateHandSlotGesture,
  updateHandSlotEffects,
  evaluateTwoHandCombos,
  createJutsuChainTracker,
} from "./hands.js";
import {
  createFaceState,
  updateFaceFromLandmarks,
  checkHandEyeProximity,
  resolveCoveredEyes,
} from "./face.js";
import { createSoundEngine } from "./audio.js";
import { drawDebugOverlay } from "./debug.js";
import { DEMO_SCENES, createDemoProvider } from "./demo.js";
import { createVideoRecorder } from "./recorder.js";
import { EFFECTS } from "./effects/index.js";
import { loadSettings, saveSettings, clearSettings } from "./storage.js";
import {
  getDomRefs,
  createUIController,
  captureSnapshotPng,
  drawCompositeFrame,
} from "./ui.js";

/* ============================================================================
   1. STATE INITIALIZATION & PERSISTED PREFERENCES
   ============================================================================ */
const dom = getDomRefs();
const ui = createUIController(dom);
const ctx = dom.canvas.getContext("2d", { alpha: true });
const soundEngine = createSoundEngine();
const jutsuTracker = createJutsuChainTracker({ windowSec: 2.5 });
const recorder = createVideoRecorder({ maxSeconds: 15, fps: 30 });

const initialPrefs = loadSettings(DEFAULT_SETTINGS, STORAGE_KEY);
const DEMO_SCENE_MAP = new Map(DEMO_SCENES.map((s) => [s.id, s]));

const EYE_STYLE_LABELS = {
  mangekyo: EYE_STYLES?.mangekyo?.label || "Itachi Mangekyō",
  sharingan: EYE_STYLES?.sharingan?.label || "Classic Sharingan",
  rinnegan: EYE_STYLES?.rinnegan?.label || "Rinnegan",
  byakugan: EYE_STYLES?.byakugan?.label || "Byakugan",
  sage: EYE_STYLES?.sage?.label || "Sage Mode",
  six_paths: EYE_STYLES?.six_paths?.label || "Six Paths",
  dual_split: EYE_STYLES?.dual_split?.label || "Dual Split",
};

const EYE_SHORTCUT_KEYS = ["mangekyo", "sharingan", "rinnegan", "byakugan", "sage", "six_paths"];
const THEME_ORDER = ["classic", "amaterasu", "cyber", "golden", "crimson"];
const BG_ORDER = ["webcam", "dark", "greenscreen"];

const BG_LABELS = {
  webcam: BACKGROUND_MODES?.webcam?.label || "Webcam",
  dark: BACKGROUND_MODES?.dark?.label || "Dark Studio",
  greenscreen: BACKGROUND_MODES?.greenscreen?.label || "Green Screen",
};

const app = {
  isRunning: false,
  isStarting: false,
  isDemo: false,
  demoScene: "showcase",
  demoProvider: null,
  demoStartTime: 0,

  mirror: initialPrefs.mirror,
  showDebug: false,
  qualityKey: initialPrefs.quality || initialPrefs.qualityKey || "medium",
  viewWidth: window.innerWidth,
  viewHeight: window.innerHeight,
  dpr: Math.min(window.devicePixelRatio || 1, 2),

  settings: {
    eyeStyle: initialPrefs.eyeStyle,
    eyeLockMode: initialPrefs.eyeLockMode,
    eyeRevealSeconds: initialPrefs.eyeRevealSeconds,
    rasenganSensitivity: initialPrefs.rasenganSensitivity,
    eyeTriggerDistance: initialPrefs.eyeTriggerDistance,
    chakraTheme: initialPrefs.chakraTheme || "classic",
    backgroundMode: initialPrefs.backgroundMode || "webcam",
    dualEyeMode: Boolean(initialPrefs.dualEyeMode),
    projectilesEnabled: initialPrefs.projectilesEnabled !== false,
    fireBreathEnabled: initialPrefs.fireBreathEnabled !== false,
    amaterasuEnabled: initialPrefs.amaterasuEnabled !== false,
  },

  stream: null,
  handLandmarker: null,
  faceLandmarker: null,
  lastVideoTime: -1,
  lastHandTs: 0,
  lastFaceTs: 0,
  videoFrameIndex: 0,

  // Two completely independent persistent hand tracker slots
  handSlots: [createHandSlot(0, EFFECTS), createHandSlot(1, EFFECTS)],
  faceState: createFaceState(),
  odamaActive: false,
  activeCombos: null,
  cameraShake: 0,

  fpsFrames: 0,
  fpsAccumSec: 0,
  lastFrameTime: 0,
  elapsedTime: 0,
};

function getActiveTheme() {
  return CHAKRA_THEMES[app.settings.chakraTheme] || CHAKRA_THEMES.classic;
}

function persistCurrentSettings() {
  saveSettings(
    {
      mirror: app.mirror,
      quality: app.qualityKey,
      eyeStyle: app.settings.eyeStyle,
      eyeLockMode: app.settings.eyeLockMode,
      eyeRevealSeconds: app.settings.eyeRevealSeconds,
      rasenganSensitivity: app.settings.rasenganSensitivity,
      eyeTriggerDistance: app.settings.eyeTriggerDistance,
      chakraTheme: app.settings.chakraTheme,
      backgroundMode: app.settings.backgroundMode,
      dualEyeMode: app.settings.dualEyeMode,
      projectilesEnabled: app.settings.projectilesEnabled,
      fireBreathEnabled: app.settings.fireBreathEnabled,
      amaterasuEnabled: app.settings.amaterasuEnabled,
    },
    STORAGE_KEY
  );
}

function syncUI() {
  ui.syncSettingsUI({
    mirror: app.mirror,
    soundEnabled: soundEngine.isEnabled(),
    showDebug: app.showDebug,
    qualityKey: app.qualityKey,
    settings: app.settings,
  });
}

function refreshStatusPill() {
  ui.updateStatusPill({
    handSlots: app.handSlots,
    eyeSummary: EFFECTS.eye.getStatusSummary(app.settings.eyeStyle),
    odamaActive: app.odamaActive,
    eyeStyle: app.settings.eyeStyle,
    effects: EFFECTS,
  });
}

function resetTrackingAndEffects() {
  app.odamaActive = false;
  app.activeCombos = null;
  app.cameraShake = 0;
  for (const slot of app.handSlots) {
    slot.reset();
  }
  app.faceState.reset();
  EFFECTS.eye.reset();
  EFFECTS.steam.reset();
  EFFECTS.combos.reset();
  EFFECTS.projectiles.reset();
  EFFECTS.fireBreath.reset();
  jutsuTracker.reset();
  soundEngine.updateContinuous(app.elapsedTime, {
    fire: 0,
    water: 0,
    rasengan: 0,
    odama: 0,
    lightning: 0,
    wind: 0,
    fist: 0,
    fireBreath: 0,
    fusion: 0,
  });
}

/* ============================================================================
   2. DPR-AWARE CANVAS SIZING
   ============================================================================ */
function resizeCanvas() {
  app.viewWidth = window.innerWidth;
  app.viewHeight = window.innerHeight;
  app.dpr = Math.min(window.devicePixelRatio || 1, 2);

  dom.canvas.width = Math.round(app.viewWidth * app.dpr);
  dom.canvas.height = Math.round(app.viewHeight * app.dpr);
  dom.canvas.style.width = `${app.viewWidth}px`;
  dom.canvas.style.height = `${app.viewHeight}px`;

  ctx.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

/* ============================================================================
   3. MEDIAPIPE TASKS VISION LOADER (GPU -> CPU FALLBACK)
   ============================================================================ */
async function createTaskWithFallback(TaskClass, visionFileset, modelUrls, extraOptions) {
  let lastErr = null;
  for (const modelUrl of modelUrls) {
    for (const delegate of ["GPU", "CPU"]) {
      try {
        return await TaskClass.createFromOptions(visionFileset, {
          baseOptions: {
            modelAssetPath: modelUrl,
            delegate,
          },
          runningMode: "VIDEO",
          ...extraOptions,
        });
      } catch (err) {
        lastErr = err;
        console.warn(`${TaskClass.name} init failed (${delegate}, ${modelUrl}):`, err);
      }
    }
  }
  throw lastErr || new Error("TASK_INIT_FAILED");
}

async function ensureLandmarkers() {
  if (app.handLandmarker && app.faceLandmarker) return;

  ui.showLoadingScreen(
    "Loading dual-hand & face AI…",
    `Fetching @mediapipe/tasks-vision v${MEDIAPIPE_CONFIG.version}`
  );

  let visionModule;
  try {
    visionModule = await import(MEDIAPIPE_CONFIG.moduleUrl);
  } catch (err) {
    const error = new Error("MODEL_IMPORT_FAILED");
    error.cause = err;
    throw error;
  }

  const { FilesetResolver, HandLandmarker, FaceLandmarker } = visionModule;

  let visionFileset;
  try {
    visionFileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_CONFIG.wasmPath);
  } catch {
    visionFileset = await FilesetResolver.forVisionTasks();
  }

  try {
    ui.showLoadingScreen(
      "Initializing Hand & Face Landmarkers…",
      "Configuring 2-hand tracking + 478-point iris, blink & mouth tracking"
    );

    const [handTask, faceTask] = await Promise.all([
      app.handLandmarker ||
        createTaskWithFallback(HandLandmarker, visionFileset, MEDIAPIPE_CONFIG.handModelUrls, {
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
      app.faceLandmarker ||
        createTaskWithFallback(FaceLandmarker, visionFileset, MEDIAPIPE_CONFIG.faceModelUrls, {
          numFaces: 1,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }),
    ]);

    app.handLandmarker = handTask;
    app.faceLandmarker = faceTask;
  } catch (err) {
    const error = new Error("MODEL_LOAD_FAILED");
    error.cause = err;
    throw error;
  }
}

/* ============================================================================
   4. WEBCAM & INTERACTIVE DEMO LIFECYCLE
   ============================================================================ */
function stopCameraTracksOnly() {
  if (app.stream) {
    for (const track of app.stream.getTracks()) track.stop();
    app.stream = null;
  }
  dom.video.srcObject = null;
  dom.video.classList.remove("is-live");
}

function handleStartError(err) {
  const name = err?.name || "";
  const msg = err?.message || "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    ui.showFriendlyError({
      badge: "Permission Denied",
      title: "Camera permission was blocked",
      message:
        "Elemental Ninja Studio needs front webcam access to track both hands, eyes, and mouth in real time.",
      tipsHtml:
        "1. Click the <strong>camera / lock icon</strong> in your browser address bar.<br />" +
        "2. Set Camera permission to <strong>Allow</strong>.<br />" +
        "3. Click <strong>Try Again</strong>, or try the built-in <strong>Interactive Demo</strong>.",
    });
  } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    ui.showFriendlyError({
      badge: "No Camera Found",
      title: "No webcam was detected",
      message: "We couldn't find a connected front-facing webcam on this device.",
      tipsHtml:
        "Connect a webcam or enable your laptop's built-in camera, or click <strong>Try Demo</strong> to preview all effects immediately.",
    });
  } else if (name === "NotReadableError" || name === "TrackStartError") {
    ui.showFriendlyError({
      badge: "Camera Busy",
      title: "Your camera is being used by another app",
      message:
        "Another tab or video call app (Zoom, Meet, FaceTime) currently has exclusive access to your webcam.",
      tipsHtml:
        "Close other apps using the camera and click <strong>Try Again</strong>, or launch <strong>Try Demo</strong>.",
    });
  } else if (msg === "MODEL_IMPORT_FAILED" || msg === "MODEL_LOAD_FAILED") {
    ui.showFriendlyError({
      badge: "Model Load Failed",
      title: "Couldn't download MediaPipe tracking models",
      message:
        "HandLandmarker or FaceLandmarker failed to download from CDN. Check your internet connection or firewall.",
      tipsHtml:
        "1. Verify internet access and click <strong>Try Again</strong>.<br />" +
        "2. If MediaPipe updates its CDN URLs in the future, update <code>MEDIAPIPE_CONFIG</code> inside <code>src/config.js</code>.<br />" +
        "3. You can still preview all effects offline via <strong>Try Demo</strong>.",
    });
  } else {
    ui.showFriendlyError({
      badge: "Unexpected Error",
      title: "Something went wrong starting tracking",
      message: err?.message || "An unexpected camera or graphics error occurred.",
      tipsHtml: "Refresh the page or try Chrome, Edge, Safari, or Firefox with WebGL enabled.",
    });
  }
}

async function startCamera() {
  if (app.isRunning || app.isStarting) return;

  if (window.location.protocol === "file:") {
    ui.showFriendlyError({
      badge: "Local Server Required",
      title: "Open via localhost instead of file://",
      message:
        "Browsers block ES modules, webcam access, and MediaPipe WebAssembly when index.html is opened directly from disk.",
      tipsHtml:
        "Start a local server in this folder:<br />" +
        "&bull; Python: <code>python3 -m http.server 8000</code> &rarr; open <code>http://localhost:8000</code><br />" +
        "&bull; VS Code: Right-click <code>index.html</code> &rarr; <strong>Open with Live Server</strong>",
      allowDemo: false,
    });
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    ui.showFriendlyError({
      badge: "Browser Restriction",
      title: "Webcam access is unavailable here",
      message: "Browsers only allow webcam access on localhost or HTTPS secure origins.",
      tipsHtml:
        "Open this page over <code>http://localhost</code> or <code>https://</code> in Chrome, Edge, Safari, or Firefox, or click <strong>Try Demo</strong>.",
    });
    return;
  }

  // Exit Demo Mode cleanly before activating live webcam
  if (app.isDemo) {
    stopDemo({ showStart: false });
  }

  app.isStarting = true;
  ui.updateTransportButtons({ isRunning: false, isStarting: true, isDemo: false });
  ui.setCameraBadge("Starting…", "idle");

  try {
    ui.showLoadingScreen(
      "Requesting camera access…",
      "Click Allow in your browser prompt to enable your front webcam"
    );

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });

    app.stream = stream;
    dom.video.srcObject = stream;
    await dom.video.play();

    await ensureLandmarkers();

    resetTrackingAndEffects();
    app.isRunning = true;
    app.isStarting = false;
    app.lastVideoTime = -1;
    app.videoFrameIndex = 0;
    dom.video.classList.add("is-live");
    ui.hideOverlay();
    ui.setCameraBadge("Live", "live");
    ui.updateTransportButtons({ isRunning: true, isStarting: false, isDemo: false });
  } catch (err) {
    stopCameraTracksOnly();
    app.isRunning = false;
    app.isStarting = false;
    ui.updateTransportButtons({ isRunning: false, isStarting: false, isDemo: false });
    handleStartError(err);
  }
}

function stopCamera({ showStart = true } = {}) {
  if (recorder.isRecording()) {
    recorder.stop();
  }
  stopCameraTracksOnly();
  app.isRunning = false;
  app.isStarting = false;
  resetTrackingAndEffects();

  ctx.clearRect(0, 0, app.viewWidth, app.viewHeight);
  refreshStatusPill();
  ui.setCameraBadge("Camera Off", "idle");
  ui.setFps("-- FPS");
  ui.updateTransportButtons({ isRunning: false, isStarting: false, isDemo: app.isDemo });
  if (showStart && !app.isDemo) {
    ui.showStartScreen();
  }
}

function startDemo(scene = "showcase") {
  const validScene = DEMO_SCENE_MAP.has(scene) ? scene : "showcase";

  if (app.isRunning) {
    stopCamera({ showStart: false });
  }

  resetTrackingAndEffects();
  app.isDemo = true;
  app.demoScene = validScene;
  app.demoProvider = createDemoProvider(validScene);
  app.demoStartTime = app.elapsedTime;
  app.fpsFrames = 0;
  app.fpsAccumSec = 0;

  ui.hideOverlay();
  ui.setDemoBarVisible(true, validScene);
  ui.updateTransportButtons({ isRunning: false, isStarting: false, isDemo: true });
  const meta = DEMO_SCENE_MAP.get(validScene);
  ui.setCameraBadge(`Demo · ${meta ? meta.label : "Showcase"}`, "demo");
}

function stopDemo({ showStart = true } = {}) {
  if (recorder.isRecording()) {
    recorder.stop();
  }
  app.isDemo = false;
  app.demoProvider = null;
  resetTrackingAndEffects();

  ctx.clearRect(0, 0, app.viewWidth, app.viewHeight);
  refreshStatusPill();
  ui.setDemoBarVisible(false, app.demoScene);
  ui.setCameraBadge("Camera Off", "idle");
  ui.setFps("-- FPS");
  ui.updateTransportButtons({
    isRunning: app.isRunning,
    isStarting: app.isStarting,
    isDemo: false,
  });

  if (showStart && !app.isRunning) {
    ui.showStartScreen();
  }
}

/* ============================================================================
   5. PER-FRAME TRACKING PIPELINE (2 HANDS + FACE/MOUTH + FUSIONS + PROJECTILES)
   ============================================================================ */
function runTrackingFrame(dt, nowMs) {
  // In Demo Mode, map normalized synthetic landmarks cleanly to the full viewport
  const cover = app.isDemo
    ? {
        renderedW: app.viewWidth,
        renderedH: app.viewHeight,
        offsetX: 0,
        offsetY: 0,
        videoW: app.viewWidth,
        videoH: app.viewHeight,
      }
    : getCoverTransform(dom.video, app.viewWidth, app.viewHeight);

  const quality = QUALITY_PRESETS[app.qualityKey] || QUALITY_PRESETS.medium;
  const activeTheme = getActiveTheme();

  let rawHandsList = null;
  let hasNewVideoFrame = false;

  if (app.isDemo && app.demoProvider) {
    const demoTime = Math.max(0, app.elapsedTime - app.demoStartTime);
    const frameData = app.demoProvider(demoTime);
    rawHandsList = frameData.hands || [];
    app.faceState.rawLandmarks = frameData.face || null;
    app.faceState.blendshapes = frameData.blendshapes || {};
    hasNewVideoFrame = true;
  } else if (app.isRunning && dom.video.readyState >= 2 && dom.video.videoWidth > 0) {
    if (dom.video.currentTime !== app.lastVideoTime) {
      app.lastVideoTime = dom.video.currentTime;
      app.videoFrameIndex += 1;
      hasNewVideoFrame = true;

      // 1. Run HandLandmarker every new video frame for snappy 2-hand tracking
      if (app.handLandmarker) {
        const hTs = Math.max(nowMs, app.lastHandTs + 1);
        app.lastHandTs = hTs;
        try {
          const hRes = app.handLandmarker.detectForVideo(dom.video, hTs);
          rawHandsList = hRes && hRes.landmarks ? hRes.landmarks : [];
        } catch (err) {
          console.warn("HandLandmarker frame error:", err);
        }
      }

      // 2. Smart FaceLandmarker throttling:
      //    Run EVERY frame when Eye Mode or Fire Breath is active or a hand targets an eye,
      //    otherwise run every 2nd video frame and smoothly interpolate.
      const faceUrgent =
        EFFECTS.eye.isAnyActive() ||
        (app.faceState.mouth && app.faceState.mouth.jawOpen > 0.25) ||
        app.handSlots.some((s) => s.active && s.targetEyeKey);
      const shouldRunFace = faceUrgent || app.videoFrameIndex % 2 === 0;

      if (app.faceLandmarker && shouldRunFace) {
        const fTs = Math.max(nowMs, app.lastFaceTs + 1);
        app.lastFaceTs = fTs;
        try {
          const fRes = app.faceLandmarker.detectForVideo(dom.video, fTs);
          if (fRes && fRes.faceLandmarks && fRes.faceLandmarks.length > 0) {
            app.faceState.rawLandmarks = fRes.faceLandmarks[0];
            if (
              fRes.faceBlendshapes &&
              fRes.faceBlendshapes[0] &&
              fRes.faceBlendshapes[0].categories
            ) {
              const bsMap = {};
              for (const cat of fRes.faceBlendshapes[0].categories) {
                bsMap[cat.categoryName] = cat.score;
              }
              app.faceState.blendshapes = bsMap;
            }
          } else {
            app.faceState.rawLandmarks = null;
          }
        } catch (err) {
          console.warn("FaceLandmarker frame error:", err);
        }
      }
    }
  }

  // 3. Map newly detected hands into canvas coordinates & update persistent handSlots[0..1]
  if (hasNewVideoFrame && rawHandsList !== null) {
    const mappedHands = rawHandsList.slice(0, 2).map((rawLms) => {
      const pts = rawLms.map((lm) => mapLandmarkToCanvas(lm, cover, app.mirror));
      const metrics = computePalmMetrics(pts, rawLms, app.mirror);
      return { rawLms, pts, ...metrics };
    });

    const assigned = assignHandsToSlots(mappedHands, app.handSlots);
    for (let i = 0; i < 2; i++) {
      updateHandSlotTracking(app.handSlots[i], assigned[i], dt);
    }
  }

  // 4. First pass: classify each hand and detect eyes / nose-bridge currently covered
  const rawCoveredEyes = { right: false, left: false };
  const slotClassifications = [null, null];

  for (let i = 0; i < 2; i++) {
    const slot = app.handSlots[i];
    if (slot.active && slot.points) {
      const prox = checkHandEyeProximity(
        slot.points,
        slot.palmCenter,
        app.faceState,
        app.settings.eyeTriggerDistance,
        app.settings
      );
      const cls = classifyHandGesture(
        slot.points,
        slot.palmCenter,
        slot.palmScale,
        app.settings,
        prox
      );
      slot.cuppedScore = cls.cuppedScore;
      slot.targetEyeKey = cls.targetEyeKey;
      slot.coveredEyes = cls.coveredEyes || [];
      slot.bridgeCovered = Boolean(cls.bridgeCovered);
      slotClassifications[i] = cls;

      if (cls.gesture === "eye_cover") {
        if (cls.bridgeCovered || (cls.coveredEyes && cls.coveredEyes.length >= 2)) {
          rawCoveredEyes.right = true;
          rawCoveredEyes.left = true;
        } else if (cls.targetEyeKey === "right") {
          rawCoveredEyes.right = true;
        } else if (cls.targetEyeKey === "left") {
          rawCoveredEyes.left = true;
        }
      }
    } else {
      slot.cuppedScore = 0;
      slot.targetEyeKey = null;
      slot.coveredEyes = [];
      slot.bridgeCovered = false;
      slotClassifications[i] = { gesture: "idle", cuppedScore: 0, targetEyeKey: null };
    }
  }

  // 5. Update face / iris / mouth / temple geometry with rigid occlusion fallback
  updateFaceFromLandmarks(
    app.faceState,
    dt,
    cover,
    app.mirror,
    rawCoveredEyes,
    EFFECTS.eye.isAnyActive()
  );

  // 6. Independent per-slot gesture debounce (180ms elemental, 95ms eye-cover)
  for (let i = 0; i < 2; i++) {
    updateHandSlotGesture(app.handSlots[i], slotClassifications[i], dt, quality, GESTURE_TO_EFFECT);
  }

  // 7. Confirmed eye covers after debounce (including Dual-Eye Sync & Nose-Bridge rules)
  const confirmedCovered = resolveCoveredEyes(app.handSlots, app.faceState, app.settings, true);

  // 8. Evaluate two-hand signature combos (Odama, Steam, Inferno, Storm, Frost, Plasma, Shadow Clone)
  const combos = evaluateTwoHandCombos(app.handSlots, app.elapsedTime);
  app.odamaActive = Boolean(combos.odamaActive);
  app.activeCombos = combos;

  // 9. Update Eye Mode (7 styles + Dual-Eye + Amaterasu hard-blink), Steam, Fusions & Fire Breath
  const eyeResult = EFFECTS.eye.update(
    dt,
    app.elapsedTime,
    app.faceState,
    confirmedCovered,
    app.settings,
    quality,
    soundEngine
  );
  const amaterasuTriggered = Boolean(eyeResult && eyeResult.amaterasuTriggered);

  EFFECTS.steam.update(dt, app.elapsedTime, combos.steamCollision, quality, soundEngine);
  EFFECTS.combos.update(dt, app.elapsedTime, combos, quality);

  if (combos.shadowCloneBurst) {
    soundEngine.playShadowClonePoof();
    ui.triggerScreenFlash("poof");
  }

  EFFECTS.fireBreath.update(
    dt,
    app.elapsedTime,
    app.faceState,
    quality,
    app.settings.fireBreathEnabled
  );
  const fireBreathLevel = EFFECTS.fireBreath.getIntensity();
  const fireBreathActive = Boolean(
    app.settings.fireBreathEnabled &&
      app.faceState.mouth &&
      app.faceState.mouth.fireBreathActive
  );

  // 10. Update each Hand Slot's isolated VFX instances, punch shockwaves & swipe projectiles
  let maxFire = 0;
  let maxWater = 0;
  let maxRasengan = 0;
  let maxOdama = 0;
  let maxLightning = 0;
  let maxWind = 0;
  let maxFist = 0;
  let maxShake = 0;
  let anyPunchTriggered = false;

  for (let i = 0; i < 2; i++) {
    const levels = updateHandSlotEffects(
      app.handSlots[i],
      dt,
      app.elapsedTime,
      quality,
      combos.comboMeta[i],
      activeTheme
    );
    maxFire = Math.max(maxFire, levels.fire || 0);
    maxWater = Math.max(maxWater, levels.water || 0);
    maxRasengan = Math.max(maxRasengan, levels.rasengan || 0);
    maxOdama = Math.max(maxOdama, levels.odama || 0);
    maxLightning = Math.max(maxLightning, levels.lightning || 0);
    maxWind = Math.max(maxWind, levels.wind || 0);
    maxFist = Math.max(maxFist, levels.fist || 0);
    maxShake = Math.max(maxShake, levels.shakeAmount || 0);

    if (levels.punchTriggered) {
      anyPunchTriggered = true;
      soundEngine.playShockwavePunch();
    }

    if (app.settings.projectilesEnabled && levels.launchEvent) {
      EFFECTS.projectiles.spawn({
        ...levels.launchEvent,
        theme: activeTheme,
      });
      soundEngine.playProjectileLaunch(levels.launchEvent.type);
    }
  }

  // Smooth subtle canvas micro-shake from Chakra Fist shockwave punches
  app.cameraShake = Math.max(maxShake, app.cameraShake * Math.exp(-12 * dt));
  if (app.cameraShake < 0.005) app.cameraShake = 0;

  // 11. Step Swipe-to-Launch Projectiles & detect mid-air Fireball + Water Bridge Steam Explosion
  const activeWaterBridges = [];
  for (const slot of app.handSlots) {
    if (
      slot.intensities &&
      slot.intensities.water > 0.25 &&
      slot.instances.water &&
      typeof slot.instances.water.getBridge === "function"
    ) {
      const bridge = slot.instances.water.getBridge();
      if (bridge) activeWaterBridges.push(bridge);
    }
  }

  EFFECTS.projectiles.update(
    dt,
    app.elapsedTime,
    quality,
    { width: app.viewWidth, height: app.viewHeight },
    activeWaterBridges,
    (x, y, scale) => {
      EFFECTS.steam.spawnExplosion(x, y, scale, quality, soundEngine);
      const explosionBanner = jutsuTracker.recordEvent("steam", app.elapsedTime, {
        title: "VAPOR EXPLOSION!",
        subtitle: "Mid-Air Fireball + Water Collision",
        accentColor: "#e2e8f0",
      });
      if (explosionBanner) {
        ui.showJutsuBanner(
          explosionBanner.title,
          explosionBanner.subtitle,
          explosionBanner.accentColor
        );
      }
    }
  );

  // 12. Evaluate Anime Jutsu Chain / Combo Banner callouts
  const bannerEvent = jutsuTracker.update(app.elapsedTime, {
    slots: app.handSlots,
    combos,
    fireBreathActive,
    amaterasuTriggered,
    punchTriggered: anyPunchTriggered,
  });
  if (bannerEvent) {
    ui.showJutsuBanner(bannerEvent.title, bannerEvent.subtitle, bannerEvent.accentColor);
  }

  // 13. Drive procedural Web Audio engine & status HUD
  const fusionLevel = combos.activeFusion ? combos.activeFusion.strength || 0.75 : 0;
  soundEngine.updateContinuous(app.elapsedTime, {
    fire: maxFire,
    water: maxWater,
    rasengan: maxRasengan,
    odama: maxOdama,
    lightning: maxLightning,
    wind: maxWind,
    fist: maxFist,
    fireBreath: fireBreathLevel,
    fusion: fusionLevel,
  });
  refreshStatusPill();
}

/* ============================================================================
   6. MAIN RENDER LOOP (CLAMPED DELTA-TIME dt <= 0.05s)
   ============================================================================ */
const PREFERRED_DRAW_ORDER = ["wind", "water", "rasengan", "lightning", "fist", "fire"];

function animate(nowMs) {
  requestAnimationFrame(animate);

  if (!app.lastFrameTime) app.lastFrameTime = nowMs;
  const rawDt = (nowMs - app.lastFrameTime) / 1000;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  app.lastFrameTime = nowMs;
  app.elapsedTime += dt;

  const isActive = app.isRunning || app.isDemo;
  if (isActive) {
    app.fpsFrames += 1;
    app.fpsAccumSec += rawDt > 0 ? Math.min(rawDt, 0.5) : dt;
    if (app.fpsAccumSec >= 0.4) {
      ui.setFps(`${Math.round(app.fpsFrames / app.fpsAccumSec)} FPS`);
      app.fpsFrames = 0;
      app.fpsAccumSec = 0;
    }
  }

  if (!isActive) {
    if (recorder.isRecording()) {
      recorder.pushFrame((rCtx, rW, rH) => {
        drawCompositeFrame(
          rCtx,
          rW,
          rH,
          dom.video,
          dom.canvas,
          { mirror: app.mirror, backgroundMode: app.settings.backgroundMode },
          app.isDemo,
          getCoverTransform
        );
      });
    }
    return;
  }

  runTrackingFrame(dt, nowMs);

  const quality = QUALITY_PRESETS[app.qualityKey] || QUALITY_PRESETS.medium;
  const activeTheme = getActiveTheme();

  ctx.clearRect(0, 0, app.viewWidth, app.viewHeight);
  ctx.save();

  // Subtle shockwave micro-shake on Chakra Fist punch impact
  if (app.cameraShake > 0.01) {
    const mag = Math.min(1, app.cameraShake) * 7.5;
    const ox = Math.sin(app.elapsedTime * 78) * mag;
    const oy = Math.cos(app.elapsedTime * 64) * mag * 0.72;
    ctx.translate(ox, oy);
  }

  // 1. Anime Dojutsu Eye VFX (7 styles + Dual-Eye + Byakugan veins + Amaterasu)
  EFFECTS.eye.draw(ctx, app.elapsedTime, app.faceState, app.settings);

  // 2. Mouth-Open Katon Fire Breath
  EFFECTS.fireBreath.draw(ctx, app.elapsedTime, activeTheme);

  // 3. Per-Hand Elemental Effects (Hand 1 & Hand 2 independently, preserving layer order)
  for (let i = 0; i < 2; i++) {
    const slot = app.handSlots[i];
    const orderedIds = [
      ...PREFERRED_DRAW_ORDER.filter((id) => slot.instances[id]),
      ...slot.effectIds.filter((id) => !PREFERRED_DRAW_ORDER.includes(id)),
    ];
    for (const id of orderedIds) {
      const inst = slot.instances[id];
      if (inst && inst.hasLiveVisuals(slot.intensities[id])) {
        inst.draw(ctx, app.elapsedTime, slot, slot.intensities[id], quality, activeTheme);
      }
    }
  }

  // 4. Swipe-to-Launch Projectiles
  EFFECTS.projectiles.draw(ctx, app.elapsedTime, activeTheme);

  // 5. Fire + Water Steam Burst & Mid-Air Steam Explosions
  EFFECTS.steam.draw(ctx, app.elapsedTime, activeTheme);

  // 6. Elemental Fusions (Inferno, Storm, Frost, Plasma) & Shadow Clone POOF
  EFFECTS.combos.draw(ctx, app.elapsedTime, activeTheme);

  ctx.restore();

  // 7. Optional Hand / Eye / Mouth / Fusion Debug Overlay
  if (app.showDebug) {
    drawDebugOverlay(
      ctx,
      app.handSlots,
      app.faceState,
      app.settings,
      {
        width: app.viewWidth,
        height: app.viewHeight,
      },
      app.activeCombos
    );
  }

  // 8. Push composite frame to .webm Video Recorder if recording
  if (recorder.isRecording()) {
    recorder.pushFrame((rCtx, rW, rH) => {
      drawCompositeFrame(
        rCtx,
        rW,
        rH,
        dom.video,
        dom.canvas,
        { mirror: app.mirror, backgroundMode: app.settings.backgroundMode },
        app.isDemo,
        getCoverTransform
      );
    });
  }
}

/* ============================================================================
   7. ACTIONS & UI EVENT HANDLERS
   ============================================================================ */
function toggleMirror() {
  app.mirror = !app.mirror;
  // Reset smoothed anchors so effects snap cleanly after horizontal flip
  for (const slot of app.handSlots) slot.points = null;
  app.faceState.hasFace = false;
  app.faceState.eyes.right.valid = false;
  app.faceState.eyes.left.valid = false;
  syncUI();
  persistCurrentSettings();
}

async function toggleSound() {
  const next = !soundEngine.isEnabled();
  await soundEngine.setEnabled(next);
  syncUI();
}

function toggleDebug() {
  app.showDebug = !app.showDebug;
  syncUI();
}

function setQuality(q) {
  if (!QUALITY_PRESETS[q]) return;
  app.qualityKey = q;
  syncUI();
  persistCurrentSettings();
}

function setEyeStyle(style, announce = false) {
  if (!EYE_STYLE_LABELS[style]) return;
  app.settings.eyeStyle = style;
  syncUI();
  persistCurrentSettings();
  refreshStatusPill();
  if (announce) {
    ui.showToast(`Eye Style: ${EYE_STYLE_LABELS[style]}`);
  }
}

function setChakraTheme(themeKey, announce = false) {
  if (!CHAKRA_THEMES[themeKey]) return;
  app.settings.chakraTheme = themeKey;
  syncUI();
  persistCurrentSettings();
  if (announce) {
    ui.showToast(`Chakra Theme: ${CHAKRA_THEMES[themeKey].label || themeKey}`);
  }
}

function cycleChakraTheme() {
  const idx = THEME_ORDER.indexOf(app.settings.chakraTheme);
  const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
  setChakraTheme(next, true);
}

function setBackgroundMode(mode, announce = false) {
  if (!BG_LABELS[mode]) return;
  app.settings.backgroundMode = mode;
  syncUI();
  persistCurrentSettings();
  if (announce) {
    ui.showToast(`Background: ${BG_LABELS[mode]}`);
  }
}

function cycleBackgroundMode() {
  const idx = BG_ORDER.indexOf(app.settings.backgroundMode);
  const next = BG_ORDER[(idx + 1) % BG_ORDER.length];
  setBackgroundMode(next, true);
}

function triggerSnapshot() {
  captureSnapshotPng({
    video: dom.video,
    canvas: dom.canvas,
    shutterFlash: dom.shutterFlash,
    viewWidth: app.viewWidth,
    viewHeight: app.viewHeight,
    dpr: app.dpr,
    mirror: app.mirror,
    backgroundMode: app.settings.backgroundMode,
    isDemo: app.isDemo,
    getCoverTransform,
    onSaved: () => ui.showToast("Snapshot saved as PNG"),
  });
}

function triggerTimerSnapshot() {
  if (ui.isCountdownActive()) {
    ui.cancelSnapshotCountdown();
    ui.showToast("Countdown cancelled");
    return;
  }
  ui.startSnapshotCountdown(
    3,
    (_remaining, isFinal) => {
      if (soundEngine.isEnabled()) {
        soundEngine.playCountdownBeep(Boolean(isFinal));
      }
    },
    () => {
      triggerSnapshot();
    }
  );
}

function toggleRecording() {
  if (!recorder.isSupported()) {
    ui.showToast("Video recording (.webm) is not supported in this browser");
    return;
  }

  if (recorder.isRecording()) {
    recorder.stop();
    return;
  }

  // Cap export resolution cleanly to 1280px wide while keeping viewport aspect ratio
  const scale = Math.min(app.dpr, 1280 / Math.max(1, app.viewWidth));
  const recW = Math.max(2, Math.round(app.viewWidth * scale));
  const recH = Math.max(2, Math.round(app.viewHeight * scale));
  const audioStream = soundEngine.isEnabled() ? soundEngine.getRecordingStream() : null;

  const started = recorder.start(
    recW,
    recH,
    audioStream,
    (elapsedSec, maxSec) => {
      ui.setRecordingState(true, elapsedSec, maxSec);
    },
    ({ durationSec }) => {
      ui.setRecordingState(false, 0, recorder.getMaxSeconds());
      ui.showToast(`Video saved (${durationSec.toFixed(1)}s .webm)`);
    }
  );

  if (started) {
    ui.setRecordingState(true, 0, recorder.getMaxSeconds());
    ui.showToast(`Recording started (up to ${recorder.getMaxSeconds()}s)`);
  } else {
    ui.showToast("Unable to start video recording");
  }
}

function resetDefaults() {
  clearSettings(STORAGE_KEY);
  const mirrorChanged = app.mirror !== DEFAULT_SETTINGS.mirror;

  app.mirror = DEFAULT_SETTINGS.mirror;
  app.qualityKey = DEFAULT_SETTINGS.qualityKey || "medium";
  app.settings.eyeStyle = DEFAULT_SETTINGS.eyeStyle;
  app.settings.eyeLockMode = DEFAULT_SETTINGS.eyeLockMode;
  app.settings.eyeRevealSeconds = DEFAULT_SETTINGS.eyeRevealSeconds;
  app.settings.rasenganSensitivity = DEFAULT_SETTINGS.rasenganSensitivity;
  app.settings.eyeTriggerDistance = DEFAULT_SETTINGS.eyeTriggerDistance;
  app.settings.chakraTheme = DEFAULT_SETTINGS.chakraTheme || "classic";
  app.settings.backgroundMode = DEFAULT_SETTINGS.backgroundMode || "webcam";
  app.settings.dualEyeMode = Boolean(DEFAULT_SETTINGS.dualEyeMode);
  app.settings.projectilesEnabled = DEFAULT_SETTINGS.projectilesEnabled !== false;
  app.settings.fireBreathEnabled = DEFAULT_SETTINGS.fireBreathEnabled !== false;
  app.settings.amaterasuEnabled = DEFAULT_SETTINGS.amaterasuEnabled !== false;

  if (mirrorChanged) {
    for (const slot of app.handSlots) slot.points = null;
    app.faceState.hasFace = false;
    app.faceState.eyes.right.valid = false;
    app.faceState.eyes.left.valid = false;
  }

  syncUI();
  refreshStatusPill();
  ui.showToast("Settings reset to defaults");
}

// Start / Camera / Demo controls
dom.heroStartBtn.addEventListener("click", startCamera);
dom.heroDemoBtn.addEventListener("click", () => startDemo("showcase"));

dom.cameraToggleBtn.addEventListener("click", () => {
  if (app.isRunning) stopCamera();
  else startCamera();
});

dom.demoToggleBtn.addEventListener("click", () => {
  if (app.isDemo) stopDemo();
  else startDemo(app.demoScene || "showcase");
});

for (const chip of dom.demoChips) {
  chip.addEventListener("click", () => {
    const scene = chip.dataset.demoScene;
    if (scene) startDemo(scene);
  });
}

// Error overlay actions
dom.errorRetryBtn.addEventListener("click", startCamera);
if (dom.errorDemoBtn) {
  dom.errorDemoBtn.addEventListener("click", () => startDemo("showcase"));
}
dom.errorDismissBtn.addEventListener("click", () => {
  ui.setCameraBadge("Camera Off", "idle");
  ui.showStartScreen();
});

// Toolbar toggles & quality selector
dom.mirrorToggleBtn.addEventListener("click", toggleMirror);
dom.soundToggleBtn.addEventListener("click", toggleSound);
dom.debugToggleBtn.addEventListener("click", toggleDebug);

for (const btn of dom.qualityButtons) {
  btn.addEventListener("click", () => setQuality(btn.dataset.quality));
}

// Top-right snapshot, 3s timer, record video & settings drawer
dom.snapshotBtn.addEventListener("click", triggerSnapshot);
if (dom.timerSnapshotBtn) {
  dom.timerSnapshotBtn.addEventListener("click", triggerTimerSnapshot);
}
if (dom.recordBtn) {
  dom.recordBtn.addEventListener("click", toggleRecording);
}
dom.settingsToggleBtn.addEventListener("click", () => {
  ui.setDrawerOpen(!ui.isDrawerOpen());
});
dom.settingsCloseBtn.addEventListener("click", () => ui.setDrawerOpen(false));

// Settings drawer controls
for (const btn of dom.eyeStyleButtons) {
  btn.addEventListener("click", () => setEyeStyle(btn.dataset.eyeStyle));
}

for (const btn of dom.eyeLockButtons) {
  btn.addEventListener("click", () => {
    app.settings.eyeLockMode = btn.dataset.eyeLock;
    syncUI();
    persistCurrentSettings();
  });
}

if (dom.dualEyeToggle) {
  dom.dualEyeToggle.addEventListener("change", () => {
    app.settings.dualEyeMode = dom.dualEyeToggle.checked;
    syncUI();
    persistCurrentSettings();
  });
}

for (const btn of dom.chakraThemeButtons) {
  btn.addEventListener("click", () => setChakraTheme(btn.dataset.theme));
}

for (const btn of dom.backgroundModeButtons) {
  btn.addEventListener("click", () => setBackgroundMode(btn.dataset.bgMode));
}

if (dom.projectilesToggle) {
  dom.projectilesToggle.addEventListener("change", () => {
    app.settings.projectilesEnabled = dom.projectilesToggle.checked;
    if (!app.settings.projectilesEnabled) {
      EFFECTS.projectiles.reset();
    }
    syncUI();
    persistCurrentSettings();
  });
}

if (dom.fireBreathToggle) {
  dom.fireBreathToggle.addEventListener("change", () => {
    app.settings.fireBreathEnabled = dom.fireBreathToggle.checked;
    if (!app.settings.fireBreathEnabled) {
      EFFECTS.fireBreath.reset();
    }
    syncUI();
    persistCurrentSettings();
  });
}

if (dom.amaterasuToggle) {
  dom.amaterasuToggle.addEventListener("change", () => {
    app.settings.amaterasuEnabled = dom.amaterasuToggle.checked;
    syncUI();
    persistCurrentSettings();
  });
}

dom.revealTimerSlider.addEventListener("input", () => {
  app.settings.eyeRevealSeconds = parseFloat(dom.revealTimerSlider.value);
  syncUI();
  persistCurrentSettings();
});

dom.rasenganSensSlider.addEventListener("input", () => {
  app.settings.rasenganSensitivity = parseInt(dom.rasenganSensSlider.value, 10);
  syncUI();
  persistCurrentSettings();
});

dom.eyeDistSlider.addEventListener("input", () => {
  app.settings.eyeTriggerDistance = parseFloat(dom.eyeDistSlider.value);
  syncUI();
  persistCurrentSettings();
});

if (dom.resetDefaultsBtn) {
  dom.resetDefaultsBtn.addEventListener("click", resetDefaults);
}

/* ============================================================================
   8. KEYBOARD SHORTCUTS
   Ignored while focus is inside input / select / textarea / contentEditable.
   ============================================================================ */
function isEditableTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "SELECT" ||
    tag === "TEXTAREA" ||
    Boolean(target.isContentEditable)
  );
}

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.key === "Escape") {
    let handled = false;
    if (ui.isCountdownActive()) {
      ui.cancelSnapshotCountdown();
      handled = true;
    }
    if (ui.isDrawerOpen()) {
      ui.setDrawerOpen(false);
      handled = true;
    }
    if (handled) event.preventDefault();
    return;
  }

  if (isEditableTarget(event.target)) return;

  if (event.code === "Space") {
    event.preventDefault();
    if (app.isRunning) stopCamera();
    else startCamera();
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "m") {
    event.preventDefault();
    toggleMirror();
  } else if (key === "s") {
    event.preventDefault();
    toggleSound();
  } else if (key === "d") {
    event.preventDefault();
    toggleDebug();
  } else if (key === "p") {
    event.preventDefault();
    triggerSnapshot();
  } else if (key === "t") {
    event.preventDefault();
    triggerTimerSnapshot();
  } else if (key === "r") {
    event.preventDefault();
    toggleRecording();
  } else if (key === "b") {
    event.preventDefault();
    cycleBackgroundMode();
  } else if (key === "c") {
    event.preventDefault();
    cycleChakraTheme();
  } else if (key >= "1" && key <= "6") {
    const idx = parseInt(key, 10) - 1;
    const style = EYE_SHORTCUT_KEYS[idx];
    if (style) {
      event.preventDefault();
      setEyeStyle(style, true);
    }
  }
});

// Release webcam hardware & active recordings cleanly on page close/reload
window.addEventListener("beforeunload", () => {
  if (recorder.isRecording()) {
    recorder.stop();
  }
  stopCameraTracksOnly();
});

/* ============================================================================
   9. URL QUERY PARAMS (SHAREABLE DEMO LINKS & AUTOMATED TESTING)
   Supports: ?demo=showcase|combos|fusions|lightning|fist|rasengan|odama|clones|eyecover|breath
             &style=mangekyo|sharingan|rinnegan|byakugan|sage|six_paths|dual_split
             &theme=classic|amaterasu|cyber|golden|crimson
             &bg=webcam|dark|greenscreen
             &dual=1
             &dots=1
             &quality=low|medium|high
   ============================================================================ */
function applyUrlQueryParams() {
  const params = new URLSearchParams(window.location.search);

  const style = params.get("style");
  if (style && EYE_STYLE_LABELS[style]) {
    app.settings.eyeStyle = style;
  }

  const theme = params.get("theme");
  if (theme && CHAKRA_THEMES[theme]) {
    app.settings.chakraTheme = theme;
  }

  const bg = params.get("bg");
  if (bg && BG_LABELS[bg]) {
    app.settings.backgroundMode = bg;
  }

  const dual = params.get("dual");
  if (dual === "1" || dual === "true") {
    app.settings.dualEyeMode = true;
  } else if (dual === "0" || dual === "false") {
    app.settings.dualEyeMode = false;
  }

  const quality = params.get("quality");
  if (quality && QUALITY_PRESETS[quality]) {
    app.qualityKey = quality;
  }

  if (params.get("dots") === "1" || params.get("debug") === "1") {
    app.showDebug = true;
  }

  syncUI();
  ui.updateTransportButtons({ isRunning: false, isStarting: false, isDemo: false });

  const demoParam = params.get("demo") || params.get("scene");
  if (demoParam) {
    startDemo(demoParam);
  }
}

applyUrlQueryParams();
requestAnimationFrame(animate);
