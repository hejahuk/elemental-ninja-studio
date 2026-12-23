/**
 * ============================================================================
 * MULTI-HAND PERSISTENT TRACKER SLOTS, KINEMATICS, COMBOS & JUTSU CHAINS
 * ----------------------------------------------------------------------------
 * Keeps Hand 1 and Hand 2 completely isolated with per-slot landmark smoothing,
 * palm velocity, scale smoothing, punch impulse detection, swipe-to-launch
 * detection, gesture debounce (~180 ms), alpha fade, independent VFX instances,
 * two-hand elemental fusions, Shadow Clone cross-seal bursts, and Jutsu chain
 * banner tracking.
 * ============================================================================
 */

import { TRACKING_CONFIG, GESTURE_TO_EFFECT, DEFAULT_BUILDER } from "./config.js";
import { clamp, lerp, smoothFactor, dist2D } from "./math.js";

/** Per-slots-array Shadow Clone cooldown tracker (avoids leaking global state across tests). */
const shadowCloneStateMap = new WeakMap();

/**
 * Creates one isolated persistent hand tracker slot.
 * Pass `effectsRegistry` (e.g. `EFFECTS` from `src/effects/index.js`) to
 * automatically instantiate every registered per-hand effect (any entry that
 * exposes a `createInstance()` factory).
 */
export function createHandSlot(index, effectsRegistry = null) {
  const slot = {
    index,
    active: false,
    missedMs: 999,
    alpha: 0, // Smooth hand-slot visibility fade [0..1]
    points: null, // 21 smoothed canvas landmarks
    palmCenter: { x: 0, y: 0, z: 0 },
    prevPalmCenter: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0 }, // Smoothed palm velocity in px/sec
    prevSpeed: 0,
    palmNormal: { x: 0, y: -1, z: -1 },
    palmScale: 120,
    prevPalmScale: 120,
    palmScaleRate: 0, // Smoothed px/sec growth rate (positive = punching toward camera)
    scaleFactor: 1,
    cuppedScore: 0,

    // Per-slot gesture debounce state
    candidateGesture: "idle",
    candidateElapsedMs: 0,
    stableGesture: "idle",
    activeEffectId: null,
    targetEyeKey: null,
    coveredEyes: [],
    bridgeCovered: false,

    // Per-slot Pinch Calligraphy & Open-Palm Flick state
    isPinching: false,
    pinchPoint: { x: 0, y: 0 },
    pinchStrength: 0,
    openFlick: false,
    openFlickCooldown: 0,
    lastOpenFlickAt: -10,

    // Per-slot shockwave punch & swipe-to-launch kinematics
    punchImpulse: 0,
    punchTriggered: false,
    punchCooldown: 0,
    lastPunchAt: -10,
    launchEvent: null,
    launchCooldown: 0,
    lastLaunchAt: -10,

    // Per-slot isolated VFX instances and intensity fades
    effectIds: [],
    instances: {},
    intensities: {},

    /**
     * Attaches (or re-attaches) per-hand effect factories from an effects registry.
     */
    attachEffects(registry) {
      if (!registry) return;
      for (const [id, mod] of Object.entries(registry)) {
        if (mod && typeof mod.createInstance === "function" && !this.instances[id]) {
          this.effectIds.push(id);
          this.instances[id] = mod.createInstance();
          this.intensities[id] = 0;
        }
      }
    },

    reset() {
      this.active = false;
      this.missedMs = 999;
      this.alpha = 0;
      this.points = null;
      this.velocity.x = 0;
      this.velocity.y = 0;
      this.prevSpeed = 0;
      this.palmScale = 120;
      this.prevPalmScale = 120;
      this.palmScaleRate = 0;
      this.scaleFactor = 1;
      this.cuppedScore = 0;
      this.candidateGesture = "idle";
      this.candidateElapsedMs = 0;
      this.stableGesture = "idle";
      this.activeEffectId = null;
      this.targetEyeKey = null;
      this.coveredEyes = [];
      this.bridgeCovered = false;
      this.isPinching = false;
      this.pinchPoint.x = 0;
      this.pinchPoint.y = 0;
      this.pinchStrength = 0;
      this.openFlick = false;
      this.openFlickCooldown = 0;
      this.lastOpenFlickAt = -10;
      this.punchImpulse = 0;
      this.punchTriggered = false;
      this.punchCooldown = 0;
      this.lastPunchAt = -10;
      this.launchEvent = null;
      this.launchCooldown = 0;
      this.lastLaunchAt = -10;
      for (const id of this.effectIds) {
        this.intensities[id] = 0;
        if (this.instances[id] && typeof this.instances[id].reset === "function") {
          this.instances[id].reset();
        }
      }
    },
  };

  if (effectsRegistry) {
    slot.attachEffects(effectsRegistry);
  }

  return slot;
}

/**
 * Matches newly detected hands (0, 1, or 2) to persistent `handSlots[0..1]`
 * using shortest palm-center distance so hands never swap slots when crossing
 * or when one hand enters/leaves the frame.
 */
