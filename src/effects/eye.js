/**
 * Anime Dojutsu Eye Effect Module (Itachi Mangekyo Sharingan, Classic Sharingan, Rinnegan)
 *
 * How it works & renders:
 *   1. Tracks independent channels for the viewer's `right` and `left` eyes, supporting both
 *      "Auto Reveal" (holds for `settings.eyeRevealSeconds` after hand pulls away) and
 *      "Keep Locked On" (stays active once triggered).
 *   2. While a hand covers the eye socket, renders a pulsing crimson/purple chakra aura plus a
 *      piercing slit glow peeking through fingers using the occlusion-estimated socket position.
 *   3. When uncovered, clips cleanly inside the real almond eyelid contour polygon, applies
 *      blink vertical squashing (`openScaleY`), renders crisp procedural vector iris geometry,
 *      and adds wet corneal specular glints.
 *   4. In Itachi Mangekyo mode, bursts drifting dark crow-feather silhouettes on activation and reveal.
 *
 * How to tweak:
 *   - Idle vs reveal spin speed: adjust `IDLE_SPIN_RATE` and `BURST_SPIN_RATE` below.
 *   - Feather cap: tune `eyeMaxFeathers` inside `QUALITY_PRESETS` in `src/config.js`.
 */

import { QUALITY_PRESETS } from "../config.js";
import { clamp, lerp, randRange, SPRITES } from "../math.js";

const MAX_DT = 0.05;
const IDLE_SPIN_RATE = 0.72;
const BURST_SPIN_RATE = 8.5;

