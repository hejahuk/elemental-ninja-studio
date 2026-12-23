/**
 * ============================================================================
 * BODY AURA VFX MODULE — SUSANOO RIBCAGE & TAILED-BEAST CHAKRA CLOAK
 * ----------------------------------------------------------------------------
 * Locks organically onto `faceState.torso` (`neck`, `leftShoulder`,
 * `rightShoulder`, `chestCenter`, `width`, `height`, `roll`) with graceful
 * fallback to the lower-center silhouette if face tracking drops briefly.
 *
 * Modes:
 *   - `'off'`     : Smoothly fades out active aura.
 *   - `'susanoo'` : Glowing translucent violet/crimson (or theme-shifted)
 *                   skeletal Susanoo ribcage curving around both shoulders and
 *                   torso, sternum/vertebra energy spine, surging flame aura,
 *                   and rising ghostly chakra wisps (`"lighter"` blending).
 *   - `'cloak'`   : Bubbling vivid orange-crimson Tailed-Beast Chakra Cloak
 *                   wrapping shoulders/torso with eerie dark-red inner outline,
 *                   liquid-fire energy bubbles, and 3-4 swaying translucent
 *                   chakra tails rising behind the shoulders.
 * ============================================================================
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, createRadialSprite } from "../math.js";
import { resolveEffectModifiers, scaleParticleCap, shiftRgbStrHue } from "./themeUtils.js";

const MAX_DT = 0.05;

const DEFAULT_SUSANOO_PAL = {
  core: "245, 240, 255",
  primary: "168, 85, 247",
  secondary: "124, 58, 237",
  accent: "232, 121, 249",
};

const DEFAULT_CLOAK_PAL = {
  core: "255, 236, 178",
  primary: "255, 92, 18",
  secondary: "220, 28, 24",
  darkRim: "96, 6, 12",
};

const auraSpriteCache = new Map();

function resolveAuraPalettes(theme) {
  const hue = theme && theme._builder ? theme._builder.hueShift || 0 : 0;

  let susCore = DEFAULT_SUSANOO_PAL.core;
  let susPrim = DEFAULT_SUSANOO_PAL.primary;
  let susSec = DEFAULT_SUSANOO_PAL.secondary;
  let susAcc = DEFAULT_SUSANOO_PAL.accent;

  // Harmonize Susanoo cleanly with non-classic chakra themes (e.g. Crimson Eclipse / Cyber / Golden)
  if (theme && theme.id !== "classic" && theme.fist) {
    susCore = theme.fist.coreRgb || susCore;
    susPrim = theme.fist.primaryRgb || susPrim;
    susSec = theme.fist.secondaryRgb || susSec;
    susAcc = theme.fist.glowRgb || susPrim;
  } else if (hue !== 0) {
    susCore = shiftRgbStrHue(susCore, hue);
    susPrim = shiftRgbStrHue(susPrim, hue);
    susSec = shiftRgbStrHue(susSec, hue);
    susAcc = shiftRgbStrHue(susAcc, hue);
  }

  const cloakCore = hue !== 0 ? shiftRgbStrHue(DEFAULT_CLOAK_PAL.core, hue) : DEFAULT_CLOAK_PAL.core;
  const cloakPrim = hue !== 0 ? shiftRgbStrHue(DEFAULT_CLOAK_PAL.primary, hue) : DEFAULT_CLOAK_PAL.primary;
  const cloakSec = hue !== 0 ? shiftRgbStrHue(DEFAULT_CLOAK_PAL.secondary, hue) : DEFAULT_CLOAK_PAL.secondary;
  const cloakDark = hue !== 0 ? shiftRgbStrHue(DEFAULT_CLOAK_PAL.darkRim, hue) : DEFAULT_CLOAK_PAL.darkRim;

  const key = `${susPrim}|${susSec}|${cloakPrim}|${cloakSec}`;
  let cached = auraSpriteCache.get(key);
  if (!cached) {
    if (auraSpriteCache.size > 20) auraSpriteCache.clear();
    cached = {
      susanoo: { core: susCore, primary: susPrim, secondary: susSec, accent: susAcc },
      cloak: { core: cloakCore, primary: cloakPrim, secondary: cloakSec, darkRim: cloakDark },
      susGlow: createRadialSprite(128, [
        [0.0, `rgba(${susCore}, 0.74)`],
        [0.34, `rgba(${susPrim}, 0.44)`],
        [0.7, `rgba(${susSec}, 0.16)`],
        [1.0, `rgba(${susSec}, 0)`],
      ]),
      susWisp: createRadialSprite(64, [
        [0.0, `rgba(${susCore}, 0.92)`],
        [0.42, `rgba(${susPrim}, 0.62)`],
        [0.8, `rgba(${susSec}, 0.16)`],
        [1.0, `rgba(${susSec}, 0)`],
      ]),
      cloakGlow: createRadialSprite(128, [
        [0.0, `rgba(${cloakCore}, 0.72)`],
        [0.32, `rgba(${cloakPrim}, 0.48)`],
        [0.68, `rgba(${cloakSec}, 0.2)`],
        [1.0, `rgba(${cloakDark}, 0)`],
      ]),
      cloakBubble: createRadialSprite(48, [
        [0.0, `rgba(${cloakCore}, 0.9)`],
        [0.48, `rgba(${cloakPrim}, 0.68)`],
        [0.84, `rgba(${cloakSec}, 0.24)`],
        [1.0, `rgba(${cloakDark}, 0)`],
      ]),
    };
    auraSpriteCache.set(key, cached);
  }
  return cached;
}

export function createBodyAuraModule() {
  const wisps = [];
  const bubbles = [];

  let intensity = 0;
  let activeMode = "susanoo";
  let surgeLevel = 0.55;
  let lastVoiceBoost = 0;
  let lastBuilder = null;
  let emitAcc = 0;

  let smoothTorso = {
    valid: false,
    neck: { x: 640, y: 390 },
    leftShoulder: { x: 470, y: 465 },
    rightShoulder: { x: 810, y: 465 },
    chestCenter: { x: 640, y: 560 },
    width: 340,
    height: 290,
    roll: 0,
  };

  function computeTargetTorso(faceState, bounds) {
    const w = bounds && bounds.width > 0 ? bounds.width : 1280;
    const h = bounds && bounds.height > 0 ? bounds.height : 720;

    // 1. Primary path: live `faceState.torso` from `src/face.js`
    const t = faceState && faceState.torso;
    if (t && t.valid && t.chestCenter && t.leftShoulder && t.rightShoulder && t.neck) {
      return {
        neck: { x: t.neck.x, y: t.neck.y },
        leftShoulder: { x: t.leftShoulder.x, y: t.leftShoulder.y },
        rightShoulder: { x: t.rightShoulder.x, y: t.rightShoulder.y },
        chestCenter: { x: t.chestCenter.x, y: t.chestCenter.y },
        width: clamp(t.width || Math.hypot(t.rightShoulder.x - t.leftShoulder.x, t.rightShoulder.y - t.leftShoulder.y), 140, w * 0.92),
        height: clamp(t.height || h * 0.42, 120, h * 0.72),
        roll: clamp(t.roll || 0, -0.55, 0.55),
      };
    }

    // 2. Intermediate fallback: infer torso below face eyes/mouth if face exists without torso
    if (faceState && faceState.hasFace && faceState.eyes) {
      const re = faceState.eyes.right;
      const le = faceState.eyes.left;
      if (re && re.valid && le && le.valid) {
        const eyeMidX = (re.socket.x + le.socket.x) * 0.5;
        const eyeMidY = (re.socket.y + le.socket.y) * 0.5;
        const interEye = clamp(faceState.interEyeDist || Math.hypot(le.socket.x - re.socket.x, le.socket.y - re.socket.y), 48, 260);
        const tw = clamp(interEye * 3.1, 170, w * 0.72);
        const th = clamp(interEye * 2.65, 160, h * 0.58);
        const neckY = eyeMidY + interEye * 1.38;
        const shY = neckY + interEye * 0.46;
        return {
          neck: { x: eyeMidX, y: neckY },
          leftShoulder: { x: eyeMidX - tw * 0.5, y: shY },
          rightShoulder: { x: eyeMidX + tw * 0.5, y: shY },
          chestCenter: { x: eyeMidX, y: shY + th * 0.42 },
          width: tw,
          height: th,
          roll: clamp(faceState.headRoll || 0, -0.45, 0.45),
        };
      }
    }

    // 3. Graceful Demo / missing-face fallback: lower-center silhouette
    const tw = clamp(Math.min(w, h) * 0.52, 220, 460);
    const th = clamp(h * 0.42, 190, 380);
    const cx = w * 0.5;
    const neckY = h * 0.52;
    const shY = h * 0.6;
    return {
      neck: { x: cx, y: neckY },
      leftShoulder: { x: cx - tw * 0.5, y: shY },
      rightShoulder: { x: cx + tw * 0.5, y: shY },
      chestCenter: { x: cx, y: h * 0.78 },
      width: tw,
      height: th,
      roll: 0,
    };
  }

  function spawnSusanooWisp(torso, scale, maxCount) {
    if (maxCount <= 0) return;
    while (wisps.length >= maxCount) wisps.shift();
    const u = randRange(-1.05, 1.05);
    const x = torso.chestCenter.x + u * torso.width * 0.54;
    const shoulderY = lerp(torso.leftShoulder.y, torso.rightShoulder.y, clamp((u + 1) * 0.5, 0, 1));
    const y = shoulderY + randRange(-18, torso.height * 0.65);

    wisps.push({
      x,
      y,
      vx: u * randRange(12, 42) + randRange(-24, 24),
      vy: -randRange(115, 255) * scale,
      size: randRange(16, 40) * scale,
      age: 0,
      life: randRange(0.45, 0.95),
      seed: randRange(0, Math.PI * 2),
      wobbleAmp: randRange(18, 46) * scale,
    });
  }

  function spawnCloakBubble(torso, scale, maxCount) {
    if (maxCount <= 0) return;
    while (bubbles.length >= maxCount) bubbles.shift();
    const u = randRange(-1.02, 1.02);
    const x = torso.chestCenter.x + u * torso.width * 0.52 + randRange(-14, 14) * scale;
    const baseShY = lerp(torso.leftShoulder.y, torso.rightShoulder.y, clamp((u + 1) * 0.5, 0, 1));
    const y = baseShY + randRange(-16, torso.height * 0.62);

    bubbles.push({
      x,
      y,
      vx: u * randRange(10, 38) + randRange(-20, 20),
      vy: -randRange(75, 195) * scale,
      r: randRange(5.5, 15.5) * scale,
      popAt: randRange(0.7, 0.92),
      age: 0,
      life: randRange(0.38, 0.82),
      seed: randRange(0, Math.PI * 2),
    });
  }

  return {
    getIntensity() {
      return intensity;
    },

    reset() {
      intensity = 0;
      surgeLevel = 0.55;
      lastVoiceBoost = 0;
      lastBuilder = null;
      emitAcc = 0;
      wisps.length = 0;
      bubbles.length = 0;
      smoothTorso.valid = false;
    },

    update(
      rawDt,
      time,
      faceState = null,
      mode = "off",
      jutsuIntensity = 0,
      voiceBoost = 0,
      quality = QUALITY_PRESETS.medium,
      bounds = null
    ) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const isOn = mode === "susanoo" || mode === "cloak";
      if (isOn) activeMode = mode;

      const vb = clamp(typeof voiceBoost === "number" && Number.isFinite(voiceBoost) ? voiceBoost : 0, 0, 1);
      const ji = clamp(typeof jutsuIntensity === "number" && Number.isFinite(jutsuIntensity) ? jutsuIntensity : 0, 0, 1);
      lastVoiceBoost = vb;
      const mods = resolveEffectModifiers(null, null, vb, lastBuilder);

      const targetIntensity = isOn ? clamp(0.72 + ji * 0.18 + vb * 0.28, 0.72, 1.0) : 0;
      const fadeSpeed = isOn ? 4.8 : 3.2;
      intensity = lerp(intensity, targetIntensity, 1 - Math.exp(-fadeSpeed * dt));
      if (intensity < 0.005 && !isOn) {
        intensity = 0;
      }

      const targetSurge = clamp(0.45 + ji * 0.55 + vb * 0.75, 0.35, 1.75);
      surgeLevel = lerp(surgeLevel, targetSurge, 1 - Math.exp(-8.5 * dt));

      // Smoothly track torso geometry
      const tgt = computeTargetTorso(faceState, bounds);
      if (!smoothTorso.valid) {
        smoothTorso = { valid: true, ...tgt };
      } else {
        const a = 1 - Math.exp(-12 * dt);
        smoothTorso.neck.x = lerp(smoothTorso.neck.x, tgt.neck.x, a);
        smoothTorso.neck.y = lerp(smoothTorso.neck.y, tgt.neck.y, a);
        smoothTorso.leftShoulder.x = lerp(smoothTorso.leftShoulder.x, tgt.leftShoulder.x, a);
        smoothTorso.leftShoulder.y = lerp(smoothTorso.leftShoulder.y, tgt.leftShoulder.y, a);
        smoothTorso.rightShoulder.x = lerp(smoothTorso.rightShoulder.x, tgt.rightShoulder.x, a);
        smoothTorso.rightShoulder.y = lerp(smoothTorso.rightShoulder.y, tgt.rightShoulder.y, a);
        smoothTorso.chestCenter.x = lerp(smoothTorso.chestCenter.x, tgt.chestCenter.x, a);
        smoothTorso.chestCenter.y = lerp(smoothTorso.chestCenter.y, tgt.chestCenter.y, a);
        smoothTorso.width = lerp(smoothTorso.width, tgt.width, a);
        smoothTorso.height = lerp(smoothTorso.height, tgt.height, a);
        smoothTorso.roll = lerp(smoothTorso.roll, tgt.roll, a);
      }

      const baseCap = Math.max(18, Math.round((q.fireMaxFlames || 84) * 0.65));
      const maxParticles = scaleParticleCap(baseCap, mods.densityMult, 12, 160);
      const scale = clamp(smoothTorso.width / 320, 0.65, 1.8) * mods.scaleBoost;

      if (wisps.length > maxParticles) wisps.splice(0, wisps.length - maxParticles);
      if (bubbles.length > maxParticles) bubbles.splice(0, bubbles.length - maxParticles);

      if (isOn && intensity > 0.08) {
        const rate = (activeMode === "cloak" ? 42 : 34) * (0.75 + surgeLevel * 0.65) * mods.densityMult;
        emitAcc += rate * dt;
        let count = Math.min(Math.floor(emitAcc), 10);
        emitAcc = Math.max(0, emitAcc - Math.floor(emitAcc));
        while (count-- > 0) {
          if (activeMode === "susanoo") {
            spawnSusanooWisp(smoothTorso, scale, maxParticles);
          } else {
            spawnCloakBubble(smoothTorso, scale, maxParticles);
          }
        }
      }

      // Step Susanoo wisps
      for (let i = wisps.length - 1; i >= 0; i--) {
        const w = wisps[i];
        w.age += dt;
        if (w.age >= w.life) {
          wisps.splice(i, 1);
          continue;
        }
        w.vy -= 75 * scale * mods.gravityMult * dt;
        w.vx *= Math.exp(-2.2 * dt);
        w.x += (w.vx + Math.sin(time * 9.5 * mods.swirlMult + w.seed) * w.wobbleAmp) * dt;
        w.y += w.vy * dt;
      }

      // Step Cloak bubbling chakra orbs
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.age += dt;
        if (b.age >= b.life) {
          bubbles.splice(i, 1);
          continue;
        }
        b.vy -= 52 * scale * mods.gravityMult * dt;
        b.vx *= Math.exp(-2.0 * dt);
        b.x += (b.vx + Math.cos(time * 11.5 * mods.swirlMult + b.seed) * 24 * scale) * dt;
        b.y += b.vy * dt;
      }
    },

    draw(ctx, time = 0, theme = null) {
      if (theme && theme._builder) {
        lastBuilder = theme._builder;
      }
      if (intensity <= 0.008 && wisps.length === 0 && bubbles.length === 0) return;

      const mods = resolveEffectModifiers(null, theme, lastVoiceBoost, lastBuilder);
      const palSet = resolveAuraPalettes(theme);
      const t = smoothTorso;
      const inten = clamp(intensity, 0, 1);
      const scale = clamp(t.width / 320, 0.65, 1.8) * mods.scaleBoost;
      const glowA = mods.glowMult;
      const swirl = mods.swirlMult;

      ctx.save();

      if (activeMode === "susanoo") {
        // ===================================================================
        // MODE 1: SKELETAL SUSANOO RIBCAGE & GHOSTLY CHAKRA FLAME AURA
        // ===================================================================
        const pal = palSet.susanoo;
        const cx = t.chestCenter.x;
        const cy = t.chestCenter.y;
        const halfW = t.width * 0.56 * (0.94 + surgeLevel * 0.09) * mods.scaleBoost;
        const torsoH = t.height * (0.96 + surgeLevel * 0.08) * mods.scaleBoost;
        const pulse = 1 + 0.045 * Math.sin(time * 6.5 * swirl) + lastVoiceBoost * 0.14;

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        // 1. Wide translucent surging flame backdrop hugging torso & shoulders
        if (palSet.susGlow && inten > 0.01) {
          const auraW = halfW * 3.1 * pulse;
          const auraH = torsoH * 2.05 * pulse;
          ctx.globalAlpha = clamp(inten * 0.66 * glowA, 0, 0.95);
          ctx.drawImage(palSet.susGlow, cx - auraW * 0.5, cy - auraH * 0.62, auraW, auraH);
        }

        // 2. Surging spectral flame tongues rising behind shoulders & ribs
        if (inten > 0.02) {
          const tongueCount = 7;
          for (let i = 0; i < tongueCount; i++) {
            const u = (i / (tongueCount - 1)) * 2 - 1;
            const bx = cx + u * halfW * 1.05;
            const by = lerp(t.neck.y, cy + torsoH * 0.3, Math.abs(u) * 0.55);
            const sway = Math.sin(time * (5.2 + i * 0.9) * swirl + i * 1.4) * 26 * scale;
            const tipH = (110 + (1 - Math.abs(u) * 0.45) * 95) * scale * (0.7 + surgeLevel * 0.45) * pulse;
            const baseW = (34 + (i % 2) * 16) * scale;

            const flameGrad = ctx.createLinearGradient(bx, by + 30 * scale, bx + sway, by - tipH);
            flameGrad.addColorStop(0.0, `rgba(${pal.secondary}, 0)`);
            flameGrad.addColorStop(0.28, `rgba(${pal.primary}, ${0.34 * inten * clamp(glowA, 0.6, 1.5)})`);
            flameGrad.addColorStop(0.68, `rgba(${pal.accent}, ${0.18 * inten * clamp(glowA, 0.6, 1.5)})`);
            flameGrad.addColorStop(1.0, `rgba(${pal.secondary}, 0)`);

            ctx.fillStyle = flameGrad;
            ctx.beginPath();
            ctx.moveTo(bx - baseW, by + 28 * scale);
            ctx.quadraticCurveTo(bx - baseW * 0.6 + sway * 0.45, by - tipH * 0.48, bx + sway, by - tipH);
            ctx.quadraticCurveTo(bx + baseW * 0.6 + sway * 0.45, by - tipH * 0.48, bx + baseW, by + 28 * scale);
            ctx.closePath();
            ctx.fill();
          }
        }

        // 3. Sculpted glowing Skeletal Susanoo Ribcage curving around both shoulders & torso
        if (inten > 0.02) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(t.roll * 0.65);

          const spineTopY = t.neck.y - cy + 16 * scale;
          const spineBotY = torsoH * 0.56;
          const ribPairs = 5;

          const drawEnergyBone = (traceFn, coreW, boneAlpha) => {
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            // Pass 1: Wide glowing violet/crimson bone aura
            traceFn();
            ctx.strokeStyle = `rgba(${pal.secondary}, ${clamp(boneAlpha * 0.34 * glowA, 0, 0.85)})`;
            ctx.lineWidth = coreW * 3.8;
            ctx.stroke();

            // Pass 2: Translucent sculpted bone rib wall
            traceFn();
            ctx.strokeStyle = `rgba(${pal.primary}, ${clamp(boneAlpha * 0.78 * glowA, 0, 0.96)})`;
            ctx.lineWidth = coreW * 1.75;
            ctx.stroke();

            // Pass 3: Razor-bright ghostly spectral core highlight
            traceFn();
            ctx.strokeStyle = `rgba(${pal.core}, ${clamp(boneAlpha * 0.92, 0, 1)})`;
            ctx.lineWidth = Math.max(1.4, coreW * 0.58);
            ctx.stroke();
          };

          // Central glowing sternum / vertebra spine column
          drawEnergyBone(() => {
            ctx.beginPath();
            ctx.moveTo(0, spineTopY);
            ctx.lineTo(0, spineBotY);
          }, 7.5 * scale, inten * 0.82);

          // Vertebra energy nodes along spine
          for (let v = 0; v < ribPairs; v++) {
            const u = v / (ribPairs - 1);
            const vy = lerp(spineTopY + 14 * scale, spineBotY - 12 * scale, u);
            const nodeR = (7.5 - u * 1.4) * scale * pulse;
            ctx.fillStyle = `rgba(${pal.core}, ${clamp(inten * 0.78, 0, 1)})`;
            ctx.beginPath();
            ctx.ellipse(0, vy, nodeR * 1.25, nodeR * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Upper collarbone / clavicle energy arches framing the neck & shoulders
          for (const side of [-1, 1]) {
            const shX = side * halfW * 0.96;
            const shY = spineTopY - 22 * scale + Math.sin(time * 4.2 * swirl + side) * 3 * scale;
            drawEnergyBone(() => {
              ctx.beginPath();
              ctx.moveTo(side * 10 * scale, spineTopY + 6 * scale);
              ctx.bezierCurveTo(
                side * halfW * 0.42,
                spineTopY - 38 * scale,
                side * halfW * 0.88,
                spineTopY - 46 * scale,
                shX,
                shY + 34 * scale
              );
            }, 6.2 * scale, inten * 0.88);
          }

          // 5 pairs of towering curved Susanoo skeletal ribs wrapping both sides of the torso
          for (let i = 0; i < ribPairs; i++) {
            const u = i / (ribPairs - 1);
            const yStart = lerp(spineTopY + 18 * scale, spineBotY - 16 * scale, u);
            const ribWidth = halfW * lerp(1.18, 0.82, Math.pow(u, 1.15)) * pulse;
            const archLift = lerp(52, 18, u) * scale;
            const tipCurlY = yStart + lerp(44, 62, u) * scale;
            const breathe = Math.sin(time * 4.8 * swirl - i * 0.65) * 4.5 * scale;
            const boneW = lerp(7.8, 5.2, u) * scale;
            const ribAlpha = inten * lerp(0.92, 0.72, u);

            for (const side of [-1, 1]) {
              drawEnergyBone(() => {
                ctx.beginPath();
                ctx.moveTo(side * 6 * scale, yStart);
                ctx.bezierCurveTo(
                  side * (ribWidth * 0.68),
                  yStart - archLift + breathe,
                  side * (ribWidth * 1.18),
                  yStart + lerp(-8, 22, u) * scale + breathe,
                  side * (ribWidth * 0.84),
                  tipCurlY + breathe
                );
                // Inner rib tip hook curving gently back toward torso
                ctx.quadraticCurveTo(
                  side * (ribWidth * 0.56),
                  tipCurlY + 24 * scale,
                  side * (ribWidth * 0.36),
                  tipCurlY + 12 * scale
                );
              }, boneW, ribAlpha);
            }
          }

          ctx.restore();
        }

        // 4. Rising ghostly Susanoo chakra wisps
        if (palSet.susWisp) {
          for (let i = 0; i < wisps.length; i++) {
            const w = wisps[i];
            const prog = w.age / w.life;
            const alpha = (prog < 0.16 ? prog / 0.16 : Math.pow(1 - (prog - 0.16) / 0.84, 1.35)) * clamp(inten + 0.25, 0, 1);
            const r = w.size * lerp(0.9, 0.34, prog);
            ctx.globalAlpha = clamp(alpha * 0.74 * glowA, 0, 1);
            ctx.drawImage(palSet.susWisp, w.x - r, w.y - r * 1.4, r * 2, r * 2.8);
          }
        }

        ctx.restore();
      } else {
        // ===================================================================
        // MODE 2: TAILED-BEAST CHAKRA CLOAK (BUBBLING ORANGE-CRIMSON + TAILS)
        // ===================================================================
        const pal = palSet.cloak;
        const cx = t.chestCenter.x;
        const cy = t.chestCenter.y;
        const halfW = t.width * 0.54 * mods.scaleBoost;
        const torsoH = t.height * mods.scaleBoost;
        const pulse = 1 + 0.06 * Math.sin(time * 9.5 * swirl) + lastVoiceBoost * 0.16;

        // 1. 3-4 swaying translucent chakra tails rising behind the shoulders!
        if (inten > 0.02) {
          const tailSpecs =
            surgeLevel > 0.85 || lastVoiceBoost > 0.25
              ? [
                  { side: -1, baseOff: 0.78, lenMult: 1.24, phase: 0.2, lean: -0.58 },
                  { side: -1, baseOff: 0.36, lenMult: 1.08, phase: 2.1, lean: -0.26 },
                  { side: 1, baseOff: 0.36, lenMult: 1.12, phase: 3.7, lean: 0.26 },
                  { side: 1, baseOff: 0.78, lenMult: 1.26, phase: 5.1, lean: 0.58 },
                ]
              : [
                  { side: -1, baseOff: 0.68, lenMult: 1.22, phase: 0.4, lean: -0.52 },
                  { side: 0, baseOff: 0.0, lenMult: 1.15, phase: 2.4, lean: 0.04 },
                  { side: 1, baseOff: 0.68, lenMult: 1.22, phase: 4.5, lean: 0.52 },
                ];

          for (let ti = 0; ti < tailSpecs.length; ti++) {
            const spec = tailSpecs[ti];
            const bx = cx + spec.side * halfW * spec.baseOff;
            const by = cy + torsoH * 0.15;
            const tailLen = (195 + surgeLevel * 65) * scale * spec.lenMult * pulse;
            const segs = 16;
            const leftPts = [];
            const rightPts = [];
            const spinePts = [];

            for (let s = 0; s <= segs; s++) {
              const u = s / segs;
              const sway =
                Math.sin(time * (4.6 + ti * 0.5) * swirl - u * 4.4 + spec.phase) *
                (14 + u * 54) *
                scale;
              const x = bx + spec.lean * tailLen * Math.pow(u, 1.15) + sway;
              const y = by - u * tailLen;
              const halfThick =
                lerp(24, 2.5, Math.pow(u, 0.82)) *
                scale *
                (0.85 + 0.18 * Math.sin(u * 10 - time * 11 * swirl + spec.phase));

              spinePts.push({ x, y });
              leftPts.push({ x: x - halfThick, y });
              rightPts.push({ x: x + halfThick, y });
            }

            const traceTail = () => {
              ctx.beginPath();
              ctx.moveTo(leftPts[0].x, leftPts[0].y);
              for (let s = 1; s <= segs; s++) ctx.lineTo(leftPts[s].x, leftPts[s].y);
              for (let s = segs; s >= 0; s--) ctx.lineTo(rightPts[s].x, rightPts[s].y);
              ctx.closePath();
            };

            // Eerie dark-crimson tail silhouette rim (source-over)
            ctx.save();
            ctx.globalCompositeOperation = "source-over";
            traceTail();
            ctx.fillStyle = `rgba(${pal.darkRim}, ${clamp(inten * 0.44, 0, 0.55)})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(${pal.darkRim}, ${clamp(inten * 0.72, 0, 0.82)})`;
            ctx.lineWidth = 4.2 * scale;
            ctx.stroke();
            ctx.restore();

            // Surging additive orange-crimson tail body
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const tailGrad = ctx.createLinearGradient(bx, by, spinePts[segs].x, spinePts[segs].y);
            tailGrad.addColorStop(0.0, `rgba(${pal.secondary}, ${0.72 * inten * clamp(glowA, 0.6, 1.4)})`);
            tailGrad.addColorStop(0.55, `rgba(${pal.primary}, ${0.84 * inten * clamp(glowA, 0.6, 1.4)})`);
            tailGrad.addColorStop(1.0, `rgba(${pal.core}, ${0.65 * inten * clamp(glowA, 0.6, 1.4)})`);
            traceTail();
            ctx.fillStyle = tailGrad;
            ctx.fill();

            // Molten core spine inside each tail
            ctx.beginPath();
            ctx.moveTo(spinePts[0].x, spinePts[0].y);
            for (let s = 1; s <= segs; s++) ctx.lineTo(spinePts[s].x, spinePts[s].y);
            ctx.strokeStyle = `rgba(${pal.core}, ${clamp(inten * 0.72, 0, 0.95)})`;
            ctx.lineWidth = Math.max(1.5, 4.4 * scale);
            ctx.lineCap = "round";
            ctx.stroke();
            ctx.restore();
          }
        }

        // 2. Bubbling liquid-fire body cloak hugging shoulders & torso
        if (inten > 0.02) {
          const pts = [];
          const count = 24;
          for (let i = 0; i <= count; i++) {
            const u = i / count; // 0 (left bottom) -> 0.5 (neck/shoulders) -> 1 (right bottom)
            let bx;
            let by;
            if (u < 0.25) {
              const k = u / 0.25;
              bx = lerp(cx - halfW * 1.08, t.leftShoulder.x - 16 * scale, k);
              by = lerp(cy + torsoH * 0.52, t.leftShoulder.y - 12 * scale, k);
            } else if (u < 0.5) {
              const k = (u - 0.25) / 0.25;
              bx = lerp(t.leftShoulder.x - 16 * scale, t.neck.x, k);
              by = lerp(t.leftShoulder.y - 12 * scale, t.neck.y - 14 * scale, k);
            } else if (u < 0.75) {
              const k = (u - 0.5) / 0.25;
              bx = lerp(t.neck.x, t.rightShoulder.x + 16 * scale, k);
              by = lerp(t.neck.y - 14 * scale, t.rightShoulder.y - 12 * scale, k);
            } else {
              const k = (u - 0.75) / 0.25;
              bx = lerp(t.rightShoulder.x + 16 * scale, cx + halfW * 1.08, k);
              by = lerp(t.rightShoulder.y - 12 * scale, cy + torsoH * 0.52, k);
            }
            const boil =
              (Math.sin(u * 22 - time * 11.5 * swirl) * 7 +
                Math.cos(u * 35 + time * 8.5 * swirl) * 4.5) *
              scale *
              (0.75 + surgeLevel * 0.45);
            pts.push({ x: bx + boil * 0.55, y: by - Math.abs(boil) * 0.85 });
          }

          const traceCloakShell = () => {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) {
              const prev = pts[i - 1];
              const curr = pts[i];
              ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
            }
            const last = pts[pts.length - 1];
            ctx.lineTo(last.x, last.y);
            ctx.lineTo(cx + halfW * 1.06, cy + torsoH * 0.72);
            ctx.lineTo(cx - halfW * 1.06, cy + torsoH * 0.72);
            ctx.closePath();
          };

          // Eerie dark-red inner cloak shroud outline (source-over)
          ctx.save();
          ctx.globalCompositeOperation = "source-over";
          traceCloakShell();
          ctx.fillStyle = `rgba(${pal.darkRim}, ${clamp(inten * 0.34, 0, 0.46)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${pal.darkRim}, ${clamp(inten * 0.82, 0, 0.92)})`;
          ctx.lineWidth = Math.max(4, 9.5 * scale);
          ctx.lineJoin = "round";
          ctx.stroke();
          ctx.restore();

          // Vivid translucent orange-crimson additive cloak & shoulder glow
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          if (palSet.cloakGlow) {
            const gW = halfW * 3.0 * pulse;
            const gH = torsoH * 1.9 * pulse;
            ctx.globalAlpha = clamp(inten * 0.68 * glowA, 0, 0.95);
            ctx.drawImage(palSet.cloakGlow, cx - gW * 0.5, cy - gH * 0.58, gW, gH);
          }

          const bodyGrad = ctx.createLinearGradient(cx, t.neck.y - 24 * scale, cx, cy + torsoH * 0.65);
          bodyGrad.addColorStop(0.0, `rgba(${pal.core}, ${0.52 * inten * clamp(glowA, 0.6, 1.4)})`);
          bodyGrad.addColorStop(0.32, `rgba(${pal.primary}, ${0.46 * inten * clamp(glowA, 0.6, 1.4)})`);
          bodyGrad.addColorStop(0.75, `rgba(${pal.secondary}, ${0.34 * inten * clamp(glowA, 0.6, 1.4)})`);
          bodyGrad.addColorStop(1.0, `rgba(${pal.secondary}, 0)`);
          traceCloakShell();
          ctx.fillStyle = bodyGrad;
          ctx.fill();

          // Molten fiery rim contour wrapping shoulders
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.strokeStyle = `rgba(${pal.primary}, ${clamp(inten * 0.88 * glowA, 0, 1)})`;
          ctx.lineWidth = Math.max(2.5, 5.2 * scale);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.stroke();

          ctx.strokeStyle = `rgba(${pal.core}, ${clamp(inten * 0.72, 0, 0.95)})`;
          ctx.lineWidth = Math.max(1.2, 2.0 * scale);
          ctx.stroke();
          ctx.restore();
        }

        // 3. Surging bubbling chakra energy orbs popping along the cloak
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < bubbles.length; i++) {
          const b = bubbles[i];
          const prog = b.age / b.life;
          const alpha = (prog < 0.15 ? prog / 0.15 : Math.pow(1 - (prog - 0.15) / 0.85, 1.25)) * clamp(inten + 0.2, 0, 1);
          const popScale = prog > b.popAt ? lerp(1.0, 1.55, (prog - b.popAt) / (1 - b.popAt)) : lerp(0.55, 1.05, prog / b.popAt);
          const r = b.r * popScale;

          if (palSet.cloakBubble) {
            ctx.globalAlpha = clamp(alpha * 0.78 * glowA, 0, 1);
            ctx.drawImage(palSet.cloakBubble, b.x - r * 1.8, b.y - r * 1.8, r * 3.6, r * 3.6);
          }

          // Crisp bubbling blister ring (hollow popping chakra bubble!)
          ctx.globalAlpha = clamp(alpha * 0.92, 0, 1);
          ctx.strokeStyle = prog > b.popAt ? `rgba(${pal.core}, 0.95)` : `rgba(${pal.primary}, 0.9)`;
          ctx.lineWidth = Math.max(1.1, r * 0.22 * (1 - prog * 0.45));
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();
    },
  };
}