export function assignHandsToSlots(detectedHands, slots) {
  const assignments = [null, null];
  if (!detectedHands || detectedHands.length === 0) return assignments;

  if (detectedHands.length === 1) {
    const d0 = detectedHands[0];
    const s0Live = slots[0].active && slots[0].points;
    const s1Live = slots[1].active && slots[1].points;

    if (s0Live && s1Live) {
      const dist0 = dist2D(d0.palmCenter, slots[0].palmCenter);
      const dist1 = dist2D(d0.palmCenter, slots[1].palmCenter);
      if (dist0 <= dist1) assignments[0] = d0;
      else assignments[1] = d0;
    } else if (s0Live) {
      assignments[0] = d0;
    } else if (s1Live) {
      assignments[1] = d0;
    } else {
      assignments[0] = d0;
    }
    return assignments;
  }

  // Two hands detected: compare direct pairing vs swapped pairing
  const [hA, hB] = detectedHands;
  const s0Live = slots[0].active && slots[0].points;
  const s1Live = slots[1].active && slots[1].points;

  if (s0Live && s1Live) {
    const costDirect =
      dist2D(hA.palmCenter, slots[0].palmCenter) + dist2D(hB.palmCenter, slots[1].palmCenter);
    const costSwap =
      dist2D(hA.palmCenter, slots[1].palmCenter) + dist2D(hB.palmCenter, slots[0].palmCenter);
    if (costDirect <= costSwap) {
      assignments[0] = hA;
      assignments[1] = hB;
    } else {
      assignments[0] = hB;
      assignments[1] = hA;
    }
  } else if (s0Live) {
    if (dist2D(hA.palmCenter, slots[0].palmCenter) <= dist2D(hB.palmCenter, slots[0].palmCenter)) {
      assignments[0] = hA;
      assignments[1] = hB;
    } else {
      assignments[0] = hB;
      assignments[1] = hA;
    }
  } else if (s1Live) {
    if (dist2D(hA.palmCenter, slots[1].palmCenter) <= dist2D(hB.palmCenter, slots[1].palmCenter)) {
      assignments[1] = hA;
      assignments[0] = hB;
    } else {
      assignments[1] = hB;
      assignments[0] = hA;
    }
  } else {
    // Fresh dual entry: order left-to-right on screen for predictable H1 / H2 labels
    if (hA.palmCenter.x <= hB.palmCenter.x) {
      assignments[0] = hA;
      assignments[1] = hB;
    } else {
      assignments[0] = hB;
      assignments[1] = hA;
    }
  }

  return assignments;
}

/**
 * Updates a single hand slot's smoothed 21 landmarks, palm center, palm normal,
 * palm scale, palm scale growth rate, velocity, visibility alpha, and miss-grace timer.
 */
export function updateHandSlotTracking(slot, detectedHand, dt) {
  const posAlpha = smoothFactor(TRACKING_CONFIG.landmarkSmoothSpeed, dt);
  const scaleAlpha = smoothFactor(TRACKING_CONFIG.scaleSmoothSpeed, dt);
  const velAlpha = smoothFactor(TRACKING_CONFIG.velocitySmoothSpeed, dt);
  const rateAlpha = smoothFactor(16, dt);

  if (detectedHand) {
    if (!slot.active || !slot.points) {
      slot.points = detectedHand.pts.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      slot.palmCenter = { ...detectedHand.palmCenter };
      slot.prevPalmCenter = { ...detectedHand.palmCenter };
      slot.palmNormal = { ...detectedHand.palmNormal };
      slot.palmScale = detectedHand.palmScale;
      slot.prevPalmScale = detectedHand.palmScale;
      slot.palmScaleRate = 0;
      slot.velocity.x = 0;
      slot.velocity.y = 0;
      slot.prevSpeed = 0;
    } else {
      slot.prevPalmCenter.x = slot.palmCenter.x;
      slot.prevPalmCenter.y = slot.palmCenter.y;
      slot.prevPalmCenter.z = slot.palmCenter.z;
      slot.prevPalmScale = slot.palmScale;
      slot.prevSpeed = Math.hypot(slot.velocity.x, slot.velocity.y);

      for (let k = 0; k < 21; k++) {
        slot.points[k].x = lerp(slot.points[k].x, detectedHand.pts[k].x, posAlpha);
        slot.points[k].y = lerp(slot.points[k].y, detectedHand.pts[k].y, posAlpha);
        slot.points[k].z = lerp(slot.points[k].z, detectedHand.pts[k].z, posAlpha);
      }
      slot.palmCenter.x = lerp(slot.palmCenter.x, detectedHand.palmCenter.x, posAlpha);
      slot.palmCenter.y = lerp(slot.palmCenter.y, detectedHand.palmCenter.y, posAlpha);
      slot.palmCenter.z = lerp(slot.palmCenter.z, detectedHand.palmCenter.z, posAlpha);
      slot.palmNormal.x = lerp(slot.palmNormal.x, detectedHand.palmNormal.x, posAlpha);
      slot.palmNormal.y = lerp(slot.palmNormal.y, detectedHand.palmNormal.y, posAlpha);
      slot.palmNormal.z = lerp(slot.palmNormal.z, detectedHand.palmNormal.z, posAlpha);
      slot.palmScale = lerp(slot.palmScale, detectedHand.palmScale, scaleAlpha);

      if (dt > 0.0001) {
        const rawVx = (slot.palmCenter.x - slot.prevPalmCenter.x) / dt;
        const rawVy = (slot.palmCenter.y - slot.prevPalmCenter.y) / dt;
        slot.velocity.x = lerp(slot.velocity.x, clamp(rawVx, -2200, 2200), velAlpha);
        slot.velocity.y = lerp(slot.velocity.y, clamp(rawVy, -2200, 2200), velAlpha);

        const rawScaleRate = (slot.palmScale - slot.prevPalmScale) / dt;
        slot.palmScaleRate = lerp(slot.palmScaleRate, clamp(rawScaleRate, -900, 900), rateAlpha);
      }
    }

    if (slot.points && slot.points[4] && slot.points[8]) {
      slot.pinchPoint.x = (slot.points[4].x + slot.points[8].x) * 0.5;
      slot.pinchPoint.y = (slot.points[4].y + slot.points[8].y) * 0.5;
    }

    slot.scaleFactor = slot.palmScale / 120;
    slot.active = true;
    slot.missedMs = 0;
    slot.alpha = lerp(slot.alpha, 1, smoothFactor(TRACKING_CONFIG.fadeInSpeed, dt));
  } else {
    slot.missedMs += dt * 1000;
    slot.velocity.x *= Math.exp(-6 * dt);
    slot.velocity.y *= Math.exp(-6 * dt);
    slot.palmScaleRate *= Math.exp(-8 * dt);
    if (slot.missedMs > TRACKING_CONFIG.handMissGraceMs) {
      slot.active = false;
      slot.isPinching = false;
      slot.pinchStrength = 0;
      slot.openFlick = false;
      slot.alpha = lerp(slot.alpha, 0, smoothFactor(TRACKING_CONFIG.fadeOutSpeed, dt));
      if (slot.alpha < 0.005) slot.alpha = 0;
    }
  }
}

