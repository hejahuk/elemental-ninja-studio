/**
 * ============================================================================
 * ELEMENTAL NINJA STUDIO — MAIN APPLICATION ENTRYPOINT (v3)
 * ----------------------------------------------------------------------------
 * Wires MediaPipe HandLandmarker (2 hands) + FaceLandmarker (iris + blink +
 * mouth + temples + torso), 6 per-hand elemental VFX, 7 Dojutsu eye styles +
 * Dual-Eye Sync + Amaterasu blink, Elemental Fusions, Shadow Clone POOF,
 * Swipe-to-Launch Projectiles, Mouth-Open Fire Breath, Tsukuyomi World,
 * Sakuga Impact Frames & Manga Speed Lines, Susanoo & Tailed-Beast Body Auras,
 * Body Flicker Afterimage, Pinch Chakra Calligraphy, Arcade Mini-Games
 * (Target Practice/Kunai/Boulders + Hand-Seal Challenge), Mic Shout Power-Up,
 * Hands-Free Voice Commands, 3-Panel Manga Strip Photo Booth, Custom Element
 * Builder + Shareable Links, Camera Flip (Front/Rear), .webm Video Recorder,
 * Procedural Web Audio, and clamped-dt render loop.
 * ============================================================================
 */

import {
  MEDIAPIPE_CONFIG,
  QUALITY_PRESETS,
  GESTURE_TO_EFFECT,
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  CUSTOM_PRESETS_STORAGE_KEY,
  CHAKRA_THEMES,
  BACKGROUND_MODES,
  EYE_STYLES,
  AURA_MODES,
  ARCADE_MODES,
  DEFAULT_BUILDER,
  BUILDER_PRESETS,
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
import { createVideoRecorder } from "./recorder.js";
import { createArcadeEngine } from "./arcade.js";
import { createVoiceEngine } from "./voice.js";
import { createMangaBooth } from "./mangaBooth.js";
import { EFFECTS, applyBuilderToTheme } from "./effects/index.js";
import {
  loadSettings,
  saveSettings,
  clearSettings,
  loadCustomPresets,
  addCustomPreset,
  deleteCustomPreset,
  encodePresetToQuery,
  decodePresetFromQuery,
  sanitizeCustomBuilder,
} from "./storage.js";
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
const arcadeEngine = createArcadeEngine();
const voiceEngine = createVoiceEngine();
const mangaBooth = createMangaBooth();

const initialPrefs = loadSettings(DEFAULT_SETTINGS, STORAGE_KEY);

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
const AURA_ORDER = ["off", "susanoo", "cloak"];
const ARCADE_ORDER = ["off", "targets", "seals"];

const BG_LABELS = {
  webcam: BACKGROUND_MODES?.webcam?.label || "Webcam",
  dark: BACKGROUND_MODES?.dark?.label || "Dark Studio",
  greenscreen: BACKGROUND_MODES?.greenscreen?.label || "Green Screen",
};

const AURA_LABELS = {
  off: AURA_MODES?.off?.label || "Off",
  susanoo: AURA_MODES?.susanoo?.label || "Susanoo Ribcage",
  cloak: AURA_MODES?.cloak?.label || "Tailed-Beast Cloak",
};

const ARCADE_LABELS = {
  off: ARCADE_MODES?.off?.label || "Off",
  targets: ARCADE_MODES?.targets?.label || "Target Practice & Kunai",
  seals: ARCADE_MODES?.seals?.label || "Hand-Seal Challenge",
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
    // v3 cinematics, aura, calligraphy, arcade, camera & custom builder
    tsukuyomiAuto: initialPrefs.tsukuyomiAuto !== false,
    tsukuyomiManual: Boolean(initialPrefs.tsukuyomiManual),
    impactFramesEnabled: initialPrefs.impactFramesEnabled !== false,
    auraMode: AURA_LABELS[initialPrefs.auraMode] ? initialPrefs.auraMode : "off",
    afterimageEnabled: Boolean(initialPrefs.afterimageEnabled),
    calligraphyEnabled: initialPrefs.calligraphyEnabled !== false,
    arcadeMode: ARCADE_LABELS[initialPrefs.arcadeMode] ? initialPrefs.arcadeMode : "off",
    facingMode: initialPrefs.facingMode === "environment" ? "environment" : "user",
    builderPreset: initialPrefs.builderPreset || "default",
    customBuilder: sanitizeCustomBuilder(initialPrefs.customBuilder, DEFAULT_BUILDER),
  },

  savedCustomPresets: loadCustomPresets(CUSTOM_PRESETS_STORAGE_KEY),
  activeCustomPresetId: "",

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
  wasOdamaActive: false,
  lastFusionKey: "",
  activeCombos: null,
  cameraShake: 0,

  // v3 live cinematic & voice state
  tsukuyomiActive: false,
  wasTsukuyomiActive: false,
  tsukuyomiIntensity: 0,
  lastMotionEnergy: 0,
  voiceLevel: 0,
  voiceBoost: 0,
  voiceShouting: false,
  lastVoiceCommand: "",
  voiceStatusText: "",

  fpsFrames: 0,
  fpsAccumSec: 0,
  lastFrameTime: 0,
  elapsedTime: 0,
};

arcadeEngine.setMode(app.settings.arcadeMode);

function getActiveTheme() {
  const baseTheme = CHAKRA_THEMES[app.settings.chakraTheme] || CHAKRA_THEMES.classic;
  return applyBuilderToTheme(baseTheme, app.settings.customBuilder);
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
      tsukuyomiAuto: app.settings.tsukuyomiAuto,
      tsukuyomiManual: app.settings.tsukuyomiManual,
      impactFramesEnabled: app.settings.impactFramesEnabled,
      auraMode: app.settings.auraMode,
      afterimageEnabled: app.settings.afterimageEnabled,
      calligraphyEnabled: app.settings.calligraphyEnabled,
      arcadeMode: app.settings.arcadeMode,
      facingMode: app.settings.facingMode,
      builderPreset: app.settings.builderPreset,
      customBuilder: app.settings.customBuilder,
    },
    STORAGE_KEY
  );
}

function renderSavedPresetsUI() {
  ui.renderSavedCustomPresets(
    app.savedCustomPresets,
    app.activeCustomPresetId,
    (preset) => applySavedCustomPreset(preset),
    (id) => removeSavedCustomPreset(id)
  );
}

