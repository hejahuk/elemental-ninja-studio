/**
 * ============================================================================
 * ARCADE MINI-GAMES ENGINE (TARGET PRACTICE & KUNAI + HAND-SEAL CHALLENGE)
 * ----------------------------------------------------------------------------
 * Two interactive real-time webcam/demo gameplay modes layered directly over
 * the Elemental Ninja Studio stage:
 *
 * 1. `targets` — Jutsu Target Practice & Kunai Deflection:
 *    - Holographic Targets (`target`): destroyed by flying Projectiles
 *      (Fireball / Rasengan) OR direct active Fire / Water / Lightning /
 *      Rasengan / Fire Breath contact (+100 × combo).
 *    - Incoming Kunai (`kunai`): metallic ninja kunai flying inward with
 *      motion trails — deflected by Wind Vortex (`wind`) or high-velocity
 *      hand swipe, spinning away with metallic sparks (+150 × combo).
 *    - Armored Boulders (`boulder`): glowing cracked rock shields — shattered
 *      by Shockwave Punch (`fist` + `punchTriggered` or strong `closed_fist`
 *      impact) OR Giant Odama Rasengan (+200 × combo + Sakuga impact).
 *
 * 2. `seals` — Hand-Seal Speed Challenge (Simon Says Jutsu):
 *    - Generates a 3-to-5 seal chain (no consecutive duplicates) from the 6
 *      elemental gestures, scaling length as rounds are cleared.
 *    - Holding the required seal steadily (~150ms) advances the chain;
 *      completing all seals awards chain + time bonus, fires a Sakuga finisher,
 *      and launches the next faster chain.
 *
 * High scores persist safely in `localStorage` under
 * `'elemental_ninja_studio_arcade_v1'`.
 * ============================================================================
 */

import { clamp, lerp, dist2D, randRange } from "./math.js";

export const ARCADE_STORAGE_KEY = "elemental_ninja_studio_arcade_v1";

const MAX_DT = 0.05;
const COMBO_DECAY_SEC = 4.0;
const SEAL_HOLD_SEC = 0.15;
const SEAL_POST_CLEAR_COOLDOWN = 0.35;

const SEAL_GESTURES = [
  "one_finger",
  "two_fingers",
  "three_fingers",
  "four_fingers",
  "cupped_hand",
  "closed_fist",
];

const GESTURE_TO_EFFECT = {
  one_finger: "fire",
  two_fingers: "water",
  three_fingers: "lightning",
  four_fingers: "wind",
  cupped_hand: "rasengan",
  closed_fist: "fist",
};

const EFFECT_TO_GESTURE = {
  fire: "one_finger",
  water: "two_fingers",
  lightning: "three_fingers",
  wind: "four_fingers",
  rasengan: "cupped_hand",
  fist: "closed_fist",
};

const TARGET_DIRECT_EFFECTS = new Set(["fire", "water", "lightning", "rasengan"]);

/**
 * Display metadata for all 6 Hand-Seal Challenge gestures.
 */
export const SEAL_METADATA = {
  one_finger: {
    gesture: "one_finger",
    effect: "fire",
    label: "Fire",
    sealName: "Tora (Tiger)",
    hint: "1 Finger",
    icon: "🔥",
    short: "1F",
    color: "#f97316",
    rgb: "249, 115, 22",
    finisherTitle: "KATON: DRAGON FLAME FINISHER!",
  },
  two_fingers: {
    gesture: "two_fingers",
    effect: "water",
    label: "Water",
    sealName: "Mi (Serpent)",
    hint: "2 Fingers",
    icon: "💧",
    short: "2F",
    color: "#38bdf8",
    rgb: "56, 189, 248",
    finisherTitle: "SUITON: GRAND VORTEX FINISHER!",
  },
  three_fingers: {
    gesture: "three_fingers",
    effect: "lightning",
    label: "Lightning",
    sealName: "Ushi (Ox)",
    hint: "3 Fingers",
    icon: "⚡",
    short: "3F",
    color: "#60a5fa",
    rgb: "96, 165, 250",
    finisherTitle: "RAITON: KIRIN THUNDER FINISHER!",
  },
  four_fingers: {
    gesture: "four_fingers",
    effect: "wind",
    label: "Wind",
    sealName: "Tatsu (Dragon)",
    hint: "4 Fingers",
    icon: "🌀",
    short: "4F",
    color: "#34d399",
    rgb: "52, 211, 153",
    finisherTitle: "FUTON: TEMPEST GALE FINISHER!",
  },
  cupped_hand: {
    gesture: "cupped_hand",
    effect: "rasengan",
    label: "Rasengan",
    sealName: "Inu (Dog)",
    hint: "Cupped Palm",
    icon: "🔵",
    short: "CUP",
    color: "#22d3ee",
    rgb: "34, 211, 238",
    finisherTitle: "SAGE ART: SPIRAL FINISHER!",
  },
  closed_fist: {
    gesture: "closed_fist",
    effect: "fist",
    label: "Fist",
    sealName: "I (Boar)",
    hint: "Closed Fist",
    icon: "✊",
    short: "FIST",
    color: "#a78bfa",
    rgb: "167, 139, 250",
    finisherTitle: "CHAKRA IMPACT FINISHER!",
  },
};

