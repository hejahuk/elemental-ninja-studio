/**
 * ============================================================================
 * HAND GEOMETRY & GESTURE CLASSIFIERS
 * ----------------------------------------------------------------------------
 * Computes palm center, palm scale, 3D palm normal, cupped-hand score, and
 * classifies each hand independently without shared global state:
 *   - eye_cover     (2-finger or flat-palm over eye / nose bridge)
 *   - one_finger    (Fireball)
 *   - two_fingers   (Water / Shadow Clone cross-seal)
 *   - three_fingers (Lightning / Chidori)
 *   - cupped_hand   (Rasengan / Odama Rasengan)
 *   - four_fingers  (Wind Vortex)
 *   - closed_fist   (Chakra Fist / Shockwave Punch)
 *   - idle          (Relaxed neutral hand)
 * ============================================================================
 */

import { TRACKING_CONFIG } from "./config.js";
import { clamp, lerp, dist2D, sub3, cross3, norm3 } from "./math.js";

/**
 * Computes palm center (canvas pixels), palm scale (wrist-to-middle-knuckle px),
 * normalized scale factor (1.0 around 120 px), and unit 3D palm normal vector.
 */
export function computePalmMetrics(points, rawLandmarks, mirrored) {
  // Palm center = average of wrist (0) and the 4 main knuckles (5, 9, 13, 17)
  const palmIndices = [0, 5, 9, 13, 17];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const idx of palmIndices) {
    cx += points[idx].x;
    cy += points[idx].y;
    cz += points[idx].z;
  }
  const palmCenter = { x: cx / 5, y: cy / 5, z: cz / 5 };
  const palmScale = clamp(dist2D(points[0], points[9]), 40, 340);

  // 3D palm normal from cross product of (indexMCP - wrist) x (pinkyMCP - wrist)
  const v1 = sub3(rawLandmarks[5], rawLandmarks[0]);
  const v2 = sub3(rawLandmarks[17], rawLandmarks[0]);
  let normal = norm3(cross3(v1, v2));

  // Orient palm normal toward the viewer (-z in MediaPipe)
  if (normal.z > 0) {
    normal = { x: -normal.x, y: -normal.y, z: -normal.z };
  }

  // If palm is held horizontally like a bowl facing upward, ensure normal points upward (-y)
  const wristToMidY = points[9].y - points[0].y;
  if (Math.abs(normal.z) < 0.35 && normal.y > 0.15 && wristToMidY < 0) {
    normal = { x: -normal.x, y: -normal.y, z: normal.z };
  }

  // Mirror X component when video is horizontally mirrored
  if (mirrored) {
    normal.x = -normal.x;
  }

  return {
    palmCenter,
    palmScale,
    scaleFactor: palmScale / 120,
    palmNormal: normal,
  };
}

/**
 * Forgiving, reliable Cupped-Hand (Rasengan) score in [0..1].
 * Combines 2D finger extension ratios, finger-segment inward bend, fingertip
 * clustering around the palm hollow, thumb separation, and optional 3D z-concavity.
 */
