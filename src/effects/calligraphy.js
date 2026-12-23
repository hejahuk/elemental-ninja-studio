/**
 * ============================================================================
 * PINCH-TO-DRAW "CHAKRA CALLIGRAPHY" VFX MODULE
 * ----------------------------------------------------------------------------
 * Lets users pinch Thumb (#4) + Index (#8) in mid-air to paint luminous neon
 * chakra runes across the canvas, then ignite & shatter all runes into a
 * dazzling storm of rising embers & sparks (via open-palm flick, `X` key, or
 * Voice Command `"ignite"`).
 *
 * Performance & quality guarantees:
 *   - Smooths pinch brush points and skips redundant < 3.5px samples.
 *   - Enforces strict caps (`MAX_STROKES = 12`, `MAX_TOTAL_POINTS = 600`).
 *   - 3-pass additive neon rune rendering (outer glow + vibrant body + hot
 *     white center) with tapered calligraphic ends + floating micro-sparks.
 * ============================================================================
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;
const MAX_STROKES = 12;
const MAX_TOTAL_POINTS = 600;
const MIN_POINT_DIST = 3.5;

const DEFAULT_RUNE_PAL = {
  core: "255, 252, 255",
  primary: "139, 92, 246",
  glow: "56, 225, 255",
  ember: "255, 178, 56",
};

const emberSpriteCache = new Map();

function resolveCalligraphyPalette(theme) {
  if (!theme) {
    return DEFAULT_RUNE_PAL;
  }
  const f = theme.fire || {};
  const r = theme.rasengan || {};
  const fi = theme.fist || {};
  return {
    core: r.coreRgb || fi.coreRgb || DEFAULT_RUNE_PAL.core,
    primary: fi.primaryRgb || r.primaryRgb || DEFAULT_RUNE_PAL.primary,
    glow: r.glowRgb || r.primaryRgb || fi.glowRgb || DEFAULT_RUNE_PAL.glow,
    ember: f.primaryRgb || fi.primaryRgb || DEFAULT_RUNE_PAL.ember,
  };
}

function getEmberSprites(pal) {
  const key = `${pal.core}|${pal.primary}|${pal.glow}|${pal.ember}`;
  let entry = emberSpriteCache.get(key);
  if (!entry) {
    if (emberSpriteCache.size > 20) emberSpriteCache.clear();
    entry = {
      spark: createRadialSprite(32, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.36, `rgba(${pal.glow}, 0.88)`],
        [0.75, `rgba(${pal.primary}, 0.28)`],
        [1.0, `rgba(${pal.primary}, 0)`],
      ]),
      ember: createRadialSprite(48, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.34, `rgba(${pal.ember}, 0.92)`],
        [0.74, `rgba(${pal.primary}, 0.34)`],
        [1.0, `rgba(${pal.primary}, 0)`],
      ]),
      nib: createRadialSprite(64, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.35, `rgba(${pal.glow}, 0.82)`],
        [0.75, `rgba(${pal.primary}, 0.25)`],
        [1.0, `rgba(${pal.primary}, 0)`],
      ]),
    };
    emberSpriteCache.set(key, entry);
  }
  return entry;
}

export function createCalligraphyModule() {
  const strokes = [];
  const fadingStrokes = [];
  const embers = [];
  const microSparks = [];
  const shatterFlashes = [];
  const activeBySlot = new Map(); // slotIndex -> { stroke, smoothX, smoothY }

  let totalPoints = 0;
  let sparkAcc = 0;

  function recomputePointCount() {
    let n = 0;
    for (let i = 0; i < strokes.length; i++) {
      n += strokes[i].points.length;
    }
    totalPoints = n;
  }

  function enforceCaps() {
    while (strokes.length > MAX_STROKES) {
      const removed = strokes.shift();
      if (removed) {
        totalPoints = Math.max(0, totalPoints - removed.points.length);
        for (const [k, rec] of activeBySlot.entries()) {
          if (rec.stroke === removed) activeBySlot.delete(k);
        }
      }
    }

    while (totalPoints > MAX_TOTAL_POINTS && strokes.length > 0) {
      const oldest = strokes[0];
      if (oldest.points.length <= 2 || strokes.length > 1) {
        const removed = strokes.shift();
        totalPoints = Math.max(0, totalPoints - removed.points.length);
        for (const [k, rec] of activeBySlot.entries()) {
          if (rec.stroke === removed) activeBySlot.delete(k);
        }
      } else {
        // Single giant stroke: shift oldest points from its tail
        oldest.points.shift();
        totalPoints = Math.max(0, totalPoints - 1);
      }
    }
  }

  function spawnMicroSpark(x, y, maxSparks) {
    if (maxSparks <= 0) return;
    while (microSparks.length >= maxSparks) microSparks.shift();
    const ang = randRange(0, Math.PI * 2);
    const spd = randRange(12, 48);
    microSparks.push({
      x: x + randRange(-5, 5),
      y: y + randRange(-5, 5),
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - randRange(18, 52),
      size: randRange(2.0, 4.8),
      age: 0,
      life: randRange(0.45, 0.95),
      seed: randRange(0, Math.PI * 2),
    });
  }

  function drawRuneStroke(ctx, stroke, time, pal, glowMult, extraAlpha = 1.0) {
    const pts = stroke.points;
    if (!pts || pts.length === 0) return;

    const pulse = 0.88 + 0.12 * Math.sin(time * 5.2 + stroke.seed);
    const baseAlpha = clamp(extraAlpha * pulse, 0, 1);
    if (baseAlpha <= 0.01) return;

    if (pts.length === 1) {
      const p = pts[0];
      const r = 7 * clamp(glowMult, 0.6, 1.6);
      ctx.fillStyle = `rgba(${pal.glow}, ${baseAlpha * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${pal.core}, ${baseAlpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Draw tapered calligraphic segments with smooth quadratic midpoints
    const segCount = pts.length - 1;
    const renderPass = (colorStr, widthMult, alphaVal) => {
      ctx.strokeStyle = colorStr;
      ctx.globalAlpha = clamp(alphaVal, 0, 1);

      for (let i = 0; i < segCount; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const prev = i > 0 ? pts[i - 1] : p0;
        const next = i + 2 < pts.length ? pts[i + 2] : p1;

        const m0x = i === 0 ? p0.x : (prev.x + p0.x) * 0.5;
        const m0y = i === 0 ? p0.y : (prev.y + p0.y) * 0.5;
        const m1x = i === segCount - 1 ? p1.x : (p0.x + p1.x) * 0.5;
        const m1y = i === segCount - 1 ? p1.y : (p0.y + p1.y) * 0.5;

        const u = (i + 0.5) / segCount;
        // Graceful calligraphic taper at both ends + subtle pressure width
        const startTaper = clamp(u / 0.14, 0.25, 1);
        const endTaper = clamp((1 - u) / 0.14, 0.25, 1);
        const taper = Math.min(startTaper, endTaper);
        const w = Math.max(0.9, p1.width * taper * widthMult);

        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(m0x, m0y);
        ctx.quadraticCurveTo(p0.x, p0.y, m1x, m1y);
        if (i === segCount - 1) {
          ctx.lineTo(next.x, next.y);
        }
        ctx.stroke();
      }
    };

    // Pass 1: Wide outer additive chakra aura
    renderPass(`rgba(${pal.glow}, 0.34)`, 3.4 * clamp(glowMult * 0.65 + 0.35, 0.6, 1.7), baseAlpha * clamp(glowMult, 0.5, 1.4));
    // Pass 2: Vibrant inner neon rune body
    renderPass(`rgba(${pal.primary}, 0.86)`, 1.65, baseAlpha * 0.94);
    // Pass 3: White-hot calligraphic core filament
    renderPass(`rgba(${pal.core}, 0.98)`, 0.62, baseAlpha);
  }

  return {
    getStrokeCount() {
      return strokes.length;
    },

    clear() {
      for (let i = 0; i < strokes.length; i++) {
        fadingStrokes.push({
          ...strokes[i],
          fadeAge: 0,
          fadeLife: 0.34,
        });
      }
      strokes.length = 0;
      activeBySlot.clear();
      totalPoints = 0;
    },

    reset() {
      strokes.length = 0;
      fadingStrokes.length = 0;
      embers.length = 0;
      microSparks.length = 0;
      shatterFlashes.length = 0;
      activeBySlot.clear();
      totalPoints = 0;
      sparkAcc = 0;
    },

    igniteAndShatter(originX = null, originY = null, theme = null, quality = QUALITY_PRESETS.medium) {
      if (strokes.length === 0) return false;

      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(null, theme);
      const baseMaxEmbers = Math.max(90, (q.fireMaxFlames || 84) * 2 + (q.fireMaxSparks || 56));
      const maxEmbers = scaleParticleCap(baseMaxEmbers, mods.densityMult, 60, 280);

      // Compute centroid fallback if origin not specified
      let sumX = 0;
      let sumY = 0;
      let ptTotal = 0;
      for (let i = 0; i < strokes.length; i++) {
        const pts = strokes[i].points;
        for (let j = 0; j < pts.length; j++) {
          sumX += pts[j].x;
          sumY += pts[j].y;
          ptTotal++;
        }
      }
      const ox = typeof originX === "number" && Number.isFinite(originX) ? originX : ptTotal > 0 ? sumX / ptTotal : 640;
      const oy = typeof originY === "number" && Number.isFinite(originY) ? originY : ptTotal > 0 ? sumY / ptTotal : 360;

      // Sample densely along every stroke so all runes erupt into glittering embers
      const targetSpawn = clamp(Math.round(ptTotal * 1.45), 36, maxEmbers);
      const step = Math.max(1, ptTotal / Math.max(1, targetSpawn));
      let cursor = 0;

      for (let s = 0; s < strokes.length; s++) {
        const pts = strokes[s].points;
        for (let j = 0; j < pts.length; j++) {
          cursor += 1;
          if (cursor < step && j !== 0 && j !== pts.length - 1) continue;
          cursor -= step;

          const p = pts[j];
          const dx = p.x - ox;
          const dy = p.y - oy;
          const dist = Math.hypot(dx, dy) || 1;
          const outSpd = randRange(120, 360);
          const randAng = randRange(0, Math.PI * 2);
          const randSpd = randRange(50, 190);

          while (embers.length >= maxEmbers) embers.shift();
          embers.push({
            x: p.x + randRange(-4, 4),
            y: p.y + randRange(-4, 4),
            px: p.x,
            py: p.y,
            vx: (dx / dist) * outSpd + Math.cos(randAng) * randSpd,
            vy: (dy / dist) * outSpd + Math.sin(randAng) * randSpd - randRange(75, 195),
            size: randRange(3.2, 8.6),
            age: 0,
            life: randRange(0.55, 1.38),
            seed: randRange(0, Math.PI * 2),
            twinkle: randRange(10, 22),
            isHot: Math.random() < 0.45,
          });
        }
      }

      // Dramatic shatter shock ring centered at ignition point
      while (shatterFlashes.length >= 4) shatterFlashes.shift();
      shatterFlashes.push({
        x: ox,
        y: oy,
        age: 0,
        life: 0.44,
        maxR: 220,
      });

      strokes.length = 0;
      activeBySlot.clear();
      totalPoints = 0;
      return true;
    },

    update(rawDt, time, slots = [], enabled = true, quality = QUALITY_PRESETS.medium, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(null, theme);
      const maxMicroSparks = scaleParticleCap(q.fireMaxSparks || 48, mods.densityMult, 16, 120);

      // 1. Track per-slot pinch strokes
      const slotList = Array.isArray(slots) ? slots : [];
      const seenSlots = new Set();

      for (let i = 0; i < slotList.length; i++) {
        const slot = slotList[i];
        const key = slot && typeof slot.index === "number" ? slot.index : i;
        seenSlots.add(key);

        const isPinching = Boolean(
          enabled &&
            slot &&
            slot.active &&
            slot.isPinching &&
            slot.pinchPoint &&
            typeof slot.pinchPoint.x === "number" &&
            typeof slot.pinchPoint.y === "number"
        );

        if (isPinching) {
          const px = slot.pinchPoint.x;
          const py = slot.pinchPoint.y;
          let rec = activeBySlot.get(key);

          if (!rec) {
            const newStroke = {
              points: [{ x: px, y: py, width: 6.2 }],
              createdAt: time,
              seed: randRange(0, Math.PI * 2),
              slotIndex: key,
            };
            strokes.push(newStroke);
            totalPoints += 1;
            enforceCaps();
            rec = { stroke: newStroke, smoothX: px, smoothY: py };
            activeBySlot.set(key, rec);
          } else {
            // Smooth brush motion for silky calligraphy curves
            const smoothA = 1 - Math.exp(-28 * dt);
            rec.smoothX = lerp(rec.smoothX, px, smoothA);
            rec.smoothY = lerp(rec.smoothY, py, smoothA);

            const pts = rec.stroke.points;
            const last = pts[pts.length - 1];
            const dist = Math.hypot(rec.smoothX - last.x, rec.smoothY - last.y);

            if (dist >= MIN_POINT_DIST) {
              const speed = dist / dt;
              // Calligraphic width: slower strokes are thicker, fast flicks taper sleekly
              const targetW = clamp(lerp(8.2, 3.2, clamp(speed / 900, 0, 1)), 2.8, 9.0);
              const prevW = last.width || 6.0;
              pts.push({
                x: rec.smoothX,
                y: rec.smoothY,
                width: lerp(prevW, targetW, 0.45),
              });
              totalPoints += 1;
              enforceCaps();

              // Emit subtle brush-tip sparks while drawing
              if (Math.random() < 0.45 * mods.densityMult) {
                spawnMicroSpark(rec.smoothX, rec.smoothY, maxMicroSparks);
              }
            }
          }
        } else if (activeBySlot.has(key)) {
          activeBySlot.delete(key);
        }
      }

      // Close out any slot no longer present
      for (const k of Array.from(activeBySlot.keys())) {
        if (!seenSlots.has(k)) activeBySlot.delete(k);
      }

      // 2. Ambient floating micro-sparks drifting lazily off existing rune paths
      if (strokes.length > 0 && totalPoints > 0) {
        sparkAcc += (12 + Math.min(26, totalPoints * 0.08)) * mods.densityMult * dt;
        let sCount = Math.min(Math.floor(sparkAcc), 5);
        sparkAcc = Math.max(0, sparkAcc - Math.floor(sparkAcc));
        while (sCount-- > 0) {
          const st = strokes[Math.floor(Math.random() * strokes.length)];
          if (st && st.points.length > 0) {
            const pt = st.points[Math.floor(Math.random() * st.points.length)];
            spawnMicroSpark(pt.x, pt.y, maxMicroSparks);
          }
        }
      }

      // 3. Step fading cleared strokes
      for (let i = fadingStrokes.length - 1; i >= 0; i--) {
        const fs = fadingStrokes[i];
        fs.fadeAge += dt;
        if (fs.fadeAge >= fs.fadeLife) {
          fadingStrokes.splice(i, 1);
        }
      }

      // 4. Step ambient micro-sparks
      for (let i = microSparks.length - 1; i >= 0; i--) {
        const ms = microSparks[i];
        ms.age += dt;
        if (ms.age >= ms.life) {
          microSparks.splice(i, 1);
          continue;
        }
        ms.vy -= 26 * mods.gravityMult * dt;
        ms.vx *= Math.exp(-1.8 * dt);
        ms.x += (ms.vx + Math.sin(time * 7.5 * mods.swirlMult + ms.seed) * 20) * dt;
        ms.y += ms.vy * dt;
      }

      // 5. Step ignited shattering embers
      for (let i = embers.length - 1; i >= 0; i--) {
        const e = embers[i];
        e.age += dt;
        if (e.age >= e.life) {
          embers.splice(i, 1);
          continue;
        }
        e.px = e.x;
        e.py = e.y;
        e.vy -= 115 * mods.gravityMult * dt;
        e.vx *= Math.exp(-2.1 * dt);
        e.vy *= Math.exp(-1.2 * dt);
        const curl = Math.sin(time * 11 * mods.swirlMult + e.seed) * 44;
        e.x += (e.vx + curl) * dt;
        e.y += e.vy * dt;
      }

      // 6. Step shatter flash waves
      for (let i = shatterFlashes.length - 1; i >= 0; i--) {
        const sf = shatterFlashes[i];
        sf.age += dt;
        if (sf.age >= sf.life) {
          shatterFlashes.splice(i, 1);
        }
      }

      if (strokes.length === 0 && totalPoints !== 0) {
        recomputePointCount();
      }
    },

    draw(ctx, time = 0, theme = null) {
      if (
        strokes.length === 0 &&
        fadingStrokes.length === 0 &&
        embers.length === 0 &&
        microSparks.length === 0 &&
        shatterFlashes.length === 0
      ) {
        return;
      }

      const mods = resolveEffectModifiers(null, theme);
      const pal = resolveCalligraphyPalette(theme);
      const sprites = getEmberSprites(pal);
      const glowMult = mods.glowMult;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 1. Fading cleared strokes
      for (let i = 0; i < fadingStrokes.length; i++) {
        const fs = fadingStrokes[i];
        const alpha = Math.pow(1 - clamp(fs.fadeAge / fs.fadeLife, 0, 1), 1.4);
        drawRuneStroke(ctx, fs, time, pal, glowMult, alpha);
      }

      // 2. Live luminous tapered neon rune strokes
      for (let i = 0; i < strokes.length; i++) {
        drawRuneStroke(ctx, strokes[i], time, pal, glowMult, 1.0);
      }

      // 3. Active pinch brush nib glow
      for (const rec of activeBySlot.values()) {
        const r = (16 + 3.5 * Math.sin(time * 18)) * clamp(glowMult * 0.65 + 0.35, 0.7, 1.6);
        if (sprites.nib) {
          ctx.globalAlpha = 0.95;
          ctx.drawImage(sprites.nib, rec.smoothX - r, rec.smoothY - r, r * 2, r * 2);
        } else {
          ctx.fillStyle = `rgba(${pal.core}, 0.92)`;
          ctx.beginPath();
          ctx.arc(rec.smoothX, rec.smoothY, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Floating micro-sparks along the rune paths
      for (let i = 0; i < microSparks.length; i++) {
        const ms = microSparks[i];
        const t = ms.age / ms.life;
        const alpha = (t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.25)) * 0.85;
        const r = ms.size * (1 - t * 0.45);
        if (sprites.spark) {
          ctx.globalAlpha = clamp(alpha * glowMult, 0, 1);
          ctx.drawImage(sprites.spark, ms.x - r * 1.8, ms.y - r * 1.8, r * 3.6, r * 3.6);
        } else {
          ctx.fillStyle = `rgba(${pal.glow}, ${clamp(alpha, 0, 1)})`;
          ctx.beginPath();
          ctx.arc(ms.x, ms.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Shatter shockwave rings on `igniteAndShatter()`
      for (let i = 0; i < shatterFlashes.length; i++) {
        const sf = shatterFlashes[i];
        const t = clamp(sf.age / sf.life, 0, 1);
        const alpha = Math.pow(1 - t, 1.45);
        const r = lerp(16, sf.maxR, 1 - Math.pow(1 - t, 2.2));
        ctx.globalAlpha = clamp(alpha * glowMult, 0, 1);
        ctx.strokeStyle = `rgba(${pal.core}, ${alpha})`;
        ctx.lineWidth = Math.max(1.4, 5.5 * (1 - t * 0.7));
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${pal.ember}, ${alpha * 0.65})`;
        ctx.lineWidth = Math.max(2, 11 * (1 - t * 0.65));
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, r * 0.92, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 6. Ignited shattering embers & dazzling rising sparks
      ctx.lineCap = "round";
      for (let i = 0; i < embers.length; i++) {
        const e = embers[i];
        const t = e.age / e.life;
        const twinkle = 0.72 + 0.28 * Math.sin(time * e.twinkle + e.seed);
        const alpha = Math.pow(1 - t, 1.15) * twinkle;
        const r = e.size * (1 - t * 0.5);

        const segLen = Math.hypot(e.x - e.px, e.y - e.py);
        if (segLen > 1.2) {
          ctx.globalAlpha = clamp(alpha * 0.88, 0, 1);
          ctx.strokeStyle = e.isHot ? `rgba(${pal.core}, 1)` : `rgba(${pal.ember}, 1)`;
          ctx.lineWidth = Math.max(1.1, r * 0.46);
          ctx.beginPath();
          ctx.moveTo(e.px, e.py);
          ctx.lineTo(e.x, e.y);
          ctx.stroke();
        }

        const sp = e.isHot ? sprites.ember : sprites.spark;
        if (sp) {
          ctx.globalAlpha = clamp(alpha * glowMult, 0, 1);
          ctx.drawImage(sp, e.x - r * 1.6, e.y - r * 1.6, r * 3.2, r * 3.2);
        }
      }

      ctx.restore();
    },
  };
}
