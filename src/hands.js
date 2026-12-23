/**
 * ============================================================================
 * MULTI-HAND PERSISTENT TRACKER SLOTS (`handSlots[0]` & `handSlots[1]`)
 * ----------------------------------------------------------------------------
 * Keeps Hand 1 and Hand 2 completely isolated with per-slot landmark smoothing,
 * palm velocity, scale smoothing, gesture debounce (~180 ms), alpha fade, and
 * independent VFX instances so hands never swap or bleed state across slots.
 * ============================================================================
 */

import { TRACKING_CONFIG, GESTURE_TO_EFFECT } from "./config.js";
import { clamp, lerp, smoothFactor, dist2D } from "./math.js";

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
    palmNormal: { x: 0, y: -1, z: -1 },
    palmScale: 120,
    scaleFactor: 1,
    cuppedScore: 0,

    // Per-slot gesture debounce state
    candidateGesture: "idle",
    candidateElapsedMs: 0,
    stableGesture: "idle",
    activeEffectId: null,
    targetEyeKey: null,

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
      this.cuppedScore = 0;
      this.candidateGesture = "idle";
      this.candidateElapsedMs = 0;
      this.stableGesture = "idle";
      this.activeEffectId = null;
      this.targetEyeKey = null;
      for (const id of this.effectIds) {
        this.intensities[id] = 0;
        this.instances[id].reset();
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
 * palm scale, velocity, visibility alpha, and miss-grace timer.
 */
export function updateHandSlotTracking(slot, detectedHand, dt) {
  const posAlpha = smoothFactor(TRACKING_CONFIG.landmarkSmoothSpeed, dt);
  const scaleAlpha = smoothFactor(TRACKING_CONFIG.scaleSmoothSpeed, dt);
  const velAlpha = smoothFactor(TRACKING_CONFIG.velocitySmoothSpeed, dt);

  if (detectedHand) {
    if (!slot.active || !slot.points) {
      slot.points = detectedHand.pts.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      slot.palmCenter = { ...detectedHand.palmCenter };
      slot.prevPalmCenter = { ...detectedHand.palmCenter };
      slot.palmNormal = { ...detectedHand.palmNormal };
      slot.palmScale = detectedHand.palmScale;
      slot.velocity.x = 0;
      slot.velocity.y = 0;
    } else {
      slot.prevPalmCenter.x = slot.palmCenter.x;
      slot.prevPalmCenter.y = slot.palmCenter.y;
      slot.prevPalmCenter.z = slot.palmCenter.z;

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
        slot.velocity.x = lerp(slot.velocity.x, clamp(rawVx, -1800, 1800), velAlpha);
        slot.velocity.y = lerp(slot.velocity.y, clamp(rawVy, -1800, 1800), velAlpha);
      }
    }

    slot.scaleFactor = slot.palmScale / 120;
    slot.active = true;
    slot.missedMs = 0;
    slot.alpha = lerp(slot.alpha, 1, smoothFactor(TRACKING_CONFIG.fadeInSpeed, dt));
  } else {
    slot.missedMs += dt * 1000;
    slot.velocity.x *= Math.exp(-6 * dt);
    slot.velocity.y *= Math.exp(-6 * dt);
    if (slot.missedMs > TRACKING_CONFIG.handMissGraceMs) {
      slot.active = false;
      slot.alpha = lerp(slot.alpha, 0, smoothFactor(TRACKING_CONFIG.fadeOutSpeed, dt));
      if (slot.alpha < 0.005) slot.alpha = 0;
    }
  }
}

/**
 * Runs per-slot independent gesture debounce (~180 ms for elemental gestures,
 * 95 ms for snappy eye-cover activation) and invokes `onActivate`/`onDeactivate`.
 */
export function updateHandSlotGesture(slot, classification, dt, quality, gestureMap = GESTURE_TO_EFFECT) {
  const rawGesture = classification ? classification.gesture : "idle";
  const debounceMs =
    rawGesture === "eye_cover"
      ? TRACKING_CONFIG.eyeCoverDebounceMs
      : TRACKING_CONFIG.gestureDebounceMs;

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

    if (prevEff && prevEff !== nextEff && slot.instances[prevEff]) {
      slot.instances[prevEff].onDeactivate(slot, quality);
    }
    if (nextEff && nextEff !== prevEff && slot.instances[nextEff]) {
      slot.instances[nextEff].onActivate(slot, quality);
    }
  }
}

/**
 * Smoothly updates effect fade-in/fade-out intensities and steps each live
 * per-hand VFX instance for one slot. Returns peak audio intensity levels.
 */
export function updateHandSlotEffects(slot, dt, time, quality, comboMeta) {
  const levels = { fire: 0, water: 0, rasengan: 0, odama: 0 };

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
      inst.update(dt, time, slot, slot.intensities[id], isActive, quality, comboMeta);
    }

    if (id === "fire") levels.fire = Math.max(levels.fire, slot.intensities[id]);
    if (id === "water") levels.water = Math.max(levels.water, slot.intensities[id]);
    if (id === "rasengan") {
      levels.rasengan = Math.max(levels.rasengan, slot.intensities[id]);
      const rInfo = inst && inst.getAnchor ? inst.getAnchor() : null;
      if (rInfo && rInfo.odama) levels.odama = Math.max(levels.odama, rInfo.odama);
    }
  }

  return levels;
}

/**
 * Evaluates two-hand signature combos across `handSlots[0]` and `handSlots[1]`:
 *   - Combo A: Two-Hand Giant Rasengan (Odama Rasengan)
 *   - Combo B: Fire + Water Collision -> Steam Burst
 */
export function evaluateTwoHandCombos(slots) {
  const [s0, s1] = slots;
  const comboMeta = [
    { odamaTarget: 0, overrideCenter: null, suppressed: false },
    { odamaTarget: 0, overrideCenter: null, suppressed: false },
  ];
  let odamaActive = false;

  // Combo A: Two-Hand Giant Rasengan (Odama Rasengan)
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
    }
  }

  // Combo B: Fire + Water Collision -> Steam Burst
  let steamCollision = null;
  const fireSlot =
    s0.activeEffectId === "fire" && (s0.intensities.fire || 0) > 0.25
      ? s0
      : s1.activeEffectId === "fire" && (s1.intensities.fire || 0) > 0.25
        ? s1
        : null;
  const waterSlot =
    s0.activeEffectId === "water" && (s0.intensities.water || 0) > 0.25
      ? s0
      : s1.activeEffectId === "water" && (s1.intensities.water || 0) > 0.25
        ? s1
        : null;

  if (fireSlot && waterSlot && fireSlot !== waterSlot) {
    const fAnchor = fireSlot.instances.fire ? fireSlot.instances.fire.getAnchor() : null;
    const wAnchor = waterSlot.instances.water ? waterSlot.instances.water.getAnchor() : null;
    if (fAnchor && wAnchor) {
      const d = dist2D(fAnchor, wAnchor);
      const avgScale = (fAnchor.scale + wAnchor.scale) * 0.5;
      const steamThreshold = 155 * avgScale;
      if (d <= steamThreshold) {
        steamCollision = {
          x: (fAnchor.x + wAnchor.x) * 0.5,
          y: (fAnchor.y + wAnchor.y) * 0.5,
          scale: avgScale,
          strength: clamp(1 - d / steamThreshold, 0.25, 1.0),
        };
      }
    }
  }

  return { comboMeta, odamaActive, steamCollision };
}
