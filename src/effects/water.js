/**
 * Water Stream & Orb Visual Effect (2-Finger Gesture — Between Index #8 & Middle #12)
 *
 * How it renders:
 *   1. Soft screen-blended mist halos around the midpoint and both fingertips.
 *   2. Dynamic liquid body rotated along the #8 <-> #12 axis (orb when close, 3-layer wavy bridge when spread).
 *   3. Orbiting water beads that circle the orb or flow back-and-forth along the liquid bridge.
 *   4. Gravity-driven falling droplets + splash bursts on activation, deactivation, or rapid finger spread.
 *
 * Supports optional Chakra Color Themes (`theme` from `CHAKRA_THEMES`) and exposes `getBridge()`
 * for mid-air Fireball + Water Steam Explosion collision checks.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, dist2D, lerp, randRange, SPRITES, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;
const ORB_SPREAD_THRESHOLD = 0.36;
const SPLASH_VELOCITY_THRESHOLD = 340;

const CLASSIC_WATER = {
  core: "240, 253, 255",
  primary: "56, 225, 255",
  secondary: "8, 102, 206",
  glow: "14, 165, 233",
};

const themedSpriteCache = new Map();

function resolveWaterTheme(theme) {
  if (!theme || (theme.id === "classic" && !theme._hueShifted) || !theme.water) {
    return { pal: CLASSIC_WATER, sprites: SPRITES };
  }
  const w = theme.water;
  const pal = {
    core: w.coreRgb || CLASSIC_WATER.core,
    primary: w.primaryRgb || CLASSIC_WATER.primary,
    secondary: w.secondaryRgb || CLASSIC_WATER.secondary,
    glow: w.glowRgb || w.primaryRgb || CLASSIC_WATER.glow,
  };
  const key = `${pal.core}|${pal.primary}|${pal.secondary}|${pal.glow}`;
  let sprites = themedSpriteCache.get(key);
  if (!sprites) {
    if (themedSpriteCache.size > 24) themedSpriteCache.clear();
    sprites = {
      waterMist: createRadialSprite(128, [
        [0.0, `rgba(${pal.primary}, 0.48)`],
        [0.38, `rgba(${pal.glow}, 0.24)`],
        [0.72, `rgba(${pal.secondary}, 0.08)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      waterGlowDot: createRadialSprite(32, [
        [0.0, `rgba(${pal.core}, 0.96)`],
        [0.35, `rgba(${pal.primary}, 0.7)`],
        [0.75, `rgba(${pal.glow}, 0.22)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
    };
    themedSpriteCache.set(key, sprites);
  }
  return { pal, sprites };
}

export function createWaterInstance() {
  const orbitals = [];
  const drops = [];
  let pA = { x: 0, y: 0 };
  let pB = { x: 0, y: 0 };
  let hasAnchors = false;
  let lastDist = 0;
  let prevDist = 0;
  let lastScale = 1;
  let splashCooldown = 0;
  let dripAcc = 0;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function ensureOrbitals(targetCount) {
    const cap = Math.max(0, targetCount);
    while (orbitals.length < cap) {
      orbitals.push({
        u: Math.random(),
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: randRange(0.28, 0.72),
        laneOffset: randRange(-1, 1),
        orbitPhase: randRange(0, Math.PI * 2),
        orbitSpeed: randRange(2.2, 4.4),
        size: randRange(2.2, 5.0),
      });
    }
    if (orbitals.length > cap) orbitals.length = cap;
  }

  function spawnDrop(x, y, vx, vy, size, life, maxDrops, isSplash = false) {
    if (maxDrops <= 0) return;
    while (drops.length >= maxDrops) drops.shift();
    drops.push({ x, y, vx, vy, size, age: 0, life, isSplash });
  }

  function triggerSplashBurst(scale, quality, strength = 1.0, maxDropsOverride = null) {
    if (!hasAnchors) return;
    const midX = (pA.x + pB.x) * 0.5;
    const midY = (pA.y + pB.y) * 0.5;
    const dropLimit = maxDropsOverride || quality.waterMaxDrops;
    const maxCap = Math.max(1, Math.round(dropLimit * 0.45));
    const count = Math.round(clamp(15 * strength, Math.min(8, maxCap), maxCap));

    for (let i = 0; i < count; i++) {
      const t = Math.random();
      const ox = lerp(pA.x, pB.x, t) + randRange(-6, 6) * scale;
      const oy = lerp(pA.y, pB.y, t) + randRange(-6, 6) * scale;
      const angle = Math.atan2(oy - midY + randRange(-18, 12), ox - midX + randRange(-18, 18));
      const spd = randRange(85, 255) * scale * strength;
      spawnDrop(
        ox,
        oy,
        Math.cos(angle) * spd,
        Math.sin(angle) * spd - randRange(45, 115) * scale,
        randRange(2.4, 5.4) * scale,
        randRange(0.42, 0.86),
        dropLimit,
        true
      );
    }
  }

  function traceSmoothClosedLoop(ctx, pts) {
    const n = pts.length;
    if (n < 3) return;
    const firstMidX = (pts[n - 1].x + pts[0].x) * 0.5;
    const firstMidY = (pts[n - 1].y + pts[0].y) * 0.5;
    ctx.beginPath();
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < n; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    ctx.closePath();
  }

  function traceSmoothOpenCurve(ctx, pts) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.quadraticCurveTo(
        pts[i].x,
        pts[i].y,
        (pts[i].x + pts[i + 1].x) * 0.5,
        (pts[i].y + pts[i + 1].y) * 0.5
      );
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  return {
    getAnchor() {
      return hasAnchors
        ? { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5, scale: lastScale }
        : null;
    },

    /** Returns active water bridge segment endpoints for mid-air projectile collision checks. */
    getBridge() {
      if (!hasAnchors) return null;
      return {
        pA: { x: pA.x, y: pA.y },
        pB: { x: pB.x, y: pB.y },
        x: (pA.x + pB.x) * 0.5,
        y: (pA.y + pB.y) * 0.5,
        scale: lastScale,
      };
    },

    reset() {
      orbitals.length = 0;
      drops.length = 0;
      hasAnchors = false;
      lastDist = 0;
      prevDist = 0;
      splashCooldown = 0;
      dripAcc = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    hasLiveVisuals(intensity) {
      return intensity > 0.005 || drops.length > 0;
    },

    onActivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      if (slot && slot.active && slot.points) {
        pA = { x: slot.points[8].x, y: slot.points[8].y };
        pB = { x: slot.points[12].x, y: slot.points[12].y };
        hasAnchors = true;
        lastScale = slot.scaleFactor || 1;
        lastDist = dist2D(pA, pB);
        prevDist = lastDist;
      }
      ensureOrbitals(q.waterOrbitalCount);
      triggerSplashBurst(lastScale, q, 1.05);
      splashCooldown = 0.28;
    },

    onDeactivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      if (hasAnchors) triggerSplashBurst(lastScale, q, 0.5);
    },

    update(rawDt, time, slot, intensity, isActive, quality = QUALITY_PRESETS.medium, meta = null, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme || (meta && meta.theme), lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const targetOrbitals = scaleParticleCap(q.waterOrbitalCount, mods.densityMult, 4, 52);
      const maxDrops = scaleParticleCap(q.waterMaxDrops, mods.densityMult, 10, 180);

      ensureOrbitals(targetOrbitals);
      if (drops.length > maxDrops) {
        drops.splice(0, drops.length - maxDrops);
      }
      splashCooldown = Math.max(0, splashCooldown - dt);

      if (slot && slot.active && slot.points) {
        pA = { x: slot.points[8].x, y: slot.points[8].y };
        pB = { x: slot.points[12].x, y: slot.points[12].y };
        hasAnchors = true;
        lastScale = slot.scaleFactor || 1;
        lastDist = dist2D(pA, pB);

        if (isActive && intensity > 0.25 && dt > 0.0001) {
          const distVel = Math.abs(lastDist - prevDist) / dt;
          if (distVel > SPLASH_VELOCITY_THRESHOLD * lastScale && splashCooldown <= 0) {
            const strength = clamp(distVel / (520 * lastScale), 0.75, 1.35);
            triggerSplashBurst(lastScale * mods.scaleBoost, q, strength, maxDrops);
            splashCooldown = 0.24;
          }
        }
        prevDist = lastDist;
      }

      const scale = lastScale * mods.scaleBoost;

      for (let i = 0; i < orbitals.length; i++) {
        const o = orbitals[i];
        o.u += o.dir * o.speed * mods.swirlMult * dt;
        if (o.u > 1) {
          o.u = 1;
          o.dir = -1;
        } else if (o.u < 0) {
          o.u = 0;
          o.dir = 1;
        }
        o.orbitPhase += o.orbitSpeed * mods.swirlMult * dt;
      }

      if (isActive && hasAnchors && intensity > 0.2) {
        dripAcc += (2.4 + clamp(lastDist / (110 * lastScale), 0, 2.5)) * mods.densityMult * dt;
        let drips = Math.min(Math.floor(dripAcc), 6);
        dripAcc = Math.max(0, dripAcc - Math.floor(dripAcc));
        while (drips-- > 0) {
          const u = randRange(0.22, 0.78);
          spawnDrop(
            lerp(pA.x, pB.x, u),
            lerp(pA.y, pB.y, u) + randRange(6, 14) * scale,
            randRange(-24, 24) * scale,
            randRange(10, 45) * scale,
            randRange(2.3, 4.5) * scale,
            randRange(0.55, 1.02),
            maxDrops,
            false
          );
        }
      }

      const gravity = 640 * scale * mods.gravityMult;
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.age += dt;
        if (d.age >= d.life) {
          drops.splice(i, 1);
          continue;
        }
        d.vy += gravity * dt;
        d.vx *= Math.exp(-1.2 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
    },

    draw(ctx, time, slot, intensity, quality = QUALITY_PRESETS.medium, theme = null, meta = null) {
      if (!hasAnchors && drops.length === 0) return;

      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const { pal, sprites } = resolveWaterTheme(theme);
      const scale = lastScale * mods.scaleBoost;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const midX = (pA.x + pB.x) * 0.5;
      const midY = (pA.y + pB.y) * 0.5;
      const d = dist2D(pA, pB);
      const angle = Math.atan2(pB.y - pA.y, pB.x - pA.x);
      const spreadRatio = d / Math.max(40, 120 * lastScale);
      const waveT = time * swirlMult;

      ctx.save();

      if (hasAnchors && intensity > 0.01) {
        // 1. Soft outer mist glow at midpoint and both fingertips
        if (sprites.waterMist) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = clamp(intensity * 0.82 * glowMult, 0, 1);
          const mistR = (52 + Math.min(d * 0.42, 70 * scale)) * scale * clamp(0.68 + 0.32 * glowMult, 0.55, 1.75);
          ctx.drawImage(sprites.waterMist, midX - mistR, midY - mistR, mistR * 2, mistR * 2);

          const tipMistR = 34 * scale * clamp(0.7 + 0.3 * glowMult, 0.55, 1.65);
          ctx.globalAlpha = clamp(intensity * 0.55 * glowMult, 0, 1);
          ctx.drawImage(sprites.waterMist, pA.x - tipMistR, pA.y - tipMistR, tipMistR * 2, tipMistR * 2);
          ctx.drawImage(sprites.waterMist, pB.x - tipMistR, pB.y - tipMistR, tipMistR * 2, tipMistR * 2);
          ctx.restore();
        }

        // 2. Local coordinate frame centered between fingertips #8 and #12
        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(angle);
        ctx.globalAlpha = clamp(intensity, 0, 1);

        if (spreadRatio < ORB_SPREAD_THRESHOLD) {
          // Compact wobbling liquid orb
          const orbR = Math.max(17 * scale, d * 0.5 + 13 * scale) * (0.55 + 0.45 * intensity);
          const orbPts = [];
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const wobble =
              1 + 0.09 * Math.sin(a * 3 - waveT * 5.8) + 0.06 * Math.cos(a * 5 + waveT * 4.2);
            orbPts.push({ x: Math.cos(a) * orbR * wobble, y: Math.sin(a) * orbR * wobble });
          }

          const orbGrad = ctx.createRadialGradient(
            -orbR * 0.28,
            -orbR * 0.32,
            orbR * 0.1,
            0,
            0,
            orbR * 1.15
          );
          orbGrad.addColorStop(0.0, `rgba(${pal.core}, 0.92)`);
          orbGrad.addColorStop(0.38, `rgba(${pal.primary}, 0.78)`);
          orbGrad.addColorStop(0.78, `rgba(${pal.secondary}, 0.72)`);
          orbGrad.addColorStop(1.0, `rgba(${pal.secondary}, 0.42)`);
          traceSmoothClosedLoop(ctx, orbPts);
          ctx.fillStyle = orbGrad;
          ctx.fill();

          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.strokeStyle = `rgba(${pal.primary}, ${clamp(0.55 * glowMult, 0, 1)})`;
          ctx.lineWidth = 3.2 * scale;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(0, 0, orbR * 0.56, waveT * 2.8, waveT * 2.8 + Math.PI * 1.15);
          ctx.stroke();
          ctx.restore();

          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 2.6 * scale;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(-orbR * 0.08, -orbR * 0.08, orbR * 0.66, -Math.PI * 0.85, -Math.PI * 0.25);
          ctx.stroke();

          ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
          ctx.beginPath();
          ctx.ellipse(-orbR * 0.34, -orbR * 0.34, 3.2 * scale, 2.0 * scale, -0.55, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Dynamic wavy tapering liquid bridge between fingertips
          const halfD = d * 0.5;
          const segs = Math.max(8, q.waterSegments);
          const waistPinch = clamp(1 - Math.max(0, spreadRatio - 1.05) * 0.42, 0.24, 1.0);
          const baseThick = 16.5 * scale * (0.55 + 0.45 * intensity);
          const waveAmp = clamp(d * 0.085, 4 * scale, 16 * scale) * (0.6 + 0.4 * waistPinch);
          const freqBoost = 1 + clamp((spreadRatio - 1) * 0.35, 0, 0.8);

          const buildRibbon = (thickMult, phaseShift, ampMult) => {
            const topPts = [];
            const botPts = [];
            for (let i = 0; i <= segs; i++) {
              const u = i / segs;
              const x = lerp(-halfD, halfD, u);
              const env = Math.sin(u * Math.PI);
              const endBulge = Math.pow(1 - env, 1.55) * 0.88;
              const midBody = env * waistPinch;
              const halfW =
                baseThick *
                thickMult *
                (0.42 + endBulge * 0.65 + midBody * 0.72) *
                (1 + 0.14 * Math.sin(u * 9.5 * freqBoost - waveT * 6.8 + phaseShift));

              const centerY =
                env *
                waveAmp *
                ampMult *
                (Math.sin(u * 6.2 * freqBoost - waveT * 6.6 + phaseShift) * 0.68 +
                  Math.sin(u * 11.4 * freqBoost + waveT * 4.9 - phaseShift) * 0.32);

              const topRipple = Math.sin(u * 13.0 - waveT * 8.2 + phaseShift) * 2.2 * scale * env;
              const botRipple = Math.cos(u * 12.0 + waveT * 7.4 - phaseShift) * 2.2 * scale * env;

              topPts.push({ x, y: centerY - halfW + topRipple });
              botPts.push({ x, y: centerY + halfW + botRipple });
            }

            const capR = baseThick * thickMult * 0.56;
            const loop = [
              { x: -halfD - capR * 0.55, y: 0 },
              ...topPts,
              { x: halfD + capR * 0.55, y: 0 },
              ...botPts.reverse(),
            ];
            return { loop, topPts };
          };

          const outerRibbon = buildRibbon(1.14, 0.0, 1.0);
          const deepGrad = ctx.createLinearGradient(0, -baseThick * 1.4, 0, baseThick * 1.4);
          deepGrad.addColorStop(0.0, `rgba(${pal.glow}, 0.66)`);
          deepGrad.addColorStop(0.5, `rgba(${pal.secondary}, 0.74)`);
          deepGrad.addColorStop(1.0, `rgba(${pal.secondary}, 0.54)`);
          traceSmoothClosedLoop(ctx, outerRibbon.loop);
          ctx.fillStyle = deepGrad;
          ctx.fill();

          const midRibbon = buildRibbon(0.84, 0.9, 1.15);
          const cyanGrad = ctx.createLinearGradient(-halfD, -baseThick, halfD, baseThick);
          cyanGrad.addColorStop(0.0, `rgba(${pal.primary}, 0.78)`);
          cyanGrad.addColorStop(0.5, `rgba(${pal.glow}, 0.7)`);
          cyanGrad.addColorStop(1.0, `rgba(${pal.primary}, 0.78)`);
          traceSmoothClosedLoop(ctx, midRibbon.loop);
          ctx.fillStyle = cyanGrad;
          ctx.fill();

          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const coreRibbon = buildRibbon(0.46, 2.1, 0.9);
          traceSmoothClosedLoop(ctx, coreRibbon.loop);
          ctx.fillStyle = `rgba(${pal.core}, ${clamp(0.56 * glowMult, 0, 0.95)})`;
          ctx.fill();
          ctx.restore();

          // Rounded water anchor bulbs clinging to both fingertips
          const bulbR = baseThick * 0.86;
          for (const endX of [-halfD, halfD]) {
            const bulbGrad = ctx.createRadialGradient(
              endX - bulbR * 0.25,
              -bulbR * 0.3,
              bulbR * 0.1,
              endX,
              0,
              bulbR
            );
            bulbGrad.addColorStop(0.0, `rgba(${pal.core}, 0.9)`);
            bulbGrad.addColorStop(0.45, `rgba(${pal.primary}, 0.76)`);
            bulbGrad.addColorStop(1.0, `rgba(${pal.secondary}, 0.16)`);
            ctx.fillStyle = bulbGrad;
            ctx.beginPath();
            ctx.arc(endX, 0, bulbR, 0, Math.PI * 2);
            ctx.fill();
          }

          // Glossy specular ridge + traveling white shimmer beads
          const specMain = midRibbon.topPts.map((pt, idx) => {
            const u = idx / segs;
            return { x: pt.x, y: pt.y + 3.2 * scale + Math.sin(u * 8 - waveT * 7.5) * 1.1 * scale };
          });

          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          traceSmoothOpenCurve(ctx, specMain);
          ctx.strokeStyle = `rgba(${pal.core}, 0.55)`;
          ctx.lineWidth = Math.max(2.6, 4.2 * scale * waistPinch);
          ctx.stroke();

          traceSmoothOpenCurve(ctx, specMain);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
          ctx.lineWidth = Math.max(1.3, 2.0 * scale * waistPinch);
          ctx.stroke();

          for (let g = 0; g < 3; g++) {
            const gu = ((waveT * (0.48 + g * 0.16) + g * 0.33) % 0.84) + 0.08;
            const idx = clamp(Math.floor(gu * segs), 1, segs - 1);
            const gp = specMain[idx];
            ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
            ctx.beginPath();
            ctx.ellipse(gp.x, gp.y, 6.5 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 3. Orbiting water beads
        const orbitRadius = Math.max(22 * scale, 18 * scale + Math.sin(waveT * 2) * 3 * scale);
        for (let i = 0; i < orbitals.length; i++) {
          const o = orbitals[i];
          let ox;
          let oy;
          if (spreadRatio < ORB_SPREAD_THRESHOLD) {
            const r = orbitRadius * (0.85 + 0.32 * Math.sin(o.orbitPhase * 1.4));
            ox = Math.cos(o.orbitPhase) * r;
            oy = Math.sin(o.orbitPhase) * r * 0.85;
          } else {
            const env = Math.sin(o.u * Math.PI);
            ox = lerp(-d * 0.5, d * 0.5, o.u);
            const lane = o.laneOffset * (14 + 14 * env) * scale;
            oy = lane + Math.sin(o.u * 7.5 - waveT * 5.8 + o.orbitPhase) * 8 * scale * env;
          }
          const r = o.size * scale * (0.65 + 0.35 * intensity);
          if (sprites.waterGlowDot) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = clamp(intensity * 0.72 * glowMult, 0, 1);
            ctx.drawImage(sprites.waterGlowDot, ox - r * 2.2, oy - r * 2.2, r * 4.4, r * 4.4);
            ctx.restore();
          }

          ctx.fillStyle = `rgba(${pal.primary}, 0.85)`;
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
          ctx.beginPath();
          ctx.arc(ox - r * 0.3, oy - r * 0.32, Math.max(0.9, r * 0.38), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      // 4. Gravity drips & velocity-stretched splash droplets
      for (let i = 0; i < drops.length; i++) {
        const dr = drops[i];
        const t = dr.age / dr.life;
        const alpha = Math.pow(1 - t, 1.15);
        const r = dr.size * (1 - t * 0.35);
        const velAngle = Math.atan2(dr.vy, dr.vx);
        const stretch = clamp(1 + Math.hypot(dr.vx, dr.vy) / (460 * scale), 1, 2.2);

        ctx.save();
        ctx.translate(dr.x, dr.y);
        ctx.rotate(velAngle);
        ctx.globalAlpha = clamp(alpha * 0.9, 0, 1);
        ctx.fillStyle = dr.isSplash ? `rgba(${pal.primary}, 0.88)` : `rgba(${pal.glow}, 0.84)`;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * stretch, r * 0.84, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
        ctx.beginPath();
        ctx.arc(-r * 0.2, -r * 0.24, Math.max(0.9, r * 0.34), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    },
  };
}
