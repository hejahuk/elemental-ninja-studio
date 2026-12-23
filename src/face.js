/**
 * ============================================================================
 * FACE, EYE, MOUTH & TEMPLE TRACKING WITH OCCLUSION FALLBACK
 * ----------------------------------------------------------------------------
 * Tracks iris centers (468, 473), almond eyelid contours, blink blendshapes,
 * hard-blink pulses (Amaterasu), Byakugan temple vein anchors, mouth jawOpen
 * (Fire Breath), dual-eye / nose-bridge cover detection, and rigid head-relative
 * eye occlusion reconstruction.
 * ============================================================================
 */

import { FACE_INDICES, TRACKING_CONFIG } from "./config.js";
import { clamp, lerp, smoothFactor, dist2D } from "./math.js";
import { mapLandmarkToCanvas } from "./mapping.js";

/**
 * Creates the persistent face, dual-eye, temple-anchor, and mouth tracking state.
 */
export function createFaceState() {
  const makeEye = () => ({
    valid: false,
    iris: { x: 0, y: 0 },
    socket: { x: 0, y: 0 },
    contour: [],
    templeAnchors: [], // Outer temple / cheek anchors for Byakugan radial veins
    width: 36,
    height: 14,
    irisRadius: 11,
    roll: 0,
    blink: 0,
    prevBlink: 0,
    hardBlinkPulse: false,
    hardBlinkCooldown: 0,
    blinkArmed: true,
    // Calibrated local offsets relative to nose-bridge + opposite-eye / brow rigid bases
    calibOppUV: null,
    calibNoseUV: null,
    calibBrowOffset: null,
    calibWidthRatio: 0.34,
    calibIrisRatio: 0.115,
  });

  const makeMouth = () => ({
    valid: false,
    center: { x: 0, y: 0 },
    upperLip: { x: 0, y: 0 },
    lowerLip: { x: 0, y: 0 },
    leftCorner: { x: 0, y: 0 },
    rightCorner: { x: 0, y: 0 },
    width: 48,
    height: 8,
    jawOpen: 0,
    fireBreathActive: false,
  });

  const makeTorso = () => ({
    valid: false,
    neck: { x: 0, y: 0 },
    leftShoulder: { x: 0, y: 0 },
    rightShoulder: { x: 0, y: 0 },
    chestCenter: { x: 0, y: 0 },
    width: 260,
    height: 220,
    roll: 0,
  });

  return {
    hasFace: false,
    missedMs: 999,
    rawLandmarks: null,
    blendshapes: {},
    interEyeDist: 100,
    headRoll: 0,
    noseBridge: { x: 0, y: 0 },
    noseUpper: { x: 0, y: 0 },
    noseTip: { x: 0, y: 0 },
    coveredEyes: [],
    bridgeCovered: false,
    eyes: {
      right: makeEye(),
      left: makeEye(),
    },
    mouth: makeMouth(),
    torso: makeTorso(),
    reset() {
      this.hasFace = false;
      this.missedMs = 999;
      this.rawLandmarks = null;
      this.blendshapes = {};
      this.coveredEyes = [];
      this.bridgeCovered = false;
      this.eyes.right = makeEye();
      this.eyes.left = makeEye();
      this.mouth = makeMouth();
      this.torso = makeTorso();
    },
  };
}