function syncUI() {
  ui.syncSettingsUI({
    mirror: app.mirror,
    soundEnabled: soundEngine.isEnabled(),
    showDebug: app.showDebug,
    qualityKey: app.qualityKey,
    micBoostEnabled: voiceEngine.isMicEnabled(),
    voiceCommandsEnabled: voiceEngine.isVoiceEnabled(),
    settings: app.settings,
  });
  ui.updateArcadeHighScores(arcadeEngine.getHighScores());
  ui.updateArcadeHud(arcadeEngine.getHudState());
  renderSavedPresetsUI();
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

function triggerImpact(opts = {}, playAudio = true) {
  if (!app.settings.impactFramesEnabled) return;
  EFFECTS.impact.trigger(opts);
  if (playAudio && typeof soundEngine.playImpactHit === "function") {
    soundEngine.playImpactHit();
  }
}

function igniteCalligraphy(originX, originY, announceEmpty = false) {
  const quality = QUALITY_PRESETS[app.qualityKey] || QUALITY_PRESETS.medium;
  const activeTheme = getActiveTheme();
  const shattered = EFFECTS.calligraphy.igniteAndShatter(originX, originY, activeTheme, quality);
  if (shattered) {
    if (typeof soundEngine.playCalligraphyIgnite === "function") {
      soundEngine.playCalligraphyIgnite();
    }
    const banner = jutsuTracker.recordEvent("calligraphy_ignite", app.elapsedTime);
    if (banner) {
      ui.showJutsuBanner(banner.title, banner.subtitle, banner.accentColor);
    }
  } else if (announceEmpty) {
    EFFECTS.calligraphy.clear();
    ui.showToast("Pinch thumb + index to draw calligraphy runes first");
  }
  return shattered;
}

function resetTrackingAndEffects() {
  app.odamaActive = false;
  app.wasOdamaActive = false;
  app.lastFusionKey = "";
  app.activeCombos = null;
  app.cameraShake = 0;
  app.tsukuyomiActive = Boolean(app.settings.tsukuyomiManual);
  app.wasTsukuyomiActive = false;
  app.tsukuyomiIntensity = 0;
  app.lastMotionEnergy = 0;

  for (const slot of app.handSlots) {
    slot.reset();
  }
  app.faceState.reset();
  EFFECTS.eye.reset();
  EFFECTS.steam.reset();
  EFFECTS.combos.reset();
  EFFECTS.projectiles.reset();
  EFFECTS.fireBreath.reset();
  EFFECTS.tsukuyomi.reset();
  EFFECTS.impact.reset();
  EFFECTS.aura.reset();
  EFFECTS.afterimage.reset();
  EFFECTS.calligraphy.reset();
  arcadeEngine.reset();
  jutsuTracker.reset();

  ui.setTsukuyomiVisual(Boolean(app.settings.tsukuyomiManual));
  ui.updateArcadeHud(arcadeEngine.getHudState());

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
      "Configuring 2-hand tracking + 478-point iris, blink, mouth & torso tracking"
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
   4. WEBCAM, CAMERA FLIP (USER <-> ENVIRONMENT) & INTERACTIVE DEMO LIFECYCLE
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
        "Elemental Ninja Studio needs webcam access to track both hands, eyes, and mouth in real time.",
      tipsHtml:
        "1. Click the <strong>camera / lock icon</strong> in your browser address bar.<br />" +
        "2. Set Camera permission to <strong>Allow</strong>.<br />" +
        "3. Click <strong>Try Again</strong>.",
    });
  } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    ui.showFriendlyError({
      badge: "No Camera Found",
      title: "No webcam was detected",
      message: "We couldn't find a connected webcam on this device.",
      tipsHtml:
        "Connect a webcam or enable your built-in camera.",
    });
  } else if (name === "NotReadableError" || name === "TrackStartError") {
    ui.showFriendlyError({
      badge: "Camera Busy",
      title: "Your camera is being used by another app",
      message:
        "Another tab or video call app (Zoom, Meet, FaceTime) currently has exclusive access to your webcam.",
      tipsHtml:
        "Close other apps using the camera and click <strong>Try Again</strong>.",
    });
  } else if (msg === "MODEL_IMPORT_FAILED" || msg === "MODEL_LOAD_FAILED") {
    ui.showFriendlyError({
      badge: "Model Load Failed",
      title: "Couldn't download MediaPipe tracking models",
      message:
        "HandLandmarker or FaceLandmarker failed to download from CDN. Check your internet connection or firewall.",
      tipsHtml:
        "1. Verify internet access and click <strong>Try Again</strong>.<br />" +
        "2. If MediaPipe updates its CDN URLs in the future, update <code>MEDIAPIPE_CONFIG</code> inside <code>src/config.js</code>.",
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

async function requestCameraStream(facingMode = "user", exact = false) {
  const facingConstraint = exact ? { exact: facingMode } : { ideal: facingMode };
  return navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: facingConstraint,
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  });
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
        "Open this page over <code>http://localhost</code> or <code>https://</code> in Chrome, Edge, Safari, or Firefox.",
    });
    return;
  }

  // Exit Demo Mode cleanly before activating live webcam


  app.isStarting = true;
  ui.updateTransportButtons({ isRunning: false, isStarting: true, isDemo: false });
  ui.setCameraBadge("Starting…", "idle");

  try {
    ui.showLoadingScreen(
      "Requesting camera access…",
      app.settings.facingMode === "environment"
        ? "Click Allow in your browser prompt to enable your rear camera"
        : "Click Allow in your browser prompt to enable your front webcam"
    );

    let stream;
    try {
      stream = await requestCameraStream(app.settings.facingMode, false);
    } catch (err) {
      // Fall back gracefully to front camera if saved rear camera is unavailable
      if (app.settings.facingMode === "environment") {
        app.settings.facingMode = "user";
        stream = await requestCameraStream("user", false);
      } else {
        throw err;
      }
    }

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
    ui.setCameraBadge(app.settings.facingMode === "environment" ? "Live · Rear" : "Live", "live");
    ui.updateTransportButtons({ isRunning: true, isStarting: false, isDemo: false });
    syncUI();
  } catch (err) {
    stopCameraTracksOnly();
    app.isRunning = false;
    app.isStarting = false;
    ui.updateTransportButtons({ isRunning: false, isStarting: false, isDemo: false });
    handleStartError(err);
  }
}

async function flipCamera() {
  if (app.isStarting) return;

  const prevFacing = app.settings.facingMode;
  const nextFacing = prevFacing === "user" ? "environment" : "user";
  const nextMirror = nextFacing === "user";

  // If camera isn't live yet, toggle the preferred facingMode + sensible mirror default cleanly
  if (!app.isRunning) {
    app.settings.facingMode = nextFacing;
    app.mirror = nextMirror;
    syncUI();
    persistCurrentSettings();
    ui.showToast(
      nextFacing === "environment"
        ? "Camera set to Rear (Mirror OFF)"
        : "Camera set to Front (Mirror ON)"
    );
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    ui.showToast("Camera switching is not supported in this browser");
    return;
  }

  // Detect single-camera devices early so we never interrupt the live webcam unnecessarily
  let hasMultipleCameras = true;
  try {
    if (typeof navigator.mediaDevices.enumerateDevices === "function") {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === "videoinput");
      if (videoInputs.length <= 1) {
        hasMultipleCameras = false;
      }
    }
  } catch {
    // Proceed and let exact facingMode check decide
  }

  try {
    const newStream = await requestCameraStream(nextFacing, true);
    const oldStream = app.stream;
    app.stream = newStream;
    dom.video.srcObject = newStream;
    await dom.video.play();

    if (oldStream) {
      for (const track of oldStream.getTracks()) track.stop();
    }

    app.settings.facingMode = nextFacing;
    app.mirror = nextMirror;
    app.lastVideoTime = -1;

    // Reset smoothed anchors so effects snap cleanly after camera flip
    for (const slot of app.handSlots) slot.points = null;
    app.faceState.hasFace = false;
    app.faceState.eyes.right.valid = false;
    app.faceState.eyes.left.valid = false;
    EFFECTS.afterimage.reset();

    ui.setCameraBadge(nextFacing === "environment" ? "Live · Rear" : "Live", "live");
    syncUI();
    persistCurrentSettings();
    ui.showToast(
      nextFacing === "environment" ? "Switched to Rear Camera" : "Switched to Front Camera"
    );
  } catch {
    ui.showToast(
      hasMultipleCameras
        ? "Unable to switch camera on this device"
        : "Only one camera detected on this device"
    );
  }
}

