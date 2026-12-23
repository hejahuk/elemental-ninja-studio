/**
 * ============================================================================
 * DEMO MODE LANDMARK PROVIDER (NO WEBCAM REQUIRED)
 * ----------------------------------------------------------------------------
 * Synthesizes realistic, smoothly animated MediaPipe-compatible 478-point face
 * landmarks and 21-point dual-hand landmarks so anyone can preview every VFX
 * and combo instantly without granting webcam access.
 *
 * Coordinate discipline:
 * - Face eyes sit naturally in the upper frame (`y ~ 0.27`, `x = 0.44 & 0.56`).
 * - Elemental hands (Fire, Water, Rasengan, Odama) stay in the lower/mid frame
 *   (`y ~ 0.62–0.74`) so they NEVER falsely trigger `eye_cover`.
 * - Only `'eyecover'` (and the Eye Reveal phase of `'showcase'`) lifts a
 *   two-finger hand smoothly over the right eye socket, then pulls back so the
 *   spinning Sharingan / Mangekyo / Rinnegan iris reveal is clearly visible.
 * ============================================================================
 */

import { FACE_INDICES } from "./config.js";
import { clamp, lerp } from "./math.js";

/** Metadata for all built-in Demo Mode scenes. */
export const DEMO_SCENES = [
  {
    id: "showcase",
    label: "Auto Showcase",
    description: "Cycles through Fire+Water Steam, Rasengan, Odama Rasengan, and Eye Reveal",
  },
  {
    id: "combos",
    label: "Fire + Water Steam",
    description: "Dual-hand Fireball & Water collision generating billowing Steam",
  },
  {
    id: "rasengan",
    label: "Rasengan",
    description: "Single cupped-hand swirling chakra sphere",
  },
  {
    id: "odama",
    label: "Odama Rasengan",
    description: "Two-hand merged Giant Odama Rasengan",
  },
  {
    id: "eyecover",
    label: "Eye Reveal",
    description: "Two-finger eye cover followed by a dramatic iris reveal pullback",
  },
];

/** Smoothstep easing in [0..1] for natural hand transitions. */
function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Generates a realistic 478-point MediaPipe FaceLandmarker frame with subtle
 * breathing motion so the eye contours and iris centers track smoothly.
 */
function makeSyntheticFace(time) {
  const swayX = Math.sin(time * 0.85) * 0.005;
  const swayY = Math.sin(time * 1.45) * 0.004;
  const eyeY = 0.27 + swayY;
  const rightEyeX = 0.44 + swayX;
  const leftEyeX = 0.56 + swayX;

  const lms = Array.from({ length: 478 }, () => ({ x: 0.5 + swayX, y: 0.30 + swayY, z: 0 }));

  // Key rigid head anchors (nose bridge, upper nose, tip, forehead, chin)
  lms[FACE_INDICES.noseBridge] = { x: 0.5 + swayX, y: eyeY, z: 0 };
  lms[FACE_INDICES.noseUpper] = { x: 0.5 + swayX, y: eyeY + 0.025, z: -0.01 };
  lms[FACE_INDICES.noseTip] = { x: 0.5 + swayX, y: eyeY + 0.095, z: -0.04 };
  lms[FACE_INDICES.forehead] = { x: 0.5 + swayX, y: eyeY - 0.135, z: 0 };
  lms[FACE_INDICES.chin] = { x: 0.5 + swayX, y: eyeY + 0.205, z: 0 };

  const fillEye = (def, cx, cy, rx, ry, irisR, flipX) => {
    lms[def.irisCenter] = { x: cx, y: cy, z: -0.02 };
    lms[def.irisRing[0]] = { x: cx + irisR, y: cy, z: -0.02 };
    lms[def.irisRing[1]] = { x: cx, y: cy - irisR * 1.65, z: -0.02 };
    lms[def.irisRing[2]] = { x: cx - irisR, y: cy, z: -0.02 };
    lms[def.irisRing[3]] = { x: cx, y: cy + irisR * 1.65, z: -0.02 };

    const n = def.contour.length;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = cx - Math.cos(a) * rx * (flipX ? -1 : 1);
      const py = cy - Math.sin(a) * ry;
      lms[def.contour[i]] = { x: px, y: py, z: -0.015 };
    }

    lms[def.outer] = { x: cx + (flipX ? rx : -rx), y: cy, z: -0.015 };
    lms[def.inner] = { x: cx + (flipX ? -rx : rx), y: cy, z: -0.015 };
    lms[def.top] = { x: cx, y: cy - ry, z: -0.015 };
    lms[def.bottom] = { x: cx, y: cy + ry, z: -0.015 };
    lms[def.brow] = { x: cx, y: cy - ry * 2.1, z: -0.012 };
  };

  fillEye(FACE_INDICES.right, rightEyeX, eyeY, 0.032, 0.020, 0.014, false);
  fillEye(FACE_INDICES.left, leftEyeX, eyeY, 0.032, 0.020, 0.014, true);

  return { lms, rightEye: { x: rightEyeX, y: eyeY }, leftEye: { x: leftEyeX, y: eyeY } };
}

