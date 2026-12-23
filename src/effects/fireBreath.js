/**
 * Mouth-Open Katon: Great Fireball / Fire Breath Visual Effect
 *
 * When `enabled && faceState.mouth?.fireBreathActive`, emits a roaring directional
 * cone of additive-blended flames, white-hot mouth core, billowing heat glow, and
 * swirling embers streaming outward from `faceState.mouth.center` (scaled by mouth
 * width & face scale), fading out smoothly when the mouth closes.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;

const DEFAULT_PALETTE = {
  core: [255, 255, 236],
  primary: [255, 206, 62],
  secondary: [255, 96, 16],
  outer: [176, 22, 4],
};

function parseRgb(color, fallback) {
  if (!color) return fallback;
  if (Array.isArray(color) && color.length >= 3) return [color[0], color[1], color[2]];
  if (typeof color === "object" && "r" in color) return [color.r, color.g, color.b];
  if (typeof color === "string") {
    const s = color.trim();
    if (s.startsWith("#")) {
      const hex = s.slice(1);
      if (hex.length === 3) {
        return [
          parseInt(hex[0] + hex[0], 16),
          parseInt(hex[1] + hex[1], 16),
          parseInt(hex[2] + hex[2], 16),
        ];
      }
      if (hex.length >= 6) {
        return [
          parseInt(hex.slice(0, 2), 16),
          parseInt(hex.slice(2, 4), 16),
          parseInt(hex.slice(4, 6), 16),
        ];
      }
    }
    const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return fallback;
}

function rgba(rgb, a) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp(a, 0, 1)})`;
}

function resolvePalette(theme) {
  const t = theme && (theme.fire || theme.fireBreath);
  if (!t || typeof t !== "object") return DEFAULT_PALETTE;
  return {
    core: parseRgb(t.core || t.highlight || t.inner, DEFAULT_PALETTE.core),
    primary: parseRgb(t.primary || t.mid || t.main, DEFAULT_PALETTE.primary),
    secondary: parseRgb(t.secondary || t.glow || t.accent || t.primary, DEFAULT_PALETTE.secondary),
    outer: parseRgb(t.outer || t.deep || t.secondary, DEFAULT_PALETTE.outer),
  };
}

const spriteCache = new Map();
function getSprites(pal) {
  const key = `${pal.core.join(",")}|${pal.primary.join(",")}|${pal.outer.join(",")}`;
  let entry = spriteCache.get(key);
  if (!entry) {
    if (spriteCache.size > 24) spriteCache.clear();
    entry = {
      heatGlow: createRadialSprite(128, [
        [0.0, rgba(pal.primary, 0.56)],
        [0.36, rgba(pal.secondary, 0.28)],
        [0.72, rgba(pal.outer, 0.08)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      core: createRadialSprite(96, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.3, rgba(pal.core, 0.96)],
        [0.62, rgba(pal.primary, 0.55)],
        [1.0, rgba(pal.secondary, 0)],
      ]),
      flameHot: createRadialSprite(64, [
        [0.0, rgba(pal.core, 0.96)],
        [0.4, rgba(pal.primary, 0.74)],
        [0.8, rgba(pal.secondary, 0.24)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      flameMid: createRadialSprite(64, [
        [0.0, rgba(pal.primary, 0.86)],
        [0.45, rgba(pal.secondary, 0.58)],
        [0.82, rgba(pal.outer, 0.16)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      flameDeep: createRadialSprite(64, [
        [0.0, rgba(pal.secondary, 0.68)],
        [0.5, rgba(pal.outer, 0.36)],
        [1.0, rgba(pal.outer, 0)],
      ]),
    };
    spriteCache.set(key, entry);
  }
  return entry;
}

export function createFireBreathModule() {
  const flames = [];
  const sparks = [];
  let intensity = 0;
  let flameAcc = 0;
  let sparkAcc = 0;
  let mouthCenter = { x: 0, y: 0, valid: false };
  let mouthScale = 1;
  let headRoll = 0;
  let jawFactor = 0;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function spawnConeFlame(origin, scale, roll, jaw, maxFlames) {
    if (maxFlames <= 0) return;
    while (flames.length >= maxFlames) flames.shift();

    // Roaring expanding cone streaming forward/slightly downward with subtle head tilt
    const baseAngle = Math.PI * 0.5 + clamp(roll * 0.45, -0.35, 0.35);
    const spread = randRange(-0.62, 0.62);
    const ang = baseAngle + spread;
    const speed = randRange(190, 440) * scale * (0.82 + jaw * 0.42);
    const jitter = randRange(-8, 8) * scale;

    flames.push({
      x: origin.x + jitter,
      y: origin.y + randRange(-4, 6) * scale,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed * 0.86,
      size: randRange(20, 38) * scale,
      grow: randRange(46, 98) * scale,
      age: 0,
      life: randRange(0.32, 0.64),
      seed: randRange(0, Math.PI * 2),
      swirlAmp: randRange(24, 64) * scale,
    });
  }

  function spawnConeSpark(origin, scale, roll, maxSparks) {
    if (maxSparks <= 0) return;
    while (sparks.length >= maxSparks) sparks.shift();

    const baseAngle = Math.PI * 0.5 + clamp(roll * 0.45, -0.35, 0.35);
    const ang = baseAngle + randRange(-0.78, 0.78);
    const speed = randRange(260, 560) * scale;

    sparks.push({
      x: origin.x + randRange(-10, 10) * scale,
      y: origin.y + randRange(-5, 6) * scale,
      px: origin.x,
      py: origin.y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed * 0.9,
      size: randRange(2.8, 5.8) * scale,
      age: 0,
      life: randRange(0.35, 0.75),
      seed: randRange(0, Math.PI * 2),
      twinkle: randRange(12, 22),
    });
  }

  return {
    getIntensity() {
      return intensity;
    },

    isActive() {
      return intensity > 0.08;
    },

    reset() {
      flames.length = 0;
      sparks.length = 0;
      intensity = 0;
      flameAcc = 0;
      sparkAcc = 0;
      mouthCenter.valid = false;
      jawFactor = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    update(rawDt, time, faceState, quality = QUALITY_PRESETS.medium, enabled = true, meta = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, meta && meta.theme, lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const maxFlames = scaleParticleCap(q.fireBreathMaxFlames ?? q.fireMaxFlames ?? 84, mods.densityMult, 14, 240);
      const maxSparks = scaleParticleCap(q.fireBreathMaxSparks ?? q.fireMaxSparks ?? 52, mods.densityMult, 10, 160);

      if (flames.length > maxFlames) flames.splice(0, flames.length - maxFlames);
      if (sparks.length > maxSparks) sparks.splice(0, sparks.length - maxSparks);

      const mouth = faceState && faceState.mouth ? faceState.mouth : null;
      const breathOn = Boolean(
        enabled &&
          faceState &&
          faceState.hasFace &&
          mouth &&
          mouth.fireBreathActive &&
          mouth.center
      );

      if (mouth && mouth.center && faceState && faceState.hasFace) {
        mouthCenter = { x: mouth.center.x, y: mouth.center.y, valid: true };
        const baseMouthW = clamp(mouth.width || 54, 24, 180);
        const interEye = clamp(faceState.interEyeDist || 100, 50, 240);
        mouthScale = clamp((baseMouthW / 56 + interEye / 110) * 0.5, 0.6, 2.1);
        headRoll = faceState.headRoll || 0;
        jawFactor = clamp(mouth.jawOpen || 0.5, 0, 1);
      }

      const target = breathOn ? clamp(0.55 + jawFactor * 0.65 + mods.voiceBoost * 0.25, 0.6, 1.0) : 0;
      const speed = breathOn ? 9.5 : 4.2;
      intensity = lerp(intensity, target, 1 - Math.exp(-speed * dt));
      if (intensity < 0.005 && !breathOn) intensity = 0;

      const scale = mouthScale * mods.scaleBoost;

      if (breathOn && mouthCenter.valid && intensity > 0.06) {
        const fRate = (q.fireFlameRate || 88) * (1.15 + jawFactor * 0.6) * intensity * mods.densityMult;
        const sRate = (q.fireSparkRate || 40) * (1.0 + jawFactor * 0.5) * intensity * mods.densityMult;

        flameAcc += fRate * dt;
        sparkAcc += sRate * dt;

        let fCount = Math.min(Math.floor(flameAcc), maxFlames);
        flameAcc = Math.max(0, flameAcc - Math.floor(flameAcc));
        while (fCount-- > 0) {
          spawnConeFlame(mouthCenter, scale, headRoll, jawFactor, maxFlames);
        }

        let sCount = Math.min(Math.floor(sparkAcc), maxSparks);
        sparkAcc = Math.max(0, sparkAcc - Math.floor(sparkAcc));
        while (sCount-- > 0) {
          spawnConeSpark(mouthCenter, scale, headRoll, maxSparks);
        }
      }

      const gravDelta = (mods.gravityMult - 1) * 140 * scale;
      for (let i = flames.length - 1; i >= 0; i--) {
        const f = flames[i];
        f.age += dt;
        if (f.age >= f.life) {
          flames.splice(i, 1);
          continue;
        }
        f.size += f.grow * dt;
        f.vy += gravDelta * dt;
        f.vx *= Math.exp(-1.5 * dt);
        f.vy *= Math.exp(-1.4 * dt);
        const swirl = Math.sin(time * 12 * mods.swirlMult + f.seed) * f.swirlAmp;
        f.x += (f.vx + swirl) * dt;
        f.y += f.vy * dt;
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
        s.vy += gravDelta * 0.7 * dt;
        s.vx *= Math.exp(-1.8 * dt);
        s.vy *= Math.exp(-1.6 * dt);
        const curl = Math.cos(time * 14 * mods.swirlMult + s.seed) * 58 * scale;
        s.x += (s.vx + curl) * dt;
        s.y += s.vy * dt;
      }
    },

    draw(ctx, time, theme = null, meta = null) {
      if (intensity <= 0.008 && flames.length === 0 && sparks.length === 0) return;

      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const pal = resolvePalette(theme);
      const sprites = getSprites(pal);
      const scale = mouthScale * mods.scaleBoost;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const mx = mouthCenter.x;
      const my = mouthCenter.y;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 1. Billowing ambient heat glow around mouth & flame cone
      if (intensity > 0.01 && mouthCenter.valid && sprites.heatGlow) {
        const pulse = 1 + 0.09 * Math.sin(time * 16 * swirlMult) + 0.05 * Math.cos(time * 29 * swirlMult);
        const glowR = 148 * scale * pulse * (0.55 + 0.45 * intensity) * clamp(0.68 + 0.32 * glowMult, 0.55, 1.8);
        ctx.globalAlpha = clamp(intensity * 0.72 * glowMult, 0, 1);
        ctx.drawImage(sprites.heatGlow, mx - glowR, my - glowR * 0.55, glowR * 2, glowR * 2.35);
      }

      // 2. Roaring expanding cone of additive flame puffs
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const t = f.age / f.life;
        const alpha = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.3);
        const sprite =
          t < 0.25 ? sprites.flameHot : t < 0.62 ? sprites.flameMid : sprites.flameDeep;
        if (!sprite) continue;
        const r = f.size;
        ctx.globalAlpha = clamp(alpha * 0.82 * clamp(glowMult * 0.7 + 0.3, 0.6, 1.35), 0, 1);
        ctx.drawImage(sprite, f.x - r, f.y - r, r * 2, r * 2);
      }

      // 3. Directional inner fire-jet tongues & incandescent white-hot mouth core
      if (intensity > 0.02 && mouthCenter.valid) {
        const pulse = 1 + 0.1 * Math.sin(time * 19.5 * swirlMult);
        const coneLen = 155 * scale * intensity * pulse;
        const coneW = 68 * scale * intensity;

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(clamp(headRoll * 0.45, -0.35, 0.35));

        for (let k = 0; k < 3; k++) {
          const sway = Math.sin(time * (14 + k * 4.5) * swirlMult + k * 2.1) * 18 * scale;
          const len = coneLen * (0.78 + k * 0.16);
          const w = coneW * (0.58 + k * 0.22);
          const jetGrad = ctx.createLinearGradient(0, -10 * scale, sway, len);
          jetGrad.addColorStop(0.0, rgba(pal.core, 0.92));
          jetGrad.addColorStop(0.32, rgba(pal.primary, 0.72));
          jetGrad.addColorStop(0.72, rgba(pal.secondary, 0.32));
          jetGrad.addColorStop(1.0, rgba(pal.outer, 0));

          ctx.globalAlpha = clamp(intensity * 0.76 * clamp(glowMult * 0.6 + 0.4, 0.6, 1.35), 0, 1);
          ctx.fillStyle = jetGrad;
          ctx.beginPath();
          ctx.moveTo(-14 * scale, 0);
          ctx.quadraticCurveTo(-w * 0.75 + sway * 0.4, len * 0.55, sway, len);
          ctx.quadraticCurveTo(w * 0.75 + sway * 0.4, len * 0.55, 14 * scale, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // White-hot mouth core
        if (sprites.core) {
          const coreR = (30 + jawFactor * 14) * scale * intensity * pulse * clamp(0.75 + 0.25 * glowMult, 0.65, 1.5);
          ctx.globalAlpha = clamp(intensity * 0.98 * clamp(glowMult * 0.6 + 0.4, 0.6, 1.25), 0, 1);
          ctx.drawImage(sprites.core, mx - coreR, my - coreR * 0.85, coreR * 2, coreR * 1.9);
        }
      }

      // 4. Swirling ember sparks streaming out along the fire cone
      ctx.lineCap = "round";
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const t = s.age / s.life;
        const twinkle = 0.7 + 0.3 * Math.sin(time * s.twinkle + s.seed);
        const alpha = Math.pow(1 - t, 1.15) * twinkle;
        const r = s.size * (1 - t * 0.5);

        ctx.globalAlpha = clamp(alpha * 0.85 * clamp(glowMult * 0.6 + 0.4, 0.6, 1.3), 0, 1);
        ctx.strokeStyle = t < 0.4 ? rgba(pal.core, 1) : rgba(pal.primary, 1);
        ctx.lineWidth = Math.max(1.1, r * 0.48);
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.fillStyle = rgba(pal.core, alpha);
        ctx.beginPath();
        ctx.arc(s.x, s.y, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    },
  };
}
