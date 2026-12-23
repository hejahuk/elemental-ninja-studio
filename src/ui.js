/**
 * DOM references, status pill/badge controller, settings drawer sync,
 * Arcade Mini-Game HUD, Mic/Voice Live Pill, Tsukuyomi video filter sync,
 * Anime Jutsu Combo Banner, 3s Pose & Manga Booth Countdown overlay,
 * Custom Element Builder controls, Recording indicator, Background Modes,
 * friendly error overlays, toast notifications, shared composite frame
 * renderer (with Tsukuyomi B&W filter fidelity), and Snapshot PNG export.
 */

import { getCoverTransform as defaultGetCoverTransform } from "./mapping.js";

const EFFECT_LABELS = {
  fire: "Fireball",
  water: "Water",
  lightning: "Lightning",
  wind: "Wind",
  rasengan: "Rasengan",
  fist: "Chakra Fist",
};

/**
 * Collect all DOM elements used across the Elemental Ninja Studio interface.
 */
export function getDomRefs() {
  return {
    stage: document.getElementById("stage"),
    video: document.getElementById("webcam"),
    canvas: document.getElementById("fx-canvas"),
    shutterFlash: document.getElementById("shutter-flash"),
    toast: document.getElementById("toast"),

    // Countdown & Anime Jutsu Combo Banner overlays
    countdownOverlay: document.getElementById("countdownOverlay"),
    countdownNumber: document.getElementById("countdownNumber"),
    countdownSub: document.getElementById("countdownSub"),
    jutsuBanner: document.getElementById("jutsuBanner"),
    jutsuBannerTitle: document.getElementById("jutsuBannerTitle"),
    jutsuBannerSubtitle: document.getElementById("jutsuBannerSubtitle"),

    // Status pill
    h1Dot: document.getElementById("h1-dot"),
    h1Label: document.getElementById("h1-label"),
    h2Dot: document.getElementById("h2-dot"),
    h2Label: document.getElementById("h2-label"),
    eyeDot: document.getElementById("eye-dot"),
    eyeLabel: document.getElementById("eye-label"),
    cameraStatus: document.getElementById("camera-status"),
    fpsReadout: document.getElementById("fps-readout"),

    // Live Arcade Mini-Game HUD
    arcadeHud: document.getElementById("arcadeHud"),
    arcadeModeTag: document.getElementById("arcadeModeTag"),
    arcadeScore: document.getElementById("arcadeScore"),
    arcadeComboBadge: document.getElementById("arcadeComboBadge"),
    arcadeHighScore: document.getElementById("arcadeHighScore"),
    arcadeTargetsStats: document.getElementById("arcadeTargetsStats"),
    arcadeHitsCount: document.getElementById("arcadeHitsCount"),
    arcadeDeflectsCount: document.getElementById("arcadeDeflectsCount"),
    arcadeShattersCount: document.getElementById("arcadeShattersCount"),
    arcadeSealsPanel: document.getElementById("arcadeSealsPanel"),
    arcadeSealChain: document.getElementById("arcadeSealChain"),
    arcadeRoundLabel: document.getElementById("arcadeRoundLabel"),
    arcadeTimerFill: document.getElementById("arcadeTimerFill"),
    arcadeTimerLabel: document.getElementById("arcadeTimerLabel"),

    // Live Mic / Voice HUD pill
    voiceHud: document.getElementById("voiceHud"),
    voiceHudDot: document.getElementById("voiceHudDot"),
    voiceHudMeterGroup: document.getElementById("voiceHudMeterGroup"),
    voiceHudLevelFill: document.getElementById("voiceHudLevelFill"),
    voiceHudBoostPct: document.getElementById("voiceHudBoostPct"),
    voiceHudSep: document.getElementById("voiceHudSep"),
    voiceHudCmd: document.getElementById("voiceHudCmd"),

    // Overlays
    overlayBackdrop: document.getElementById("overlay-backdrop"),
    startPanel: document.getElementById("start-panel"),
    loadingPanel: document.getElementById("loading-panel"),
    loadingText: document.getElementById("loading-text"),
    loadingSubtext: document.getElementById("loading-subtext"),
    errorPanel: document.getElementById("error-panel"),
    errorBadge: document.getElementById("error-badge"),
    errorTitle: document.getElementById("error-title"),
    errorMessage: document.getElementById("error-message"),
    errorTips: document.getElementById("error-tips"),
    errorRetryBtn: document.getElementById("error-retry-btn"),
    errorDemoBtn: document.getElementById("error-demo-btn"),
    errorDismissBtn: document.getElementById("error-dismiss-btn"),

    // Start card & bottom toolbar
    heroStartBtn: document.getElementById("hero-start-btn"),
    heroDemoBtn: document.getElementById("hero-demo-btn"),
    cameraToggleBtn: document.getElementById("camera-toggle-btn"),
    cameraBtnLabel: document.getElementById("camera-btn-label"),
    demoToggleBtn: document.getElementById("demo-toggle-btn"),
    demoBtnLabel: document.getElementById("demo-btn-label"),
    flipCameraBtn: document.getElementById("flip-camera-btn"),
    mirrorToggleBtn: document.getElementById("mirror-toggle-btn"),
    soundToggleBtn: document.getElementById("sound-toggle-btn"),
    debugToggleBtn: document.getElementById("debug-toggle-btn"),
    qualityButtons: Array.from(document.querySelectorAll(".quality-btn")),

    // Demo scene selector bar (13 scenes)
    demoBarWrap: document.getElementById("demo-bar-wrap"),
    demoChips: Array.from(document.querySelectorAll(".demo-chip")),

    // Top-right tools & settings drawer
    snapshotBtn: document.getElementById("snapshot-btn"),
    timerSnapshotBtn: document.getElementById("timer-snapshot-btn"),
    mangaBoothBtn: document.getElementById("manga-booth-btn"),
    recordBtn: document.getElementById("record-btn"),
    recordLabel: document.getElementById("record-label"),
    settingsToggleBtn: document.getElementById("settings-toggle-btn"),
    settingsCloseBtn: document.getElementById("settings-close-btn"),
    settingsDrawer: document.getElementById("settings-drawer"),

    // Cinematics & Aura drawer controls
    tsukuyomiManualToggle: document.getElementById("tsukuyomi-manual-toggle"),
    tsukuyomiAutoToggle: document.getElementById("tsukuyomi-auto-toggle"),
    impactFramesToggle: document.getElementById("impact-frames-toggle"),
    auraModeButtons: Array.from(document.querySelectorAll(".aura-mode-btn")),
    afterimageToggle: document.getElementById("afterimage-toggle"),
    calligraphyToggle: document.getElementById("calligraphy-toggle"),
    calligraphyIgniteBtn: document.getElementById("calligraphy-ignite-btn"),

    // Arcade Mini-Games drawer controls
    arcadeModeButtons: Array.from(document.querySelectorAll(".arcade-mode-btn")),
    arcadeBestReadout: document.getElementById("arcade-best-readout"),

    // Mic & Voice drawer controls
    micBoostToggle: document.getElementById("mic-boost-toggle"),
    settingsMicFill: document.getElementById("settings-mic-fill"),
    settingsMicVal: document.getElementById("settings-mic-val"),
    voiceCommandsToggle: document.getElementById("voice-commands-toggle"),
    voiceStatusText: document.getElementById("voice-status-text"),

    // Custom Element Builder drawer controls
    builderPresetButtons: Array.from(document.querySelectorAll(".builder-preset-btn")),
    savedPresetsList: document.getElementById("saved-presets-list"),
    builderHueSlider: document.getElementById("builder-hue-slider"),
    builderHueVal: document.getElementById("builder-hue-val"),
    builderGlowSlider: document.getElementById("builder-glow-slider"),
    builderGlowVal: document.getElementById("builder-glow-val"),
    builderDensitySlider: document.getElementById("builder-density-slider"),
    builderDensityVal: document.getElementById("builder-density-val"),
    builderSwirlSlider: document.getElementById("builder-swirl-slider"),
    builderSwirlVal: document.getElementById("builder-swirl-val"),
    builderGravitySlider: document.getElementById("builder-gravity-slider"),
    builderGravityVal: document.getElementById("builder-gravity-val"),
    builderSaveBtn: document.getElementById("builder-save-btn"),
    builderShareBtn: document.getElementById("builder-share-btn"),
    builderResetBtn: document.getElementById("builder-reset-btn"),

    // Existing v2 settings controls
    eyeStyleButtons: Array.from(document.querySelectorAll(".eye-style-btn")),
    eyeLockButtons: Array.from(document.querySelectorAll(".eye-lock-btn")),
    dualEyeToggle: document.getElementById("dual-eye-toggle"),
    chakraThemeButtons: Array.from(document.querySelectorAll(".chakra-theme-btn")),
    backgroundModeButtons: Array.from(document.querySelectorAll(".bg-mode-btn")),
    projectilesToggle: document.getElementById("fx-projectiles-toggle"),
    fireBreathToggle: document.getElementById("fx-firebreath-toggle"),
    amaterasuToggle: document.getElementById("fx-amaterasu-toggle"),
    revealDurationSection: document.getElementById("reveal-duration-section"),
    revealTimerSlider: document.getElementById("reveal-timer-slider"),
    revealTimerVal: document.getElementById("reveal-timer-val"),
    rasenganSensSlider: document.getElementById("rasengan-sens-slider"),
    rasenganSensVal: document.getElementById("rasengan-sens-val"),
    eyeDistSlider: document.getElementById("eye-dist-slider"),
    eyeDistVal: document.getElementById("eye-dist-val"),
    resetDefaultsBtn: document.getElementById("reset-defaults-btn"),
  };
}

