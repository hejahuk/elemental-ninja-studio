/**
 * Anime Dojutsu Eye Effect Module
 *
 * Supported Dojutsu Styles:
 *   - `mangekyo`   : Itachi Mangekyo Sharingan (3-blade pinwheel + crow feathers)
 *   - `sharingan`  : Classic 3-Tomoe Sharingan
 *   - `rinnegan`   : Concentric lavender-purple Rinnegan ripple rings
 *   - `byakugan`   : Pale milky-lavender iris + pulsing radial temple/cheek veins
 *   - `sage`       : Vivid golden-amber iris + horizontal toad-bar slit + warm orange-red eyeshadow
 *   - `six_paths`  : Radiant golden iris + black cross-shaped slit (`+`) + golden aura ring
 *   - `dual_split` : Classic Sharingan (left eye) + Rinnegan (right eye) synchronously
 *
 * Additional Features:
 *   - Dual-Eye Sync Mode (`settings.dualEyeMode`, `eyeStyle === 'dual_split'`, or bridge cover)
 *   - Amaterasu on Hard Blink (`settings.amaterasuEnabled` + `eye.hardBlinkPulse` on Mangekyo/Dual):
 *     spawns a dramatic crimson tear trail below the eye + rising dark obsidian flames with eerie
 *     magenta-violet rim glow, and returns `{ amaterasuTriggered: true }` from `update()`.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, SPRITES, createRadialSprite } from "../math.js";
import { resolveEffectModifiers } from "./themeUtils.js";

const MAX_DT = 0.05;
const IDLE_SPIN_RATE = 0.72;
const BURST_SPIN_RATE = 8.5;

const EXTRA_EYE_SPRITES = {
  byakuganGlow: createRadialSprite(128, [
    [0.0, "rgba(245, 240, 255, 0.82)"],
    [0.36, "rgba(216, 198, 250, 0.42)"],
    [0.72, "rgba(168, 148, 224, 0.12)"],
    [1.0, "rgba(100, 80, 160, 0)"],
  ]),
  goldGlow: createRadialSprite(128, [
    [0.0, "rgba(255, 244, 178, 0.88)"],
    [0.32, "rgba(245, 178, 24, 0.48)"],
    [0.68, "rgba(217, 102, 12, 0.14)"],
    [1.0, "rgba(120, 42, 4, 0)"],
  ]),
  amaterasuRim: createRadialSprite(64, [
    [0.0, "rgba(180, 32, 220, 0.92)"],
    [0.44, "rgba(118, 14, 168, 0.56)"],
    [0.8, "rgba(62, 6, 98, 0.16)"],
    [1.0, "rgba(20, 2, 36, 0)"],
  ]),
};

const STYLE_SHORT_LABELS = {
  mangekyo: "Mangekyō",
  sharingan: "Sharingan",
  rinnegan: "Rinnegan",
  byakugan: "Byakugan",
  sage: "Sage",
  six_paths: "Six Paths",
  dual_split: "Dual Split",
};

export function createEyeEffectModule() {
  const feathers = [];
  const amaterasuFlames = [];

  function createEyeChannel() {
    return {
      intensity: 0,
      covered: false,
      holdTimer: 0,
      lockedOn: false,
      rotation: 0,
      spinBoost: 0,
      activateFlash: 0,
      bloodTearTimer: 0,
      bloodTearProgress: 0,
      amaterasuTimer: 0,
      amaterasuCooldown: 0,
      amaterasuEmitAcc: 0,
    };
  }

  const channels = {
    right: createEyeChannel(),
    left: createEyeChannel(),
  };

  let mangekyoHoldSeconds = 0;
  let lastVoiceBoost = 0;
  let lastBuilder = null;

  function resolveEyeStyleForSide(eyeStyle, key) {
    if (eyeStyle === "dual_split") {
      return key === "right" ? "rinnegan" : "sharingan";
    }
    return eyeStyle || "mangekyo";
  }

  function getGlowConfig(sideStyle) {
    switch (sideStyle) {
      case "rinnegan":
        return {
          sprite: SPRITES.eyePurpleGlow,
          slitOuter: "rgba(192, 132, 252, 0)",
          slitCenter: "rgba(232, 196, 255, 0.92)",
          sclera: "rgba(192, 132, 252, 0.42)",
        };
      case "byakugan":
        return {
          sprite: EXTRA_EYE_SPRITES.byakuganGlow || SPRITES.eyePurpleGlow,
          slitOuter: "rgba(226, 214, 255, 0)",
          slitCenter: "rgba(248, 245, 255, 0.94)",
          sclera: "rgba(226, 214, 255, 0.38)",
        };
      case "sage":
      case "six_paths":
        return {
          sprite: EXTRA_EYE_SPRITES.goldGlow || SPRITES.fireAmbient,
          slitOuter: "rgba(250, 192, 24, 0)",
          slitCenter: "rgba(255, 242, 160, 0.95)",
          sclera: "rgba(250, 196, 36, 0.42)",
        };
      default:
        return {
          sprite: SPRITES.eyeRedGlow,
          slitOuter: "rgba(255, 60, 60, 0)",
          slitCenter: "rgba(255, 92, 92, 0.95)",
          sclera: "rgba(239, 32, 42, 0.42)",
        };
    }
  }

  function spawnCrowFeathers(x, y, eyeWidth, maxFeathers) {
    if (maxFeathers <= 0) return;
    const count = Math.min(12, Math.max(6, Math.round(maxFeathers * 0.6)));
    for (let i = 0; i < count; i++) {
      while (feathers.length >= maxFeathers) feathers.shift();
      const a = randRange(0, Math.PI * 2);
      const spd = randRange(40, 145);
      feathers.push({
        x: x + Math.cos(a) * eyeWidth * 0.35,
        y: y + Math.sin(a) * eyeWidth * 0.35,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - randRange(25, 65),
        rot: randRange(0, Math.PI * 2),
        vRot: randRange(-4.5, 4.5),
        size: randRange(7, 15) * clamp(eyeWidth / 44, 0.7, 1.8),
        age: 0,
        life: randRange(0.95, 1.9),
        wobblePhase: randRange(0, Math.PI * 2),
      });
    }
  }

  function spawnAmaterasuFlame(x, y, eyeWidth, maxFlames, isBurst = false) {
    if (maxFlames <= 0) return;
    while (amaterasuFlames.length >= maxFlames) amaterasuFlames.shift();
    const scale = clamp(eyeWidth / 40, 0.65, 2.0);
    const spread = (isBurst ? 28 : 16) * scale;
    amaterasuFlames.push({
      x: x + randRange(-spread, spread),
      y: y + randRange(-spread * 0.45, spread * 0.6),
      vx: randRange(-38, 38) * scale * (isBurst ? 1.5 : 1),
      vy: randRange(-145, -62) * scale * (isBurst ? 1.35 : 1),
      size: randRange(11, 23) * scale,
      age: 0,
      life: randRange(0.45, 0.98),
      seed: randRange(0, Math.PI * 2),
      wobbleAmp: randRange(14, 34) * scale,
    });
  }

  /* --------------------------------------------------------------------------
     VECTOR DOJUTSU IRIS RENDERERS
     -------------------------------------------------------------------------- */
  function drawMangekyoItachi(ctx, r, rot) {
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
    irisGrad.addColorStop(0.0, "#ff2a2a");
    irisGrad.addColorStop(0.55, "#dc141c");
    irisGrad.addColorStop(0.84, "#960810");
    irisGrad.addColorStop(1.0, "#240205");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = "#08060a";
    ctx.strokeStyle = "#08060a";

    ctx.lineWidth = r * 0.11;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.16);
      ctx.bezierCurveTo(r * 0.54, -r * 0.34, r * 0.84, -r * 0.04, r * 0.72, r * 0.52);
      ctx.bezierCurveTo(r * 0.54, r * 0.24, r * 0.32, r * 0.08, 0, r * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = "#08060a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ff2e34";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "#120306";
    ctx.lineWidth = Math.max(1.4, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawClassicSharingan(ctx, r, rot) {
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    irisGrad.addColorStop(0.0, "#ff3333");
    irisGrad.addColorStop(0.58, "#d9161e");
    irisGrad.addColorStop(0.86, "#8c0810");
    irisGrad.addColorStop(1.0, "#240205");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(15, 4, 8, 0.86)";
    ctx.lineWidth = Math.max(1.0, r * 0.065);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(rot);
    ctx.fillStyle = "#09060b";
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 3);
      ctx.translate(0, -r * 0.58);
      const tr = r * 0.145;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(tr * 0.45, -tr * 0.65);
      ctx.quadraticCurveTo(tr * 2.1, -tr * 0.15, tr * 1.45, tr * 1.35);
      ctx.quadraticCurveTo(tr * 1.15, tr * 0.35, -tr * 0.2, tr * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.fillStyle = "#08050a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#120306";
    ctx.lineWidth = Math.max(1.4, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawRinnegan(ctx, r, rot) {
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    irisGrad.addColorStop(0.0, "#f3e8ff");
    irisGrad.addColorStop(0.45, "#d8b4fe");
    irisGrad.addColorStop(0.82, "#a855f7");
    irisGrad.addColorStop(1.0, "#4c1d95");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#1e0a36";
    ctx.lineWidth = Math.max(1.1, r * 0.062);
    const rippleShift = Math.sin(rot * 1.5) * 0.025;
    for (const frac of [0.34, 0.56, 0.78, 0.96]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * clamp(frac + rippleShift, 0.22, 0.97), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "#140624";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawByakugan(ctx, r, rot) {
    // Pale milky-lavender pearlescent iris
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    irisGrad.addColorStop(0.0, "#fcfaff");
    irisGrad.addColorStop(0.46, "#ebe4fa");
    irisGrad.addColorStop(0.82, "#cfc2ea");
    irisGrad.addColorStop(1.0, "#9787bd");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle luminous pearl inner ring (classic near-featureless Byakugan pupil ring)
    const ringPulse = 1 + 0.04 * Math.sin(rot * 2.2);
    ctx.strokeStyle = "rgba(150, 134, 192, 0.62)";
    ctx.lineWidth = Math.max(1.0, r * 0.075);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42 * ringPulse, 0, Math.PI * 2);
    ctx.stroke();

    // Very soft inner misty lavender haze
    const innerGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.42);
    innerGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.85)");
    innerGrad.addColorStop(1.0, "rgba(216, 202, 245, 0.18)");
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Delicate lavender-gray limbal ring
    ctx.strokeStyle = "rgba(116, 102, 152, 0.78)";
    ctx.lineWidth = Math.max(1.2, r * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawSageMode(ctx, r) {
    // Vivid golden-amber iris
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
    irisGrad.addColorStop(0.0, "#fff8b8");
    irisGrad.addColorStop(0.42, "#fbbf24");
    irisGrad.addColorStop(0.8, "#d97706");
    irisGrad.addColorStop(1.0, "#78350f");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Sharp horizontal black toad-bar slit pupil
    const barW = r * 1.18;
    const barH = r * 0.25;
    ctx.fillStyle = "#09070a";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(-barW * 0.5, -barH * 0.5, barW, barH, barH * 0.45);
    } else {
      ctx.rect(-barW * 0.5, -barH * 0.5, barW, barH);
    }
    ctx.fill();

    // Crisp dark amber outer limbal ring
    ctx.strokeStyle = "#291404";
    ctx.lineWidth = Math.max(1.3, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawSixPaths(ctx, r, rot) {
    // Luminous radiant golden iris
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    irisGrad.addColorStop(0.0, "#ffffec");
    irisGrad.addColorStop(0.45, "#fde047");
    irisGrad.addColorStop(0.82, "#f59e0b");
    irisGrad.addColorStop(1.0, "#92400e");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Luminous inner golden chakra ring
    ctx.strokeStyle = `rgba(255, 250, 210, ${0.55 + 0.25 * Math.sin(rot * 3)})`;
    ctx.lineWidth = Math.max(1.0, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Iconic sharp black cross-shaped slit pupil (+) — Toad horizontal + Kurama vertical
    ctx.fillStyle = "#08060a";
    const hW = r * 1.24;
    const hH = r * 0.21;
    const vW = r * 0.21;
    const vH = r * 1.38;

    // Horizontal bar
    ctx.beginPath();
    ctx.moveTo(-hW * 0.5, 0);
    ctx.quadraticCurveTo(0, -hH * 0.75, hW * 0.5, 0);
    ctx.quadraticCurveTo(0, hH * 0.75, -hW * 0.5, 0);
    ctx.closePath();
    ctx.fill();

    // Vertical sharp slit
    ctx.beginPath();
    ctx.moveTo(0, -vH * 0.5);
    ctx.quadraticCurveTo(vW * 0.75, 0, 0, vH * 0.5);
    ctx.quadraticCurveTo(-vW * 0.75, 0, 0, -vH * 0.5);
    ctx.closePath();
    ctx.fill();

    // Crisp outer golden-dark rim
    ctx.strokeStyle = "#3b1c04";
    ctx.lineWidth = Math.max(1.3, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  }

  /**
   * Draws pulsing radial Byakugan temple/cheek veins fanning outward from the outer eye corner
   * toward `eye.templeAnchors` (with clean geometric fallback if anchors are absent).
   */
  function drawByakuganVeins(ctx, eye, key, intensity, time) {
    if (!eye || !eye.valid) return;
    const outerPt =
      eye.contour && eye.contour.length > 0
        ? eye.contour[0]
        : {
            x: eye.socket.x + (key === "right" ? eye.width * 0.52 : -eye.width * 0.52),
            y: eye.socket.y,
          };

    const pulse = 0.75 + 0.25 * Math.sin(time * 9.5);
    const baseAlpha = clamp(intensity * 0.78 * pulse, 0, 0.85);
    const eyeW = Math.max(20, eye.width);

    let targets = [];
    if (Array.isArray(eye.templeAnchors) && eye.templeAnchors.length >= 2) {
      targets = eye.templeAnchors;
    } else {
      // Geometric fallback fanning outward from outer eye corner
      const dir = outerPt.x >= eye.socket.x ? 1 : -1;
      const baseAng = dir > 0 ? 0 : Math.PI;
      const angles = [-0.52, -0.14, 0.24, 0.62];
      for (const da of angles) {
        const a = baseAng + da * dir + (eye.roll || 0);
        targets.push({
          x: outerPt.x + Math.cos(a) * eyeW * 1.15,
          y: outerPt.y + Math.sin(a) * eyeW * 1.15,
        });
      }
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      const dx = tgt.x - outerPt.x;
      const dy = tgt.y - outerPt.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      // Start slightly outside the eye corner for natural temple placement
      const sx = outerPt.x + dx * 0.14;
      const sy = outerPt.y + dy * 0.14;
      const m1x = lerp(sx, tgt.x, 0.42) + nx * (i % 2 === 0 ? 1 : -1) * eyeW * 0.12;
      const m1y = lerp(sy, tgt.y, 0.42) + ny * (i % 2 === 0 ? 1 : -1) * eyeW * 0.12;
      const m2x = lerp(sx, tgt.x, 0.76) - nx * (i % 2 === 0 ? 1 : -1) * eyeW * 0.08;
      const m2y = lerp(sy, tgt.y, 0.76) - ny * (i % 2 === 0 ? 1 : -1) * eyeW * 0.08;

      const traceVein = () => {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(m1x, m1y, m2x, m2y);
        ctx.lineTo(tgt.x, tgt.y);
      };

      // Subtle raised skin shadow
      traceVein();
      ctx.strokeStyle = `rgba(116, 94, 150, ${baseAlpha * 0.42})`;
      ctx.lineWidth = Math.max(2.4, eyeW * 0.085);
      ctx.stroke();

      // Inner pulsing vascular ridge
      traceVein();
      ctx.strokeStyle = `rgba(196, 178, 232, ${baseAlpha * 0.72})`;
      ctx.lineWidth = Math.max(1.1, eyeW * 0.036);
      ctx.stroke();

      // Secondary branching capillary fork
      const forkX = m2x + (dx * 0.24 + nx * eyeW * 0.22 * (i % 2 === 0 ? 1 : -1));
      const forkY = m2y + (dy * 0.24 + ny * eyeW * 0.22 * (i % 2 === 0 ? 1 : -1));
      ctx.beginPath();
      ctx.moveTo(m1x, m1y);
      ctx.quadraticCurveTo(lerp(m1x, forkX, 0.5), lerp(m1y, forkY, 0.5), forkX, forkY);
      ctx.strokeStyle = `rgba(148, 124, 186, ${baseAlpha * 0.55})`;
      ctx.lineWidth = Math.max(0.9, eyeW * 0.03);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draws soft warm orange-red Sage Mode eyeshadow hugging the eyelid contour.
   */
  function drawSageEyeshadow(ctx, eye, intensity) {
    if (!eye || !eye.valid) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    if (eye.contour && eye.contour.length >= 10) {
      ctx.beginPath();
      ctx.moveTo(eye.contour[0].x, eye.contour[0].y);
      for (let i = 1; i < eye.contour.length; i++) {
        ctx.lineTo(eye.contour[i].x, eye.contour[i].y);
      }
      ctx.closePath();

      // Soft warm outer pigment band hugging the almond eyelid contour
      ctx.strokeStyle = `rgba(232, 78, 24, ${clamp(intensity * 0.58, 0, 0.65)})`;
      ctx.lineWidth = Math.max(5.5, eye.width * 0.24);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 118, 42, ${clamp(intensity * 0.42, 0, 0.5)})`;
      ctx.lineWidth = Math.max(3.0, eye.width * 0.13);
      ctx.stroke();
    } else {
      ctx.translate(eye.socket.x, eye.socket.y);
      ctx.rotate(eye.roll || 0);
      ctx.strokeStyle = `rgba(232, 78, 24, ${clamp(intensity * 0.54, 0, 0.6)})`;
      ctx.lineWidth = Math.max(5, eye.width * 0.22);
      ctx.beginPath();
      ctx.ellipse(0, 0, eye.width * 0.56, Math.max(8, eye.height * 0.72), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draws the dramatic crimson Amaterasu tear trail trickling below the eye corner.
   */
  function drawAmaterasuTear(ctx, eye, ch) {
    if (!eye || !eye.valid || ch.bloodTearTimer <= 0) return;
    const fade = clamp(ch.bloodTearTimer / 0.8, 0, 1);
    const prog = clamp(ch.bloodTearProgress, 0.05, 1);
    const eyeW = Math.max(20, eye.width);

    // Anchor just below the lower eyelid center/inner-outer corner
    const startX = eye.contour && eye.contour.length >= 13 ? eye.contour[12].x : eye.socket.x;
    const startY =
      (eye.contour && eye.contour.length >= 13 ? eye.contour[12].y : eye.socket.y + eye.height * 0.45) +
      eyeW * 0.04;
    const dropLen = eyeW * 1.45 * prog;

    ctx.save();
    ctx.lineCap = "round";

    // Dark crimson outer tear stream
    const tearGrad = ctx.createLinearGradient(startX, startY, startX, startY + dropLen);
    tearGrad.addColorStop(0.0, `rgba(185, 14, 24, ${0.92 * fade})`);
    tearGrad.addColorStop(0.65, `rgba(136, 8, 18, ${0.88 * fade})`);
    tearGrad.addColorStop(1.0, `rgba(92, 4, 12, ${0.75 * fade})`);

    ctx.strokeStyle = tearGrad;
    ctx.lineWidth = Math.max(2.2, eyeW * 0.085);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(
      startX + eyeW * 0.06,
      startY + dropLen * 0.48,
      startX - eyeW * 0.03,
      startY + dropLen
    );
    ctx.stroke();

    // Glossy teardrop bead at the leading tip
    ctx.fillStyle = `rgba(195, 16, 26, ${0.94 * fade})`;
    ctx.beginPath();
    ctx.arc(startX - eyeW * 0.03, startY + dropLen, Math.max(2.0, eyeW * 0.068), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 180, 180, ${0.55 * fade})`;
    ctx.beginPath();
    ctx.arc(startX - eyeW * 0.045, startY + dropLen - eyeW * 0.02, Math.max(0.9, eyeW * 0.025), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  return {
    reset() {
      feathers.length = 0;
      amaterasuFlames.length = 0;
      for (const key of ["right", "left"]) {
        channels[key] = createEyeChannel();
      }
      mangekyoHoldSeconds = 0;
      lastVoiceBoost = 0;
      lastBuilder = null;
    },

    isAnyActive() {
      return channels.right.intensity > 0.04 || channels.left.intensity > 0.04;
    },

    /**
     * Continuous seconds that Mangekyo or Dual-Split has remained actively visible
     * (used by `main.js` to auto-trigger Tsukuyomi World after 3.0 seconds).
     */
    getMangekyoHoldSeconds() {
      return mangekyoHoldSeconds;
    },

    getStatusSummary(eyeStyle) {
      const rOn = channels.right.intensity > 0.15;
      const lOn = channels.left.intensity > 0.15;
      if (!rOn && !lOn) return { label: "Off", state: "idle" };
      const styleShort = STYLE_SHORT_LABELS[eyeStyle] || "Mangekyō";
      const side = rOn && lOn ? "Both" : rOn ? "R" : "L";
      const state = STYLE_SHORT_LABELS[eyeStyle] ? eyeStyle : "mangekyo";
      return {
        label: `${styleShort} (${side})`,
        state,
      };
    },

    triggerCover(eyeKey, faceEye, settings, quality = QUALITY_PRESETS.medium, soundEngine) {
      const ch = channels[eyeKey];
      if (!ch) return;
      const q = quality || QUALITY_PRESETS.medium;
      const wasOff = ch.intensity < 0.25 && !ch.covered;
      ch.covered = true;
      ch.holdTimer = settings.eyeRevealSeconds;
      if (settings.eyeLockMode === "locked") {
        ch.lockedOn = true;
      }
      if (wasOff) {
        ch.spinBoost = 1.0;
        ch.activateFlash = 1.0;
        if (soundEngine && typeof soundEngine.playEyeActivate === "function") {
          soundEngine.playEyeActivate();
        }
        if (
          (settings.eyeStyle === "mangekyo" || settings.eyeStyle === "dual_split") &&
          faceEye &&
          faceEye.valid
        ) {
          spawnCrowFeathers(faceEye.socket.x, faceEye.socket.y, faceEye.width, q.eyeMaxFeathers);
        }
      }
    },

    update(rawDt, time, faceState, coveredEyes, settings, quality = QUALITY_PRESETS.medium, soundEngine, meta = null) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;
      const mods = resolveEffectModifiers(
        meta,
        meta && meta.theme,
        lastVoiceBoost,
        (settings && settings.customBuilder) || lastBuilder
      );
      lastVoiceBoost = mods.voiceBoost;
      lastBuilder = mods.builder;

      const maxAmaterasu = Math.max(18, q.fireMaxFlames || 48);

      if (feathers.length > q.eyeMaxFeathers) {
        feathers.splice(0, feathers.length - q.eyeMaxFeathers);
      }
      if (amaterasuFlames.length > maxAmaterasu) {
        amaterasuFlames.splice(0, amaterasuFlames.length - maxAmaterasu);
      }

      const rawRight = Boolean(
        coveredEyes &&
          (coveredEyes.right ||
            (Array.isArray(coveredEyes) && coveredEyes.includes("right")))
      );
      const rawLeft = Boolean(
        coveredEyes &&
          (coveredEyes.left ||
            (Array.isArray(coveredEyes) && coveredEyes.includes("left")))
      );
      const bridgeCovered = Boolean(
        (coveredEyes && coveredEyes.bridgeCovered) ||
          (faceState && faceState.bridgeCovered)
      );
      const syncDual = Boolean(
        (settings && settings.dualEyeMode) ||
          (settings && settings.eyeStyle === "dual_split") ||
          bridgeCovered ||
          (rawRight && rawLeft)
      );

      const effectiveCovered = {
        right: syncDual ? rawRight || rawLeft || bridgeCovered : rawRight,
        left: syncDual ? rawRight || rawLeft || bridgeCovered : rawLeft,
      };

      let amaterasuTriggered = false;
      const amaterasuEnabled = !settings || settings.amaterasuEnabled !== false;
      const canAmaterasuStyle =
        settings && (settings.eyeStyle === "mangekyo" || settings.eyeStyle === "dual_split");

      for (const key of ["right", "left"]) {
        const ch = channels[key];
        const isNowCovered = effectiveCovered[key];
        const faceEye = faceState && faceState.eyes ? faceState.eyes[key] : null;

        if (isNowCovered) {
          this.triggerCover(key, faceEye, settings, q, soundEngine);
        } else {
          if (ch.covered && ch.intensity > 0.2) {
            ch.spinBoost = Math.max(ch.spinBoost, 0.85);
            ch.activateFlash = Math.max(ch.activateFlash, 0.72);
            if (
              (settings.eyeStyle === "mangekyo" || settings.eyeStyle === "dual_split") &&
              faceEye &&
              faceEye.valid
            ) {
              spawnCrowFeathers(faceEye.iris.x, faceEye.iris.y, faceEye.width, q.eyeMaxFeathers);
            }
          }
          ch.covered = false;
          if (settings.eyeLockMode === "auto") {
            ch.lockedOn = false;
            ch.holdTimer = Math.max(0, ch.holdTimer - dt);
          } else if (ch.holdTimer > 0) {
            ch.lockedOn = true;
          }
        }

        const shouldBeVisible =
          ch.covered || ch.holdTimer > 0 || (settings.eyeLockMode === "locked" && ch.lockedOn);

        const target = shouldBeVisible && faceEye && faceEye.valid ? 1 : 0;
        const fadeSpeed = shouldBeVisible ? 9.0 : 2.6;
        ch.intensity = lerp(ch.intensity, target, 1 - Math.exp(-fadeSpeed * dt));
        if (ch.intensity < 0.005 && !shouldBeVisible) ch.intensity = 0;

        ch.spinBoost = Math.max(0, ch.spinBoost - dt * 1.35);
        ch.activateFlash = Math.max(0, ch.activateFlash - dt * 2.4);
        ch.amaterasuCooldown = Math.max(0, ch.amaterasuCooldown - dt);

        // Amaterasu Hard-Blink Trigger (crimson tear + rising black obsidian flames)
        if (
          amaterasuEnabled &&
          canAmaterasuStyle &&
          ch.intensity > 0.32 &&
          !ch.covered &&
          faceEye &&
          faceEye.valid &&
          faceEye.hardBlinkPulse &&
          ch.amaterasuCooldown <= 0
        ) {
          amaterasuTriggered = true;
          ch.amaterasuCooldown = 1.4;
          ch.amaterasuTimer = 2.4;
          ch.bloodTearTimer = 2.8;
          ch.bloodTearProgress = 0.05;
          ch.spinBoost = Math.max(ch.spinBoost, 1.0);
          ch.activateFlash = Math.max(ch.activateFlash, 1.0);
          // Extend reveal timer so the viewer enjoys the full Amaterasu flourish
          ch.holdTimer = Math.max(ch.holdTimer, 2.5);

          for (let b = 0; b < 14; b++) {
            spawnAmaterasuFlame(faceEye.iris.x, faceEye.iris.y, faceEye.width, maxAmaterasu, true);
          }
          if (soundEngine && typeof soundEngine.playAmaterasuIgnite === "function") {
            soundEngine.playAmaterasuIgnite();
          }
        }

        if (ch.bloodTearTimer > 0) {
          ch.bloodTearTimer = Math.max(0, ch.bloodTearTimer - dt);
          ch.bloodTearProgress = clamp(ch.bloodTearProgress + dt * 1.4, 0, 1);
        }

        if (ch.amaterasuTimer > 0) {
          ch.amaterasuTimer = Math.max(0, ch.amaterasuTimer - dt);
          if (faceEye && faceEye.valid) {
            ch.amaterasuEmitAcc += 28 * dt;
            let count = Math.min(Math.floor(ch.amaterasuEmitAcc), 6);
            ch.amaterasuEmitAcc = Math.max(0, ch.amaterasuEmitAcc - Math.floor(ch.amaterasuEmitAcc));
            while (count-- > 0) {
              spawnAmaterasuFlame(faceEye.iris.x, faceEye.iris.y, faceEye.width, maxAmaterasu, false);
            }
          }
        }

        const spinRate = (IDLE_SPIN_RATE + ch.spinBoost * BURST_SPIN_RATE) * mods.swirlMult;
        ch.rotation += spinRate * dt;
      }

      // Track continuous active duration for Mangekyo / Dual-Split auto-Tsukuyomi trigger
      const isMangekyoLive =
        canAmaterasuStyle &&
        (channels.right.intensity > 0.3 ||
          channels.left.intensity > 0.3 ||
          channels.right.covered ||
          channels.left.covered);
      if (isMangekyoLive) {
        mangekyoHoldSeconds += dt;
      } else {
        mangekyoHoldSeconds = 0;
      }

      // Update drifting crow-feather silhouettes
      for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        f.age += dt;
        if (f.age >= f.life) {
          feathers.splice(i, 1);
          continue;
        }
        f.vy += 28 * mods.gravityMult * dt;
        f.vx *= Math.exp(-1.5 * dt);
        f.x += (f.vx + Math.sin(time * 5 + f.wobblePhase) * 28) * dt;
        f.y += f.vy * dt;
        f.rot += f.vRot * dt;
      }

      // Update rising Amaterasu obsidian-purple flames
      for (let i = amaterasuFlames.length - 1; i >= 0; i--) {
        const af = amaterasuFlames[i];
        af.age += dt;
        if (af.age >= af.life) {
          amaterasuFlames.splice(i, 1);
          continue;
        }
        af.vy -= 92 * mods.gravityMult * dt;
        af.vx *= Math.exp(-2.2 * dt);
        af.x += (af.vx + Math.sin(time * 11 * mods.swirlMult + af.seed) * af.wobbleAmp) * dt;
        af.y += af.vy * dt;
      }

      return { amaterasuTriggered, mangekyoHoldSeconds };
    },

    draw(ctx, time, faceState, settings, theme = null, meta = null) {
      if (!faceState || !faceState.eyes) return;

      const mods = resolveEffectModifiers(
        meta,
        theme,
        lastVoiceBoost,
        (settings && settings.customBuilder) || lastBuilder
      );
      const glowMult = mods.glowMult;

      for (const key of ["right", "left"]) {
        const ch = channels[key];
        const eye = faceState.eyes[key];
        if (!eye || !eye.valid || ch.intensity <= 0.008) continue;

        const sideStyle = resolveEyeStyleForSide(settings.eyeStyle, key);
        const glowCfg = getGlowConfig(sideStyle);

        const cx = ch.covered ? eye.socket.x : eye.iris.x;
        const cy = ch.covered ? eye.socket.y : eye.iris.y;
        const eyeW = Math.max(18, eye.width);
        const irisR = clamp(eye.irisRadius, eyeW * 0.22, eyeW * 0.36);
        const blinkFactor = ch.covered ? 0 : clamp(eye.blink, 0, 0.92);
        const openScaleY = clamp(1 - blinkFactor * 0.92, 0.08, 1);

        ctx.save();

        // 0. Style-specific periocular effects (Byakugan temple veins / Sage eyeshadow)
        if (!ch.covered) {
          if (sideStyle === "byakugan") {
            drawByakuganVeins(ctx, eye, key, ch.intensity, time);
          } else if (sideStyle === "sage") {
            drawSageEyeshadow(ctx, eye, ch.intensity);
          }
        }

        // 1. Subtle outer aura / dramatic chakra light peeking around covered fingers
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const pulse = 1 + 0.09 * Math.sin(time * 6.5) + ch.activateFlash * 0.48 + mods.voiceBoost * 0.2;
        const auraR = (ch.covered ? eyeW * 1.45 : eyeW * 0.95) * pulse * clamp(0.75 + 0.25 * glowMult, 0.65, 1.55);
        const auraAlpha = ch.covered
          ? clamp(ch.intensity * (0.68 + ch.activateFlash * 0.32) * glowMult, 0, 1)
          : clamp(ch.intensity * (0.36 + ch.activateFlash * 0.45) * openScaleY * glowMult, 0, 1);
        if (glowCfg.sprite) {
          ctx.globalAlpha = auraAlpha;
          ctx.drawImage(glowCfg.sprite, cx - auraR, cy - auraR, auraR * 2, auraR * 2);
        }

        // Extra radiant golden aura ring for Six Paths
        if (sideStyle === "six_paths" && !ch.covered && openScaleY > 0.15) {
          ctx.strokeStyle = `rgba(255, 224, 92, ${clamp(ch.intensity * 0.58 * openScaleY * glowMult, 0, 1)})`;
          ctx.lineWidth = Math.max(1.4, eyeW * 0.055);
          ctx.beginPath();
          ctx.arc(cx, cy, irisR * 1.42 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Piercing horizontal glowing slit flare peeking through fingers while covered
        if (ch.covered) {
          ctx.translate(cx, cy);
          ctx.rotate(eye.roll || 0);
          const flareW = eyeW * 1.18 * pulse;
          const flareH = Math.max(3, eyeW * 0.14);
          const slitGrad = ctx.createLinearGradient(-flareW, 0, flareW, 0);
          slitGrad.addColorStop(0.0, glowCfg.slitOuter);
          slitGrad.addColorStop(0.5, glowCfg.slitCenter);
          slitGrad.addColorStop(1.0, glowCfg.slitOuter);
          ctx.fillStyle = slitGrad;
          ctx.beginPath();
          ctx.ellipse(0, 0, flareW, flareH, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 2. Crisp procedural vector iris clipped inside the almond eyelid contour
        if (openScaleY > 0.12) {
          ctx.save();

          if (!ch.covered && eye.contour && eye.contour.length >= 6) {
            ctx.beginPath();
            ctx.moveTo(eye.contour[0].x, eye.contour[0].y);
            for (let i = 1; i < eye.contour.length; i++) {
              ctx.lineTo(eye.contour[i].x, eye.contour[i].y);
            }
            ctx.closePath();
            ctx.clip();
          }

          const irisAlpha = ch.covered ? ch.intensity * 0.56 : ch.intensity * 0.92;
          ctx.globalAlpha = clamp(irisAlpha, 0, 1);
          ctx.translate(cx, cy);
          ctx.rotate(eye.roll || 0);
          ctx.scale(1, openScaleY);

          // Subtle sclera glow tint around iris
          const sclR = irisR * 1.38;
          const sclGrad = ctx.createRadialGradient(0, 0, irisR * 0.65, 0, 0, sclR);
          sclGrad.addColorStop(0, glowCfg.sclera);
          sclGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = sclGrad;
          ctx.beginPath();
          ctx.arc(0, 0, sclR, 0, Math.PI * 2);
          ctx.fill();

          if (sideStyle === "rinnegan") {
            drawRinnegan(ctx, irisR, ch.rotation);
          } else if (sideStyle === "sharingan") {
            drawClassicSharingan(ctx, irisR, ch.rotation);
          } else if (sideStyle === "byakugan") {
            drawByakugan(ctx, irisR, ch.rotation);
          } else if (sideStyle === "sage") {
            drawSageMode(ctx, irisR);
          } else if (sideStyle === "six_paths") {
            drawSixPaths(ctx, irisR, ch.rotation);
          } else {
            drawMangekyoItachi(ctx, irisR, ch.rotation);
          }

          // Natural wet corneal specular glints
          ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
          ctx.beginPath();
          ctx.ellipse(
            -irisR * 0.34,
            -irisR * 0.34,
            irisR * 0.2,
            irisR * 0.12,
            -0.5,
            0,
            Math.PI * 2
          );
          ctx.fill();

          ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
          ctx.beginPath();
          ctx.arc(irisR * 0.3, irisR * 0.28, irisR * 0.08, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }

        // 2b. Dramatic Amaterasu crimson tear trail below eye corner
        if (!ch.covered && ch.bloodTearTimer > 0) {
          drawAmaterasuTear(ctx, eye, ch);
        }

        ctx.restore();
      }

      // 3. Rising Amaterasu dark obsidian flames with eerie magenta-violet rim glow
      if (amaterasuFlames.length > 0) {
        // Outer eerie violet-magenta aura pass (lighter)
        if (EXTRA_EYE_SPRITES.amaterasuRim) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = 0; i < amaterasuFlames.length; i++) {
            const af = amaterasuFlames[i];
            const t = af.age / af.life;
            const alpha = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.3);
            const r = af.size * lerp(1.15, 0.42, t) * 1.45;
            ctx.globalAlpha = clamp(alpha * 0.75, 0, 1);
            ctx.drawImage(EXTRA_EYE_SPRITES.amaterasuRim, af.x - r, af.y - r * 1.15, r * 2, r * 2.3);
          }
          ctx.restore();
        }

        // Inner obsidian-black flame tongue core (source-over so it burns pitch black!)
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        for (let i = 0; i < amaterasuFlames.length; i++) {
          const af = amaterasuFlames[i];
          const t = af.age / af.life;
          const alpha = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.2);
          const r = af.size * lerp(0.95, 0.26, t);
          ctx.globalAlpha = clamp(alpha * 0.94, 0, 1);
          ctx.fillStyle = "#08030c";
          ctx.beginPath();
          ctx.moveTo(af.x - r * 0.65, af.y + r * 0.3);
          ctx.quadraticCurveTo(af.x - r * 0.45, af.y - r * 0.7, af.x, af.y - r * 1.45);
          ctx.quadraticCurveTo(af.x + r * 0.45, af.y - r * 0.7, af.x + r * 0.65, af.y + r * 0.3);
          ctx.quadraticCurveTo(af.x, af.y + r * 0.78, af.x - r * 0.65, af.y + r * 0.3);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = `rgba(192, 38, 211, ${alpha * 0.72})`;
          ctx.lineWidth = Math.max(0.9, r * 0.14);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Drifting dark crow-feather silhouettes (Itachi Mangekyo flourish)
      for (let i = 0; i < feathers.length; i++) {
        const f = feathers[i];
        const t = f.age / f.life;
        const alpha = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.2);

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);

        const s = f.size;
        ctx.fillStyle = "#09070d";
        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.quadraticCurveTo(-s * 0.2, -s * 0.42, s, -s * 0.08);
        ctx.quadraticCurveTo(s * 0.1, s * 0.38, -s, 0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "rgba(239, 68, 68, 0.45)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      }
    },
  };
}
