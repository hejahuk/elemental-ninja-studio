/**
 * Two-Hand Elemental Fusions & Shadow Clone POOF! Combo VFX Module
 *
 * Handles:
 *   - Fire + Wind      -> Inferno Tornado (towering amber-orange funnel vortex + rising ember spirals)
 *   - Water + Lightning -> Electrified Storm Sphere (crackling cyan-violet storm orb + rain mist + arcs)
 *   - Water + Wind     -> Frost / Ice Mist (shimmering freezing mist + rotating procedural 6-point snowflakes)
 *   - Fire + Lightning -> Plasma Flare (white-magenta-violet plasma core + erratic high-voltage arcs)
 *   - Cross Seal       -> Shadow Clone POOF! (cartoon-anime billowing white cloud burst + crisp flash)
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap } from "./themeUtils.js";

const MAX_DT = 0.05;

const FUSION_LABELS = {
  inferno: "Inferno Tornado",
  storm: "Electrified Storm Sphere",
  frost: "Frost Ice Mist",
  plasma: "Plasma Flare",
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

function blendRgb(a, b, t) {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

const FUSION_SPRITES = {
  infernoGlow: createRadialSprite(128, [
    [0.0, "rgba(255, 244, 196, 0.86)"],
    [0.32, "rgba(255, 148, 32, 0.52)"],
    [0.68, "rgba(218, 48, 8, 0.18)"],
    [1.0, "rgba(120, 16, 0, 0)"],
  ]),
  stormGlow: createRadialSprite(128, [
    [0.0, "rgba(226, 248, 255, 0.92)"],
    [0.28, "rgba(96, 212, 255, 0.58)"],
    [0.62, "rgba(139, 92, 246, 0.28)"],
    [1.0, "rgba(49, 20, 128, 0)"],
  ]),
  frostMist: createRadialSprite(128, [
    [0.0, "rgba(235, 250, 255, 0.62)"],
    [0.42, "rgba(147, 224, 255, 0.34)"],
    [0.78, "rgba(96, 178, 242, 0.10)"],
    [1.0, "rgba(56, 118, 200, 0)"],
  ]),
  plasmaGlow: createRadialSprite(128, [
    [0.0, "rgba(255, 255, 255, 0.98)"],
    [0.26, "rgba(244, 114, 245, 0.68)"],
    [0.58, "rgba(168, 42, 255, 0.32)"],
    [1.0, "rgba(76, 12, 164, 0)"],
  ]),
};

function buildJaggedArc(x1, y1, x2, y2, depth, displace) {
  const pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  let disp = displace;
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
      const off = (Math.random() - 0.5) * 2 * disp;
      next.push({ x: mx + (-dy / len) * off, y: my + (dx / len) * off });
      next.push(b);
    }
    pts.length = 0;
    for (let i = 0; i < next.length; i++) pts.push(next[i]);
    disp *= 0.56;
  }
  return pts;
}

function drawJaggedArc(ctx, pts, outerColor, midColor, coreColor, width, alpha) {
  if (!pts || pts.length < 2) return;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  trace();
  ctx.strokeStyle = rgba(outerColor, alpha * 0.35);
  ctx.lineWidth = width * 4.0;
  ctx.stroke();

  trace();
  ctx.strokeStyle = rgba(midColor, alpha * 0.82);
  ctx.lineWidth = width * 1.75;
  ctx.stroke();

  trace();
  ctx.strokeStyle = rgba(coreColor, alpha);
  ctx.lineWidth = Math.max(0.85, width * 0.72);
  ctx.stroke();
}

/**
 * Draws a crisp procedural 6-point crystalline snowflake with secondary dendrite barbs.
 */
