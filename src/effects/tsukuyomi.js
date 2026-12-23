/**
 * ============================================================================
 * TSUKUYOMI / DOMAIN EXPANSION WORLD VFX MODULE
 * ----------------------------------------------------------------------------
 * Renders Itachi's iconic crimson-and-monochrome genjutsu domain:
 *   - `drawBackground(ctx, w, h, time)`:
 *       * Translucent blood-crimson sky wash letting B&W video shine through.
 *       * Giant glowing crimson Blood Moon in upper-right sky with subtle
 *         expanding dark-moon ripples & Sharingan/eclipse rings.
 *       * Drifting crimson mist clouds & dramatic red/black vignette framing.
 *   - `drawForeground(ctx, w, h, time)`:
 *       * Crisp vector silhouetted flapping crows gliding across the frame.
 *       * Floating crimson ash motes with gentle ember flicker.
 * ============================================================================
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";

const MAX_DT = 0.05;

const TSUKUYOMI_SPRITES = {
  moonGlow: createRadialSprite(160, [
    [0.0, "rgba(255, 62, 74, 0.72)"],
    [0.34, "rgba(210, 18, 36, 0.44)"],
    [0.68, "rgba(128, 6, 20, 0.16)"],
    [1.0, "rgba(40, 0, 8, 0)"],
  ]),
  crimsonMist: createRadialSprite(128, [
    [0.0, "rgba(185, 16, 34, 0.34)"],
    [0.45, "rgba(118, 8, 22, 0.18)"],
    [0.82, "rgba(48, 2, 10, 0.05)"],
    [1.0, "rgba(18, 0, 4, 0)"],
  ]),
  ashDot: createRadialSprite(32, [
    [0.0, "rgba(255, 128, 128, 0.96)"],
    [0.42, "rgba(220, 28, 42, 0.65)"],
    [1.0, "rgba(96, 4, 14, 0)"],
  ]),
};

function getQualityCounts(quality) {
  const q = quality || QUALITY_PRESETS.medium;
  const maxFlames = q.fireMaxFlames || 84;
  if (maxFlames <= 50) {
    return { crows: 6, mists: 5, ash: 18 };
  }
  if (maxFlames >= 120) {
    return { crows: 16, mists: 12, ash: 48 };
  }
  return { crows: 11, mists: 8, ash: 30 };
}

/**
 * Draws a crisp anime silhouetted crow with articulated flapping wings.
 */
