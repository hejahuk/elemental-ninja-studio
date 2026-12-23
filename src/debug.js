/**
 * ============================================================================
 * HAND & EYE DEBUG OVERLAY RENDERER
 * ----------------------------------------------------------------------------
 * Draws both hands' 21 numbered landmarks & skeleton bones, 3D palm normal
 * arrows, cupped-hand scores, and face eye-tracking target rings + effective
 * trigger zones.
 *
 * Includes smart badge layout that staggers Hand 1 & Hand 2 pills and clamps
 * them safely above the bottom floating toolbar (`canvasHeight - 104`) so
 * debug labels never overlap each other or UI controls.
 * ============================================================================
 */

import { FACE_INDICES, TRACKING_CONFIG } from "./config.js";
import { clamp } from "./math.js";
import { getEyeTriggerRadius } from "./face.js";

/**
 * Renders the optional Hand & Eye tracking debug overlay onto `ctx`.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array} slots Persistent `[handSlot0, handSlot1]`
 * @param {object} faceState Persistent face state from `createFaceState()`
 * @param {object} settings Current studio settings (`eyeTriggerDistance`, etc.)
 * @param {{ width: number, height: number }} [viewSize] Optional CSS viewport dimensions
 */
export function drawDebugOverlay(ctx, slots, faceState, settings, viewSize = null) {
  ctx.save();

  // Derive CSS viewport dimensions cleanly even when `viewSize` is omitted
  const transform = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
  const dpr = transform && transform.a > 0 ? transform.a : 1;
  const canvasW = (viewSize && viewSize.width) || (ctx.canvas ? ctx.canvas.width / dpr : 1280);
  const canvasH = (viewSize && viewSize.height) || (ctx.canvas ? ctx.canvas.height / dpr : 720);

  // 1. Face eye target rings, almond contours, and effective trigger radii
  if (faceState && faceState.hasFace) {
    const { tipRadius } = getEyeTriggerRadius(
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

      // Iris target crosshair ring
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(eye.iris.x, eye.iris.y, Math.max(6, eye.irisRadius), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(
        `${FACE_INDICES[key].label} Eye (blink ${Math.round(eye.blink * 100)}%)`,
        eye.socket.x,
        eye.socket.y - eye.width * 0.65
      );
    }

    // Nose bridge rigid anchor dot
    ctx.fillStyle = "#a78bfa";
    ctx.beginPath();
    ctx.arc(faceState.noseBridge.x, faceState.noseBridge.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Both hands' 21 numbered dots, bones, and palm normal arrows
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

    // Prepare slot debug pill layout (staggered and safely clamped above bottom toolbar)
    const label = `H${slotIndex + 1} · ${slot.stableGesture} · cup ${(slot.cuppedScore * 100).toFixed(0)}%`;
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const tw = ctx.measureText(label).width + 16;
    const th = 22;

    // Keep safely clear of top status bar (y >= 68), Demo scene bar, and bottom floating toolbar (y <= canvasH - 144)
    const maxSafeY = Math.max(72, canvasH - 144);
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
    });
  }

  // 3. Resolve pairwise overlap between Hand 1 and Hand 2 debug pills
  if (pendingPills.length === 2) {
    const a = pendingPills[0];
    const b = pendingPills[1];
    const minHorizGap = (a.tw + b.tw) * 0.5 + 10;
    const minVertGap = 28;

    if (Math.abs(a.x - b.x) < minHorizGap && Math.abs(a.y - b.y) < minVertGap) {
      // Try separating vertically first (raise slot 0 pill above slot 1, staying clear of toolbar)
      const stackedTopY = clamp(Math.min(a.y, b.y) - minVertGap, 68, a.maxSafeY - minVertGap);
      a.y = stackedTopY;
      b.y = clamp(Math.max(b.y, stackedTopY + minVertGap), 68, b.maxSafeY);

      // Gentle outward horizontal nudge if hands are tightly side-by-side
      const leftPill = a.wristX <= b.wristX ? a : b;
      const rightPill = leftPill === a ? b : a;
      leftPill.x = clamp(leftPill.x - 16, leftPill.tw * 0.5 + 12, canvasW - leftPill.tw * 0.5 - 12);
      rightPill.x = clamp(rightPill.x + 16, rightPill.tw * 0.5 + 12, canvasW - rightPill.tw * 0.5 - 12);
    }
  }

  // 4. Paint resolved debug pills (with subtle connector line if shifted from wrist)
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

    ctx.fillStyle = "rgba(11, 11, 15, 0.90)";
    ctx.strokeStyle = pill.accent;
    ctx.lineWidth = 1.2;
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

  ctx.restore();
}
