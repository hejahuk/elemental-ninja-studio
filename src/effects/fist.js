/**
 * Chakra Fist & Shockwave Punch Visual Effect (Closed Fist Gesture)
 *
 * How it renders:
 *   1. Intense pulsing chakra aura wrapping clenched knuckles (#5, #9, #13, #17 + palm center).
 *   2. Rising turbulent chakra energy wisps curling off the clenched fist.
 *   3. On rapid forward punch (`meta?.punchImpulse > 0` or `slot?.punchImpulse > 0`):
 *      - Spawns expanding multi-ring radial shockwaves.
 *      - Spawns outward anime impact speed lines & chakra spark debris.
 *      - Reports a brief subtle `shakeAmount` (0..1) via `update()` return value & `getShakeAmount()`
 *        so `main.js` can apply a crisp canvas micro-shake!
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;

const DEFAULT_PALETTE = {
  core: [245, 243, 255],
  primary: [167, 139, 250],
  secondary: [124, 58, 237],
  outer: [76, 29, 149],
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
  const t = theme && (theme.fist || theme.chakra || theme.primary);
  if (!t || typeof t !== "object") return DEFAULT_PALETTE;
  return {
    core: parseRgb(t.core || t.highlight || t.inner, DEFAULT_PALETTE.core),
    primary: parseRgb(t.primary || t.mid || t.main, DEFAULT_PALETTE.primary),
    secondary: parseRgb(t.secondary || t.glow || t.accent || t.primary, DEFAULT_PALETTE.secondary),
    outer: parseRgb(t.outer || t.deep || t.secondary, DEFAULT_PALETTE.outer),
  };
}

const spriteCache = new Map();
function getSpritesForPalette(pal) {
  const key = `${pal.core.join(",")}|${pal.primary.join(",")}|${pal.outer.join(",")}`;
  let entry = spriteCache.get(key);
  if (!entry) {
    if (spriteCache.size > 24) spriteCache.clear();
    entry = {
      aura: createRadialSprite(128, [
        [0.0, rgba(pal.core, 0.88)],
        [0.28, rgba(pal.primary, 0.56)],
        [0.6, rgba(pal.secondary, 0.24)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      wisp: createRadialSprite(64, [
        [0.0, rgba(pal.core, 0.92)],
        [0.42, rgba(pal.primary, 0.65)],
        [0.8, rgba(pal.secondary, 0.18)],
        [1.0, rgba(pal.outer, 0)],
      ]),
    };
    spriteCache.set(key, entry);
  }
  return entry;
}

export function createFistInstance() {
  const wisps = [];
  const shockwaves = [];
  const speedLines = [];
  let anchor = { x: 0, y: 0, valid: false };
  let knuckles = [];
  let lastScale = 1;
  let wispAcc = 0;
  let flareBoost = 0;
  let shakeAmount = 0;
  let punchCooldown = 0;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function computeFistGeometry(slot) {
    if (!slot || !slot.active || !slot.points || slot.points.length < 21) {
      return null;
    }
    const ids = [5, 9, 13, 17];
    const pts = ids.map((idx) => ({ x: slot.points[idx].x, y: slot.points[idx].y }));
    let cx = slot.palmCenter.x * 0.35;
    let cy = slot.palmCenter.y * 0.35;
    for (const p of pts) {
      cx += p.x * (0.65 / 4);
      cy += p.y * (0.65 / 4);
    }
    return { center: { x: cx, y: cy }, knuckles: pts };
  }

  function spawnWisp(origin, scale, maxWisps) {
    if (maxWisps <= 0) return;
    while (wisps.length >= maxWisps) wisps.shift();

    const ang = randRange(0, Math.PI * 2);
    const rad = randRange(10, 32) * scale;
    wisps.push({
      x: origin.x + Math.cos(ang) * rad,
      y: origin.y + Math.sin(ang) * rad * 0.78,
      vx: randRange(-36, 36) * scale,
      vy: randRange(-145, -75) * scale,
      size: randRange(12, 26) * scale,
      age: 0,
      life: randRange(0.28, 0.58),
      seed: randRange(0, Math.PI * 2),
    });
  }

  function triggerShockwavePunch(origin, scale, impulse, q, densityMult = 1) {
    const strength = clamp(impulse, 0.4, 1.0);
    flareBoost = Math.max(flareBoost, 0.85 + strength * 0.35);
    shakeAmount = Math.max(shakeAmount, clamp(strength * 0.9, 0.28, 1.0));

    // Spawn 3 staggered expanding radial shockwave rings (capped by q.fistMaxRings)
    const maxRings = scaleParticleCap(q.fistMaxRings ?? 6, densityMult, 3, 14);
    const ringCount = Math.min(3, Math.max(1, maxRings));
    for (let i = 0; i < ringCount; i++) {
      while (shockwaves.length >= maxRings) shockwaves.shift();
      shockwaves.push({
        x: origin.x,
        y: origin.y,
        r: (18 + i * 8) * scale,
        maxR: (175 + i * 52) * scale * (0.78 + strength * 0.42),
        delay: i * 0.042,
        age: 0,
        life: 0.36 + i * 0.08,
        thickness: (9.5 - i * 2.4) * scale,
        isPrimary: i === 0,
      });
    }

    // Spawn crisp outward radial speed lines (capped by q.fistMaxSparks)
    const maxLines = scaleParticleCap(q.fistMaxSparks ?? 36, densityMult, 12, 120);
    const lineCount = Math.min(maxLines, Math.round((12 + strength * 12) * clamp(densityMult, 0.5, 1.8)));
    for (let i = 0; i < lineCount; i++) {
      while (speedLines.length >= maxLines) speedLines.shift();
      const ang = (i / lineCount) * Math.PI * 2 + randRange(-0.12, 0.12);
      const startR = randRange(24, 48) * scale;
      const spd = randRange(420, 860) * scale * (0.75 + strength * 0.35);
      speedLines.push({
        x: origin.x + Math.cos(ang) * startR,
        y: origin.y + Math.sin(ang) * startR,
        dirX: Math.cos(ang),
        dirY: Math.sin(ang),
        speed: spd,
        len: randRange(26, 66) * scale,
        width: randRange(1.6, 3.6) * scale,
        age: 0,
        life: randRange(0.2, 0.38),
      });
    }
  }

  return {
    getAnchor() {
      return anchor.valid
        ? { x: anchor.x, y: anchor.y, scale: lastScale, shakeAmount }
        : null;
    },

    getShakeAmount() {
      return shakeAmount;
    },

    reset() {
      wisps.length = 0;
      shockwaves.length = 0;
      speedLines.length = 0;
      anchor.valid = false;
      knuckles = [];
      wispAcc = 0;
      flareBoost = 0;
      shakeAmount = 0;
      punchCooldown = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    hasLiveVisuals(intensity) {
      return (
        intensity > 0.005 ||
        wisps.length > 0 ||
        shockwaves.length > 0 ||
        speedLines.length > 0
      );
    },

    onActivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      const geom = computeFistGeometry(slot);
      if (geom) {
        anchor = { x: geom.center.x, y: geom.center.y, valid: true };
        knuckles = geom.knuckles;
        lastScale = (slot && slot.scaleFactor) || 1;
      }
      flareBoost = 0.85;
      const maxWisps = q.fistMaxSparks ?? q.fireMaxFlames ?? 36;
      for (let i = 0; i < Math.min(10, Math.round(maxWisps * 0.28)); i++) {
        if (anchor.valid) spawnWisp(anchor, lastScale, maxWisps);
      }
    },

    onDeactivate() {},

    update(rawDt, time, slot, intensity, isActive, quality = QUALITY_PRESETS.medium, meta = null, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme || (meta && meta.theme), lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const maxWisps = scaleParticleCap(q.fistMaxSparks ?? q.fireMaxFlames ?? 36, mods.densityMult, 10, 140);
      const maxRings = scaleParticleCap(q.fistMaxRings ?? 6, mods.densityMult, 3, 14);

      if (wisps.length > maxWisps) wisps.splice(0, wisps.length - maxWisps);
      if (shockwaves.length > maxRings) shockwaves.splice(0, shockwaves.length - maxRings);
      if (speedLines.length > maxWisps) speedLines.splice(0, speedLines.length - maxWisps);

      const geom = computeFistGeometry(slot);
      if (geom) {
        anchor = { x: geom.center.x, y: geom.center.y, valid: true };
        knuckles = geom.knuckles;
        lastScale = (slot && slot.scaleFactor) || 1;
      }

      flareBoost = Math.max(0, flareBoost - dt * 2.8);
      shakeAmount = Math.max(0, shakeAmount - dt * 4.6);
      punchCooldown = Math.max(0, punchCooldown - dt);

      const scale = lastScale * mods.scaleBoost;

      // Check for forward punch impulse from either `meta` or `slot`
      const punchImpulse = Math.max(
        meta && typeof meta.punchImpulse === "number" ? meta.punchImpulse : 0,
        slot && typeof slot.punchImpulse === "number" ? slot.punchImpulse : 0
      );
      const punchTriggered = Boolean(
        (meta && meta.punchTriggered) || (slot && slot.punchTriggered)
      );

      if (isActive && anchor.valid && (punchTriggered || (punchImpulse > 0.2 && punchCooldown <= 0))) {
        triggerShockwavePunch(anchor, scale, Math.max(punchImpulse, 0.65), q, mods.densityMult);
        punchCooldown = 0.35;
      }

      if (isActive && anchor.valid && intensity > 0.08) {
        const rate = (q.fistWispRate ?? 36) * intensity * (1 + flareBoost * 0.7) * mods.densityMult;
        wispAcc += rate * dt;
        let count = Math.min(Math.floor(wispAcc), maxWisps);
        wispAcc = Math.max(0, wispAcc - Math.floor(wispAcc));
        while (count-- > 0) {
          spawnWisp(anchor, scale, maxWisps);
        }
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.age += dt;
        if (w.age >= w.life) {
          wisps.splice(i, 1);
          continue;
        }
        w.vy -= 95 * scale * mods.gravityMult * dt;
        w.vx *= Math.exp(-2.4 * dt);
        w.x += (w.vx + Math.sin(time * 10 * mods.swirlMult + w.seed) * 22 * scale) * dt;
        w.y += w.vy * dt;
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        if (sw.delay > 0) {
          sw.delay -= dt;
          continue;
        }
        sw.age += dt;
        if (sw.age >= sw.life) {
          shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.age / sw.life;
        const easeOut = 1 - Math.pow(1 - t, 2.4);
        sw.r = lerp(18 * scale, sw.maxR, easeOut);
      }

      for (let i = speedLines.length - 1; i >= 0; i--) {
        const sl = speedLines[i];
        sl.age += dt;
        if (sl.age >= sl.life) {
          speedLines.splice(i, 1);
          continue;
        }
        sl.x += sl.dirX * sl.speed * dt;
        sl.y += sl.dirY * sl.speed * dt;
        sl.speed *= Math.exp(-2.8 * dt);
      }

      return { shakeAmount };
    },

    draw(ctx, time, slot, intensity, quality = QUALITY_PRESETS.medium, theme = null, meta = null) {
      if (!anchor.valid && wisps.length === 0 && shockwaves.length === 0 && speedLines.length === 0) {
        return;
      }

      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const pal = resolvePalette(theme);
      const sprites = getSpritesForPalette(pal);
      const scale = lastScale * mods.scaleBoost;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const ax = anchor.x;
      const ay = anchor.y;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      if (anchor.valid && intensity > 0.01) {
        const pulse =
          1 +
          0.08 * Math.sin(time * 11.5 * swirlMult) +
          0.04 * Math.cos(time * 21.0 * swirlMult) +
          flareBoost * 0.42;

        // 1. Intense pulsing chakra aura wrapping the clenched fist
        if (sprites.aura) {
          const auraR = 84 * scale * pulse * (0.65 + 0.35 * intensity) * clamp(0.68 + 0.32 * glowMult, 0.55, 1.8);
          ctx.globalAlpha = clamp(intensity * (0.78 + flareBoost * 0.25) * glowMult, 0, 1);
          ctx.drawImage(sprites.aura, ax - auraR, ay - auraR, auraR * 2, auraR * 2);
        }

        // Knuckle-wrapping chakra flares
        if (sprites.wisp && knuckles.length > 0) {
          const knR = 26 * scale * pulse * clamp(0.72 + 0.28 * glowMult, 0.6, 1.6);
          ctx.globalAlpha = clamp(intensity * 0.62 * glowMult, 0, 1);
          for (let i = 0; i < knuckles.length; i++) {
            const k = knuckles[i];
            ctx.drawImage(sprites.wisp, k.x - knR, k.y - knR, knR * 2, knR * 2);
          }
        }

        // Pulsing compressed chakra contour ring around fist
        const ringR = 36 * scale * pulse * (0.75 + 0.25 * intensity);
        ctx.strokeStyle = rgba(pal.primary, clamp(intensity * 0.72 * glowMult, 0, 1));
        ctx.lineWidth = (2.4 + flareBoost * 1.8) * scale;
        ctx.beginPath();
        const segs = 24;
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const jitter =
            1 +
            0.09 * Math.sin(a * 5 + time * 14 * swirlMult) +
            0.06 * Math.cos(a * 8 - time * 19 * swirlMult);
          const px = ax + Math.cos(a) * ringR * jitter;
          const py = ay + Math.sin(a) * ringR * 0.9 * jitter;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        // Crisp hot knuckle highlight core
        if (sprites.wisp) {
          const coreR = 28 * scale * intensity * pulse * clamp(0.75 + 0.25 * glowMult, 0.65, 1.5);
          ctx.globalAlpha = clamp(intensity * 0.85 * clamp(glowMult * 0.6 + 0.4, 0.6, 1.25), 0, 1);
          ctx.drawImage(sprites.wisp, ax - coreR, ay - coreR, coreR * 2, coreR * 2);
        }
      }

      // 2. Rising chakra energy wisps
      if (sprites.wisp) {
        for (let i = 0; i < wisps.length; i++) {
          const w = wisps[i];
          const t = w.age / w.life;
          const alpha = t < 0.16 ? t / 0.16 : Math.pow(1 - (t - 0.16) / 0.84, 1.35);
          const r = w.size * lerp(0.95, 0.35, t);
          ctx.globalAlpha = clamp(alpha * 0.76 * clamp(glowMult * 0.7 + 0.3, 0.6, 1.35), 0, 1);
          ctx.drawImage(sprites.wisp, w.x - r, w.y - r * 1.25, r * 2, r * 2.5);
        }
      }

      // 3. Expanding multi-ring radial shockwaves
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (sw.delay > 0) continue;
        const t = sw.age / sw.life;
        const alpha = Math.pow(1 - t, 1.4);

        // Soft outer shock halo
        ctx.strokeStyle = rgba(pal.secondary, clamp(alpha * 0.55 * glowMult, 0, 1));
        ctx.lineWidth = Math.max(1.5, sw.thickness * (1 - t * 0.55) * 2.1);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp high-pressure ring
        ctx.strokeStyle = sw.isPrimary
          ? rgba(pal.core, clamp(alpha * 0.96 * glowMult, 0, 1))
          : rgba(pal.primary, clamp(alpha * 0.85 * glowMult, 0, 1));
        ctx.lineWidth = Math.max(1.1, sw.thickness * (1 - t * 0.65));
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4. Outward anime impact speed lines
      ctx.lineCap = "round";
      for (let i = 0; i < speedLines.length; i++) {
        const sl = speedLines[i];
        const t = sl.age / sl.life;
        const alpha = Math.pow(1 - t, 1.25);
        const len = sl.len * (1 - t * 0.3);

        ctx.strokeStyle = t < 0.35
          ? rgba(pal.core, clamp(alpha * glowMult, 0, 1))
          : rgba(pal.primary, clamp(alpha * 0.85 * glowMult, 0, 1));
        ctx.lineWidth = Math.max(1.0, sl.width * (1 - t * 0.55));
        ctx.beginPath();
        ctx.moveTo(sl.x, sl.y);
        ctx.lineTo(sl.x - sl.dirX * len, sl.y - sl.dirY * len);
        ctx.stroke();
      }

      ctx.restore();
    },
  };
}
