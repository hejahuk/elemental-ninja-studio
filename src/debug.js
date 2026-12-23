/**
 * ============================================================================
 * HAND, FACE, MOUTH & COMBO DEBUG OVERLAY RENDERER
 * ----------------------------------------------------------------------------
 * Draws both hands' 21 numbered landmarks & skeleton bones, 3D palm normal
 * arrows, cupped-hand scores, punch/launch indicators, active fusion banner,
 * face eye-tracking target rings + Byakugan temple anchors + mouth jawOpen %.
 *
 * Includes smart badge layout that staggers Hand 1 & Hand 2 pills and clamps
 * them safely above the floating bottom toolbar (`canvasH - 108`)
 * so debug labels never overlap each other or UI controls.
 * ============================================================================
 */

import { FACE_INDICES, TRACKING_CONFIG } from "./config.js";
import { clamp } from "./math.js";
import { getEyeTriggerRadius } from "./face.js";

const FUSION_DEBUG_LABELS = {
  steam: "VAPOR STYLE (Fire + Water)",
  inferno: "INFERNO TORNADO (Fire + Wind)",
  storm: "STORM STYLE (Water + Lightning)",
  frost: "ICE STYLE (Water + Wind)",
  plasma: "PLASMA FLARE (Fire + Lightning)",
  odama: "ODAMA RASENGAN (2-Hand)",
  shadowClone: "SHADOW CLONE CROSS-SEAL",
};

/**
 * Renders the optional Hand, Eye, Mouth & Combo tracking debug overlay onto `ctx`.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array} slots Persistent `[handSlot0, handSlot1]`
 * @param {object} faceState Persistent face state from `createFaceState()`
 * @param {object} settings Current studio settings (`eyeTriggerDistance`, etc.)
 * @param {{ width: number, height: number }} [viewSize] Optional CSS viewport dimensions
 * @param {{ activeFusion?: string|null, fusionLabel?: string|null, voiceBoost?: number, micEnabled?: boolean }} [comboInfo] Optional active fusion state
 * @param {{ voiceBoost?: number, micBoost?: number, micEnabled?: boolean, isShouting?: boolean }} [extraInfo] Optional v3 telemetry (e.g. mic boost)
 */
