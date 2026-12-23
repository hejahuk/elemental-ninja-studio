/**
 * Chidori / Lightning Blade Visual Effect (3-Finger Gesture — Index #8, Middle #12, Ring #16 + Palm)
 *
 * How it renders (additive "lighter" blending):
 *   1. Erratic pulsing electric flash halo centered between the 3 fingertips and palm.
 *   2. Recursive midpoint-displacement jagged lightning bolts arcing between fingertips
 *      8 <-> 12 <-> 16 and palm -> fingertips, plus branching fork tendrils.
 *   3. Bright white-cyan pulsing Chidori core with crackling star-spikes.
 *   4. High-energy crackling blue spark particles + velocity-trailing electric streaks.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, dist2D, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;

const DEFAULT_PALETTE = {
  core: [244, 253, 255],
  primary: [72, 224, 255],
  secondary: [37, 132, 255],
  outer: [24, 62, 198],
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
  const t = theme && (theme.lightning || theme.chidori || theme.primary);
  if (!t || typeof t !== "object") return DEFAULT_PALETTE;
  return {
    core: parseRgb(t.core || t.highlight || t.inner, DEFAULT_PALETTE.core),
    primary: parseRgb(t.primary || t.mid || t.main || t.bolt, DEFAULT_PALETTE.primary),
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
        [0.0, rgba(pal.core, 0.92)],
        [0.24, rgba(pal.primary, 0.56)],
        [0.58, rgba(pal.secondary, 0.24)],
        [0.86, rgba(pal.outer, 0.08)],
        [1.0, rgba(pal.outer, 0)],
      ]),
      core: createRadialSprite(96, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.3, rgba(pal.core, 0.95)],
        [0.62, rgba(pal.primary, 0.52)],
        [1.0, rgba(pal.secondary, 0)],
      ]),
      spark: createRadialSprite(32, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.36, rgba(pal.primary, 0.85)],
        [0.75, rgba(pal.secondary, 0.25)],
        [1.0, rgba(pal.outer, 0)],
      ]),
    };
    spriteCache.set(key, entry);
  }
  return entry;
}

/**
 * Recursive midpoint-displacement polyline generator for crisp jagged lightning bolts.
 */
function buildJaggedBolt(p1, p2, depth, displace) {
  const pts = [{ x: p1.x, y: p1.y }, { x: p2.x, y: p2.y }];
  let currDisp = displace;

  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (Math.random() - 0.5) * 2 * currDisp;
      next.push({ x: mx + nx * offset, y: my + ny * offset });
      next.push(b);
    }
    pts.length = 0;
    for (let i = 0; i < next.length; i++) pts.push(next[i]);
    currDisp *= 0.55;
  }
  return pts;
}

function strokeBolt(ctx, pts, pal, width, alpha) {
  if (!pts || pts.length < 2 || alpha <= 0.01) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
  };

  // Wide outer electric glow
  trace();
  ctx.strokeStyle = rgba(pal.secondary, alpha * 0.34);
  ctx.lineWidth = width * 4.2;
  ctx.stroke();

  // Mid electric cyan stroke
  trace();
  ctx.strokeStyle = rgba(pal.primary, alpha * 0.82);
  ctx.lineWidth = width * 1.85;
  ctx.stroke();

  // Razor-sharp incandescent white core
  trace();
  ctx.strokeStyle = rgba(pal.core, alpha);
  ctx.lineWidth = Math.max(0.9, width * 0.72);
  ctx.stroke();
}