/** 1 Finger Up (Index extended) -> Fireball (`one_finger`). */
function makeFireHand(cx, cy, s = 0.85) {
  return [
    { x: cx, y: cy + 0.16 * s, z: 0 },             // 0 wrist
    { x: cx + 0.035 * s, y: cy + 0.115 * s, z: 0 },// 1
    { x: cx + 0.06 * s, y: cy + 0.07 * s, z: 0 },  // 2
    { x: cx + 0.068 * s, y: cy + 0.025 * s, z: 0 },// 3
    { x: cx + 0.052 * s, y: cy - 0.01 * s, z: 0 }, // 4 thumb tip
    { x: cx + 0.024 * s, y: cy + 0.015 * s, z: 0 },// 5 index mcp
    { x: cx + 0.024 * s, y: cy - 0.065 * s, z: 0 },// 6 index pip
    { x: cx + 0.024 * s, y: cy - 0.125 * s, z: 0 },// 7 index dip
    { x: cx + 0.024 * s, y: cy - 0.185 * s, z: 0 },// 8 index tip (extended)
    { x: cx - 0.01 * s, y: cy + 0.01 * s, z: 0 },  // 9 middle mcp
    { x: cx - 0.01 * s, y: cy - 0.035 * s, z: 0 }, // 10 middle pip
    { x: cx - 0.01 * s, y: cy + 0.025 * s, z: 0 }, // 11
    { x: cx - 0.01 * s, y: cy + 0.06 * s, z: 0 },  // 12 middle tip (curled)
    { x: cx - 0.044 * s, y: cy + 0.028 * s, z: 0 },// 13 ring mcp
    { x: cx - 0.044 * s, y: cy - 0.01 * s, z: 0 }, // 14 ring pip
    { x: cx - 0.036 * s, y: cy + 0.042 * s, z: 0 },// 15
    { x: cx - 0.036 * s, y: cy + 0.075 * s, z: 0 },// 16 ring tip (curled)
    { x: cx - 0.07 * s, y: cy + 0.052 * s, z: 0 }, // 17 pinky mcp
    { x: cx - 0.07 * s, y: cy + 0.018 * s, z: 0 }, // 18 pinky pip
    { x: cx - 0.062 * s, y: cy + 0.06 * s, z: 0 }, // 19
    { x: cx - 0.054 * s, y: cy + 0.088 * s, z: 0 },// 20 pinky tip (curled)
  ];
}

/** 2 Fingers Up (Index + Middle extended with adjustable spread) -> Water or Eye Cover. */
function makeTwoFingerHand(cx, cy, spread = 1.0, s = 0.85) {
  const h = makeFireHand(cx, cy, s);
  const sp = clamp(spread, 0.25, 1.5);
  h[6] = { x: cx + (0.026 + 0.012 * sp) * s, y: cy - 0.068 * s, z: 0 };
  h[7] = { x: cx + (0.030 + 0.024 * sp) * s, y: cy - 0.128 * s, z: 0 };
  h[8] = { x: cx + (0.034 + 0.036 * sp) * s, y: cy - 0.185 * s, z: 0 };
  h[10] = { x: cx - (0.014 + 0.014 * sp) * s, y: cy - 0.074 * s, z: 0 };
  h[11] = { x: cx - (0.022 + 0.026 * sp) * s, y: cy - 0.132 * s, z: 0 };
  h[12] = { x: cx - (0.028 + 0.036 * sp) * s, y: cy - 0.185 * s, z: 0 };
  return h;
}

