/**
 * Wind Vortex / Gale Spiral Visual Effect (4-Finger Gesture — 4 Fingers UP, Thumb Tucked)
 *
 * How it renders:
 *   1. Soft translucent white-emerald vortex halo centered above the palm.
 *   2. Multi-layered swirling spiral wind ribbons orbiting around the palm axis.
 *   3. Inward-pulled floating dust motes & stylized spinning leaf wisps spiraling into the eye.
 *   4. Outward wind-slash crescents flung along the hand velocity vector on fast swipes.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;
const SLASH_SPEED_THRESHOLD = 280;

const DEFAULT_PALETTE = {
  core: [242, 255, 250],
  primary: [110, 245, 198],
  secondary: [34, 197, 148],
  outer: [16, 128, 98],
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
  const t = theme && (theme.wind || theme.gale);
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
      halo: createRadialSprite(128, [
        [0.0, rgba(pal.core, 0.52)],
        [0.34, rgba(pal.primary, 0.34)],
        [0.68, rgba(pal.secondary, 0.14)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      mote: createRadialSprite(32, [
        [0.0, rgba(pal.core, 0.95)],
        [0.42, rgba(pal.primary, 0.62)],
        [1.0, rgba(pal.secondary, 0)],
      ]),
    };
    spriteCache.set(key, entry);
  }
  return entry;
}

export function createWindInstance() {
  const ribbons = [];
  const wisps = [];
  const slashes = [];
  let anchor = { x: 0, y: 0, valid: false };
  let prevAnchor = { x: 0, y: 0, valid: false };
  let smoothVel = { x: 0, y: 0 };
  let lastScale = 1;
  let wispAcc = 0;
  let slashCooldown = 0;
  let flareBoost = 0;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function ensureRibbons(count) {
    const cap = Math.max(3, count);
    while (ribbons.length < cap) {
      const i = ribbons.length;
      ribbons.push({
        baseAngle: (i / cap) * Math.PI * 2,
        tilt: randRange(-0.5, 0.5),
        eccentricity: randRange(0.42, 0.78),
        radiusMin: randRange(16, 28),
        radiusMax: randRange(54, 96),
        speed: randRange(5.2, 9.2) * (i % 3 === 0 ? -1 : 1),
        span: randRange(1.7, 3.0),
        width: randRange(2.2, 4.8),
        isBright: i % 2 === 0,
      });
    }
    if (ribbons.length > cap) ribbons.length = cap;
  }

  function computeAnchor(slot) {
    if (!slot || !slot.active || !slot.points) {
      return anchor.valid ? { x: anchor.x, y: anchor.y } : null;
    }
    const midTip = slot.points[12];
    const dx = midTip.x - slot.palmCenter.x;
    const dy = midTip.y - slot.palmCenter.y;
    return {
      x: slot.palmCenter.x + dx * 0.24,
      y: slot.palmCenter.y + dy * 0.24 - slot.palmScale * 0.06,
    };
  }

  function spawnWisp(scale, maxWisps) {
    if (maxWisps <= 0) return;
    while (wisps.length >= maxWisps) wisps.shift();

    wisps.push({
      angle: randRange(0, Math.PI * 2),
      radius: randRange(72, 128) * scale,
      pullSpeed: randRange(65, 125) * scale,
      angSpeed: randRange(4.4, 8.6),
      tiltY: randRange(0.55, 0.92),
      yOffset: 0,
      size: randRange(3.2, 7.2) * scale,
      isLeaf: Math.random() < 0.36,
      rot: randRange(0, Math.PI * 2),
      vRot: randRange(-8, 8),
      age: 0,
      life: randRange(0.62, 1.25),
    });
  }

  function spawnWindSlash(origin, vel, scale, maxSlashes) {
    if (maxSlashes <= 0) return;
    while (slashes.length >= maxSlashes) slashes.shift();

    const spd = Math.hypot(vel.x, vel.y) || 1;
    const dirX = vel.x / spd;
    const dirY = vel.y / spd;
    const launchSpd = clamp(spd * 1.15, 360 * scale, 980 * scale);

    slashes.push({
      x: origin.x + dirX * 18 * scale,
      y: origin.y + dirY * 18 * scale,
      vx: dirX * launchSpd,
      vy: dirY * launchSpd,
      angle: Math.atan2(dirY, dirX),
      radius: randRange(26, 44) * scale,
      arcSpan: randRange(1.25, 1.75),
      age: 0,
      life: randRange(0.32, 0.56),
    });
  }

  return {
    getAnchor() {
      return anchor.valid ? { x: anchor.x, y: anchor.y, scale: lastScale } : null;
    },

    reset() {
      wisps.length = 0;
      slashes.length = 0;
      anchor.valid = false;
      prevAnchor.valid = false;
      smoothVel.x = 0;
      smoothVel.y = 0;
      wispAcc = 0;
      slashCooldown = 0;
      flareBoost = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    hasLiveVisuals(intensity) {
      return intensity > 0.005 || wisps.length > 0 || slashes.length > 0;
    },

    onActivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      const pos = computeAnchor(slot);
      if (pos) {
        anchor = { x: pos.x, y: pos.y, valid: true };
        prevAnchor = { x: pos.x, y: pos.y, valid: true };
        lastScale = (slot && slot.scaleFactor) || 1;
      }
      flareBoost = 1.0;
      ensureRibbons(q.windRibbons ?? q.rasenganArcs ?? 6);
      const maxWisps = q.windMaxWisps ?? q.fireMaxSparks ?? 44;
      const burst = Math.min(14, Math.round(maxWisps * 0.3));
      for (let i = 0; i < burst; i++) {
        spawnWisp(lastScale, maxWisps);
      }
    },

    onDeactivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      if (!anchor.valid) return;
      const maxSlashes = q.windMaxSlashes ?? 10;
      const speed = Math.hypot(smoothVel.x, smoothVel.y);
      const dirVel = speed > 60 ? smoothVel : { x: 260 * lastScale, y: -120 * lastScale };
      spawnWindSlash(anchor, dirVel, lastScale, maxSlashes);
    },

    update(rawDt, time, slot, intensity, isActive, quality = QUALITY_PRESETS.medium, meta = null, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme || (meta && meta.theme), lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const targetRibbons = scaleParticleCap(q.windRibbons ?? q.rasenganArcs ?? 6, mods.densityMult, 3, 14);
      const maxWisps = scaleParticleCap(q.windMaxWisps ?? q.fireMaxSparks ?? 44, mods.densityMult, 10, 140);
      const maxSlashes = q.windMaxSlashes ?? 12;

      ensureRibbons(targetRibbons);
      if (wisps.length > maxWisps) wisps.splice(0, wisps.length - maxWisps);
      if (slashes.length > maxSlashes) slashes.splice(0, slashes.length - maxSlashes);

      const pos = computeAnchor(slot);
      if (pos) {
        if (prevAnchor.valid && dt > 0.0001) {
          const rawVx = (pos.x - prevAnchor.x) / dt;
          const rawVy = (pos.y - prevAnchor.y) / dt;
          const a = 1 - Math.exp(-14 * dt);
          smoothVel.x = lerp(smoothVel.x, clamp(rawVx, -1800, 1800), a);
          smoothVel.y = lerp(smoothVel.y, clamp(rawVy, -1800, 1800), a);
        }
        prevAnchor = { x: pos.x, y: pos.y, valid: true };
        anchor = { x: pos.x, y: pos.y, valid: true };
        if (slot && slot.active) lastScale = slot.scaleFactor || 1;
      } else {
        smoothVel.x *= Math.exp(-6 * dt);
        smoothVel.y *= Math.exp(-6 * dt);
      }

      flareBoost = Math.max(0, flareBoost - dt * 2.5);
      slashCooldown = Math.max(0, slashCooldown - dt);

      const scale = lastScale * mods.scaleBoost;
      const speed = Math.hypot(smoothVel.x, smoothVel.y);

      // Fling outward wind-slash crescents on fast hand swipes
      if (isActive && anchor.valid && intensity > 0.3 && speed > SLASH_SPEED_THRESHOLD * lastScale && slashCooldown <= 0) {
        spawnWindSlash(anchor, smoothVel, scale, maxSlashes);
        slashCooldown = 0.16;
      }

      if (isActive && anchor.valid && intensity > 0.08) {
        const rate = (q.windWispRate ?? 32) * intensity * mods.densityMult;
        wispAcc += rate * dt;
        let count = Math.min(Math.floor(wispAcc), maxWisps);
        wispAcc = Math.max(0, wispAcc - Math.floor(wispAcc));
        while (count-- > 0) {
          spawnWisp(scale, maxWisps);
        }
      }

      // Update inward-spiraling dust/leaf wisps
      const gravDrift = (mods.gravityMult - 1) * 48 * scale;
      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.age += dt;
        w.radius = Math.max(4 * scale, w.radius - w.pullSpeed * dt);
        w.angle += w.angSpeed * mods.swirlMult * (1 + (60 * scale) / (w.radius + 16)) * dt;
        w.rot += w.vRot * mods.swirlMult * dt;
        w.yOffset = (w.yOffset || 0) + gravDrift * dt;
        if (w.age >= w.life || w.radius <= 6 * scale) {
          wisps.splice(i, 1);
        }
      }

      // Update outward flung wind-slash crescents
      for (let i = slashes.length - 1; i >= 0; i--) {
        const sl = slashes[i];
        sl.age += dt;
        if (sl.age >= sl.life) {
          slashes.splice(i, 1);
          continue;
        }
        sl.x += sl.vx * dt;
        sl.y += sl.vy * dt;
        sl.vx *= Math.exp(-2.1 * dt);
        sl.vy *= Math.exp(-2.1 * dt);
        sl.radius += 58 * scale * dt;
      }
    },

    draw(ctx, time, slot, intensity, quality = QUALITY_PRESETS.medium, theme = null, meta = null) {
      if (!anchor.valid && wisps.length === 0 && slashes.length === 0) return;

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

      if (anchor.valid && intensity > 0.01) {
        const pulse = 1 + 0.06 * Math.sin(time * 8.4 * swirlMult) + flareBoost * 0.25;

        // 1. Soft translucent emerald-white vortex halo
        if (sprites.halo) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const haloR = 96 * scale * pulse * (0.65 + 0.35 * intensity) * clamp(0.68 + 0.32 * glowMult, 0.55, 1.8);
          ctx.globalAlpha = clamp(intensity * 0.72 * glowMult, 0, 1);
          ctx.drawImage(sprites.halo, ax - haloR, ay - haloR, haloR * 2, haloR * 2);
          ctx.restore();
        }

        // 2. Multi-layered swirling spiral wind ribbons around the palm
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";

        for (let i = 0; i < ribbons.length; i++) {
          const rb = ribbons[i];
          const startAngle = rb.baseAngle + time * rb.speed * swirlMult;
          const segs = 22;

          ctx.save();
          ctx.translate(ax, ay);
          ctx.rotate(rb.tilt + Math.sin(time * 2.1 * swirlMult + i) * 0.14);

          // Outer translucent emerald wind ribbon
          ctx.beginPath();
          for (let k = 0; k <= segs; k++) {
            const u = k / segs;
            const theta = startAngle + u * rb.span;
            const r = lerp(rb.radiusMin, rb.radiusMax, u) * scale * pulse * (0.6 + 0.4 * intensity);
            const px = Math.cos(theta) * r;
            const py = Math.sin(theta) * r * rb.eccentricity;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }

          const baseAlpha = clamp(intensity * (rb.isBright ? 0.62 : 0.44) * glowMult, 0, 1);
          ctx.strokeStyle = rb.isBright
            ? rgba(pal.primary, baseAlpha)
            : rgba(pal.secondary, baseAlpha);
          ctx.lineWidth = rb.width * scale * 1.45;
          ctx.stroke();

          // Crisp inner white air-current highlight
          ctx.strokeStyle = rgba(pal.core, clamp(baseAlpha * 0.92, 0, 1));
          ctx.lineWidth = Math.max(1.0, rb.width * scale * 0.48);
          ctx.stroke();

          ctx.restore();
        }

        // Swirling inner vortex eye ring
        ctx.strokeStyle = rgba(pal.core, clamp(intensity * 0.52 * glowMult, 0, 1));
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.arc(ax, ay, 18 * scale * pulse, time * 7.5 * swirlMult, time * 7.5 * swirlMult + Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();

        // 3. Inward-pulled floating dust motes & stylized spinning wind leaves
        for (let i = 0; i < wisps.length; i++) {
          const w = wisps[i];
          const t = w.age / w.life;
          const alpha = (t < 0.18 ? t / 0.18 : Math.pow(1 - (t - 0.18) / 0.82, 1.1)) * clamp(intensity + 0.25, 0, 1);
          const wx = ax + Math.cos(w.angle) * w.radius;
          const wy = ay + Math.sin(w.angle) * w.radius * w.tiltY + (w.yOffset || 0);

          if (w.isLeaf) {
            ctx.save();
            ctx.translate(wx, wy);
            ctx.rotate(w.rot);
            ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
            const s = w.size;
            ctx.fillStyle = rgba(pal.primary, 0.9);
            ctx.beginPath();
            ctx.moveTo(-s, 0);
            ctx.quadraticCurveTo(0, -s * 0.62, s, 0);
            ctx.quadraticCurveTo(0, s * 0.52, -s, 0);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = rgba(pal.core, 0.78);
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(-s * 0.8, 0);
            ctx.lineTo(s * 0.75, 0);
            ctx.stroke();
            ctx.restore();
          } else if (sprites.mote) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = clamp(alpha * 0.82 * glowMult, 0, 1);
            const mr = w.size * 1.6;
            ctx.drawImage(sprites.mote, wx - mr, wy - mr, mr * 2, mr * 2);
            ctx.restore();
          }
        }
      }

      // 4. Outward flung wind-slash crescents (aerodynamic air-blades)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < slashes.length; i++) {
        const sl = slashes[i];
        const t = sl.age / sl.life;
        const alpha = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.35);

        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.globalAlpha = clamp(alpha * clamp(glowMult * 0.6 + 0.4, 0.6, 1.3), 0, 1);

        const r = sl.radius;
        const halfSpan = sl.arcSpan * 0.5;
        const thickness = (10 - t * 6) * scale;

        // Filled crescent blade (outer leading edge -> recessed inner trailing edge)
        ctx.beginPath();
        ctx.arc(0, 0, r, -halfSpan, halfSpan);
        ctx.arc(-thickness * 0.9, 0, Math.max(4, r - thickness * 0.5), halfSpan, -halfSpan, true);
        ctx.closePath();

        const bladeGrad = ctx.createRadialGradient(r * 0.3, 0, r * 0.15, 0, 0, r * 1.1);
        bladeGrad.addColorStop(0.0, rgba(pal.secondary, 0.1));
        bladeGrad.addColorStop(0.55, rgba(pal.primary, 0.65));
        bladeGrad.addColorStop(1.0, rgba(pal.core, 0.96));
        ctx.fillStyle = bladeGrad;
        ctx.fill();

        // Crisp glowing leading arc edge
        ctx.strokeStyle = rgba(pal.core, 0.92);
        ctx.lineWidth = Math.max(1.2, 2.2 * scale * (1 - t * 0.5));
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, r, -halfSpan * 0.92, halfSpan * 0.92);
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore();

      ctx.restore();
    },
  };
}