export function drawDebugOverlay(
  ctx,
  slots,
  faceState,
  settings,
  viewSize = null,
  comboInfo = null,
  extraInfo = null
) {
  ctx.save();

  // Derive CSS viewport dimensions cleanly even when `viewSize` is omitted
  const transform = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const dpr = transform && transform.a > 0 ? transform.a : 1;
  const canvasW = (viewSize && viewSize.width) || (ctx.canvas ? ctx.canvas.width / dpr : 1280);
  const canvasH = (viewSize && viewSize.height) || (ctx.canvas ? ctx.canvas.height / dpr : 720);

  // 1. Face eye target rings, almond contours, temple anchors, nose bridge & mouth jawOpen
  if (faceState && faceState.hasFace) {
    const { tipRadius, bridgeRadius } = getEyeTriggerRadius(
      faceState.interEyeDist,
      settings ? settings.eyeTriggerDistance : 1.15
    );

    for (const key of ["right", "left"]) {
      const eye = faceState.eyes[key];
      if (!eye || !eye.valid) continue;

      // Effective 2-finger eye-cover trigger radius (dashed)
      ctx.strokeStyle = "rgba(239, 68, 68, 0.36)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(eye.socket.x, eye.socket.y, tipRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Almond eyelid contour
      if (eye.contour && eye.contour.length > 2) {
        ctx.strokeStyle = "rgba(34, 211, 238, 0.75)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(eye.contour[0].x, eye.contour[0].y);
        for (let i = 1; i < eye.contour.length; i++) {
          ctx.lineTo(eye.contour[i].x, eye.contour[i].y);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Byakugan temple/cheek anchor points
      if (eye.templeAnchors && eye.templeAnchors.length > 0) {
        ctx.fillStyle = "rgba(216, 180, 254, 0.85)";
        for (const tp of eye.templeAnchors) {
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Iris target crosshair ring
      ctx.strokeStyle = eye.hardBlinkPulse ? "#e879f9" : "#f43f5e";
      ctx.lineWidth = eye.hardBlinkPulse ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.arc(eye.iris.x, eye.iris.y, Math.max(6, eye.irisRadius), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const blinkTag = eye.hardBlinkPulse ? " · HARD BLINK!" : "";
      ctx.fillText(
        `${FACE_INDICES[key].label} Eye (blink ${Math.round(eye.blink * 100)}%${blinkTag})`,
        eye.socket.x,
        eye.socket.y - eye.width * 0.65
      );
    }

    // Nose bridge rigid anchor dot & dual-eye bridge ring
    ctx.fillStyle = faceState.bridgeCovered ? "#e879f9" : "#a78bfa";
    ctx.beginPath();
    ctx.arc(faceState.noseBridge.x, faceState.noseBridge.y, faceState.bridgeCovered ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();

    if (faceState.bridgeCovered) {
      ctx.strokeStyle = "rgba(232, 121, 249, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(faceState.noseBridge.x, faceState.noseBridge.y, bridgeRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Mouth tracking & jawOpen % indicator (for Fire Breath)
    const mouth = faceState.mouth;
    if (mouth && mouth.valid) {
      ctx.strokeStyle = mouth.fireBreathActive ? "#fb923c" : "rgba(251, 191, 36, 0.72)";
      ctx.lineWidth = mouth.fireBreathActive ? 2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(mouth.leftCorner.x, mouth.leftCorner.y);
      ctx.lineTo(mouth.upperLip.x, mouth.upperLip.y);
      ctx.lineTo(mouth.rightCorner.x, mouth.rightCorner.y);
      ctx.lineTo(mouth.lowerLip.x, mouth.lowerLip.y);
      ctx.closePath();
      ctx.stroke();

      const jawPct = Math.round(clamp(mouth.jawOpen || 0, 0, 1) * 100);
      const jawText = mouth.fireBreathActive
        ? `jawOpen ${jawPct}% · FIRE BREATH`
        : `jawOpen ${jawPct}%`;
      ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const jw = ctx.measureText(jawText).width + 14;
      const jh = 19;
      const jx = clamp(mouth.center.x, jw * 0.5 + 10, Math.max(jw * 0.5 + 10, canvasW - jw * 0.5 - 10));
      const jy = clamp(mouth.lowerLip.y + 18, 68, Math.max(72, canvasH - 108));

      ctx.fillStyle = mouth.fireBreathActive ? "rgba(124, 45, 18, 0.90)" : "rgba(11, 11, 15, 0.84)";
      ctx.strokeStyle = mouth.fireBreathActive ? "#fb923c" : "rgba(251, 191, 36, 0.6)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(jx - jw * 0.5, jy - jh * 0.5, jw, jh, 999);
      } else {
        ctx.rect(jx - jw * 0.5, jy - jh * 0.5, jw, jh);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = mouth.fireBreathActive ? "#ffedd5" : "#fef3c7";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(jawText, jx, jy + 0.5);
    }
  }

  // 1b. Subtle upper-body torso / shoulder & chest guide line (for Susanoo & Tailed-Beast Cloak lock)
  if (faceState && faceState.torso && faceState.torso.valid) {
    const t = faceState.torso;
    ctx.save();
    ctx.strokeStyle = "rgba(167, 139, 250, 0.44)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(t.leftShoulder.x, t.leftShoulder.y);
    ctx.lineTo(t.rightShoulder.x, t.rightShoulder.y);
    ctx.moveTo(t.neck.x, t.neck.y);
    ctx.lineTo(t.leftShoulder.x, t.leftShoulder.y);
    ctx.moveTo(t.neck.x, t.neck.y);
    ctx.lineTo(t.rightShoulder.x, t.rightShoulder.y);
    ctx.moveTo(t.neck.x, t.neck.y);
    ctx.lineTo(t.chestCenter.x, t.chestCenter.y);
    ctx.stroke();
    ctx.setLineDash([]);

    const torsoPts = [t.neck, t.leftShoulder, t.rightShoulder, t.chestCenter];
    ctx.fillStyle = "rgba(192, 132, 252, 0.78)";
    for (const pt of torsoPts) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(216, 180, 254, 0.85)";
    ctx.font = '600 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const torsoLabelY = clamp(t.chestCenter.y + 13, 68, Math.max(72, canvasH - 108));
    ctx.fillText("TORSO", t.chestCenter.x, torsoLabelY);
    ctx.restore();
  }

  // 2. Active Elemental Fusion Debug Pill (top-center, safely below status header)
  const fusionKey = comboInfo && (comboInfo.activeFusion || comboInfo.fusionLabel);
  if (fusionKey) {
    const fusionText = `FUSION · ${FUSION_DEBUG_LABELS[fusionKey] || String(fusionKey).toUpperCase()}`;
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const fw = ctx.measureText(fusionText).width + 20;
    const fh = 22;
    const fx = canvasW * 0.5;
    const fy = 74;

    ctx.fillStyle = "rgba(17, 12, 28, 0.92)";
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(fx - fw * 0.5, fy - fh * 0.5, fw, fh, 999);
    } else {
      ctx.rect(fx - fw * 0.5, fy - fh * 0.5, fw, fh);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f5d0fe";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fusionText, fx, fy + 0.5);
  }

  // 3. Both hands' 21 numbered dots, bones, palm normal arrows, and optional PINCH marker
  const slotColors = ["#a78bfa", "#38bdf8"];
  const pendingPills = [];

  for (let idx = 0; idx < slots.length; idx++) {
    const slot = slots[idx];
    if (!slot || !slot.active || !slot.points) continue;

    const slotIndex = typeof slot.index === "number" ? slot.index : idx;
    const pts = slot.points;
    const accent = slotColors[slotIndex % slotColors.length];

    // Skeleton bones
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.82;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const [a, b] of TRACKING_CONFIG.handConnections) {
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Palm normal vector arrow
    const p = slot.palmCenter;
    const nx = p.x + slot.palmNormal.x * 58 * slot.scaleFactor;
    const ny = p.y + slot.palmNormal.y * 58 * slot.scaleFactor;
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(nx, ny);
    ctx.stroke();

    const ang = Math.atan2(ny - p.y, nx - p.x);
    ctx.fillStyle = "#22d3ee";
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(nx - Math.cos(ang - 0.5) * 9, ny - Math.sin(ang - 0.5) * 9);
    ctx.lineTo(nx - Math.cos(ang + 0.5) * 9, ny - Math.sin(ang + 0.5) * 9);
    ctx.closePath();
    ctx.fill();

    // 21 numbered landmark dots
    ctx.font = '600 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const r = isTip ? 8.5 : 7;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? "#7C3AED" : "rgba(11, 11, 15, 0.9)";
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = isTip ? "#ede9fe" : accent;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(i), pt.x, pt.y + 0.5);
    }

    // Pinch Calligraphy marker (`PINCH`) when thumb (4) + index (8) pinch tightly
    if (slot.isPinching) {
      const pp =
        slot.pinchPoint && Number.isFinite(slot.pinchPoint.x) && Number.isFinite(slot.pinchPoint.y)
          ? slot.pinchPoint
          : { x: (pts[4].x + pts[8].x) * 0.5, y: (pts[4].y + pts[8].y) * 0.5 };
      const ringR = 13 + clamp(slot.pinchStrength || 0.5, 0, 1) * 4;

      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#fdf2f8";
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const pTag = "PINCH";
      const pw = ctx.measureText(pTag).width + 12;
      const ph = 18;
      const px = clamp(pp.x, pw * 0.5 + 8, Math.max(pw * 0.5 + 8, canvasW - pw * 0.5 - 8));
      const py = clamp(pp.y - ringR - 12, 68, Math.max(72, canvasH - 108));
      ctx.fillStyle = "rgba(80, 7, 36, 0.92)";
      ctx.strokeStyle = "#f472b6";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(px - pw * 0.5, py - ph * 0.5, pw, ph, 999);
      } else {
        ctx.rect(px - pw * 0.5, py - ph * 0.5, pw, ph);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fbcfe8";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pTag, px, py + 0.5);
    }

    // Prepare slot debug pill layout (staggered and safely clamped above floating bottom toolbar)
    const tags = [];
    if (slot.isPinching) {
      tags.push("PINCH");
    }
    if (slot.openFlick || (slot.openFlickCooldown || 0) > 0.35) {
      tags.push("FLICK");
    }
    if ((slot.punchImpulse || 0) > 0.12 || slot.punchTriggered) {
      tags.push(`PUNCH ${Math.round(clamp(slot.punchImpulse || 1, 0, 1) * 100)}%`);
    }
    if (slot.launchEvent || (slot.launchCooldown || 0) > 0.18) {
      tags.push("LAUNCH");
    }
    const extraSuffix = tags.length > 0 ? ` · ${tags.join(" · ")}` : "";
    const label = `H${slotIndex + 1} · ${slot.stableGesture} · cup ${(slot.cuppedScore * 100).toFixed(0)}%${extraSuffix}`;
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const tw = ctx.measureText(label).width + 16;
    const th = 22;

    // Keep safely clear of top status bar (y >= 68) and bottom floating toolbar (y <= canvasH - 108)
    const maxSafeY = Math.max(72, canvasH - 108);
    const preferredY = pts[0].y + 26 + slotIndex * 6;
    const clampedY = clamp(Math.min(preferredY, maxSafeY), 68, maxSafeY);
    const clampedX = clamp(pts[0].x, tw * 0.5 + 12, Math.max(tw * 0.5 + 12, canvasW - tw * 0.5 - 12));

    pendingPills.push({
      slotIndex,
      accent,
      label,
      tw,
      th,
      wristX: pts[0].x,
      wristY: pts[0].y,
      x: clampedX,
      y: clampedY,
      maxSafeY,
      highlight: tags.length > 0,
    });
  }

  // 4. Resolve pairwise overlap between Hand 1 and Hand 2 debug pills
  if (pendingPills.length === 2) {
    const a = pendingPills[0];
    const b = pendingPills[1];
    const minHorizGap = (a.tw + b.tw) * 0.5 + 10;
    const minVertGap = 28;

    if (Math.abs(a.x - b.x) < minHorizGap && Math.abs(a.y - b.y) < minVertGap) {
      const stackedTopY = clamp(Math.min(a.y, b.y) - minVertGap, 68, a.maxSafeY - minVertGap);
      a.y = stackedTopY;
      b.y = clamp(Math.max(b.y, stackedTopY + minVertGap), 68, b.maxSafeY);

      const leftPill = a.wristX <= b.wristX ? a : b;
      const rightPill = leftPill === a ? b : a;
      leftPill.x = clamp(leftPill.x - 16, leftPill.tw * 0.5 + 12, canvasW - leftPill.tw * 0.5 - 12);
      rightPill.x = clamp(rightPill.x + 16, rightPill.tw * 0.5 + 12, canvasW - rightPill.tw * 0.5 - 12);
    }
  }

  // 5. Paint resolved debug pills (with subtle connector line if shifted from wrist)
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const pill of pendingPills) {
    const distFromWrist = Math.hypot(pill.x - pill.wristX, pill.y - pill.wristY);
    if (distFromWrist > 38) {
      ctx.strokeStyle = pill.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pill.wristX, pill.wristY);
      ctx.lineTo(pill.x, pill.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = pill.highlight ? "rgba(42, 16, 62, 0.94)" : "rgba(11, 11, 15, 0.90)";
    ctx.strokeStyle = pill.highlight ? "#f472b6" : pill.accent;
    ctx.lineWidth = pill.highlight ? 1.5 : 1.2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(pill.x - pill.tw * 0.5, pill.y - pill.th * 0.5, pill.tw, pill.th, 999);
    } else {
      ctx.rect(pill.x - pill.tw * 0.5, pill.y - pill.th * 0.5, pill.tw, pill.th);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f4f4f8";
    ctx.fillText(pill.label, pill.x, pill.y + 0.5);
  }

  // 6. Optional Mic Boost % debug pill cleanly above floating bottom toolbar (`canvasH - 108`)
  const rawVoiceBoost =
    extraInfo && typeof extraInfo.voiceBoost === "number"
      ? extraInfo.voiceBoost
      : extraInfo && typeof extraInfo.micBoost === "number"
        ? extraInfo.micBoost
        : comboInfo && typeof comboInfo.voiceBoost === "number"
          ? comboInfo.voiceBoost
          : comboInfo && typeof comboInfo.micBoost === "number"
            ? comboInfo.micBoost
            : null;
  const micActive = Boolean(
    (extraInfo && (extraInfo.micEnabled || extraInfo.isShouting)) ||
      (comboInfo && comboInfo.micEnabled) ||
      (typeof rawVoiceBoost === "number" && rawVoiceBoost > 0.005)
  );

  if (micActive) {
    const boostPct = Math.round(clamp(rawVoiceBoost || 0, 0, 1) * 100);
    const isShouting = Boolean((extraInfo && extraInfo.isShouting) || boostPct >= 55);
    const micText = isShouting ? `Mic Boost ${boostPct}% · SHOUT!` : `Mic Boost ${boostPct}%`;
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const mw = ctx.measureText(micText).width + 18;
    const mh = 22;
    const maxSafeY = Math.max(72, canvasH - 108);
    const mx = clamp(canvasW - mw * 0.5 - 16, mw * 0.5 + 12, Math.max(mw * 0.5 + 12, canvasW - mw * 0.5 - 12));
    let my = maxSafeY;

    for (const pill of pendingPills) {
      if (Math.abs(mx - pill.x) < (mw + pill.tw) * 0.5 + 10 && Math.abs(my - pill.y) < 28) {
        my = clamp(my - 28, 68, maxSafeY);
      }
    }

    ctx.fillStyle = isShouting ? "rgba(124, 45, 18, 0.92)" : "rgba(11, 11, 15, 0.90)";
    ctx.strokeStyle = isShouting ? "#fb923c" : "#22d3ee";
    ctx.lineWidth = isShouting ? 1.5 : 1.2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(mx - mw * 0.5, my - mh * 0.5, mw, mh, 999);
    } else {
      ctx.rect(mx - mw * 0.5, my - mh * 0.5, mw, mh);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isShouting ? "#ffedd5" : "#cffafe";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(micText, mx, my + 0.5);
  }

  ctx.restore();
}
