/**
 * Fireball Visual Effect (1-Finger Gesture — Pointing Above Index Tip #8)
 *
 * How it renders (layered back-to-front using additive "lighter" blending):
 *   1. Soft warm ambient halo centered slightly beyond index fingertip #8 along the 6 -> 8 pointing vector.
 *   2. Rising buoyant flame puffs that shift from core -> primary -> deep secondary as they age.
 *   3. Animated licking flame tongues that lean opposite to hand velocity for realistic inertia.
 *   4. Pulsing white-hot inner core + brief ignition flare when the gesture first activates.
 *   5. Fine spark embers with velocity-stretched trails and sinusoidal twinkle.
 *
 * Supports optional Chakra Color Themes (`theme` from `CHAKRA_THEMES`) with fast cached
 * offscreen radial sprites and graceful fallback to Classic fire colors.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, SPRITES, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;
const ANCHOR_FORWARD_MULT = 0.31;
const ANCHOR_LIFT_MULT = 0.07;

const CLASSIC_FIRE = {
  core: "255, 252, 232",
  primary: "255, 168, 38",
  secondary: "232, 58, 8",
  glow: "255, 108, 20",
  sparkHot: "#FFF3B0",
  sparkCool: "#FF8811",
};

const themedSpriteCache = new Map();

function resolveFireTheme(theme) {
  if (!theme || (theme.id === "classic" && !theme._hueShifted) || !theme.fire) {
    return { isClassic: true, pal: CLASSIC_FIRE, sprites: SPRITES };
  }
  const f = theme.fire;
  const pal = {
    core: f.coreRgb || CLASSIC_FIRE.core,
    primary: f.primaryRgb || CLASSIC_FIRE.primary,
    secondary: f.secondaryRgb || CLASSIC_FIRE.secondary,
    glow: f.glowRgb || f.primaryRgb || CLASSIC_FIRE.glow,
    sparkHot: f.core || CLASSIC_FIRE.sparkHot,
    sparkCool: f.primary || CLASSIC_FIRE.sparkCool,
  };
  const key = `${pal.core}|${pal.primary}|${pal.secondary}|${pal.glow}`;
  let sprites = themedSpriteCache.get(key);
  if (!sprites) {
    if (themedSpriteCache.size > 24) themedSpriteCache.clear();
    sprites = {
      fireAmbient: createRadialSprite(128, [
        [0.0, `rgba(${pal.primary}, 0.56)`],
        [0.32, `rgba(${pal.glow}, 0.28)`],
        [0.68, `rgba(${pal.secondary}, 0.09)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      fireCore: createRadialSprite(96, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.28, `rgba(${pal.core}, 0.96)`],
        [0.58, `rgba(${pal.primary}, 0.58)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      flameYellow: createRadialSprite(64, [
        [0.0, `rgba(${pal.core}, 0.95)`],
        [0.38, `rgba(${pal.primary}, 0.74)`],
        [0.75, `rgba(${pal.glow}, 0.24)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      flameOrange: createRadialSprite(64, [
        [0.0, `rgba(${pal.primary}, 0.86)`],
        [0.42, `rgba(${pal.glow}, 0.62)`],
        [0.78, `rgba(${pal.secondary}, 0.2)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      flameRed: createRadialSprite(64, [
        [0.0, `rgba(${pal.secondary}, 0.74)`],
        [0.48, `rgba(${pal.secondary}, 0.42)`],
        [0.82, `rgba(${pal.secondary}, 0.12)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      spark: createRadialSprite(32, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.35, `rgba(${pal.core}, 0.88)`],
        [0.75, `rgba(${pal.primary}, 0.28)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
    };
    themedSpriteCache.set(key, sprites);
  }
  return { isClassic: false, pal, sprites };
}

export function createFireInstance() {
  const flames = [];
  const sparks = [];
  let flameEmitAcc = 0;
  let sparkEmitAcc = 0;
  let flareBoost = 0;
  let lastAnchor = { x: 0, y: 0, valid: false };
  let prevAnchor = { x: 0, y: 0, valid: false };
  let smoothVel = { x: 0, y: 0 };
  let lastScale = 1;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  // Position the fireball slightly beyond index fingertip (#8) along the PIP (#6) -> TIP (#8) ray.
  function computeAnchor(slot) {
    if (!slot || !slot.active || !slot.points) {
      return lastAnchor.valid ? { x: lastAnchor.x, y: lastAnchor.y } : null;
    }
    const pip = slot.points[6];
    const tip = slot.points[8];
    let dx = tip.x - pip.x;
    let dy = tip.y - pip.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    const offset = slot.palmScale * ANCHOR_FORWARD_MULT;
    return {
      x: tip.x + dx * offset,
      y: tip.y + dy * offset - slot.palmScale * ANCHOR_LIFT_MULT,
    };
  }

  function trimParticles(maxFlames, maxSparks) {
    if (flames.length > maxFlames) {
      flames.splice(0, flames.length - maxFlames);
    }
    if (sparks.length > maxSparks) {
      sparks.splice(0, sparks.length - maxSparks);
    }
  }

  function spawnFlame(anchor, scale, vel, maxFlames, isBurst = false) {
    if (maxFlames <= 0) return;
    while (flames.length >= maxFlames) flames.shift();

    const spreadR = 11 * scale;
    const angle = randRange(0, Math.PI * 2);
    const rad = Math.sqrt(Math.random()) * spreadR;
    const speedMult = isBurst ? 1.45 : 1.0;

    flames.push({
      x: anchor.x + Math.cos(angle) * rad,
      y: anchor.y + Math.sin(angle) * rad * 0.72,
      vx: randRange(-26, 26) * scale * speedMult + clamp(-vel.x * 0.24, -220, 220),
      vy: randRange(-135, -72) * scale * speedMult + clamp(-vel.y * 0.16, -120, 90),
      size: randRange(21, 38) * scale * (isBurst ? 1.15 : 1.0),
      age: 0,
      life: randRange(0.28, 0.55),
      wobbleFreq: randRange(7, 13),
      wobbleAmp: randRange(14, 34) * scale,
      seed: randRange(0, Math.PI * 2),
    });
  }

  function spawnSpark(anchor, scale, vel, maxSparks, isBurst = false) {
    if (maxSparks <= 0) return;
    while (sparks.length >= maxSparks) sparks.shift();

    const angle = isBurst ? randRange(0, Math.PI * 2) : randRange(-Math.PI * 0.88, -Math.PI * 0.12);
    const speed = (isBurst ? randRange(90, 240) : randRange(65, 175)) * scale;
    const offsetR = randRange(4, 16) * scale;

    sparks.push({
      x: anchor.x + randRange(-offsetR, offsetR),
      y: anchor.y + randRange(-offsetR * 0.7, offsetR * 0.5),
      px: anchor.x,
      py: anchor.y,
      vx: Math.cos(angle) * speed - clamp(vel.x * 0.34, -320, 320),
      vy:
        Math.sin(angle) * speed -
        (isBurst ? 50 * scale : 45 * scale) -
        clamp(vel.y * 0.22, -180, 180),
      size: randRange(3.2, 7.0) * scale,
      age: 0,
      life: randRange(0.45, 1.02),
      wobbleFreq: randRange(5.5, 11.5),
      wobbleAmp: randRange(26, 66) * scale,
      seed: randRange(0, Math.PI * 2),
      twinkle: randRange(10, 20),
    });
  }

  return {
    getAnchor() {
      return lastAnchor.valid ? { x: lastAnchor.x, y: lastAnchor.y, scale: lastScale } : null;
    },

    reset() {
      flames.length = 0;
      sparks.length = 0;
      flameEmitAcc = 0;
      sparkEmitAcc = 0;
      flareBoost = 0;
      lastAnchor.valid = false;
      prevAnchor.valid = false;
      smoothVel.x = 0;
      smoothVel.y = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    hasLiveVisuals(intensity) {
      return intensity > 0.005 || flames.length > 0 || sparks.length > 0;
    },

    onActivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      const anchor = computeAnchor(slot);
      if (!anchor) return;
      lastAnchor = { x: anchor.x, y: anchor.y, valid: true };
      prevAnchor = { x: anchor.x, y: anchor.y, valid: true };
      lastScale = (slot && slot.scaleFactor) || 1;
      flareBoost = 1.0;

      const burstSparks = Math.min(24, Math.round(q.fireMaxSparks * 0.34));
      for (let i = 0; i < burstSparks; i++) {
        spawnSpark(anchor, lastScale, { x: 0, y: 0 }, q.fireMaxSparks, true);
      }
      const burstFlames = Math.min(12, Math.round(q.fireMaxFlames * 0.2));
      for (let i = 0; i < burstFlames; i++) {
        spawnFlame(anchor, lastScale, { x: 0, y: 0 }, q.fireMaxFlames, true);
      }
    },

    onDeactivate() {},

    update(rawDt, time, slot, intensity, isActive, quality = QUALITY_PRESETS.medium, meta = null, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme || (meta && meta.theme), lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const maxFlames = scaleParticleCap(q.fireMaxFlames, mods.densityMult, 12, 260);
      const maxSparks = scaleParticleCap(q.fireMaxSparks, mods.densityMult, 8, 210);
      trimParticles(maxFlames, maxSparks);

      const anchor = computeAnchor(slot);
      if (anchor) {
        if (prevAnchor.valid && dt > 0.0001) {
          const rawVx = (anchor.x - prevAnchor.x) / dt;
          const rawVy = (anchor.y - prevAnchor.y) / dt;
          const vAlpha = 1 - Math.exp(-14 * dt);
          smoothVel.x = lerp(smoothVel.x, clamp(rawVx, -1800, 1800), vAlpha);
          smoothVel.y = lerp(smoothVel.y, clamp(rawVy, -1800, 1800), vAlpha);
        }
        prevAnchor = { x: anchor.x, y: anchor.y, valid: true };
        lastAnchor = { x: anchor.x, y: anchor.y, valid: true };
        if (slot && slot.active) lastScale = slot.scaleFactor;
      } else {
        smoothVel.x *= Math.exp(-6 * dt);
        smoothVel.y *= Math.exp(-6 * dt);
      }

      flareBoost = Math.max(0, flareBoost - dt * 2.9);

      const scale = lastScale * mods.scaleBoost;
      const speed = Math.hypot(smoothVel.x, smoothVel.y);
      const motionFactor = clamp(speed / (420 * lastScale), 0, 2.2);

      if (isActive && lastAnchor.valid && intensity > 0.08) {
        const emitStrength = clamp(intensity * (1 + flareBoost * 0.7), 0.2, 1.8);
        flameEmitAcc += q.fireFlameRate * emitStrength * mods.densityMult * dt;
        sparkEmitAcc += q.fireSparkRate * (emitStrength + motionFactor * 1.45) * mods.densityMult * dt;

        let fCount = Math.min(Math.floor(flameEmitAcc), maxFlames);
        flameEmitAcc = Math.max(0, flameEmitAcc - Math.floor(flameEmitAcc));
        while (fCount-- > 0) {
          spawnFlame(lastAnchor, scale, smoothVel, maxFlames, false);
        }

        let sCount = Math.min(Math.floor(sparkEmitAcc), maxSparks);
        sparkEmitAcc = Math.max(0, sparkEmitAcc - Math.floor(sparkEmitAcc));
        while (sCount-- > 0) {
          spawnSpark(lastAnchor, scale, smoothVel, maxSparks, false);
        }
      }

      for (let i = flames.length - 1; i >= 0; i--) {
        const p = flames[i];
        p.age += dt;
        if (p.age >= p.life) {
          flames.splice(i, 1);
          continue;
        }
        p.vy -= 140 * scale * mods.gravityMult * dt;
        p.vx *= Math.exp(-2.8 * dt);
        const wobble = Math.sin(time * p.wobbleFreq * mods.swirlMult + p.seed) * p.wobbleAmp;
        p.x += (p.vx + wobble) * dt;
        p.y += p.vy * dt;
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          sparks.splice(i, 1);
          continue;
        }
        s.px = s.x;
        s.py = s.y;
        s.vy -= 55 * scale * mods.gravityMult * dt;
        s.vx *= Math.exp(-1.9 * dt);
        s.vy *= Math.exp(-0.9 * dt);
        const driftX = Math.sin(time * s.wobbleFreq * mods.swirlMult + s.seed) * s.wobbleAmp;
        s.x += (s.vx + driftX) * dt;
        s.y += s.vy * dt;
      }
    },

    draw(ctx, time, slot, intensity, quality = QUALITY_PRESETS.medium, theme = null, meta = null) {
      if (!lastAnchor.valid && flames.length === 0 && sparks.length === 0) return;

      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const { pal, sprites } = resolveFireTheme(theme);
      const scale = lastScale * mods.scaleBoost;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const ax = lastAnchor.x;
      const ay = lastAnchor.y;
      const pulse =
        1 +
        0.08 * Math.sin(time * 9.5 * swirlMult) +
        0.045 * Math.sin(time * 17.3 * swirlMult + 1.2) +
        flareBoost * 0.38;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 1. Soft warm ambient glow
      if (intensity > 0.01 && lastAnchor.valid && sprites.fireAmbient) {
        const glowR = 110 * scale * pulse * (0.65 + 0.35 * intensity) * clamp(0.65 + 0.35 * glowMult, 0.55, 1.85);
        ctx.globalAlpha = clamp(intensity * (0.72 + flareBoost * 0.35) * glowMult, 0, 1);
        ctx.drawImage(sprites.fireAmbient, ax - glowR, ay - glowR * 1.08, glowR * 2, glowR * 2);
      }

      // 2. Rising flame particles (core -> primary -> deep secondary)
      for (let i = 0; i < flames.length; i++) {
        const p = flames[i];
        const t = p.age / p.life;
        const sizeScale =
          t < 0.25 ? lerp(0.75, 1.12, t / 0.25) : lerp(1.12, 0.28, (t - 0.25) / 0.75);
        const r = p.size * sizeScale;
        const alpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.35);
        const sprite =
          t < 0.28 ? sprites.flameYellow : t < 0.62 ? sprites.flameOrange : sprites.flameRed;
        if (!sprite) continue;

        ctx.globalAlpha = clamp(alpha * 0.85 * clamp(glowMult * 0.7 + 0.3, 0.55, 1.35), 0, 1);
        ctx.drawImage(sprite, p.x - r, p.y - r * 1.15, r * 2, r * 2.25);
      }

      // 3. Licking flame tongues & bright pulsing core
      if (intensity > 0.01 && lastAnchor.valid) {
        const tiltX = clamp(-smoothVel.x * 0.055, -36 * scale, 36 * scale);
        const baseR = 23 * scale * intensity * pulse;
        const tongueCount = q.fireTongueCount;

        for (let i = 0; i < tongueCount; i++) {
          const phase = time * (8.5 + i * 2.3) * swirlMult + i * 1.7;
          const sway = Math.sin(phase) * 11 * scale + tiltX * (0.75 + i * 0.14);
          const tipHeight =
            (45 + (i % 3) * 16 + Math.sin(phase * 1.4) * 9) * scale * intensity * pulse;
          const spreadW = baseR * (0.92 - i * 0.08);

          const grad = ctx.createLinearGradient(ax, ay + baseR * 0.72, ax + sway, ay - tipHeight);
          grad.addColorStop(0.0, `rgba(${pal.glow}, 0)`);
          grad.addColorStop(0.18, `rgba(${pal.core}, 0.86)`);
          grad.addColorStop(0.45, `rgba(${pal.primary}, 0.70)`);
          grad.addColorStop(0.76, `rgba(${pal.secondary}, 0.42)`);
          grad.addColorStop(1.0, `rgba(${pal.secondary}, 0)`);

          ctx.globalAlpha = clamp(intensity * 0.78 * clamp(glowMult * 0.6 + 0.4, 0.55, 1.35), 0, 1);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(ax - spreadW, ay + baseR * 0.12);
          ctx.quadraticCurveTo(
            ax - spreadW * 0.95 + sway * 0.45,
            ay - tipHeight * 0.45,
            ax + sway,
            ay - tipHeight
          );
          ctx.quadraticCurveTo(
            ax + spreadW * 0.95 + sway * 0.45,
            ay - tipHeight * 0.45,
            ax + spreadW,
            ay + baseR * 0.12
          );
          ctx.quadraticCurveTo(ax, ay + baseR * 0.92, ax - spreadW, ay + baseR * 0.12);
          ctx.closePath();
          ctx.fill();
        }

        if (sprites.fireCore) {
          const coreR = 28 * scale * intensity * pulse * clamp(0.75 + 0.25 * glowMult, 0.65, 1.5);
          ctx.globalAlpha = clamp(intensity * (0.95 + flareBoost * 0.25) * clamp(glowMult * 0.7 + 0.3, 0.6, 1.25), 0, 1);
          ctx.drawImage(sprites.fireCore, ax - coreR, ay - coreR * 0.96, coreR * 2, coreR * 2);

          if (flareBoost > 0.05) {
            const flashR = coreR * (1.5 + (1 - flareBoost) * 1.4);
            ctx.globalAlpha = clamp(flareBoost * 0.55 * glowMult, 0, 1);
            ctx.drawImage(sprites.fireCore, ax - flashR, ay - flashR, flashR * 2, flashR * 2);
          }
        }
      }

      // 4. Fine bright spark embers with velocity-stretched trails
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const t = s.age / s.life;
        const twinkle = 0.72 + 0.28 * Math.sin(time * s.twinkle + s.seed);
        const alpha = Math.pow(1 - t, 1.15) * twinkle;
        const r = s.size * (1 - t * 0.5);

        const segLen = Math.hypot(s.x - s.px, s.y - s.py);
        if (segLen > 1.5) {
          ctx.globalAlpha = clamp(alpha * 0.75 * clamp(glowMult * 0.5 + 0.5, 0.6, 1.3), 0, 1);
          ctx.strokeStyle = t < 0.45 ? pal.sparkHot : pal.sparkCool;
          ctx.lineWidth = Math.max(1.1, r * 0.42);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(s.px, s.py);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }

        if (sprites.spark) {
          ctx.globalAlpha = clamp(alpha * clamp(glowMult * 0.6 + 0.4, 0.6, 1.3), 0, 1);
          ctx.drawImage(sprites.spark, s.x - r, s.y - r, r * 2, r * 2);
        }
      }

      ctx.restore();
    },
  };
}
