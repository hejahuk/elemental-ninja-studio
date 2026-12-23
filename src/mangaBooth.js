/**
 * ============================================================================
 * 3-PANEL MANGA STRIP PHOTO BOOTH
 * ----------------------------------------------------------------------------
 * Runs 3 crisp consecutive `3 → 2 → 1` pose countdowns (~700ms ticks, ~6.5s
 * total shoot), captures 3 studio composite frames with live jutsu captions,
 * and stitches them into a dramatic vertical **900×1880** Manga Comic Poster
 * `<canvas>` featuring:
 * - Matte manga paper margin (`#f5f3ee`) + editorial header/footer
 * - Skewed comic panel dividers with thick `6px` ink-black (`#09090d`) borders
 * - Aspect-fill frame cropping so captured poses never stretch
 * - Diagonal comic speed-lines & halftone corner screentone dots
 * - Tilted high-impact SFX caption placards (`KATON!`, `CHIDORI!`, `RASENGAN!`)
 * - Automatic PNG download (`elemental-ninja-manga-<timestamp>.png`)
 * ============================================================================
 */

export const MANGA_POSTER_WIDTH = 900;
export const MANGA_POSTER_HEIGHT = 1880;

const DEFAULT_TICK_MS = 700;
const DEFAULT_INTER_PANEL_MS = 220;

const PANEL_PROMPTS = [
  "Panel 1/3: Charge Chakra!",
  "Panel 2/3: Strike Pose!",
  "Panel 3/3: Ultimate Finisher!",
];

const DEFAULT_CAPTIONS = [
  { sfxText: "CHAKRA!", subText: "CHARGE UP", accent: "#7c3aed" },
  { sfxText: "JUTSU!", subText: "STRIKE POSE", accent: "#38bdf8" },
  { sfxText: "FINISHER!", subText: "ULTIMATE BURST", accent: "#ef4444" },
];

/**
 * Skewed 4-corner manga panel geometry inside the 900×1880 poster.
 * Creates an alternating diagonal comic gutter flow with a grand Panel 3.
 */
const PANEL_LAYOUT = [
  {
    index: 0,
    numText: "01",
    poly: [
      { x: 36, y: 80 },
      { x: 864, y: 80 },
      { x: 864, y: 598 },
      { x: 36, y: 636 },
    ],
    captionAlign: "left",
    captionTilt: -0.065,
    halftoneCorner: "topRight",
  },
  {
    index: 1,
    numText: "02",
    poly: [
      { x: 36, y: 662 },
      { x: 864, y: 624 },
      { x: 864, y: 1204 },
      { x: 36, y: 1166 },
    ],
    captionAlign: "right",
    captionTilt: 0.055,
    halftoneCorner: "topLeft",
  },
  {
    index: 2,
    numText: "03",
    poly: [
      { x: 36, y: 1192 },
      { x: 864, y: 1230 },
      { x: 864, y: 1768 },
      { x: 36, y: 1768 },
    ],
    captionAlign: "center",
    captionTilt: -0.04,
    halftoneCorner: "topRight",
  },
];

function buildTimestampStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

function getPolyBounds(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: minX,
    y: minY,
    w: maxX - minX,
    h: maxY - minY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
  };
}

function tracePolygon(ctx, poly) {
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    if (i === 0) ctx.moveTo(poly[i].x, poly[i].y);
    else ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();
}

function drawCoverImage(ctx, frame, x, y, w, h) {
  const srcW = frame && (frame.width || frame.videoWidth || 0);
  const srcH = frame && (frame.height || frame.videoHeight || 0);
  if (!frame || srcW <= 0 || srcH <= 0) {
    // Fallback dramatic manga studio gradient if frame unavailable
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, "#14141f");
    grad.addColorStop(0.5, "#1f1636");
    grad.addColorStop(1, "#09090d");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    return;
  }

  const targetAspect = w / h;
  const srcAspect = srcW / srcH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcAspect > targetAspect) {
    sw = srcH * targetAspect;
    sx = (srcW - sw) * 0.5;
  } else {
    sh = srcW / targetAspect;
    sy = (srcH - sh) * 0.5;
  }

  ctx.drawImage(frame, sx, sy, sw, sh, x, y, w, h);
}

