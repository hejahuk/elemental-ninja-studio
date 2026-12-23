/**
 * ============================================================================
 * DEMO MODE LANDMARK PROVIDER (NO WEBCAM REQUIRED)
 * ----------------------------------------------------------------------------
 * Synthesizes realistic, smoothly animated MediaPipe-compatible 478-point face
 * landmarks (eyes, Byakugan temples, mouth jawOpen) and 21-point dual-hand
 * landmarks so anyone can preview every VFX, fusion, projectile, punch,
 * Shadow Clone, Amaterasu blink, and Fire Breath without webcam access.
 *
 * Coordinate discipline:
 * - Face eyes sit naturally in the upper frame (`y ~ 0.27`, `x = 0.44 & 0.56`).
 * - All non-eyecover hands stay safely in the lower/mid frame (`y ~ 0.58–0.74`)
 *   so they NEVER falsely trigger `eye_cover`.
 * - Only `'eyecover'` (and the Eye Reveal phase of `'showcase'`) lifts a
 *   two-finger hand over the eye socket, pulls back, and fires a crisp hard
 *   blink to trigger Amaterasu!
 * ============================================================================
 */

import { FACE_INDICES } from "./config.js";
import { clamp, lerp } from "./math.js";

/** Metadata for all built-in Demo Mode scenes. */
export const DEMO_SCENES = [
  {
    id: "showcase",
    label: "Auto Showcase",
    description:
      "Cycles through Steam, Fusions, Lightning+Wind, Shockwave Fist, Launch Rasengan, Odama, Shadow Clone, Eye+Amaterasu, and Fire Breath",
  },
  {
    id: "combos",
    label: "Fire + Water Steam",
    description: "Dual-hand Fireball & Water collision generating billowing Steam",
  },
  {
    id: "fusions",
    label: "Elemental Fusions",
    description: "Cycles Fire+Wind Inferno Tornado, Water+Lightning Storm, Water+Wind Frost, and Fire+Lightning Plasma",
  },
  {
    id: "lightning",
    label: "Lightning + Wind",
    description: "3-finger Chidori Lightning paired with 4-finger Wind Vortex",
  },
  {
    id: "fist",
    label: "Shockwave Fist",
    description: "Closed Chakra Fist punching forward to unleash radial shockwaves",
  },
  {
    id: "rasengan",
    label: "Launch Rasengan",
    description: "Cupped-hand Rasengan with periodic wrist flicks to launch spinning projectiles",
  },
  {
    id: "odama",
    label: "Odama Rasengan",
    description: "Two-hand merged Giant Odama Rasengan",
  },
  {
    id: "clones",
    label: "Shadow Clone",
    description: "Dual two-finger cross-seal triggering a dramatic Shadow Clone POOF!",
  },
  {
    id: "eyecover",
    label: "Eye + Amaterasu",
    description: "Two-finger eye cover, iris reveal pullback, and hard-blink Amaterasu ignition",
  },
  {
    id: "breath",
    label: "Fire Breath",
    description: "Mouth-open Katon: Great Fireball roaring flame cone",
  },
];

/** Smoothstep easing in [0..1] for natural hand transitions. */
function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Generates a realistic 478-point MediaPipe FaceLandmarker frame with subtle
 * breathing motion, Byakugan temple/cheek anchors, and dynamic mouth jawOpen.
 */