/** Cupped Open Hand (all 5 fingers gently curved inward) -> Rasengan / Odama Rasengan. */
function makeCuppedHand(cx, cy, s = 0.85) {
  return [
    { x: cx, y: cy + 0.155 * s, z: 0.01 },               // 0 wrist
    { x: cx + 0.046 * s, y: cy + 0.108 * s, z: 0.0 },    // 1
    { x: cx + 0.082 * s, y: cy + 0.054 * s, z: -0.01 },  // 2
    { x: cx + 0.106 * s, y: cy + 0.008 * s, z: -0.03 },  // 3
    { x: cx + 0.098 * s, y: cy - 0.044 * s, z: -0.05 },  // 4 thumb tip curved in
    { x: cx + 0.046 * s, y: cy + 0.01 * s, z: 0.0 },     // 5 index mcp
    { x: cx + 0.064 * s, y: cy - 0.062 * s, z: -0.02 },  // 6
    { x: cx + 0.055 * s, y: cy - 0.108 * s, z: -0.04 },  // 7
    { x: cx + 0.036 * s, y: cy - 0.126 * s, z: -0.06 },  // 8 index tip cupped
    { x: cx + 0.01 * s, y: cy - 0.01 * s, z: 0.0 },      // 9 middle mcp
    { x: cx + 0.01 * s, y: cy - 0.088 * s, z: -0.02 },   // 10
    { x: cx + 0.01 * s, y: cy - 0.134 * s, z: -0.05 },   // 11
    { x: cx + 0.00 * s, y: cy - 0.152 * s, z: -0.07 },   // 12 middle tip cupped
    { x: cx - 0.028 * s, y: cy + 0.01 * s, z: 0.0 },     // 13 ring mcp
    { x: cx - 0.036 * s, y: cy - 0.062 * s, z: -0.02 },  // 14
    { x: cx - 0.028 * s, y: cy - 0.108 * s, z: -0.04 },  // 15
    { x: cx - 0.018 * s, y: cy - 0.126 * s, z: -0.06 },  // 16 ring tip cupped
    { x: cx - 0.064 * s, y: cy + 0.036 * s, z: 0.0 },    // 17 pinky mcp
    { x: cx - 0.08 * s, y: cy - 0.028 * s, z: -0.02 },   // 18
    { x: cx - 0.072 * s, y: cy - 0.064 * s, z: -0.04 },  // 19
    { x: cx - 0.054 * s, y: cy - 0.082 * s, z: -0.05 },  // 20 pinky tip cupped
  ];
}

/** Relaxed closed/idle hand (all fingers curled) -> `"idle"`. */
function makeIdleHand(cx, cy, s = 0.85) {
  const h = makeFireHand(cx, cy, s);
  // Curl index finger down as well so no gesture triggers
  h[6] = { x: cx + 0.024 * s, y: cy - 0.032 * s, z: 0 };
  h[7] = { x: cx + 0.022 * s, y: cy + 0.025 * s, z: 0 };
  h[8] = { x: cx + 0.020 * s, y: cy + 0.060 * s, z: 0 };
  return h;
}

/** Linearly interpolates between two 21-point hand poses. */
function lerpHand(handA, handB, t) {
  const u = clamp(t, 0, 1);
  return handA.map((a, i) => ({
    x: lerp(a.x, handB[i].x, u),
    y: lerp(a.y, handB[i].y, u),
    z: lerp(a.z, handB[i].z, u),
  }));
}

/**
 * Generates an animated single scene frame at local time `localT`.
 */
