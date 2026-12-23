/**
 * Steam Burst Two-Hand Combo Module (Fire + Water Collision & Mid-Air Projectile Steam Explosion)
 *
 * How it renders:
 *   1. Dual warm & cool flickering collision light at the midpoint where Fire meets Water.
 *   2. Rising, expanding translucent billowing steam puffs with subtle warm/cool rim tinting.
 *   3. Fast-fading hissing spark & droplet wisps scattering outward from the vapor flash.
 *   4. `spawnExplosion(x, y, scale, quality, soundEngine)` bursts a huge mid-air Steam Explosion
 *      when a launched Fireball collides with an active Water bridge!
 *
 * Supports optional Chakra Color Themes (`theme` from `CHAKRA_THEMES`).
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, SPRITES, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;
const PUFF_BASE_RATE = 24;
const WISP_BASE_RATE = 16;

const themedSpriteCache = new Map();

function resolveSteamTheme(theme) {
  if (!theme || (theme.id === "classic" && !theme._hueShifted)) {
    return {
      steamPuff: SPRITES.steamPuff,
      warmGlow: SPRITES.fireAmbient,
      coolGlow: SPRITES.waterMist,
      warmSpark: SPRITES.spark,
      coolSpark: SPRITES.waterGlowDot,
    };
  }
  const s = theme.steam || {};
  const f = theme.fire || {};
  const w = theme.water || {};
  const key = `${s.primaryRgb || ""}|${f.primaryRgb || ""}|${w.primaryRgb || ""}`;
  let entry = themedSpriteCache.get(key);
  if (!entry) {
    if (themedSpriteCache.size > 24) themedSpriteCache.clear();
    const sCore = s.coreRgb || "244, 248, 255";
    const sPrim = s.primaryRgb || "214, 224, 238";
    const sSec = s.secondaryRgb || "148, 163, 184";
    const fPrim = f.primaryRgb || "255, 168, 38";
    const fGlow = f.glowRgb || fPrim;
    const wPrim = w.primaryRgb || "56, 225, 255";
    const wGlow = w.glowRgb || wPrim;

    entry = {
      steamPuff: createRadialSprite(128, [
        [0.0, `rgba(${sCore}, 0.5)`],
        [0.42, `rgba(${sPrim}, 0.28)`],
        [0.76, `rgba(${sSec}, 0.09)`],
        [1.0, `rgba(${sSec}, 0)`],
      ]),
      warmGlow: createRadialSprite(128, [
        [0.0, `rgba(${fPrim}, 0.56)`],
        [0.4, `rgba(${fGlow}, 0.24)`],
        [1.0, `rgba(${fGlow}, 0)`],
      ]),
      coolGlow: createRadialSprite(128, [
        [0.0, `rgba(${wPrim}, 0.48)`],
        [0.42, `rgba(${wGlow}, 0.22)`],
        [1.0, `rgba(${wGlow}, 0)`],
      ]),
      warmSpark: createRadialSprite(32, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.4, `rgba(${fPrim}, 0.85)`],
        [1.0, `rgba(${fGlow}, 0)`],
      ]),
      coolSpark: createRadialSprite(32, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.4, `rgba(${wPrim}, 0.82)`],
        [1.0, `rgba(${wGlow}, 0)`],
      ]),
    };
    themedSpriteCache.set(key, entry);
  }
  return entry;
}

export function createSteamComboModule() {
  const puffs = [];
  const wisps = [];
  const explosionFlashes = [];
  let puffAcc = 0;
  let wispAcc = 0;
  let collisionIntensity = 0;
  let collisionMid = { x: 0, y: 0, scale: 1 };
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function spawnPuff(x, y, scale, maxPuffs, isExplosion = false) {
    if (maxPuffs <= 0) return;
    while (puffs.length >= maxPuffs) puffs.shift();

    const ang = randRange(0, Math.PI * 2);
    const burstSpd = isExplosion ? randRange(75, 235) * scale : 0;

    puffs.push({
      x: x + randRange(-24, 24) * scale,
      y: y + randRange(-18, 18) * scale,
      vx: isExplosion ? Math.cos(ang) * burstSpd : randRange(-34, 34) * scale,
      vy: isExplosion
        ? Math.sin(ang) * burstSpd - randRange(25, 75) * scale
        : randRange(-95, -42) * scale,
      r: (isExplosion ? randRange(34, 62) : randRange(26, 46)) * scale,
      grow: (isExplosion ? randRange(48, 92) : randRange(28, 56)) * scale,
      age: 0,
      life: isExplosion ? randRange(0.9, 1.75) : randRange(0.75, 1.45),
      seed: randRange(0, Math.PI * 2),
      tint: Math.random() < 0.5 ? "warm" : "cool",
    });
  }

  function spawnWisp(x, y, scale, maxWisps, isExplosion = false) {
    if (maxWisps <= 0) return;
    while (wisps.length >= maxWisps) wisps.shift();
    const a = randRange(0, Math.PI * 2);
    const spd = (isExplosion ? randRange(145, 360) : randRange(80, 210)) * scale;
    wisps.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - (isExplosion ? 20 : 40) * scale,
      age: 0,
      life: isExplosion ? randRange(0.32, 0.72) : randRange(0.25, 0.55),
      size: randRange(2.5, 5.8) * scale,
      isCyan: Math.random() < 0.5,
    });
  }

  return {
    isActive() {
      return collisionIntensity > 0.15 || explosionFlashes.length > 0;
    },

    reset() {
      puffs.length = 0;
      wisps.length = 0;
      explosionFlashes.length = 0;
      puffAcc = 0;
      wispAcc = 0;
      collisionIntensity = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    /**
     * Triggers an immediate dramatic mid-air Steam Explosion burst (e.g. when a launched
     * Fireball collides with an active Water bridge).
     */
    spawnExplosion(x, y, scale = 1, quality = QUALITY_PRESETS.medium, soundEngine = null, meta = null) {
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, meta && meta.theme, lastVoiceBoost, lastBuilder);
      const safeScale = clamp((scale || 1) * mods.scaleBoost, 0.55, 2.8);
      const maxPuffs = scaleParticleCap(q.steamMaxPuffs || 48, mods.densityMult, 12, 160);
      const maxWisps = scaleParticleCap(q.steamMaxWisps || 28, mods.densityMult, 8, 120);

      while (explosionFlashes.length >= 6) explosionFlashes.shift();
      explosionFlashes.push({
        x,
        y,
        scale: safeScale,
        age: 0,
        life: 0.45,
      });

      const puffCount = Math.min(maxPuffs, Math.max(12, Math.round(maxPuffs * 0.45)));
      for (let i = 0; i < puffCount; i++) {
        spawnPuff(x, y, safeScale, maxPuffs, true);
      }

      const wispCount = Math.min(maxWisps, Math.max(10, Math.round(maxWisps * 0.65)));
      for (let i = 0; i < wispCount; i++) {
        spawnWisp(x, y, safeScale, maxWisps, true);
      }

      if (soundEngine && typeof soundEngine.playSteamHiss === "function") {
        soundEngine.playSteamHiss();
      }
    },

    update(rawDt, time, collision, quality = QUALITY_PRESETS.medium, soundEngine, meta = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, meta && meta.theme, lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const maxPuffs = scaleParticleCap(q.steamMaxPuffs || 48, mods.densityMult, 12, 160);
      const maxWisps = scaleParticleCap(q.steamMaxWisps || 28, mods.densityMult, 8, 120);

      if (puffs.length > maxPuffs) {
        puffs.splice(0, puffs.length - maxPuffs);
      }
      if (wisps.length > maxWisps) {
        wisps.splice(0, wisps.length - maxWisps);
      }

      const target = collision ? collision.strength : 0;
      const wasLow = collisionIntensity < 0.25;
      collisionIntensity = lerp(collisionIntensity, target, 1 - Math.exp(-8 * dt));

      if (collision) {
        collisionMid = { x: collision.x, y: collision.y, scale: collision.scale };
        if (wasLow && collisionIntensity >= 0.25 && soundEngine && typeof soundEngine.playSteamHiss === "function") {
          soundEngine.playSteamHiss();
        }

        const scale = (collision.scale || 1) * mods.scaleBoost;
        puffAcc += (PUFF_BASE_RATE + collision.strength * 28) * mods.densityMult * dt;
        wispAcc += (WISP_BASE_RATE + collision.strength * 22) * mods.densityMult * dt;

        let pCount = Math.min(Math.floor(puffAcc), maxPuffs);
        puffAcc = Math.max(0, puffAcc - Math.floor(puffAcc));
        while (pCount-- > 0) {
          spawnPuff(collision.x, collision.y, scale, maxPuffs, false);
        }

        let wCount = Math.min(Math.floor(wispAcc), maxWisps);
        wispAcc = Math.max(0, wispAcc - Math.floor(wispAcc));
        while (wCount-- > 0) {
          spawnWisp(collision.x, collision.y, scale, maxWisps, false);
        }
      }

      const buoyancyDelta = (mods.gravityMult - 1) * -65;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        p.r += p.grow * dt;
        p.vy += buoyancyDelta * dt;
        p.vx *= Math.exp(-1.5 * dt);
        p.vy *= Math.exp(-0.6 * dt);
        p.x += (p.vx + Math.sin(time * 3.8 * mods.swirlMult + p.seed) * 26) * dt;
        p.y += p.vy * dt;
      }

      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.age += dt;
        if (w.age >= w.life) {
          wisps.splice(i, 1);
          continue;
        }
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        w.vx *= Math.exp(-4.5 * dt);
        w.vy *= Math.exp(-4.5 * dt);
      }

      for (let i = explosionFlashes.length - 1; i >= 0; i--) {
        const ef = explosionFlashes[i];
        ef.age += dt;
        if (ef.age >= ef.life) {
          explosionFlashes.splice(i, 1);
        }
      }
    },

    draw(ctx, time, theme = null, meta = null) {
      if (
        puffs.length === 0 &&
        wisps.length === 0 &&
        explosionFlashes.length === 0 &&
        collisionIntensity < 0.02
      ) {
        return;
      }

      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const sprites = resolveSteamTheme(theme);

      ctx.save();

      // 1. Soft dual warm/cool flicker light where Fire & Water collide
      if (collisionIntensity > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const flick = 0.82 + 0.18 * Math.sin(time * 24 * swirlMult);
        const r = 74 * collisionMid.scale * mods.scaleBoost * flick * clamp(0.7 + 0.3 * glowMult, 0.6, 1.7);
        ctx.globalAlpha = clamp(collisionIntensity * 0.42 * glowMult, 0, 1);
        if (sprites.warmGlow) {
          ctx.drawImage(
            sprites.warmGlow,
            collisionMid.x - r * 1.15,
            collisionMid.y - r,
            r * 2,
            r * 2
          );
        }
        if (sprites.coolGlow) {
          ctx.drawImage(
            sprites.coolGlow,
            collisionMid.x - r * 0.85,
            collisionMid.y - r,
            r * 2,
            r * 2
          );
        }
        ctx.restore();
      }

      // 1b. Mid-air Steam Explosion flash shockwaves
      if (explosionFlashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < explosionFlashes.length; i++) {
          const ef = explosionFlashes[i];
          const t = ef.age / ef.life;
          const alpha = Math.pow(1 - t, 1.5);
          const r = lerp(24, 158, 1 - Math.pow(1 - t, 2.2)) * ef.scale;

          if (sprites.warmGlow && sprites.coolGlow) {
            ctx.globalAlpha = clamp(alpha * 0.55 * glowMult, 0, 1);
            ctx.drawImage(sprites.warmGlow, ef.x - r, ef.y - r, r * 2, r * 2);
            ctx.drawImage(sprites.coolGlow, ef.x - r * 0.9, ef.y - r * 0.9, r * 1.8, r * 1.8);
          }

          ctx.strokeStyle = `rgba(248, 250, 252, ${clamp(alpha * 0.88 * glowMult, 0, 1)})`;
          ctx.lineWidth = Math.max(1.5, 6 * ef.scale * (1 - t));
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, r * 0.85, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Rising billowing translucent steam clouds with subtle dual warm/cool tint
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        const t = p.age / p.life;
        const alpha = t < 0.2 ? t / 0.2 : Math.pow(1 - (t - 0.2) / 0.8, 1.25);
        if (sprites.steamPuff) {
          ctx.globalAlpha = clamp(alpha * 0.72, 0, 1);
          ctx.drawImage(sprites.steamPuff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        }

        if (t < 0.45) {
          const tintAlpha = (1 - t / 0.45) * alpha * 0.18 * glowMult;
          const tintSprite = p.tint === "warm" ? sprites.warmGlow : sprites.coolGlow;
          if (tintSprite) {
            ctx.save();
            ctx.globalCompositeOperation = "screen";
            ctx.globalAlpha = clamp(tintAlpha, 0, 1);
            const tr = p.r * 0.75;
            ctx.drawImage(tintSprite, p.x - tr, p.y - tr, tr * 2, tr * 2);
            ctx.restore();
          }
        }
      }

      // 3. Hissing warm-cool spark wisps
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i];
        const t = w.age / w.life;
        const alpha = Math.pow(1 - t, 1.3);
        const sprite = w.isCyan ? sprites.coolSpark : sprites.warmSpark;
        if (!sprite) continue;
        ctx.globalAlpha = clamp(alpha * 0.85 * glowMult, 0, 1);
        const r = w.size * (1 - t * 0.4) * 2.1;
        ctx.drawImage(sprite, w.x - r, w.y - r, r * 2, r * 2);
      }
      ctx.restore();

      ctx.restore();
    },
  };
}