/**
 * Updates face, eye, temple, hard-blink, mouth, and upper-body torso geometry
 * from raw 478-point FaceLandmarker landmarks. Maintains a 1200 ms face-loss
 * grace period while Eye Mode is active (650 ms otherwise), smooth torso hold
 * grace, and reconstructs occluded eyes using rigid head anchors.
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

  // Always reset per-frame hard blink pulses & advance cooldowns
  for (const key of ["right", "left"]) {
    const eye = faceState.eyes[key];
    if (eye) {
      eye.hardBlinkPulse = false;
      eye.hardBlinkCooldown = Math.max(0, (eye.hardBlinkCooldown || 0) - dt);
    }
  }

  if (!lms || lms.length < 478) {
    faceState.missedMs += dt * 1000;
    const graceMs =
      eyeEffectActive || anyOccluded
        ? TRACKING_CONFIG.faceGraceActiveMs
        : TRACKING_CONFIG.faceGraceIdleMs;
    if (faceState.missedMs > graceMs) {
      faceState.hasFace = false;
      if (faceState.mouth) {
        faceState.mouth.valid = false;
        faceState.mouth.jawOpen = lerp(faceState.mouth.jawOpen || 0, 0, smoothFactor(10, dt));
        faceState.mouth.fireBreathActive = false;
      }
    }
    const torsoGraceMs = Math.max(graceMs, 950);
    if (faceState.torso && faceState.missedMs > torsoGraceMs) {
      faceState.torso.valid = false;
    }
    return;
  }

  faceState.missedMs = 0;
  const smoothA = smoothFactor(TRACKING_CONFIG.faceSmoothSpeed, dt);
  const mapPt = (idx) => mapLandmarkToCanvas(lms[idx], cover, mirrored);

  const bridge = mapPt(FACE_INDICES.noseBridge);
  const noseUpper = mapPt(FACE_INDICES.noseUpper);
  const noseTip = mapPt(FACE_INDICES.noseTip);
  const forehead = mapPt(FACE_INDICES.forehead);
  const chin = mapPt(FACE_INDICES.chin);

  if (!faceState.hasFace) {
    faceState.noseBridge = { x: bridge.x, y: bridge.y };
    faceState.noseUpper = { x: noseUpper.x, y: noseUpper.y };
    faceState.noseTip = { x: noseTip.x, y: noseTip.y };
  } else {
    faceState.noseBridge.x = lerp(faceState.noseBridge.x, bridge.x, smoothA);
    faceState.noseBridge.y = lerp(faceState.noseBridge.y, bridge.y, smoothA);
    faceState.noseUpper.x = lerp(faceState.noseUpper.x, noseUpper.x, smoothA);
    faceState.noseUpper.y = lerp(faceState.noseUpper.y, noseUpper.y, smoothA);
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
    const templeIndices = def.temple || (key === "right" ? FACE_INDICES.rightTemple : FACE_INDICES.leftTemple) || [];
    const templeAnchors = templeIndices.map(mapPt);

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
      templeAnchors,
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

  const hardBlinkThreshold = TRACKING_CONFIG.hardBlinkThreshold || 0.72;
  const hardBlinkCooldownSec = TRACKING_CONFIG.hardBlinkCooldownSec || 1.5;

  // Update each eye, using rigid-head occlusion fallback whenever a hand covers that eye
  for (const key of ["right", "left"]) {
    const otherKey = key === "right" ? "left" : "right";
    const eye = faceState.eyes[key];
    const raw = rawEyes[key];
    const rawOther = rawEyes[otherKey];
    const isOccluded = Boolean(occludedEyes[key]);
    const otherVisible = !occludedEyes[otherKey];

    // Smooth temple/cheek anchors for Byakugan veins (always updated from outer face contour)
    if (raw.templeAnchors.length > 0) {
      if (!eye.templeAnchors || eye.templeAnchors.length !== raw.templeAnchors.length) {
        eye.templeAnchors = raw.templeAnchors.map((p) => ({ x: p.x, y: p.y }));
      } else {
        for (let i = 0; i < raw.templeAnchors.length; i++) {
          eye.templeAnchors[i].x = lerp(eye.templeAnchors[i].x, raw.templeAnchors[i].x, smoothA);
          eye.templeAnchors[i].y = lerp(eye.templeAnchors[i].y, raw.templeAnchors[i].y, smoothA);
        }
      }
    }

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

      // Hard Blink Pulse detection (Amaterasu trigger): fires once when blink rises sharply > 0.72
      const prevRawBlink = eye.prevBlink || 0;
      const blinkDelta = raw.blink - prevRawBlink;
      if (raw.blink < 0.42) {
        eye.blinkArmed = true;
      }
      if (
        raw.blink > hardBlinkThreshold &&
        eye.hardBlinkCooldown <= 0 &&
        (eye.blinkArmed || blinkDelta > 0.25)
      ) {
        eye.hardBlinkPulse = true;
        eye.hardBlinkCooldown = hardBlinkCooldownSec;
        eye.blinkArmed = false;
      }
      eye.prevBlink = raw.blink;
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
      eye.prevBlink = 0;
    }
  }

  // Extract mouth landmarks & jawOpen (blendshape + geometric lip-gap fallback)
  const mouthIdx = FACE_INDICES.mouth;
  if (mouthIdx && faceState.mouth) {
    const upperLip = mapPt(mouthIdx.upperLip);
    const lowerLip = mapPt(mouthIdx.lowerLip);
    const leftCorner = mapPt(mouthIdx.leftCorner);
    const rightCorner = mapPt(mouthIdx.rightCorner);
    const mWidth = Math.max(8, dist2D(leftCorner, rightCorner));
    const mHeight = dist2D(upperLip, lowerLip);
    const mCenter = {
      x: (upperLip.x + lowerLip.x) * 0.5,
      y: (upperLip.y + lowerLip.y) * 0.5,
    };

    const lipRatio = mHeight / mWidth;
    const geoJawOpen = clamp((lipRatio - 0.12) / 0.42, 0, 1);
    const bsJawOpen = faceState.blendshapes.jawOpen;
    const rawJawOpen =
      typeof bsJawOpen === "number" && Number.isFinite(bsJawOpen)
        ? clamp(Math.max(bsJawOpen, geoJawOpen * 0.85), 0, 1)
        : geoJawOpen;

    const mouth = faceState.mouth;
    const jawAlpha = smoothFactor(20, dt);
    if (!mouth.valid) {
      mouth.center = { x: mCenter.x, y: mCenter.y };
      mouth.upperLip = { x: upperLip.x, y: upperLip.y };
      mouth.lowerLip = { x: lowerLip.x, y: lowerLip.y };
      mouth.leftCorner = { x: leftCorner.x, y: leftCorner.y };
      mouth.rightCorner = { x: rightCorner.x, y: rightCorner.y };
      mouth.width = mWidth;
      mouth.height = mHeight;
      mouth.jawOpen = rawJawOpen;
    } else {
      mouth.center.x = lerp(mouth.center.x, mCenter.x, smoothA);
      mouth.center.y = lerp(mouth.center.y, mCenter.y, smoothA);
      mouth.upperLip.x = lerp(mouth.upperLip.x, upperLip.x, smoothA);
      mouth.upperLip.y = lerp(mouth.upperLip.y, upperLip.y, smoothA);
      mouth.lowerLip.x = lerp(mouth.lowerLip.x, lowerLip.x, smoothA);
      mouth.lowerLip.y = lerp(mouth.lowerLip.y, lowerLip.y, smoothA);
      mouth.leftCorner.x = lerp(mouth.leftCorner.x, leftCorner.x, smoothA);
      mouth.leftCorner.y = lerp(mouth.leftCorner.y, leftCorner.y, smoothA);
      mouth.rightCorner.x = lerp(mouth.rightCorner.x, rightCorner.x, smoothA);
      mouth.rightCorner.y = lerp(mouth.rightCorner.y, rightCorner.y, smoothA);
      mouth.width = lerp(mouth.width, mWidth, smoothA);
      mouth.height = lerp(mouth.height, mHeight, smoothA);
      mouth.jawOpen = lerp(mouth.jawOpen, rawJawOpen, jawAlpha);
    }

    const jawThreshold = TRACKING_CONFIG.fireBreathJawThreshold || 0.42;
    mouth.fireBreathActive = mouth.jawOpen > jawThreshold;
    mouth.valid = true;
  }

  // Estimate & smooth upper-body torso anchor (neck, shoulders, chest) for Susanoo & Tailed-Beast Cloak
  if (faceState.torso) {
    const torso = faceState.torso;
    const eyeMid = {
      x: (rawEyes.right.socket.x + rawEyes.left.socket.x) * 0.5,
      y: (rawEyes.right.socket.y + rawEyes.left.socket.y) * 0.5,
    };
    const interEye = Math.max(24, faceState.interEyeDist || measuredInterEye || 100);
    const rawCheekWidth = dist2D(mapPt(234), mapPt(454));
    const eyeBasedFaceW = interEye * 2.15;
    const faceWidth =
      rawCheekWidth > 20
        ? clamp(rawCheekWidth, eyeBasedFaceW * 0.78, eyeBasedFaceW * 1.25)
        : eyeBasedFaceW;

    // Slightly damp jaw-drop expansion so talking/Fire Breath doesn't bob the torso
    const jawRatio = faceState.mouth ? clamp(faceState.mouth.jawOpen || 0, 0, 1) : 0;
    const rawFaceH = Math.max(vLen, interEye * 1.45);
    const stableFaceH = rawFaceH / (1 + jawRatio * 0.1);

    // Shoulders follow head tilt organically (~45% of head roll)
    const targetRoll = clamp(faceState.headRoll * 0.45, -0.55, 0.55);
    const cosR = Math.cos(targetRoll);
    const sinR = Math.sin(targetRoll);
    const rightSign = rawEyes.right.socket.x >= rawEyes.left.socket.x ? 1 : -1;
    const rx = rightSign * cosR;
    const ry = rightSign * sinR;
    const dx = -sinR;
    const dy = cosR;

    const targetWidth = clamp(faceWidth * 1.62, interEye * 3.1, interEye * 4.4);
    const targetHeight = Math.max(stableFaceH * 1.18, targetWidth * 0.62);

    const chinAnchorX = lerp(chin.x, eyeMid.x + dx * (stableFaceH * 0.58), 0.25);
    const chinAnchorY = lerp(chin.y, eyeMid.y + dy * (stableFaceH * 0.58), 0.25);
    const rawNeck = {
      x: chinAnchorX + dx * (stableFaceH * 0.22),
      y: chinAnchorY + dy * (stableFaceH * 0.22),
    };
    const shoulderMidX = rawNeck.x + dx * (stableFaceH * 0.24);
    const shoulderMidY = rawNeck.y + dy * (stableFaceH * 0.24);
    const halfW = targetWidth * 0.5;
    const rawLeftShoulder = {
      x: shoulderMidX - rx * halfW,
      y: shoulderMidY - ry * halfW,
    };
    const rawRightShoulder = {
      x: shoulderMidX + rx * halfW,
      y: shoulderMidY + ry * halfW,
    };
    const rawChestCenter = {
      x: shoulderMidX + dx * (targetHeight * 0.42),
      y: shoulderMidY + dy * (targetHeight * 0.42),
    };

    const torsoAlpha = smoothFactor(11, dt);
    if (!torso.valid) {
      torso.neck = { x: rawNeck.x, y: rawNeck.y };
      torso.leftShoulder = { x: rawLeftShoulder.x, y: rawLeftShoulder.y };
      torso.rightShoulder = { x: rawRightShoulder.x, y: rawRightShoulder.y };
      torso.chestCenter = { x: rawChestCenter.x, y: rawChestCenter.y };
      torso.width = targetWidth;
      torso.height = targetHeight;
      torso.roll = targetRoll;
    } else {
      torso.neck.x = lerp(torso.neck.x, rawNeck.x, torsoAlpha);
      torso.neck.y = lerp(torso.neck.y, rawNeck.y, torsoAlpha);
      torso.leftShoulder.x = lerp(torso.leftShoulder.x, rawLeftShoulder.x, torsoAlpha);
      torso.leftShoulder.y = lerp(torso.leftShoulder.y, rawLeftShoulder.y, torsoAlpha);
      torso.rightShoulder.x = lerp(torso.rightShoulder.x, rawRightShoulder.x, torsoAlpha);
      torso.rightShoulder.y = lerp(torso.rightShoulder.y, rawRightShoulder.y, torsoAlpha);
      torso.chestCenter.x = lerp(torso.chestCenter.x, rawChestCenter.x, torsoAlpha);
      torso.chestCenter.y = lerp(torso.chestCenter.y, rawChestCenter.y, torsoAlpha);
      torso.width = lerp(torso.width, targetWidth, torsoAlpha);
      torso.height = lerp(torso.height, targetHeight, torsoAlpha);
      torso.roll = lerp(torso.roll, targetRoll, torsoAlpha);
    }
    torso.valid = true;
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
    // Tight radius over the nose bridge between eyes for single-hand Dual-Eye trigger
    bridgeRadius: interEye * mult * 0.48,
    // Vertical band guard: fingertips/palm must sit genuinely near eye height
    maxTipVertical: interEye * 0.85,
    maxPalmVertical: interEye * 0.72,
  };
}

/**
 * Checks whether a hand's index/middle fingertips (8, 12) OR flat palm center
 * are genuinely positioned right in front of either eye socket or nose bridge.
 *
 * Tightly bounded in both radial distance and vertical eye-band (`y`) so hands
 * held below the face (Water, Rasengan, Odama, Wind, Lightning, Fist) NEVER
 * falsely trigger `eye_cover`.
 */