function buildSceneFrame(sceneId, localT, globalT) {
  const faceData = makeSyntheticFace(globalT);

  // Subtle natural blink every ~4.5 seconds (except while actively showcasing an open eye)
  const blinkCycle = globalT % 4.6;
  const naturalBlink = blinkCycle > 4.42 ? Math.sin(((blinkCycle - 4.42) / 0.18) * Math.PI) * 0.85 : 0;
  const blendshapes = {
    eyeBlinkRight: sceneId === "eyecover" ? 0 : naturalBlink,
    eyeBlinkLeft: naturalBlink,
  };

  if (sceneId === "combos") {
    // Fire + Water in mid-lower frame (y ~ 0.64), starting close so Steam Burst renders immediately
    const pulse = 0.5 - 0.5 * Math.cos(localT * 1.4);
    const sep = lerp(0.034, 0.058, pulse);
    const waterSpread = 0.72 + 0.35 * Math.sin(localT * 2.1);
    const fireX = 0.50 - sep;
    const fireY = 0.64 + Math.sin(localT * 1.8) * 0.018;
    const waterX = 0.50 + sep;
    const waterY = 0.64 + Math.cos(localT * 1.6) * 0.018;
    return {
      face: faceData.lms,
      blendshapes,
      hands: [makeFireHand(fireX, fireY), makeTwoFingerHand(waterX, waterY, waterSpread)],
      phaseLabel: "Fire + Water Steam",
    };
  }

  if (sceneId === "rasengan") {
    // Single cupped hand swirling smoothly in lower-mid frame (y ~ 0.66)
    const cx = 0.50 + Math.sin(localT * 1.35) * 0.055;
    const cy = 0.68 + Math.sin(localT * 2.7) * 0.022;
    return {
      face: faceData.lms,
      blendshapes,
      hands: [makeCuppedHand(cx, cy)],
      phaseLabel: "Rasengan",
    };
  }

  if (sceneId === "odama") {
    // Two cupped hands hovering together in lower-mid frame (y ~ 0.68) for Giant Odama Rasengan
    const breathe = Math.sin(localT * 2.0) * 0.005;
    const cy = 0.68 + Math.cos(localT * 1.5) * 0.018;
    return {
      face: faceData.lms,
      blendshapes,
      hands: [
        makeCuppedHand(0.465 - breathe, cy),
        makeCuppedHand(0.535 + breathe, cy),
      ],
      phaseLabel: "Odama Rasengan",
    };
  }

  if (sceneId === "eyecover") {
    // 5.2s cycle: cover right eye (0..1.7s) -> smooth pullback (1.7..2.3s) -> open iris reveal (2.3..5.2s)
    const cycleT = localT % 5.2;
    const coverHand = makeTwoFingerHand(faceData.rightEye.x, faceData.rightEye.y + 0.155, 0.38, 0.85);
    const restHand = makeIdleHand(0.30, 0.74, 0.85);

    let hand;
    if (cycleT < 1.7) {
      hand = coverHand;
    } else if (cycleT < 2.3) {
      hand = lerpHand(coverHand, restHand, smoothstep((cycleT - 1.7) / 0.6));
    } else if (cycleT < 4.75) {
      hand = restHand;
    } else {
      hand = lerpHand(restHand, coverHand, smoothstep((cycleT - 4.75) / 0.45));
    }

    return {
      face: faceData.lms,
      blendshapes,
      hands: [hand],
      phaseLabel: cycleT < 1.7 ? "Eye Cover (Charging)" : "Eye Reveal",
    };
  }

  return {
    face: faceData.lms,
    blendshapes,
    hands: [],
    phaseLabel: "Idle",
  };
}

/**
 * Creates a Demo Mode landmark provider function `(elapsedTimeSec) => { face, hands, blendshapes, phaseLabel }`.
 *
 * Supported `sceneName` values:
 *   - `"showcase"` (default): cycles through Fire+Water Steam, Rasengan, Odama Rasengan, and Eye Reveal
 *   - `"combos"`: Fire + Water Steam collision
 *   - `"rasengan"`: Single-hand Rasengan
 *   - `"odama"`: Two-hand Odama Rasengan
 *   - `"eyecover"`: Two-finger eye cover with periodic pullback reveal
 */
export function createDemoProvider(sceneName = "showcase") {
  const validIds = new Set(DEMO_SCENES.map((s) => s.id));
  const selected = validIds.has(sceneName) ? sceneName : "showcase";
  const showcaseOrder = ["combos", "rasengan", "odama", "eyecover"];
  const phaseDuration = 5.4; // seconds per phase in Auto Showcase

  return function getDemoFrame(elapsedSec = 0) {
    const t = Math.max(0, elapsedSec);

    if (selected !== "showcase") {
      return buildSceneFrame(selected, t, t);
    }

    const totalLoop = phaseDuration * showcaseOrder.length;
    const loopT = t % totalLoop;
    const phaseIdx = Math.floor(loopT / phaseDuration) % showcaseOrder.length;
    const localT = loopT - phaseIdx * phaseDuration;
    return buildSceneFrame(showcaseOrder[phaseIdx], localT, t);
  };
}