function makeSyntheticFace(time, jawOpen = 0) {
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
  lms[FACE_INDICES.chin] = { x: 0.5 + swayX, y: eyeY + 0.205 + jawOpen * 0.032, z: 0 };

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

    // Outer temple / cheek anchors fanning away from the outer eye corner (for Byakugan veins)
    const dir = flipX ? 1 : -1;
    const templeIndices = def.temple || [];
    const offsets = [
      { dx: 0.056, dy: -0.012 },
      { dx: 0.068, dy: 0.014 },
      { dx: 0.062, dy: 0.044 },
      { dx: 0.048, dy: 0.064 },
    ];
    for (let i = 0; i < templeIndices.length; i++) {
      const off = offsets[i] || offsets[offsets.length - 1];
      lms[templeIndices[i]] = {
        x: cx + dir * (rx + off.dx),
        y: cy + off.dy,
        z: 0.01,
      };
    }
  };

  fillEye(FACE_INDICES.right, rightEyeX, eyeY, 0.032, 0.020, 0.014, false);
  fillEye(FACE_INDICES.left, leftEyeX, eyeY, 0.032, 0.020, 0.014, true);

  // Mouth landmarks (upper lip 13, lower lip 14, left corner 61, right corner 291)
  const mouthY = eyeY + 0.145;
  const mouthHalfW = 0.036;
  const gap = 0.005 + clamp(jawOpen, 0, 1) * 0.042;
  lms[FACE_INDICES.mouth.upperLip] = { x: 0.5 + swayX, y: mouthY - gap * 0.3, z: -0.02 };
  lms[FACE_INDICES.mouth.lowerLip] = { x: 0.5 + swayX, y: mouthY + gap * 0.7, z: -0.02 };
  lms[FACE_INDICES.mouth.leftCorner] = { x: 0.5 + swayX - mouthHalfW, y: mouthY + 0.003, z: -0.01 };
  lms[FACE_INDICES.mouth.rightCorner] = { x: 0.5 + swayX + mouthHalfW, y: mouthY + 0.003, z: -0.01 };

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

/** 2 Fingers Up (Index + Middle extended with adjustable spread) -> Water / Eye Cover / Shadow Clone. */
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

/** 3 Fingers Up (Index + Middle + Ring UP, Pinky DOWN) -> Lightning / Chidori (`three_fingers`). */
function makeThreeFingerHand(cx, cy, s = 0.85) {
  const h = makeTwoFingerHand(cx, cy, 0.72, s);
  h[14] = { x: cx - 0.048 * s, y: cy - 0.062 * s, z: 0 };
  h[15] = { x: cx - 0.054 * s, y: cy - 0.122 * s, z: 0 };
  h[16] = { x: cx - 0.060 * s, y: cy - 0.175 * s, z: 0 };
  return h;
}

