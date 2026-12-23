/**
 * ============================================================================
 * FACE & EYE TRACKING WITH OCCLUSION FALLBACK & TIGHT PROXIMITY DETECTION
 * ----------------------------------------------------------------------------
 * Tracks iris centers (468, 473), almond eyelid contours, blink blendshapes,
 * and calibrates rigid head-relative eye offsets (via nose bridge, head roll,
 * eyebrows, and opposite eye) so covering an eye keeps the eye socket locked
 * cleanly behind/between the fingers.
 * ============================================================================
 */

import { FACE_INDICES, TRACKING_CONFIG } from "./config.js";
import { clamp, lerp, smoothFactor, dist2D } from "./math.js";
import { mapLandmarkToCanvas } from "./mapping.js";

/**
 * Creates the persistent face and dual-eye tracking state container.
 */
export function createFaceState() {
  const makeEye = () => ({
    valid: false,
    iris: { x: 0, y: 0 },
    socket: { x: 0, y: 0 },
    contour: [],
    width: 36,
    height: 14,
    irisRadius: 11,
    roll: 0,
    blink: 0,
    // Calibrated local offsets relative to nose-bridge + opposite-eye / brow rigid bases
    calibOppUV: null,  // { u, v } in opposite-eye basis
    calibNoseUV: null, // { u, v } in forehead-chin vertical head basis
    calibBrowOffset: null, // { u, v } relative to eyebrow in head basis
    calibWidthRatio: 0.34,
    calibIrisRatio: 0.115,
  });

  return {
    hasFace: false,
    missedMs: 999,
    rawLandmarks: null,
    blendshapes: {},
    interEyeDist: 100,
    headRoll: 0,
    noseBridge: { x: 0, y: 0 },
    noseTip: { x: 0, y: 0 },
    eyes: {
      right: makeEye(),
      left: makeEye(),
    },
    reset() {
      this.hasFace = false;
      this.missedMs = 999;
      this.rawLandmarks = null;
      this.blendshapes = {};
      this.eyes.right = makeEye();
      this.eyes.left = makeEye();
    },
  };
}

/**
 * Updates face and eye geometry from raw 478-point FaceLandmarker landmarks.
 * Maintains a 1200 ms face-loss grace period while Eye Mode is active
 * (650 ms otherwise) and reconstructs occluded eyes using rigid head anchors.
 *
 * @param {object} faceState Persistent state created by `createFaceState()`
 * @param {number} dt Clamped delta time in seconds
 * @param {object} cover Cover transform from `getCoverTransform()`
 * @param {boolean} mirrored Whether video/canvas is horizontally mirrored
 * @param {{ right?: boolean, left?: boolean }} [occludedEyes] Eyes currently covered by a hand
 * @param {boolean} [eyeEffectActive=false] True when an anime eye VFX is visible/active
 */
