/**
 * DOM references, status pill/badge controller, settings drawer sync,
 * friendly error overlays, toast notifications, and Snapshot PNG export.
 */

const EFFECT_LABELS = {
  fire: "Fireball",
  water: "Water",
  rasengan: "Rasengan",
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
    settingsToggleBtn: document.getElementById("settings-toggle-btn"),
    settingsCloseBtn: document.getElementById("settings-close-btn"),
    settingsDrawer: document.getElementById("settings-drawer"),
    eyeStyleButtons: Array.from(document.querySelectorAll(".eye-style-btn")),
    eyeLockButtons: Array.from(document.querySelectorAll(".eye-lock-btn")),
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
 * webcam video frame is available (e.g., Interactive Demo Mode).
 */
function drawDemoBackdrop(octx, w, h) {
  octx.fillStyle = "#07070b";
  octx.fillRect(0, 0, w, h);

  const purpleGlow = octx.createRadialGradient(w * 0.5, h * 0.44, 0, w * 0.5, h * 0.44, Math.max(w, h) * 0.52);
  purpleGlow.addColorStop(0, "rgba(124, 58, 237, 0.2)");
  purpleGlow.addColorStop(1, "rgba(7, 7, 11, 0)");
  octx.fillStyle = purpleGlow;
  octx.fillRect(0, 0, w, h);

  const cyanGlow = octx.createRadialGradient(w * 0.5, h * 0.28, 0, w * 0.5, h * 0.28, Math.max(w, h) * 0.36);
  cyanGlow.addColorStop(0, "rgba(56, 189, 248, 0.09)");
  cyanGlow.addColorStop(1, "rgba(7, 7, 11, 0)");
  octx.fillStyle = cyanGlow;
  octx.fillRect(0, 0, w, h);
}

/**
 * Merge <video> (respecting Mirror Mode & object-fit:cover crop) + <canvas>
 * VFX overlay into a downloadable PNG file. Falls back to the dark studio
 * backdrop when capturing in Demo Mode without a webcam stream.
 *
 * @param {object} options
 * @param {HTMLVideoElement} options.video
 * @param {HTMLCanvasElement} options.canvas
 * @param {HTMLElement} [options.shutterFlash]
 * @param {number} options.viewWidth
 * @param {number} options.viewHeight
 * @param {number} options.dpr
 * @param {boolean} options.mirror
 * @param {boolean} [options.isDemo]
 * @param {Function} options.getCoverTransform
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
  isDemo = false,
  getCoverTransform,
  onSaved,
}) {
  const out = document.createElement("canvas");
  const w = Math.max(1, Math.round(viewWidth * dpr));
  const h = Math.max(1, Math.round(viewHeight * dpr));
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d");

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

  // Composite live VFX canvas directly over the video or dark demo backdrop
  if (canvas && canvas.width > 0 && canvas.height > 0) {
    octx.drawImage(canvas, 0, 0, w, h);
  }

  // Brief studio shutter flash
  if (shutterFlash) {
    shutterFlash.classList.add("is-flashing");
    requestAnimationFrame(() => {
      setTimeout(() => shutterFlash.classList.remove("is-flashing"), 40);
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

/**
 * Create a lightweight UI controller bound to the cached DOM elements.
 *
 * @param {ReturnType<typeof getDomRefs>} dom
 */
export function createUIController(dom) {
  let toastTimer = null;

  function showToast(text, durationMs = 2200) {
    if (!dom.toast) return;
    dom.toast.textContent = text;
    dom.toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove("is-visible");
    }, durationMs);
  }

  function formatHandSlotStatus(slot, isOdama, eyeStyle, effectRegistry) {
    if (!slot) return { label: "Idle", state: "idle" };
    if (slot.stableGesture === "eye_cover") {
      return {
        label: "Eye",
        state: eyeStyle === "rinnegan" ? "rinnegan" : "mangekyo",
      };
    }
    if (slot.activeEffectId === "rasengan" && isOdama) {
      return { label: "Odama", state: "odama" };
    }
    if (slot.activeEffectId) {
      const regEntry = effectRegistry && effectRegistry[slot.activeEffectId];
      const label = (regEntry && regEntry.label) || EFFECT_LABELS[slot.activeEffectId] || slot.activeEffectId;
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