/**
 * Runs per-slot independent gesture debounce (~180 ms for elemental gestures,
 * 95 ms for snappy eye-cover activation), syncs pinch calligraphy state, and
 * invokes `onActivate`/`onDeactivate`.
 */
export function updateHandSlotGesture(slot, classification, dt, quality, gestureMap = GESTURE_TO_EFFECT) {
  const rawGesture = classification ? classification.gesture : "idle";
  const debounceMs =
    rawGesture === "eye_cover"
      ? TRACKING_CONFIG.eyeCoverDebounceMs
      : TRACKING_CONFIG.gestureDebounceMs;

  if (classification) {
    slot.coveredEyes = Array.isArray(classification.coveredEyes) ? classification.coveredEyes : [];
    slot.bridgeCovered = Boolean(classification.bridgeCovered);
    slot.isPinching = Boolean(classification.isPinching);
    slot.pinchStrength = slot.isPinching
      ? clamp(Number(classification.pinchStrength) || 0, 0, 1)
      : 0;
    if (
      classification.pinchPoint &&
      Number.isFinite(classification.pinchPoint.x) &&
      Number.isFinite(classification.pinchPoint.y)
    ) {
      slot.pinchPoint.x = classification.pinchPoint.x;
      slot.pinchPoint.y = classification.pinchPoint.y;
    } else if (slot.points && slot.points[4] && slot.points[8]) {
      slot.pinchPoint.x = (slot.points[4].x + slot.points[8].x) * 0.5;
      slot.pinchPoint.y = (slot.points[4].y + slot.points[8].y) * 0.5;
    }
  } else {
    slot.coveredEyes = [];
    slot.bridgeCovered = false;
    slot.isPinching = false;
    slot.pinchStrength = 0;
  }

  if (rawGesture !== slot.candidateGesture) {
    slot.candidateGesture = rawGesture;
    slot.candidateElapsedMs = 0;
  } else {
    slot.candidateElapsedMs += dt * 1000;
  }

  if (slot.candidateGesture !== slot.stableGesture && slot.candidateElapsedMs >= debounceMs) {
    const prevEff = slot.activeEffectId;
    slot.stableGesture = slot.candidateGesture;
    const nextEff = gestureMap[slot.stableGesture] || null;
    slot.activeEffectId = nextEff;

    if (prevEff && prevEff !== nextEff && slot.instances[prevEff] && slot.instances[prevEff].onDeactivate) {
      slot.instances[prevEff].onDeactivate(slot, quality);
    }
    if (nextEff && nextEff !== prevEff && slot.instances[nextEff] && slot.instances[nextEff].onActivate) {
      slot.instances[nextEff].onActivate(slot, quality);
    }
  }
}

/**
 * Resolves the world/canvas anchor for a given effect on a slot, falling back
 * cleanly to landmark geometry when no effect instance is attached.
 */
function getSlotEffectAnchor(slot, effectId) {
  const inst = slot.instances && slot.instances[effectId];
  if (inst && typeof inst.getAnchor === "function") {
    const a = inst.getAnchor();
    if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) {
      return { x: a.x, y: a.y, scale: a.scale || slot.scaleFactor };
    }
  }
  if (effectId === "fire" && slot.points && slot.points[8]) {
    return { x: slot.points[8].x, y: slot.points[8].y, scale: slot.scaleFactor };
  }
  if (effectId === "water" && slot.points && slot.points[8] && slot.points[12]) {
    return {
      x: (slot.points[8].x + slot.points[12].x) * 0.5,
      y: (slot.points[8].y + slot.points[12].y) * 0.5,
      scale: slot.scaleFactor,
    };
  }
  if (effectId === "lightning" && slot.points && slot.points[8] && slot.points[12] && slot.points[16]) {
    const tipsX = (slot.points[8].x + slot.points[12].x + slot.points[16].x) / 3;
    const tipsY = (slot.points[8].y + slot.points[12].y + slot.points[16].y) / 3;
    return {
      x: (slot.palmCenter.x + tipsX) * 0.5,
      y: (slot.palmCenter.y + tipsY) * 0.5,
      scale: slot.scaleFactor,
    };
  }
  if (effectId === "wind" && slot.points && slot.points[10]) {
    return {
      x: (slot.palmCenter.x + slot.points[10].x) * 0.5,
      y: (slot.palmCenter.y + slot.points[10].y) * 0.5,
      scale: slot.scaleFactor,
    };
  }
  return { x: slot.palmCenter.x, y: slot.palmCenter.y, scale: slot.scaleFactor };
}

/**
 * Evaluates per-slot Shockwave Punch impulse (`closed_fist` rapid scale spike),
 * Swipe-to-Launch projectile flick (`one_finger` / `cupped_hand` velocity spike),
 * and Open-Palm Flick (`idle` / `four_fingers` / `cupped_hand` rapid sweep for
 * igniting & shattering Chakra Calligraphy strokes).
 */
