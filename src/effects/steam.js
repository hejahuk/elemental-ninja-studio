/**
 * Steam Burst Two-Hand Combo Module (Fire + Water Collision)
 *
 * How it renders:
 *   1. Dual warm-orange & cool-cyan flickering collision light at the midpoint where Fire meets Water.
 *   2. Rising, expanding translucent billowing steam puffs with subtle warm/cool rim tinting.
 *   3. Fast-fading hissing spark & droplet wisps scattering outward from the vapor flash.
 *
 * How to tweak:
 *   - Emission density: adjust `PUFF_BASE_RATE` / `WISP_BASE_RATE` below.
 *   - Particle caps: tune `steamMaxPuffs` and `steamMaxWisps` inside `QUALITY_PRESETS` in `src/config.js`.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, SPRITES } from "../math.js";

const MAX_DT = 0.05;
const PUFF_BASE_RATE = 24;
const WISP_BASE_RATE = 16;

export function createSteamComboModule() {
  const puffs = [];
  const wisps = [];
  let puffAcc = 0;
  let wispAcc = 0;
  let collisionIntensity = 0;
  let collisionMid = { x: 0, y: 0, scale: 1 };

  function spawnPuff(x, y, scale, maxPuffs) {
    if (maxPuffs <= 0) return;
    while (puffs.length >= maxPuffs) puffs.shift();
    puffs.push({
      x: x + randRange(-24, 24) * scale,
      y: y + randRange(-18, 18) * scale,
      vx: randRange(-34, 34) * scale,
      vy: randRange(-95, -42) * scale,
      r: randRange(26, 46) * scale,
      grow: randRange(28, 56) * scale,
      age: 0,
      life: randRange(0.75, 1.45),
      seed: randRange(0, Math.PI * 2),
      tint: Math.random() < 0.5 ? "warm" : "cool",
    });
  }

  function spawnWisp(x, y, scale, maxWisps) {
    if (maxWisps <= 0) return;
    while (wisps.length >= maxWisps) wisps.shift();
    const a = randRange(0, Math.PI * 2);
    const spd = randRange(80, 210) * scale;
    wisps.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 40 * scale,
      age: 0,
      life: randRange(0.25, 0.55),
      size: randRange(2.5, 5.2) * scale,
      isCyan: Math.random() < 0.5,
    });
  }

  return {
    isActive() {
      return collisionIntensity > 0.15;
    },

    reset() {
      puffs.length = 0;
      wisps.length = 0;
      puffAcc = 0;
      wispAcc = 0;
      collisionIntensity = 0;
    },

    update(rawDt, time, collision, quality = QUALITY_PRESETS.medium, soundEngine) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;

      if (puffs.length > q.steamMaxPuffs) {
        puffs.splice(0, puffs.length - q.steamMaxPuffs);
      }
      if (wisps.length > q.steamMaxWisps) {
        wisps.splice(0, wisps.length - q.steamMaxWisps);
      }

      const target = collision ? collision.strength : 0;
      const wasLow = collisionIntensity < 0.25;
      collisionIntensity = lerp(collisionIntensity, target, 1 - Math.exp(-8 * dt));

      if (collision) {
        collisionMid = { x: collision.x, y: collision.y, scale: collision.scale };
        if (wasLow && collisionIntensity >= 0.25 && soundEngine && typeof soundEngine.playSteamHiss === "function") {
          soundEngine.playSteamHiss();
        }

        puffAcc += (PUFF_BASE_RATE + collision.strength * 28) * dt;
        wispAcc += (WISP_BASE_RATE + collision.strength * 22) * dt;

        let pCount = Math.min(Math.floor(puffAcc), q.steamMaxPuffs);
        puffAcc = Math.max(0, puffAcc - Math.floor(puffAcc));
        while (pCount-- > 0) {
          spawnPuff(collision.x, collision.y, collision.scale, q.steamMaxPuffs);
        }

        let wCount = Math.min(Math.floor(wispAcc), q.steamMaxWisps);
        wispAcc = Math.max(0, wispAcc - Math.floor(wispAcc));
        while (wCount-- > 0) {
          spawnWisp(collision.x, collision.y, collision.scale, q.steamMaxWisps);
        }
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        p.r += p.grow * dt;
        p.vx *= Math.exp(-1.3 * dt);
        p.x += (p.vx + Math.sin(time * 3.8 + p.seed) * 26) * dt;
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
    },

    draw(ctx, time) {
      if (puffs.length === 0 && wisps.length === 0 && collisionIntensity < 0.02) return;

      ctx.save();

      // 1. Soft dual orange-cyan flicker light where Fire & Water collide
      if (collisionIntensity > 0.03) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const flick = 0.82 + 0.18 * Math.sin(time * 24);
        const r = 74 * collisionMid.scale * flick;
        ctx.globalAlpha = clamp(collisionIntensity * 0.42, 0, 1);
        ctx.drawImage(
          SPRITES.fireAmbient,
          collisionMid.x - r * 1.15,
          collisionMid.y - r,
          r * 2,
          r * 2
        );
        ctx.drawImage(
          SPRITES.waterMist,
          collisionMid.x - r * 0.85,
          collisionMid.y - r,
          r * 2,
          r * 2
        );
        ctx.restore();
      }

      // 2. Rising billowing translucent white-gray steam clouds with subtle dual warm/cool tint
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        const t = p.age / p.life;
        const alpha = t < 0.2 ? t / 0.2 : Math.pow(1 - (t - 0.2) / 0.8, 1.25);
        ctx.globalAlpha = clamp(alpha * 0.72, 0, 1);
        ctx.drawImage(SPRITES.steamPuff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);

        // Faint early warm/cool tint near the collision flash
        if (t < 0.45) {
          const tintAlpha = (1 - t / 0.45) * alpha * 0.18;
          const tintSprite = p.tint === "warm" ? SPRITES.fireAmbient : SPRITES.waterMist;
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = clamp(tintAlpha, 0, 1);
          const tr = p.r * 0.75;
          ctx.drawImage(tintSprite, p.x - tr, p.y - tr, tr * 2, tr * 2);
          ctx.restore();
        }
      }

      // 3. Hissing warm-cool spark wisps
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i];
        const t = w.age / w.life;
        const alpha = Math.pow(1 - t, 1.3);
        ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
        const sprite = w.isCyan ? SPRITES.waterGlowDot : SPRITES.spark;
        const r = w.size * (1 - t * 0.4) * 2.1;
        ctx.drawImage(sprite, w.x - r, w.y - r, r * 2, r * 2);
      }
      ctx.restore();

      ctx.restore();
    },
  };
}