export function checkHandEyeProximity(
  points,
  palmCenter,
  faceState,
  triggerMultiplier = 1.15,
  settings = null
) {
  if (!faceState || !faceState.hasFace || !points || points.length < 21) return null;

  const { tipRadius, palmRadius, bridgeRadius, maxTipVertical, maxPalmVertical } =
    getEyeTriggerRadius(faceState.interEyeDist, triggerMultiplier);

  const tip8 = points[8];
  const tip12 = points[12];
  const tipsMid = { x: (tip8.x + tip12.x) * 0.5, y: (tip8.y + tip12.y) * 0.5 };

  let best = null;
  const hitEyes = [];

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

    hitEyes.push(key);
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

  // 3. Check Nose Bridge between eyes for Dual-Eye trigger
  let bridgeCovered = false;
  let bridgeTipsClose = false;
  let bridgePalmClose = false;

  if (faceState.noseBridge && faceState.eyes.right.valid && faceState.eyes.left.valid) {
    const bridgePt = faceState.noseBridge;
    const dBridgeMid = dist2D(tipsMid, bridgePt);
    const dBridgePalm = dist2D(palmCenter, bridgePt);

    bridgeTipsClose =
      dBridgeMid <= bridgeRadius && Math.abs(tipsMid.y - bridgePt.y) <= maxTipVertical;
    bridgePalmClose =
      dBridgePalm <= bridgeRadius && Math.abs(palmCenter.y - bridgePt.y) <= maxPalmVertical;

    if (bridgeTipsClose || bridgePalmClose) {
      bridgeCovered = true;
      if (!best) {
        best = {
          eyeKey: "right",
          dist: Math.min(bridgeTipsClose ? dBridgeMid : Infinity, bridgePalmClose ? dBridgePalm : Infinity),
          tipsClose: bridgeTipsClose,
          palmClose: bridgePalmClose,
        };
      } else {
        best.tipsClose = best.tipsClose || bridgeTipsClose;
        best.palmClose = best.palmClose || bridgePalmClose;
      }
    }
  }

  if (!best) return null;

  const dualSettingActive = Boolean(
    settings && (settings.dualEyeMode || settings.eyeStyle === "dual_split")
  );
  const bothCovered = bridgeCovered || hitEyes.length >= 2 || dualSettingActive;
  const coveredEyes = bothCovered ? ["right", "left"] : hitEyes.length > 0 ? hitEyes : [best.eyeKey];

  return {
    ...best,
    coveredEyes,
    bridgeCovered: bridgeCovered || hitEyes.length >= 2,
  };
}