export function updateSlotKinematics(slot, dt, time) {
  slot.punchCooldown = Math.max(0, (slot.punchCooldown || 0) - dt);
  slot.launchCooldown = Math.max(0, (slot.launchCooldown || 0) - dt);
  slot.openFlickCooldown = Math.max(0, (slot.openFlickCooldown || 0) - dt);
  slot.punchTriggered = false;
  slot.launchEvent = null;
  slot.openFlick = false;

  // 1. Shockwave Punch Impulse (closed_fist rapidly growing palmScale toward camera)
  if (slot.active && slot.stableGesture === "closed_fist") {
    const safeScale = Math.max(60, slot.palmScale || 100);
    const relScaleRate = (slot.palmScaleRate || 0) / safeScale;
    if (slot.punchCooldown <= 0 && relScaleRate > 0.72 && slot.palmScaleRate > 60) {
      slot.punchImpulse = clamp((relScaleRate - 0.5) / 1.35, 0.58, 1.0);
      slot.punchTriggered = true;
      slot.punchCooldown = 0.48;
      slot.lastPunchAt = time;
    } else {
      slot.punchImpulse = Math.max(0, (slot.punchImpulse || 0) * Math.exp(-7.5 * dt));
      if (slot.punchImpulse < 0.01) slot.punchImpulse = 0;
    }
  } else {
    slot.punchImpulse = Math.max(0, (slot.punchImpulse || 0) * Math.exp(-10 * dt));
    if (slot.punchImpulse < 0.01) slot.punchImpulse = 0;
  }

  // 2. Swipe-to-Launch Projectile (sharp wrist flick / velocity spike during Fireball or Rasengan)
  const vx = slot.velocity.x || 0;
  const vy = slot.velocity.y || 0;
  const palmSpeed = Math.hypot(vx, vy);

  const canLaunch =
    slot.active &&
    (slot.stableGesture === "one_finger" || slot.stableGesture === "cupped_hand");

  if (canLaunch && slot.launchCooldown <= 0) {
    const effectId = slot.stableGesture === "one_finger" ? "fire" : "rasengan";
    const effIntensity =
      slot.intensities && typeof slot.intensities[effectId] === "number"
        ? slot.intensities[effectId]
        : 1;
    const threshold = Math.max(500, (slot.palmScale || 100) * 4.2);

    if (palmSpeed >= threshold && effIntensity >= 0.3) {
      const anchor = getSlotEffectAnchor(slot, effectId);
      const launchSpeed = clamp(palmSpeed * 1.15, 720, 1320);
      const dirX = vx / (palmSpeed || 1);
      const dirY = vy / (palmSpeed || 1);

      slot.launchEvent = {
        type: effectId,
        x: anchor.x,
        y: anchor.y,
        vx: dirX * launchSpeed,
        vy: dirY * launchSpeed,
        scale: anchor.scale || slot.scaleFactor,
        slotIndex: slot.index,
      };
      slot.launchCooldown = 0.55;
      slot.lastLaunchAt = time;
    }
  }

  // 3. Open-Palm Flick (ignite & shatter Chakra Calligraphy strokes)
  const isOpenFlickHand =
    slot.stableGesture === "idle" ||
    slot.stableGesture === "four_fingers" ||
    slot.stableGesture === "cupped_hand";

  if (slot.active && !slot.isPinching && isOpenFlickHand && slot.openFlickCooldown <= 0) {
    const flickScale = Math.max(40, slot.palmScale || 100);
    const flickThreshold = flickScale * (TRACKING_CONFIG.openFlickSpeedFactor || 4.8);
    if (palmSpeed > flickThreshold) {
      slot.openFlick = true;
      slot.openFlickCooldown = TRACKING_CONFIG.openFlickCooldownSec || 0.7;
      slot.lastOpenFlickAt = time;
    }
  }
}

/**
 * Smoothly updates effect fade-in/fade-out intensities, kinematics (punch, launch & openFlick),
 * and steps each live per-hand VFX instance for one slot. Backwards-compatible when `options`
 * is omitted; passes `{ voiceBoost, builder }` inside `slotMeta` so all effects can react cleanly.
 */
