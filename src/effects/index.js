/**
 * Modular Visual Effects (VFX) Registry (`EFFECTS`)
 *
 * Central plug-and-play registry for all elemental and anime effects:
 *   - Per-hand effect factories (`fire`, `water`, `rasengan`) expose `createInstance()` so
 *     Hand 1 and Hand 2 maintain completely isolated particle pools and smoothing state.
 *   - Scene-level singleton modules (`eye`, `steam`) coordinate face/eye channels and two-hand combos.
 *
 * Adding a new custom effect (e.g., 3-finger Lightning or 4-finger Wind):
 *   1. Create `src/effects/lightning.js` exporting `createLightningInstance()`.
 *   2. Call `registerEffect("lightning", createLightningInstance, { label: "Lightning" })`.
 *   3. Map your gesture name in `GESTURE_TO_EFFECT` inside `src/config.js` and `src/gestures.js`.
 */

import { createEyeEffectModule } from "./eye.js";
import { createFireInstance } from "./fire.js";
import { createRasenganInstance } from "./rasengan.js";
import { createSteamComboModule } from "./steam.js";
import { createWaterInstance } from "./water.js";

export const EFFECTS = {
  fire: { id: "fire", label: "Fire", createInstance: createFireInstance },
  water: { id: "water", label: "Water", createInstance: createWaterInstance },
  rasengan: { id: "rasengan", label: "Rasengan", createInstance: createRasenganInstance },
  eye: createEyeEffectModule(),
  steam: createSteamComboModule(),
};

/**
 * Registers a new visual effect on the shared `EFFECTS` registry.
 *
 * @param {string} name - Unique effect identifier (e.g. `"lightning"` or `"wind"`).
 * @param {Function|Object} factory - Either a `createInstance()` factory function for per-hand
 *   effects, or a descriptor/module object (e.g. `{ label, createInstance }` or singleton module).
 * @param {Object} [options] - Optional metadata such as `{ label: "Lightning" }`.
 * @returns {Object} The registered effect entry stored at `EFFECTS[name]`.
 */
export function registerEffect(name, factory, options = {}) {
  if (typeof name !== "string" || !name.trim()) {
    throw new Error("registerEffect(name, factory): name must be a non-empty string.");
  }
  const id = name.trim();
  const defaultLabel = id.charAt(0).toUpperCase() + id.slice(1);

  if (typeof factory === "function") {
    const entry = {
      id,
      label: options.label || defaultLabel,
      createInstance: factory,
    };
    EFFECTS[id] = entry;
    return entry;
  }

  if (factory && typeof factory === "object") {
    const entry = {
      id,
      label: options.label || factory.label || defaultLabel,
      ...factory,
    };
    EFFECTS[id] = entry;
    return entry;
  }

  throw new Error(
    `registerEffect("${id}", factory): factory must be a createInstance function or module object.`
  );
}

/**
 * Returns the list of registered per-hand effect IDs (every entry exposing `createInstance()`).
 */
export function getPerHandEffectIds() {
  return Object.keys(EFFECTS).filter(
    (id) => EFFECTS[id] && typeof EFFECTS[id].createInstance === "function"
  );
}

export {
  createEyeEffectModule,
  createFireInstance,
  createRasenganInstance,
  createSteamComboModule,
  createWaterInstance,
};
