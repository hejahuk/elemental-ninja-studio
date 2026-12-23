/**
 * Rasengan & Giant Odama Rasengan Visual Effect (Cupped Palm Gesture)
 *
 * How it renders (using additive "lighter" blending for intense chakra glow):
 *   1. Anchors above the cupped palm center offset along the 3D palm normal (+ slight fingertip lift).
 *      When two hands merge into Odama Rasengan (`comboState.odamaTarget > 0`), smoothly expands up to ~1.8x
 *      and pulls toward the midpoint between both palms.
 *   2. Deep ambient chakra aura.
 *   3. BACK-HALF of mathematically tilted 3D elliptical orbital chakra ribbons (behind the sphere).
 *   4. Translucent chakra shell + rotating inward spiral lines.
 *   5. Intense white-hot incandescent core.
 *   6. FRONT-HALF of tilted 3D orbital chakra ribbons wrapping in front of the core with white highlights.
 *   7. Outer glowing rim, thin orbiting wind-sparks, and outward scatter streaks on fast movement or release.
 *
 * Supports optional Chakra Color Themes (`theme` from `CHAKRA_THEMES`) with cached themed sprites.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, SPRITES, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;
const MAX_SCATTER_STREAKS = 48;
const BASE_RADIUS_PX = 46;
const ODAMA_SCALE_BOOST = 0.78;

const CLASSIC_RASENGAN = {
  core: "255, 255, 255",
  primary: "104, 224, 255",
  secondary: "14, 152, 245",
  glow: "56, 205, 255",
};

const themedSpriteCache = new Map();

function resolveRasenganTheme(theme) {
  if (!theme || (theme.id === "classic" && !theme._hueShifted) || !theme.rasengan) {
    return { pal: CLASSIC_RASENGAN, sprites: SPRITES };
  }
  const r = theme.rasengan;
  const pal = {
    core: r.coreRgb || CLASSIC_RASENGAN.core,
    primary: r.primaryRgb || CLASSIC_RASENGAN.primary,
    secondary: r.secondaryRgb || CLASSIC_RASENGAN.secondary,
    glow: r.glowRgb || r.primaryRgb || CLASSIC_RASENGAN.glow,
  };
  const key = `${pal.core}|${pal.primary}|${pal.secondary}|${pal.glow}`;
  let sprites = themedSpriteCache.get(key);
  if (!sprites) {
    if (themedSpriteCache.size > 24) themedSpriteCache.clear();
    sprites = {
      rasenganAura: createRadialSprite(128, [
        [0.0, `rgba(${pal.core}, 0.94)`],
        [0.24, `rgba(${pal.primary}, 0.68)`],
        [0.54, `rgba(${pal.secondary}, 0.34)`],
        [0.82, `rgba(${pal.secondary}, 0.11)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
      rasenganCore: createRadialSprite(96, [
        [0.0, "rgba(255, 255, 255, 1.0)"],
        [0.34, `rgba(${pal.core}, 0.96)`],
        [0.64, `rgba(${pal.glow}, 0.56)`],
        [1.0, `rgba(${pal.secondary}, 0)`],
      ]),
    };
    themedSpriteCache.set(key, sprites);
  }
  return { pal, sprites };
}

export function createRasenganInstance() {
  const arcs = [];
  const sparks = [];
  const scatterStreaks = [];
  let anchor = { x: 0, y: 0, valid: false };
  let prevAnchor = { x: 0, y: 0, valid: false };
  let smoothVel = { x: 0, y: 0 };
  let lastScale = 1;
  let chargeTime = 0;
  let odamaLevel = 0; // 0 = standard Rasengan, 1 = Giant Odama Rasengan
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function ensureArcs(count) {
    const cap = Math.max(0, count);
    while (arcs.length < cap) {
      const i = arcs.length;
      arcs.push({
        tiltAngle: (i / Math.max(1, cap)) * Math.PI + randRange(-0.22, 0.22),
        eccentricity: randRange(0.26, 0.62),
        radiusMult: randRange(0.76, 1.06),
        phase: randRange(0, Math.PI * 2),
        speed: randRange(6.2, 11.8) * (i % 2 === 0 ? 1 : -1),
        arcSpan: randRange(1.15, 2.25),
        width: randRange(1.6, 3.4),
        hueShift: randRange(0, 1),
      });
    }
    if (arcs.length > cap) arcs.length = cap;
  }

  function ensureSparks(count) {
    const cap = Math.max(0, count);
    while (sparks.length < cap) {
      sparks.push({
        angle: randRange(0, Math.PI * 2),
        tilt: randRange(-0.9, 0.9),
        orbitR: randRange(0.95, 1.58),
        speed: randRange(4.5, 9.5) * (Math.random() < 0.5 ? 1 : -1),
        length: randRange(8, 22),
        alpha: randRange(0.45, 0.95),
      });
    }
    if (sparks.length > cap) sparks.length = cap;
  }

  function computeAnchor(slot) {
    if (!slot || !slot.active || !slot.points) {
      return anchor.valid ? { x: anchor.x, y: anchor.y } : null;
    }
    const midTip = slot.points[12];
    let dirX = midTip.x - slot.palmCenter.x;
    let dirY = midTip.y - slot.palmCenter.y;
    const dLen = Math.hypot(dirX, dirY) || 1;
    dirX /= dLen;
    dirY /= dLen;

    const normalOffset = slot.palmScale * 0.34;
    return {
      x: slot.palmCenter.x + slot.palmNormal.x * normalOffset + dirX * slot.palmScale * 0.1,
      y:
        slot.palmCenter.y +
        slot.palmNormal.y * normalOffset +
        dirY * slot.palmScale * 0.1 -
        slot.palmScale * 0.08,
    };
  }

  function spawnWindScatter(count, scale, maxStreaks = MAX_SCATTER_STREAKS) {
    if (!anchor.valid || maxStreaks <= 0) return;
    const cap = Math.min(MAX_SCATTER_STREAKS * 2, maxStreaks);
    for (let i = 0; i < count; i++) {
      while (scatterStreaks.length >= cap) scatterStreaks.shift();
      const a = randRange(0, Math.PI * 2);
      const spd = randRange(140, 360) * scale;
      scatterStreaks.push({
        x: anchor.x + Math.cos(a) * randRange(12, 34) * scale,
        y: anchor.y + Math.sin(a) * randRange(12, 34) * scale,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        len: randRange(12, 28) * scale,
        age: 0,
        life: randRange(0.24, 0.52),
      });
    }
  }

  function drawOrbitalArcHalf(ctx, cx, cy, baseR, arc, time, spinMult, isFront, intensity, scale, pal) {
    const rx = baseR * arc.radiusMult;
    const ry = rx * arc.eccentricity;
    const startA = arc.phase + time * arc.speed * spinMult;
    const segments = 14;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(arc.tiltAngle + Math.sin(time * 1.4 + arc.phase) * 0.16);
    ctx.lineCap = "round";

    let drawing = false;
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const theta = startA + u * arc.arcSpan;
      const sinT = Math.sin(theta);
      const matchSide = isFront ? sinT >= -0.05 : sinT <= 0.05;
      const x = Math.cos(theta) * rx;
      const y = sinT * ry;

      if (matchSide) {
        if (!drawing) {
          ctx.moveTo(x, y);
          drawing = true;
        } else {
          ctx.lineTo(x, y);
        }
      } else if (drawing) {
        drawing = false;
      }
    }

    const alpha = clamp((isFront ? 0.88 : 0.42) * intensity, 0, 1);
    ctx.strokeStyle = isFront
      ? arc.hueShift > 0.45
        ? `rgba(${pal.core}, ${alpha})`
        : `rgba(${pal.primary}, ${alpha})`
      : `rgba(${pal.secondary}, ${alpha})`;
    ctx.lineWidth = arc.width * scale * (isFront ? 1.25 : 0.9) * (1 + odamaLevel * 0.35);
    ctx.stroke();

    if (isFront) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.72})`;
      ctx.lineWidth = Math.max(0.9, arc.width * scale * 0.44);
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    getAnchor() {
      return anchor.valid
        ? { x: anchor.x, y: anchor.y, scale: lastScale, odama: odamaLevel }
        : null;
    },

    reset() {
      scatterStreaks.length = 0;
      anchor.valid = false;
      prevAnchor.valid = false;
      smoothVel.x = 0;
      smoothVel.y = 0;
      chargeTime = 0;
      odamaLevel = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    hasLiveVisuals(intensity) {
      return intensity > 0.005 || scatterStreaks.length > 0;
    },

    onActivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      const pos = computeAnchor(slot);
      if (pos) {
        anchor = { x: pos.x, y: pos.y, valid: true };
        prevAnchor = { x: pos.x, y: pos.y, valid: true };
        lastScale = (slot && slot.scaleFactor) || 1;
      }
      chargeTime = 0;
      ensureArcs(q.rasenganArcs);
      ensureSparks(q.rasenganSparks);
      spawnWindScatter(10, lastScale, q.rasenganSparks);
    },

    onDeactivate(slot, quality = QUALITY_PRESETS.medium) {
      const q = quality || QUALITY_PRESETS.medium;
      spawnWindScatter(18, lastScale * (1 + odamaLevel * 0.4), q.rasenganSparks);
    },

    update(rawDt, time, slot, intensity, isActive, quality = QUALITY_PRESETS.medium, comboState = null, theme = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(
        comboState,
        theme || (comboState && comboState.theme),
        lastVoiceBoost,
        lastBuilder
      );
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const targetArcs = scaleParticleCap(q.rasenganArcs, mods.densityMult, 3, 20);
      const targetSparks = scaleParticleCap(q.rasenganSparks, mods.densityMult, 8, 92);
      const scatterCap = scaleParticleCap(Math.max(16, q.rasenganSparks), mods.densityMult, 12, 96);

      ensureArcs(targetArcs);
      ensureSparks(targetSparks);
      if (scatterStreaks.length > scatterCap) {
        scatterStreaks.splice(0, scatterStreaks.length - scatterCap);
      }

      const targetOdama = comboState && comboState.odamaTarget ? comboState.odamaTarget : 0;
      odamaLevel = lerp(odamaLevel, targetOdama, 1 - Math.exp(-6.5 * dt));

      let pos = computeAnchor(slot);
      if (pos && comboState && comboState.overrideCenter && odamaLevel > 0.02) {
        pos = {
          x: lerp(pos.x, comboState.overrideCenter.x, odamaLevel * 0.65),
          y: lerp(pos.y, comboState.overrideCenter.y, odamaLevel * 0.65),
        };
      }

      if (pos) {
        if (prevAnchor.valid && dt > 0.0001) {
          const rawVx = (pos.x - prevAnchor.x) / dt;
          const rawVy = (pos.y - prevAnchor.y) / dt;
          const a = 1 - Math.exp(-12 * dt);
          smoothVel.x = lerp(smoothVel.x, clamp(rawVx, -1600, 1600), a);
          smoothVel.y = lerp(smoothVel.y, clamp(rawVy, -1600, 1600), a);
        }
        prevAnchor = { x: pos.x, y: pos.y, valid: true };
        anchor = { x: pos.x, y: pos.y, valid: true };
        if (slot && slot.active) lastScale = slot.scaleFactor || 1;
      }

      if (isActive) {
        chargeTime += dt;
      }

      const speed = Math.hypot(smoothVel.x, smoothVel.y);
      const spinBoost =
        (1 + odamaLevel * 0.85 + clamp(speed / (520 * lastScale), 0, 0.9)) * mods.swirlMult;

      for (let i = 0; i < sparks.length; i++) {
        sparks[i].angle += sparks[i].speed * spinBoost * dt;
      }

      if (isActive && intensity > 0.35 && (speed > 280 * lastScale || odamaLevel > 0.45 || mods.voiceBoost > 0.25)) {
        if (Math.random() < (0.35 + odamaLevel * 0.45 + mods.voiceBoost * 0.3) * mods.densityMult) {
          spawnWindScatter(1, lastScale * mods.scaleBoost * (1 + odamaLevel * 0.5), scatterCap);
        }
      }

      const gravityBias = (mods.gravityMult - 1) * 110 * lastScale;
      for (let i = scatterStreaks.length - 1; i >= 0; i--) {
        const st = scatterStreaks[i];
        st.age += dt;
        if (st.age >= st.life) {
          scatterStreaks.splice(i, 1);
          continue;
        }
        st.vy += gravityBias * dt;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.vx *= Math.exp(-3.2 * dt);
        st.vy *= Math.exp(-3.2 * dt);
      }
    },

    draw(ctx, time, slot, intensity, quality = QUALITY_PRESETS.medium, theme = null, meta = null) {
      if (!anchor.valid && scatterStreaks.length === 0) return;

      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const { pal, sprites } = resolveRasenganTheme(theme);
      const scale = lastScale * mods.scaleBoost;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const ax = anchor.x;
      const ay = anchor.y;

      const chargeEase = 1 - Math.exp(-chargeTime * 7.5);
      const sizeMult =
        (0.35 + 0.65 * chargeEase) * (0.45 + 0.55 * intensity) * (1 + odamaLevel * ODAMA_SCALE_BOOST);
      const pulse =
        1 + 0.055 * Math.sin(time * (13 + odamaLevel * 6) * swirlMult) + 0.03 * Math.cos(time * 21 * swirlMult);
      const baseR = BASE_RADIUS_PX * scale * sizeMult * pulse;
      const spinMult = (1 + odamaLevel * 0.85) * swirlMult;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      if (intensity > 0.01 && anchor.valid) {
        // 1. Ambient chakra aura
        if (sprites.rasenganAura) {
          const auraR = baseR * (2.35 + odamaLevel * 0.42) * clamp(0.68 + 0.32 * glowMult, 0.55, 1.8);
          ctx.globalAlpha = clamp(intensity * (0.72 + odamaLevel * 0.25) * glowMult, 0, 1);
          ctx.drawImage(sprites.rasenganAura, ax - auraR, ay - auraR, auraR * 2, auraR * 2);
        }

        // 2. BACK-HALF of tilted 3D orbital chakra arcs
        for (let i = 0; i < arcs.length; i++) {
          drawOrbitalArcHalf(ctx, ax, ay, baseR, arcs[i], time, spinMult, false, intensity, scale, pal);
        }

        // 3. Translucent swirling sphere shell
        const sphereGrad = ctx.createRadialGradient(
          ax - baseR * 0.18,
          ay - baseR * 0.18,
          baseR * 0.08,
          ax,
          ay,
          baseR
        );
        sphereGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.95)");
        sphereGrad.addColorStop(0.32, `rgba(${pal.core}, 0.82)`);
        sphereGrad.addColorStop(0.68, `rgba(${pal.glow}, 0.48)`);
        sphereGrad.addColorStop(0.92, `rgba(${pal.secondary}, 0.28)`);
        sphereGrad.addColorStop(1.0, `rgba(${pal.secondary}, 0)`);

        ctx.globalAlpha = clamp(intensity * 0.92 * clamp(glowMult * 0.5 + 0.5, 0.6, 1.25), 0, 1);
        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(ax, ay, baseR, 0, Math.PI * 2);
        ctx.fill();

        // Spiral inward chakra swirl lines rotating inside the sphere
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(time * (6.2 + odamaLevel * 4.5) * swirlMult);
        ctx.lineCap = "round";
        const swirls = Math.max(1, q.rasenganSwirls);
        for (let s = 0; s < swirls; s++) {
          const offsetA = (s / swirls) * Math.PI * 2;
          ctx.beginPath();
          for (let k = 0; k <= 18; k++) {
            const u = k / 18;
            const r = baseR * (0.14 + u * 0.8);
            const a = offsetA + u * 2.9;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = `rgba(${pal.primary}, ${clamp(0.46 * intensity * glowMult, 0, 1)})`;
          ctx.lineWidth = (1.8 + odamaLevel * 0.9) * scale;
          ctx.stroke();
        }
        ctx.restore();

        // 4. Intense incandescent pulsing core
        if (sprites.rasenganCore) {
          const coreR = baseR * (0.64 + odamaLevel * 0.14) * clamp(0.75 + 0.25 * glowMult, 0.65, 1.45);
          ctx.globalAlpha = clamp(intensity * (0.98 + odamaLevel * 0.2) * clamp(glowMult * 0.6 + 0.4, 0.6, 1.25), 0, 1);
          ctx.drawImage(sprites.rasenganCore, ax - coreR, ay - coreR, coreR * 2, coreR * 2);
        }

        // 5. FRONT-HALF of tilted 3D orbital chakra arcs wrapping in front of core
        for (let i = 0; i < arcs.length; i++) {
          drawOrbitalArcHalf(ctx, ax, ay, baseR, arcs[i], time, spinMult, true, intensity, scale, pal);
        }

        // Crisp glowing outer energy rim
        ctx.strokeStyle = `rgba(${pal.primary}, ${clamp(0.52 * intensity * glowMult, 0, 1)})`;
        ctx.lineWidth = (1.6 + odamaLevel * 1.1) * scale;
        ctx.beginPath();
        ctx.arc(ax, ay, baseR * 0.97, 0, Math.PI * 2);
        ctx.stroke();

        // 6. Sharp thin orbiting wind-sparks around the sphere
        const velDragX = clamp(-smoothVel.x * 0.025, -24 * scale, 24 * scale);
        const velDragY = clamp(-smoothVel.y * 0.025, -24 * scale, 24 * scale);
        ctx.lineCap = "round";
        for (let i = 0; i < sparks.length; i++) {
          const sp = sparks[i];
          const r = baseR * sp.orbitR;
          const x1 = ax + Math.cos(sp.angle) * r + velDragX * 0.4;
          const y1 =
            ay + Math.sin(sp.angle) * r * (0.72 + Math.cos(sp.tilt) * 0.28) + velDragY * 0.4;
          const tx = -Math.sin(sp.angle);
          const ty = Math.cos(sp.angle) * (0.72 + Math.cos(sp.tilt) * 0.28);
          const segLen = sp.length * scale * (0.75 + odamaLevel * 0.65);

          ctx.strokeStyle = `rgba(${pal.core}, ${clamp(sp.alpha * intensity * 0.85 * glowMult, 0, 1)})`;
          ctx.lineWidth = Math.max(1.1, 1.5 * scale);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x1 - tx * segLen, y1 - ty * segLen);
          ctx.stroke();
        }
      }

      // 7. Outward flaring / release wind-scatter streaks
      ctx.lineCap = "round";
      for (let i = 0; i < scatterStreaks.length; i++) {
        const st = scatterStreaks[i];
        const t = st.age / st.life;
        const alpha = Math.pow(1 - t, 1.25);
        const spd = Math.hypot(st.vx, st.vy) || 1;
        const dx = (st.vx / spd) * st.len;
        const dy = (st.vy / spd) * st.len;
        ctx.strokeStyle = `rgba(${pal.primary}, ${clamp(alpha * 0.88 * glowMult, 0, 1)})`;
        ctx.lineWidth = Math.max(1.2, 2.0 * scale * (1 - t * 0.4));
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - dx, st.y - dy);
        ctx.stroke();
      }

      ctx.restore();
    },
  };
}