function getLocalStorageSafe() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function loadHighScores() {
  const fallback = { targetsHighScore: 0, sealsHighScore: 0 };
  const store = getLocalStorageSafe();
  if (!store) return fallback;
  try {
    const raw = store.getItem(ARCADE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    const targetsHighScore = Number.isFinite(Number(parsed.targetsHighScore))
      ? Math.max(0, Math.floor(Number(parsed.targetsHighScore)))
      : 0;
    const sealsHighScore = Number.isFinite(Number(parsed.sealsHighScore))
      ? Math.max(0, Math.floor(Number(parsed.sealsHighScore)))
      : 0;
    return { targetsHighScore, sealsHighScore };
  } catch {
    return fallback;
  }
}

function persistHighScores(scores) {
  const store = getLocalStorageSafe();
  if (!store) return false;
  try {
    store.setItem(
      ARCADE_STORAGE_KEY,
      JSON.stringify({
        targetsHighScore: Math.max(0, Math.floor(scores.targetsHighScore || 0)),
        sealsHighScore: Math.max(0, Math.floor(scores.sealsHighScore || 0)),
      })
    );
    return true;
  } catch {
    return false;
  }
}

function getSafePlayRect(bounds) {
  const w = bounds && bounds.width > 0 ? bounds.width : 1280;
  const h = bounds && bounds.height > 0 ? bounds.height : 720;
  const marginX = clamp(w * 0.1, 44, 130);
  const topY = clamp(h * 0.2, 112, 168);
  const bottomY = Math.max(topY + 110, Math.min(h - 128, h * 0.78));
  return {
    w,
    h,
    left: marginX,
    right: Math.max(marginX + 120, w - marginX),
    top: topY,
    bottom: bottomY,
    minDim: Math.min(w, h),
  };
}

function isSlotLive(slot) {
  if (!slot) return false;
  return Boolean(slot.active || (typeof slot.alpha === "number" && slot.alpha > 0.25));
}

function getSlotGesture(slot) {
  if (!slot) return "idle";
  if (slot.stableGesture && slot.stableGesture !== "idle") return slot.stableGesture;
  if (slot.activeEffectId && EFFECT_TO_GESTURE[slot.activeEffectId]) {
    return EFFECT_TO_GESTURE[slot.activeEffectId];
  }
  return "idle";
}

function getSlotActiveEffect(slot) {
  if (!slot) return null;
  if (slot.activeEffectId) return slot.activeEffectId;
  if (slot.stableGesture && GESTURE_TO_EFFECT[slot.stableGesture]) {
    return GESTURE_TO_EFFECT[slot.stableGesture];
  }
  if (slot.intensities && typeof slot.intensities === "object") {
    let bestId = null;
    let bestVal = 0.28;
    for (const [id, val] of Object.entries(slot.intensities)) {
      if (typeof val === "number" && val > bestVal) {
        bestVal = val;
        bestId = id;
      }
    }
    return bestId;
  }
  return null;
}

function getSlotInteractionPoints(slot, effectId = null) {
  const pts = [];
  if (!slot) return pts;

  const inst = effectId && slot.instances ? slot.instances[effectId] : null;
  if (inst && typeof inst.getAnchor === "function") {
    const a = inst.getAnchor();
    if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) {
      pts.push({ x: a.x, y: a.y });
    }
  }

  if (slot.points) {
    if (effectId === "fire" && slot.points[8]) {
      pts.push({ x: slot.points[8].x, y: slot.points[8].y });
    } else if (effectId === "water" && slot.points[8] && slot.points[12]) {
      pts.push({
        x: (slot.points[8].x + slot.points[12].x) * 0.5,
        y: (slot.points[8].y + slot.points[12].y) * 0.5,
      });
    } else if (effectId === "lightning" && slot.points[8] && slot.points[12] && slot.points[16]) {
      pts.push({
        x: (slot.points[8].x + slot.points[12].x + slot.points[16].x) / 3,
        y: (slot.points[8].y + slot.points[12].y + slot.points[16].y) / 3,
      });
    } else if (effectId === "wind" && slot.points[10]) {
      pts.push({ x: slot.points[10].x, y: slot.points[10].y });
    }
  }

  if (slot.palmCenter && Number.isFinite(slot.palmCenter.x) && Number.isFinite(slot.palmCenter.y)) {
    pts.push({ x: slot.palmCenter.x, y: slot.palmCenter.y });
  }

  return pts;
}

function minDistToPoints(x, y, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = Math.hypot(x - pts[i].x, y - pts[i].y);
    if (d < best) best = d;
  }
  return best;
}

function getSlotSpeed(slot) {
  if (!slot || !slot.velocity) return 0;
  return Math.hypot(slot.velocity.x || 0, slot.velocity.y || 0);
}

function isPointInFireBreath(x, y, mouthCenter, entityRadius) {
  if (!mouthCenter || mouthCenter.valid === false || !Number.isFinite(mouthCenter.x) || !Number.isFinite(mouthCenter.y)) {
    return false;
  }
  const dx = x - mouthCenter.x;
  const dy = y - mouthCenter.y;
  const directDist = Math.hypot(dx, dy);
  if (directDist <= 135 + entityRadius) return true;
  if (dy >= -30 && dy <= 340 + entityRadius) {
    const halfCone = 92 + Math.max(0, dy) * 0.64 + entityRadius;
    if (Math.abs(dx) <= halfCone) return true;
  }
  return false;
}

function buildBoulderPolygon(vertexCount = 9) {
  const verts = [];
  for (let i = 0; i < vertexCount; i++) {
    const ang = (i / vertexCount) * Math.PI * 2 + randRange(-0.14, 0.14);
    const rad = randRange(0.78, 1.08);
    verts.push({ ang, rad });
  }
  return verts;
}

function buildBoulderCracks(count = 5) {
  const cracks = [];
  for (let i = 0; i < count; i++) {
    const baseAng = (i / count) * Math.PI * 2 + randRange(-0.25, 0.25);
    cracks.push({
      ang1: baseAng,
      midR: randRange(0.35, 0.56),
      ang2: baseAng + randRange(-0.32, 0.32),
      endR: randRange(0.74, 0.94),
    });
  }
  return cracks;
}

/**
 * Create the Elemental Ninja Studio v3 Arcade Mini-Games Engine.
 */