export function updateHandSlotEffects(
  slot,
  dt,
  time,
  quality,
  comboMeta,
  theme = null,
  options = null
) {
  updateSlotKinematics(slot, dt, time);

  const opts = options && typeof options === "object" ? options : {};
  const resolvedTheme = theme || (comboMeta && comboMeta.theme) || null;
  const voiceBoost = clamp(
    typeof opts.voiceBoost === "number"
      ? opts.voiceBoost
      : comboMeta && typeof comboMeta.voiceBoost === "number"
        ? comboMeta.voiceBoost
        : 0,
    0,
    1
  );
  const rawBuilder =
    opts.builder ||
    (resolvedTheme && resolvedTheme._builder) ||
    (comboMeta && comboMeta.builder) ||
    DEFAULT_BUILDER;
  const builder = {
    ...DEFAULT_BUILDER,
    ...(rawBuilder && typeof rawBuilder === "object" ? rawBuilder : {}),
  };

  const levels = {
    fire: 0,
    water: 0,
    rasengan: 0,
    odama: 0,
    lightning: 0,
    wind: 0,
    fist: 0,
    shakeAmount: 0,
    punchImpulse: slot.punchImpulse,
    punchTriggered: slot.punchTriggered,
    launchEvent: slot.launchEvent,
    openFlick: slot.openFlick,
  };

  const slotMeta = {
    ...(comboMeta || {}),
    punchImpulse: slot.punchImpulse,
    punchTriggered: slot.punchTriggered,
    launchEvent: slot.launchEvent,
    openFlick: slot.openFlick,
    isPinching: slot.isPinching,
    pinchPoint: slot.pinchPoint,
    pinchStrength: slot.pinchStrength,
    voiceBoost,
    builder,
    theme: resolvedTheme,
  };

  for (const id of slot.effectIds) {
    const isSuppressed = Boolean(id === "rasengan" && comboMeta && comboMeta.suppressed);
    const isActive = slot.activeEffectId === id && !isSuppressed;
    const target = isActive ? 1 : 0;
    const speed = isActive ? TRACKING_CONFIG.fadeInSpeed : TRACKING_CONFIG.fadeOutSpeed;

    slot.intensities[id] = lerp(slot.intensities[id], target, smoothFactor(speed, dt));
    if (slot.intensities[id] < 0.002 && !isActive) {
      slot.intensities[id] = 0;
    }

    const inst = slot.instances[id];
    if (inst && (inst.hasLiveVisuals(slot.intensities[id]) || isActive)) {
      const updateRes = inst.update(
        dt,
        time,
        slot,
        slot.intensities[id],
        isActive,
        quality,
        slotMeta,
        slotMeta.theme
      );
      if (typeof updateRes === "number" && Number.isFinite(updateRes)) {
        levels.shakeAmount = Math.max(levels.shakeAmount, clamp(updateRes, 0, 1));
      } else if (updateRes && typeof updateRes.shakeAmount === "number") {
        levels.shakeAmount = Math.max(levels.shakeAmount, clamp(updateRes.shakeAmount, 0, 1));
      } else if (typeof inst.getShakeAmount === "function") {
        levels.shakeAmount = Math.max(levels.shakeAmount, clamp(inst.getShakeAmount() || 0, 0, 1));
      }
    }

    if (id === "fire") levels.fire = Math.max(levels.fire, slot.intensities[id]);
    if (id === "water") levels.water = Math.max(levels.water, slot.intensities[id]);
    if (id === "lightning") levels.lightning = Math.max(levels.lightning, slot.intensities[id]);
    if (id === "wind") levels.wind = Math.max(levels.wind, slot.intensities[id]);
    if (id === "fist") levels.fist = Math.max(levels.fist, slot.intensities[id]);
    if (id === "rasengan") {
      levels.rasengan = Math.max(levels.rasengan, slot.intensities[id]);
      const rInfo = inst && inst.getAnchor ? inst.getAnchor() : null;
      if (rInfo && rInfo.odama) levels.odama = Math.max(levels.odama, rInfo.odama);
    }
  }

  return levels;
}

/**
 * Helper: checks whether a slot currently holds an active elemental effect.
 */
function slotHasEffect(slot, effectId) {
  if (!slot || !slot.active || slot.activeEffectId !== effectId) return false;
  if (slot.intensities && typeof slot.intensities[effectId] === "number") {
    return slot.intensities[effectId] > 0.22;
  }
  return true;
}

/**
 * Helper: evaluates pairwise elemental collision between two distinct active effects.
 * Uses the shorter of effect-anchor distance and palm-center distance so tip-anchored
 * elements (Fire, Water) fuse smoothly with palm-anchored elements (Wind, Lightning).
 */
function checkElementPair(s0, s1, effA, effB, baseRadiusPx = 165, allowPalmFallback = true) {
  let slotA = null;
  let slotB = null;
  if (slotHasEffect(s0, effA) && slotHasEffect(s1, effB)) {
    slotA = s0;
    slotB = s1;
  } else if (slotHasEffect(s1, effA) && slotHasEffect(s0, effB)) {
    slotA = s1;
    slotB = s0;
  }
  if (!slotA || !slotB) return null;

  const anchorA = getSlotEffectAnchor(slotA, effA);
  const anchorB = getSlotEffectAnchor(slotB, effB);
  const dAnchor = dist2D(anchorA, anchorB);
  const dPalm = allowPalmFallback ? dist2D(slotA.palmCenter, slotB.palmCenter) : Infinity;
  const d = Math.min(dAnchor, dPalm);
  const avgScale = ((anchorA.scale || 1) + (anchorB.scale || 1)) * 0.5;
  const threshold = baseRadiusPx * Math.max(0.7, avgScale);

  if (d <= threshold) {
    return {
      x: (anchorA.x + anchorB.x) * 0.5,
      y: (anchorA.y + anchorB.y) * 0.5,
      scale: avgScale,
      strength: clamp(1 - d / threshold, 0.28, 1.0),
      a: anchorA,
      b: anchorB,
    };
  }
  return null;
}

/**
 * Evaluates all two-hand signature combos & elemental fusions across `handSlots[0..1]`:
 *   - `odama`:       Two-Hand Giant Rasengan (Odama Rasengan)
 *   - `steam`:       Fire + Water Collision -> Steam Burst (also returned as `steamCollision`)
 *   - `inferno`:     Fire + Wind -> Inferno Tornado
 *   - `storm`:       Water + Lightning -> Electrified Storm Sphere
 *   - `frost`:       Water + Wind -> Frost / Ice Mist
 *   - `plasma`:      Fire + Lightning -> Plasma Flare
 *   - `shadowClone`: Both hands `two_fingers` crossing closely (`cross_seal`) + one-shot `shadowCloneBurst`
 */