/** 4 Fingers Up straight with thumb tucked across palm -> Wind Vortex (`four_fingers`). */
function makeWindHand(cx, cy, s = 0.85) {
  return [
    { x: cx, y: cy + 0.16 * s, z: 0 },              // 0 wrist
    { x: cx + 0.032 * s, y: cy + 0.115 * s, z: 0 }, // 1
    { x: cx + 0.040 * s, y: cy + 0.078 * s, z: 0 }, // 2
    { x: cx + 0.015 * s, y: cy + 0.055 * s, z: 0 }, // 3
    { x: cx - 0.018 * s, y: cy + 0.044 * s, z: -0.01 }, // 4 thumb tucked tightly across palm
    { x: cx + 0.034 * s, y: cy + 0.014 * s, z: 0 }, // 5 index mcp
    { x: cx + 0.038 * s, y: cy - 0.068 * s, z: 0 }, // 6
    { x: cx + 0.042 * s, y: cy - 0.132 * s, z: 0 }, // 7
    { x: cx + 0.046 * s, y: cy - 0.194 * s, z: 0 }, // 8 index tip straight up
    { x: cx + 0.004 * s, y: cy + 0.004 * s, z: 0 }, // 9 middle mcp
    { x: cx + 0.004 * s, y: cy - 0.080 * s, z: 0 }, // 10
    { x: cx + 0.004 * s, y: cy - 0.146 * s, z: 0 }, // 11
    { x: cx + 0.004 * s, y: cy - 0.210 * s, z: 0 }, // 12 middle tip straight up
    { x: cx - 0.028 * s, y: cy + 0.014 * s, z: 0 }, // 13 ring mcp
    { x: cx - 0.032 * s, y: cy - 0.066 * s, z: 0 }, // 14
    { x: cx - 0.036 * s, y: cy - 0.130 * s, z: 0 }, // 15
    { x: cx - 0.040 * s, y: cy - 0.190 * s, z: 0 }, // 16 ring tip straight up
    { x: cx - 0.058 * s, y: cy + 0.038 * s, z: 0 }, // 17 pinky mcp
    { x: cx - 0.064 * s, y: cy - 0.034 * s, z: 0 }, // 18
    { x: cx - 0.070 * s, y: cy - 0.090 * s, z: 0 }, // 19
    { x: cx - 0.076 * s, y: cy - 0.146 * s, z: 0 }, // 20 pinky tip straight up
  ];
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

/** Tightly clenched Closed Fist -> Chakra Fist / Shockwave Punch (`closed_fist`). */
function makeClosedFistHand(cx, cy, s = 0.85) {
  return [
    { x: cx, y: cy + 0.16 * s, z: 0.02 },              // 0 wrist
    { x: cx + 0.040 * s, y: cy + 0.112 * s, z: 0.01 }, // 1
    { x: cx + 0.058 * s, y: cy + 0.066 * s, z: 0.0 },  // 2
    { x: cx + 0.042 * s, y: cy + 0.026 * s, z: -0.02 },// 3
    { x: cx + 0.008 * s, y: cy + 0.016 * s, z: -0.03 },// 4 thumb wrapped snugly over knuckles
    { x: cx + 0.030 * s, y: cy + 0.012 * s, z: 0.0 },  // 5 index mcp
    { x: cx + 0.030 * s, y: cy - 0.038 * s, z: -0.02 },// 6 index pip
    { x: cx + 0.024 * s, y: cy + 0.020 * s, z: -0.01 },// 7
    { x: cx + 0.018 * s, y: cy + 0.058 * s, z: 0.0 },  // 8 index tip curled tightly
    { x: cx - 0.004 * s, y: cy + 0.008 * s, z: 0.0 },  // 9 middle mcp
    { x: cx - 0.004 * s, y: cy - 0.042 * s, z: -0.02 },// 10 middle pip
    { x: cx - 0.004 * s, y: cy + 0.020 * s, z: -0.01 },// 11
    { x: cx - 0.004 * s, y: cy + 0.060 * s, z: 0.0 },  // 12 middle tip curled tightly
    { x: cx - 0.036 * s, y: cy + 0.022 * s, z: 0.0 },  // 13 ring mcp
    { x: cx - 0.036 * s, y: cy - 0.024 * s, z: -0.02 },// 14 ring pip
    { x: cx - 0.032 * s, y: cy + 0.032 * s, z: -0.01 },// 15
    { x: cx - 0.026 * s, y: cy + 0.068 * s, z: 0.0 },  // 16 ring tip curled tightly
    { x: cx - 0.064 * s, y: cy + 0.044 * s, z: 0.0 },  // 17 pinky mcp
    { x: cx - 0.064 * s, y: cy + 0.004 * s, z: -0.02 },// 18 pinky pip
    { x: cx - 0.056 * s, y: cy + 0.048 * s, z: -0.01 },// 19
    { x: cx - 0.046 * s, y: cy + 0.076 * s, z: 0.0 },  // 20 pinky tip curled tightly
  ];
}

/**
 * Relaxed neutral hand (half-curled, distinct from both extended fingers and clenched fist) -> `"idle"`.
 */
function makeIdleHand(cx, cy, s = 0.85) {
  return [
    { x: cx, y: cy + 0.16 * s, z: 0 },              // 0 wrist
    { x: cx + 0.042 * s, y: cy + 0.115 * s, z: 0 }, // 1
    { x: cx + 0.076 * s, y: cy + 0.072 * s, z: 0 }, // 2
    { x: cx + 0.098 * s, y: cy + 0.032 * s, z: 0 }, // 3
    { x: cx + 0.112 * s, y: cy - 0.005 * s, z: 0 }, // 4 thumb relaxed out
    { x: cx + 0.032 * s, y: cy + 0.016 * s, z: 0 }, // 5 index mcp
    { x: cx + 0.034 * s, y: cy - 0.052 * s, z: 0 }, // 6 index pip
    { x: cx + 0.038 * s, y: cy - 0.062 * s, z: -0.02 }, // 7
    { x: cx + 0.040 * s, y: cy - 0.066 * s, z: -0.03 }, // 8 tip ~1.07x pip (not extended, not fist)
    { x: cx - 0.004 * s, y: cy + 0.010 * s, z: 0 }, // 9 middle mcp
    { x: cx - 0.004 * s, y: cy - 0.058 * s, z: 0 }, // 10 middle pip
    { x: cx - 0.004 * s, y: cy - 0.068 * s, z: -0.02 }, // 11
    { x: cx - 0.004 * s, y: cy - 0.072 * s, z: -0.03 }, // 12 tip ~1.07x pip
    { x: cx - 0.038 * s, y: cy + 0.022 * s, z: 0 }, // 13 ring mcp
    { x: cx - 0.042 * s, y: cy - 0.042 * s, z: 0 }, // 14 ring pip
    { x: cx - 0.044 * s, y: cy - 0.052 * s, z: -0.02 }, // 15
    { x: cx - 0.046 * s, y: cy - 0.056 * s, z: -0.03 }, // 16 tip ~1.07x pip
    { x: cx - 0.068 * s, y: cy + 0.046 * s, z: 0 }, // 17 pinky mcp
    { x: cx - 0.074 * s, y: cy - 0.008 * s, z: 0 }, // 18 pinky pip
    { x: cx - 0.076 * s, y: cy - 0.016 * s, z: -0.02 }, // 19
    { x: cx - 0.078 * s, y: cy - 0.020 * s, z: -0.03 }, // 20 tip ~1.07x pip
  ];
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
  // Subtle natural blink every ~4.6 seconds (overridden in `eyecover` for crisp Amaterasu pulse)
  const blinkCycle = globalT % 4.6;
  const naturalBlink =
    blinkCycle > 4.42 ? Math.sin(((blinkCycle - 4.42) / 0.18) * Math.PI) * 0.62 : 0;

  if (sceneId === "breath") {
    // Smooth wide-open Katon Fire Breath cycle (3.8s): open wide (0.2..2.8s), brief inhale close (2.8..3.8s)
    const cycleT = localT % 3.8;
    let jawOpen = 0.08;
    if (cycleT < 0.35) {
      jawOpen = lerp(0.08, 0.86, smoothstep(cycleT / 0.35));
    } else if (cycleT < 2.85) {
      jawOpen = 0.82 + Math.sin(localT * 6.5) * 0.06;
    } else if (cycleT < 3.25) {
      jawOpen = lerp(0.84, 0.08, smoothstep((cycleT - 2.85) / 0.4));
    }
    const faceData = makeSyntheticFace(globalT, jawOpen);
    return {
      face: faceData.lms,
      blendshapes: {
        eyeBlinkRight: naturalBlink,
        eyeBlinkLeft: naturalBlink,
        jawOpen,
      },
      hands: [],
      phaseLabel: jawOpen > 0.42 ? "Katon: Fire Breath" : "Inhaling Chakra",
    };
  }

  const faceData = makeSyntheticFace(globalT, 0.05);
  const blendshapes = {
    eyeBlinkRight: sceneId === "eyecover" ? 0 : naturalBlink,
    eyeBlinkLeft: sceneId === "eyecover" ? 0 : naturalBlink,
    jawOpen: 0.05,
  };

  if (sceneId === "combos") {
    // Fire + Water in mid-lower frame (y ~ 0.64), close together so Steam Burst renders immediately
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

  if (sceneId === "fusions") {
    // Cycles smoothly through Fire+Wind Inferno, Water+Lightning Storm, Water+Wind Frost, Fire+Lightning Plasma
    const subDur = 2.8;
    const idx = Math.floor(localT / subDur) % 4;
    const sep = 0.044 + Math.sin(localT * 2.2) * 0.010;
    const cyA = 0.65 + Math.sin(localT * 1.9) * 0.016;
    const cyB = 0.65 + Math.cos(localT * 1.7) * 0.016;

    if (idx === 0) {
      return {
        face: faceData.lms,
        blendshapes,
        hands: [makeFireHand(0.50 - sep, cyA), makeWindHand(0.50 + sep, cyB)],
        phaseLabel: "Inferno Tornado (Fire + Wind)",
      };
    }
    if (idx === 1) {
      return {
        face: faceData.lms,
        blendshapes,
        hands: [makeTwoFingerHand(0.50 - sep, cyA, 0.85), makeThreeFingerHand(0.50 + sep, cyB)],
        phaseLabel: "Storm Style (Water + Lightning)",
      };
    }
    if (idx === 2) {
      return {
        face: faceData.lms,
        blendshapes,
        hands: [makeTwoFingerHand(0.50 - sep, cyA, 0.85), makeWindHand(0.50 + sep, cyB)],
        phaseLabel: "Ice Style (Water + Wind)",
      };
    }
    return {
      face: faceData.lms,
      blendshapes,
      hands: [makeFireHand(0.50 - sep, cyA), makeThreeFingerHand(0.50 + sep, cyB)],
      phaseLabel: "Plasma Flare (Fire + Lightning)",
    };
  }

  if (sceneId === "lightning") {
    // Hand 1 = 3-finger Chidori Lightning, Hand 2 = 4-finger Wind Vortex (well separated at y ~ 0.64)
    const lx = 0.34 + Math.sin(localT * 2.4) * 0.025;
    const ly = 0.64 + Math.cos(localT * 2.8) * 0.02;
    const wx = 0.66 + Math.cos(localT * 2.1) * 0.025;
    const wy = 0.64 + Math.sin(localT * 2.3) * 0.02;
    return {
      face: faceData.lms,
      blendshapes,
      hands: [makeThreeFingerHand(lx, ly), makeWindHand(wx, wy)],
      phaseLabel: "Chidori Lightning + Wind Vortex",
    };
  }

  if (sceneId === "fist") {
    // Hand 1 = Closed Chakra Fist punching rapidly toward camera every 2.2s (y ~ 0.66)
    const cycleT = localT % 2.2;
    let s = 0.82;
    let cx = 0.50;
    let cy = 0.66;
    if (cycleT < 0.75) {
      // Idle charge & gentle pullback
      const u = smoothstep(cycleT / 0.75);
      s = lerp(0.84, 0.74, u);
      cy = lerp(0.66, 0.69, u);
    } else if (cycleT < 0.94) {
      // Crisp forward shockwave punch! (Rapid palmScale growth -> triggers punchImpulse)
      const u = smoothstep((cycleT - 0.75) / 0.19);
      s = lerp(0.74, 1.38, u);
      cy = lerp(0.69, 0.61, u);
    } else if (cycleT < 1.35) {
      // Hold impact peak
      s = 1.38 - (cycleT - 0.94) * 0.12;
      cy = 0.61;
    } else {
      // Smooth retract
      const u = smoothstep((cycleT - 1.35) / 0.85);
      s = lerp(1.33, 0.84, u);
      cy = lerp(0.61, 0.66, u);
    }
    return {
      face: faceData.lms,
      blendshapes,
      hands: [makeClosedFistHand(cx, cy, s)],
      phaseLabel: cycleT >= 0.75 && cycleT < 1.2 ? "Shockwave Punch!" : "Chakra Fist",
    };
  }

  if (sceneId === "rasengan") {
    // Single cupped hand swirling at y ~ 0.66 with a crisp wrist flick every 2.6s to launch a projectile!
    const cycleT = localT % 2.6;
    let cx = 0.44 + Math.sin(localT * 1.8) * 0.025;
    let cy = 0.68 + Math.cos(localT * 2.2) * 0.018;

    if (cycleT >= 1.35 && cycleT < 1.54) {
      // Sharp swipe flick right-and-slightly-up (well below eye band: y stays >= 0.60)
      const u = (cycleT - 1.35) / 0.19;
      cx = lerp(0.42, 0.64, u);
      cy = lerp(0.69, 0.60, u);
    } else if (cycleT >= 1.54 && cycleT < 2.25) {
      const u = smoothstep((cycleT - 1.54) / 0.71);
      cx = lerp(0.64, 0.44, u);
      cy = lerp(0.60, 0.68, u);
    }

    return {
      face: faceData.lms,
      blendshapes,
      hands: [makeCuppedHand(cx, cy)],
      phaseLabel: cycleT >= 1.35 && cycleT < 1.75 ? "Rasengan Launch!" : "Rasengan",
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

  if (sceneId === "clones") {
    // Both hands `two_fingers` approaching & crossing tightly in center (y ~ 0.65) -> Shadow Clone POOF!
    const cycleT = localT % 2.8;
    let sep = 0.11;
    if (cycleT < 0.55) {
      sep = lerp(0.11, 0.008, smoothstep(cycleT / 0.55));
    } else if (cycleT < 1.45) {
      sep = 0.008;
    } else if (cycleT < 2.05) {
      sep = lerp(0.008, 0.11, smoothstep((cycleT - 1.45) / 0.6));
    }
    const cy = 0.65 + Math.sin(localT * 2.0) * 0.012;
    return {
      face: faceData.lms,
      blendshapes,
      hands: [
        makeTwoFingerHand(0.50 - sep, cy, 0.42),
        makeTwoFingerHand(0.50 + sep, cy, 0.42),
      ],
      phaseLabel: sep < 0.03 ? "Shadow Clone POOF!" : "Shadow Clone Cross-Seal",
    };
  }

  if (sceneId === "eyecover") {
    // 5.6s cycle: cover right eye (0..1.5s) -> pullback (1.5..2.05s) -> open reveal (2.05..3.05s)
    //             -> crisp hard blink (3.05..3.28s) for Amaterasu! -> burning reveal (3.28..5.1s) -> re-cover
    const cycleT = localT % 5.6;
    const coverHand = makeTwoFingerHand(faceData.rightEye.x, faceData.rightEye.y + 0.155, 0.38, 0.85);
    const restHand = makeIdleHand(0.28, 0.72, 0.85);

    let hand;
    if (cycleT < 1.5) {
      hand = coverHand;
    } else if (cycleT < 2.05) {
      hand = lerpHand(coverHand, restHand, smoothstep((cycleT - 1.5) / 0.55));
    } else if (cycleT < 5.1) {
      hand = restHand;
    } else {
      hand = lerpHand(restHand, coverHand, smoothstep((cycleT - 5.1) / 0.5));
    }

    // Crisp hard-blink pulse (> 0.72) after eye reveal so Amaterasu triggers reliably!
    let hardBlink = 0;
    if (cycleT >= 3.05 && cycleT <= 3.28) {
      hardBlink = Math.sin(((cycleT - 3.05) / 0.23) * Math.PI) * 0.94;
    }

    return {
      face: faceData.lms,
      blendshapes: {
        eyeBlinkRight: hardBlink,
        eyeBlinkLeft: hardBlink,
        jawOpen: 0.05,
      },
      hands: [hand],
      phaseLabel:
        cycleT < 1.5
          ? "Eye Cover (Charging)"
          : cycleT >= 3.05 && cycleT < 4.9
            ? "Eye Reveal + Amaterasu!"
            : "Eye Reveal",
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
 */
export function createDemoProvider(sceneName = "showcase") {
  const validIds = new Set(DEMO_SCENES.map((s) => s.id));
  const selected = validIds.has(sceneName) ? sceneName : "showcase";
  const showcaseOrder = [
    "combos",
    "fusions",
    "lightning",
    "fist",
    "rasengan",
    "odama",
    "clones",
    "eyecover",
    "breath",
  ];
  const phaseDuration = 5.6; // seconds per phase in Auto Showcase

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