/**
 * Draw the dark studio demo backdrop onto an export canvas when no live
 * webcam video frame is available (e.g., Interactive Demo Mode in webcam bg).
 */
function drawDemoBackdrop(octx, w, h, tsukuyomiStrength = 0) {
  octx.fillStyle = "#07070b";
  octx.fillRect(0, 0, w, h);

  if (tsukuyomiStrength > 0.02) {
    const redGlow = octx.createRadialGradient(
      w * 0.5,
      h * 0.44,
      0,
      w * 0.5,
      h * 0.44,
      Math.max(w, h) * 0.56
    );
    redGlow.addColorStop(0, `rgba(153, 27, 27, ${(0.28 * tsukuyomiStrength).toFixed(3)})`);
    redGlow.addColorStop(1, "rgba(7, 7, 11, 0)");
    octx.fillStyle = redGlow;
    octx.fillRect(0, 0, w, h);
    return;
  }

  const purpleGlow = octx.createRadialGradient(
    w * 0.5,
    h * 0.44,
    0,
    w * 0.5,
    h * 0.44,
    Math.max(w, h) * 0.52
  );
  purpleGlow.addColorStop(0, "rgba(124, 58, 237, 0.2)");
  purpleGlow.addColorStop(1, "rgba(7, 7, 11, 0)");
  octx.fillStyle = purpleGlow;
  octx.fillRect(0, 0, w, h);

  const cyanGlow = octx.createRadialGradient(
    w * 0.5,
    h * 0.28,
    0,
    w * 0.5,
    h * 0.28,
    Math.max(w, h) * 0.36
  );
  cyanGlow.addColorStop(0, "rgba(56, 189, 248, 0.09)");
  cyanGlow.addColorStop(1, "rgba(7, 7, 11, 0)");
  octx.fillStyle = cyanGlow;
  octx.fillRect(0, 0, w, h);
}