export function computeCuppedScore(points, palmCenter, palmScale) {
  const wrist = points[0];
  const fingers = [
    [5, 6, 8],   // index
    [9, 10, 12], // middle
    [13, 14, 16],// ring
    [17, 18, 20],// pinky
  ];

  let openCount = 0;
  let bendAccumulator = 0;
  let tipDistSum = 0;
  let tipZSum = 0;

  for (const [mcpIdx, pipIdx, tipIdx] of fingers) {
    const mcp = points[mcpIdx];
    const pip = points[pipIdx];
    const tip = points[tipIdx];

    const dWristMcp = dist2D(wrist, mcp) || 1;
    const dWristTip = dist2D(wrist, tip);
    const dPalmTip = dist2D(palmCenter, tip);
    const extRatio = dWristTip / dWristMcp;
    const palmTipRatio = dPalmTip / palmScale;

    // Check finger is NOT tucked into a closed fist
    if (extRatio > 1.16 && palmTipRatio > 0.64) {
      openCount += 1;
    }

    // Segment bend angle: straight finger has cos ~ 0.99, cupped finger has cos ~ 0.45..0.95
    const ax = pip.x - mcp.x;
    const ay = pip.y - mcp.y;
    const bx = tip.x - pip.x;
    const by = tip.y - pip.y;
    const aLen = Math.hypot(ax, ay) || 1;
    const bLen = Math.hypot(bx, by) || 1;
    const cosAngle = clamp((ax * bx + ay * by) / (aLen * bLen), -1, 1);

    // Score 1: ideal cupped extension ratio sits roughly in [1.24 .. 1.84]
    const ratioCup =
      extRatio >= 1.24 && extRatio <= 1.84
        ? 1 - Math.abs(extRatio - 1.54) / 0.42
        : 0;

    // Score 2: gentle inward segment bend (peaks around 15–55 deg curve, low for rigid flat fingers)
    const angleCup = clamp((0.975 - cosAngle) / 0.24, 0, 1);

    bendAccumulator += Math.max(clamp(ratioCup, 0, 1) * 0.72, angleCup * 0.85);
    tipDistSum += palmTipRatio;
    tipZSum += tip.z;
  }

  if (openCount < 4) return 0;

  // Thumb must be separated outward from index knuckle (not tucked into a fist or 4-finger wind pose)
  const thumbSep = dist2D(points[4], points[5]) / palmScale;
  const thumbPalm = dist2D(points[4], palmCenter) / palmScale;
  if (thumbSep < 0.44 && thumbPalm < 0.72) return 0;
  const thumbScore = clamp((Math.max(thumbSep, thumbPalm * 0.75) - 0.42) / 0.35, 0, 1);

  const avgBend = bendAccumulator / 4;
  const avgTipPalm = tipDistSum / 4;

  // Cupped fingers hover closer around the hollow (0.85..1.48) than rigidly flat splayed fingers (>1.65)
  const hollowScore = clamp(1 - Math.max(0, avgTipPalm - 1.38) / 0.42, 0.15, 1);

  // Gentle 3D concavity bonus: fingertips slightly closer to camera (-z) than palm center
  const avgTipZ = (tipZSum + points[4].z) / 5;
  const concavityZ = palmCenter.z - avgTipZ;
  const zBonus = clamp((concavityZ - 0.008) / 0.055, 0, 0.34);

  return clamp(avgBend * 0.62 + hollowScore * 0.24 + thumbScore * 0.14 + zBonus, 0, 1);
}

/**
 * Helper: average 2D cosine straightness across the 4 main fingers (1.0 = straight).
 */
function computeFourFingerStraightness(points) {
  const chains = [
    [5, 6, 8],
    [9, 10, 12],
    [13, 14, 16],
    [17, 18, 20],
  ];
  let sumCos = 0;
  for (const [mcpIdx, pipIdx, tipIdx] of chains) {
    const mcp = points[mcpIdx];
    const pip = points[pipIdx];
    const tip = points[tipIdx];
    const ax = pip.x - mcp.x;
    const ay = pip.y - mcp.y;
    const bx = tip.x - pip.x;
    const by = tip.y - pip.y;
    const aLen = Math.hypot(ax, ay) || 1;
    const bLen = Math.hypot(bx, by) || 1;
    sumCos += clamp((ax * bx + ay * by) / (aLen * bLen), -1, 1);
  }
  return sumCos / 4;
}

/**
 * Classifies a single hand's raw gesture plus Pinch state for Chakra Calligraphy.
 * Priority:
 *   1. Eye cover override (ONLY when 2 fingertips are right over an eye socket
 *      or nose bridge, OR a flat open palm—never a cupped Rasengan hand—is
 *      directly over an eye / nose bridge)
 *   2. 1 Finger Up (Index only, thumb NOT tightly pinched to index) -> Fireball ("one_finger")
 *   3. 2 Fingers Up (Index + Middle, away from eye) -> Water ("two_fingers")
 *   4. Cupped Hand (all 5 fingers gently curved, thumb spread) -> Rasengan ("cupped_hand")
 *   5. 3 Fingers Up (Index + Middle + Ring, Pinky down) -> Lightning ("three_fingers")
 *   6. 4 Fingers Up (Index + Middle + Ring + Pinky straight, thumb tucked or flat open) -> Wind ("four_fingers")
 *   7. Closed Fist (all 4 main fingers curled tightly into palm) -> Chakra Fist ("closed_fist")
 *   8. Otherwise -> Idle ("idle"), with `isPinching: true` when thumb tip (4) & index tip (8)
 *      touch (`pinchRatio < 0.36`) while middle/ring/pinky are relaxed or softly fanned.
 */
