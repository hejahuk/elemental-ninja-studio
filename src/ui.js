/**
 * DOM references, status pill/badge controller, settings drawer sync,
 * Anime Jutsu Combo Banner, 3s Pose Countdown, Recording indicator,
 * Background Modes, friendly error overlays, toast notifications,
 * shared composite frame renderer, and Snapshot PNG export.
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
    mirrorToggleBtn: document.getElementById("mirror-toggle-btn"),
    soundToggleBtn: document.getElementById("sound-toggle-btn"),
    debugToggleBtn: document.getElementById("debug-toggle-btn"),
    qualityButtons: Array.from(document.querySelectorAll(".quality-btn")),

    // Demo scene selector bar
    demoBarWrap: document.getElementById("demo-bar-wrap"),
    demoChips: Array.from(document.querySelectorAll(".demo-chip")),

    // Top-right tools & settings drawer
    snapshotBtn: document.getElementById("snapshot-btn"),
    timerSnapshotBtn: document.getElementById("timer-snapshot-btn"),
    recordBtn: document.getElementById("record-btn"),
    recordLabel: document.getElementById("record-label"),
    settingsToggleBtn: document.getElementById("settings-toggle-btn"),
    settingsCloseBtn: document.getElementById("settings-close-btn"),
    settingsDrawer: document.getElementById("settings-drawer"),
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
function drawDemoBackdrop(octx, w, h) {
  octx.fillStyle = "#07070b";
  octx.fillRect(0, 0, w, h);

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
 * Render a single composite frame (background/mirrored video + VFX overlay)
 * into `ctx` at dimensions `w × h`. Shared identically by Snapshot PNG and
 * `.webm` Video Recorder so Mirror Mode & Background Mode (`webcam`, `dark`,
 * `greenscreen`) always match the live stage pixel-for-pixel.
 *
 * @param {CanvasRenderingContext2D} octx
 * @param {number} w
 * @param {number} h
 * @param {HTMLVideoElement} video
 * @param {HTMLCanvasElement} overlayCanvas
 * @param {object} settings - `{ mirror, backgroundMode }`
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
      if (mirror) {
        octx.translate(w, 0);
        octx.scale(-1, 1);
      }
      octx.drawImage(video, cover.offsetX, cover.offsetY, cover.renderedW, cover.renderedH);
      octx.restore();
    } else {
      drawDemoBackdrop(octx, w, h);
    }
  }

  // Composite live VFX canvas directly over the backdrop or video
  if (overlayCanvas && overlayCanvas.width > 0 && overlayCanvas.height > 0) {
    octx.drawImage(overlayCanvas, 0, 0, w, h);
  }
}

/**
 * Merge stage background / <video> (respecting Mirror Mode & Background Mode)
 * + <canvas> VFX overlay into a downloadable PNG file.
 *
 * @param {object} options
 * @param {HTMLVideoElement} options.video
 * @param {HTMLCanvasElement} options.canvas
 * @param {HTMLElement} [options.shutterFlash]
 * @param {number} options.viewWidth
 * @param {number} options.viewHeight
 * @param {number} options.dpr
 * @param {boolean} options.mirror
 * @param {string} [options.backgroundMode]
 * @param {boolean} [options.isDemo]
 * @param {Function} [options.getCoverTransform]
 * @param {Function} [options.onSaved]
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
    { mirror, backgroundMode },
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

  function showToast(text, durationMs = 2200) {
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

  function cancelSnapshotCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    countdownActive = false;
    if (dom.countdownOverlay) {
      dom.countdownOverlay.classList.remove("is-visible", "is-tick");
      dom.countdownOverlay.setAttribute("aria-hidden", "true");
    }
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

    const showTick = (num) => {
      if (!dom.countdownOverlay) return;
      if (dom.countdownNumber) dom.countdownNumber.textContent = String(num);
      if (dom.countdownSub) {
        dom.countdownSub.textContent = num === 1 ? "Hold steady!" : "Strike your pose!";
      }
      dom.countdownOverlay.setAttribute("aria-hidden", "false");
      dom.countdownOverlay.classList.add("is-visible");
      dom.countdownOverlay.classList.remove("is-tick");
      void dom.countdownOverlay.offsetWidth;
      dom.countdownOverlay.classList.add("is-tick");
    };

    showTick(remaining);
    if (typeof onBeep === "function") {
      onBeep(remaining, false);
    }

    countdownInterval = setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        showTick(remaining);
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
    settings,
  }) {
    dom.mirrorToggleBtn.setAttribute("aria-pressed", String(Boolean(mirror)));
    dom.video.classList.toggle("mirrored", Boolean(mirror));

    dom.soundToggleBtn.setAttribute("aria-pressed", String(Boolean(soundEnabled)));
    dom.debugToggleBtn.setAttribute("aria-pressed", String(Boolean(showDebug)));

    for (const btn of dom.qualityButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.quality === qualityKey));
    }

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
    startSnapshotCountdown,
    cancelSnapshotCountdown,
    isCountdownActive,
    setRecordingState,
    applyBackgroundMode,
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