function drawSnowflake(ctx, x, y, radius, rot, alpha, tintRgb) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = rgba(tintRgb, 0.95);
  ctx.lineWidth = Math.max(1.0, radius * 0.11);
  ctx.lineCap = "round";

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    // Main crystal arm
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    // Outer barb V
    ctx.moveTo(0, -radius * 0.68);
    ctx.lineTo(-radius * 0.26, -radius * 0.88);
    ctx.moveTo(0, -radius * 0.68);
    ctx.lineTo(radius * 0.26, -radius * 0.88);
    // Mid barb V
    ctx.moveTo(0, -radius * 0.38);
    ctx.lineTo(-radius * 0.22, -radius * 0.56);
    ctx.moveTo(0, -radius * 0.38);
    ctx.lineTo(radius * 0.22, -radius * 0.56);
    ctx.stroke();
    ctx.restore();
  }

  // Sparkling crystal center hex dot
  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.1, radius * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createFusionComboModule() {
  const states = {
    inferno: { intensity: 0, x: 0, y: 0, scale: 1 },
    storm: { intensity: 0, x: 0, y: 0, scale: 1 },
    frost: { intensity: 0, x: 0, y: 0, scale: 1 },
    plasma: { intensity: 0, x: 0, y: 0, scale: 1 },
  };

  // Particle pools per fusion + Shadow Clone POOF
  const infernoEmbers = [];
  const stormDrops = [];
  const frostFlakes = [];
  const frostMists = [];
  const plasmaSparks = [];
  const poofClouds = [];
  const poofFlashes = [];

  let stormArcs = [];
  let plasmaArcs = [];
  let arcTimer = 0;
  let emitAcc = { inferno: 0, storm: 0, frost: 0, plasma: 0 };
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function spawnInfernoEmber(st, maxCount) {
    if (maxCount <= 0) return;
    while (infernoEmbers.length >= maxCount) infernoEmbers.shift();
    infernoEmbers.push({
      angle: randRange(0, Math.PI * 2),
      height: randRange(-18, 20) * st.scale,
      riseSpeed: randRange(125, 240) * st.scale,
      angSpeed: randRange(5.5, 10.5),
      baseRadius: randRange(18, 34) * st.scale,
      size: randRange(3.2, 8.5) * st.scale,
      isFlame: Math.random() < 0.45,
      age: 0,
      life: randRange(0.55, 1.15),
    });
  }

  function spawnStormDrop(st, maxCount) {
    if (maxCount <= 0) return;
    while (stormDrops.length >= maxCount) stormDrops.shift();
    stormDrops.push({
      angle: randRange(0, Math.PI * 2),
      radius: randRange(42, 94) * st.scale,
      speed: randRange(4.8, 9.2) * (Math.random() < 0.5 ? 1 : -1),
      tiltY: randRange(0.45, 0.9),
      size: randRange(2.4, 5.2) * st.scale,
      age: 0,
      life: randRange(0.42, 0.9),
    });
  }

  function spawnFrostParticle(st, maxFlakes, maxMists) {
    if (maxFlakes > 0) {
      while (frostFlakes.length >= maxFlakes) frostFlakes.shift();
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(28, 92) * st.scale;
      frostFlakes.push({
        x: st.x + randRange(-44, 44) * st.scale,
        y: st.y + randRange(-36, 36) * st.scale,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - randRange(8, 28) * st.scale,
        radius: randRange(6, 15) * st.scale,
        rot: randRange(0, Math.PI * 2),
        vRot: randRange(-2.6, 2.6),
        age: 0,
        life: randRange(0.95, 1.85),
        twinkle: randRange(6, 14),
      });
    }
    if (maxMists > 0 && Math.random() < 0.55) {
      while (frostMists.length >= maxMists) frostMists.shift();
      frostMists.push({
        x: st.x + randRange(-42, 42) * st.scale,
        y: st.y + randRange(-32, 32) * st.scale,
        vx: randRange(-32, 32) * st.scale,
        vy: randRange(-26, 22) * st.scale,
        r: randRange(30, 56) * st.scale,
        grow: randRange(26, 48) * st.scale,
        age: 0,
        life: randRange(0.75, 1.4),
      });
    }
  }

  function spawnPlasmaSpark(st, maxCount) {
    if (maxCount <= 0) return;
    while (plasmaSparks.length >= maxCount) plasmaSparks.shift();
    const ang = randRange(0, Math.PI * 2);
    const spd = randRange(130, 340) * st.scale;
    plasmaSparks.push({
      x: st.x + Math.cos(ang) * randRange(8, 28) * st.scale,
      y: st.y + Math.sin(ang) * randRange(8, 28) * st.scale,
      px: st.x,
      py: st.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: randRange(2.8, 6.2) * st.scale,
      age: 0,
      life: randRange(0.22, 0.52),
    });
  }

  function triggerShadowClonePoof(x, y, scale = 1) {
    const s = clamp(scale || 1, 0.55, 2.6);

    // Crisp anime center white flash + radial speed burst
    while (poofFlashes.length >= 6) poofFlashes.shift();
    poofFlashes.push({
      x,
      y,
      scale: s,
      age: 0,
      life: 0.34,
    });

    // Dramatic multi-lobed cartoon-anime billowing white cloud burst!
    const ringCount = 14;
    const maxClouds = 42;
    for (let i = 0; i < ringCount; i++) {
      while (poofClouds.length >= maxClouds) poofClouds.shift();
      const baseAng = (i / ringCount) * Math.PI * 2 + randRange(-0.18, 0.18);
      const isOuter = i < 10;
      const spd = (isOuter ? randRange(165, 340) : randRange(25, 105)) * s;
      poofClouds.push({
        x: x + Math.cos(baseAng) * randRange(4, 22) * s,
        y: y + Math.sin(baseAng) * randRange(4, 22) * s,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd - randRange(12, 42) * s,
        r: (isOuter ? randRange(28, 48) : randRange(36, 58)) * s,
        grow: randRange(38, 72) * s,
        age: 0,
        life: randRange(0.72, 1.25),
        shadeOffset: randRange(-0.2, 0.2),
      });
    }
  }

  function rebuildFusionArcs(scaleBoost = 1) {
    stormArcs = [];
    if (states.storm.intensity > 0.05) {
      const st = states.storm;
      const sc = st.scale * scaleBoost;
      const orbR = 54 * sc;
      for (let i = 0; i < 6; i++) {
        const a1 = randRange(0, Math.PI * 2);
        const isExternal = i < 3;
        const r1 = isExternal ? orbR * 0.65 : orbR * 0.15;
        const a2 = isExternal ? a1 + randRange(-0.55, 0.55) : a1 + randRange(1.4, 3.2);
        const r2 = isExternal ? orbR * randRange(1.35, 1.95) : orbR * 0.92;
        stormArcs.push({
          pts: buildJaggedArc(
            st.x + Math.cos(a1) * r1,
            st.y + Math.sin(a1) * r1,
            st.x + Math.cos(a2) * r2,
            st.y + Math.sin(a2) * r2,
            3,
            16 * sc
          ),
          width: randRange(1.3, 2.4) * sc,
        });
      }
    }

    plasmaArcs = [];
    if (states.plasma.intensity > 0.05) {
      const st = states.plasma;
      const sc = st.scale * scaleBoost;
      const coreR = 46 * sc;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + randRange(-0.3, 0.3);
        const reach = coreR * randRange(1.5, 2.55);
        plasmaArcs.push({
          pts: buildJaggedArc(
            st.x + Math.cos(a) * coreR * 0.22,
            st.y + Math.sin(a) * coreR * 0.22,
            st.x + Math.cos(a + randRange(-0.35, 0.35)) * reach,
            st.y + Math.sin(a + randRange(-0.35, 0.35)) * reach,
            3,
            22 * sc
          ),
          width: randRange(1.5, 2.8) * sc,
        });
      }
    }
  }

  return {
    triggerShadowClonePoof,

    getActiveFusion() {
      let bestKey = null;
      let bestVal = 0.15;
      for (const key of ["inferno", "storm", "frost", "plasma"]) {
        if (states[key].intensity > bestVal) {
          bestVal = states[key].intensity;
          bestKey = key;
        }
      }
      if (!bestKey) return null;
      const st = states[bestKey];
      return {
        id: bestKey,
        label: FUSION_LABELS[bestKey],
        strength: st.intensity,
        x: st.x,
        y: st.y,
        scale: st.scale,
      };
    },

    hasLiveVisuals() {
      return (
        states.inferno.intensity > 0.01 ||
        states.storm.intensity > 0.01 ||
        states.frost.intensity > 0.01 ||
        states.plasma.intensity > 0.01 ||
        infernoEmbers.length > 0 ||
        stormDrops.length > 0 ||
        frostFlakes.length > 0 ||
        frostMists.length > 0 ||
        plasmaSparks.length > 0 ||
        poofClouds.length > 0 ||
        poofFlashes.length > 0
      );
    },

    reset() {
      for (const key of ["inferno", "storm", "frost", "plasma"]) {
        states[key].intensity = 0;
        emitAcc[key] = 0;
      }
      infernoEmbers.length = 0;
      stormDrops.length = 0;
      frostFlakes.length = 0;
      frostMists.length = 0;
      plasmaSparks.length = 0;
      poofClouds.length = 0;
      poofFlashes.length = 0;
      stormArcs = [];
      plasmaArcs = [];
      arcTimer = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    update(rawDt, time, combos = null, quality = QUALITY_PRESETS.medium, meta = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(meta, meta && meta.theme, lastVoiceBoost, lastBuilder);
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const baseParticles = q.comboMaxParticles ?? q.fusionMaxParticles ?? q.steamMaxPuffs ?? 48;
      const maxParticles = scaleParticleCap(baseParticles, mods.densityMult, 14, 180);
      const maxFlakes = Math.max(12, Math.round(maxParticles * 0.72));

      // Smoothly update each fusion's intensity and midpoint
      for (const key of ["inferno", "storm", "frost", "plasma"]) {
        const data = combos && combos[key] ? combos[key] : null;
        const st = states[key];
        const target = data ? clamp(data.strength ?? 1, 0, 1) : 0;
        st.intensity = lerp(st.intensity, target, 1 - Math.exp(-(target > 0 ? 8.5 : 4.2) * dt));
        if (st.intensity < 0.005 && target === 0) st.intensity = 0;
        if (data) {
          st.x = data.x;
          st.y = data.y;
          st.scale = clamp(data.scale || 1, 0.55, 2.2);
        }
      }

      // Auto-trigger Shadow Clone POOF if `combos.shadowCloneBurst` is present
      const burst = combos && (combos.shadowCloneBurst || (combos.shadowClone && combos.shadowClone.triggered ? combos.shadowClone : null));
      if (burst && typeof burst.x === "number" && typeof burst.y === "number") {
        triggerShadowClonePoof(burst.x, burst.y, (burst.scale || 1) * mods.scaleBoost);
      }

      // Regenerate jagged storm/plasma arcs at ~26 Hz (scaled by swirlScale)
      arcTimer -= dt * mods.swirlMult;
      if (arcTimer <= 0) {
        rebuildFusionArcs(mods.scaleBoost);
        arcTimer = 0.038;
      }

      // Emit fusion particles
      if (states.inferno.intensity > 0.08) {
        emitAcc.inferno += 44 * states.inferno.intensity * mods.densityMult * dt;
        let c = Math.min(Math.floor(emitAcc.inferno), maxParticles);
        emitAcc.inferno = Math.max(0, emitAcc.inferno - Math.floor(emitAcc.inferno));
        while (c-- > 0) spawnInfernoEmber(states.inferno, maxParticles);
      }

      if (states.storm.intensity > 0.08) {
        emitAcc.storm += 38 * states.storm.intensity * mods.densityMult * dt;
        let c = Math.min(Math.floor(emitAcc.storm), maxParticles);
        emitAcc.storm = Math.max(0, emitAcc.storm - Math.floor(emitAcc.storm));
        while (c-- > 0) spawnStormDrop(states.storm, maxParticles);
      }

      if (states.frost.intensity > 0.08) {
        emitAcc.frost += 24 * states.frost.intensity * mods.densityMult * dt;
        let c = Math.min(Math.floor(emitAcc.frost), maxFlakes);
        emitAcc.frost = Math.max(0, emitAcc.frost - Math.floor(emitAcc.frost));
        while (c-- > 0) spawnFrostParticle(states.frost, maxFlakes, Math.round(maxParticles * 0.6));
      }

      if (states.plasma.intensity > 0.08) {
        emitAcc.plasma += 48 * states.plasma.intensity * mods.densityMult * dt;
        let c = Math.min(Math.floor(emitAcc.plasma), maxParticles);
        emitAcc.plasma = Math.max(0, emitAcc.plasma - Math.floor(emitAcc.plasma));
        while (c-- > 0) spawnPlasmaSpark(states.plasma, maxParticles);
      }

      // Step Inferno Tornado embers
      for (let i = infernoEmbers.length - 1; i >= 0; i--) {
        const e = infernoEmbers[i];
        e.age += dt;
        if (e.age >= e.life) {
          infernoEmbers.splice(i, 1);
          continue;
        }
        e.height += e.riseSpeed * mods.gravityMult * dt;
        e.angle += e.angSpeed * mods.swirlMult * dt;
      }

      // Step Storm Sphere orbiting droplets
      for (let i = stormDrops.length - 1; i >= 0; i--) {
        const d = stormDrops[i];
        d.age += dt;
        if (d.age >= d.life) {
          stormDrops.splice(i, 1);
          continue;
        }
        d.angle += d.speed * mods.swirlMult * dt;
      }

      // Step Frost snowflakes & mist
      const flakeGrav = (mods.gravityMult - 1) * 44;
      for (let i = frostFlakes.length - 1; i >= 0; i--) {
        const fl = frostFlakes[i];
        fl.age += dt;
        if (fl.age >= fl.life) {
          frostFlakes.splice(i, 1);
          continue;
        }
        fl.vy += flakeGrav * dt;
        fl.vx *= Math.exp(-1.1 * dt);
        fl.vy *= Math.exp(-0.9 * dt);
        fl.x += (fl.vx + Math.sin(time * 3.5 * mods.swirlMult + fl.rot) * 18) * dt;
        fl.y += fl.vy * dt;
        fl.rot += fl.vRot * mods.swirlMult * dt;
      }
      for (let i = frostMists.length - 1; i >= 0; i--) {
        const m = frostMists[i];
        m.age += dt;
        if (m.age >= m.life) {
          frostMists.splice(i, 1);
          continue;
        }
        m.r += m.grow * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }

      // Step Plasma sparks
      for (let i = plasmaSparks.length - 1; i >= 0; i--) {
        const s = plasmaSparks[i];
        s.age += dt;
        if (s.age >= s.life) {
          plasmaSparks.splice(i, 1);
          continue;
        }
        s.px = s.x;
        s.py = s.y;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-3.2 * dt);
        s.vy *= Math.exp(-3.2 * dt);
      }

      // Step Shadow Clone POOF clouds & flash
      for (let i = poofClouds.length - 1; i >= 0; i--) {
        const c = poofClouds[i];
        c.age += dt;
        if (c.age >= c.life) {
          poofClouds.splice(i, 1);
          continue;
        }
        c.r += c.grow * dt;
        c.vx *= Math.exp(-3.4 * dt);
        c.vy *= Math.exp(-3.4 * dt);
        c.x += c.vx * dt;
        c.y += c.vy * dt;
      }
      for (let i = poofFlashes.length - 1; i >= 0; i--) {
        const f = poofFlashes[i];
        f.age += dt;
        if (f.age >= f.life) {
          poofFlashes.splice(i, 1);
        }
      }
    },

    draw(ctx, time, theme = null, meta = null) {
      if (!this.hasLiveVisuals()) return;

      const mods = resolveEffectModifiers(meta, theme, lastVoiceBoost, lastBuilder);
      if (theme && theme._builder) lastBuilder = theme._builder;
      const glowMult = mods.glowMult;
      const swirlMult = mods.swirlMult;
      const scaleBoost = mods.scaleBoost;

      const fireTint = theme && theme.fire ? parseRgb(theme.fire.primary || theme.fire.mid, [255, 148, 32]) : [255, 148, 32];
      const windTint = theme && theme.wind ? parseRgb(theme.wind.primary || theme.wind.mid, [110, 245, 198]) : [110, 245, 198];
      const lightTint = theme && theme.lightning ? parseRgb(theme.lightning.primary || theme.lightning.mid, [96, 212, 255]) : [96, 212, 255];
      const fistTint = theme && theme.fist ? parseRgb(theme.fist.primary || theme.fist.mid, [244, 72, 232]) : [244, 72, 232];
      const isHueShifted = Boolean(theme && theme._hueShifted);

      ctx.save();

      // ======================================================================
      // 1. INFERNO TORNADO (Fire + Wind)
      // ======================================================================
      if (states.inferno.intensity > 0.01 || infernoEmbers.length > 0) {
        const st = states.inferno;
        const inten = st.intensity;
        const sc = st.scale * scaleBoost;
        const infernoWarm = blendRgb([255, 154, 28], fireTint, isHueShifted ? 0.85 : 0.35);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        if (inten > 0.01) {
          // Towering amber-orange glow column
          if (FUSION_SPRITES.infernoGlow) {
            const gR = 128 * sc * (0.65 + 0.35 * inten) * clamp(0.7 + 0.3 * glowMult, 0.6, 1.7);
            ctx.globalAlpha = clamp(inten * 0.72 * glowMult, 0, 1);
            ctx.drawImage(FUSION_SPRITES.infernoGlow, st.x - gR, st.y - gR * 1.45, gR * 2, gR * 2.4);
          }

          // Stacked swirling funnel rings (narrow base -> flaring top)
          const layers = 11;
          const funnelH = 195 * sc * (0.65 + 0.35 * inten);
          for (let i = 0; i < layers; i++) {
            const u = i / (layers - 1);
            const y = st.y + 38 * sc - u * funnelH;
            const sway = Math.sin(time * 6.5 * swirlMult - u * 4.2) * (8 + u * 16) * sc;
            const rx = lerp(22, 86, Math.pow(u, 1.15)) * sc * (0.7 + 0.3 * inten);
            const ry = rx * 0.34;
            const rotStart = time * (9.5 - u * 2.5) * swirlMult + u * 5.2;

            ctx.strokeStyle = rgba(infernoWarm, clamp(inten * lerp(0.82, 0.38, u) * glowMult, 0, 1));
            ctx.lineWidth = lerp(4.8, 2.2, u) * sc;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.ellipse(st.x + sway, y, rx, ry, 0, rotStart, rotStart + Math.PI * 1.45);
            ctx.stroke();

            // Hot white-gold inner core ribbon
            ctx.strokeStyle = `rgba(255, 248, 200, ${clamp(inten * lerp(0.75, 0.28, u) * glowMult, 0, 1)})`;
            ctx.lineWidth = lerp(2.0, 0.9, u) * sc;
            ctx.beginPath();
            ctx.ellipse(st.x + sway, y, rx * 0.74, ry * 0.74, 0, rotStart + 0.4, rotStart + Math.PI * 1.15);
            ctx.stroke();
          }
        }

        // Rising helical embers & swirling flame tufts
        for (let i = 0; i < infernoEmbers.length; i++) {
          const e = infernoEmbers[i];
          const t = e.age / e.life;
          const alpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.25);
          const funnelR = e.baseRadius + e.height * 0.34;
          const ex = st.x + Math.cos(e.angle) * funnelR;
          const ey = st.y + 24 * sc - e.height;
          if (e.isFlame && FUSION_SPRITES.infernoGlow) {
            const r = e.size * 2.4 * (1 - t * 0.3);
            ctx.globalAlpha = clamp(alpha * 0.78 * glowMult, 0, 1);
            ctx.drawImage(FUSION_SPRITES.infernoGlow, ex - r, ey - r, r * 2, r * 2);
          } else {
            ctx.fillStyle = t < 0.4 ? `rgba(255, 248, 198, ${alpha})` : rgba(infernoWarm, alpha);
            ctx.beginPath();
            ctx.arc(ex, ey, Math.max(1.2, e.size * (1 - t * 0.45)), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // ======================================================================
      // 2. ELECTRIFIED STORM SPHERE (Water + Lightning)
      // ======================================================================
      if (states.storm.intensity > 0.01 || stormDrops.length > 0) {
        const st = states.storm;
        const inten = st.intensity;
        const sc = st.scale * scaleBoost;
        const stormCyan = blendRgb([82, 224, 255], lightTint, isHueShifted ? 0.85 : 0.4);
        const stormViolet = blendRgb([148, 86, 255], fistTint, isHueShifted ? 0.75 : 0.25);

        ctx.save();
        if (inten > 0.01) {
          const pulse = 1 + 0.07 * Math.sin(time * 22 * swirlMult);
          const orbR = 54 * sc * pulse * (0.55 + 0.45 * inten);

          // Outer storm halo
          if (FUSION_SPRITES.stormGlow) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const gR = orbR * 2.45 * clamp(0.7 + 0.3 * glowMult, 0.6, 1.7);
            ctx.globalAlpha = clamp(inten * 0.82 * glowMult, 0, 1);
            ctx.drawImage(FUSION_SPRITES.stormGlow, st.x - gR, st.y - gR, gR * 2, gR * 2);
            ctx.restore();
          }

          // Turbulent dark-indigo & cyan-violet storm core orb
          const orbGrad = ctx.createRadialGradient(
            st.x - orbR * 0.2,
            st.y - orbR * 0.2,
            orbR * 0.1,
            st.x,
            st.y,
            orbR
          );
          orbGrad.addColorStop(0.0, `rgba(232, 250, 255, ${0.9 * inten})`);
          orbGrad.addColorStop(0.38, rgba(stormCyan, 0.72 * inten));
          orbGrad.addColorStop(0.75, rgba(stormViolet, 0.62 * inten));
          orbGrad.addColorStop(1.0, `rgba(28, 18, 76, ${0.15 * inten})`);
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(st.x, st.y, orbR, 0, Math.PI * 2);
          ctx.fill();

          // Orbiting jagged internal & external lightning arcs
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < stormArcs.length; i++) {
            drawJaggedArc(
              ctx,
              stormArcs[i].pts,
              stormViolet,
              stormCyan,
              [245, 253, 255],
              stormArcs[i].width,
              clamp(inten * 0.92 * glowMult, 0, 1)
            );
          }
          ctx.restore();
        }

        // Orbiting rain mist droplets whipping around the sphere
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < stormDrops.length; i++) {
          const d = stormDrops[i];
          const t = d.age / d.life;
          const alpha = Math.pow(1 - t, 1.15) * clamp(inten + 0.25, 0, 1);
          const dx = st.x + Math.cos(d.angle) * d.radius * scaleBoost;
          const dy = st.y + Math.sin(d.angle) * d.radius * d.tiltY * scaleBoost;
          ctx.fillStyle = rgba(stormCyan, alpha * 0.9);
          ctx.beginPath();
          ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        ctx.restore();
      }

      // ======================================================================
      // 3. FROST / ICE MIST (Water + Wind)
      // ======================================================================
      if (states.frost.intensity > 0.01 || frostFlakes.length > 0 || frostMists.length > 0) {
        const st = states.frost;
        const inten = st.intensity;
        const frostTint = blendRgb([186, 240, 255], windTint, isHueShifted ? 0.75 : 0.22);

        ctx.save();
        if (inten > 0.01 && FUSION_SPRITES.frostMist) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const mistR = 115 * st.scale * scaleBoost * (0.65 + 0.35 * inten) * clamp(0.7 + 0.3 * glowMult, 0.6, 1.7);
          ctx.globalAlpha = clamp(inten * 0.78 * glowMult, 0, 1);
          ctx.drawImage(FUSION_SPRITES.frostMist, st.x - mistR, st.y - mistR, mistR * 2, mistR * 2);
          ctx.restore();
        }

        // Shimmering freezing mist clouds
        if (FUSION_SPRITES.frostMist) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          for (let i = 0; i < frostMists.length; i++) {
            const m = frostMists[i];
            const t = m.age / m.life;
            const alpha = t < 0.2 ? t / 0.2 : Math.pow(1 - (t - 0.2) / 0.8, 1.25);
            ctx.globalAlpha = clamp(alpha * 0.62 * glowMult, 0, 1);
            ctx.drawImage(FUSION_SPRITES.frostMist, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
          }
          ctx.restore();
        }

        // Crisp rotating procedural 6-point crystalline snowflakes
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < frostFlakes.length; i++) {
          const fl = frostFlakes[i];
          const t = fl.age / fl.life;
          const twinkle = 0.78 + 0.22 * Math.sin(time * fl.twinkle + fl.rot);
          const alpha = (t < 0.16 ? t / 0.16 : Math.pow(1 - (t - 0.16) / 0.84, 1.15)) * twinkle;
          drawSnowflake(ctx, fl.x, fl.y, fl.radius * scaleBoost, fl.rot, clamp(alpha * 0.95 * glowMult, 0, 1), frostTint);
        }
        ctx.restore();
        ctx.restore();
      }

      // ======================================================================
      // 4. PLASMA FLARE (Fire + Lightning)
      // ======================================================================
      if (states.plasma.intensity > 0.01 || plasmaSparks.length > 0) {
        const st = states.plasma;
        const inten = st.intensity;
        const sc = st.scale * scaleBoost;
        const magenta = blendRgb([244, 72, 232], fistTint, isHueShifted ? 0.85 : 0.25);
        const violet = blendRgb([156, 48, 255], lightTint, isHueShifted ? 0.75 : 0.2);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        if (inten > 0.01) {
          const pulse = 1 + 0.1 * Math.sin(time * 32 * swirlMult) + 0.06 * Math.cos(time * 51 * swirlMult);
          const coreR = 46 * sc * pulse * (0.55 + 0.45 * inten);

          if (FUSION_SPRITES.plasmaGlow) {
            const gR = coreR * 2.8 * clamp(0.7 + 0.3 * glowMult, 0.6, 1.7);
            ctx.globalAlpha = clamp(inten * 0.92 * glowMult, 0, 1);
            ctx.drawImage(FUSION_SPRITES.plasmaGlow, st.x - gR, st.y - gR, gR * 2, gR * 2);
          }

          // Glowing anamorphic plasma flare cross rays
          ctx.save();
          ctx.translate(st.x, st.y);
          ctx.rotate(time * 2.4 * swirlMult);
          const rayLen = coreR * 2.8;
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 4;
            const len = k % 2 === 0 ? rayLen : rayLen * 0.65;
            const grad = ctx.createLinearGradient(
              -Math.cos(a) * len,
              -Math.sin(a) * len,
              Math.cos(a) * len,
              Math.sin(a) * len
            );
            grad.addColorStop(0.0, rgba(violet, 0));
            grad.addColorStop(0.35, rgba(magenta, clamp(inten * 0.72 * glowMult, 0, 1)));
            grad.addColorStop(0.5, `rgba(255, 255, 255, ${clamp(inten * 0.96 * glowMult, 0, 1)})`);
            grad.addColorStop(0.65, rgba(magenta, clamp(inten * 0.72 * glowMult, 0, 1)));
            grad.addColorStop(1.0, rgba(violet, 0));
            ctx.strokeStyle = grad;
            ctx.lineWidth = (k % 2 === 0 ? 3.8 : 2.2) * sc;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(-Math.cos(a) * len, -Math.sin(a) * len);
            ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
            ctx.stroke();
          }
          ctx.restore();

          // Erratic high-voltage magenta-white plasma arcs
          for (let i = 0; i < plasmaArcs.length; i++) {
            drawJaggedArc(
              ctx,
              plasmaArcs[i].pts,
              violet,
              magenta,
              [255, 255, 255],
              plasmaArcs[i].width,
              clamp(inten * 0.95 * glowMult, 0, 1)
            );
          }

          // Intense white plasma core
          ctx.fillStyle = `rgba(255, 252, 255, ${inten * 0.96})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, coreR * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        // Plasma sparks
        ctx.lineCap = "round";
        for (let i = 0; i < plasmaSparks.length; i++) {
          const s = plasmaSparks[i];
          const t = s.age / s.life;
          const alpha = Math.pow(1 - t, 1.15);
          ctx.strokeStyle = t < 0.45 ? `rgba(255, 255, 255, ${alpha})` : rgba(magenta, alpha);
          ctx.lineWidth = Math.max(1.1, s.size * 0.48);
          ctx.beginPath();
          ctx.moveTo(s.px, s.py);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }

        ctx.restore();
      }

      // ======================================================================
      // 5. SHADOW CLONE POOF! (Cartoon-Anime Billowing White Cloud Burst)
      // ======================================================================
      if (poofClouds.length > 0 || poofFlashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "source-over";

        // Pass A: Soft dark-slate anime contour shading behind clouds
        for (let i = 0; i < poofClouds.length; i++) {
          const c = poofClouds[i];
          const t = c.age / c.life;
          const alpha = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.35);
          ctx.globalAlpha = clamp(alpha * 0.72, 0, 1);
          ctx.fillStyle = "#5b6478";
          ctx.beginPath();
          ctx.arc(c.x + c.r * 0.08, c.y + c.r * 0.11, c.r * 1.04, 0, Math.PI * 2);
          ctx.fill();
        }

        // Pass B: Bright billowing anime cream-white cloud bodies with subtle lower shade
        for (let i = 0; i < poofClouds.length; i++) {
          const c = poofClouds[i];
          const t = c.age / c.life;
          const alpha = t < 0.1 ? t / 0.1 : Math.pow(1 - (t - 0.1) / 0.9, 1.25);
          const grad = ctx.createRadialGradient(
            c.x - c.r * 0.25,
            c.y - c.r * 0.28,
            c.r * 0.1,
            c.x,
            c.y,
            c.r
          );
          grad.addColorStop(0.0, "#ffffff");
          grad.addColorStop(0.68, "#f1f5f9");
          grad.addColorStop(1.0, "#cbd5e1");

          ctx.globalAlpha = clamp(alpha * 0.96, 0, 1);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
          ctx.fill();

          // Crisp thin anime ink contour on outer edge
          ctx.strokeStyle = `rgba(51, 65, 85, ${alpha * 0.45})`;
          ctx.lineWidth = Math.max(1.2, c.r * 0.055);
          ctx.stroke();
        }

        // Pass C: Brief crisp white center flash + radial anime poof bursts
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < poofFlashes.length; i++) {
          const f = poofFlashes[i];
          const t = f.age / f.life;
          const alpha = Math.pow(1 - t, 1.8);
          const flashR = lerp(32, 165, t) * f.scale;

          const flGrad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, flashR);
          flGrad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
          flGrad.addColorStop(0.55, `rgba(240, 248, 255, ${alpha * 0.65})`);
          flGrad.addColorStop(1.0, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = flGrad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, flashR, 0, Math.PI * 2);
          ctx.fill();

          // Crisp expanding POOF ring
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.92})`;
          ctx.lineWidth = Math.max(1.5, 5.5 * f.scale * (1 - t));
          ctx.beginPath();
          ctx.arc(f.x, f.y, flashR * 0.88, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    },
  };
}
