/**
 * Swipe-to-Launch Projectile System (Fireball & Rasengan Projectiles)
 *
 * Features:
 *   - `spawn({ type: 'fire'|'rasengan', x, y, vx, vy, scale, theme })`
 *   - Launched Fireballs fly with bright fiery comet heads + trailing flame/smoke/ember plumes.
 *   - Launched Rasengans spin rapidly with orbital chakra arcs + swirling wind wakes.
 *   - Bounces once off viewport edges with a crisp spark burst, then detonates in a full
 *     particle explosion on a second edge hit or at end of life.
 *   - Mid-air Water Collision: when a flying Fireball passes near an active Water bridge,
 *     detonates immediately and invokes `onSteamExplosion(x, y, scale)`.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;

const DEFAULT_FIRE_PAL = {
  core: [255, 252, 224],
  primary: [255, 196, 56],
  secondary: [255, 92, 14],
  outer: [176, 22, 4],
};

const DEFAULT_RASENGAN_PAL = {
  core: [255, 255, 255],
  primary: [110, 232, 255],
  secondary: [18, 148, 245],
  outer: [10, 62, 185],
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

function resolveEffectPalette(theme, key, fallback) {
  const t = theme && theme[key];
  if (!t || typeof t !== "object") return fallback;
  return {
    core: parseRgb(t.core || t.highlight || t.inner, fallback.core),
    primary: parseRgb(t.primary || t.mid || t.main, fallback.primary),
    secondary: parseRgb(t.secondary || t.glow || t.accent || t.primary, fallback.secondary),
    outer: parseRgb(t.outer || t.deep || t.secondary, fallback.outer),
  };
}

const spriteCache = new Map();
function getProjectileSprites(pal) {
  const key = `${pal.core.join(",")}|${pal.primary.join(",")}|${pal.secondary.join(",")}`;
  let entry = spriteCache.get(key);
  if (!entry) {
    if (spriteCache.size > 28) spriteCache.clear();
    entry = {
      glow: createRadialSprite(96, [
        [0.0, rgba(pal.core, 0.98)],
        [0.32, rgba(pal.primary, 0.72)],
        [0.68, rgba(pal.secondary, 0.28)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      puff: createRadialSprite(64, [
        [0.0, rgba(pal.primary, 0.84)],
        [0.45, rgba(pal.secondary, 0.5)],
        [0.85, rgba(pal.outer, 0.14)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      smoke: createRadialSprite(64, [
        [0.0, "rgba(180, 190, 206, 0.34)"],
        [0.5, "rgba(110, 118, 134, 0.18)"],
        [1.0, "rgba(60, 66, 78, 0)"],
      ]),
    };
    spriteCache.set(key, entry);
  }
  return entry;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function distToWaterBridge(px, py, bridge) {
  if (!bridge) return Infinity;
  if (bridge.pA && bridge.pB) {
    return pointToSegmentDist(px, py, bridge.pA.x, bridge.pA.y, bridge.pB.x, bridge.pB.y);
  }
  if (
    typeof bridge.x1 === "number" &&
    typeof bridge.y1 === "number" &&
    typeof bridge.x2 === "number" &&
    typeof bridge.y2 === "number"
  ) {
    return pointToSegmentDist(px, py, bridge.x1, bridge.y1, bridge.x2, bridge.y2);
  }
  if (typeof bridge.x === "number" && typeof bridge.y === "number") {
    return Math.hypot(px - bridge.x, py - bridge.y);
  }
  if (typeof bridge.midX === "number" && typeof bridge.midY === "number") {
    return Math.hypot(px - bridge.midX, py - bridge.midY);
  }
  return Infinity;
}

export function createProjectileSystem() {
  const projectiles = [];
  const trails = [];
  const bursts = [];
  let nextId = 1;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function spawnTrailParticle(proj, maxTrails) {
    if (maxTrails <= 0) return;
    while (trails.length >= maxTrails) trails.shift();

    const isFire = proj.type === "fire";
    const scale = proj.scale;
    const spd = Math.hypot(proj.vx, proj.vy) || 1;
    const backX = -proj.vx / spd;
    const backY = -proj.vy / spd;

    if (isFire) {
      const isEmber = Math.random() < 0.42;
      trails.push({
        kind: isEmber ? "ember" : Math.random() < 0.25 ? "smoke" : "flame",
        type: "fire",
        theme: proj.theme,
        x: proj.x + randRange(-8, 8) * scale,
        y: proj.y + randRange(-8, 8) * scale,
        vx: backX * randRange(30, 110) * scale + randRange(-45, 45) * scale,
        vy: backY * randRange(30, 110) * scale - randRange(20, 75) * scale,
        size: (isEmber ? randRange(2.8, 5.8) : randRange(12, 24)) * scale,
        age: 0,
        life: isEmber ? randRange(0.32, 0.68) : randRange(0.24, 0.48),
      });
    } else {
      // Rasengan swirling wind wake streak
      const perpX = -backY;
      const perpY = backX;
      const side = (Math.random() < 0.5 ? -1 : 1) * randRange(8, 22) * scale;
      trails.push({
        kind: "wind_streak",
        type: "rasengan",
        theme: proj.theme,
        x: proj.x + perpX * side,
        y: proj.y + perpY * side,
        vx: backX * randRange(60, 160) * scale + perpX * side * 2.4,
        vy: backY * randRange(60, 160) * scale + perpY * side * 2.4,
        size: randRange(10, 22) * scale,
        angle: Math.atan2(proj.vy, proj.vx),
        age: 0,
        life: randRange(0.2, 0.42),
      });
    }
  }

  function spawnSparkBurst(x, y, type, scale, theme, count, isExplosion, maxTrails) {
    // Expanding shock/flash ring
    while (bursts.length >= 16) bursts.shift();
    bursts.push({
      x,
      y,
      type,
      theme,
      r: 10 * scale,
      maxR: (isExplosion ? 105 : 48) * scale,
      age: 0,
      life: isExplosion ? 0.36 : 0.22,
      isExplosion,
    });

    if (maxTrails <= 0) return;
    const cap = Math.min(count, maxTrails);
    for (let i = 0; i < cap; i++) {
      while (trails.length >= maxTrails) trails.shift();
      const ang = randRange(0, Math.PI * 2);
      const spd = (isExplosion ? randRange(120, 380) : randRange(75, 220)) * scale;
      trails.push({
        kind: type === "fire" ? (i % 3 === 0 ? "flame" : "ember") : "wind_streak",
        type,
        theme,
        x: x + Math.cos(ang) * randRange(2, 10) * scale,
        y: y + Math.sin(ang) * randRange(2, 10) * scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: (type === "fire" ? randRange(4, 16) : randRange(10, 22)) * scale,
        angle: ang,
        age: 0,
        life: isExplosion ? randRange(0.32, 0.72) : randRange(0.2, 0.42),
      });
    }
  }

  return {
    getActiveCount() {
      return projectiles.length;
    },

    /** Returns live projectiles array for Arcade hit detection (`arcade.js`). */
    getProjectiles() {
      return projectiles;
    },

    /** Detonates and removes a projectile by ID or reference (e.g. on Arcade target hit). */
    consumeProjectile(idOrProj) {
      const idx =
        typeof idOrProj === "number"
          ? projectiles.findIndex((p) => p.id === idOrProj)
          : projectiles.indexOf(idOrProj);
      if (idx < 0) return false;
      const p = projectiles[idx];
      spawnSparkBurst(p.x, p.y, p.type, p.scale * 1.1, p.theme, 18, true, 90);
      projectiles.splice(idx, 1);
      return true;
    },

    hasLiveVisuals() {
      return projectiles.length > 0 || trails.length > 0 || bursts.length > 0;
    },

    reset() {
      projectiles.length = 0;
      trails.length = 0;
      bursts.length = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    spawn({
      type = "fire",
      x = 0,
      y = 0,
      vx = 520,
      vy = -120,
      scale = 1,
      theme = null,
      voiceBoost = 0,
      builder = null,
    } = {}) {
      const maxActive = 10;
      while (projectiles.length >= maxActive) projectiles.shift();

      const mods = resolveEffectModifiers({ voiceBoost, builder }, theme, lastVoiceBoost, lastBuilder);
      const normType = type === "rasengan" ? "rasengan" : "fire";
      const safeScale = clamp((scale || 1) * mods.scaleBoost, 0.45, 2.8);
      const rawSpeed = Math.hypot(vx, vy);
      let lvX = vx;
      let lvY = vy;
      if (rawSpeed < 220) {
        const dir = rawSpeed > 1 ? { x: vx / rawSpeed, y: vy / rawSpeed } : { x: 1, y: -0.25 };
        lvX = dir.x * 540 * safeScale;
        lvY = dir.y * 540 * safeScale;
      }

      projectiles.push({
        id: nextId++,
        type: normType,
        x,
        y,
        vx: clamp(lvX, -1900, 1900),
        vy: clamp(lvY, -1900, 1900),
        scale: safeScale,
        theme,
        radius: (normType === "rasengan" ? 30 : 22) * safeScale,
        spin: randRange(0, Math.PI * 2),
        bounces: 0,
        age: 0,
        life: normType === "rasengan" ? 2.4 : 2.1,
        trailAcc: 0,
      });

      // Launch flash burst
      spawnSparkBurst(x, y, normType, safeScale * 0.7, theme, Math.round(8 * mods.densityMult), false, 80);
    },

    update(
      rawDt,
      time,
      quality = QUALITY_PRESETS.medium,
      bounds = { width: 1280, height: 720 },
      activeWaterBridges = null,
      onSteamExplosion = null,
      meta = null
    ) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, meta && meta.theme, lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const baseTrails = q.projectileMaxTrail ?? q.projectileMaxTrails ?? Math.max(48, (q.fireMaxFlames || 84) + 20);
      const maxTrails = scaleParticleCap(baseTrails, mods.densityMult, 16, 220);
      const width = bounds && bounds.width > 0 ? bounds.width : 1280;
      const height = bounds && bounds.height > 0 ? bounds.height : 720;

      if (trails.length > maxTrails) {
        trails.splice(0, trails.length - maxTrails);
      }

      const bridges = Array.isArray(activeWaterBridges) ? activeWaterBridges : [];

      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.age += dt;
        p.spin += (p.type === "rasengan" ? 16 : 9) * mods.swirlMult * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Emit rich flight trail
        const trailRate = (p.type === "fire" ? 58 : 42) * mods.densityMult;
        p.trailAcc += trailRate * dt;
        let tCount = Math.min(Math.floor(p.trailAcc), 8);
        p.trailAcc = Math.max(0, p.trailAcc - Math.floor(p.trailAcc));
        while (tCount-- > 0) {
          spawnTrailParticle(p, maxTrails);
        }

        // Mid-air Fireball + active Water bridge collision -> Steam Explosion!
        if (p.type === "fire" && bridges.length > 0 && p.age > 0.06) {
          let hitWater = false;
          for (let b = 0; b < bridges.length; b++) {
            const bridge = bridges[b];
            const bScale = bridge.scale || 1;
            const hitDist = (56 + 22 * p.scale) * clamp(bScale, 0.7, 1.6);
            if (distToWaterBridge(p.x, p.y, bridge) <= hitDist) {
              hitWater = true;
              spawnSparkBurst(p.x, p.y, "fire", p.scale * 1.15, p.theme, 18, true, maxTrails);
              if (typeof onSteamExplosion === "function") {
                onSteamExplosion(p.x, p.y, Math.max(p.scale, bScale));
              }
              break;
            }
          }
          if (hitWater) {
            projectiles.splice(i, 1);
            continue;
          }
        }

        // Viewport edge bounce (once) or detonate on second edge hit / expiry
        let hitEdge = false;
        const r = p.radius;
        if (p.x < r) {
          p.x = r;
          p.vx = Math.abs(p.vx) * 0.88;
          hitEdge = true;
        } else if (p.x > width - r) {
          p.x = width - r;
          p.vx = -Math.abs(p.vx) * 0.88;
          hitEdge = true;
        }

        if (p.y < r) {
          p.y = r;
          p.vy = Math.abs(p.vy) * 0.88;
          hitEdge = true;
        } else if (p.y > height - r) {
          p.y = height - r;
          p.vy = -Math.abs(p.vy) * 0.88;
          hitEdge = true;
        }

        if (hitEdge) {
          if (p.bounces === 0) {
            p.bounces = 1;
            spawnSparkBurst(p.x, p.y, p.type, p.scale, p.theme, 14, false, maxTrails);
          } else {
            spawnSparkBurst(p.x, p.y, p.type, p.scale * 1.1, p.theme, 24, true, maxTrails);
            projectiles.splice(i, 1);
            continue;
          }
        }

        if (p.age >= p.life) {
          spawnSparkBurst(p.x, p.y, p.type, p.scale * 1.15, p.theme, 26, true, maxTrails);
          projectiles.splice(i, 1);
        }
      }

      // Update trail particles
      for (let i = trails.length - 1; i >= 0; i--) {
        const tr = trails[i];
        tr.age += dt;
        if (tr.age >= tr.life) {
          trails.splice(i, 1);
          continue;
        }
        tr.x += tr.vx * dt;
        tr.y += tr.vy * dt;
        tr.vx *= Math.exp(-2.8 * dt);
        tr.vy *= Math.exp(-2.8 * dt);
        if (tr.kind === "smoke" || tr.kind === "flame") {
          tr.vy -= 42 * mods.gravityMult * dt;
        }
      }

      // Update expanding bounce / explosion flash rings
      for (let i = bursts.length - 1; i >= 0; i--) {
        const bu = bursts[i];
        bu.age += dt;
        if (bu.age >= bu.life) {
          bursts.splice(i, 1);
          continue;
        }
        const t = bu.age / bu.life;
        bu.r = lerp(10, bu.maxR, 1 - Math.pow(1 - t, 2.3));
      }
    },

    draw(ctx, time, theme = null, meta = null) {
      if (projectiles.length === 0 && trails.length === 0 && bursts.length === 0) return;

      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;

      ctx.save();

      // 1. Trail smoke, flames, embers & Rasengan wind wakes
      for (let i = 0; i < trails.length; i++) {
        const tr = trails[i];
        const t = tr.age / tr.life;
        const alpha = Math.pow(1 - t, 1.25);
        const effTheme = tr.theme || theme;
        const pal =
          tr.type === "rasengan"
            ? resolveEffectPalette(effTheme, "rasengan", DEFAULT_RASENGAN_PAL)
            : resolveEffectPalette(effTheme, "fire", DEFAULT_FIRE_PAL);
        const sprites = getProjectileSprites(pal);

        if (tr.kind === "smoke") {
          if (sprites.smoke) {
            const r = tr.size * lerp(0.85, 1.85, t);
            ctx.save();
            ctx.globalAlpha = clamp(alpha * 0.55, 0, 1);
            ctx.drawImage(sprites.smoke, tr.x - r, tr.y - r, r * 2, r * 2);
            ctx.restore();
          }
        } else if (tr.kind === "flame") {
          if (sprites.puff) {
            const r = tr.size * lerp(1.05, 0.35, t);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = clamp(alpha * 0.86 * clamp(glowMult * 0.7 + 0.3, 0.6, 1.35), 0, 1);
            ctx.drawImage(sprites.puff, tr.x - r, tr.y - r, r * 2, r * 2);
            ctx.restore();
          }
        } else if (tr.kind === "ember") {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = t < 0.4 ? rgba(pal.core, alpha) : rgba(pal.primary, alpha);
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, Math.max(1.2, tr.size * (1 - t * 0.5)), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (tr.kind === "wind_streak") {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = rgba(pal.primary, clamp(alpha * 0.82 * glowMult, 0, 1));
          ctx.lineWidth = Math.max(1.2, 2.4 * (1 - t * 0.5));
          ctx.lineCap = "round";
          const len = tr.size * (1 - t * 0.35);
          const dx = Math.cos(tr.angle) * len;
          const dy = Math.sin(tr.angle) * len;
          ctx.beginPath();
          ctx.moveTo(tr.x, tr.y);
          ctx.lineTo(tr.x - dx, tr.y - dy);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. Active flying projectiles
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < projectiles.length; i++) {
        const p = projectiles[i];
        const effTheme = p.theme || theme;
        const ang = Math.atan2(p.vy, p.vx);

        if (p.type === "fire") {
          const pal = resolveEffectPalette(effTheme, "fire", DEFAULT_FIRE_PAL);
          const sprites = getProjectileSprites(pal);
          const r = p.radius * (1 + 0.08 * Math.sin(time * 24 * swirlMult + i));

          // Trailing comet tail
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(ang);
          const tailLen = r * 3.1;
          const tailGrad = ctx.createLinearGradient(r * 0.6, 0, -tailLen, 0);
          tailGrad.addColorStop(0.0, rgba(pal.core, 0.95));
          tailGrad.addColorStop(0.32, rgba(pal.primary, 0.78));
          tailGrad.addColorStop(0.7, rgba(pal.secondary, 0.38));
          tailGrad.addColorStop(1.0, rgba(pal.outer, 0));

          ctx.fillStyle = tailGrad;
          ctx.beginPath();
          ctx.moveTo(r * 0.9, 0);
          ctx.quadraticCurveTo(0, -r * 0.95, -tailLen, Math.sin(time * 26 * swirlMult + i) * r * 0.35);
          ctx.quadraticCurveTo(0, r * 0.95, r * 0.9, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Fiery glowing head
          if (sprites.glow) {
            const glowR = r * 2.1 * clamp(0.72 + 0.28 * glowMult, 0.6, 1.65);
            ctx.globalAlpha = clamp(0.96 * glowMult, 0, 1);
            ctx.drawImage(sprites.glow, p.x - glowR, p.y - glowR, glowR * 2, glowR * 2);
          }
          ctx.fillStyle = rgba(pal.core, 0.95);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.52, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Spinning launched Rasengan
          const pal = resolveEffectPalette(effTheme, "rasengan", DEFAULT_RASENGAN_PAL);
          const sprites = getProjectileSprites(pal);
          const r = p.radius * (1 + 0.05 * Math.sin(time * 22 * swirlMult + i));

          if (sprites.glow) {
            const auraR = r * 2.15 * clamp(0.72 + 0.28 * glowMult, 0.6, 1.65);
            ctx.globalAlpha = clamp(0.92 * glowMult, 0, 1);
            ctx.drawImage(sprites.glow, p.x - auraR, p.y - auraR, auraR * 2, auraR * 2);
          }

          // Translucent chakra shell
          const shellGrad = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
          shellGrad.addColorStop(0.0, rgba(pal.core, 0.98));
          shellGrad.addColorStop(0.45, rgba(pal.primary, 0.78));
          shellGrad.addColorStop(0.88, rgba(pal.secondary, 0.32));
          shellGrad.addColorStop(1.0, rgba(pal.outer, 0));
          ctx.fillStyle = shellGrad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();

          // Spinning orbital chakra rings
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.lineCap = "round";
          for (let k = 0; k < 4; k++) {
            ctx.save();
            ctx.rotate(p.spin * (k % 2 === 0 ? 1 : -1.2) + (k * Math.PI) / 4);
            ctx.strokeStyle = k % 2 === 0 ? rgba(pal.core, 0.9) : rgba(pal.primary, 0.78);
            ctx.lineWidth = Math.max(1.4, 2.2 * p.scale);
            ctx.beginPath();
            ctx.ellipse(0, 0, r * 0.96, r * (0.36 + k * 0.12), 0, 0, Math.PI * 1.2);
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();

          // Wind wake cone behind moving Rasengan
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(ang);
          ctx.strokeStyle = rgba(pal.primary, clamp(0.55 * glowMult, 0, 1));
          ctx.lineWidth = 2.0 * p.scale;
          ctx.beginPath();
          ctx.arc(-r * 0.8, 0, r * 1.15, -0.75, 0.75);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      // 3. Bounce & detonation flash rings
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < bursts.length; i++) {
        const bu = bursts[i];
        const t = bu.age / bu.life;
        const alpha = Math.pow(1 - t, 1.35);
        const effTheme = bu.theme || theme;
        const pal =
          bu.type === "rasengan"
            ? resolveEffectPalette(effTheme, "rasengan", DEFAULT_RASENGAN_PAL)
            : resolveEffectPalette(effTheme, "fire", DEFAULT_FIRE_PAL);
        const sprites = getProjectileSprites(pal);

        if (bu.isExplosion && sprites.glow && t < 0.65) {
          const flR = bu.r * 1.1;
          ctx.globalAlpha = clamp((1 - t / 0.65) * 0.75 * glowMult, 0, 1);
          ctx.drawImage(sprites.glow, bu.x - flR, bu.y - flR, flR * 2, flR * 2);
        }

        ctx.globalAlpha = clamp(alpha * glowMult, 0, 1);
        ctx.strokeStyle = rgba(pal.core, alpha * 0.92);
        ctx.lineWidth = Math.max(1.2, (bu.isExplosion ? 6.5 : 3.2) * (1 - t * 0.65));
        ctx.beginPath();
        ctx.arc(bu.x, bu.y, bu.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = rgba(pal.primary, alpha * 0.55);
        ctx.lineWidth = Math.max(2, (bu.isExplosion ? 13 : 6) * (1 - t * 0.6));
        ctx.beginPath();
        ctx.arc(bu.x, bu.y, bu.r * 0.92, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    },
  };
}