export function updateFaceFromLandmarks(
  faceState,
  dt,
  cover,
  mirrored,
  occludedEyes = { right: false, left: false },
  eyeEffectActive = false
) {
  const lms = faceState.rawLandmarks;
  const anyOccluded = Boolean(occludedEyes && (occludedEyes.right || occludedEyes.left));

  if (!lms || lms.length < 478) {
    faceState.missedMs += dt * 1000;
    const graceMs =
      eyeEffectActive || anyOccluded
        ? TRACKING_CONFIG.faceGraceActiveMs
        : TRACKING_CONFIG.faceGraceIdleMs;
    if (faceState.missedMs > graceMs) {
      faceState.hasFace = false;
    }
    return;
  }

  faceState.missedMs = 0;
  const smoothA = smoothFactor(TRACKING_CONFIG.faceSmoothSpeed, dt);
  const mapPt = (idx) => mapLandmarkToCanvas(lms[idx], cover, mirrored);

  const bridge = mapPt(FACE_INDICES.noseBridge);
  const noseTip = mapPt(FACE_INDICES.noseTip);
  const forehead = mapPt(FACE_INDICES.forehead);
  const chin = mapPt(FACE_INDICES.chin);

  if (!faceState.hasFace) {
    faceState.noseBridge = { x: bridge.x, y: bridge.y };
    faceState.noseTip = { x: noseTip.x, y: noseTip.y };
  } else {
    faceState.noseBridge.x = lerp(faceState.noseBridge.x, bridge.x, smoothA);
    faceState.noseBridge.y = lerp(faceState.noseBridge.y, bridge.y, smoothA);
    faceState.noseTip.x = lerp(faceState.noseTip.x, noseTip.x, smoothA);
    faceState.noseTip.y = lerp(faceState.noseTip.y, noseTip.y, smoothA);
  }

  // Compute raw measurements for both eyes first
  const rawEyes = {};
  for (const key of ["right", "left"]) {
    const def = FACE_INDICES[key];
    const outer = mapPt(def.outer);
    const inner = mapPt(def.inner);
    const top = mapPt(def.top);
    const bottom = mapPt(def.bottom);
    const brow = mapPt(def.brow);
    const irisCenter = mapPt(def.irisCenter);
    const contour = def.contour.map(mapPt);

    // Measure iris radius from perimeter ring landmarks (469..472 or 474..477)
    let ringDistSum = 0;
    for (const rIdx of def.irisRing) {
      ringDistSum += dist2D(irisCenter, mapPt(rIdx));
    }
    const irisRadius = ringDistSum / def.irisRing.length;
    const width = dist2D(outer, inner);
    const height = dist2D(top, bottom);
    const socket = { x: (outer.x + inner.x) * 0.5, y: (outer.y + inner.y) * 0.5 };

    // Combine blendshape blink score + geometric Eye Aspect Ratio (EAR) for snappy blink response
    const bsBlink = faceState.blendshapes[def.blendshape] ?? 0;
    const ear = width > 1 ? height / width : 0.28;
    const earBlink = clamp((0.23 - ear) / 0.13, 0, 1);
    const blink = clamp(Math.max(bsBlink, earBlink * 0.85), 0, 1);

    rawEyes[key] = {
      outer,
      inner,
      top,
      bottom,
      brow,
      irisCenter,
      socket,
      contour,
      width,
      height,
      irisRadius,
      blink,
    };
  }

  const measuredInterEye = dist2D(rawEyes.right.socket, rawEyes.left.socket);
  const bothUnoccluded = !occludedEyes.right && !occludedEyes.left;

  if (bothUnoccluded && measuredInterEye > 16) {
    faceState.interEyeDist = faceState.hasFace
      ? lerp(faceState.interEyeDist, measuredInterEye, smoothFactor(10, dt))
      : measuredInterEye;
  }

  // Rigid forehead -> chin head vertical axis (stays steady even when one eye is blocked)
  const vX = chin.x - forehead.x;
  const vY = chin.y - forehead.y;
  const vLen = Math.hypot(vX, vY) || 1;
  const uy = { x: vX / vLen, y: vY / vLen };
  const ux = { x: -uy.y, y: uy.x }; // Perpendicular head-horizontal axis
  const noseHeadRoll = Math.atan2(uy.y, uy.x) - Math.PI * 0.5;
  faceState.headRoll = faceState.hasFace
    ? lerp(faceState.headRoll, noseHeadRoll, smoothFactor(12, dt))
    : noseHeadRoll;

  // Update each eye, using rigid-head occlusion fallback whenever a hand covers that eye
  for (const key of ["right", "left"]) {
    const otherKey = key === "right" ? "left" : "right";
    const eye = faceState.eyes[key];
    const raw = rawEyes[key];
    const rawOther = rawEyes[otherKey];
    const isOccluded = Boolean(occludedEyes[key]);
    const otherVisible = !occludedEyes[otherKey];

    if (!isOccluded) {
      // Calibrate rigid head-relative offsets while the eye is clearly visible
      const dxN = raw.socket.x - bridge.x;
      const dyN = raw.socket.y - bridge.y;
      const noseU = (dxN * ux.x + dyN * ux.y) / vLen;
      const noseV = (dxN * uy.x + dyN * uy.y) / vLen;
      eye.calibNoseUV = eye.calibNoseUV
        ? { u: lerp(eye.calibNoseUV.u, noseU, 0.15), v: lerp(eye.calibNoseUV.v, noseV, 0.15) }
        : { u: noseU, v: noseV };

      // Calibrate eyebrow-to-socket offset in head basis
      const dxB = raw.socket.x - raw.brow.x;
      const dyB = raw.socket.y - raw.brow.y;
      const browU = (dxB * ux.x + dyB * ux.y) / vLen;
      const browV = (dxB * uy.x + dyB * uy.y) / vLen;
      eye.calibBrowOffset = eye.calibBrowOffset
        ? { u: lerp(eye.calibBrowOffset.u, browU, 0.15), v: lerp(eye.calibBrowOffset.v, browV, 0.15) }
        : { u: browU, v: browV };

      if (otherVisible) {
        const ox = rawOther.socket.x - bridge.x;
        const oy = rawOther.socket.y - bridge.y;
        const oLen = Math.hypot(ox, oy) || 1;
        const oux = ox / oLen;
        const ouy = oy / oLen;
        const opx = -ouy;
        const opy = oux;
        const oppU = (dxN * oux + dyN * ouy) / oLen;
        const oppV = (dxN * opx + dyN * opy) / oLen;
        eye.calibOppUV = eye.calibOppUV
          ? { u: lerp(eye.calibOppUV.u, oppU, 0.15), v: lerp(eye.calibOppUV.v, oppV, 0.15) }
          : { u: oppU, v: oppV };
      }

      if (faceState.interEyeDist > 16) {
        eye.calibWidthRatio = lerp(eye.calibWidthRatio, raw.width / faceState.interEyeDist, 0.12);
        eye.calibIrisRatio = lerp(eye.calibIrisRatio, raw.irisRadius / faceState.interEyeDist, 0.12);
      }

      // Smooth direct iris & socket tracking
      if (!eye.valid) {
        eye.iris = { x: raw.irisCenter.x, y: raw.irisCenter.y };
        eye.socket = { x: raw.socket.x, y: raw.socket.y };
        eye.width = raw.width;
        eye.height = raw.height;
        eye.irisRadius = raw.irisRadius;
        eye.contour = raw.contour.map((p) => ({ x: p.x, y: p.y }));
      } else {
        eye.iris.x = lerp(eye.iris.x, raw.irisCenter.x, smoothA);
        eye.iris.y = lerp(eye.iris.y, raw.irisCenter.y, smoothA);
        eye.socket.x = lerp(eye.socket.x, raw.socket.x, smoothA);
        eye.socket.y = lerp(eye.socket.y, raw.socket.y, smoothA);
        eye.width = lerp(eye.width, raw.width, smoothA);
        eye.height = lerp(eye.height, raw.height, smoothA);
        eye.irisRadius = lerp(eye.irisRadius, raw.irisRadius, smoothA);
        if (eye.contour.length === raw.contour.length) {
          for (let i = 0; i < raw.contour.length; i++) {
            eye.contour[i].x = lerp(eye.contour[i].x, raw.contour[i].x, smoothA);
            eye.contour[i].y = lerp(eye.contour[i].y, raw.contour[i].y, smoothA);
          }
        } else {
          eye.contour = raw.contour.map((p) => ({ x: p.x, y: p.y }));
        }
      }
      eye.roll = faceState.headRoll;
      eye.blink = lerp(eye.blink, raw.blink, smoothFactor(26, dt));
      eye.valid = true;
    } else if (eye.valid) {
      // OCCLUSION FALLBACK: reconstruct covered eye socket rigidly from visible anchors
      let estX = eye.socket.x;
      let estY = eye.socket.y;

      if (otherVisible && eye.calibOppUV) {
        const ox = rawOther.socket.x - bridge.x;
        const oy = rawOther.socket.y - bridge.y;
        const oLen = Math.hypot(ox, oy) || 1;
        const oux = ox / oLen;
        const ouy = oy / oLen;
        const opx = -ouy;
        const opy = oux;
        estX = bridge.x + (oux * eye.calibOppUV.u + opx * eye.calibOppUV.v) * oLen;
        estY = bridge.y + (ouy * eye.calibOppUV.u + opy * eye.calibOppUV.v) * oLen;
      } else if (eye.calibNoseUV) {
        estX = bridge.x + (ux.x * eye.calibNoseUV.u + uy.x * eye.calibNoseUV.v) * vLen;
        estY = bridge.y + (ux.y * eye.calibNoseUV.u + uy.y * eye.calibNoseUV.v) * vLen;
      } else if (eye.calibBrowOffset) {
        estX = raw.brow.x + (ux.x * eye.calibBrowOffset.u + uy.x * eye.calibBrowOffset.v) * vLen;
        estY = raw.brow.y + (ux.y * eye.calibBrowOffset.u + uy.y * eye.calibBrowOffset.v) * vLen;
      }

      // Blend 85% rigid anchor estimate + 15% MediaPipe inferred socket for ultra-steady lock
      const targetX = lerp(estX, raw.socket.x, 0.15);
      const targetY = lerp(estY, raw.socket.y, 0.15);
      const occAlpha = smoothFactor(14, dt);
      eye.socket.x = lerp(eye.socket.x, targetX, occAlpha);
      eye.socket.y = lerp(eye.socket.y, targetY, occAlpha);
      eye.iris.x = lerp(eye.iris.x, eye.socket.x, occAlpha);
      eye.iris.y = lerp(eye.iris.y, eye.socket.y, occAlpha);
      eye.roll = faceState.headRoll;
      eye.blink = lerp(eye.blink, 0, occAlpha);
    }
  }

  faceState.hasFace = true;
}