/**
 * Render a single composite frame (background/mirrored video + Tsukuyomi B&W
 * video filter + VFX overlay) into `octx` at dimensions `w × h`.
 *
 * Shared identically by Snapshot PNG, 3-Panel Manga Photo Booth, and `.webm`
 * Video Recorder so Mirror Mode, Background Mode (`webcam`, `dark`,
 * `greenscreen`), and Tsukuyomi monochrome + crimson visuals match pixel-for-pixel.
 *
 * @param {CanvasRenderingContext2D} octx
 * @param {number} w
 * @param {number} h
 * @param {HTMLVideoElement} video
 * @param {HTMLCanvasElement} overlayCanvas
 * @param {object} settings - `{ mirror, backgroundMode, tsukuyomiActive, tsukuyomiIntensity }`
 * @param {boolean} [isDemo]
 * @param {Function} [getCoverTransform]
 */
export function drawCompositeFrame(
  octx,
  w,
  h,
  video,
  overlayCanvas,
  settings = {},
  isDemo = false,
  getCoverTransform = defaultGetCoverTransform
) {
  const bgMode = settings?.backgroundMode || "webcam";
  const mirror = settings?.mirror !== false;
  const rawTsuku =
    typeof settings?.tsukuyomiIntensity === "number"
      ? settings.tsukuyomiIntensity
      : settings?.tsukuyomiActive
        ? 1
        : 0;
  const tsukuyomiStrength = Math.min(Math.max(rawTsuku, 0), 1);

  if (bgMode === "greenscreen") {
    octx.fillStyle = "#00ff00";
    octx.fillRect(0, 0, w, h);
  } else if (bgMode === "dark") {
    octx.fillStyle = "#07070b";
    octx.fillRect(0, 0, w, h);
  } else {
    const hasLiveVideo =
      !isDemo && video && video.readyState >= 2 && video.videoWidth > 0 && video.srcObject;

    if (hasLiveVideo) {
      octx.fillStyle = "#07070b";
      octx.fillRect(0, 0, w, h);

      const cover = getCoverTransform(video, w, h);
      octx.save();
      if (tsukuyomiStrength > 0.02 && "filter" in octx) {
        const gray = tsukuyomiStrength.toFixed(2);
        const contrast = (1 + 0.42 * tsukuyomiStrength).toFixed(2);
        const brightness = (1 - 0.24 * tsukuyomiStrength).toFixed(2);
        octx.filter = `grayscale(${gray}) contrast(${contrast}) brightness(${brightness})`;
      }
      if (mirror) {
        octx.translate(w, 0);
        octx.scale(-1, 1);
      }
      octx.drawImage(video, cover.offsetX, cover.offsetY, cover.renderedW, cover.renderedH);
      octx.restore();
    } else {
      drawDemoBackdrop(octx, w, h, tsukuyomiStrength);
    }
  }

  // Composite live VFX canvas (including Tsukuyomi crimson Blood Moon & crows) cleanly on top
  if (overlayCanvas && overlayCanvas.width > 0 && overlayCanvas.height > 0) {
    octx.save();
    if ("filter" in octx) octx.filter = "none";
    octx.drawImage(overlayCanvas, 0, 0, w, h);
    octx.restore();
  }
}

/**
 * Merge stage background / <video> (respecting Mirror Mode, Background Mode &
 * Tsukuyomi monochrome filter) + <canvas> VFX overlay into a downloadable PNG.
 *
 * @param {object} options
 */
export function captureSnapshotPng({
  video,
  canvas,
  shutterFlash,
  viewWidth,
  viewHeight,
  dpr,
  mirror,
  backgroundMode = "webcam",
  tsukuyomiActive = false,
  tsukuyomiIntensity = 0,
  isDemo = false,
  getCoverTransform = defaultGetCoverTransform,
  onSaved,
}) {
  const out = document.createElement("canvas");
  const w = Math.max(1, Math.round(viewWidth * dpr));
  const h = Math.max(1, Math.round(viewHeight * dpr));
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d");

  drawCompositeFrame(
    octx,
    w,
    h,
    video,
    canvas,
    { mirror, backgroundMode, tsukuyomiActive, tsukuyomiIntensity },
    isDemo,
    getCoverTransform
  );

  // Brief studio shutter flash
  if (shutterFlash) {
    shutterFlash.classList.remove("is-poof");
    shutterFlash.classList.add("is-flashing");
    requestAnimationFrame(() => {
      setTimeout(() => shutterFlash.classList.remove("is-flashing"), 45);
    });
  }

  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const link = document.createElement("a");
  link.download = `elemental-ninja-${ts}.png`;
  link.href = out.toDataURL("image/png");
  link.click();

  if (typeof onSaved === "function") {
    onSaved();
  }
}

