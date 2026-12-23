/**
 * ============================================================================
 * SAKUGA IMPACT FRAMES & MANGA SPEED LINES VFX MODULE
 * ----------------------------------------------------------------------------
 * Split-second anime sakuga hit effects triggered on Shockwave Punch, Odama
 * Rasengan, Shadow Clone POOF, Elemental Fusions, Boulder Shatter, and Hand-
 * Seal Finishers:
 *   - Phase 1 (~0..75ms): Crisp high-contrast anime impact frame (stark black/
 *     white 2-beat sakuga flash + jagged white/ink starburst streaks radiating
 *     from `center` + impact fracture ring).
 *   - Phase 2 (~75..220ms): Tapering manga focus speed lines (`shuchusen`)
 *     around the screen perimeter pointing inward toward `center`.
 * ============================================================================
 */

import { clamp, lerp, randRange } from "../math.js";

const MAX_DT = 0.05;

function parseHexToRgb(hex) {
  if (typeof hex !== "string") return [255, 255, 255];
  const s = hex.trim();
  if (!s.startsWith("#")) return [255, 255, 255];
  const body = s.slice(1);
  if (body.length === 3) {
    return [
      parseInt(body[0] + body[0], 16) || 255,
      parseInt(body[1] + body[1], 16) || 255,
      parseInt(body[2] + body[2], 16) || 255,
    ];
  }
  if (body.length >= 6) {
    const r = parseInt(body.slice(0, 2), 16);
    const g = parseInt(body.slice(2, 4), 16);
    const b = parseInt(body.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [255, 255, 255];
}

export function createImpactFrameModule() {
  let active = false;
  let elapsed = 0;
  let duration = 0.22;
  let flashPhaseDur = 0.075;
  let intensity = 1.0;
  let style = "impact";
  let accentRgb = [255, 255, 255];
  let center = null;

  let starburstRays = [];
  let speedLines = [];
  let cracks = [];

  function buildGeometry(seedStyle) {
    starburstRays = [];
    const rayCount = seedStyle === "finisher" ? 26 : 20;
    for (let i = 0; i < rayCount; i++) {
      const baseAngle = (i / rayCount) * Math.PI * 2 + randRange(-0.08, 0.08);
      starburstRays.push({
        angle: baseAngle,
        innerFrac: randRange(0.05, 0.16),
        outerFrac: randRange(0.42, 0.96),
        spread: randRange(0.022, 0.068),
        jagMid: randRange(-0.045, 0.045),
        isAccent: i % 3 === 0,
      });
    }

    speedLines = [];
    const lineCount = seedStyle === "finisher" ? 72 : 54;
    for (let i = 0; i < lineCount; i++) {
      const angle = (i / lineCount) * Math.PI * 2 + randRange(-0.032, 0.032);
      speedLines.push({
        angle,
        innerFrac: randRange(0.34, 0.62),
        thickness: randRange(0.005, 0.019),
        isLight: i % 3 === 0,
        isAccent: i % 5 === 0,
      });
    }

    cracks = [];
    const crackCount = seedStyle === "shatter" ? 10 : 6;
    for (let i = 0; i < crackCount; i++) {
      const a = (i / crackCount) * Math.PI * 2 + randRange(-0.22, 0.22);
      const segs = [];
      const steps = 4;
      for (let k = 0; k <= steps; k++) {
        segs.push({
          frac: (k / steps) * randRange(0.28, 0.66),
          jitter: k === 0 ? 0 : randRange(-0.14, 0.14),
        });
      }
      cracks.push({ angle: a, segs, width: randRange(1.5, 3.6) });
    }
  }

  return {
    trigger({
      style: nextStyle = "impact",
      duration: nextDuration = 0.22,
      intensity: nextIntensity = 1.0,
      color = "#ffffff",
      center: nextCenter = null,
    } = {}) {
      style = nextStyle || "impact";
      duration = clamp(
        typeof nextDuration === "number" && Number.isFinite(nextDuration) ? nextDuration : 0.22,
        0.12,
        0.7
      );
      flashPhaseDur = Math.min(0.075, duration * 0.42);
      intensity = clamp(
        typeof nextIntensity === "number" && Number.isFinite(nextIntensity) ? nextIntensity : 1.0,
        0.2,
        1.5
      );
      accentRgb = parseHexToRgb(color);
      center =
        nextCenter && typeof nextCenter.x === "number" && typeof nextCenter.y === "number"
          ? { x: nextCenter.x, y: nextCenter.y }
          : null;
      elapsed = 0;
      active = true;
      buildGeometry(style);
    },

    update(rawDt) {
      if (!active) return;
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      elapsed += dt;
      if (elapsed >= duration) {
        active = false;
        elapsed = duration;
      }
    },

    isActive() {
      return active && elapsed < duration;
    },

    getFlashStrength() {
      if (!active || elapsed >= duration) return 0;
      if (elapsed < flashPhaseDur) {
        const t = elapsed / Math.max(0.001, flashPhaseDur);
        return clamp((1 - t * 0.25) * intensity, 0, 1);
      }
      const tailT = (elapsed - flashPhaseDur) / Math.max(0.001, duration - flashPhaseDur);
      return clamp(Math.pow(1 - tailT, 2.2) * 0.38 * intensity, 0, 1);
    },

    reset() {
      active = false;
      elapsed = 0;
      center = null;
      starburstRays = [];
      speedLines = [];
      cracks = [];
    },

    draw(ctx, w, h, time = 0) {
      if (!active || elapsed >= duration || w <= 0 || h <= 0) return;

      const cx = center ? clamp(center.x, w * 0.08, w * 0.92) : w * 0.5;
      const cy = center ? clamp(center.y, h * 0.08, h * 0.92) : h * 0.5;
      const diag = Math.hypot(
        Math.max(cx, w - cx),
        Math.max(cy, h - cy)
      );
      const inten = clamp(intensity, 0.2, 1.35);

      ctx.save();

      // =====================================================================
      // PHASE 1 (~0..75ms): HIGH-CONTRAST ANIME SAKUGA IMPACT FRAME
      // =====================================================================
      if (elapsed < flashPhaseDur) {
        const pT = elapsed / Math.max(0.001, flashPhaseDur);
        // Classic 2-frame anime polarity stutter: bright flash -> dark-ink invert beat
        const isInvertBeat = pT >= 0.46 && style !== "poof";

        if (!isInvertBeat) {
          // Beat A: Crisp white/accent flash + stark black radial impact wedges
          const flashAlpha = clamp((0.46 - pT * 0.14) * inten, 0, 0.68);
          ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
          ctx.fillRect(0, 0, w, h);

          // Stark black ink vignette framing the hit
          const edgeGrad = ctx.createRadialGradient(cx, cy, diag * 0.22, cx, cy, diag * 1.05);
          edgeGrad.addColorStop(0.0, "rgba(5, 5, 10, 0)");
          edgeGrad.addColorStop(0.68, `rgba(6, 6, 12, ${clamp(0.45 * inten, 0, 0.65)})`);
          edgeGrad.addColorStop(1.0, `rgba(4, 4, 8, ${clamp(0.84 * inten, 0, 0.92)})`);
          ctx.fillStyle = edgeGrad;
          ctx.fillRect(0, 0, w, h);
        } else {
          // Beat B: Stark ink-black inverted sakuga frame with razor white starburst!
          const darkAlpha = clamp(0.74 * inten, 0, 0.84);
          ctx.fillStyle = `rgba(5, 5, 10, ${darkAlpha})`;
          ctx.fillRect(0, 0, w, h);

          // High-contrast central white flash blowout
          const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, diag * 0.42);
          coreGrad.addColorStop(0.0, `rgba(255, 255, 255, ${clamp(0.95 * inten, 0, 1)})`);
          coreGrad.addColorStop(
            0.42,
            `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${clamp(0.45 * inten, 0, 0.8)})`
          );
          coreGrad.addColorStop(1.0, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = coreGrad;
          ctx.fillRect(0, 0, w, h);
        }

        // Jagged white/ink starburst spikes radiating explosively from `center`
        ctx.save();
        ctx.translate(cx, cy);
        for (let i = 0; i < starburstRays.length; i++) {
          const ray = starburstRays[i];
          const rIn = diag * ray.innerFrac * (0.75 + pT * 0.5);
          const rOut = diag * ray.outerFrac * (0.9 + pT * 0.25);
          const rMid = (rIn + rOut) * 0.52;

          const aLeft = ray.angle - ray.spread;
          const aRight = ray.angle + ray.spread;
          const aTip = ray.angle + ray.jagMid;

          ctx.beginPath();
          ctx.moveTo(Math.cos(aLeft) * rIn, Math.sin(aLeft) * rIn);
          ctx.lineTo(Math.cos(aLeft + ray.jagMid * 0.6) * rMid, Math.sin(aLeft + ray.jagMid * 0.6) * rMid);
          ctx.lineTo(Math.cos(aTip) * rOut, Math.sin(aTip) * rOut);
          ctx.lineTo(Math.cos(aRight + ray.jagMid * 0.4) * rMid, Math.sin(aRight + ray.jagMid * 0.4) * rMid);
          ctx.lineTo(Math.cos(aRight) * rIn, Math.sin(aRight) * rIn);
          ctx.closePath();

          if (isInvertBeat) {
            ctx.fillStyle = ray.isAccent
              ? `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${clamp(0.92 * inten, 0, 1)})`
              : `rgba(255, 255, 255, ${clamp(0.96 * inten, 0, 1)})`;
          } else {
            ctx.fillStyle = i % 2 === 0
              ? `rgba(8, 8, 14, ${clamp(0.86 * inten, 0, 0.94)})`
              : `rgba(255, 255, 255, ${clamp(0.92 * inten, 0, 1)})`;
          }
          ctx.fill();
        }

        // Sharp negative-space impact lightning cracks
        ctx.lineCap = "round";
        ctx.lineJoin = "miter";
        for (let i = 0; i < cracks.length; i++) {
          const cr = cracks[i];
          ctx.beginPath();
          for (let k = 0; k < cr.segs.length; k++) {
            const sg = cr.segs[k];
            const dist = diag * sg.frac * (0.85 + pT * 0.35);
            const ang = cr.angle + sg.jitter;
            const px = Math.cos(ang) * dist;
            const py = Math.sin(ang) * dist;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = isInvertBeat
            ? `rgba(255, 255, 255, ${clamp(0.92 * inten, 0, 1)})`
            : `rgba(10, 10, 16, ${clamp(0.82 * inten, 0, 0.92)})`;
          ctx.lineWidth = cr.width * (1.2 - pT * 0.3);
          ctx.stroke();
        }

        // Crisp high-contrast shockwave impact ring
        const ringR = lerp(diag * 0.08, diag * 0.28, pT);
        ctx.strokeStyle = isInvertBeat ? "#ffffff" : "#09090e";
        ctx.lineWidth = Math.max(2.5, diag * 0.012 * (1 - pT * 0.4));
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // =====================================================================
      // PHASE 2 (~75ms..duration): TAPERING MANGA SPEED LINES (SHUCHUSEN)
      // =====================================================================
      const tailT =
        elapsed < flashPhaseDur
          ? 0
          : clamp((elapsed - flashPhaseDur) / Math.max(0.001, duration - flashPhaseDur), 0, 1);
      const speedAlpha =
        elapsed < flashPhaseDur
          ? 0.55 * inten
          : Math.pow(1 - tailT, 1.35) * 0.88 * inten;

      if (speedAlpha > 0.01) {
        ctx.save();
        ctx.translate(cx, cy);
        const outerR = diag * 1.15;
        const innerExpand = lerp(0.88, 1.24, tailT);
        const microSpin = Math.sin(time * 42) * 0.004;

        for (let i = 0; i < speedLines.length; i++) {
          const ln = speedLines[i];
          const a = ln.angle + microSpin;
          const rIn = diag * ln.innerFrac * innerExpand;
          if (rIn >= outerR) continue;
          const halfW = ln.thickness * (1 - tailT * 0.45);

          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
          ctx.lineTo(Math.cos(a - halfW) * outerR, Math.sin(a - halfW) * outerR);
          ctx.lineTo(Math.cos(a + halfW) * outerR, Math.sin(a + halfW) * outerR);
          ctx.closePath();

          if (ln.isAccent) {
            ctx.fillStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${clamp(speedAlpha * 0.65, 0, 0.9)})`;
          } else if (ln.isLight) {
            ctx.fillStyle = `rgba(255, 255, 255, ${clamp(speedAlpha * 0.78, 0, 0.92)})`;
          } else {
            ctx.fillStyle = `rgba(8, 8, 14, ${clamp(speedAlpha * 0.72, 0, 0.86)})`;
          }
          ctx.fill();
        }

        // Fading expanding sakuga echo ring
        if (elapsed >= flashPhaseDur) {
          const echoR = lerp(diag * 0.22, diag * 0.68, 1 - Math.pow(1 - tailT, 2));
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, ${clamp(speedAlpha * 0.6, 0, 0.85)})`;
          ctx.lineWidth = Math.max(1.2, 4.5 * (1 - tailT));
          ctx.beginPath();
          ctx.arc(0, 0, echoR, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    },
  };
}
