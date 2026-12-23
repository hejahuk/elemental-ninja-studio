/**
 * ============================================================================
 * CONFIGURATION & CONSTANTS
 * ----------------------------------------------------------------------------
 * Central settings, verified MediaPipe CDN/model URLs, FaceLandmarker 478-point
 * landmark indices, chakra color themes, background modes, eye styles,
 * tracking smoothing speeds, and quality presets.
 * ============================================================================
 */

/* ----------------------------------------------------------------------------
   1. MEDIAPIPE CONFIGURATION & VERIFIED CDN / MODEL SOURCES
   SDK:      @mediapipe/tasks-vision v1.5.0 (Official Google AI Edge Web SDK)
   Verified: https://developers.google.com/edge/mediapipe/solutions/setup_web
             https://github.com/google-ai-edge/mediapipe-samples-web
             https://www.jsdelivr.com/package/npm/@mediapipe/tasks-vision
   Note:     Update the URLs inside MEDIAPIPE_CONFIG below if a future CDN
             or MediaPipe model URL changes.
   ---------------------------------------------------------------------------- */
export const MEDIAPIPE_CONFIG = {
  version: "1.5.0",
  moduleUrl: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs",
  wasmPath: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm",
  handModelUrls: [
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    "https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task",
  ],
  faceModelUrls: [
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    "https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/resolve/main/face_landmarker.task",
  ],
};

/* ----------------------------------------------------------------------------
   2. FACE LANDMARKER 478-POINT MESH INDICES
   Official MediaPipe FaceLandmarker indices (verified from
   mediapipe/tasks/web/vision/face_landmarker/face_landmarks_connections.ts):
   - Subject's RIGHT eye: contour 33..133, iris center 468, ring 469..472
   - Subject's LEFT eye:  contour 263..362, iris center 473, ring 474..477
   - Mouth inner lips (13, 14) & corners (61, 291) for Fire Breath (jawOpen)
   - Outer temple/cheek anchors for Byakugan radial veins
   Both HandLandmarker and FaceLandmarker run on the raw <video> frame and
   pass through identical Mirror + object-fit:cover mapping, so covering an
   eye in Mirror ON or Mirror OFF always matches that exact eye.
   ---------------------------------------------------------------------------- */