function drawCrowSilhouette(ctx, crow, alpha) {
  const flap = Math.sin(crow.wingPhase);
  const s = crow.size;
  const dir = crow.vx >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(crow.x, crow.y);
  ctx.scale(dir, 1);
  ctx.rotate(crow.tilt + flap * 0.08);
  ctx.globalAlpha = clamp(alpha, 0, 1);

  const wingSpan = s * 1.48;
  const wingLift = flap * s * 0.92;
  const elbowLift = flap * s * 0.52 - s * 0.18;
  const farWingLift = Math.sin(crow.wingPhase - 0.35) * s * 0.84;

  // Back/far wing (slightly darker behind body)
  ctx.fillStyle = "#12040a";
  ctx.beginPath();
  ctx.moveTo(s * 0.14, -s * 0.04);
  ctx.quadraticCurveTo(s * 0.08, -s * 0.35 - farWingLift * 0.65, -s * 0.45, -s * 0.28 - farWingLift);
  ctx.quadraticCurveTo(-s * 0.18, -s * 0.05 - farWingLift * 0.25, -s * 0.18, s * 0.04);
  ctx.closePath();
  ctx.fill();

  // Sleek crow body, fanned tail feathers & sharp head/beak
  ctx.fillStyle = "#080206";
  ctx.beginPath();
  // Pointed beak tip
  ctx.moveTo(s * 0.92, -s * 0.04);
  // Head crown -> upper neck -> back
  ctx.quadraticCurveTo(s * 0.64, -s * 0.22, s * 0.36, -s * 0.14);
  ctx.quadraticCurveTo(-s * 0.08, -s * 0.16, -s * 0.56, -s * 0.03);
  // Fanned tail feathers
  ctx.lineTo(-s * 1.02, -s * 0.18);
  ctx.lineTo(-s * 0.88, 0.02 * s);
  ctx.lineTo(-s * 1.04, s * 0.14);
  ctx.lineTo(-s * 0.54, s * 0.14);
  // Chest curve back to lower beak
  ctx.quadraticCurveTo(s * 0.04, s * 0.22, s * 0.46, s * 0.08);
  ctx.quadraticCurveTo(s * 0.68, s * 0.06, s * 0.92, -s * 0.04);
  ctx.closePath();
  ctx.fill();

  // Near sweeping primary wing with crisp notched silhouette
  ctx.beginPath();
  ctx.moveTo(s * 0.22, -s * 0.02);
  ctx.quadraticCurveTo(
    s * 0.05,
    elbowLift - s * 0.24,
    -wingSpan * 0.48,
    -wingLift - s * 0.22
  );
  // Outer wingtip primary feather notches
  ctx.lineTo(-wingSpan * 0.72, -wingLift * 1.06 - s * 0.06);
  ctx.lineTo(-wingSpan * 0.56, -wingLift * 0.72 + s * 0.14);
  ctx.lineTo(-wingSpan * 0.66, -wingLift * 0.58 + s * 0.22);
  ctx.quadraticCurveTo(-s * 0.18, elbowLift * 0.32 + s * 0.18, -s * 0.24, s * 0.08);
  ctx.closePath();
  ctx.fill();

  // Subtle crimson lunar rim-light along leading wing & crown edge
  ctx.strokeStyle = `rgba(239, 44, 58, ${clamp(alpha * 0.46, 0, 0.6)})`;
  ctx.lineWidth = Math.max(0.85, s * 0.055);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(s * 0.88, -s * 0.05);
  ctx.quadraticCurveTo(s * 0.52, -s * 0.21, s * 0.22, -s * 0.08);
  ctx.quadraticCurveTo(s * 0.02, elbowLift - s * 0.22, -wingSpan * 0.66, -wingLift - s * 0.08);
  ctx.stroke();

  ctx.restore();
}

