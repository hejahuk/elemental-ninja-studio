/**
 * ============================================================================
 * CONFIGURATION & CONSTANTS
 * ----------------------------------------------------------------------------
 * Central settings, verified MediaPipe CDN/model URLs, FaceLandmarker 478-point
 * landmark indices, tracking smoothing speeds, and quality presets.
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
   Both HandLandmarker and FaceLandmarker run on the raw <video> frame and
   pass through identical Mirror + object-fit:cover mapping, so covering an
   eye in Mirror ON or Mirror OFF always matches that exact eye.
   ---------------------------------------------------------------------------- */
export const FACE_INDICES = {
  noseBridge: 168,
  noseUpper: 6,
  noseTip: 1,
  forehead: 10,
  chin: 152,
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
  },
};

/* ----------------------------------------------------------------------------
   3. TRACKING & SMOOTHING PARAMETERS
   ---------------------------------------------------------------------------- */
export const TRACKING_CONFIG = {
  // Finger counts as UP when dist(wrist 0, tip) > dist(wrist 0, pip) * 1.12
  fingerExtendedRatio: 1.12,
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
   4. VISUAL EFFECT QUALITY PRESETS (Strict Particle Caps for Smooth FPS)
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
  },
};

/* ----------------------------------------------------------------------------
   5. GESTURE-TO-EFFECT MAPPING & USER SETTINGS DEFAULTS
   ---------------------------------------------------------------------------- */
export const GESTURE_TO_EFFECT = {
  one_finger: "fire",
  two_fingers: "water",
  cupped_hand: "rasengan",
};

export const DEFAULT_SETTINGS = {
  mirror: true,
  soundEnabled: false,
  showDebug: false,
  qualityKey: "medium",
  eyeStyle: "mangekyo",     // "mangekyo" | "sharingan" | "rinnegan"
  eyeLockMode: "auto",      // "auto" | "locked"
  eyeRevealSeconds: 3.0,    // 1.0 .. 5.0 seconds
  rasenganSensitivity: 60,  // 20 .. 95 (%)
  eyeTriggerDistance: 1.15, // 0.70 .. 1.60 (multiplier on inter-eye distance)
};

export const STORAGE_KEY = "elemental-ninja-studio:settings:v1";