export const FACE_INDICES = {
  noseBridge: 168,
  noseUpper: 6,
  noseBridgePoints: [168, 6],
  noseTip: 1,
  forehead: 10,
  chin: 152,
  mouth: {
    upperLip: 13,
    lowerLip: 14,
    leftCorner: 61,
    rightCorner: 291,
  },
  rightTemple: [127, 234, 93, 132],
  leftTemple: [356, 454, 323, 361],
  right: {
    // Subject's anatomical right eye (right side of screen in Mirror Mode)
    label: "Right",
    blendshape: "eyeBlinkRight",
    outer: 33,
    inner: 133,
    top: 159,
    bottom: 145,
    irisCenter: 468,
    irisRing: [469, 470, 471, 472],
    contour: [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
    brow: 105,
    temple: [127, 234, 93, 132],
  },
  left: {
    // Subject's anatomical left eye (left side of screen in Mirror Mode)
    label: "Left",
    blendshape: "eyeBlinkLeft",
    outer: 263,
    inner: 362,
    top: 386,
    bottom: 374,
    irisCenter: 473,
    irisRing: [474, 475, 476, 477],
    contour: [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249],
    brow: 334,
    temple: [356, 454, 323, 361],
  },
};

/* ----------------------------------------------------------------------------
   3. CHAKRA COLOR THEMES, BACKGROUND MODES & DOJUTSU EYE STYLES
   Each element palette provides both hex strings (`core`, `primary`,
   `secondary`, `glow`) and comma-separated RGB triplets (`coreRgb`,
   `primaryRgb`, `secondaryRgb`, `glowRgb`) for zero-allocation `rgba()` draws.
   ---------------------------------------------------------------------------- */
export const CHAKRA_THEMES = {
  classic: {
    id: "classic",
    label: "Classic",
    accent: "#7C3AED",
    fire: {
      core: "#fffce8",
      primary: "#ffa826",
      secondary: "#e83a08",
      glow: "#ff6c14",
      coreRgb: "255, 252, 232",
      primaryRgb: "255, 168, 38",
      secondaryRgb: "232, 58, 8",
      glowRgb: "255, 108, 20",
    },
    water: {
      core: "#f0fdff",
      primary: "#38e1ff",
      secondary: "#0284c7",
      glow: "#0ea5e9",
      coreRgb: "240, 253, 255",
      primaryRgb: "56, 225, 255",
      secondaryRgb: "2, 132, 199",
      glowRgb: "14, 165, 233",
    },
    rasengan: {
      core: "#ffffff",
      primary: "#68e0ff",
      secondary: "#0e98f5",
      glow: "#38cdff",
      coreRgb: "255, 255, 255",
      primaryRgb: "104, 224, 255",
      secondaryRgb: "14, 152, 245",
      glowRgb: "56, 205, 255",
    },
    lightning: {
      core: "#ffffff",
      primary: "#7df3ff",
      secondary: "#2563eb",
      glow: "#38bdf8",
      coreRgb: "255, 255, 255",
      primaryRgb: "125, 243, 255",
      secondaryRgb: "37, 99, 235",
      glowRgb: "56, 189, 248",
    },
    wind: {
      core: "#f0fdf4",
      primary: "#6ee7b7",
      secondary: "#10b981",
      glow: "#34d399",
      coreRgb: "240, 253, 244",
      primaryRgb: "110, 231, 183",
      secondaryRgb: "16, 185, 129",
      glowRgb: "52, 211, 153",
    },
    fist: {
      core: "#f5f3ff",
      primary: "#a78bfa",
      secondary: "#7c3aed",
      glow: "#8b5cf6",
      coreRgb: "245, 243, 255",
      primaryRgb: "167, 139, 250",
      secondaryRgb: "124, 58, 237",
      glowRgb: "139, 92, 246",
    },
    steam: {
      core: "#f8fafc",
      primary: "#e2e8f0",
      secondary: "#94a3b8",
      glow: "#cbd5e1",
      coreRgb: "248, 250, 252",
      primaryRgb: "226, 232, 240",
      secondaryRgb: "148, 163, 184",
      glowRgb: "203, 213, 225",
    },
  },

  amaterasu: {
    id: "amaterasu",
    label: "Amaterasu",
    accent: "#c026d3",
    fire: {
      core: "#fae8ff",
      primary: "#d946ef",
      secondary: "#4c0519",
      glow: "#9d174d",
      coreRgb: "250, 232, 255",
      primaryRgb: "217, 70, 239",
      secondaryRgb: "76, 5, 25",
      glowRgb: "157, 23, 77",
    },
    water: {
      core: "#f3e8ff",
      primary: "#a855f7",
      secondary: "#3b0764",
      glow: "#7e22ce",
      coreRgb: "243, 232, 255",
      primaryRgb: "168, 85, 247",
      secondaryRgb: "59, 7, 100",
      glowRgb: "126, 34, 206",
    },
    rasengan: {
      core: "#fdf4ff",
      primary: "#c084fc",
      secondary: "#581c87",
      glow: "#a21caf",
      coreRgb: "253, 244, 255",
      primaryRgb: "192, 132, 252",
      secondaryRgb: "88, 28, 135",
      glowRgb: "162, 28, 175",
    },
    lightning: {
      core: "#ffffff",
      primary: "#f472b6",
      secondary: "#7e22ce",
      glow: "#c026d3",
      coreRgb: "255, 255, 255",
      primaryRgb: "244, 114, 182",
      secondaryRgb: "126, 34, 206",
      glowRgb: "192, 38, 211",
    },
    wind: {
      core: "#f5f3ff",
      primary: "#c084fc",
      secondary: "#4c1d95",
      glow: "#9333ea",
      coreRgb: "245, 243, 255",
      primaryRgb: "192, 132, 252",
      secondaryRgb: "76, 29, 149",
      glowRgb: "147, 51, 234",
    },
    fist: {
      core: "#ffe4e6",
      primary: "#f43f5e",
      secondary: "#581c87",
      glow: "#be123c",
      coreRgb: "255, 228, 230",
      primaryRgb: "244, 63, 94",
      secondaryRgb: "88, 28, 135",
      glowRgb: "190, 18, 60",
    },
    steam: {
      core: "#f5f3ff",
      primary: "#c4b5fd",
      secondary: "#4c1d95",
      glow: "#7e22ce",
      coreRgb: "245, 243, 255",
      primaryRgb: "196, 181, 253",
      secondaryRgb: "76, 29, 149",
      glowRgb: "126, 34, 206",
    },
  },

  cyber: {
    id: "cyber",
    label: "Cyber Neon",
    accent: "#00f5ff",
    fire: {
      core: "#fff0f7",
      primary: "#ff2e97",
      secondary: "#ff006e",
      glow: "#f72585",
      coreRgb: "255, 240, 247",
      primaryRgb: "255, 46, 151",
      secondaryRgb: "255, 0, 110",
      glowRgb: "247, 37, 133",
    },
    water: {
      core: "#ecfeff",
      primary: "#00f5ff",
      secondary: "#0ea5e9",
      glow: "#06b6d4",
      coreRgb: "236, 254, 255",
      primaryRgb: "0, 245, 255",
      secondaryRgb: "14, 165, 233",
      glowRgb: "6, 182, 212",
    },
    rasengan: {
      core: "#ffffff",
      primary: "#00f5d4",
      secondary: "#00bbf9",
      glow: "#9b5de5",
      coreRgb: "255, 255, 255",
      primaryRgb: "0, 245, 212",
      secondaryRgb: "0, 187, 249",
      glowRgb: "155, 93, 229",
    },
    lightning: {
      core: "#ffffff",
      primary: "#4cc9f0",
      secondary: "#f72585",
      glow: "#7209b7",
      coreRgb: "255, 255, 255",
      primaryRgb: "76, 201, 240",
      secondaryRgb: "247, 37, 133",
      glowRgb: "114, 9, 183",
    },
    wind: {
      core: "#f0fdf4",
      primary: "#39ff14",
      secondary: "#00f5d4",
      glow: "#10b981",
      coreRgb: "240, 253, 244",
      primaryRgb: "57, 255, 20",
      secondaryRgb: "0, 245, 212",
      glowRgb: "16, 185, 129",
    },
    fist: {
      core: "#ffffff",
      primary: "#ff00ff",
      secondary: "#00f5ff",
      glow: "#9b5de5",
      coreRgb: "255, 255, 255",
      primaryRgb: "255, 0, 255",
      secondaryRgb: "0, 245, 255",
      glowRgb: "155, 93, 229",
    },
    steam: {
      core: "#ecfeff",
      primary: "#67e8f9",
      secondary: "#c084fc",
      glow: "#38bdf8",
      coreRgb: "236, 254, 255",
      primaryRgb: "103, 232, 249",
      secondaryRgb: "192, 132, 252",
      glowRgb: "56, 189, 248",
    },
  },

  golden: {
    id: "golden",
    label: "Golden Sage",
    accent: "#facc15",
    fire: {
      core: "#fffff0",
      primary: "#facc15",
      secondary: "#ea580c",
      glow: "#f59e0b",
      coreRgb: "255, 255, 240",
      primaryRgb: "250, 204, 21",
      secondaryRgb: "234, 88, 12",
      glowRgb: "245, 158, 11",
    },
    water: {
      core: "#fefce8",
      primary: "#fde047",
      secondary: "#0284c7",
      glow: "#eab308",
      coreRgb: "254, 252, 232",
      primaryRgb: "253, 224, 71",
      secondaryRgb: "2, 132, 199",
      glowRgb: "234, 179, 8",
    },
    rasengan: {
      core: "#ffffff",
      primary: "#fde047",
      secondary: "#f59e0b",
      glow: "#fbbf24",
      coreRgb: "255, 255, 255",
      primaryRgb: "253, 224, 71",
      secondaryRgb: "245, 158, 11",
      glowRgb: "251, 191, 36",
    },
    lightning: {
      core: "#ffffff",
      primary: "#fef08a",
      secondary: "#d97706",
      glow: "#facc15",
      coreRgb: "255, 255, 255",
      primaryRgb: "254, 240, 138",
      secondaryRgb: "217, 119, 6",
      glowRgb: "250, 204, 21",
    },
    wind: {
      core: "#fefce8",
      primary: "#fde68a",
      secondary: "#f59e0b",
      glow: "#fbbf24",
      coreRgb: "254, 252, 232",
      primaryRgb: "253, 230, 138",
      secondaryRgb: "245, 158, 11",
      glowRgb: "251, 191, 36",
    },
    fist: {
      core: "#ffffff",
      primary: "#fbbf24",
      secondary: "#dc2626",
      glow: "#f59e0b",
      coreRgb: "255, 255, 255",
      primaryRgb: "251, 191, 36",
      secondaryRgb: "220, 38, 38",
      glowRgb: "245, 158, 11",
    },
    steam: {
      core: "#fefce8",
      primary: "#fef08a",
      secondary: "#fcd34d",
      glow: "#eab308",
      coreRgb: "254, 252, 232",
      primaryRgb: "254, 240, 138",
      secondaryRgb: "252, 211, 77",
      glowRgb: "234, 179, 8",
    },
  },

  crimson: {
    id: "crimson",
    label: "Crimson Eclipse",
    accent: "#ef4444",
    fire: {
      core: "#fff1f2",
      primary: "#ff3b4f",
      secondary: "#991b1b",
      glow: "#dc2626",
      coreRgb: "255, 241, 242",
      primaryRgb: "255, 59, 79",
      secondaryRgb: "153, 27, 27",
      glowRgb: "220, 38, 38",
    },
    water: {
      core: "#ffe4e6",
      primary: "#fb7185",
      secondary: "#9f1239",
      glow: "#e11d48",
      coreRgb: "255, 228, 230",
      primaryRgb: "251, 113, 133",
      secondaryRgb: "159, 18, 57",
      glowRgb: "225, 29, 72",
    },
    rasengan: {
      core: "#fff1f2",
      primary: "#f43f5e",
      secondary: "#881337",
      glow: "#e11d48",
      coreRgb: "255, 241, 242",
      primaryRgb: "244, 63, 94",
      secondaryRgb: "136, 19, 55",
      glowRgb: "225, 29, 72",
    },
    lightning: {
      core: "#ffffff",
      primary: "#fda4af",
      secondary: "#dc2626",
      glow: "#f43f5e",
      coreRgb: "255, 255, 255",
      primaryRgb: "253, 164, 175",
      secondaryRgb: "220, 38, 38",
      glowRgb: "244, 63, 94",
    },
    wind: {
      core: "#ffe4e6",
      primary: "#fb7185",
      secondary: "#991b1b",
      glow: "#dc2626",
      coreRgb: "255, 228, 230",
      primaryRgb: "251, 113, 133",
      secondaryRgb: "153, 27, 27",
      glowRgb: "220, 38, 38",
    },
    fist: {
      core: "#fff1f2",
      primary: "#ef4444",
      secondary: "#7f1d1d",
      glow: "#dc2626",
      coreRgb: "255, 241, 242",
      primaryRgb: "239, 68, 68",
      secondaryRgb: "127, 29, 29",
      glowRgb: "220, 38, 38",
    },
    steam: {
      core: "#ffe4e6",
      primary: "#fda4af",
      secondary: "#9f1239",
      glow: "#e11d48",
      coreRgb: "255, 228, 230",
      primaryRgb: "253, 164, 175",
      secondaryRgb: "159, 18, 57",
      glowRgb: "225, 29, 72",
    },
  },
};

export const BACKGROUND_MODES = {
  webcam: {
    id: "webcam",
    label: "Webcam",
    fill: null,
  },
  dark: {
    id: "dark",
    label: "Dark Studio",
    fill: "#07070B",
  },
  greenscreen: {
    id: "greenscreen",
    label: "Green Screen",
    fill: "#00FF00",
  },
};

export const EYE_STYLES = {
  mangekyo: {
    id: "mangekyo",
    label: "Itachi Mangekyō",
    accent: "#ef4444",
  },
  sharingan: {
    id: "sharingan",
    label: "Classic Sharingan",
    accent: "#ef4444",
  },
  rinnegan: {
    id: "rinnegan",
    label: "Rinnegan",
    accent: "#a855f7",
  },
  byakugan: {
    id: "byakugan",
    label: "Byakugan",
    accent: "#d8b4fe",
  },
  sage: {
    id: "sage",
    label: "Sage Mode",
    accent: "#f59e0b",
  },
  six_paths: {
    id: "six_paths",
    label: "Six Paths",
    accent: "#facc15",
  },
  dual_split: {
    id: "dual_split",
    label: "Dual Split (Sharingan + Rinnegan)",
    accent: "#c084fc",
  },
};

export const AURA_MODES = {
  off: {
    id: "off",
    label: "Off",
    accent: "#94a3b8",
  },
  susanoo: {
    id: "susanoo",
    label: "Susanoo Ribcage",
    accent: "#8b5cf6",
  },
  cloak: {
    id: "cloak",
    label: "Tailed-Beast Cloak",
    accent: "#f97316",
  },
};

export const ARCADE_MODES = {
  off: {
    id: "off",
    label: "Off",
    accent: "#94a3b8",
  },
  targets: {
    id: "targets",
    label: "Target Practice & Kunai",
    accent: "#38bdf8",
  },
  seals: {
    id: "seals",
    label: "Hand-Seal Challenge",
    accent: "#facc15",
  },
};

export const DEFAULT_BUILDER = {
  hueShift: 0,
  glowScale: 1,
  densityScale: 1,
  swirlScale: 1,
  gravityScale: 1,
};

export const BUILDER_PRESETS = {
  default: {
    id: "default",
    label: "Default",
    hueShift: 0,
    glowScale: 1.0,
    densityScale: 1.0,
    swirlScale: 1.0,
    gravityScale: 1.0,
  },
  sakura: {
    id: "sakura",
    label: "Sakura Petals",
    hueShift: 315,
    glowScale: 1.2,
    densityScale: 1.35,
    swirlScale: 0.85,
    gravityScale: 0.45,
  },
  galaxy: {
    id: "galaxy",
    label: "Galaxy Rasengan",
    hueShift: 70,
    glowScale: 1.45,
    densityScale: 1.3,
    swirlScale: 1.55,
    gravityScale: 0.3,
  },
  emerald: {
    id: "emerald",
    label: "Emerald Plasma",
    hueShift: 135,
    glowScale: 1.35,
    densityScale: 1.2,
    swirlScale: 1.35,
    gravityScale: 0.75,
  },
  solar: {
    id: "solar",
    label: "Solar Flare",
    hueShift: 22,
    glowScale: 1.6,
    densityScale: 1.4,
    swirlScale: 1.45,
    gravityScale: 0.6,
  },
};

/* ----------------------------------------------------------------------------
   4. TRACKING & SMOOTHING PARAMETERS
   ---------------------------------------------------------------------------- */
export const TRACKING_CONFIG = {
  // Finger counts as UP when dist(wrist 0, tip) > dist(wrist 0, pip) * 1.12
  fingerExtendedRatio: 1.12,
  // Closed fist curls each finger tightly below this ratio
  fistCurledRatio: 1.04,
  // Pinch-to-draw Calligraphy threshold: dist(thumb 4, index 8) / palmScale < 0.36
  pinchThresholdRatio: 0.36,
  // Open-palm flick speed multiplier (palmSpeed > palmScale * 4.8) & cooldown for Calligraphy ignite
  openFlickSpeedFactor: 4.8,
  openFlickCooldownSec: 0.7,
  // New elemental hand gesture must hold steady for 180 ms before switching
  gestureDebounceMs: 180,
  // Eye-cover gesture triggers slightly faster so covering an eye feels snappy
  eyeCoverDebounceMs: 95,
  // Exponential smoothing speeds (frame-rate independent)
  landmarkSmoothSpeed: 21,
  scaleSmoothSpeed: 12,
  velocitySmoothSpeed: 14,
  faceSmoothSpeed: 22,
  fadeInSpeed: 7.2,
  fadeOutSpeed: 3.1,
  // Keep hand slot alive briefly across 1-2 dropped frames before fading out
  handMissGraceMs: 120,
  // Face-loss grace periods (longer while an eye effect is actively glowing)
  faceGraceActiveMs: 1200,
  faceGraceIdleMs: 650,
  // Mouth-open threshold for Katon Fire Breath
  fireBreathJawThreshold: 0.42,
  // Hard blink threshold & cooldown for Amaterasu
  hardBlinkThreshold: 0.72,
  hardBlinkCooldownSec: 1.5,
  // MediaPipe 21-point hand skeleton bone connections for debug overlay
  handConnections: [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
  ],
};

/* ----------------------------------------------------------------------------
   5. VISUAL EFFECT QUALITY PRESETS (Strict Particle Caps for Smooth FPS)
   ---------------------------------------------------------------------------- */
export const QUALITY_PRESETS = {
  low: {
    fireMaxFlames: 38,
    fireMaxSparks: 24,
    fireFlameRate: 44,
    fireSparkRate: 18,
    fireTongueCount: 3,
    waterSegments: 14,
    waterOrbitalCount: 10,
    waterMaxDrops: 24,
    rasenganArcs: 5,
    rasenganSparks: 16,
    rasenganSwirls: 3,
    steamMaxPuffs: 26,
    steamMaxWisps: 14,
    eyeMaxFeathers: 10,
    lightningBolts: 4,
    lightningMaxSparks: 20,
    windRibbons: 3,
    windMaxWisps: 18,
    fistMaxRings: 4,
    fistMaxSparks: 18,
    projectileMaxTrail: 24,
    fireBreathMaxFlames: 42,
    comboMaxParticles: 36,
  },
  medium: {
    fireMaxFlames: 84,
    fireMaxSparks: 56,
    fireFlameRate: 88,
    fireSparkRate: 40,
    fireTongueCount: 5,
    waterSegments: 20,
    waterOrbitalCount: 18,
    waterMaxDrops: 50,
    rasenganArcs: 8,
    rasenganSparks: 30,
    rasenganSwirls: 5,
    steamMaxPuffs: 48,
    steamMaxWisps: 28,
    eyeMaxFeathers: 18,
    lightningBolts: 7,
    lightningMaxSparks: 42,
    windRibbons: 5,
    windMaxWisps: 38,
    fistMaxRings: 6,
    fistMaxSparks: 36,
    projectileMaxTrail: 48,
    fireBreathMaxFlames: 86,
    comboMaxParticles: 72,
  },
  high: {
    fireMaxFlames: 145,
    fireMaxSparks: 105,
    fireFlameRate: 145,
    fireSparkRate: 74,
    fireTongueCount: 6,
    waterSegments: 26,
    waterOrbitalCount: 26,
    waterMaxDrops: 88,
    rasenganArcs: 11,
    rasenganSparks: 48,
    rasenganSwirls: 6,
    steamMaxPuffs: 76,
    steamMaxWisps: 46,
    eyeMaxFeathers: 28,
    lightningBolts: 10,
    lightningMaxSparks: 72,
    windRibbons: 7,
    windMaxWisps: 64,
    fistMaxRings: 9,
    fistMaxSparks: 60,
    projectileMaxTrail: 80,
    fireBreathMaxFlames: 135,
    comboMaxParticles: 115,
  },
};

/* ----------------------------------------------------------------------------
   6. GESTURE-TO-EFFECT MAPPING & USER SETTINGS DEFAULTS
   ---------------------------------------------------------------------------- */
export const GESTURE_TO_EFFECT = {
  one_finger: "fire",
  two_fingers: "water",
  three_fingers: "lightning",
  four_fingers: "wind",
  cupped_hand: "rasengan",
  closed_fist: "fist",
};

export const DEFAULT_SETTINGS = {
  mirror: true,
  soundEnabled: false,
  showDebug: false,
  qualityKey: "medium",
  eyeStyle: "mangekyo",     // "mangekyo" | "sharingan" | "rinnegan" | "byakugan" | "sage" | "six_paths" | "dual_split"
  eyeLockMode: "auto",      // "auto" | "locked"
  eyeRevealSeconds: 3.0,    // 1.0 .. 5.0 seconds
  rasenganSensitivity: 60,  // 20 .. 95 (%)
  eyeTriggerDistance: 1.15, // 0.70 .. 1.60 (multiplier on inter-eye distance)
  chakraTheme: "classic",   // "classic" | "amaterasu" | "cyber" | "golden" | "crimson"
  backgroundMode: "webcam", // "webcam" | "dark" | "greenscreen"
  dualEyeMode: false,
  projectilesEnabled: true,
  fireBreathEnabled: true,
  amaterasuEnabled: true,
  tsukuyomiAuto: true,
  tsukuyomiManual: false,
  impactFramesEnabled: true,
  auraMode: "off",          // "off" | "susanoo" | "cloak"
  afterimageEnabled: false,
  calligraphyEnabled: true,
  arcadeMode: "off",        // "off" | "targets" | "seals"
  facingMode: "user",       // "user" | "environment"
  builderPreset: "default", // "default" | "sakura" | "galaxy" | "emerald" | "solar" | custom
  customBuilder: { ...DEFAULT_BUILDER },
};

export const STORAGE_KEY = "elemental-ninja-studio:settings:v1";
export const ARCADE_STORAGE_KEY = "elemental_ninja_studio_arcade_v1";
export const CUSTOM_PRESETS_STORAGE_KEY = "elemental_ninja_studio_presets_v1";