export function createTsukuyomiModule() {
  const crows = [];
  const mists = [];
  const ashMotes = [];
  const moonRipples = [];

  let intensity = 0;
  let wasActive = false;
  let rippleTimer = 0;
  let lastW = 1280;
  let lastH = 720;

  function spawnCrow(w, h, anywhereOnScreen = false) {
    const goRight = Math.random() < 0.62;
    const depth = randRange(0.48, 1.32);
    const size = lerp(11, 28, (depth - 0.48) / 0.84) * clamp(Math.min(w, h) / 720, 0.65, 1.35);
    const speed = randRange(135, 310) * depth * clamp(w / 1280, 0.65, 1.4);
    const startX = anywhereOnScreen
      ? randRange(w * 0.05, w * 0.95)
      : goRight
        ? -size * 3.5 - randRange(0, w * 0.22)
        : w + size * 3.5 + randRange(0, w * 0.22);

    return {
      x: startX,
      y: randRange(h * 0.08, h * 0.84),
      vx: goRight ? speed : -speed,
      vy: randRange(-26, 22) * depth,
      size,
      depth,
      wingPhase: randRange(0, Math.PI * 2),
      wingSpeed: randRange(9.5, 15.5) * (1.25 - depth * 0.2),
      waveFreq: randRange(1.4, 3.2),
      waveAmp: randRange(12, 38) * depth,
      seed: randRange(0, Math.PI * 2),
      tilt: randRange(-0.14, 0.14),
    };
  }

  function spawnMist(w, h, anywhere = false) {
    const r = randRange(140, 310) * clamp(Math.min(w, h) / 720, 0.65, 1.45);
    return {
      x: anywhere ? randRange(0, w) : -r * 1.2,
      y: randRange(h * 0.12, h * 0.95),
      vx: randRange(18, 46),
      r,
      scaleY: randRange(0.36, 0.62),
      alpha: randRange(0.28, 0.58),
      seed: randRange(0, Math.PI * 2),
    };
  }

  function spawnAsh(w, h, anywhere = false) {
    return {
      x: randRange(0, w),
      y: anywhere ? randRange(0, h) : h + randRange(10, 60),
      vx: randRange(-24, 34),
      vy: randRange(-58, -18),
      size: randRange(2.0, 5.2),
      age: anywhere ? randRange(0, 2.2) : 0,
      life: randRange(2.6, 5.4),
      seed: randRange(0, Math.PI * 2),
      twinkle: randRange(4.5, 10.5),
    };
  }

  function ensurePools(counts, w, h, initialScatter = false) {
    while (crows.length < counts.crows) {
      crows.push(spawnCrow(w, h, initialScatter));
    }
    if (crows.length > counts.crows) crows.length = counts.crows;

    while (mists.length < counts.mists) {
      mists.push(spawnMist(w, h, true));
    }
    if (mists.length > counts.mists) mists.length = counts.mists;

    while (ashMotes.length < counts.ash) {
      ashMotes.push(spawnAsh(w, h, true));
    }
    if (ashMotes.length > counts.ash) ashMotes.length = counts.ash;
  }

  return {
    getIntensity() {
      return intensity;
    },

    isActive() {
      return intensity > 0.02;
    },

    reset() {
      intensity = 0;
      wasActive = false;
      rippleTimer = 0;
      crows.length = 0;
      mists.length = 0;
      ashMotes.length = 0;
      moonRipples.length = 0;
    },

    update(rawDt, time, active = false, quality = QUALITY_PRESETS.medium, bounds = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const w = bounds && bounds.width > 0 ? bounds.width : lastW;
      const h = bounds && bounds.height > 0 ? bounds.height : lastH;
      lastW = w;
      lastH = h;

      const isOn = Boolean(active);
      const target = isOn ? 1 : 0;
      const rampSpeed = isOn ? 2.8 : 2.1;
      intensity = lerp(intensity, target, 1 - Math.exp(-rampSpeed * dt));
      if (intensity < 0.004 && !isOn) {
        intensity = 0;
        wasActive = false;
        return;
      }

      const counts = getQualityCounts(quality);
      const justActivated = isOn && !wasActive;
      wasActive = isOn;
      ensurePools(counts, w, h, justActivated);

      // Periodic expanding dark crimson moon ripples
      rippleTimer -= dt;
      if (isOn && rippleTimer <= 0) {
        while (moonRipples.length >= 5) moonRipples.shift();
        moonRipples.push({ age: 0, life: 3.1 });
        rippleTimer = 1.15;
      }
      for (let i = moonRipples.length - 1; i >= 0; i--) {
        moonRipples[i].age += dt;
        if (moonRipples[i].age >= moonRipples[i].life) {
          moonRipples.splice(i, 1);
        }
      }

      // Step flapping crows gliding across the sky
      for (let i = 0; i < crows.length; i++) {
        const c = crows[i];
        c.wingPhase += c.wingSpeed * dt;
        const glideWave = Math.sin(time * c.waveFreq + c.seed) * c.waveAmp;
        c.x += c.vx * dt;
        c.y += (c.vy + glideWave * 0.45) * dt;

        const margin = c.size * 4.5;
        if ((c.vx > 0 && c.x > w + margin) || (c.vx < 0 && c.x < -margin) || c.y < -margin || c.y > h + margin) {
          crows[i] = spawnCrow(w, h, false);
        }
      }

      // Step drifting crimson mist clouds
      for (let i = 0; i < mists.length; i++) {
        const m = mists[i];
        m.x += m.vx * dt;
        m.y += Math.sin(time * 0.65 + m.seed) * 7 * dt;
        if (m.x - m.r > w + 40) {
          mists[i] = spawnMist(w, h, false);
        }
      }

      // Step floating red ash motes
      for (let i = 0; i < ashMotes.length; i++) {
        const a = ashMotes[i];
        a.age += dt;
        a.x += (a.vx + Math.sin(time * 2.2 + a.seed) * 22) * dt;
        a.y += a.vy * dt;
        if (a.age >= a.life || a.y < -20) {
          ashMotes[i] = spawnAsh(w, h, false);
        }
      }
    },

    drawBackground(ctx, w, h, time = 0) {
      if (intensity <= 0.005 || w <= 0 || h <= 0) return;
      lastW = w;
      lastH = h;

      const inten = clamp(intensity, 0, 1);
      const minDim = Math.min(w, h);
      const moonX = w * 0.78;
      const moonY = h * 0.24;
      const moonR = clamp(minDim * 0.175, 58, 175);

      ctx.save();

      // 1. Translucent deep crimson-tinted sky gradient (preserves monochrome subject visibility)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0.0, `rgba(116, 6, 18, ${0.52 * inten})`);
      skyGrad.addColorStop(0.42, `rgba(148, 12, 26, ${0.34 * inten})`);
      skyGrad.addColorStop(0.76, `rgba(74, 4, 14, ${0.38 * inten})`);
      skyGrad.addColorStop(1.0, `rgba(14, 2, 6, ${0.62 * inten})`);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Giant glowing crimson Blood Moon in upper-right sky
      if (TSUKUYOMI_SPRITES.moonGlow) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const haloR = moonR * (2.65 + 0.08 * Math.sin(time * 2.2));
        ctx.globalAlpha = clamp(inten * 0.85, 0, 1);
        ctx.drawImage(
          TSUKUYOMI_SPRITES.moonGlow,
          moonX - haloR,
          moonY - haloR,
          haloR * 2,
          haloR * 2
        );
        ctx.restore();
      }

      // Subtle expanding dark-crimson moon ripples radiating from Blood Moon
      for (let i = 0; i < moonRipples.length; i++) {
        const rp = moonRipples[i];
        const t = clamp(rp.age / rp.life, 0, 1);
        const r = lerp(moonR * 1.02, moonR * 3.1, t);
        const alpha = (1 - t) * (1 - t) * 0.36 * inten;
        ctx.strokeStyle = `rgba(220, 24, 42, ${alpha})`;
        ctx.lineWidth = Math.max(1.2, (3.2 - t * 2.2) * clamp(minDim / 720, 0.7, 1.3));
        ctx.beginPath();
        ctx.arc(moonX, moonY, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Blood Moon disc + eclipse corona + subtle Sharingan rings
      ctx.save();
      ctx.translate(moonX, moonY);
      ctx.globalAlpha = clamp(inten * 0.88, 0, 1);

      const discGrad = ctx.createRadialGradient(
        -moonR * 0.22,
        -moonR * 0.22,
        moonR * 0.08,
        0,
        0,
        moonR
      );
      discGrad.addColorStop(0.0, "#ff4d5a");
      discGrad.addColorStop(0.45, "#dc1424");
      discGrad.addColorStop(0.84, "#8a0814");
      discGrad.addColorStop(1.0, "#3b0309");
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(0, 0, moonR, 0, Math.PI * 2);
      ctx.fill();

      // Clip interior moon markings (craters + subtle Sharingan eclipse rings)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, moonR * 0.99, 0, Math.PI * 2);
      ctx.clip();

      // Subtle lunar mare dark-crimson patches
      ctx.fillStyle = "rgba(54, 2, 10, 0.28)";
      ctx.beginPath();
      ctx.ellipse(-moonR * 0.28, -moonR * 0.14, moonR * 0.32, moonR * 0.22, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(moonR * 0.3, moonR * 0.26, moonR * 0.26, moonR * 0.18, 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Concentric faint Sharingan / Infinite Tsukuyomi eclipse rings
      ctx.strokeStyle = "rgba(24, 2, 6, 0.42)";
      ctx.lineWidth = Math.max(1.2, moonR * 0.022);
      for (const frac of [0.38, 0.62, 0.84]) {
        ctx.beginPath();
        ctx.arc(0, 0, moonR * frac, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Slowly rotating subtle 3-tomoe shadow silhouettes etched inside the Blood Moon
      ctx.save();
      ctx.rotate(time * 0.18);
      ctx.fillStyle = "rgba(18, 2, 6, 0.36)";
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI * 2) / 3);
        ctx.translate(0, -moonR * 0.62);
        const tr = moonR * 0.075;
        ctx.beginPath();
        ctx.arc(0, 0, tr, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(tr * 0.4, -tr * 0.65);
        ctx.quadraticCurveTo(tr * 2.0, -tr * 0.1, tr * 1.35, tr * 1.28);
        ctx.quadraticCurveTo(tr * 1.0, tr * 0.3, -tr * 0.2, tr * 0.42);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Central eclipse iris ring
      ctx.fillStyle = "rgba(22, 2, 8, 0.38)";
      ctx.beginPath();
      ctx.arc(0, 0, moonR * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Crisp fiery crimson eclipse rim
      ctx.strokeStyle = `rgba(255, 96, 108, ${0.55 * inten})`;
      ctx.lineWidth = Math.max(1.5, moonR * 0.028);
      ctx.beginPath();
      ctx.arc(0, 0, moonR * 0.99, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 3. Drifting crimson mist clouds
      if (TSUKUYOMI_SPRITES.crimsonMist) {
        ctx.save();
        for (let i = 0; i < mists.length; i++) {
          const m = mists[i];
          ctx.globalAlpha = clamp(m.alpha * inten, 0, 0.65);
          ctx.drawImage(
            TSUKUYOMI_SPRITES.crimsonMist,
            m.x - m.r,
            m.y - m.r * m.scaleY,
            m.r * 2,
            m.r * m.scaleY * 2
          );
        }
        ctx.restore();
      }

      // 4. Dramatic red/black vignette framing the monochrome video
      const vigOuter = Math.hypot(w * 0.5, h * 0.5) * 1.08;
      const vigInner = Math.min(w, h) * 0.28;
      const vigGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, vigInner, w * 0.5, h * 0.5, vigOuter);
      vigGrad.addColorStop(0.0, "rgba(0, 0, 0, 0)");
      vigGrad.addColorStop(0.58, `rgba(92, 4, 14, ${0.22 * inten})`);
      vigGrad.addColorStop(0.84, `rgba(38, 2, 8, ${0.56 * inten})`);
      vigGrad.addColorStop(1.0, `rgba(6, 0, 3, ${0.84 * inten})`);
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.restore();
    },

    drawForeground(ctx, w, h, time = 0) {
      if (intensity <= 0.005 || w <= 0 || h <= 0) return;

      const inten = clamp(intensity, 0, 1);
      ctx.save();

      // 1. Crisp vector silhouetted flapping crows gliding across the foreground
      for (let i = 0; i < crows.length; i++) {
        const c = crows[i];
        const depthAlpha = lerp(0.68, 0.96, clamp((c.depth - 0.48) / 0.84, 0, 1));
        drawCrowSilhouette(ctx, c, depthAlpha * inten);
      }

      // 2. Faint floating red ash motes
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < ashMotes.length; i++) {
        const a = ashMotes[i];
        const t = clamp(a.age / a.life, 0, 1);
        const env = t < 0.16 ? t / 0.16 : Math.pow(1 - (t - 0.16) / 0.84, 1.2);
        const flicker = 0.65 + 0.35 * Math.sin(time * a.twinkle + a.seed);
        const alpha = env * flicker * 0.72 * inten;
        if (alpha <= 0.01) continue;

        if (TSUKUYOMI_SPRITES.ashDot) {
          const r = a.size * 1.9;
          ctx.globalAlpha = clamp(alpha, 0, 1);
          ctx.drawImage(TSUKUYOMI_SPRITES.ashDot, a.x - r, a.y - r, r * 2, r * 2);
        } else {
          ctx.fillStyle = `rgba(255, 86, 96, ${clamp(alpha, 0, 1)})`;
          ctx.beginPath();
          ctx.arc(a.x, a.y, a.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      ctx.restore();
    },
  };
}