function stopCamera({ showStart = true } = {}) {
  if (recorder.isRecording()) {
    recorder.stop();
  }
  if (mangaBooth.isActive()) {
    mangaBooth.cancel();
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

/* ============================================================================
   5. PER-FRAME TRACKING PIPELINE (2 HANDS + FACE/TORSO + CINEMATICS + ARCADE)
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
  const bounds = { width: app.viewWidth, height: app.viewHeight };
  const effectMetaOptions = {
    voiceBoost: app.voiceBoost,
    builder: app.settings.customBuilder,
    theme: activeTheme,
  };

  let rawHandsList = null;
  let hasNewVideoFrame = false;

  if (app.isRunning && dom.video.readyState >= 2 && dom.video.videoWidth > 0) {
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
      //    Run EVERY frame when Eye Mode, Body Aura, or Fire Breath is active or a hand targets an eye,
      //    otherwise run every 2nd video frame and smoothly interpolate.
      const faceUrgent =
        EFFECTS.eye.isAnyActive() ||
        app.settings.auraMode !== "off" ||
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

  // 4. First pass: classify each hand (elements + eye_cover + pinch calligraphy)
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
      slotClassifications[i] = {
        gesture: "idle",
        cuppedScore: 0,
        targetEyeKey: null,
        isPinching: false,
        pinchPoint: null,
        pinchStrength: 0,
      };
    }
  }

  // 5. Update face / iris / mouth / temple / torso geometry with rigid occlusion fallback
  updateFaceFromLandmarks(
    app.faceState,
    dt,
    cover,
    app.mirror,
    rawCoveredEyes,
    EFFECTS.eye.isAnyActive()
  );

  // 6. Independent per-slot gesture debounce + pinch & openFlick updates
  for (let i = 0; i < 2; i++) {
    updateHandSlotGesture(app.handSlots[i], slotClassifications[i], dt, quality, GESTURE_TO_EFFECT);
  }

  // 7. Confirmed eye covers after debounce (including Dual-Eye Sync & Nose-Bridge rules)
  const confirmedCovered = resolveCoveredEyes(app.handSlots, app.faceState, app.settings, true);

  // 8. Evaluate two-hand signature combos (Odama, Steam, Inferno, Storm, Frost, Plasma, Shadow Clone)
  const combos = evaluateTwoHandCombos(app.handSlots, app.elapsedTime);
  const odamaJustStarted = Boolean(combos.odamaActive && !app.wasOdamaActive);
  app.odamaActive = Boolean(combos.odamaActive);
  app.wasOdamaActive = app.odamaActive;
  app.activeCombos = combos;

  // Sakuga Impact on Odama start & Elemental Fusion start
  if (odamaJustStarted) {
    const c0 = app.handSlots[0]?.palmCenter;
    const c1 = app.handSlots[1]?.palmCenter;
    const center =
      c0 && c1
        ? { x: (c0.x + c1.x) * 0.5, y: (c0.y + c1.y) * 0.5 }
        : { x: app.viewWidth * 0.5, y: app.viewHeight * 0.55 };
    triggerImpact({
      style: "impact",
      duration: 0.24,
      intensity: 0.95,
      color: "#38bdf8",
      center,
    });
  }

  const currentFusionKey = combos.activeFusion ? combos.activeFusion.type || "" : "";
  if (currentFusionKey && currentFusionKey !== app.lastFusionKey) {
    triggerImpact({
      style: "impact",
      duration: 0.22,
      intensity: 0.88,
      color: activeTheme.accent || "#8b2bff",
      center: combos.activeFusion.center || { x: app.viewWidth * 0.5, y: app.viewHeight * 0.55 },
    });
  }
  app.lastFusionKey = currentFusionKey;

  // 9. Update Eye Mode (7 styles + Dual-Eye + Amaterasu + Mangekyō hold timer), Steam, Fusions & Fire Breath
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
  const mangekyoHoldSec =
    typeof EFFECTS.eye.getMangekyoHoldSeconds === "function"
      ? EFFECTS.eye.getMangekyoHoldSeconds()
      : eyeResult?.mangekyoHoldSeconds || 0;

  // Tsukuyomi World (auto-triggers at >= 3.0s Mangekyō/Dual-Split hold, or manual toggle)
  const tsukuyomiActive = Boolean(
    app.settings.tsukuyomiManual || (app.settings.tsukuyomiAuto && mangekyoHoldSec >= 3.0)
  );
  app.tsukuyomiActive = tsukuyomiActive;
  if (tsukuyomiActive && !app.wasTsukuyomiActive) {
    if (typeof soundEngine.playTsukuyomiBell === "function") {
      soundEngine.playTsukuyomiBell();
    }
    const tsukuBanner = jutsuTracker.recordEvent("tsukuyomi", app.elapsedTime);
    if (tsukuBanner) {
      ui.showJutsuBanner(tsukuBanner.title, tsukuBanner.subtitle, tsukuBanner.accentColor);
    }
  }
  app.wasTsukuyomiActive = tsukuyomiActive;
  EFFECTS.tsukuyomi.update(dt, app.elapsedTime, tsukuyomiActive, quality, bounds);
  app.tsukuyomiIntensity = EFFECTS.tsukuyomi.getIntensity();
  ui.setTsukuyomiVisual(tsukuyomiActive || app.tsukuyomiIntensity > 0.15);

  EFFECTS.steam.update(
    dt,
    app.elapsedTime,
    combos.steamCollision,
    quality,
    soundEngine,
    effectMetaOptions
  );
  EFFECTS.combos.update(dt, app.elapsedTime, combos, quality, effectMetaOptions);

  if (combos.shadowCloneBurst) {
    soundEngine.playShadowClonePoof();
    ui.triggerScreenFlash("poof");
    const cloneCenter = combos.shadowCloneCenter || {
      x: app.viewWidth * 0.5,
      y: app.viewHeight * 0.52,
    };
    triggerImpact(
      {
        style: "poof",
        duration: 0.2,
        intensity: 0.85,
        color: "#ffffff",
        center: cloneCenter,
      },
      false
    );
  }

  EFFECTS.fireBreath.update(
    dt,
    app.elapsedTime,
    app.faceState,
    quality,
    app.settings.fireBreathEnabled,
    effectMetaOptions
  );
  const fireBreathLevel = EFFECTS.fireBreath.getIntensity();
  const fireBreathActive = Boolean(
    app.settings.fireBreathEnabled &&
      app.faceState.mouth &&
      app.faceState.mouth.fireBreathActive
  );

  // 10. Update each Hand Slot's isolated VFX instances, punch shockwaves, swipe projectiles & openFlick calligraphy ignite
  let maxFire = 0;
  let maxWater = 0;
  let maxRasengan = 0;
  let maxOdama = 0;
  let maxLightning = 0;
  let maxWind = 0;
  let maxFist = 0;
  let maxShake = 0;
  let maxMotionEnergy = 0;
  let anyPunchTriggered = false;

  for (let i = 0; i < 2; i++) {
    const slot = app.handSlots[i];
    const levels = updateHandSlotEffects(
      slot,
      dt,
      app.elapsedTime,
      quality,
      combos.comboMeta[i],
      activeTheme,
      effectMetaOptions
    );
    maxFire = Math.max(maxFire, levels.fire || 0);
    maxWater = Math.max(maxWater, levels.water || 0);
    maxRasengan = Math.max(maxRasengan, levels.rasengan || 0);
    maxOdama = Math.max(maxOdama, levels.odama || 0);
    maxLightning = Math.max(maxLightning, levels.lightning || 0);
    maxWind = Math.max(maxWind, levels.wind || 0);
    maxFist = Math.max(maxFist, levels.fist || 0);
    maxShake = Math.max(maxShake, levels.shakeAmount || 0);

    if (slot.active) {
      const handMotion = (slot.palmSpeed || 0) / Math.max((slot.palmScale || 60) * 3.8, 1);
      maxMotionEnergy = Math.max(maxMotionEnergy, handMotion);
    }

    if (levels.punchTriggered) {
      anyPunchTriggered = true;
      soundEngine.playShockwavePunch();
      triggerImpact(
        {
          style: "impact",
          duration: 0.22,
          intensity: 0.92,
          color: "#fbbf24",
          center: slot.palmCenter || { x: app.viewWidth * 0.5, y: app.viewHeight * 0.55 },
        },
        false
      );
    }

    if (
      levels.openFlick &&
      app.settings.calligraphyEnabled &&
      EFFECTS.calligraphy.getStrokeCount() > 0
    ) {
      const origin = slot.palmCenter || { x: app.viewWidth * 0.5, y: app.viewHeight * 0.55 };
      igniteCalligraphy(origin.x, origin.y, false);
    }

    if (app.settings.projectilesEnabled && levels.launchEvent) {
      EFFECTS.projectiles.spawn({
        ...levels.launchEvent,
        theme: activeTheme,
        voiceBoost: app.voiceBoost,
        builder: app.settings.customBuilder,
      });
      soundEngine.playProjectileLaunch(levels.launchEvent.type);
    }
  }

  app.lastMotionEnergy = maxMotionEnergy;

  // Smooth subtle canvas micro-shake from Chakra Fist shockwave punches
  app.cameraShake = Math.max(maxShake, app.cameraShake * Math.exp(-12 * dt));
  if (app.cameraShake < 0.005) app.cameraShake = 0;

  // 11. Pinch-to-Draw Chakra Calligraphy strokes & embers
  EFFECTS.calligraphy.update(
    dt,
    app.elapsedTime,
    app.handSlots,
    app.settings.calligraphyEnabled,
    quality,
    activeTheme
  );

  // 12. Body Aura (Susanoo Ribcage / Tailed-Beast Cloak) locked to faceState.torso
  const fusionLevel = combos.activeFusion ? combos.activeFusion.strength || 0.75 : 0;
  const jutsuIntensity = Math.min(
    1,
    Math.max(
      maxFire,
      maxWater,
      maxRasengan,
      maxOdama,
      maxLightning,
      maxWind,
      maxFist,
      fireBreathLevel,
      fusionLevel
    )
  );
  EFFECTS.aura.update(
    dt,
    app.elapsedTime,
    app.faceState,
    app.settings.auraMode,
    jutsuIntensity,
    app.voiceBoost,
    quality,
    bounds
  );

  // 13. Step Swipe-to-Launch Projectiles & detect mid-air Fireball + Water Bridge Steam Explosion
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
    bounds,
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
    },
    effectMetaOptions
  );

  // 14. Arcade Mini-Games (Target Practice + Kunai + Boulders OR Hand-Seal Challenge)
  if (app.settings.arcadeMode !== "off") {
    arcadeEngine.update(
      dt,
      app.elapsedTime,
      {
        slots: app.handSlots,
        projectilesList: EFFECTS.projectiles,
        fireBreathActive,
        mouthCenter: app.faceState.mouth?.center || null,
        odamaActive: app.odamaActive,
      },
      bounds,
      {
        onTargetHit: (combo) => {
          if (typeof soundEngine.playTargetHit === "function") {
            soundEngine.playTargetHit(combo);
          }
        },
        onKunaiDeflect: () => {
          if (typeof soundEngine.playKunaiDeflect === "function") {
            soundEngine.playKunaiDeflect();
          }
        },
        onBoulderShatter: (x, y) => {
          if (typeof soundEngine.playBoulderShatter === "function") {
            soundEngine.playBoulderShatter();
          }
          triggerImpact(
            {
              style: "shatter",
              duration: 0.24,
              intensity: 1.0,
              color: "#f97316",
              center: { x, y },
            },
            false
          );
        },
        onSealStep: (stepIndex) => {
          if (typeof soundEngine.playSealStep === "function") {
            soundEngine.playSealStep(stepIndex);
          }
        },
        onSealComplete: (info) => {
          if (typeof soundEngine.playSealComplete === "function") {
            soundEngine.playSealComplete();
          }
          triggerImpact(
            {
              style: "finisher",
              duration: 0.26,
              intensity: 1.0,
              color: "#a855f7",
              center: info ? { x: info.x, y: info.y } : null,
            },
            false
          );
          const sealBanner = jutsuTracker.recordEvent("seal_complete", app.elapsedTime, {
            title: info?.title || "HAND-SEAL FINISHER!",
            subtitle: info?.subtitle || `Round ${info?.round || 1} Cleared (+${info?.points || 0})`,
            accentColor: "#a855f7",
          });
          if (sealBanner) {
            ui.showJutsuBanner(sealBanner.title, sealBanner.subtitle, sealBanner.accentColor);
          }
        },
        onImpact: (opts) => {
          triggerImpact(opts, false);
        },
      }
    );
    ui.updateArcadeHud(arcadeEngine.getHudState());
    ui.updateArcadeHighScores(arcadeEngine.getHighScores());
  }

  // 15. Step Sakuga Impact Frames
  EFFECTS.impact.update(dt);

  // 16. Evaluate Anime Jutsu Chain / Combo Banner callouts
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

  // 17. Drive procedural Web Audio engine & status HUD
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

function getCompositeSettings() {
  return {
    mirror: app.mirror,
    backgroundMode: app.settings.backgroundMode,
    tsukuyomiActive: app.tsukuyomiActive,
    tsukuyomiIntensity: app.tsukuyomiIntensity,
  };
}

function animate(nowMs) {
  requestAnimationFrame(animate);

  if (!app.lastFrameTime) app.lastFrameTime = nowMs;
  const rawDt = (nowMs - app.lastFrameTime) / 1000;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  app.lastFrameTime = nowMs;
  app.elapsedTime += dt;

  // Sample Mic Shout Boost continuously (even on start screen so drawer mic meter responds live)
  const voiceSample = voiceEngine.sample(dt);
  app.voiceLevel = voiceSample.level;
  app.voiceBoost = voiceSample.boost;
  app.voiceShouting = voiceSample.isShouting;
  ui.updateVoiceHud({
    micEnabled: voiceEngine.isMicEnabled(),
    voiceEnabled: voiceEngine.isVoiceEnabled(),
    level: app.voiceLevel,
    boost: app.voiceBoost,
    isShouting: app.voiceShouting,
    lastCommand: app.lastVoiceCommand,
    statusText: app.voiceStatusText,
  });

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
          getCompositeSettings(),
          app.isDemo,
          getCoverTransform
        );
      });
    }
    return;
  }

  // Capture Body Flicker afterimage frame before clearing canvas so Demo/Dark modes echo cleanly too
  if (app.settings.afterimageEnabled) {
    const useVideoSource =
      !app.isDemo &&
      app.settings.backgroundMode === "webcam" &&
      dom.video.readyState >= 2 &&
      dom.video.videoWidth > 0 &&
      dom.video.srcObject;
    if (useVideoSource) {
      EFFECTS.afterimage.capture(
        dom.video,
        app.viewWidth,
        app.viewHeight,
        app.mirror,
        null,
        app.lastMotionEnergy,
        dt
      );
    } else {
      EFFECTS.afterimage.capture(
        dom.canvas,
        app.viewWidth,
        app.viewHeight,
        false,
        null,
        Math.max(0.35, app.lastMotionEnergy),
        dt
      );
    }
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

  // 1. Body Flicker (Shunshin) Afterimage Trails (behind VFX)
  if (app.settings.afterimageEnabled) {
    EFFECTS.afterimage.draw(ctx, app.viewWidth, app.viewHeight, 1.0, activeTheme);
  }

  // 2. Tsukuyomi World Background (crimson sky wash + Blood Moon behind effects)
  EFFECTS.tsukuyomi.drawBackground(ctx, app.viewWidth, app.viewHeight, app.elapsedTime);

  // 3. Torso-Anchored Body Aura (Susanoo Ribcage / Tailed-Beast Cloak)
  EFFECTS.aura.draw(ctx, app.elapsedTime, activeTheme);

  // 4. Anime Dojutsu Eye VFX (7 styles + Dual-Eye + Byakugan veins + Amaterasu)
  EFFECTS.eye.draw(ctx, app.elapsedTime, app.faceState, app.settings);

  // 5. Mouth-Open Katon Fire Breath
  EFFECTS.fireBreath.draw(ctx, app.elapsedTime, activeTheme);

  // 6. Pinch-to-Draw Chakra Calligraphy Runes & Shattering Embers
  EFFECTS.calligraphy.draw(ctx, app.elapsedTime, activeTheme);

  // 7. Per-Hand Elemental Effects (Hand 1 & Hand 2 independently, preserving layer order)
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

  // 8. Swipe-to-Launch Projectiles
  EFFECTS.projectiles.draw(ctx, app.elapsedTime, activeTheme);

  // 9. Fire + Water Steam Burst & Mid-Air Steam Explosions
  EFFECTS.steam.draw(ctx, app.elapsedTime, activeTheme);

  // 10. Elemental Fusions (Inferno, Storm, Frost, Plasma) & Shadow Clone POOF
  EFFECTS.combos.draw(ctx, app.elapsedTime, activeTheme);

  // 11. Arcade Mini-Game Targets, Kunai, Armored Boulders & Score Popups
  if (app.settings.arcadeMode !== "off") {
    arcadeEngine.draw(ctx, app.elapsedTime, activeTheme);
  }

  // 12. Tsukuyomi Foreground (flapping silhouetted crows + crimson ash motes)
  EFFECTS.tsukuyomi.drawForeground(ctx, app.viewWidth, app.viewHeight, app.elapsedTime);

  ctx.restore();

  // 13. Sakuga Impact Frames & Manga Speed Lines (full-screen crisp overlay)
  EFFECTS.impact.draw(ctx, app.viewWidth, app.viewHeight, app.elapsedTime);

  // 14. Optional Hand / Eye / Mouth / Pinch / Torso / Mic Debug Overlay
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
      app.activeCombos,
      {
        voiceBoost: app.voiceBoost,
        micEnabled: voiceEngine.isMicEnabled(),
        isShouting: app.voiceShouting,
      }
    );
  }

  // 15. Push composite frame to .webm Video Recorder if recording
  if (recorder.isRecording()) {
    recorder.pushFrame((rCtx, rW, rH) => {
      drawCompositeFrame(
        rCtx,
        rW,
        rH,
        dom.video,
        dom.canvas,
        getCompositeSettings(),
        app.isDemo,
        getCoverTransform
      );
    });
  }
}

/* ============================================================================
   7. ACTIONS, VOICE COMMAND DISPATCH, MANGA BOOTH & CUSTOM BUILDER
   ============================================================================ */
function toggleMirror() {
  app.mirror = !app.mirror;
  for (const slot of app.handSlots) slot.points = null;
  app.faceState.hasFace = false;
  app.faceState.eyes.right.valid = false;
  app.faceState.eyes.left.valid = false;
  EFFECTS.afterimage.reset();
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
  app.activeCustomPresetId = "";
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

function setTsukuyomiManual(enabled, announce = false) {
  const next = Boolean(enabled);
  app.settings.tsukuyomiManual = next;
  if (!next) {
    app.tsukuyomiActive = false;
    ui.setTsukuyomiVisual(false);
  }
  syncUI();
  persistCurrentSettings();
  if (announce) {
    ui.showToast(next ? "Tsukuyomi World Activated" : "Tsukuyomi World Off");
  }
}

function toggleTsukuyomiManual() {
  setTsukuyomiManual(!app.settings.tsukuyomiManual, true);
}

function setAuraMode(mode, announce = false) {
  if (!AURA_LABELS[mode]) return;
  const changed = app.settings.auraMode !== mode;
  app.settings.auraMode = mode;
  if (mode === "off") {
    EFFECTS.aura.reset();
  } else if (changed) {
    const banner = jutsuTracker.recordEvent(mode, app.elapsedTime);
    if (banner) {
      ui.showJutsuBanner(banner.title, banner.subtitle, banner.accentColor);
    }
  }
  syncUI();
  persistCurrentSettings();
  if (announce) {
    ui.showToast(`Body Aura: ${AURA_LABELS[mode]}`);
  }
}

function cycleAuraMode() {
  const idx = AURA_ORDER.indexOf(app.settings.auraMode);
  const next = AURA_ORDER[(idx + 1) % AURA_ORDER.length];
  setAuraMode(next, true);
}

function setArcadeMode(mode, announce = false) {
  if (!ARCADE_LABELS[mode]) return;
  app.settings.arcadeMode = mode;
  arcadeEngine.setMode(mode);
  syncUI();
  persistCurrentSettings();
  if (announce) {
    ui.showToast(`Arcade Mode: ${ARCADE_LABELS[mode]}`);
  }
}

function cycleArcadeMode() {
  const idx = ARCADE_ORDER.indexOf(app.settings.arcadeMode);
  const next = ARCADE_ORDER[(idx + 1) % ARCADE_ORDER.length];
  setArcadeMode(next, true);
}

async function setMicBoostEnabled(enabled) {
  if (enabled) {
    if (!voiceEngine.isMicSupported()) {
      ui.showToast("Microphone boost is not supported in this browser");
      syncUI();
      return;
    }
    const ok = await voiceEngine.enableMicBoost();
    if (ok) {
      ui.showToast("Mic Shout Power-Up ON — shout to supercharge jutsu!");
    } else {
      const errMsg = voiceEngine.getLastMicError?.() || "Microphone permission denied";
      ui.showToast(`Mic Boost unavailable: ${errMsg}`);
    }
  } else {
    voiceEngine.disableMicBoost();
    ui.showToast("Mic Shout Power-Up OFF");
  }
  syncUI();
}

function handleVoiceCommand(cmd, transcript = "") {
  if (!cmd || !cmd.type) return;
  const label = transcript ? transcript.trim().slice(0, 26) : cmd.value || cmd.type;
  app.lastVoiceCommand = label;

  switch (cmd.type) {
    case "eyeStyle":
      setEyeStyle(cmd.value, true);
      break;
    case "tsukuyomi":
      if (cmd.value === "on") setTsukuyomiManual(true, true);
      else if (cmd.value === "off") setTsukuyomiManual(false, true);
      else toggleTsukuyomiManual();
      break;
    case "aura":
      setAuraMode(cmd.value, true);
      break;
    case "arcade":
      setArcadeMode(cmd.value, true);
      break;
    case "calligraphyIgnite":
      igniteCalligraphy(app.viewWidth * 0.5, app.viewHeight * 0.5, true);
      break;
    case "snapshot":
      triggerSnapshot();
      break;
    case "mangaStrip":
      triggerMangaBooth();
      break;
    case "theme":
      setChakraTheme(cmd.value, true);
      break;
    case "preset":
      applyBuilderPreset(cmd.value, true);
      break;
    default:
      break;
  }
}

function setVoiceCommandsEnabled(enabled) {
  if (enabled) {
    if (!voiceEngine.isVoiceSupported()) {
      app.voiceStatusText = "Web Speech API not supported in this browser";
      ui.showToast("Voice commands require Chrome, Edge, or Safari Web Speech API");
      syncUI();
      return;
    }
    const started = voiceEngine.enableVoiceCommands(handleVoiceCommand, (status) => {
      if (!status) return;
      if (status.state === "listening") {
        app.voiceStatusText = "Listening for ninja commands…";
      } else if (status.state === "command" && status.transcript) {
        app.lastVoiceCommand = status.transcript.trim().slice(0, 26);
        app.voiceStatusText = `Heard: “${app.lastVoiceCommand}”`;
      } else if (status.state === "error" || status.state === "warning") {
        app.voiceStatusText = status.message || "Voice recognition warning";
      } else if (status.state === "stopped") {
        app.voiceStatusText = "Voice commands off";
      }
    });
    if (started) {
      app.voiceStatusText = "Listening for ninja commands…";
      ui.showToast('Voice Commands ON — say "Sharingan", "Tsukuyomi", "Susanoo", "Arcade"…');
    } else {
      app.voiceStatusText = "Unable to start voice commands";
      ui.showToast("Unable to start Voice Commands");
    }
  } else {
    voiceEngine.disableVoiceCommands();
    app.voiceStatusText = "Voice commands off";
    app.lastVoiceCommand = "";
    ui.showToast("Voice Commands OFF");
  }
  syncUI();
}

/* --- Custom Element Builder Presets & Share Link --- */
function applyBuilderPreset(presetId, announce = false) {
  const preset = BUILDER_PRESETS && BUILDER_PRESETS[presetId];
  if (!preset) return;
  app.settings.builderPreset = presetId;
  app.settings.customBuilder = sanitizeCustomBuilder(preset, DEFAULT_BUILDER);
  app.activeCustomPresetId = "";
  syncUI();
  persistCurrentSettings();
  if (announce) {
    ui.showToast(`Element Preset: ${preset.label || presetId}`);
  }
}

function updateBuilderSlider(field, value) {
  app.settings.customBuilder = sanitizeCustomBuilder(
    {
      ...app.settings.customBuilder,
      [field]: value,
    },
    DEFAULT_BUILDER
  );
  app.settings.builderPreset = "custom";
  app.activeCustomPresetId = "";
  syncUI();
  persistCurrentSettings();
}

function saveCurrentCustomPreset() {
  const themeLabel = CHAKRA_THEMES[app.settings.chakraTheme]?.label?.split(" ")[0] || "Custom";
  const hue = Math.round(app.settings.customBuilder.hueShift || 0);
  const idx = app.savedCustomPresets.length + 1;
  const label = hue !== 0 ? `${themeLabel} ${hue > 0 ? `+${hue}` : hue}°` : `${themeLabel} #${idx}`;
  const id = `user_${Date.now()}`;

  app.savedCustomPresets = addCustomPreset(
    {
      id,
      label,
      chakraTheme: app.settings.chakraTheme,
      customBuilder: app.settings.customBuilder,
    },
    CUSTOM_PRESETS_STORAGE_KEY
  );
  app.activeCustomPresetId = id;
  renderSavedPresetsUI();
  ui.showToast(`Saved preset “${label}”`);
}

function applySavedCustomPreset(preset) {
  if (!preset) return;
  if (preset.chakraTheme && CHAKRA_THEMES[preset.chakraTheme]) {
    app.settings.chakraTheme = preset.chakraTheme;
  }
  app.settings.customBuilder = sanitizeCustomBuilder(preset.customBuilder, DEFAULT_BUILDER);
  app.settings.builderPreset = "custom";
  app.activeCustomPresetId = preset.id;
  syncUI();
  persistCurrentSettings();
  ui.showToast(`Applied preset “${preset.label}”`);
}

function removeSavedCustomPreset(id) {
  app.savedCustomPresets = deleteCustomPreset(id, CUSTOM_PRESETS_STORAGE_KEY);
  if (app.activeCustomPresetId === id) {
    app.activeCustomPresetId = "";
  }
  renderSavedPresetsUI();
  ui.showToast("Removed saved preset");
}

async function copyShareLink() {
  const query = encodePresetToQuery(app.settings);
  const shareUrl = `${window.location.origin}${window.location.pathname}${query}`;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(shareUrl);
    } else {
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    ui.showToast("Custom preset share link copied!");
  } catch {
    ui.showToast(`Share URL ready: ${query}`);
  }
}

function resetBuilderOnly() {
  app.settings.builderPreset = "default";
  app.settings.customBuilder = sanitizeCustomBuilder(DEFAULT_BUILDER);
  app.activeCustomPresetId = "";
  syncUI();
  persistCurrentSettings();
  ui.showToast("Element Builder reset");
}

/* --- Snapshot PNG, 3s Timer, 3-Panel Manga Photo Booth & .webm Recorder --- */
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
    tsukuyomiActive: app.tsukuyomiActive,
    tsukuyomiIntensity: app.tsukuyomiIntensity,
    isDemo: app.isDemo,
    getCoverTransform,
    onSaved: () => ui.showToast("Snapshot saved as PNG"),
  });
}