export function createEyeEffectModule() {
  const feathers = [];

  function createEyeChannel() {
    return {
      intensity: 0,
      covered: false,
      holdTimer: 0,
      lockedOn: false,
      rotation: 0,
      spinBoost: 0,
      activateFlash: 0,
    };
  }

  const channels = {
    right: createEyeChannel(),
    left: createEyeChannel(),
  };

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

  function drawMangekyoItachi(ctx, r, rot) {
    // Rich glowing crimson gradient iris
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

    // Iconic Itachi Mangekyo 3-blade curved black pinwheel + connecting inner ring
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

    // Crimson pupil core inside dark central hub
    ctx.fillStyle = "#08060a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ff2e34";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Crisp dark outer limbal border ring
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

    // Fine dark tomoe orbit track ring
    ctx.strokeStyle = "rgba(15, 4, 8, 0.86)";
    ctx.lineWidth = Math.max(1.0, r * 0.065);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
    ctx.stroke();

    // 3 orbiting comma-shaped black tomoe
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

    // Crisp black center pupil
    ctx.fillStyle = "#08050a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark outer limbal border ring
    ctx.strokeStyle = "#120306";
    ctx.lineWidth = Math.max(1.4, r * 0.12);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawRinnegan(ctx, r, rot) {
    // Pale lavender-purple luminescent iris
    const irisGrad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    irisGrad.addColorStop(0.0, "#f3e8ff");
    irisGrad.addColorStop(0.45, "#d8b4fe");
    irisGrad.addColorStop(0.82, "#a855f7");
    irisGrad.addColorStop(1.0, "#4c1d95");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Sharp concentric dark purple ripple rings with subtle breathing pulse
    ctx.strokeStyle = "#1e0a36";
    ctx.lineWidth = Math.max(1.1, r * 0.062);
    const rippleShift = Math.sin(rot * 1.5) * 0.025;
    for (const frac of [0.34, 0.56, 0.78, 0.96]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * clamp(frac + rippleShift, 0.22, 0.97), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crisp dark purple center pupil
    ctx.fillStyle = "#140624";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    reset() {
      feathers.length = 0;
      for (const key of ["right", "left"]) {
        channels[key] = createEyeChannel();
      }
    },

    isAnyActive() {
      return channels.right.intensity > 0.04 || channels.left.intensity > 0.04;
    },

    getStatusSummary(eyeStyle) {
      const rOn = channels.right.intensity > 0.15;
      const lOn = channels.left.intensity > 0.15;
      if (!rOn && !lOn) return { label: "Off", state: "idle" };
      const styleShort =
        eyeStyle === "rinnegan"
          ? "Rinnegan"
          : eyeStyle === "sharingan"
            ? "Sharingan"
            : "Mangekyō";
      const side = rOn && lOn ? "Both" : rOn ? "R" : "L";
      return {
        label: `${styleShort} (${side})`,
        state: eyeStyle === "rinnegan" ? "rinnegan" : "mangekyo",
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
        if (settings.eyeStyle === "mangekyo" && faceEye && faceEye.valid) {
          spawnCrowFeathers(faceEye.socket.x, faceEye.socket.y, faceEye.width, q.eyeMaxFeathers);
        }
      }
    },

    update(rawDt, time, faceState, coveredEyes, settings, quality = QUALITY_PRESETS.medium, soundEngine) {
      const dt = clamp(rawDt, 0.0001, MAX_DT);
      const q = quality || QUALITY_PRESETS.medium;

      if (feathers.length > q.eyeMaxFeathers) {
        feathers.splice(0, feathers.length - q.eyeMaxFeathers);
      }

      for (const key of ["right", "left"]) {
        const ch = channels[key];
        const isNowCovered = Boolean(coveredEyes && coveredEyes[key]);
        const faceEye = faceState && faceState.eyes ? faceState.eyes[key] : null;

        if (isNowCovered) {
          this.triggerCover(key, faceEye, settings, q, soundEngine);
        } else {
          // Hand just pulled away -> trigger dramatic reveal spin & crow-feather flourish
          if (ch.covered && ch.intensity > 0.2) {
            ch.spinBoost = Math.max(ch.spinBoost, 0.85);
            ch.activateFlash = Math.max(ch.activateFlash, 0.72);
            if (settings.eyeStyle === "mangekyo" && faceEye && faceEye.valid) {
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

        const spinRate = IDLE_SPIN_RATE + ch.spinBoost * BURST_SPIN_RATE;
        ch.rotation += spinRate * dt;
      }

      // Update drifting crow-feather silhouettes
      for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        f.age += dt;
        if (f.age >= f.life) {
          feathers.splice(i, 1);
          continue;
        }
        f.vy += 28 * dt;
        f.vx *= Math.exp(-1.5 * dt);
        f.x += (f.vx + Math.sin(time * 5 + f.wobblePhase) * 28) * dt;
        f.y += f.vy * dt;
        f.rot += f.vRot * dt;
      }
    },

    draw(ctx, time, faceState, settings) {
      if (!faceState || !faceState.eyes) return;
      const isRinnegan = settings.eyeStyle === "rinnegan";
      const glowSprite = isRinnegan ? SPRITES.eyePurpleGlow : SPRITES.eyeRedGlow;

      for (const key of ["right", "left"]) {
        const ch = channels[key];
        const eye = faceState.eyes[key];
        if (!eye || !eye.valid || ch.intensity <= 0.008) continue;

        // Use real iris when uncovered, or occlusion-estimated socket center when hand covers eye
        const cx = ch.covered ? eye.socket.x : eye.iris.x;
        const cy = ch.covered ? eye.socket.y : eye.iris.y;
        const eyeW = Math.max(18, eye.width);
        const irisR = clamp(eye.irisRadius, eyeW * 0.22, eyeW * 0.36);
        const blinkFactor = ch.covered ? 0 : clamp(eye.blink, 0, 0.92);
        const openScaleY = clamp(1 - blinkFactor * 0.92, 0.08, 1);

        ctx.save();

        // 1. Subtle outer aura / dramatic chakra light peeking around covered fingers
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const pulse = 1 + 0.09 * Math.sin(time * 6.5) + ch.activateFlash * 0.48;
        const auraR = (ch.covered ? eyeW * 1.45 : eyeW * 0.95) * pulse;
        const auraAlpha = ch.covered
          ? clamp(ch.intensity * (0.68 + ch.activateFlash * 0.32), 0, 1)
          : clamp(ch.intensity * (0.36 + ch.activateFlash * 0.45) * openScaleY, 0, 1);
        ctx.globalAlpha = auraAlpha;
        ctx.drawImage(glowSprite, cx - auraR, cy - auraR, auraR * 2, auraR * 2);

        // Piercing horizontal glowing slit flare peeking through fingers while covered
        if (ch.covered) {
          ctx.translate(cx, cy);
          ctx.rotate(eye.roll || 0);
          const flareW = eyeW * 1.18 * pulse;
          const flareH = Math.max(3, eyeW * 0.14);
          const slitGrad = ctx.createLinearGradient(-flareW, 0, flareW, 0);
          slitGrad.addColorStop(0.0, isRinnegan ? "rgba(192, 132, 252, 0)" : "rgba(255, 60, 60, 0)");
          slitGrad.addColorStop(
            0.5,
            isRinnegan ? "rgba(232, 196, 255, 0.92)" : "rgba(255, 92, 92, 0.95)"
          );
          slitGrad.addColorStop(1.0, isRinnegan ? "rgba(192, 132, 252, 0)" : "rgba(255, 60, 60, 0)");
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

          const irisAlpha = ch.covered ? ch.intensity * 0.56 : ch.intensity * 0.9;
          ctx.globalAlpha = clamp(irisAlpha, 0, 1);
          ctx.translate(cx, cy);
          ctx.rotate(eye.roll || 0);
          ctx.scale(1, openScaleY);

          // Subtle sclera glow tint around iris
          const sclR = irisR * 1.38;
          const sclGrad = ctx.createRadialGradient(0, 0, irisR * 0.65, 0, 0, sclR);
          sclGrad.addColorStop(
            0,
            isRinnegan ? "rgba(192, 132, 252, 0.42)" : "rgba(239, 32, 42, 0.42)"
          );
          sclGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = sclGrad;
          ctx.beginPath();
          ctx.arc(0, 0, sclR, 0, Math.PI * 2);
          ctx.fill();

          if (settings.eyeStyle === "rinnegan") {
            drawRinnegan(ctx, irisR, ch.rotation);
          } else if (settings.eyeStyle === "sharingan") {
            drawClassicSharingan(ctx, irisR, ch.rotation);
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

        ctx.restore();
      }

      // 3. Drifting dark crow-feather silhouettes (Itachi Mangekyo flourish)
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