/**
 * Computes the effective pixel trigger radii and vertical eye-band bounds
 * used by both `checkHandEyeProximity()` and `drawDebugOverlay()`.
 */
export function getEyeTriggerRadius(interEyeDist, triggerMultiplier = 1.15) {
  const interEye = clamp(interEyeDist || 100, 42, 260);
  const mult = clamp(triggerMultiplier || 1.15, 0.5, 1.8);
  return {
    // Tightened radius for 2-finger tips (8 & 12) directly over an eye socket
    tipRadius: interEye * mult * 0.62,
    // Tighter radius for a flat open palm covering directly over an eye socket
    palmRadius: interEye * mult * 0.55,
    // Vertical band guard: fingertips/palm must sit genuinely near eye height
    maxTipVertical: interEye * 0.85,
    maxPalmVertical: interEye * 0.72,
  };
}

/**
 * Checks whether a hand's index/middle fingertips (8, 12) OR flat palm center
 * are genuinely positioned right in front of either eye socket.
 *
 * Tightly bounded in both radial distance and vertical eye-band (`y`) so hands
 * held below the face (Water, Rasengan, Odama) NEVER falsely trigger `eye_cover`.
 */
export function checkHandEyeProximity(points, palmCenter, faceState, triggerMultiplier = 1.15) {
  if (!faceState || !faceState.hasFace || !points || points.length < 21) return null;

  const { tipRadius, palmRadius, maxTipVertical, maxPalmVertical } = getEyeTriggerRadius(
    faceState.interEyeDist,
    triggerMultiplier
  );

  const tip8 = points[8];
  const tip12 = points[12];
  const tipsMid = { x: (tip8.x + tip12.x) * 0.5, y: (tip8.y + tip12.y) * 0.5 };

  let best = null;

  for (const key of ["right", "left"]) {
    const eye = faceState.eyes[key];
    if (!eye || !eye.valid) continue;

    // 1. Check 2-finger tips (8, 12, and their midpoint) within tight radius AND eye vertical band
    const dTip8 = dist2D(tip8, eye.socket);
    const dTip12 = dist2D(tip12, eye.socket);
    const dMid = dist2D(tipsMid, eye.socket);

    const tip8InBand = dTip8 <= tipRadius && Math.abs(tip8.y - eye.socket.y) <= maxTipVertical;
    const tip12InBand = dTip12 <= tipRadius && Math.abs(tip12.y - eye.socket.y) <= maxTipVertical;
    const midInBand = dMid <= tipRadius && Math.abs(tipsMid.y - eye.socket.y) <= maxTipVertical;
    const tipsClose = tip8InBand || tip12InBand || midInBand;

    // 2. Check palm center directly over the eye socket (for flat open palm covering)
    const dPalm = dist2D(palmCenter, eye.socket);
    const palmClose = dPalm <= palmRadius && Math.abs(palmCenter.y - eye.socket.y) <= maxPalmVertical;

    if (!tipsClose && !palmClose) continue;

    const minDist = Math.min(
      tip8InBand ? dTip8 : Infinity,
      tip12InBand ? dTip12 : Infinity,
      midInBand ? dMid : Infinity,
      palmClose ? dPalm : Infinity
    );

    if (!best || minDist < best.dist) {
      best = {
        eyeKey: key,
        dist: minDist,
        tipsClose,
        palmClose,
      };
    }
  }

  return best;
}