export function createArcadeEngine() {
  let mode = "off"; // 'off' | 'targets' | 'seals'
  const highScores = loadHighScores();

  // Score & combo state
  let score = 0;
  let streak = 0;
  let combo = 1;
  let comboTimer = 0;
  let hits = 0;
  let deflects = 0;
  let shatters = 0;

  // Target Practice & Kunai entities & VFX
  let nextEntityId = 1;
  const entities = [];
  const particles = [];
  const shards = [];
  const rings = [];
  const popups = [];
  let spawnTimer = 0;
  let kunaiTimer = 0;
  let boulderTimer = 0;
  let hasSpawnedInitialWave = false;

  // Hand-Seal Speed Challenge state
  let round = 1;
  let sealChain = [];
  let sealIndex = 0;
  let sealHoldSec = 0;
  let sealCooldown = 0;
  let timeLeft = 12.0;
  let timeMax = 12.0;
  let sealHaloAnchor = null; // { x, y, color, rgb, progress, label, icon }
  let lastFinishedGesture = null;

  function syncHighScore() {
    let changed = false;
    if (mode === "targets" && score > highScores.targetsHighScore) {
      highScores.targetsHighScore = score;
      changed = true;
    } else if (mode === "seals" && score > highScores.sealsHighScore) {
      highScores.sealsHighScore = score;
      changed = true;
    }
    if (changed) {
      persistHighScores(highScores);
    }
  }

  function advanceCombo() {
    streak += 1;
    combo = clamp(streak, 1, 5);
    comboTimer = COMBO_DECAY_SEC;
    return combo;
  }

  function addPopup(x, y, text, color = "#ffffff", scale = 1.0) {
    while (popups.length >= 24) popups.shift();
    popups.push({
      x,
      y,
      vy: -68 - randRange(0, 22),
      text,
      color,
      scale,
      age: 0,
      life: 1.05,
    });
  }

  function addRing(x, y, maxR, color, lineWidth = 4, life = 0.42) {
    while (rings.length >= 24) rings.shift();
    rings.push({
      x,
      y,
      r: Math.max(8, maxR * 0.16),
      maxR,
      color,
      lineWidth,
      age: 0,
      life,
    });
  }

  function spawnSparkBurst(x, y, count, colors, speedMin = 95, speedMax = 340, gravity = 160) {
    for (let i = 0; i < count; i++) {
      while (particles.length >= 180) particles.shift();
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(speedMin, speedMax);
      const color = colors[i % colors.length];
      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: randRange(2.4, 5.6),
        color,
        gravity,
        age: 0,
        life: randRange(0.28, 0.62),
      });
    }
  }

  function spawnRockShards(x, y, baseRadius) {
    const count = 16;
    for (let i = 0; i < count; i++) {
      while (shards.length >= 64) shards.shift();
      const ang = (i / count) * Math.PI * 2 + randRange(-0.22, 0.22);
      const spd = randRange(170, 460);
      shards.push({
        x: x + Math.cos(ang) * randRange(4, baseRadius * 0.45),
        y: y + Math.sin(ang) * randRange(4, baseRadius * 0.45),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - randRange(60, 170),
        rot: randRange(0, Math.PI * 2),
        rotVel: randRange(-12, 12),
        size: randRange(8, 18),
        glow: i % 3 === 0,
        age: 0,
        life: randRange(0.55, 0.95),
      });
    }
  }

  function pickClearPosition(rect, padding = 42) {
    const minX = rect.left + padding;
    const maxX = Math.max(minX + 40, rect.right - padding);
    const minY = rect.top + padding;
    const maxY = Math.max(minY + 40, rect.bottom - padding);

    let best = { x: randRange(minX, maxX), y: randRange(minY, maxY) };
    let bestScore = -1;

    for (let attempt = 0; attempt < 8; attempt++) {
      const cx = randRange(minX, maxX);
      const cy = randRange(minY, maxY);
      let nearest = Infinity;
      for (const e of entities) {
        if (e.deflected) continue;
        const d = Math.hypot(cx - e.x, cy - e.y);
        if (d < nearest) nearest = d;
      }
      if (nearest > bestScore) {
        bestScore = nearest;
        best = { x: cx, y: cy };
      }
    }
    return best;
  }

  function spawnTarget(rect) {
    const r = clamp(rect.minDim * 0.056, 28, 44);
    const pos = pickClearPosition(rect, r + 14);
    const dirX = Math.random() < 0.5 ? -1 : 1;
    const speedX = randRange(46, 92);
    entities.push({
      id: nextEntityId++,
      kind: "target",
      x: pos.x,
      y: pos.y,
      baseY: pos.y,
      vx: dirX * speedX,
      vy: randRange(-18, 18),
      r,
      age: 0,
      life: randRange(9.5, 13.5),
      phase: randRange(0, Math.PI * 2),
      floatAmp: randRange(14, 30),
      floatFreq: randRange(1.6, 2.7),
      rot: randRange(0, Math.PI * 2),
      variant: Math.random() < 0.5 ? "cyan" : "violet",
      deflected: false,
    });
  }

  function spawnKunai(rect) {
    const fromLeft = Math.random() < 0.5;
    const r = clamp(rect.minDim * 0.036, 20, 30);
    const startX = fromLeft ? Math.max(18, rect.left * 0.35) : Math.min(rect.w - 18, rect.w - rect.left * 0.35);
    const startY = randRange(rect.top + 26, rect.bottom - 26);
    const targetY = clamp(startY + randRange(-95, 95), rect.top + 24, rect.bottom - 24);
    const dx = (fromLeft ? rect.right : rect.left) - startX;
    const dy = targetY - startY;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = clamp(rect.w * 0.24, 200, 320) * randRange(0.9, 1.15);

    entities.push({
      id: nextEntityId++,
      kind: "kunai",
      x: startX,
      y: startY,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      r,
      age: 0,
      life: 6.5,
      rot: Math.atan2(dy, dx),
      spinVel: 0,
      deflected: false,
      trail: [{ x: startX, y: startY }],
    });
  }

  function spawnBoulder(rect) {
    const r = clamp(rect.minDim * 0.068, 36, 52);
    const pos = pickClearPosition(rect, r + 18);
    const dirX = Math.random() < 0.5 ? -1 : 1;
    entities.push({
      id: nextEntityId++,
      kind: "boulder",
      x: pos.x,
      y: pos.y,
      vx: dirX * randRange(24, 52),
      vy: randRange(-14, 14),
      r,
      age: 0,
      life: randRange(11, 15),
      rot: randRange(0, Math.PI * 2),
      rotVel: randRange(-0.55, 0.55),
      verts: buildBoulderPolygon(9),
      cracks: buildBoulderCracks(5),
      wobble: 0,
      clinkCooldown: 0,
      fistContactSec: 0,
      deflected: false,
    });
  }

  function generateSealChain(targetRound, avoidFirstGesture = null) {
    const chainLen = clamp(2 + targetRound, 3, 5);
    const nextChain = [];
    let prev = avoidFirstGesture;

    for (let i = 0; i < chainLen; i++) {
      const candidates = SEAL_GESTURES.filter((g) => g !== prev);
      const chosen = candidates[Math.floor(Math.random() * candidates.length)] || SEAL_GESTURES[0];
      const meta = SEAL_METADATA[chosen];
      nextChain.push({
        gesture: chosen,
        label: meta.label,
        sealName: meta.sealName,
        hint: meta.hint,
        icon: meta.icon,
        color: meta.color,
        rgb: meta.rgb,
        done: false,
      });
      prev = chosen;
    }

    const baseTime = 12.0 + (chainLen - 3) * 2.5;
    const roundTrim = Math.min(3.5, Math.max(0, targetRound - 3) * 0.6);
    timeMax = Math.max(8.5, Number((baseTime - roundTrim).toFixed(1)));
    timeLeft = timeMax;
    sealChain = nextChain;
    sealIndex = 0;
    sealHoldSec = 0;
  }

  function clearSessionState() {
    score = 0;
    streak = 0;
    combo = 1;
    comboTimer = 0;
    hits = 0;
    deflects = 0;
    shatters = 0;
    entities.length = 0;
    particles.length = 0;
    shards.length = 0;
    rings.length = 0;
    popups.length = 0;
    spawnTimer = 0.2;
    kunaiTimer = 1.6;
    boulderTimer = 3.2;
    hasSpawnedInitialWave = false;
    round = 1;
    sealChain = [];
    sealIndex = 0;
    sealHoldSec = 0;
    sealCooldown = 0;
    sealHaloAnchor = null;
    lastFinishedGesture = null;
    timeLeft = 12.0;
    timeMax = 12.0;
  }

  function setMode(nextMode) {
    const normalized =
      nextMode === "targets" || nextMode === "seals" ? nextMode : "off";
    if (normalized === mode) return mode;
    mode = normalized;
    clearSessionState();
    if (mode === "seals") {
      generateSealChain(1, null);
    }
    return mode;
  }

  function getMode() {
    return mode;
  }

  function reset() {
    clearSessionState();
    if (mode === "seals") {
      generateSealChain(1, null);
    }
  }

  function isOdamaActiveFromState(state, slots) {
    if (state && state.odamaActive) return true;
    let rasenganHands = 0;
    for (const s of slots) {
      if (!isSlotLive(s)) continue;
      const eff = getSlotActiveEffect(s);
      if (eff === "rasengan" || getSlotGesture(s) === "cupped_hand") {
        rasenganHands += 1;
      }
      const inst = s.instances && s.instances.rasengan;
      if (inst && typeof inst.getAnchor === "function") {
        const anchor = inst.getAnchor();
        if (anchor && anchor.odama && anchor.odama > 0.25) return true;
      }
    }
    return rasenganHands >= 2;
  }

  function updateTargetsMode(dt, time, state, rect, callbacks) {
    const slots = Array.isArray(state?.slots) ? state.slots : [];
    const rawProj = state?.projectilesList;
    const projectiles = Array.isArray(rawProj)
      ? rawProj
      : rawProj && typeof rawProj.getProjectiles === "function"
        ? rawProj.getProjectiles()
        : [];
    const fireBreathActive = Boolean(state?.fireBreathActive);
    const mouthCenter = state?.mouthCenter || null;
    const odamaActive = isOdamaActiveFromState(state, slots);

    // Spawn welcoming opening wave immediately when entering Targets mode
    if (!hasSpawnedInitialWave) {
      hasSpawnedInitialWave = true;
      spawnTarget(rect);
      spawnTarget(rect);
      spawnBoulder(rect);
      kunaiTimer = 1.4;
      spawnTimer = 1.6;
      boulderTimer = 5.0;
    }

    // Count live non-deflected entities by type
    let targetCount = 0;
    let kunaiCount = 0;
    let boulderCount = 0;
    for (const e of entities) {
      if (e.deflected) continue;
      if (e.kind === "target") targetCount += 1;
      else if (e.kind === "kunai") kunaiCount += 1;
      else if (e.kind === "boulder") boulderCount += 1;
    }
    const activeTotal = targetCount + kunaiCount + boulderCount;

    // Pacing scales gently with score
    const paceFactor = clamp(1 - score / 18000, 0.72, 1.0);
    spawnTimer -= dt;
    kunaiTimer -= dt;
    boulderTimer -= dt;

    if (targetCount < 2 && spawnTimer <= 0 && activeTotal < 5) {
      spawnTarget(rect);
      spawnTimer = randRange(1.2, 2.0) * paceFactor;
    } else if (targetCount < 3 && spawnTimer <= 0 && activeTotal < 4) {
      spawnTarget(rect);
      spawnTimer = randRange(1.7, 2.6) * paceFactor;
    }

    if (kunaiCount < 2 && kunaiTimer <= 0 && activeTotal < 5) {
      spawnKunai(rect);
      kunaiTimer = randRange(2.4, 3.8) * paceFactor;
    }

    if (boulderCount < 1 && boulderTimer <= 0 && activeTotal < 5) {
      spawnBoulder(rect);
      boulderTimer = randRange(4.8, 7.2) * paceFactor;
    }

    // Step entities & resolve collisions
    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      e.age += dt;
      if (e.clinkCooldown > 0) e.clinkCooldown = Math.max(0, e.clinkCooldown - dt);
      if (e.wobble > 0) e.wobble = Math.max(0, e.wobble - dt * 5.5);

      if (e.kind === "target") {
        e.x += e.vx * dt;
        e.baseY += e.vy * dt;
        e.y = clamp(
          e.baseY + Math.sin(e.age * e.floatFreq + e.phase) * e.floatAmp,
          rect.top + e.r,
          rect.bottom - e.r
        );
        e.rot += dt * 1.35;

        // Bounce gently inside safe margins
        if (e.x < rect.left + e.r) {
          e.x = rect.left + e.r;
          e.vx = Math.abs(e.vx);
        } else if (e.x > rect.right - e.r) {
          e.x = rect.right - e.r;
          e.vx = -Math.abs(e.vx);
        }
        if (e.baseY < rect.top + e.r + 12) {
          e.baseY = rect.top + e.r + 12;
          e.vy = Math.abs(e.vy);
        } else if (e.baseY > rect.bottom - e.r - 12) {
          e.baseY = rect.bottom - e.r - 12;
          e.vy = -Math.abs(e.vy);
        }

        if (e.age >= e.life) {
          entities.splice(i, 1);
          continue;
        }

        // Check Target destruction: Projectiles OR active Fire/Water/Lightning/Rasengan OR Fire Breath
        let destroyed = false;
        let hitColor = e.variant === "cyan" ? "#38bdf8" : "#c084fc";

        for (let pIdx = 0; pIdx < projectiles.length; pIdx++) {
          const p = projectiles[pIdx];
          if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
          const pRad = Number.isFinite(p.radius) ? p.radius : 26 * (p.scale || 1);
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.r + pRad + 14) {
            destroyed = true;
            hitColor = p.type === "rasengan" ? "#38e1ff" : "#fb923c";
            break;
          }
        }

        if (!destroyed && fireBreathActive && isPointInFireBreath(e.x, e.y, mouthCenter, e.r)) {
          destroyed = true;
          hitColor = "#f97316";
        }

        if (!destroyed) {
          for (const slot of slots) {
            if (!isSlotLive(slot)) continue;
            const eff = getSlotActiveEffect(slot);
            if (!eff || !TARGET_DIRECT_EFFECTS.has(eff)) continue;
            const pts = getSlotInteractionPoints(slot, eff);
            const reach = e.r + clamp((slot.palmScale || 110) * 0.56, 46, 92);
            if (minDistToPoints(e.x, e.y, pts) <= reach) {
              destroyed = true;
              hitColor =
                eff === "fire"
                  ? "#fb923c"
                  : eff === "water"
                    ? "#38bdf8"
                    : eff === "lightning"
                      ? "#60a5fa"
                      : "#22d3ee";
              break;
            }
          }
        }

        if (destroyed) {
          const c = advanceCombo();
          const ptsEarned = 100 * c;
          score += ptsEarned;
          hits += 1;
          syncHighScore();

          addRing(e.x, e.y, e.r * 2.4, hitColor, 4.5, 0.36);
          addRing(e.x, e.y, e.r * 1.55, "#ffffff", 2.5, 0.24);
          spawnSparkBurst(e.x, e.y, 18, ["#ffffff", hitColor, "#c084fc"], 110, 360, 120);
          addPopup(
            e.x,
            e.y - 12,
            `+${ptsEarned}${c > 1 ? ` x${c}!` : ""}`,
            c >= 3 ? "#fde047" : hitColor,
            c >= 3 ? 1.18 : 1.0
          );

          if (callbacks && typeof callbacks.onTargetHit === "function") {
            callbacks.onTargetHit(c);
          }
          entities.splice(i, 1);
          continue;
        }
      } else if (e.kind === "kunai") {
        e.x += e.vx * dt;
        e.y += e.vy * dt;

        if (e.deflected) {
          e.vy += 420 * dt;
          e.rot += e.spinVel * dt;
        } else {
          e.rot = Math.atan2(e.vy, e.vx);
        }

        e.trail.push({ x: e.x, y: e.y });
        if (e.trail.length > 14) e.trail.shift();

        // Despawn once well off-screen or expired
        if (
          e.age >= e.life ||
          e.x < -120 ||
          e.x > rect.w + 120 ||
          e.y < -120 ||
          e.y > rect.h + 120
        ) {
          entities.splice(i, 1);
          continue;
        }

        if (!e.deflected) {
          let deflectedBySlot = null;
          for (const slot of slots) {
            if (!isSlotLive(slot)) continue;
            const eff = getSlotActiveEffect(slot);
            const gesture = getSlotGesture(slot);
            const isWind =
              eff === "wind" ||
              gesture === "four_fingers" ||
              (slot.intensities && slot.intensities.wind > 0.25);
            const speed = getSlotSpeed(slot);
            const swipeThreshold = Math.max(400, (slot.palmScale || 110) * 3.3);
            const isFastSwipe = speed >= swipeThreshold;

            if (!isWind && !isFastSwipe) continue;

            const pts = getSlotInteractionPoints(slot, isWind ? "wind" : eff);
            const reach = isWind
              ? e.r + clamp((slot.palmScale || 110) * 0.95, 76, 138)
              : e.r + clamp((slot.palmScale || 110) * 0.82, 66, 118);

            if (minDistToPoints(e.x, e.y, pts) <= reach) {
              deflectedBySlot = slot;
              break;
            }
          }

          if (deflectedBySlot) {
            e.deflected = true;
            e.age = 0;
            e.life = 0.72;
            const deflectDirX = e.vx >= 0 ? -1 : 1;
            const handVx = deflectedBySlot.velocity ? deflectedBySlot.velocity.x || 0 : 0;
            const handVy = deflectedBySlot.velocity ? deflectedBySlot.velocity.y || 0 : 0;
            const outVx = deflectDirX * randRange(520, 740) + handVx * 0.35;
            const outVy = -randRange(260, 440) + handVy * 0.25;
            e.vx = outVx;
            e.vy = outVy;
            e.spinVel = deflectDirX * randRange(20, 28);

            const c = advanceCombo();
            const ptsEarned = 150 * c;
            score += ptsEarned;
            deflects += 1;
            syncHighScore();

            addRing(e.x, e.y, 74, "#6ee7b7", 4, 0.3);
            addRing(e.x, e.y, 46, "#ffffff", 3, 0.2);
            spawnSparkBurst(e.x, e.y, 24, ["#ffffff", "#fef08a", "#6ee7b7", "#38bdf8"], 160, 480, 220);
            addPopup(
              e.x,
              e.y - 18,
              `DEFLECT! +${ptsEarned}${c > 1 ? ` x${c}!` : ""}`,
              "#6ee7b7",
              1.15
            );

            if (callbacks && typeof callbacks.onKunaiDeflect === "function") {
              callbacks.onKunaiDeflect(c);
            }
          }
        }
      } else if (e.kind === "boulder") {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rot += e.rotVel * dt;

        if (e.x < rect.left + e.r) {
          e.x = rect.left + e.r;
          e.vx = Math.abs(e.vx);
        } else if (e.x > rect.right - e.r) {
          e.x = rect.right - e.r;
          e.vx = -Math.abs(e.vx);
        }
        if (e.y < rect.top + e.r + 8) {
          e.y = rect.top + e.r + 8;
          e.vy = Math.abs(e.vy);
        } else if (e.y > rect.bottom - e.r - 8) {
          e.y = rect.bottom - e.r - 8;
          e.vy = -Math.abs(e.vy);
        }

        if (e.age >= e.life) {
          entities.splice(i, 1);
          continue;
        }

        let shattered = false;
        let touchingFist = false;

        // 1. Shockwave Punch OR strong Closed Fist impact OR Odama Rasengan hand
        for (const slot of slots) {
          if (!isSlotLive(slot)) continue;
          const eff = getSlotActiveEffect(slot);
          const gesture = getSlotGesture(slot);
          const isFist =
            eff === "fist" ||
            gesture === "closed_fist" ||
            (slot.intensities && slot.intensities.fist > 0.28);
          const isPunch =
            Boolean(slot.punchTriggered) ||
            (typeof slot.punchImpulse === "number" && slot.punchImpulse >= 0.35);
          const pts = getSlotInteractionPoints(slot, eff);
          const dist = minDistToPoints(e.x, e.y, pts);

          if (isFist) {
            const shockReach = e.r + clamp((slot.palmScale || 110) * 1.45, 130, 210);
            const directReach = e.r + clamp((slot.palmScale || 110) * 0.78, 66, 112);

            if (isPunch && dist <= shockReach) {
              shattered = true;
              break;
            }
            if (dist <= directReach) {
              touchingFist = true;
              const speed = getSlotSpeed(slot);
              const scaleRate = slot.palmScaleRate || 0;
              e.fistContactSec += dt;
              if (speed >= 170 || scaleRate >= 18 || e.fistContactSec >= 0.12) {
                shattered = true;
                break;
              }
            }
          }

          if (!shattered && odamaActive && (eff === "rasengan" || gesture === "cupped_hand")) {
            const odamaReach = e.r + 128;
            if (dist <= odamaReach) {
              shattered = true;
              break;
            }
          }
        }

        if (!touchingFist) {
          e.fistContactSec = Math.max(0, e.fistContactSec - dt * 2);
        }

        // 2. Odama-scale Rasengan projectile shatters boulders; standard projectiles clink off armor
        if (!shattered) {
          for (let pIdx = 0; pIdx < projectiles.length; pIdx++) {
            const p = projectiles[pIdx];
            if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
            const pRad = Number.isFinite(p.radius) ? p.radius : 26 * (p.scale || 1);
            if (Math.hypot(e.x - p.x, e.y - p.y) <= e.r + pRad + 12) {
              if (p.type === "rasengan" && ((p.scale && p.scale >= 1.35) || p.isOdama || odamaActive)) {
                shattered = true;
                break;
              } else if (e.clinkCooldown <= 0) {
                e.clinkCooldown = 0.45;
                e.wobble = 1.0;
                spawnSparkBurst(e.x, e.y, 7, ["#e2e8f0", "#fbbf24"], 80, 220, 200);
                addPopup(e.x, e.y - e.r - 8, "PUNCH IT!", "#c4b5fd", 0.85);
              }
            }
          }
        }

        if (shattered) {
          const c = advanceCombo();
          const ptsEarned = 200 * c;
          score += ptsEarned;
          shatters += 1;
          syncHighScore();

          addRing(e.x, e.y, e.r * 3.1, "#fbbf24", 6, 0.44);
          addRing(e.x, e.y, e.r * 2.1, "#a78bfa", 4, 0.34);
          spawnRockShards(e.x, e.y, e.r);
          spawnSparkBurst(e.x, e.y, 26, ["#ffffff", "#fbbf24", "#f97316", "#a78bfa"], 140, 480, 260);
          addPopup(
            e.x,
            e.y - 16,
            `SHATTER! +${ptsEarned}${c > 1 ? ` x${c}!` : ""}`,
            "#fbbf24",
            1.28
          );

          if (callbacks && typeof callbacks.onBoulderShatter === "function") {
            callbacks.onBoulderShatter(e.x, e.y, c);
          }
          if (callbacks && typeof callbacks.onImpact === "function") {
            callbacks.onImpact({
              style: "impact",
              duration: 0.22,
              intensity: 0.95,
              color: "#fbbf24",
              center: { x: e.x, y: e.y },
            });
          }

          entities.splice(i, 1);
          continue;
        }
      }
    }
  }

  function updateSealsMode(dt, time, state, rect, callbacks) {
    if (sealChain.length === 0) {
      generateSealChain(round, lastFinishedGesture);
    }

    const slots = Array.isArray(state?.slots) ? state.slots : [];
    sealCooldown = Math.max(0, sealCooldown - dt);
    timeLeft = Math.max(0, timeLeft - dt);

    // Timer expired: gently reset streak & start a fresh round
    if (timeLeft <= 0) {
      streak = 0;
      combo = 1;
      comboTimer = 0;
      round = 1;
      sealHaloAnchor = null;
      addPopup(rect.w * 0.5, rect.top + 56, "TIME UP • NEW CHAIN!", "#f87171", 1.1);
      generateSealChain(1, null);
      return;
    }

    const currentSeal = sealChain[sealIndex];
    if (!currentSeal) {
      generateSealChain(round, lastFinishedGesture);
      return;
    }

    // Check whether either active hand is currently holding the required seal gesture
    let matchingSlot = null;
    for (const slot of slots) {
      if (!isSlotLive(slot)) continue;
      const g = getSlotGesture(slot);
      if (g === currentSeal.gesture) {
        matchingSlot = slot;
        break;
      }
    }

    if (matchingSlot && sealCooldown <= 0) {
      sealHoldSec += dt;
      const anchorPt =
        matchingSlot.palmCenter &&
        Number.isFinite(matchingSlot.palmCenter.x) &&
        Number.isFinite(matchingSlot.palmCenter.y)
          ? matchingSlot.palmCenter
          : { x: rect.w * 0.5, y: rect.h * 0.5 };

      sealHaloAnchor = {
        x: anchorPt.x,
        y: anchorPt.y,
        color: currentSeal.color,
        rgb: currentSeal.rgb,
        progress: clamp(sealHoldSec / SEAL_HOLD_SEC, 0, 1),
        label: currentSeal.label,
        icon: currentSeal.icon,
        matching: true,
      };

      if (sealHoldSec >= SEAL_HOLD_SEC) {
        currentSeal.done = true;
        const completedStepIdx = sealIndex;
        const fx = anchorPt.x;
        const fy = anchorPt.y;

        addRing(fx, fy, 92, currentSeal.color, 4.5, 0.36);
        spawnSparkBurst(fx, fy, 16, ["#ffffff", currentSeal.color], 110, 320, 90);
        addPopup(fx, fy - 24, `${currentSeal.icon} ${currentSeal.label.toUpperCase()}!`, currentSeal.color, 1.08);

        if (callbacks && typeof callbacks.onSealStep === "function") {
          callbacks.onSealStep(completedStepIdx);
        }

        sealHoldSec = 0;
        sealIndex += 1;

        // Full chain cleared!
        if (sealIndex >= sealChain.length) {
          const completedRound = round;
          const chainLen = sealChain.length;
          const timeBonus = Math.round(timeLeft * 25);
          const chainPoints = 300 * chainLen + timeBonus;

          score += chainPoints;
          const c = advanceCombo();
          hits += 1;
          syncHighScore();

          const lastMeta = SEAL_METADATA[currentSeal.gesture] || SEAL_METADATA.one_finger;
          const title = lastMeta.finisherTitle || "HAND-SEAL FINISHER!";
          lastFinishedGesture = currentSeal.gesture;

          // Celebratory rings & bursts
          addRing(fx, fy, 185, lastMeta.color, 6.5, 0.58);
          addRing(fx, fy, 130, "#fde047", 4, 0.48);
          addRing(rect.w * 0.5, rect.h * 0.48, Math.min(rect.w, rect.h) * 0.36, lastMeta.color, 5, 0.65);
          spawnSparkBurst(
            fx,
            fy,
            34,
            ["#ffffff", "#fde047", lastMeta.color, "#c084fc"],
            150,
            520,
            140
          );
          addPopup(fx, fy - 42, `CHAIN CLEAR! +${chainPoints}`, "#fde047", 1.32);

          if (callbacks && typeof callbacks.onSealComplete === "function") {
            callbacks.onSealComplete({
              title,
              subtitle: `Round ${completedRound} • ${chainLen} Seals • +${chainPoints} pts`,
              round: completedRound,
              chainLen,
              points: chainPoints,
              combo: c,
              x: fx,
              y: fy,
            });
          }

          if (callbacks && typeof callbacks.onImpact === "function") {
            callbacks.onImpact({
              style: "impact",
              duration: 0.24,
              intensity: 1.0,
              color: lastMeta.color,
              center: { x: fx, y: fy },
            });
          }

          round += 1;
          sealCooldown = SEAL_POST_CLEAR_COOLDOWN;
          generateSealChain(round, lastFinishedGesture);
        }
      }
    } else {
      sealHoldSec = Math.max(0, sealHoldSec - dt * 2.8);
      // Show subtle ambient progress halo on first live hand (if any) as a gentle visual guide
      const firstLive = slots.find((s) => isSlotLive(s) && s.palmCenter);
      if (firstLive) {
        sealHaloAnchor = {
          x: firstLive.palmCenter.x,
          y: firstLive.palmCenter.y,
          color: currentSeal.color,
          rgb: currentSeal.rgb,
          progress: clamp(sealHoldSec / SEAL_HOLD_SEC, 0, 1),
          label: currentSeal.label,
          icon: currentSeal.icon,
          matching: false,
        };
      } else {
        sealHaloAnchor = null;
      }
    }
  }

  function updateVfx(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      p.vy += p.gravity * dt;
      p.vx *= Math.exp(-2.2 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.age += dt;
      if (s.age >= s.life) {
        shards.splice(i, 1);
        continue;
      }
      s.vy += 640 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.rotVel * dt;
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      if (r.age >= r.life) {
        rings.splice(i, 1);
      }
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.age += dt;
      if (pop.age >= pop.life) {
        popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.exp(-2.4 * dt);
    }
  }

  function update(rawDt, time = 0, state = {}, bounds = null, callbacks = {}) {
    const dt = clamp(Number(rawDt) || 0, 0, MAX_DT);
    if (dt <= 0) return;

    if (mode === "off") {
      if (particles.length || shards.length || rings.length || popups.length) {
        updateVfx(dt);
      }
      return;
    }

    // Combo decay timer (4s)
    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt);
      if (comboTimer === 0) {
        streak = 0;
        combo = 1;
      }
    }

    const rect = getSafePlayRect(bounds);

    if (mode === "targets") {
      updateTargetsMode(dt, time, state || {}, rect, callbacks || {});
    } else if (mode === "seals") {
      updateSealsMode(dt, time, state || {}, rect, callbacks || {});
    }

    updateVfx(dt);
  }

  function drawTargetEntity(ctx, e, time, accentHex) {
    const spawnScale = clamp(e.age / 0.24, 0, 1);
    const fadeOut = e.life - e.age < 0.45 ? clamp((e.life - e.age) / 0.45, 0, 1) : 1;
    const scale = (0.35 + 0.65 * spawnScale) * (0.94 + 0.06 * Math.sin(time * 5.2 + e.phase));
    const r = e.r * scale;

    const primary = e.variant === "cyan" ? "#22d3ee" : accentHex || "#a855f7";
    const secondary = e.variant === "cyan" ? "#8b5cf6" : "#38bdf8";

    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = fadeOut;

    // Soft additive chakra halo
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.65);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.52)");
    grad.addColorStop(0.35, e.variant === "cyan" ? "rgba(34, 211, 238, 0.34)" : "rgba(168, 85, 247, 0.34)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Outer rotating segmented hologram ring
    ctx.save();
    ctx.rotate(e.rot);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 3.2;
    for (let s = 0; s < 4; s++) {
      const a0 = s * (Math.PI * 0.5) + 0.16;
      const a1 = (s + 1) * (Math.PI * 0.5) - 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, r, a0, a1);
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating inner bullseye ring
    ctx.save();
    ctx.rotate(-e.rot * 1.5);
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Core chakra bullseye diamond
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const d = r * 0.24;
    ctx.moveTo(0, -d);
    ctx.lineTo(d, 0);
    ctx.lineTo(0, d);
    ctx.lineTo(-d, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crosshair ticks
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI * 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r * 0.78, Math.sin(ang) * r * 0.78);
      ctx.lineTo(Math.cos(ang) * r * 1.15, Math.sin(ang) * r * 1.15);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawKunaiEntity(ctx, e) {
    const fade = e.deflected ? clamp(1 - e.age / e.life, 0, 1) : 1;

    ctx.save();
    ctx.globalAlpha = fade;

    // Tapered motion trail ribbon
    if (e.trail && e.trail.length > 1) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 1; i < e.trail.length; i++) {
        const t = i / e.trail.length;
        ctx.strokeStyle = e.deflected
          ? `rgba(110, 231, 183, ${t * 0.65})`
          : `rgba(248, 113, 113, ${t * 0.58})`;
        ctx.lineWidth = t * 6.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(e.trail[i - 1].x, e.trail[i - 1].y);
        ctx.lineTo(e.trail[i].x, e.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.translate(e.x, e.y);
    ctx.rotate(e.rot);
    const s = e.r / 24;

    // Subtle warning aura glint on incoming kunai
    if (!e.deflected) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(14 * s, 0, 1, 10 * s, 0, 32 * s);
      g.addColorStop(0, "rgba(255, 240, 240, 0.75)");
      g.addColorStop(0.45, "rgba(239, 68, 68, 0.36)");
      g.addColorStop(1, "rgba(239, 68, 68, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(10 * s, 0, 32 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Metallic leaf-shaped kunai blade (pointing +X)
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(30 * s, 0);
    ctx.lineTo(4 * s, -9.5 * s);
    ctx.lineTo(-4 * s, -3 * s);
    ctx.lineTo(-4 * s, 3 * s);
    ctx.lineTo(4 * s, 9.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright upper steel bevel highlight
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(30 * s, 0);
    ctx.lineTo(4 * s, -9.5 * s);
    ctx.lineTo(-2 * s, 0);
    ctx.closePath();
    ctx.fill();

    // Wrapped grip handle
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-20 * s, -2.8 * s, 16 * s, 5.6 * s);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.2;
    for (let x = -18; x <= -6; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x * s, -2.8 * s);
      ctx.lineTo((x + 2) * s, 2.8 * s);
      ctx.stroke();
    }

    // Kunai ring pommel
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-25 * s, 0, 5.2 * s, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawBoulderEntity(ctx, e, time) {
    const spawnScale = clamp(e.age / 0.28, 0, 1);
    const fadeOut = e.life - e.age < 0.5 ? clamp((e.life - e.age) / 0.5, 0, 1) : 1;
    const shakeX = e.wobble > 0 ? Math.sin(time * 75) * 6 * e.wobble : 0;
    const shakeY = e.wobble > 0 ? Math.cos(time * 68) * 4 * e.wobble : 0;
    const r = e.r * (0.4 + 0.6 * spawnScale);

    ctx.save();
    ctx.translate(e.x + shakeX, e.y + shakeY);
    ctx.globalAlpha = fadeOut;

    // Glowing armored shield aura
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pulse = 0.72 + 0.28 * Math.sin(time * 4.4 + e.id);
    const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.48);
    glow.addColorStop(0, `rgba(251, 191, 36, ${0.32 * pulse})`);
    glow.addColorStop(0.55, `rgba(124, 58, 237, ${0.24 * pulse})`);
    glow.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.rotate(e.rot);

    // Jagged polygonal obsidian/granite body
    ctx.beginPath();
    for (let i = 0; i < e.verts.length; i++) {
      const v = e.verts[i];
      const px = Math.cos(v.ang) * r * v.rad;
      const py = Math.sin(v.ang) * r * v.rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const rockGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.1, 0, 0, r * 1.15);
    rockGrad.addColorStop(0, "#64748b");
    rockGrad.addColorStop(0.45, "#334155");
    rockGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = rockGrad;
    ctx.fill();

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Glowing chakra fissure cracks
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const crackGlow = 0.65 + 0.35 * Math.sin(time * 6 + e.id);
    ctx.strokeStyle = `rgba(251, 191, 36, ${crackGlow})`;
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    for (const c of e.cracks) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(c.ang1) * r * c.midR, Math.sin(c.ang1) * r * c.midR);
      ctx.lineTo(Math.cos(c.ang2) * r * c.endR, Math.sin(c.ang2) * r * c.endR);
      ctx.stroke();
    }
    // Bright core fissure dot
    ctx.fillStyle = `rgba(255, 251, 235, ${crackGlow})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Outer armored shield bracket arcs
    ctx.strokeStyle = "rgba(167, 139, 250, 0.78)";
    ctx.lineWidth = 2.2;
    for (let a = 0; a < 3; a++) {
      const start = a * ((Math.PI * 2) / 3) - 0.38;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.16, start, start + 0.76);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSealHalo(ctx, time) {
    if (mode !== "seals" || !sealHaloAnchor) return;
    const h = sealHaloAnchor;
    const r = h.matching ? 58 : 48;
    const pulse = 0.85 + 0.15 * Math.sin(time * 7);

    ctx.save();
    ctx.translate(h.x, h.y);

    // Subtle ambient chakra ring
    ctx.strokeStyle = `rgba(${h.rgb}, ${h.matching ? 0.42 : 0.22})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active hold progress arc (fills 0..100% over ~150ms)
    if (h.progress > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI * 0.5, -Math.PI * 0.5 + h.progress * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function draw(ctx, time = 0, theme = null) {
    if (!ctx) return;
    if (
      mode === "off" &&
      particles.length === 0 &&
      shards.length === 0 &&
      rings.length === 0 &&
      popups.length === 0
    ) {
      return;
    }

    const accentHex = (theme && theme.accent) || "#8b5cf6";

    ctx.save();

    // 1. Active arcade entities
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.kind === "target") drawTargetEntity(ctx, e, time, accentHex);
      else if (e.kind === "kunai") drawKunaiEntity(ctx, e);
      else if (e.kind === "boulder") drawBoulderEntity(ctx, e, time);
    }

    // 2. Subtle Hand-Seal progress halo
    drawSealHalo(ctx, time);

    // 3. Expanding impact/celebration rings
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const t = clamp(ring.age / ring.life, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      const curR = lerp(ring.r, ring.maxR, ease);
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, ring.lineWidth * (1 - t * 0.65));
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, curR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Shattered boulder rock shards
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      const alpha = clamp(1 - s.age / s.life, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.glow ? "#fbbf24" : "#475569";
      ctx.strokeStyle = s.glow ? "#fffbeb" : "#cbd5e1";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(s.size, 0);
      ctx.lineTo(-s.size * 0.4, -s.size * 0.72);
      ctx.lineTo(-s.size * 0.85, s.size * 0.35);
      ctx.lineTo(s.size * 0.25, s.size * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. Hit / deflect / seal spark particles
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = clamp(1 - p.age / p.life, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.5, p.size * alpha);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Floating arcade score popups
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < popups.length; i++) {
      const pop = popups[i];
      const t = clamp(pop.age / pop.life, 0, 1);
      const popIn = t < 0.14 ? 0.65 + (t / 0.14) * 0.45 : 1.0;
      const alpha = t > 0.65 ? clamp(1 - (t - 0.65) / 0.35, 0, 1) : 1;
      const fontSize = Math.round(22 * pop.scale * popIn);

      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.lineJoin = "round";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(9, 9, 13, 0.92)";
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();

    ctx.restore();
  }

  function getHudState() {
    const activeHigh =
      mode === "seals" ? highScores.sealsHighScore : highScores.targetsHighScore;

    return {
      mode,
      score,
      highScore: Math.max(activeHigh, score),
      targetsHighScore: highScores.targetsHighScore,
      sealsHighScore: highScores.sealsHighScore,
      combo,
      comboTimer,
      hits,
      deflects,
      shatters,
      round,
      sealChain: sealChain.map((item, idx) => ({
        gesture: item.gesture,
        label: item.label,
        icon: item.icon,
        hint: item.hint,
        color: item.color,
        done: item.done,
        current: !item.done && idx === sealIndex,
        progress: item.done
          ? 1
          : idx === sealIndex
            ? clamp(sealHoldSec / SEAL_HOLD_SEC, 0, 1)
            : 0,
      })),
      timeLeft: Number(timeLeft.toFixed(2)),
      timeMax,
    };
  }

  function getHighScores() {
    return {
      targetsHighScore: highScores.targetsHighScore,
      sealsHighScore: highScores.sealsHighScore,
    };
  }

  /** Read-only snapshot of live arcade entities (handy for diagnostics & tests). */
  function getEntities() {
    return entities.map((e) => ({
      id: e.id,
      kind: e.kind,
      x: e.x,
      y: e.y,
      r: e.r,
      deflected: Boolean(e.deflected),
    }));
  }

  return {
    setMode,
    getMode,
    update,
    draw,
    getHudState,
    getHighScores,
    getEntities,
    reset,
  };
}