function formatRecTime(seconds) {
  const clamped = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Create a lightweight UI controller bound to the cached DOM elements.
 *
 * @param {ReturnType<typeof getDomRefs>} dom
 */
export function createUIController(dom) {
  let toastTimer = null;
  let bannerTimer = null;
  let countdownInterval = null;
  let countdownActive = false;
  let lastSealSignature = "";
  let lastTsukuyomiFlag = false;

  function showToast(text, durationMs = 2300) {
    if (!dom.toast) return;
    dom.toast.textContent = text;
    dom.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove("is-visible");
    }, durationMs);
  }

  function triggerScreenFlash(type = "shutter") {
    if (!dom.shutterFlash) return;
    const cls = type === "poof" ? "is-poof" : "is-flashing";
    dom.shutterFlash.classList.remove("is-flashing", "is-poof");
    // Force reflow so rapid successive flashes still pulse crisply
    void dom.shutterFlash.offsetWidth;
    dom.shutterFlash.classList.add(cls);
    requestAnimationFrame(() => {
      setTimeout(() => dom.shutterFlash.classList.remove(cls), type === "poof" ? 55 : 45);
    });
  }

  function showJutsuBanner(title, subtitle = "", accentColor = "#8b2bff", durationMs = 2400) {
    if (!dom.jutsuBanner || !title) return;
    if (dom.jutsuBannerTitle) dom.jutsuBannerTitle.textContent = title;
    if (dom.jutsuBannerSubtitle) {
      dom.jutsuBannerSubtitle.textContent = subtitle || "";
      dom.jutsuBannerSubtitle.style.display = subtitle ? "" : "none";
    }
    dom.jutsuBanner.style.setProperty("--banner-accent", accentColor || "#8b2bff");
    dom.jutsuBanner.classList.remove("is-visible");
    dom.jutsuBanner.setAttribute("aria-hidden", "false");
    void dom.jutsuBanner.offsetWidth;
    dom.jutsuBanner.classList.add("is-visible");

    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      dom.jutsuBanner.classList.remove("is-visible");
      dom.jutsuBanner.setAttribute("aria-hidden", "true");
    }, durationMs);
  }

  /**
   * Show or animate a single countdown tick with optional custom subtitle
   * (shared cleanly by the 3s Pose Timer and the 3-Panel Manga Booth).
   */
  function showCountdownNumber(num, subLabel = "Strike your pose!") {
    if (!dom.countdownOverlay) return;
    if (dom.countdownNumber) dom.countdownNumber.textContent = String(num);
    if (dom.countdownSub) {
      dom.countdownSub.textContent = subLabel || "Strike your pose!";
    }
    dom.countdownOverlay.setAttribute("aria-hidden", "false");
    dom.countdownOverlay.classList.add("is-visible");
    dom.countdownOverlay.classList.remove("is-tick");
    void dom.countdownOverlay.offsetWidth;
    dom.countdownOverlay.classList.add("is-tick");
  }

  function hideCountdownOverlay() {
    if (!dom.countdownOverlay) return;
    dom.countdownOverlay.classList.remove("is-visible", "is-tick");
    dom.countdownOverlay.setAttribute("aria-hidden", "true");
  }

  function cancelSnapshotCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    countdownActive = false;
    hideCountdownOverlay();
    if (dom.timerSnapshotBtn) {
      dom.timerSnapshotBtn.setAttribute("aria-pressed", "false");
    }
  }

  function isCountdownActive() {
    return countdownActive;
  }

  /**
   * Run a crisp centered `3 → 2 → 1` pose countdown, firing `onBeep(remaining, isFinal)`
   * on each tick and `onCapture()` when the timer reaches 0.
   */
  function startSnapshotCountdown(seconds = 3, onBeep, onCapture) {
    if (countdownActive) {
      cancelSnapshotCountdown();
      return () => {};
    }

    let remaining = Math.max(1, Math.round(Number(seconds) || 3));
    countdownActive = true;

    if (dom.timerSnapshotBtn) {
      dom.timerSnapshotBtn.setAttribute("aria-pressed", "true");
    }

    const displayTick = (num) => {
      showCountdownNumber(num, num === 1 ? "Hold steady!" : "Strike your pose!");
    };

    displayTick(remaining);
    if (typeof onBeep === "function") {
      onBeep(remaining, false);
    }

    countdownInterval = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        displayTick(remaining);
        if (typeof onBeep === "function") {
          onBeep(remaining, false);
        }
      } else {
        cancelSnapshotCountdown();
        if (typeof onBeep === "function") {
          onBeep(0, true);
        }
        if (typeof onCapture === "function") {
          onCapture();
        }
      }
    }, 1000);

    return cancelSnapshotCountdown;
  }

  function setMangaBoothActive(active) {
    if (dom.mangaBoothBtn) {
      dom.mangaBoothBtn.setAttribute("aria-pressed", String(Boolean(active)));
    }
  }

  function setRecordingState(active, elapsedSec = 0, maxSec = 15) {
    if (!dom.recordBtn) return;
    const isRec = Boolean(active);
    dom.recordBtn.classList.toggle("is-recording", isRec);
    dom.recordBtn.setAttribute("aria-pressed", String(isRec));
    if (dom.recordLabel) {
      dom.recordLabel.textContent = `REC ${formatRecTime(elapsedSec)}`;
    }
    dom.recordBtn.title = isRec
      ? `Stop Recording (${formatRecTime(elapsedSec)} / ${formatRecTime(maxSec)}) (R)`
      : `Record Video up to ${maxSec}s .webm (R)`;
  }

  function applyBackgroundMode(mode = "webcam") {
    const normalized = mode === "dark" || mode === "greenscreen" ? mode : "webcam";
    if (dom.stage) {
      dom.stage.dataset.bg = normalized;
      dom.stage.classList.toggle("bg-dark", normalized === "dark");
      dom.stage.classList.toggle("bg-greenscreen", normalized === "greenscreen");
    }
  }

  /**
   * Toggle stark B&W monochrome Tsukuyomi visual filter on `<video>` & stage vignette.
   */
  function setTsukuyomiVisual(active) {
    const flag = Boolean(active);
    if (flag === lastTsukuyomiFlag) return;
    lastTsukuyomiFlag = flag;
    if (dom.video) {
      dom.video.classList.toggle("tsukuyomi-active", flag);
    }
    if (dom.stage) {
      dom.stage.classList.toggle("is-tsukuyomi", flag);
    }
  }

  /**
   * Update live Arcade Mini-Game HUD (`#arcadeHud`) cleanly for Targets & Hand-Seals.
   */
  function updateArcadeHud(hudState) {
    if (!dom.arcadeHud) return;
    const active = Boolean(hudState && hudState.mode && hudState.mode !== "off");
    dom.arcadeHud.classList.toggle("is-visible", active);
    dom.arcadeHud.setAttribute("aria-hidden", String(!active));
    if (!active) return;

    const isSeals = hudState.mode === "seals";
    if (dom.arcadeModeTag) {
      dom.arcadeModeTag.textContent = isSeals ? "HAND-SEAL CHALLENGE" : "TARGET PRACTICE";
    }
    if (dom.arcadeScore) {
      dom.arcadeScore.textContent = String(Math.max(0, Math.round(hudState.score || 0)));
    }
    if (dom.arcadeHighScore) {
      dom.arcadeHighScore.textContent = String(Math.max(0, Math.round(hudState.highScore || 0)));
    }
    if (dom.arcadeComboBadge) {
      const combo = Math.max(1, Math.round(hudState.combo || 1));
      const showCombo = combo > 1;
      dom.arcadeComboBadge.classList.toggle("is-active", showCombo);
      dom.arcadeComboBadge.setAttribute("aria-hidden", String(!showCombo));
      if (showCombo) {
        dom.arcadeComboBadge.textContent = `x${combo}`;
      }
    }

    if (dom.arcadeTargetsStats) {
      dom.arcadeTargetsStats.classList.toggle("is-hidden", isSeals);
    }
    if (dom.arcadeSealsPanel) {
      dom.arcadeSealsPanel.classList.toggle("is-visible", isSeals);
      dom.arcadeSealsPanel.setAttribute("aria-hidden", String(!isSeals));
    }

    if (!isSeals) {
      if (dom.arcadeHitsCount) dom.arcadeHitsCount.textContent = String(hudState.hits || 0);
      if (dom.arcadeDeflectsCount) dom.arcadeDeflectsCount.textContent = String(hudState.deflects || 0);
      if (dom.arcadeShattersCount) dom.arcadeShattersCount.textContent = String(hudState.shatters || 0);
    } else {
      const chain = Array.isArray(hudState.sealChain) ? hudState.sealChain : [];
      const sig = chain
        .map((s) => `${s.gesture || s.label}:${s.done ? 1 : 0}:${s.current ? 1 : 0}`)
        .join("|");
      if (dom.arcadeSealChain && sig !== lastSealSignature) {
        lastSealSignature = sig;
        dom.arcadeSealChain.textContent = "";
        for (let i = 0; i < chain.length; i++) {
          const item = chain[i];
          const badge = document.createElement("span");
          const stateCls = item.done ? "is-done" : item.current ? "is-current" : "is-pending";
          badge.className = `seal-badge ${stateCls}`;

          const stepSpan = document.createElement("span");
          stepSpan.className = "seal-badge-step";
          stepSpan.textContent = item.done ? "✓" : `${i + 1}.`;

          const labelSpan = document.createElement("span");
          labelSpan.textContent = item.icon ? `${item.icon} ${item.label}` : item.label || item.gesture;

          badge.appendChild(stepSpan);
          badge.appendChild(labelSpan);
          dom.arcadeSealChain.appendChild(badge);
        }
      }

      if (dom.arcadeRoundLabel) {
        dom.arcadeRoundLabel.textContent = `Round ${Math.max(1, hudState.round || 1)}`;
      }
      const timeMax = Math.max(0.1, Number(hudState.timeMax) || 12);
      const timeLeft = Math.max(0, Number(hudState.timeLeft) || 0);
      const ratio = Math.min(1, timeLeft / timeMax);
      if (dom.arcadeTimerLabel) {
        dom.arcadeTimerLabel.textContent = `${timeLeft.toFixed(1)}s`;
      }
      if (dom.arcadeTimerFill) {
        dom.arcadeTimerFill.style.width = `${(ratio * 100).toFixed(1)}%`;
        dom.arcadeTimerFill.classList.toggle("is-warning", ratio <= 0.45 && ratio > 0.22);
        dom.arcadeTimerFill.classList.toggle("is-danger", ratio <= 0.22);
      }
    }
  }

  function updateArcadeHighScores(scores = {}) {
    if (!dom.arcadeBestReadout) return;
    const tBest = Math.max(0, Math.round(scores.targetsHighScore || 0));
    const sBest = Math.max(0, Math.round(scores.sealsHighScore || 0));
    dom.arcadeBestReadout.innerHTML =
      `Targets Best: <strong>${tBest}</strong> &bull; Seals Best: <strong>${sBest}</strong>`;
  }

  /**
   * Update live Mic / Voice HUD pill (`#voiceHud`) and drawer level bar cleanly.
   */
  function updateVoiceHud({
    micEnabled = false,
    voiceEnabled = false,
    level = 0,
    boost = 0,
    isShouting = false,
    lastCommand = "",
    statusText = "",
  } = {}) {
    const pct = Math.min(100, Math.max(0, Math.round(level * 100)));
    const boostPct = Math.min(100, Math.max(0, Math.round(boost * 100)));

    // Settings drawer mic meter & voice status text
    if (dom.settingsMicFill) {
      dom.settingsMicFill.style.width = `${micEnabled ? pct : 0}%`;
    }
    if (dom.settingsMicVal) {
      dom.settingsMicVal.textContent = micEnabled ? `${boostPct}%` : "0%";
    }
    if (dom.voiceStatusText) {
      const note = statusText || (voiceEnabled ? "Listening for ninja commands…" : "Voice commands off");
      dom.voiceStatusText.textContent = note;
      dom.voiceStatusText.classList.toggle("is-active", Boolean(voiceEnabled));
    }

    if (!dom.voiceHud) return;
    const showHud = Boolean(micEnabled || voiceEnabled);
    dom.voiceHud.classList.toggle("is-visible", showHud);
    dom.voiceHud.setAttribute("aria-hidden", String(!showHud));
    if (!showHud) return;

    dom.voiceHud.classList.toggle("is-shouting", Boolean(micEnabled && isShouting));

    if (dom.voiceHudMeterGroup) {
      dom.voiceHudMeterGroup.classList.toggle("is-hidden", !micEnabled);
    }
    if (dom.voiceHudLevelFill) {
      dom.voiceHudLevelFill.style.width = `${pct}%`;
    }
    if (dom.voiceHudBoostPct) {
      dom.voiceHudBoostPct.textContent = boostPct > 0 ? `+${boostPct}%` : "0%";
    }

    const showCmd = Boolean(voiceEnabled);
    if (dom.voiceHudSep) {
      dom.voiceHudSep.classList.toggle("is-hidden", !(micEnabled && showCmd));
    }
    if (dom.voiceHudCmd) {
      dom.voiceHudCmd.classList.toggle("is-hidden", !showCmd);
      if (showCmd) {
        dom.voiceHudCmd.textContent = lastCommand ? `“${lastCommand}”` : "Voice Listening…";
      }
    }
  }

  /**
   * Render user-saved custom element presets cleanly inside `#saved-presets-list`.
   */
  function renderSavedCustomPresets(presets = [], activePresetId = "", onSelect, onDelete) {
    if (!dom.savedPresetsList) return;
    dom.savedPresetsList.textContent = "";
    if (!Array.isArray(presets) || presets.length === 0) return;

    for (const preset of presets) {
      const pill = document.createElement("span");
      pill.className = "saved-preset-pill";
      if (preset.id === activePresetId) {
        pill.style.borderColor = "rgba(196, 181, 253, 0.85)";
        pill.style.background = "rgba(124, 58, 237, 0.36)";
      }

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className = "saved-preset-apply";
      applyBtn.textContent = preset.label;
      applyBtn.title = `Apply custom preset "${preset.label}"`;
      applyBtn.addEventListener("click", () => {
        if (typeof onSelect === "function") onSelect(preset);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "saved-preset-del";
      delBtn.textContent = "×";
      delBtn.title = `Delete preset "${preset.label}"`;
      delBtn.setAttribute("aria-label", `Delete preset ${preset.label}`);
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onDelete === "function") onDelete(preset.id);
      });

      pill.appendChild(applyBtn);
      pill.appendChild(delBtn);
      dom.savedPresetsList.appendChild(pill);
    }
  }

  function formatHandSlotStatus(slot, isOdama, eyeStyle, effectRegistry) {
    if (!slot) return { label: "Idle", state: "idle" };
    if (slot.stableGesture === "eye_cover") {
      return {
        label: "Eye",
        state: eyeStyle || "mangekyo",
      };
    }
    if (slot.activeEffectId === "rasengan" && isOdama) {
      return { label: "Odama", state: "odama" };
    }
    if (slot.activeEffectId) {
      const regEntry = effectRegistry && effectRegistry[slot.activeEffectId];
      const label =
        (regEntry && regEntry.label) ||
        EFFECT_LABELS[slot.activeEffectId] ||
        slot.activeEffectId;
      return { label, state: slot.activeEffectId };
    }
    if (slot.isPinching) {
      return { label: "Pinch", state: "pinch" };
    }
    return { label: "Idle", state: "idle" };
  }

  function updateStatusPill({ handSlots, eyeSummary, odamaActive, eyeStyle, effects }) {
    const s1 = formatHandSlotStatus(handSlots[0], odamaActive, eyeStyle, effects);
    const s2 = formatHandSlotStatus(handSlots[1], odamaActive, eyeStyle, effects);

    dom.h1Dot.dataset.state = s1.state;
    dom.h1Label.textContent = s1.label;
    dom.h2Dot.dataset.state = s2.state;
    dom.h2Label.textContent = s2.label;

    const eye = eyeSummary || { state: "idle", label: "Off" };
    dom.eyeDot.dataset.state = eye.state;
    dom.eyeLabel.textContent = eye.label;
  }

  function setCameraBadge(text, mode = "idle") {
    dom.cameraStatus.textContent = text;
    dom.cameraStatus.classList.toggle("is-live", mode === "live");
    dom.cameraStatus.classList.toggle("is-demo", mode === "demo");
    dom.cameraStatus.classList.toggle("is-error", mode === "error");
  }

  function setFps(text) {
    dom.fpsReadout.textContent = text;
  }

  function updateTransportButtons({ isRunning, isStarting, isDemo }) {
    if (isRunning) {
      dom.cameraToggleBtn.classList.remove("btn-primary");
      dom.cameraToggleBtn.classList.add("btn-stop");
      dom.cameraBtnLabel.textContent = "Stop Camera";
      dom.cameraToggleBtn.disabled = false;
    } else {
      dom.cameraToggleBtn.classList.remove("btn-stop");
      dom.cameraToggleBtn.classList.add("btn-primary");
      dom.cameraBtnLabel.textContent = isStarting ? "Starting…" : "Start Camera";
      dom.cameraToggleBtn.disabled = isStarting;
    }

    if (dom.demoToggleBtn && dom.demoBtnLabel) {
      dom.demoToggleBtn.setAttribute("aria-pressed", String(Boolean(isDemo)));
      dom.demoToggleBtn.classList.toggle("btn-stop", Boolean(isDemo));
      dom.demoBtnLabel.textContent = isDemo ? "Stop Demo" : "Try Demo";
      dom.demoToggleBtn.disabled = isStarting;
    }

    if (dom.flipCameraBtn) {
      dom.flipCameraBtn.disabled = isStarting;
    }

    if (dom.stage) {
      dom.stage.classList.toggle("is-demo", Boolean(isDemo));
    }
  }

  function setDemoBarVisible(visible, activeScene = "showcase") {
    if (!dom.demoBarWrap) return;
    dom.demoBarWrap.classList.toggle("is-visible", Boolean(visible));
    dom.demoBarWrap.setAttribute("aria-hidden", String(!visible));
    for (const chip of dom.demoChips) {
      chip.setAttribute("aria-pressed", String(chip.dataset.demoScene === activeScene));
    }
  }

  function showStartScreen() {
    dom.overlayBackdrop.classList.remove("is-hidden");
    dom.startPanel.classList.remove("is-hidden");
    dom.loadingPanel.classList.remove("is-visible");
    dom.errorPanel.classList.remove("is-visible");
  }

  function showLoadingScreen(mainText, subText) {
    dom.overlayBackdrop.classList.remove("is-hidden");
    dom.startPanel.classList.add("is-hidden");
    dom.errorPanel.classList.remove("is-visible");
    dom.loadingPanel.classList.add("is-visible");
    dom.loadingText.textContent = mainText;
    dom.loadingSubtext.textContent = subText;
  }

  function hideOverlay() {
    dom.overlayBackdrop.classList.add("is-hidden");
  }

  function showFriendlyError({ badge, title, message, tipsHtml, allowDemo = true }) {
    dom.overlayBackdrop.classList.remove("is-hidden");
    dom.startPanel.classList.add("is-hidden");
    dom.loadingPanel.classList.remove("is-visible");
    dom.errorPanel.classList.add("is-visible");
    dom.errorBadge.textContent = badge;
    dom.errorTitle.textContent = title;
    dom.errorMessage.textContent = message;
    dom.errorTips.innerHTML = tipsHtml;
    if (dom.errorDemoBtn) {
      dom.errorDemoBtn.style.display = allowDemo ? "" : "none";
    }
    setCameraBadge("Error", "error");
  }

  function isDrawerOpen() {
    return dom.settingsDrawer.classList.contains("is-open");
  }

  function setDrawerOpen(open) {
    dom.settingsDrawer.classList.toggle("is-open", Boolean(open));
    dom.settingsToggleBtn.setAttribute("aria-expanded", String(Boolean(open)));
  }

  function syncSettingsUI({
    mirror,
    soundEnabled,
    showDebug,
    qualityKey,
    micBoostEnabled = false,
    voiceCommandsEnabled = false,
    settings,
  }) {
    dom.mirrorToggleBtn.setAttribute("aria-pressed", String(Boolean(mirror)));
    dom.video.classList.toggle("mirrored", Boolean(mirror));

    if (dom.flipCameraBtn) {
      const isRear = settings.facingMode === "environment";
      dom.flipCameraBtn.setAttribute("aria-pressed", String(isRear));
      dom.flipCameraBtn.title = isRear
        ? "Switch to Front Camera (F)"
        : "Switch to Rear Camera (F)";
    }

    dom.soundToggleBtn.setAttribute("aria-pressed", String(Boolean(soundEnabled)));
    dom.debugToggleBtn.setAttribute("aria-pressed", String(Boolean(showDebug)));

    for (const btn of dom.qualityButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.quality === qualityKey));
    }

    // Cinematics & Aura
    if (dom.tsukuyomiManualToggle) {
      dom.tsukuyomiManualToggle.checked = Boolean(settings.tsukuyomiManual);
    }
    if (dom.tsukuyomiAutoToggle) {
      dom.tsukuyomiAutoToggle.checked = settings.tsukuyomiAuto !== false;
    }
    if (dom.impactFramesToggle) {
      dom.impactFramesToggle.checked = settings.impactFramesEnabled !== false;
    }
    const auraMode = settings.auraMode || "off";
    for (const btn of dom.auraModeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.auraMode === auraMode));
    }
    if (dom.afterimageToggle) {
      dom.afterimageToggle.checked = Boolean(settings.afterimageEnabled);
    }
    if (dom.calligraphyToggle) {
      dom.calligraphyToggle.checked = settings.calligraphyEnabled !== false;
    }

    // Arcade Mini-Games
    const arcadeMode = settings.arcadeMode || "off";
    for (const btn of dom.arcadeModeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.arcadeMode === arcadeMode));
    }

    // Mic & Voice Controls
    if (dom.micBoostToggle) {
      dom.micBoostToggle.checked = Boolean(micBoostEnabled);
    }
    if (dom.voiceCommandsToggle) {
      dom.voiceCommandsToggle.checked = Boolean(voiceCommandsEnabled);
    }

    // Custom Element Builder
    const activePreset = settings.builderPreset || "default";
    for (const btn of dom.builderPresetButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.builderPreset === activePreset));
    }
    const b = settings.customBuilder || {
      hueShift: 0,
      glowScale: 1,
      densityScale: 1,
      swirlScale: 1,
      gravityScale: 1,
    };
    if (dom.builderHueSlider) dom.builderHueSlider.value = String(Math.round(b.hueShift || 0));
    if (dom.builderHueVal) dom.builderHueVal.textContent = `${Math.round(b.hueShift || 0)}°`;

    if (dom.builderGlowSlider) dom.builderGlowSlider.value = String(Number(b.glowScale ?? 1).toFixed(2));
    if (dom.builderGlowVal) dom.builderGlowVal.textContent = `${Number(b.glowScale ?? 1).toFixed(2)}×`;

    if (dom.builderDensitySlider) dom.builderDensitySlider.value = String(Number(b.densityScale ?? 1).toFixed(2));
    if (dom.builderDensityVal) dom.builderDensityVal.textContent = `${Number(b.densityScale ?? 1).toFixed(2)}×`;

    if (dom.builderSwirlSlider) dom.builderSwirlSlider.value = String(Number(b.swirlScale ?? 1).toFixed(2));
    if (dom.builderSwirlVal) dom.builderSwirlVal.textContent = `${Number(b.swirlScale ?? 1).toFixed(2)}×`;

    if (dom.builderGravitySlider) dom.builderGravitySlider.value = String(Number(b.gravityScale ?? 1).toFixed(2));
    if (dom.builderGravityVal) dom.builderGravityVal.textContent = `${Number(b.gravityScale ?? 1).toFixed(2)}×`;

    // Eye Styles, Sync & Lock
    for (const btn of dom.eyeStyleButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.eyeStyle === settings.eyeStyle));
    }

    for (const btn of dom.eyeLockButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.eyeLock === settings.eyeLockMode));
    }

    if (dom.dualEyeToggle) {
      dom.dualEyeToggle.checked = Boolean(settings.dualEyeMode);
    }

    for (const btn of dom.chakraThemeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.theme === (settings.chakraTheme || "classic")));
    }

    const bgMode = settings.backgroundMode || "webcam";
    for (const btn of dom.backgroundModeButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.bgMode === bgMode));
    }
    applyBackgroundMode(bgMode);

    if (dom.projectilesToggle) {
      dom.projectilesToggle.checked = settings.projectilesEnabled !== false;
    }
    if (dom.fireBreathToggle) {
      dom.fireBreathToggle.checked = settings.fireBreathEnabled !== false;
    }
    if (dom.amaterasuToggle) {
      dom.amaterasuToggle.checked = settings.amaterasuEnabled !== false;
    }

    dom.revealDurationSection.style.opacity = settings.eyeLockMode === "auto" ? "1" : "0.45";
    dom.revealTimerSlider.value = String(settings.eyeRevealSeconds);
    dom.revealTimerVal.textContent = `${Number(settings.eyeRevealSeconds).toFixed(1)}s`;

    dom.rasenganSensSlider.value = String(settings.rasenganSensitivity);
    dom.rasenganSensVal.textContent = `${Math.round(settings.rasenganSensitivity)}%`;

    dom.eyeDistSlider.value = String(settings.eyeTriggerDistance);
    dom.eyeDistVal.textContent = `${Number(settings.eyeTriggerDistance).toFixed(2)}×`;
  }

  return {
    showToast,
    triggerScreenFlash,
    showJutsuBanner,
    showCountdownNumber,
    hideCountdownOverlay,
    startSnapshotCountdown,
    cancelSnapshotCountdown,
    isCountdownActive,
    setMangaBoothActive,
    setRecordingState,
    applyBackgroundMode,
    setTsukuyomiVisual,
    updateArcadeHud,
    updateArcadeHighScores,
    updateVoiceHud,
    renderSavedCustomPresets,
    updateStatusPill,
    setCameraBadge,
    setFps,
    updateTransportButtons,
    setDemoBarVisible,
    showStartScreen,
    showLoadingScreen,
    hideOverlay,
    showFriendlyError,
    isDrawerOpen,
    setDrawerOpen,
    syncSettingsUI,
  };
}