function drawPanelSpeedLines(ctx, bounds, seed) {
  ctx.save();
  const cx = bounds.cx;
  const cy = bounds.cy;
  const outerR = Math.hypot(bounds.w, bounds.h) * 0.62;
  const count = 44;

  for (let i = 0; i < count; i++) {
    const frac = i / count;
    const ang = frac * Math.PI * 2 + Math.sin(i * 17.3 + seed * 4.1) * 0.04;
    // Leave center completely clear so the subject pops
    const innerR = Math.min(bounds.w, bounds.h) * (0.44 + ((i * 37 + seed * 13) % 10) * 0.018);
    const halfSpread = 0.008 + ((i * 19 + seed * 7) % 5) * 0.0022;

    const x0 = cx + Math.cos(ang) * innerR;
    const y0 = cy + Math.sin(ang) * innerR;
    const x1 = cx + Math.cos(ang - halfSpread) * outerR;
    const y1 = cy + Math.sin(ang - halfSpread) * outerR;
    const x2 = cx + Math.cos(ang + halfSpread) * outerR;
    const y2 = cy + Math.sin(ang + halfSpread) * outerR;

    ctx.fillStyle =
      i % 3 === 0 ? "rgba(255, 255, 255, 0.24)" : "rgba(9, 9, 13, 0.34)";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCornerHalftone(ctx, layout, bounds, accent) {
  ctx.save();
  const cols = 10;
  const rows = 8;
  const spacing = 14;
  const isLeft = layout.halftoneCorner === "topLeft";
  const originX = isLeft ? bounds.x + 22 : bounds.x + bounds.w - 22;
  const originY = (isLeft ? layout.poly[0].y : layout.poly[1].y) + 22;
  const dirX = isLeft ? 1 : -1;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const distNorm = (r / rows) * 0.65 + (c / cols) * 0.65;
      if (distNorm > 1.02) continue;
      const dotR = Math.max(1.1, (1 - distNorm) * 4.2);
      const px = originX + dirX * c * spacing;
      const py = originY + r * spacing;

      ctx.fillStyle = (r + c) % 4 === 0 ? accent : "rgba(9, 9, 13, 0.42)";
      ctx.globalAlpha = (1 - distNorm) * 0.7;
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPanelCaption(ctx, layout, bounds, caption) {
  const sfxText = String(caption?.sfxText || DEFAULT_CAPTIONS[layout.index].sfxText).toUpperCase();
  const subText = String(caption?.subText || DEFAULT_CAPTIONS[layout.index].subText).toUpperCase();
  const accent = caption?.accent || DEFAULT_CAPTIONS[layout.index].accent;

  ctx.save();

  const fontSize = layout.index === 2 ? 54 : 46;
  ctx.font = `900 italic ${fontSize}px Impact, "Arial Black", system-ui, sans-serif`;
  const sfxMetrics = typeof ctx.measureText === "function" ? ctx.measureText(sfxText) : null;
  const textW = Math.min(bounds.w - 110, Math.max(175, (sfxMetrics?.width || sfxText.length * fontSize * 0.56) + 54));
  const boxH = subText ? (layout.index === 2 ? 96 : 86) : 64;

  let anchorX = bounds.cx;
  if (layout.captionAlign === "left") {
    anchorX = bounds.x + textW * 0.5 + 26;
  } else if (layout.captionAlign === "right") {
    anchorX = bounds.x + bounds.w - textW * 0.5 - 26;
  }
  const anchorY = bounds.y + bounds.h - boxH * 0.5 - 28;

  ctx.translate(anchorX, anchorY);
  ctx.rotate(layout.captionTilt);

  const halfW = textW * 0.5;
  const halfH = boxH * 0.5;
  const skew = 14;

  const tracePlacard = (ox, oy) => {
    ctx.beginPath();
    ctx.moveTo(-halfW + skew + ox, -halfH + oy);
    ctx.lineTo(halfW + skew + ox, -halfH + oy);
    ctx.lineTo(halfW - skew + ox, halfH + oy);
    ctx.lineTo(-halfW - skew + ox, halfH + oy);
    ctx.closePath();
  };

  // Solid ink drop-shadow
  tracePlacard(8, 8);
  ctx.fillStyle = "#09090d";
  ctx.fill();

  // Crisp comic paper placard fill
  tracePlacard(0, 0);
  ctx.fillStyle = "#fcfbf7";
  ctx.fill();

  // Vibrant accent stripe along left edge
  ctx.save();
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(-halfW - skew, -halfH, 24, boxH);
  ctx.fillStyle = "rgba(9, 9, 13, 0.06)";
  ctx.fillRect(-halfW - skew, halfH - 26, textW + skew * 2, 26);
  ctx.restore();

  // Thick ink outline
  tracePlacard(0, 0);
  ctx.strokeStyle = "#09090d";
  ctx.lineWidth = 4.5;
  ctx.lineJoin = "miter";
  ctx.stroke();

  // Bold SFX text with thick ink stroke + accent fill
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 italic ${fontSize}px Impact, "Arial Black", system-ui, sans-serif`;
  const sfxY = subText ? -10 : 1;
  ctx.lineWidth = 7;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#09090d";
  ctx.strokeText(sfxText, 5, sfxY, textW - 32);

  // Inner bright text highlight
  ctx.fillStyle = accent;
  ctx.fillText(sfxText, 5, sfxY, textW - 32);
  ctx.fillStyle = "#ffffff";
  ctx.globalAlpha = 0.28;
  ctx.fillText(sfxText, 3, sfxY - 2, textW - 32);
  ctx.globalAlpha = 1;

  // Subtitle pill text
  if (subText) {
    ctx.font = `800 16px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillStyle = "#09090d";
    ctx.fillText(subText, 4, halfH - 15, textW - 36);
  }

  ctx.restore();
}

function drawPanelBadge(ctx, layout) {
  const p0 = layout.poly[0];
  ctx.save();
  ctx.translate(p0.x + 12, p0.y + 12);
  ctx.fillStyle = "#09090d";
  ctx.fillRect(0, 0, 40, 30);
  ctx.strokeStyle = "#f5f3ee";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 40, 30);

  ctx.fillStyle = "#f5f3ee";
  ctx.font = `900 15px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(layout.numText, 20, 16);
  ctx.restore();
}

function dataUrlToBlobSafe(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
  if (typeof Blob === "undefined" || typeof atob !== "function") return null;
  try {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : "image/png";
    const binary = atob(dataUrl.slice(commaIdx + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function triggerPosterDownload(filename, dataUrl, blob) {
  if (typeof document === "undefined") return false;
  try {
    const link = document.createElement("a");
    let objectUrl = null;
    if (blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
    } else if (dataUrl) {
      link.href = dataUrl;
    } else {
      return false;
    }

    link.download = filename;
    link.style.display = "none";
    if (document.body && typeof document.body.appendChild === "function") {
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      link.click();
    }

    if (objectUrl) {
      setTimeout(() => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore cleanup
        }
      }, 4000);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Stitch 3 captured panel frames + captions onto a 900×1880 Manga Comic Poster
 * `<canvas>`. Works in browsers (creates a real `<canvas>`) or with an injected
 * `targetCanvas` (handy for tests / offscreen rendering).
 *
 * @param {Array<{ frame: any, caption?: { sfxText?: string, subText?: string, accent?: string } }>} panels
 * @param {{ targetCanvas?: HTMLCanvasElement, footerText?: string }} [options]
 * @returns {HTMLCanvasElement | null}
 */
export function composeMangaPoster(panels = [], options = {}) {
  const poster =
    options.targetCanvas ||
    (typeof document !== "undefined" ? document.createElement("canvas") : null);
  if (!poster) return null;

  poster.width = MANGA_POSTER_WIDTH;
  poster.height = MANGA_POSTER_HEIGHT;
  const ctx = typeof poster.getContext === "function" ? poster.getContext("2d") : null;
  if (!ctx) return poster;

  const W = MANGA_POSTER_WIDTH;
  const H = MANGA_POSTER_HEIGHT;

  // 1. Crisp matte off-white manga paper backdrop
  ctx.fillStyle = "#f5f3ee";
  ctx.fillRect(0, 0, W, H);

  // Subtle paper border rule
  ctx.strokeStyle = "rgba(9, 9, 13, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // Subtle top editorial comic strip masthead
  ctx.save();
  ctx.fillStyle = "#09090d";
  ctx.font = `900 18px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("SHONEN CHAKRA STRIP", 38, 48);

  ctx.textAlign = "right";
  ctx.fillStyle = "#52525b";
  ctx.font = `800 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText("3-PANEL ACTION EDITION", W - 38, 48);

  // Header accent divider bar
  ctx.fillStyle = "#09090d";
  ctx.fillRect(36, 65, W - 72, 3);
  ctx.restore();

  // 2. Render each skewed manga panel
  for (let i = 0; i < PANEL_LAYOUT.length; i++) {
    const layout = PANEL_LAYOUT[i];
    const entry = panels[i] || {};
    const caption = entry.caption || DEFAULT_CAPTIONS[i];
    const bounds = getPolyBounds(layout.poly);

    // Subtle hard paper-cut panel shadow
    ctx.save();
    ctx.translate(5, 5);
    tracePolygon(ctx, layout.poly);
    ctx.fillStyle = "rgba(9, 9, 13, 0.16)";
    ctx.fill();
    ctx.restore();

    // Clipped panel interior
    ctx.save();
    tracePolygon(ctx, layout.poly);
    ctx.clip();

    drawCoverImage(ctx, entry.frame, bounds.x, bounds.y, bounds.w, bounds.h);

    // Subtle dramatic ink edge vignette
    const vig = ctx.createRadialGradient(
      bounds.cx,
      bounds.cy,
      Math.min(bounds.w, bounds.h) * 0.34,
      bounds.cx,
      bounds.cy,
      Math.max(bounds.w, bounds.h) * 0.72
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(9, 9, 13, 0.36)");
    ctx.fillStyle = vig;
    ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);

    // Diagonal comic speed-lines around outer edges
    drawPanelSpeedLines(ctx, bounds, i + 1);

    // Halftone corner accent dots
    drawCornerHalftone(
      ctx,
      layout,
      bounds,
      caption?.accent || DEFAULT_CAPTIONS[i].accent
    );

    ctx.restore();

    // Thick 6px ink-black comic panel border
    ctx.save();
    tracePolygon(ctx, layout.poly);
    ctx.strokeStyle = "#09090d";
    ctx.lineWidth = 6;
    ctx.lineJoin = "miter";
    ctx.stroke();
    ctx.restore();

    // Panel index badge + dramatic tilted SFX caption placard
    drawPanelBadge(ctx, layout);
    drawPanelCaption(ctx, layout, bounds, caption);
  }

  // 3. Clean Manga Comic Footer
  ctx.save();
  ctx.fillStyle = "#09090d";
  ctx.fillRect(36, 1794, W - 72, 3);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#09090d";
  ctx.font = `900 24px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillText(
    options.footerText || "ELEMENTAL NINJA STUDIO • VOL. 01",
    W * 0.5,
    1834
  );

  // Decorative ink diamond ticks flanking footer
  for (const dir of [-1, 1]) {
    const tx = W * 0.5 + dir * 282;
    const ty = 1834;
    ctx.fillStyle = "#7c3aed";
    ctx.beginPath();
    ctx.moveTo(tx, ty - 7);
    ctx.lineTo(tx + 7, ty);
    ctx.lineTo(tx, ty + 7);
    ctx.lineTo(tx - 7, ty);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return poster;
}

/**
 * Create the 3-Panel Manga Strip Photo Booth controller.
 */
export function createMangaBooth() {
  let active = false;
  let timerId = null;
  let sessionId = 0;
  let activeOnCancel = null;

  function clearScheduled() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function isActive() {
    return active;
  }

  function cancel() {
    if (!active) return false;
    active = false;
    sessionId += 1;
    clearScheduled();
    const cancelCb = activeOnCancel;
    activeOnCancel = null;
    if (typeof cancelCb === "function") {
      try {
        cancelCb();
      } catch {
        // ignore cancel handler error
      }
    }
    return true;
  }

  /**
   * Launch a 3-panel manga strip photo shoot (`3 → 2 → 1` per panel).
   *
   * @param {object} options
   * @param {() => HTMLCanvasElement} options.captureFrameFn
   * @param {(panelIndex: number) => { sfxText?: string, subText?: string, accent?: string }} [options.getCaptionFn]
   * @param {(info: { panelIndex: number, totalPanels: number, count: number, prompt: string }) => void} [options.onCountdownTick]
   * @param {(info: { panelIndex: number, totalPanels: number, frame: any, caption: object }) => void} [options.onPanelCaptured]
   * @param {(result: { canvas: any, dataUrl: string, blob: Blob | null, filename: string, width: number, height: number, panels: Array<object> }) => void} [options.onComplete]
   * @param {() => void} [options.onCancel]
   * @param {number} [options.tickMs]
   * @param {number} [options.interPanelMs]
   * @param {boolean} [options.autoDownload]
   * @param {HTMLCanvasElement} [options.targetCanvas]
   * @returns {boolean} True if shoot started, false if already active.
   */
  function start({
    captureFrameFn,
    getCaptionFn,
    onCountdownTick,
    onPanelCaptured,
    onComplete,
    onCancel,
    tickMs = DEFAULT_TICK_MS,
    interPanelMs = DEFAULT_INTER_PANEL_MS,
    autoDownload = true,
    targetCanvas = null,
  } = {}) {
    if (active) return false;

    active = true;
    sessionId += 1;
    const mySession = sessionId;
    activeOnCancel = typeof onCancel === "function" ? onCancel : null;

    const totalPanels = 3;
    const capturedPanels = [];
    const safeTickMs = Math.max(10, Number(tickMs) || DEFAULT_TICK_MS);
    const safeInterPanelMs = Math.max(0, Number(interPanelMs) || DEFAULT_INTER_PANEL_MS);

    let panelIndex = 0;
    let count = 3;

    function finishShoot() {
      if (!active || mySession !== sessionId) return;
      active = false;
      activeOnCancel = null;
      clearScheduled();

      const posterCanvas = composeMangaPoster(capturedPanels, { targetCanvas });
      let dataUrl = "";
      try {
        if (posterCanvas && typeof posterCanvas.toDataURL === "function") {
          dataUrl = posterCanvas.toDataURL("image/png");
        }
      } catch {
        dataUrl = "";
      }

      const blob = dataUrlToBlobSafe(dataUrl);
      const filename = `elemental-ninja-manga-${buildTimestampStamp()}.png`;

      if (autoDownload) {
        triggerPosterDownload(filename, dataUrl, blob);
      }

      if (typeof onComplete === "function") {
        onComplete({
          canvas: posterCanvas,
          dataUrl,
          blob,
          filename,
          width: MANGA_POSTER_WIDTH,
          height: MANGA_POSTER_HEIGHT,
          panels: capturedPanels,
        });
      }
    }

    function runStep() {
      if (!active || mySession !== sessionId) return;
      const prompt = PANEL_PROMPTS[panelIndex] || `Panel ${panelIndex + 1}/${totalPanels}`;

      if (count > 0) {
        if (typeof onCountdownTick === "function") {
          onCountdownTick({
            panelIndex,
            totalPanels,
            count,
            prompt,
          });
        }
        count -= 1;
        timerId = setTimeout(runStep, safeTickMs);
        return;
      }

      // Count reached 0 -> fire 0-tick and capture panel!
      if (typeof onCountdownTick === "function") {
        onCountdownTick({
          panelIndex,
          totalPanels,
          count: 0,
          prompt,
        });
      }

      let frame = null;
      if (typeof captureFrameFn === "function") {
        try {
          frame = captureFrameFn(panelIndex);
        } catch {
          frame = null;
        }
      }

      let rawCaption = null;
      if (typeof getCaptionFn === "function") {
        try {
          rawCaption = getCaptionFn(panelIndex);
        } catch {
          rawCaption = null;
        }
      }

      const fallbackCap = DEFAULT_CAPTIONS[panelIndex] || DEFAULT_CAPTIONS[0];
      const caption = {
        sfxText: (rawCaption && rawCaption.sfxText) || fallbackCap.sfxText,
        subText:
          rawCaption && rawCaption.subText !== undefined
            ? rawCaption.subText
            : fallbackCap.subText,
        accent: (rawCaption && rawCaption.accent) || fallbackCap.accent,
      };

      capturedPanels.push({ frame, caption });

      if (typeof onPanelCaptured === "function") {
        onPanelCaptured({
          panelIndex,
          totalPanels,
          frame,
          caption,
        });
      }

      panelIndex += 1;
      if (panelIndex >= totalPanels) {
        finishShoot();
      } else {
        count = 3;
        timerId = setTimeout(runStep, safeInterPanelMs);
      }
    }

    runStep();
    return true;
  }

  return {
    start,
    cancel,
    isActive,
  };
}
