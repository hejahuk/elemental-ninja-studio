/**
 * Modular Visual Effects (VFX) Registry (`EFFECTS`)
 *
 * Central plug-and-play registry for all elemental, fusion, dojutsu, and v3 cinematic VFX:
 *   - Per-hand effect factories (`fire`, `water`, `rasengan`, `lightning`, `wind`, `fist`)
 *     expose `createInstance()` so Hand 1 and Hand 2 maintain completely isolated particle
 *     pools and smoothing state.
 *   - Scene-level / combo / cinematic modules:
 *       `eye`, `steam`, `combos`, `projectiles`, `fireBreath`,
 *       `tsukuyomi`, `impact`, `aura`, `afterimage`, `calligraphy`.
 *   - Custom Element Builder utilities: `applyBuilderToTheme`, `shiftHexHue`, `shiftRgbStrHue`,
 *     `normalizeBuilder`, `resolveEffectModifiers`.
 */

import { createAfterimageModule } from "./afterimage.js";
import { createBodyAuraModule } from "./aura.js";
import { createCalligraphyModule } from "./calligraphy.js";
import { createFusionComboModule } from "./combos.js";
import { createEyeEffectModule } from "./eye.js";
import { createFireInstance } from "./fire.js";
import { createFireBreathModule } from "./fireBreath.js";
import { createFistInstance } from "./fist.js";
import { createImpactFrameModule } from "./impact.js";
import { createLightningInstance } from "./lightning.js";
import { createProjectileSystem } from "./projectiles.js";
import { createRasenganInstance } from "./rasengan.js";
import { createSteamComboModule } from "./steam.js";
import {
  applyBuilderToTheme,
  DEFAULT_BUILDER,
  normalizeBuilder,
  resolveEffectModifiers,
  shiftHexHue,
  shiftRgbStrHue,
} from "./themeUtils.js";
import { createTsukuyomiModule } from "./tsukuyomi.js";
import { createWaterInstance } from "./water.js";
import { createWindInstance } from "./wind.js";

export const EFFECTS = {
  fire: { id: "fire", label: "Fire", createInstance: createFireInstance },
  water: { id: "water", label: "Water", createInstance: createWaterInstance },
  rasengan: { id: "rasengan", label: "Rasengan", createInstance: createRasenganInstance },
  lightning: { id: "lightning", label: "Lightning", createInstance: createLightningInstance },
  wind: { id: "wind", label: "Wind", createInstance: createWindInstance },
  fist: { id: "fist", label: "Chakra Fist", createInstance: createFistInstance },
  eye: createEyeEffectModule(),
  steam: createSteamComboModule(),
  combos: createFusionComboModule(),
  projectiles: createProjectileSystem(),
  fireBreath: createFireBreathModule(),
  tsukuyomi: createTsukuyomiModule(),
  impact: createImpactFrameModule(),
  aura: createBodyAuraModule(),
  afterimage: createAfterimageModule(),
  calligraphy: createCalligraphyModule(),
};

/**
 * Registers a new visual effect on the shared `EFFECTS` registry.
 *
 * @param {string} name - Unique effect identifier (e.g. `"earth"`).
 * @param {Function|Object} factory - Either a `createInstance()` factory function for per-hand
 *   effects, or a descriptor/module object (e.g. `{ label, createInstance }` or singleton module).
 * @param {Object} [options] - Optional metadata such as `{ label: "Earth" }`.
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
  applyBuilderToTheme,
  createAfterimageModule,
  createBodyAuraModule,
  createCalligraphyModule,
  createEyeEffectModule,
  createFireBreathModule,
  createFireInstance,
  createFistInstance,
  createFusionComboModule,
  createImpactFrameModule,
  createLightningInstance,
  createProjectileSystem,
  createRasenganInstance,
  createSteamComboModule,
  createTsukuyomiModule,
  createWaterInstance,
  createWindInstance,
  DEFAULT_BUILDER,
  normalizeBuilder,
  resolveEffectModifiers,
  shiftHexHue,
  shiftRgbStrHue,
};