export function evaluateTwoHandCombos(slots, timeSec = null) {
  const [s0, s1] = slots;
  const comboMeta = [
    { odamaTarget: 0, overrideCenter: null, suppressed: false },
    { odamaTarget: 0, overrideCenter: null, suppressed: false },
  ];
  let odamaActive = false;
  let odama = null;

  // 1. Two-Hand Giant Rasengan (Odama Rasengan)
  const s0Ras = s0.activeEffectId === "rasengan" && s0.active;
  const s1Ras = s1.activeEffectId === "rasengan" && s1.active;

  if ((s0Ras || s1Ras) && s0.active && s1.active) {
    const palmDist = dist2D(s0.palmCenter, s1.palmCenter);
    const refPalm = Math.max(s0.palmScale, s1.palmScale);
    const s1CanAssist = s1.stableGesture === "cupped_hand" || s1.stableGesture === "idle";
    const s0CanAssist = s0.stableGesture === "cupped_hand" || s0.stableGesture === "idle";

    if (palmDist <= refPalm * 1.45) {
      const strength = clamp(1 - (palmDist - refPalm * 0.75) / (refPalm * 0.7), 0.55, 1.0);
      const midPt = {
        x: (s0.palmCenter.x + s1.palmCenter.x) * 0.5,
        y: (s0.palmCenter.y + s1.palmCenter.y) * 0.5 - refPalm * 0.12,
      };
      const avgScale = (s0.scaleFactor + s1.scaleFactor) * 0.5;

      if (s0Ras && s1Ras) {
        // Both hands cupped together -> merge into one huge Odama Rasengan on slot 0
        comboMeta[0] = { odamaTarget: strength, overrideCenter: midPt, suppressed: false };
        comboMeta[1] = { odamaTarget: 0, overrideCenter: null, suppressed: true };
        odamaActive = true;
      } else if (s0Ras && s1CanAssist) {
        comboMeta[0] = { odamaTarget: strength, overrideCenter: midPt, suppressed: false };
        odamaActive = true;
      } else if (s1Ras && s0CanAssist) {
        comboMeta[1] = { odamaTarget: strength, overrideCenter: midPt, suppressed: false };
        odamaActive = true;
      }

      if (odamaActive) {
        odama = { x: midPt.x, y: midPt.y, scale: avgScale, strength };
      }
    }
  }

  // 2. Elemental Collisions & Two-Hand Fusions
  const steamCollision = checkElementPair(s0, s1, "fire", "water", 155);
  const inferno = checkElementPair(s0, s1, "fire", "wind", 190);
  const storm = checkElementPair(s0, s1, "water", "lightning", 190);
  const frost = checkElementPair(s0, s1, "water", "wind", 190);
  const plasma = checkElementPair(s0, s1, "fire", "lightning", 190);

  // 3. Shadow Clone Jutsu Cross-Seal (`two_fingers` on BOTH hands overlapping closely)
  let shadowClone = null;
  let shadowCloneBurst = null;

  let scState = shadowCloneStateMap.get(slots);
  if (!scState) {
    scState = { lastBurstSec: -10, wasCrossing: false };
    shadowCloneStateMap.set(slots, scState);
  }
  const nowSec =
    typeof timeSec === "number" && Number.isFinite(timeSec)
      ? timeSec
      : (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;

  if (
    s0.active &&
    s1.active &&
    s0.points &&
    s1.points &&
    s0.stableGesture === "two_fingers" &&
    s1.stableGesture === "two_fingers"
  ) {
    const mid0 = {
      x: (s0.points[6].x + s0.points[8].x + s0.points[10].x + s0.points[12].x) * 0.25,
      y: (s0.points[6].y + s0.points[8].y + s0.points[10].y + s0.points[12].y) * 0.25,
    };
    const mid1 = {
      x: (s1.points[6].x + s1.points[8].x + s1.points[10].x + s1.points[12].x) * 0.25,
      y: (s1.points[6].y + s1.points[8].y + s1.points[10].y + s1.points[12].y) * 0.25,
    };
    const tipMid0 = {
      x: (s0.points[8].x + s0.points[12].x) * 0.5,
      y: (s0.points[8].y + s0.points[12].y) * 0.5,
    };
    const tipMid1 = {
      x: (s1.points[8].x + s1.points[12].x) * 0.5,
      y: (s1.points[8].y + s1.points[12].y) * 0.5,
    };

    const refPalm = Math.max(s0.palmScale, s1.palmScale, 80);
    const crossDist = Math.min(dist2D(mid0, mid1), dist2D(tipMid0, tipMid1));
    const crossThreshold = refPalm * 0.96;

    if (crossDist <= crossThreshold) {
      const avgScale = (s0.scaleFactor + s1.scaleFactor) * 0.5;
      const strength = clamp(1 - crossDist / crossThreshold, 0.35, 1.0);
      shadowClone = {
        x: (mid0.x + mid1.x) * 0.5,
        y: (mid0.y + mid1.y) * 0.5,
        scale: avgScale,
        strength,
        active: true,
      };

      const cooldownElapsed = nowSec - scState.lastBurstSec >= 1.35;
      if (!scState.wasCrossing && cooldownElapsed) {
        shadowCloneBurst = {
          x: shadowClone.x,
          y: shadowClone.y,
          scale: avgScale,
          strength,
        };
        scState.lastBurstSec = nowSec;
      }
      scState.wasCrossing = true;
    } else {
      scState.wasCrossing = false;
    }
  } else {
    scState.wasCrossing = false;
  }

  const activeFusion = shadowClone
    ? "shadowClone"
    : inferno
      ? "inferno"
      : storm
        ? "storm"
        : frost
          ? "frost"
          : plasma
            ? "plasma"
            : steamCollision
              ? "steam"
              : odamaActive
                ? "odama"
                : null;

  return {
    comboMeta,
    odamaActive,
    steamCollision,
    steam: steamCollision,
    inferno,
    storm,
    frost,
    plasma,
    odama,
    shadowClone,
    shadowCloneBurst,
    activeFusion,
  };
}

const ELEMENT_DISPLAY_NAMES = {
  fire: "Fire",
  water: "Water",
  lightning: "Lightning",
  wind: "Wind",
  rasengan: "Rasengan",
  fist: "Chakra Fist",
};

const SIGNATURE_BANNERS = {
  steam: {
    title: "VAPOR STYLE!",
    subtitle: "Fire + Water Steam Burst",
    accentColor: "#e2e8f0",
  },
  inferno: {
    title: "INFERNO TORNADO!",
    subtitle: "Fire + Wind Fusion",
    accentColor: "#fb923c",
  },
  storm: {
    title: "STORM STYLE!",
    subtitle: "Water + Lightning Fusion",
    accentColor: "#38bdf8",
  },
  frost: {
    title: "ICE STYLE!",
    subtitle: "Water + Wind Frost Mist",
    accentColor: "#7dd3fc",
  },
  plasma: {
    title: "PLASMA FLARE!",
    subtitle: "Fire + Lightning Fusion",
    accentColor: "#e879f9",
  },
  shadowClone: {
    title: "SHADOW CLONE JUTSU!",
    subtitle: "Kage Bunshin no Jutsu",
    accentColor: "#f8fafc",
  },
  odama: {
    title: "ODAMA RASENGAN!",
    subtitle: "Two-Hand Giant Chakra Sphere",
    accentColor: "#38bdf8",
  },
  lightning: {
    title: "CHIDORI!",
    subtitle: "Lightning Blade Activated",
    accentColor: "#60a5fa",
  },
  amaterasu: {
    title: "AMATERASU!",
    subtitle: "Eternal Black Flames",
    accentColor: "#c026d3",
  },
  fireBreath: {
    title: "KATON: GREAT FIREBALL!",
    subtitle: "Gōkakyū no Jutsu",
    accentColor: "#f97316",
  },
  shockwavePunch: {
    title: "CHAKRA IMPACT!",
    subtitle: "Shockwave Punch",
    accentColor: "#a78bfa",
  },
  tsukuyomi: {
    title: "TSUKUYOMI WORLD!",
    subtitle: "Infinite Mangekyō Genjutsu",
    accentColor: "#ef4444",
  },
  susanoo: {
    title: "SUSANOO AWAKENED!",
    subtitle: "Skeletal Chakra Armor",
    accentColor: "#8b5cf6",
  },
  cloak: {
    title: "TAILED-BEAST CLOAK!",
    subtitle: "Nine-Tails Chakra Surge",
    accentColor: "#f97316",
  },
  calligraphy_ignite: {
    title: "CHAKRA CALLIGRAPHY IGNITE!",
    subtitle: "Sealed Runes Shattered",
    accentColor: "#f472b6",
  },
  seal_complete: {
    title: "HAND-SEAL FINISHER!",
    subtitle: "Perfect Jutsu Chain Cleared",
    accentColor: "#facc15",
  },
};

const URGENT_BANNER_IDS = new Set([
  "amaterasu",
  "shadowClone",
  "tsukuyomi",
  "susanoo",
  "cloak",
  "calligraphy_ignite",
  "seal_complete",
]);

/**
 * Tracks recent distinct elemental gestures & two-hand combos within a rolling
 * 2.5s window and emits anime Jutsu banner events `{ id, title, subtitle, accentColor }`.
 */
export function createJutsuChainTracker({ windowSec = 2.5, sameEventCooldownSec = 2.8 } = {}) {
  let history = [];
  const lastEmitAt = new Map();
  let lastGlobalEmitAt = -10;
  let prevSlotEffects = [null, null];
  let prevCombos = {
    steam: false,
    inferno: false,
    storm: false,
    frost: false,
    plasma: false,
    odama: false,
    fireBreath: false,
  };

  function canEmit(id, timeSec, urgent = false) {
    const prev = lastEmitAt.has(id) ? lastEmitAt.get(id) : -10;
    if (timeSec - prev < sameEventCooldownSec) return false;
    if (!urgent && timeSec - lastGlobalEmitAt < 0.95) return false;
    return true;
  }

  function emitBanner(id, timeSec, payload, urgent = false) {
    if (!canEmit(id, timeSec, urgent)) return null;
    lastEmitAt.set(id, timeSec);
    lastGlobalEmitAt = timeSec;
    return { id, ...payload };
  }

  function pruneHistory(timeSec) {
    history = history.filter((item) => timeSec - item.time <= windowSec);
  }

  function pushGestureStep(effectId, timeSec) {
    if (!ELEMENT_DISPLAY_NAMES[effectId]) return null;
    pruneHistory(timeSec);
    const last = history[history.length - 1];
    if (last && last.effectId === effectId) return null;

    history.push({ effectId, time: timeSec });
    if (history.length > 4) history.shift();

    // Check 3-step distinct chain (e.g. Water -> Fire -> Rasengan)
    if (history.length >= 3) {
      const tail3 = history.slice(-3);
      const unique3 = new Set(tail3.map((x) => x.effectId));
      if (unique3.size === 3) {
        const key = `chain3:${tail3.map((x) => x.effectId).join(">")}`;
        const label = tail3.map((x) => ELEMENT_DISPLAY_NAMES[x.effectId]).join(" → ");
        return emitBanner(key, timeSec, {
          title: "TRIPLE JUTSU CHAIN!",
          subtitle: label,
          accentColor: "#facc15",
        });
      }
    }

    // Check 2-step distinct chain (e.g. Water -> Fire)
    if (history.length >= 2) {
      const tail2 = history.slice(-2);
      if (tail2[0].effectId !== tail2[1].effectId) {
        const key = `chain2:${tail2[0].effectId}>${tail2[1].effectId}`;
        const label = `${ELEMENT_DISPLAY_NAMES[tail2[0].effectId]} → ${ELEMENT_DISPLAY_NAMES[tail2[1].effectId]}`;
        return emitBanner(key, timeSec, {
          title: "JUTSU CHAIN!",
          subtitle: label,
          accentColor: "#a78bfa",
        });
      }
    }

    return null;
  }

  return {
    /**
     * Records a discrete special event (e.g. `"amaterasu"`, `"shadowClone"`,
     * `"tsukuyomi"`, `"susanoo"`, `"cloak"`, `"calligraphy_ignite"`,
     * `"seal_complete"`, `"fireBreath"`, `"shockwavePunch"`, or any custom meta).
     */
    recordEvent(eventId, timeSec, customMeta = null) {
      const base = SIGNATURE_BANNERS[eventId] || null;
      const template =
        customMeta && typeof customMeta === "object"
          ? { ...(base || {}), ...customMeta }
          : base;
      if (!template || !template.title) return null;
      const urgent = URGENT_BANNER_IDS.has(eventId);
      return emitBanner(eventId, timeSec, template, urgent);
    },

    /**
     * Evaluates current slots, two-hand combos, and special triggers (amaterasu,
     * fireBreath, punch, tsukuyomi, calligraphy ignite, seal finisher) and
     * returns the highest-priority banner event (or `null`).
     *
     * @param {number} timeSec Current elapsed time in seconds
     * @param {{
     *   slots?: Array,
     *   combos?: object,
     *   fireBreathActive?: boolean,
     *   amaterasuTriggered?: boolean,
     *   punchTriggered?: boolean,
     *   tsukuyomiTriggered?: boolean,
     *   calligraphyIgnited?: boolean,
     *   sealCompleted?: boolean
     * }} state
     */
    update(timeSec, state = {}) {
      pruneHistory(timeSec);
      const {
        slots = [],
        combos = null,
        fireBreathActive = false,
        amaterasuTriggered = false,
        punchTriggered = false,
        tsukuyomiTriggered = false,
        calligraphyIgnited = false,
        sealCompleted = false,
      } = state;

      // 1. Urgent discrete triggers first
      if (tsukuyomiTriggered) {
        const b = emitBanner("tsukuyomi", timeSec, SIGNATURE_BANNERS.tsukuyomi, true);
        if (b) return b;
      }

      if (sealCompleted) {
        const b = emitBanner("seal_complete", timeSec, SIGNATURE_BANNERS.seal_complete, true);
        if (b) return b;
      }

      if (amaterasuTriggered) {
        const b = emitBanner("amaterasu", timeSec, SIGNATURE_BANNERS.amaterasu, true);
        if (b) return b;
      }

      if (calligraphyIgnited) {
        const b = emitBanner(
          "calligraphy_ignite",
          timeSec,
          SIGNATURE_BANNERS.calligraphy_ignite,
          true
        );
        if (b) return b;
      }

      if (combos && combos.shadowCloneBurst) {
        const b = emitBanner("shadowClone", timeSec, SIGNATURE_BANNERS.shadowClone, true);
        if (b) return b;
      }

      // 2. Two-hand elemental fusions & signature combos (edge-triggered)
      const comboChecks = [
        ["inferno", Boolean(combos && combos.inferno)],
        ["storm", Boolean(combos && combos.storm)],
        ["frost", Boolean(combos && combos.frost)],
        ["plasma", Boolean(combos && combos.plasma)],
        ["steam", Boolean(combos && (combos.steam || combos.steamCollision))],
        ["odama", Boolean(combos && (combos.odamaActive || combos.odama))],
      ];

      let emitted = null;
      for (const [key, active] of comboChecks) {
        const justActivated = active && !prevCombos[key];
        prevCombos[key] = active;
        if (justActivated && !emitted) {
          emitted = emitBanner(key, timeSec, SIGNATURE_BANNERS[key], true);
        }
      }

      // 3. Fire Breath activation (edge-triggered)
      const fbJustActivated = Boolean(fireBreathActive) && !prevCombos.fireBreath;
      prevCombos.fireBreath = Boolean(fireBreathActive);
      if (fbJustActivated && !emitted) {
        emitted = emitBanner("fireBreath", timeSec, SIGNATURE_BANNERS.fireBreath, true);
      }

      // 4. Shockwave Punch burst
      if (punchTriggered && !emitted) {
        emitted = emitBanner("shockwavePunch", timeSec, SIGNATURE_BANNERS.shockwavePunch, false);
      }

      // 5. Track per-slot gesture transitions for Chidori & 2/3-step sequence chains
      for (let i = 0; i < Math.min(2, slots.length); i++) {
        const slot = slots[i];
        const currEff = slot && slot.active ? slot.activeEffectId : null;
        if (currEff && currEff !== prevSlotEffects[i]) {
          const chainBanner = pushGestureStep(currEff, timeSec);
          if (!emitted) {
            if (currEff === "lightning") {
              emitted =
                emitBanner("lightning", timeSec, SIGNATURE_BANNERS.lightning, false) || chainBanner;
            } else if (chainBanner) {
              emitted = chainBanner;
            }
          }
        }
        prevSlotEffects[i] = currEff;
      }

      return emitted;
    },

    getHistory() {
      return history.map((item) => ({ ...item }));
    },

    reset() {
      history = [];
      lastEmitAt.clear();
      lastGlobalEmitAt = -10;
      prevSlotEffects = [null, null];
      prevCombos = {
        steam: false,
        inferno: false,
        storm: false,
        frost: false,
        plasma: false,
        odama: false,
        fireBreath: false,
      };
    },
  };
}
