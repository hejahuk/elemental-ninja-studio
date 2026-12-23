/**
 * ============================================================================
 * BODY FLICKER (SHUNSHIN) AFTERIMAGE TRAIL VFX MODULE
 * ----------------------------------------------------------------------------
 * Maintains a lightweight 5-slot ring buffer of downscaled offscreen canvases
 * (max width 480px so it stays silky smooth at 60 FPS).
 *
 * - `capture(videoOrSource, w, h, mirrored, drawSourceFn, motionEnergy, dt)`:
 *     Periodically captures frames (~45-65ms cadence) into the ring buffer.
 * - `draw(ctx, w, h, intensity, theme)`:
 *     Composites buffered frames oldest-to-newest with decaying alpha
 *     (0.06..0.24) and crisp cyan/violet (or theme-shifted) speed tint so
 *     rapid ninja movement leaves unmistakable anime ghost mirages!
 * ============================================================================
 */

import { clamp, lerp } from "../math.js";
import { resolveEffectModifiers } from "./themeUtils.js";

const MAX_DT = 0.05;
const RING_SIZE = 5;
const MAX_BUFFER_WIDTH = 480;

function createOffscreenBuffer(w, h) {
  if (typeof document === "undefined") {
    return { canvas: null, ctx: null };
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  return { canvas, ctx };
}

function drawCoverSource(targetCtx, source, dstW, dstH, mirrored) {
  if (!targetCtx || !source) return false;
  const srcW = source.videoWidth || source.naturalWidth || source.width || 0;
  const srcH = source.videoHeight || source.naturalHeight || source.height || 0;
  if (srcW <= 0 || srcH <= 0) return false;

  const srcAspect = srcW / srcH;
  const dstAspect = dstW / dstH;
  let drawW = dstW;
  let drawH = dstH;
  let offsetX = 0;
  let offsetY = 0;

  if (srcAspect > dstAspect) {
    drawH = dstH;
    drawW = dstH * srcAspect;
    offsetX = (dstW - drawW) * 0.5;
  } else {
    drawW = dstW;
    drawH = dstW / srcAspect;
    offsetY = (dstH - drawH) * 0.5;
  }

  targetCtx.save();
  if (mirrored) {
    targetCtx.translate(dstW, 0);
    targetCtx.scale(-1, 1);
  }
  targetCtx.drawImage(source, offsetX, offsetY, drawW, drawH);
  targetCtx.restore();
  return true;
}

export function createAfterimageModule() {
  const slots = [];
  let head = 0;
  let count = 0;
  let bufW = 0;
  let bufH = 0;
  let captureAcc = 0;
  let tintScratch = null;

  function ensureBuffers(viewW, viewH) {
    const safeW = Math.max(64, Math.round(viewW || 640));
    const safeH = Math.max(36, Math.round(viewH || 360));
    const targetW = Math.min(MAX_BUFFER_WIDTH, safeW);
    const targetH = Math.max(36, Math.round((targetW * safeH) / safeW));

    if (slots.length === RING_SIZE && bufW === targetW && bufH === targetH) {
      return;
    }

    bufW = targetW;
    bufH = targetH;

    if (slots.length < RING_SIZE) {
      for (let i = slots.length; i < RING_SIZE; i++) {
        const buf = createOffscreenBuffer(bufW, bufH);
        slots.push({
          canvas: buf.canvas,
          ctx: buf.ctx,
          populated: false,
          age: 0,
          motion: 0,
        });
      }
    } else {
      for (let i = 0; i < RING_SIZE; i++) {
        if (slots[i].canvas) {
          slots[i].canvas.width = bufW;
          slots[i].canvas.height = bufH;
        }
        slots[i].populated = false;
        slots[i].age = 0;
      }
    }

    if (typeof document !== "undefined") {
      if (!tintScratch) {
        tintScratch = createOffscreenBuffer(bufW, bufH);
      } else if (tintScratch.canvas) {
        tintScratch.canvas.width = bufW;
        tintScratch.canvas.height = bufH;
      }
    }

    head = 0;
    count = 0;
  }

  function resolveSpeedTint(theme) {
    const cyan =
      theme && theme.rasengan && theme.rasengan.primaryRgb
        ? theme.rasengan.primaryRgb
        : "56, 216, 255";
    const violet =
      theme && theme.fist && theme.fist.primaryRgb
        ? theme.fist.primaryRgb
        : "139, 92, 246";
    return { cyan, violet };
  }

  return {
    getFrameCount() {
      return count;
    },

    reset() {
      head = 0;
      count = 0;
      captureAcc = 0;
      for (let i = 0; i < slots.length; i++) {
        slots[i].populated = false;
        slots[i].age = 0;
        slots[i].motion = 0;
        if (slots[i].ctx && bufW > 0 && bufH > 0) {
          slots[i].ctx.clearRect(0, 0, bufW, bufH);
        }
      }
    },

    capture(
      videoOrSource,
      w = 1280,
      h = 720,
      mirrored = true,
      drawSourceFn = null,
      motionEnergy = 0.5,
      rawDt = 0.016
    ) {
      if (w <= 0 || h <= 0) return false;
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      ensureBuffers(w, h);

      // Age existing buffered frames smoothly
      for (let i = 0; i < slots.length; i++) {
        if (slots[i].populated) {
          slots[i].age += dt;
        }
      }

      const energy = clamp(
        typeof motionEnergy === "number" && Number.isFinite(motionEnergy) ? motionEnergy : 0.4,
        0,
        1.5
      );
      // Faster capture cadence (~45ms) during rapid motion, steady (~62ms) for subtle echo
      const interval = lerp(0.062, 0.045, clamp(energy, 0, 1));
      captureAcc += dt;

      if (count > 0 && captureAcc < interval) {
        return false;
      }
      captureAcc = 0;

      const slot = slots[head];
      let captured = false;

      if (slot.ctx) {
        slot.ctx.clearRect(0, 0, bufW, bufH);
        if (typeof drawSourceFn === "function") {
          drawSourceFn(slot.ctx, bufW, bufH);
          captured = true;
        } else if (videoOrSource) {
          captured = drawCoverSource(slot.ctx, videoOrSource, bufW, bufH, Boolean(mirrored));
        }
      } else if (typeof drawSourceFn === "function" || videoOrSource) {
        // Headless/non-DOM smoke-test fallback: record ring metadata without crashing
        captured = true;
      }

      if (!captured) return false;

      slot.populated = true;
      slot.age = 0;
      slot.motion = energy;
      head = (head + 1) % RING_SIZE;
      count = Math.min(RING_SIZE, count + 1);
      return true;
    },

    draw(ctx, w, h, intensity = 1.0, theme = null) {
      if (!ctx || count === 0 || w <= 0 || h <= 0) return;
      const inten = clamp(
        typeof intensity === "number" && Number.isFinite(intensity) ? intensity : 1,
        0,
        1.5
      );
      if (inten <= 0.01) return;

      const mods = resolveEffectModifiers(null, theme);
      const { cyan, violet } = resolveSpeedTint(theme);
      const glowMult = clamp(mods.glowMult, 0.6, 1.5);

      ctx.save();

      // Iterate oldest-to-newest so newest afterimage sits cleanly in front
      const startIdx = (head - count + RING_SIZE) % RING_SIZE;
      for (let rank = 0; rank < count; rank++) {
        const idx = (startIdx + rank) % RING_SIZE;
        const slot = slots[idx];
        if (!slot || !slot.populated || !slot.canvas) continue;

        const freshness = count <= 1 ? 1 : rank / (count - 1); // 0 = oldest, 1 = newest
        const ageFade = clamp(1 - slot.age / 1.4, 0, 1);
        if (ageFade <= 0.01) continue;

        const motionBoost = lerp(0.76, 1.15, clamp(slot.motion, 0, 1));
        const baseAlpha = lerp(0.06, 0.24, freshness) * motionBoost * ageFade * inten * clamp(glowMult * 0.85 + 0.15, 0.6, 1.35);
        const finalAlpha = clamp(baseAlpha, 0.02, 0.34);

        // Apply lightweight cyan/violet Shunshin speed tint on reusable downscaled scratch canvas
        // (`source-atop` tints both opaque webcam frames and transparent demo VFX without a box!)
        let sourceToDraw = slot.canvas;
        if (tintScratch && tintScratch.ctx && tintScratch.canvas) {
          const tCtx = tintScratch.ctx;
          tCtx.clearRect(0, 0, bufW, bufH);
          tCtx.globalCompositeOperation = "source-over";
          tCtx.globalAlpha = 1;
          tCtx.drawImage(slot.canvas, 0, 0, bufW, bufH);

          tCtx.globalCompositeOperation = "source-atop";
          const tintRgb = rank % 2 === 0 ? violet : cyan;
          tCtx.fillStyle = `rgba(${tintRgb}, ${lerp(0.46, 0.28, freshness)})`;
          tCtx.fillRect(0, 0, bufW, bufH);
          tCtx.globalCompositeOperation = "source-over";
          sourceToDraw = tintScratch.canvas;
        }

        // Subtle horizontal mirage separation proportional to age rank for crisp anime feel
        const shiftPx = (1 - freshness) * 4.5 * (rank % 2 === 0 ? -1 : 1) * clamp(slot.motion + 0.25, 0.25, 1.2);

        ctx.globalAlpha = finalAlpha;
        ctx.drawImage(sourceToDraw, shiftPx, 0, w, h);
      }

      ctx.restore();
    },
  };
}