function triggerTimerSnapshot() {
  if (mangaBooth.isActive()) {
    mangaBooth.cancel();
  }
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

function detectMangaPanelCaption(panelIndex) {
  if (app.tsukuyomiActive || app.tsukuyomiIntensity > 0.35) {
    return { sfxText: "TSUKUYOMI!", subText: "GENJUTSU DOMAIN", accent: "#dc2626" };
  }
  if (app.activeCombos?.activeFusion) {
    const type = app.activeCombos.activeFusion.type;
    const fusionMap = {
      inferno: { sfxText: "INFERNO!", subText: "FIRE + WIND FUSION", accent: "#f97316" },
      storm: { sfxText: "STORM!", subText: "WATER + LIGHTNING", accent: "#38bdf8" },
      frost: { sfxText: "HYOTON!", subText: "ICE STYLE FUSION", accent: "#67e8f9" },
      plasma: { sfxText: "PLASMA!", subText: "FIRE + LIGHTNING", accent: "#d946ef" },
    };
    if (fusionMap[type]) return fusionMap[type];
  }
  if (app.odamaActive) {
    return { sfxText: "ODAMA!", subText: "GIANT RASENGAN", accent: "#38bdf8" };
  }
  if (app.settings.fireBreathEnabled && app.faceState.mouth?.fireBreathActive) {
    return { sfxText: "KATON!", subText: "GREAT FIREBALL BREATH", accent: "#ff6b1a" };
  }
  if (EFFECTS.eye.isAnyActive()) {
    const eyeMap = {
      mangekyo: { sfxText: "MANGEKYŌ!", subText: "AMATERASU EYE", accent: "#ef4444" },
      sharingan: { sfxText: "SHARINGAN!", subText: "THREE TOMOE", accent: "#ef4444" },
      rinnegan: { sfxText: "RINNEGAN!", subText: "SIX PATHS", accent: "#a855f7" },
      byakugan: { sfxText: "BYAKUGAN!", subText: "ALL-SEEING EYE", accent: "#d8b4fe" },
      sage: { sfxText: "SAGE MODE!", subText: "NATURE CHAKRA", accent: "#f59e0b" },
      six_paths: { sfxText: "SIX PATHS!", subText: "DIVINE CHAKRA", accent: "#facc15" },
      dual_split: { sfxText: "DUAL EYE!", subText: "SHARINGAN × RINNEGAN", accent: "#c084fc" },
    };
    if (eyeMap[app.settings.eyeStyle]) return eyeMap[app.settings.eyeStyle];
  }
  if (app.settings.auraMode === "susanoo") {
    return { sfxText: "SUSANOO!", subText: "CHAKRA RIBCAGE", accent: "#8b5cf6" };
  }
  if (app.settings.auraMode === "cloak") {
    return { sfxText: "KURAMA!", subText: "TAILED-BEAST CLOAK", accent: "#f97316" };
  }
  if (EFFECTS.calligraphy.getStrokeCount() > 0) {
    return { sfxText: "FUINJUTSU!", subText: "CHAKRA CALLIGRAPHY", accent: "#f472b6" };
  }

  const activeEffects = app.handSlots.map((s) => s.activeEffectId).filter(Boolean);
  const effectMap = {
    fire: { sfxText: "KATON!", subText: "FIREBALL JUTSU", accent: "#ff6b1a" },
    water: { sfxText: "SUITON!", subText: "WATER BRIDGE", accent: "#22d3ee" },
    lightning: { sfxText: "CHIDORI!", subText: "LIGHTNING BLADE", accent: "#60a5fa" },
    wind: { sfxText: "FUUTON!", subText: "WIND VORTEX", accent: "#34d399" },
    rasengan: { sfxText: "RASENGAN!", subText: "SPIRAL CHAKRA ORB", accent: "#38bdf8" },
    fist: { sfxText: "SMASH!", subText: "CHAKRA SHOCKWAVE", accent: "#f59e0b" },
  };
  if (activeEffects.length > 0 && effectMap[activeEffects[0]]) {
    return effectMap[activeEffects[0]];
  }

  const fallbacks = [
    { sfxText: "CHARGE!", subText: "CHAKRA RISING", accent: "#8b2bff" },
    { sfxText: "STRIKE!", subText: "NINJA STANCE", accent: "#38bdf8" },
    { sfxText: "FINISHER!", subText: "ULTIMATE JUTSU", accent: "#f97316" },
  ];
  return fallbacks[panelIndex % fallbacks.length];
}

function triggerMangaBooth() {
  if (ui.isCountdownActive()) {
    ui.cancelSnapshotCountdown();
  }
  if (mangaBooth.isActive()) {
    mangaBooth.cancel();
    ui.setMangaBoothActive(false);
    ui.hideCountdownOverlay();
    ui.showToast("Manga Photo Booth cancelled");
    return;
  }

  ui.setMangaBoothActive(true);
  mangaBooth.start({
    captureFrameFn: () => {
      const frame = document.createElement("canvas");
      const scale = Math.min(app.dpr, 1280 / Math.max(1, app.viewWidth));
      frame.width = Math.max(2, Math.round(app.viewWidth * scale));
      frame.height = Math.max(2, Math.round(app.viewHeight * scale));
      const fctx = frame.getContext("2d");
      drawCompositeFrame(
        fctx,
        frame.width,
        frame.height,
        dom.video,
        dom.canvas,
        getCompositeSettings(),
        app.isDemo,
        getCoverTransform
      );
      return frame;
    },
    getCaptionFn: (panelIndex) => detectMangaPanelCaption(panelIndex),
    onCountdownTick: ({ count, prompt }) => {
      if (count > 0) {
        ui.showCountdownNumber(count, prompt);
        if (soundEngine.isEnabled()) {
          soundEngine.playCountdownBeep(false);
        }
      } else {
        ui.hideCountdownOverlay();
        ui.triggerScreenFlash("shutter");
        if (soundEngine.isEnabled()) {
          soundEngine.playCountdownBeep(true);
        }
      }
    },
    onPanelCaptured: ({ panelIndex, totalPanels, caption }) => {
      ui.showToast(`Captured Panel ${panelIndex + 1}/${totalPanels} · ${caption?.sfxText || "SNAP!"}`, 1400);
    },
    onComplete: () => {
      ui.setMangaBoothActive(false);
      ui.hideCountdownOverlay();
      ui.showToast("3-Panel Manga Strip saved as PNG!");
    },
    onCancel: () => {
      ui.setMangaBoothActive(false);
      ui.hideCountdownOverlay();
    },
  });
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

  app.settings.tsukuyomiAuto = DEFAULT_SETTINGS.tsukuyomiAuto !== false;
  app.settings.tsukuyomiManual = Boolean(DEFAULT_SETTINGS.tsukuyomiManual);
  app.settings.impactFramesEnabled = DEFAULT_SETTINGS.impactFramesEnabled !== false;
  app.settings.auraMode = DEFAULT_SETTINGS.auraMode || "off";
  app.settings.afterimageEnabled = Boolean(DEFAULT_SETTINGS.afterimageEnabled);
  app.settings.calligraphyEnabled = DEFAULT_SETTINGS.calligraphyEnabled !== false;
  app.settings.arcadeMode = DEFAULT_SETTINGS.arcadeMode || "off";
  app.settings.facingMode = DEFAULT_SETTINGS.facingMode || "user";
  app.settings.builderPreset = DEFAULT_SETTINGS.builderPreset || "default";
  app.settings.customBuilder = sanitizeCustomBuilder(DEFAULT_BUILDER);
  app.activeCustomPresetId = "";

  arcadeEngine.setMode(app.settings.arcadeMode);
  EFFECTS.aura.reset();
  EFFECTS.afterimage.reset();
  EFFECTS.tsukuyomi.reset();
  ui.setTsukuyomiVisual(false);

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

/* ============================================================================
   8. DOM EVENT LISTENERS
   ============================================================================ */
// Start / Camera / Demo / Flip controls
dom.heroStartBtn.addEventListener("click", startCamera);

dom.cameraToggleBtn.addEventListener("click", () => {
  if (app.isRunning) stopCamera();
  else startCamera();
});


if (dom.flipCameraBtn) {
  dom.flipCameraBtn.addEventListener("click", flipCamera);
}


// Error overlay actions
dom.errorRetryBtn.addEventListener("click", startCamera);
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

// Top-right snapshot, 3s timer, Manga Booth, record video & settings drawer
dom.snapshotBtn.addEventListener("click", triggerSnapshot);
if (dom.timerSnapshotBtn) {
  dom.timerSnapshotBtn.addEventListener("click", triggerTimerSnapshot);
}
if (dom.mangaBoothBtn) {
  dom.mangaBoothBtn.addEventListener("click", triggerMangaBooth);
}
if (dom.recordBtn) {
  dom.recordBtn.addEventListener("click", toggleRecording);
}
dom.settingsToggleBtn.addEventListener("click", () => {
  ui.setDrawerOpen(!ui.isDrawerOpen());
});
dom.settingsCloseBtn.addEventListener("click", () => ui.setDrawerOpen(false));

// v3 Cinematics & Aura drawer controls
if (dom.tsukuyomiManualToggle) {
  dom.tsukuyomiManualToggle.addEventListener("change", () => {
    setTsukuyomiManual(dom.tsukuyomiManualToggle.checked);
  });
}
if (dom.tsukuyomiAutoToggle) {
  dom.tsukuyomiAutoToggle.addEventListener("change", () => {
    app.settings.tsukuyomiAuto = dom.tsukuyomiAutoToggle.checked;
    syncUI();
    persistCurrentSettings();
  });
}
if (dom.impactFramesToggle) {
  dom.impactFramesToggle.addEventListener("change", () => {
    app.settings.impactFramesEnabled = dom.impactFramesToggle.checked;
    if (!app.settings.impactFramesEnabled) EFFECTS.impact.reset();
    syncUI();
    persistCurrentSettings();
  });
}
for (const btn of dom.auraModeButtons) {
  btn.addEventListener("click", () => setAuraMode(btn.dataset.auraMode));
}
if (dom.afterimageToggle) {
  dom.afterimageToggle.addEventListener("change", () => {
    app.settings.afterimageEnabled = dom.afterimageToggle.checked;
    if (!app.settings.afterimageEnabled) EFFECTS.afterimage.reset();
    syncUI();
    persistCurrentSettings();
  });
}
if (dom.calligraphyToggle) {
  dom.calligraphyToggle.addEventListener("change", () => {
    app.settings.calligraphyEnabled = dom.calligraphyToggle.checked;
    if (!app.settings.calligraphyEnabled) EFFECTS.calligraphy.clear();
    syncUI();
    persistCurrentSettings();
  });
}
if (dom.calligraphyIgniteBtn) {
  dom.calligraphyIgniteBtn.addEventListener("click", () => {
    igniteCalligraphy(app.viewWidth * 0.5, app.viewHeight * 0.5, true);
  });
}

// v3 Arcade Mini-Games drawer controls
for (const btn of dom.arcadeModeButtons) {
  btn.addEventListener("click", () => setArcadeMode(btn.dataset.arcadeMode));
}

// v3 Mic & Voice Controls
if (dom.micBoostToggle) {
  dom.micBoostToggle.addEventListener("change", () => {
    setMicBoostEnabled(dom.micBoostToggle.checked);
  });
}
if (dom.voiceCommandsToggle) {
  dom.voiceCommandsToggle.addEventListener("change", () => {
    setVoiceCommandsEnabled(dom.voiceCommandsToggle.checked);
  });
}

// v3 Custom Element Builder controls
for (const btn of dom.builderPresetButtons) {
  btn.addEventListener("click", () => applyBuilderPreset(btn.dataset.builderPreset));
}
if (dom.builderHueSlider) {
  dom.builderHueSlider.addEventListener("input", () => {
    updateBuilderSlider("hueShift", parseFloat(dom.builderHueSlider.value));
  });
}
if (dom.builderGlowSlider) {
  dom.builderGlowSlider.addEventListener("input", () => {
    updateBuilderSlider("glowScale", parseFloat(dom.builderGlowSlider.value));
  });
}
if (dom.builderDensitySlider) {
  dom.builderDensitySlider.addEventListener("input", () => {
    updateBuilderSlider("densityScale", parseFloat(dom.builderDensitySlider.value));
  });
}
if (dom.builderSwirlSlider) {
  dom.builderSwirlSlider.addEventListener("input", () => {
    updateBuilderSlider("swirlScale", parseFloat(dom.builderSwirlSlider.value));
  });
}
if (dom.builderGravitySlider) {
  dom.builderGravitySlider.addEventListener("input", () => {
    updateBuilderSlider("gravityScale", parseFloat(dom.builderGravitySlider.value));
  });
}
if (dom.builderSaveBtn) {
  dom.builderSaveBtn.addEventListener("click", saveCurrentCustomPreset);
}
if (dom.builderShareBtn) {
  dom.builderShareBtn.addEventListener("click", copyShareLink);
}
if (dom.builderResetBtn) {
  dom.builderResetBtn.addEventListener("click", resetBuilderOnly);
}

// Existing v2 Settings drawer controls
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
   9. KEYBOARD SHORTCUTS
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
    if (mangaBooth.isActive()) {
      mangaBooth.cancel();
      ui.setMangaBoothActive(false);
      ui.hideCountdownOverlay();
      handled = true;
    }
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
  if (key === "f") {
    event.preventDefault();
    flipCamera();
  } else if (key === "m") {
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
  } else if (key === "g") {
    event.preventDefault();
    triggerMangaBooth();
  } else if (key === "r") {
    event.preventDefault();
    toggleRecording();
  } else if (key === "b") {
    event.preventDefault();
    cycleBackgroundMode();
  } else if (key === "c") {
    event.preventDefault();
    cycleChakraTheme();
  } else if (key === "u") {
    event.preventDefault();
    toggleTsukuyomiManual();
  } else if (key === "a") {
    event.preventDefault();
    cycleAuraMode();
  } else if (key === "v") {
    event.preventDefault();
    setMicBoostEnabled(!voiceEngine.isMicEnabled());
  } else if (key === "x") {
    event.preventDefault();
    igniteCalligraphy(app.viewWidth * 0.5, app.viewHeight * 0.5, true);
  } else if (key === "k") {
    event.preventDefault();
    cycleArcadeMode();
  } else if (key >= "1" && key <= "6") {
    const idx = parseInt(key, 10) - 1;
    const style = EYE_SHORTCUT_KEYS[idx];
    if (style) {
      event.preventDefault();
      setEyeStyle(style, true);
    }
  }
});