/**
 * Aggregates confirmed or raw eye-cover states across both hands and applies
 * Dual-Eye / Nose-Bridge / `dual_split` rules. Updates `faceState.coveredEyes`
 * and `faceState.bridgeCovered` in place and returns `{ right, left, coveredEyes, bridgeCovered }`.
 */
export function resolveCoveredEyes(slots, faceState, settings = null, useStable = true) {
  let right = false;
  let left = false;
  let bridgeCovered = false;

  for (const slot of slots || []) {
    if (!slot) continue;
    const isCover = useStable ? slot.stableGesture === "eye_cover" : slot.candidateGesture === "eye_cover";
    if (!isCover) continue;

    if (slot.bridgeCovered) bridgeCovered = true;
    if (Array.isArray(slot.coveredEyes) && slot.coveredEyes.length > 0) {
      if (slot.coveredEyes.includes("right")) right = true;
      if (slot.coveredEyes.includes("left")) left = true;
    } else if (slot.targetEyeKey === "right") {
      right = true;
    } else if (slot.targetEyeKey === "left") {
      left = true;
    }
  }

  const dualActive = Boolean(
    settings && (settings.dualEyeMode || settings.eyeStyle === "dual_split")
  );
  if (bridgeCovered || ((right || left) && dualActive)) {
    right = true;
    left = true;
  }

  const coveredEyes = [];
  if (right) coveredEyes.push("right");
  if (left) coveredEyes.push("left");

  if (faceState) {
    faceState.coveredEyes = coveredEyes;
    faceState.bridgeCovered = bridgeCovered || (right && left);
  }

  return {
    right,
    left,
    coveredEyes,
    bridgeCovered: bridgeCovered || (right && left),
  };
}