export function createLightningInstance() {
  const sparks = [];
  let bolts = [];
  let forks = [];
  let boltRegenTimer = 0;
  let sparkAcc = 0;
  let flareBoost = 0;
  let lastScale = 1;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  let anchors = null; // { tip8, tip12, tip16, palm, center }
  let prevCenter = null;
  let smoothVel = { x: 0, y: 0 };

  function computeAnchors(slot) {
    if (!slot || !slot.active || !slot.points || slot.points.length < 21) {
      return anchors;
    }
    const tip8 = { x: slot.points[8].x, y: slot.points[8].y };
    const tip12 = { x: slot.points[12].x, y: slot.points[12].y };
    const tip16 = { x: slot.points[16].x, y: slot.points[16].y };
    const palm = { x: slot.palmCenter.x, y: slot.palmCenter.y };
    const center = {
      x: (tip8.x + tip12.x + tip16.x) * 0.27 + palm.x * 0.19,
      y: (tip8.y + tip12.y + tip16.y) * 0.27 + palm.y * 0.19,
    };
    return { tip8, tip12, tip16, palm, center };
  }

  function rebuildBolts(a, scale, q, densityMult = 1) {
    if (!a) return;
    const depth = q.lightningBoltDepth || (q.fireTongueCount >= 6 ? 4 : 3);
    const pairs = [
      [a.tip8, a.tip12, 1.0],
      [a.tip12, a.tip16, 1.0],
      [a.tip8, a.tip16, 0.85],
      [a.palm, a.tip8, 0.92],
      [a.palm, a.tip12, 1.05],
      [a.palm, a.tip16, 0.92],
    ];

    const targetBolts = scaleParticleCap(q.lightningBolts || 6, densityMult, 3, pairs.length);
    const activePairs = pairs.slice(0, clamp(targetBolts, 3, pairs.length));

    bolts = activePairs.map(([p1, p2, weight]) => {
      const d = dist2D(p1, p2);
      const disp = clamp(d * 0.24, 8 * scale, 34 * scale);
      return {
        pts: buildJaggedBolt(p1, p2, depth, disp),
        width: randRange(1.4, 2.6) * scale * weight,
        alpha: randRange(0.75, 1.0),
      };
    });

    // Spawn crackling outward fork tendrils from fingertips / center
    const forkCount = clamp(Math.round((q.lightningBolts || 6) * 0.45 * densityMult), 2, 9);
    const origins = [a.tip8, a.tip12, a.tip16, a.center];
    forks = [];
    for (let i = 0; i < forkCount; i++) {
      const origin = origins[i % origins.length];
      const ang = randRange(0, Math.PI * 2);
      const len = randRange(28, 72) * scale;
      const target = {
        x: origin.x + Math.cos(ang) * len,
        y: origin.y + Math.sin(ang) * len,
      };
      forks.push({
        pts: buildJaggedBolt(origin, target, Math.max(2, depth - 1), len * 0.28),
        width: randRange(0.9, 1.7) * scale,
        alpha: randRange(0.5, 0.88),
      });
    }
  }

  function spawnSpark(origin, scale, vel, maxSparks, isBurst = false) {
    if (maxSparks <= 0) return;
    while (sparks.length >= maxSparks) sparks.shift();

    const ang = randRange(0, Math.PI * 2);
    const spd = (isBurst ? randRange(160, 420) : randRange(95, 290)) * scale;
    const jitter = randRange(4, 18) * scale;
    const sx = origin.x + Math.cos(ang) * jitter;
    const sy = origin.y + Math.sin(ang) * jitter;

    sparks.push({
      x: sx,
      y: sy,
      px: sx,
      py: sy,
      vx: Math.cos(ang) * spd - clamp(vel.x * 0.42, -380, 380),
      vy: Math.sin(ang) * spd - clamp(vel.y * 0.42, -380, 380),
      size: randRange(2.4, 5.6) * scale,
      age: 0,
      life: randRange(0.18, 0.52),
      zigPhase: randRange(0, Math.PI * 2),
      zigAmp: randRange(18, 56) * scale,
    });
  }

  return {
    getAnchor() {
      return anchors ? { x: anchors.center.x, y: anchors.center.y, scale: lastScale } : null;
    },

    reset() {
      sparks.length = 0;
      bolts = [];
      forks = [];
      boltRegenTimer = 0;
      sparkAcc = 0;
      flareBoost = 0;
      anchors = null;
      prevCenter = null;
      smoothVel.x = 0;
      smoothVel.y = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    hasLiveVisuals(intensity) {
      return intensity > 0.005 || sparks.length > 0;
    },

    onActivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      anchors = computeAnchors(slot);
      if (slot && slot.active) lastScale = slot.scaleFactor || 1;
      if (!anchors) return;
      prevCenter = { x: anchors.center.x, y: anchors.center.y };
      flareBoost = 1.0;
      rebuildBolts(anchors, lastScale, q, 1);

      const maxSparks = q.lightningMaxSparks ?? q.fireMaxSparks ?? 56;
      const burst = Math.min(22, Math.round(maxSparks * 0.4));
      for (let i = 0; i < burst; i++) {
        spawnSpark(anchors.center, lastScale, { x: 0, y: 0 }, maxSparks, true);
      }
    },

    onDeactivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      if (!anchors) return;
      const maxSparks = q.lightningMaxSparks ?? q.fireMaxSparks ?? 56;
      const burst = Math.min(12, Math.round(maxSparks * 0.22));
      for (let i = 0; i < burst; i++) {
        spawnSpark(anchors.center, lastScale, smoothVel, maxSparks, true);
      }
    },

    update(rawDt, time, slot, intensity, isActive, quality = QUALITY_PRESETS.medium, meta = null, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme || (meta && meta.theme), lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const maxSparks = scaleParticleCap(q.lightningMaxSparks ?? q.fireMaxSparks ?? 56, mods.densityMult, 12, 160);

      if (sparks.length > maxSparks) {
        sparks.splice(0, sparks.length - maxSparks);
      }

      const nextAnchors = computeAnchors(slot);
      if (nextAnchors) {
        if (prevCenter && dt > 0.0001) {
          const rawVx = (nextAnchors.center.x - prevCenter.x) / dt;
          const rawVy = (nextAnchors.center.y - prevCenter.y) / dt;
          const vA = 1 - Math.exp(-15 * dt);
          smoothVel.x = lerp(smoothVel.x, clamp(rawVx, -1800, 1800), vA);
          smoothVel.y = lerp(smoothVel.y, clamp(rawVy, -1800, 1800), vA);
        }
        prevCenter = { x: nextAnchors.center.x, y: nextAnchors.center.y };
        anchors = nextAnchors;
        if (slot && slot.active) lastScale = slot.scaleFactor || 1;
      } else {
        smoothVel.x *= Math.exp(-6 * dt);
        smoothVel.y *= Math.exp(-6 * dt);
      }

      flareBoost = Math.max(0, flareBoost - dt * 3.2);

      const scale = lastScale * mods.scaleBoost;

      // Re-snap jagged lightning arcs at ~28 Hz (scaled by swirlScale for crackling intensity)
      boltRegenTimer -= dt * mods.swirlMult;
      if (anchors && intensity > 0.02 && boltRegenTimer <= 0) {
        rebuildBolts(anchors, scale, q, mods.densityMult);
        boltRegenTimer = randRange(0.026, 0.044);
      }

      const speed = Math.hypot(smoothVel.x, smoothVel.y);
      const motionBoost = clamp(speed / (360 * lastScale), 0, 2.4);

      if (isActive && anchors && intensity > 0.08) {
        const sparkRate =
          (q.lightningSparkRate ?? q.fireSparkRate ?? 42) *
          (1 + motionBoost * 1.45 + flareBoost * 0.7) *
          mods.densityMult;
        sparkAcc += sparkRate * intensity * dt;
        let count = Math.min(Math.floor(sparkAcc), maxSparks);
        sparkAcc = Math.max(0, sparkAcc - Math.floor(sparkAcc));
        const origins = [anchors.tip8, anchors.tip12, anchors.tip16, anchors.center];
        while (count-- > 0) {
          const origin = origins[Math.floor(Math.random() * origins.length)];
          spawnSpark(origin, scale, smoothVel, maxSparks, false);
        }
      }

      const gravityBias = (mods.gravityMult - 1) * 140 * scale;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          sparks.splice(i, 1);
          continue;
        }
        s.px = s.x;
        s.py = s.y;
        s.vy += gravityBias * dt;
        s.vx *= Math.exp(-3.4 * dt);
        s.vy *= Math.exp(-3.4 * dt);
        const jitterX = Math.sin(time * 42 * mods.swirlMult + s.zigPhase) * s.zigAmp;
        const jitterY = Math.cos(time * 38 * mods.swirlMult - s.zigPhase) * s.zigAmp;
        s.x += (s.vx + jitterX) * dt;
        s.y += (s.vy + jitterY) * dt;
      }
    },

    draw(ctx, time, slot, intensity, quality = QUALITY_PRESETS.medium, theme = null, meta = null) {
      if (!anchors && sparks.length === 0) return;

      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const pal = resolvePalette(theme);
      const sprites = getSpritesForPalette(pal);
      const scale = lastScale * mods.scaleBoost;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      if (anchors && intensity > 0.01) {
        const flicker =
          0.84 +
          0.16 * Math.sin(time * 47.0 * swirlMult) +
          0.12 * Math.cos(time * 83.0 * swirlMult + 1.4) +
          flareBoost * 0.45;
        const { tip8, tip12, tip16, center } = anchors;

        // 1. Subtle additive electric flash halo
        const haloR = 108 * scale * flicker * (0.62 + 0.38 * intensity) * clamp(0.68 + 0.32 * glowMult, 0.55, 1.8);
        if (sprites.halo) {
          ctx.globalAlpha = clamp(intensity * (0.64 + flareBoost * 0.35) * glowMult, 0, 1);
          ctx.drawImage(sprites.halo, center.x - haloR, center.y - haloR, haloR * 2, haloR * 2);

          // Small discharge glows at each fingertip
          const tipR = 32 * scale * flicker * clamp(0.72 + 0.28 * glowMult, 0.6, 1.6);
          ctx.globalAlpha = clamp(intensity * 0.56 * glowMult, 0, 1);
          for (const tip of [tip8, tip12, tip16]) {
            ctx.drawImage(sprites.halo, tip.x - tipR, tip.y - tipR, tipR * 2, tipR * 2);
          }
        }

        // 2. Recursive midpoint-displacement jagged lightning arcs
        const arcAlphaMult = clamp(0.6 + 0.4 * glowMult, 0.55, 1.35);
        for (let i = 0; i < bolts.length; i++) {
          const b = bolts[i];
          strokeBolt(ctx, b.pts, pal, b.width, clamp(intensity * b.alpha * arcAlphaMult, 0, 1));
        }
        for (let i = 0; i < forks.length; i++) {
          const f = forks[i];
          strokeBolt(ctx, f.pts, pal, f.width, clamp(intensity * f.alpha * 0.85 * arcAlphaMult, 0, 1));
        }

        // 3. Bright white-cyan pulsing Chidori core + star spikes
        const coreR = 30 * scale * intensity * clamp(flicker, 0.75, 1.45) * clamp(0.75 + 0.25 * glowMult, 0.65, 1.5);
        if (sprites.core) {
          ctx.globalAlpha = clamp(intensity * (0.95 + flareBoost * 0.2) * clamp(glowMult * 0.6 + 0.4, 0.6, 1.25), 0, 1);
          ctx.drawImage(sprites.core, center.x - coreR, center.y - coreR, coreR * 2, coreR * 2);
        }

        // Crisp electric cross-glint rays on the Chidori core
        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(time * 4.5 * swirlMult);
        const rayLen = coreR * (1.45 + 0.35 * Math.sin(time * 32 * swirlMult));
        ctx.strokeStyle = rgba(pal.core, clamp(intensity * 0.85 * glowMult, 0, 1));
        ctx.lineWidth = Math.max(1.2, 2.0 * scale);
        ctx.lineCap = "round";
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 4;
          const len = k % 2 === 0 ? rayLen : rayLen * 0.65;
          ctx.beginPath();
          ctx.moveTo(-Math.cos(a) * len, -Math.sin(a) * len);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Crackling electric spark particles & velocity-trailing arcs
      ctx.lineCap = "round";
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const t = s.age / s.life;
        const alpha = Math.pow(1 - t, 1.1);
        const r = s.size * (1 - t * 0.5);

        const segLen = Math.hypot(s.x - s.px, s.y - s.py);
        if (segLen > 1.2) {
          ctx.globalAlpha = clamp(alpha * 0.9 * clamp(glowMult * 0.5 + 0.5, 0.6, 1.3), 0, 1);
          ctx.strokeStyle = t < 0.45 ? rgba(pal.core, 1) : rgba(pal.primary, 1);
          ctx.lineWidth = Math.max(1.0, r * 0.48);
          ctx.beginPath();
          ctx.moveTo(s.px, s.py);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }

        if (sprites.spark) {
          ctx.globalAlpha = clamp(alpha * clamp(glowMult * 0.6 + 0.4, 0.6, 1.3), 0, 1);
          ctx.drawImage(sprites.spark, s.x - r * 1.6, s.y - r * 1.6, r * 3.2, r * 3.2);
        }
      }

      ctx.restore();
    },
  };
}