// Release webcam, mic, speech recognition & active recordings cleanly on page close/reload
window.addEventListener("beforeunload", () => {
  if (recorder.isRecording()) {
    recorder.stop();
  }
  if (mangaBooth.isActive()) {
    mangaBooth.cancel();
  }
  voiceEngine.dispose();
  stopCameraTracksOnly();
});

/* ============================================================================
   10. URL QUERY PARAMS (SHAREABLE DEMO & CUSTOM ELEMENT BUILDER LINKS)
   Supports: ?style=...&theme=...&bg=...&dual=1&dots=1&tsukuyomi=1&aura=...&arcade=...
             &style=mangekyo|sharingan|rinnegan|byakugan|sage|six_paths|dual_split
             &theme=classic|amaterasu|cyber|golden|crimson
             &bg=webcam|dark|greenscreen
             &dual=1&dots=1&quality=low|medium|high
             &tsukuyomi=1&aura=susanoo|cloak&arcade=targets|seals&afterimage=1
             &preset=default|sakura|galaxy|emerald|solar&hue=...&glow=...&density=...&swirl=...&gravity=...
   ============================================================================ */
function applyUrlQueryParams() {
  const params = new URLSearchParams(window.location.search);

  const style = params.get("style");
  if (style && EYE_STYLE_LABELS[style]) {
    app.settings.eyeStyle = style;
  }

  const presetDecoded = decodePresetFromQuery(params);
  if (presetDecoded.chakraTheme && CHAKRA_THEMES[presetDecoded.chakraTheme]) {
    app.settings.chakraTheme = presetDecoded.chakraTheme;
  }
  if (presetDecoded.customBuilder) {
    app.settings.customBuilder = presetDecoded.customBuilder;
    app.settings.builderPreset = presetDecoded.builderPreset || "custom";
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

  const tsukuParam = params.get("tsukuyomi");
  if (tsukuParam === "1" || tsukuParam === "true") {
    app.settings.tsukuyomiManual = true;
  } else if (tsukuParam === "0" || tsukuParam === "false") {
    app.settings.tsukuyomiManual = false;
  }

  const auraParam = params.get("aura");
  if (auraParam && AURA_LABELS[auraParam]) {
    app.settings.auraMode = auraParam;
  }

  const afterimageParam = params.get("afterimage");
  if (afterimageParam === "1" || afterimageParam === "true") {
    app.settings.afterimageEnabled = true;
  } else if (afterimageParam === "0" || afterimageParam === "false") {
    app.settings.afterimageEnabled = false;
  }

  const arcadeParam = params.get("arcade");
  if (arcadeParam && ARCADE_LABELS[arcadeParam]) {
    app.settings.arcadeMode = arcadeParam;
    arcadeEngine.setMode(arcadeParam);
  }

  if (params.get("dots") === "1" || params.get("debug") === "1") {
    app.showDebug = true;
  }

  syncUI();
  ui.updateTransportButtons({ isRunning: false, isStarting: false, isDemo: false });
}

applyUrlQueryParams();
requestAnimationFrame(animate);