export function classifyHandGesture(points, palmCenter, palmScale, settings, eyeProximity) {
  if (!points || points.length < 21) {
    return {
      gesture: "idle",
      cuppedScore: 0,
      targetEyeKey: null,
      coveredEyes: [],
      bridgeCovered: false,
      isPinching: false,
      pinchPoint: { x: 0, y: 0 },
      pinchStrength: 0,
    };
  }

  const wrist = points[0];
  const safeScale = Math.max(24, palmScale || 100);
  const ratio = TRACKING_CONFIG.fingerExtendedRatio;
  const fistRatio = TRACKING_CONFIG.fistCurledRatio || 1.04;
  const pinchThreshold = TRACKING_CONFIG.pinchThresholdRatio || 0.36;

  // Pinch geometry between thumb tip (4) and index tip (8)
  const pinchDenom = Math.max(typeof palmScale === "number" && palmScale > 0 ? palmScale : safeScale, 1);
  const pinchDist = dist2D(points[4], points[8]);
  const pinchRatio = pinchDist / pinchDenom;
  const pinchPoint = {
    x: (points[4].x + points[8].x) * 0.5,
    y: (points[4].y + points[8].y) * 0.5,
  };
  const rawPinch = pinchRatio < pinchThreshold;
  const rawPinchStrength = rawPinch
    ? clamp((pinchThreshold - pinchRatio) / (pinchThreshold * 0.78), 0.15, 1)
    : 0;

  const isFingerUp = (pipIdx, tipIdx) => {
    const dTip = dist2D(wrist, points[tipIdx]);
    const dPip = dist2D(wrist, points[pipIdx]);
    return dPip > 1 && dTip > dPip * ratio;
  };

  const indexUp = isFingerUp(6, 8);
  const middleUp = isFingerUp(10, 12);
  const ringUp = isFingerUp(14, 16);
  const pinkyUp = isFingerUp(18, 20);

  const cuppedScore = computeCuppedScore(points, palmCenter, safeScale);

  // Sensitivity slider (20..95) maps cleanly to cupped threshold (0.72 down to 0.24)
  const sensitivity =
    settings && typeof settings.rasenganSensitivity === "number"
      ? settings.rasenganSensitivity
      : 60;
  const rasenganThreshold = lerp(0.72, 0.24, clamp((sensitivity - 20) / 75, 0, 1));

  // 1. Face + Hand Eye-Cover Override (strictly guarded against false Rasengan/Water hijacks)
  if (eyeProximity && (eyeProximity.eyeKey || eyeProximity.bridgeCovered)) {
    const isTwoFingers = indexUp && middleUp && !ringUp && !pinkyUp;
    // Flat open palm covering the eye socket: 3+ fingers up AND NOT cupped like a Rasengan
    const isFlatOpenPalm =
      indexUp &&
      middleUp &&
      ringUp &&
      cuppedScore < Math.max(0.42, rasenganThreshold * 0.85);

    const twoFingerCover = isTwoFingers && Boolean(eyeProximity.tipsClose);
    const flatPalmCover = isFlatOpenPalm && Boolean(eyeProximity.palmClose);

    if (twoFingerCover || flatPalmCover) {
      const coveredEyes =
        Array.isArray(eyeProximity.coveredEyes) && eyeProximity.coveredEyes.length > 0
          ? eyeProximity.coveredEyes
          : eyeProximity.eyeKey
            ? [eyeProximity.eyeKey]
            : [];
      return {
        gesture: "eye_cover",
        cuppedScore,
        targetEyeKey: eyeProximity.eyeKey || coveredEyes[0] || "right",
        coveredEyes,
        bridgeCovered: Boolean(eyeProximity.bridgeCovered),
        isPinching: false,
        pinchPoint,
        pinchStrength: 0,
      };
    }
  }

  // 2. 1 Finger Up (Index only, thumb ignored UNLESS thumb+index pinch tightly for Calligraphy) -> Fireball
  if (indexUp && !middleUp && !ringUp && !pinkyUp && !rawPinch) {
    return {
      gesture: "one_finger",
      cuppedScore,
      targetEyeKey: null,
      coveredEyes: [],
      bridgeCovered: false,
      isPinching: false,
      pinchPoint,
      pinchStrength: 0,
    };
  }

  // 3. 2 Fingers Up (Index + Middle, thumb ignored, away from eye) -> Water
  if (indexUp && middleUp && !ringUp && !pinkyUp) {
    return {
      gesture: "two_fingers",
      cuppedScore,
      targetEyeKey: null,
      coveredEyes: [],
      bridgeCovered: false,
      isPinching: false,
      pinchPoint,
      pinchStrength: 0,
    };
  }

  // Thumb tuck evaluation (used to distinguish 4-finger Wind Vortex from cupped Rasengan)
  const thumbSep = dist2D(points[4], points[5]) / safeScale;
  const thumbPalm = dist2D(points[4], palmCenter) / safeScale;
  const thumbToRingMcp = dist2D(points[4], points[13]) / safeScale;
  const thumbTucked = (thumbSep < 0.48 && thumbPalm < 0.76) || thumbToRingMcp < 0.62;

  // 4. Open Cupped Hand (all 5 fingers gently curved inward, thumb spread) -> Rasengan
  //    Priority stays cleanly ahead of three_fingers / four_fingers whenever cuppedScore >= threshold!
  //    (A true 3-finger pose has pinky curled down -> openCount < 4 -> cuppedScore === 0.)
  if (!thumbTucked && cuppedScore >= rasenganThreshold) {
    return {
      gesture: "cupped_hand",
      cuppedScore,
      targetEyeKey: null,
      coveredEyes: [],
      bridgeCovered: false,
      isPinching: false,
      pinchPoint,
      pinchStrength: 0,
    };
  }

  // 5. 3 Fingers Up (Index + Middle + Ring UP, Pinky curled DOWN) -> Lightning / Chidori
  if (indexUp && middleUp && ringUp && !pinkyUp) {
    return {
      gesture: "three_fingers",
      cuppedScore,
      targetEyeKey: null,
      coveredEyes: [],
      bridgeCovered: false,
      isPinching: false,
      pinchPoint,
      pinchStrength: 0,
    };
  }

  // 6. 4 Fingers Up (Index + Middle + Ring + Pinky UP, thumb tucked OR flat straight open hand) -> Wind Vortex
  if (indexUp && middleUp && ringUp && pinkyUp) {
    const straightness = computeFourFingerStraightness(points);
    if (thumbTucked || (straightness >= 0.93 && cuppedScore < rasenganThreshold)) {
      return {
        gesture: "four_fingers",
        cuppedScore,
        targetEyeKey: null,
        coveredEyes: [],
        bridgeCovered: false,
        isPinching: false,
        pinchPoint,
        pinchStrength: 0,
      };
    }
  }

  // 7. Closed Fist (all 4 main fingers tightly curled into palm) -> Chakra Fist
  if (!indexUp && !middleUp && !ringUp && !pinkyUp) {
    const fingerPairs = [
      [6, 8],
      [10, 12],
      [14, 16],
      [18, 20],
    ];
    let allCurledTight = true;
    let palmDistSum = 0;

    for (const [pipIdx, tipIdx] of fingerPairs) {
      const dWristTip = dist2D(wrist, points[tipIdx]);
      const dWristPip = dist2D(wrist, points[pipIdx]);
      const dPalmTip = dist2D(palmCenter, points[tipIdx]) / safeScale;
      if (dWristPip <= 1 || dWristTip >= dWristPip * fistRatio || dPalmTip >= 0.70) {
        allCurledTight = false;
        break;
      }
      palmDistSum += dPalmTip;
    }

    if (allCurledTight) {
      const avgPalmDist = palmDistSum / 4;
      const thumbNearFist =
        thumbPalm < 0.92 ||
        dist2D(points[4], points[6]) / safeScale < 0.68 ||
        dist2D(points[4], points[10]) / safeScale < 0.68;

      if (avgPalmDist < 0.58 && thumbNearFist) {
        return {
          gesture: "closed_fist",
          cuppedScore,
          targetEyeKey: null,
          coveredEyes: [],
          bridgeCovered: false,
          isPinching: false,
          pinchPoint,
          pinchStrength: 0,
        };
      }
    }
  }

  return {
    gesture: "idle",
    cuppedScore,
    targetEyeKey: null,
    coveredEyes: [],
    bridgeCovered: false,
    isPinching: rawPinch,
    pinchPoint,
    pinchStrength: rawPinch ? rawPinchStrength : 0,
  };
}
