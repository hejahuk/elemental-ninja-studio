/**
 * LocalStorage persistence & shareable preset query codecs for Elemental Ninja Studio v3.
 *
 * All reads/writes are wrapped in try/catch so private-browsing or sandboxed
 * iframes with blocked storage degrade gracefully without errors.
 *
 * Privacy / autoplay guarantee:
 * `soundEnabled`, `micBoostEnabled`, and `voiceCommandsEnabled` are ALWAYS forced
 * to `false` on page load so audio/mic never activate unexpectedly.
 */

import {
  STORAGE_KEY,
  CUSTOM_PRESETS_STORAGE_KEY,
  DEFAULT_BUILDER,
  BUILDER_PRESETS,
} from "./config.js";

const VALID_QUALITIES = new Set(["low", "medium", "high"]);
const VALID_EYE_STYLES = new Set([
  "mangekyo",
  "sharingan",
  "rinnegan",
  "byakugan",
  "sage",
  "six_paths",
  "dual_split",
]);
const VALID_EYE_LOCK_MODES = new Set(["auto", "locked"]);
const VALID_CHAKRA_THEMES = new Set(["classic", "amaterasu", "cyber", "golden", "crimson"]);
const VALID_BACKGROUND_MODES = new Set(["webcam", "dark", "greenscreen"]);
const VALID_AURA_MODES = new Set(["off", "susanoo", "cloak"]);
const VALID_ARCADE_MODES = new Set(["off", "targets", "seals"]);
const VALID_FACING_MODES = new Set(["user", "environment"]);

const FALLBACK_BUILDER = {
  hueShift: 0,
  glowScale: 1.0,
  densityScale: 1.0,
  swirlScale: 1.0,
  gravityScale: 1.0,
};

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(Math.max(num, min), max);
}

/**
 * Wrap any hue rotation angle cleanly into `[-180, 180]` degrees so values like
 * `315°` (Sakura preset) map to their exact wheel equivalent `-45°` on the slider.
 *
 * @param {number} value
 * @param {number} [fallback]
 * @returns {number}
 */
export function normalizeHueShift(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  let wrapped = ((((num + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && num > 0) wrapped = 180;
  return Math.round(wrapped);
}

/**
 * Validate and clamp Custom Element Builder slider parameters.
 *
 * @param {object} [input]
 * @param {object} [fallback]
 * @returns {{ hueShift: number, glowScale: number, densityScale: number, swirlScale: number, gravityScale: number }}
 */
export function sanitizeCustomBuilder(input = {}, fallback = DEFAULT_BUILDER || FALLBACK_BUILDER) {
  const fb = fallback && typeof fallback === "object" ? fallback : FALLBACK_BUILDER;
  const src = input && typeof input === "object" ? input : {};
  return {
    hueShift: normalizeHueShift(src.hueShift, normalizeHueShift(fb.hueShift, 0)),
    glowScale: Number(clampNumber(src.glowScale, 0.5, 1.8, fb.glowScale ?? 1.0).toFixed(2)),
    densityScale: Number(clampNumber(src.densityScale, 0.4, 1.6, fb.densityScale ?? 1.0).toFixed(2)),
    swirlScale: Number(clampNumber(src.swirlScale, 0.5, 2.0, fb.swirlScale ?? 1.0).toFixed(2)),
    gravityScale: Number(clampNumber(src.gravityScale, 0.2, 2.0, fb.gravityScale ?? 1.0).toFixed(2)),
  };
}

/**
 * Load persisted user settings merged safely over `defaults`.
 * Always returns `soundEnabled: false`, `micBoostEnabled: false`, and `voiceCommandsEnabled: false`.
 *
 * @param {object} defaults
 * @param {string} [storageKey]
 * @returns {object}
 */
export function loadSettings(defaults = {}, storageKey = STORAGE_KEY) {
  const defaultQuality = VALID_QUALITIES.has(defaults.quality)
    ? defaults.quality
    : VALID_QUALITIES.has(defaults.qualityKey)
      ? defaults.qualityKey
      : "medium";

  const defaultBuilder = sanitizeCustomBuilder(
    defaults.customBuilder || DEFAULT_BUILDER || FALLBACK_BUILDER
  );

  const base = {
    mirror: true,
    quality: defaultQuality,
    qualityKey: defaultQuality,
    eyeStyle: "mangekyo",
    eyeLockMode: "auto",
    eyeRevealSeconds: 3.0,
    rasenganSensitivity: 60,
    eyeTriggerDistance: 1.15,
    chakraTheme: "classic",
    backgroundMode: "webcam",
    dualEyeMode: false,
    projectilesEnabled: true,
    fireBreathEnabled: true,
    amaterasuEnabled: true,
    // v3 cinematics, arcade, camera & custom builder defaults
    tsukuyomiAuto: true,
    tsukuyomiManual: false,
    impactFramesEnabled: true,
    auraMode: "off",
    afterimageEnabled: false,
    calligraphyEnabled: true,
    arcadeMode: "off",
    facingMode: "user",
    builderPreset: "default",
    customBuilder: defaultBuilder,
    ...defaults,
    quality: defaultQuality,
    qualityKey: defaultQuality,
    customBuilder: defaultBuilder,
    soundEnabled: false,
    micBoostEnabled: false,
    voiceCommandsEnabled: false,
  };

  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return base;
    }

    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return base;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return base;

    const savedQuality = VALID_QUALITIES.has(parsed.quality)
      ? parsed.quality
      : VALID_QUALITIES.has(parsed.qualityKey)
        ? parsed.qualityKey
        : base.quality;

    const savedPreset =
      typeof parsed.builderPreset === "string" && parsed.builderPreset.trim().length > 0
        ? parsed.builderPreset.trim().slice(0, 48)
        : base.builderPreset;

    return {
      ...base,
      mirror: typeof parsed.mirror === "boolean" ? parsed.mirror : base.mirror,
      quality: savedQuality,
      qualityKey: savedQuality,
      eyeStyle: VALID_EYE_STYLES.has(parsed.eyeStyle) ? parsed.eyeStyle : base.eyeStyle,
      eyeLockMode: VALID_EYE_LOCK_MODES.has(parsed.eyeLockMode)
        ? parsed.eyeLockMode
        : base.eyeLockMode,
      eyeRevealSeconds: clampNumber(parsed.eyeRevealSeconds, 1.0, 6.0, base.eyeRevealSeconds),
      rasenganSensitivity: Math.round(
        clampNumber(parsed.rasenganSensitivity, 20, 95, base.rasenganSensitivity)
      ),
      eyeTriggerDistance: Number(
        clampNumber(parsed.eyeTriggerDistance, 0.7, 1.6, base.eyeTriggerDistance).toFixed(2)
      ),
      chakraTheme: VALID_CHAKRA_THEMES.has(parsed.chakraTheme)
        ? parsed.chakraTheme
        : base.chakraTheme,
      backgroundMode: VALID_BACKGROUND_MODES.has(parsed.backgroundMode)
        ? parsed.backgroundMode
        : base.backgroundMode,
      dualEyeMode:
        typeof parsed.dualEyeMode === "boolean" ? parsed.dualEyeMode : base.dualEyeMode,
      projectilesEnabled:
        typeof parsed.projectilesEnabled === "boolean"
          ? parsed.projectilesEnabled
          : base.projectilesEnabled,
      fireBreathEnabled:
        typeof parsed.fireBreathEnabled === "boolean"
          ? parsed.fireBreathEnabled
          : base.fireBreathEnabled,
      amaterasuEnabled:
        typeof parsed.amaterasuEnabled === "boolean"
          ? parsed.amaterasuEnabled
          : base.amaterasuEnabled,
      tsukuyomiAuto:
        typeof parsed.tsukuyomiAuto === "boolean" ? parsed.tsukuyomiAuto : base.tsukuyomiAuto,
      tsukuyomiManual:
        typeof parsed.tsukuyomiManual === "boolean"
          ? parsed.tsukuyomiManual
          : base.tsukuyomiManual,
      impactFramesEnabled:
        typeof parsed.impactFramesEnabled === "boolean"
          ? parsed.impactFramesEnabled
          : base.impactFramesEnabled,
      auraMode: VALID_AURA_MODES.has(parsed.auraMode) ? parsed.auraMode : base.auraMode,
      afterimageEnabled:
        typeof parsed.afterimageEnabled === "boolean"
          ? parsed.afterimageEnabled
          : base.afterimageEnabled,
      calligraphyEnabled:
        typeof parsed.calligraphyEnabled === "boolean"
          ? parsed.calligraphyEnabled
          : base.calligraphyEnabled,
      arcadeMode: VALID_ARCADE_MODES.has(parsed.arcadeMode)
        ? parsed.arcadeMode
        : base.arcadeMode,
      facingMode: VALID_FACING_MODES.has(parsed.facingMode)
        ? parsed.facingMode
        : base.facingMode,
      builderPreset: savedPreset,
      customBuilder: sanitizeCustomBuilder(parsed.customBuilder, base.customBuilder),
      // Audio & Microphone controls ALWAYS start OFF on page load
      soundEnabled: false,
      micBoostEnabled: false,
      voiceCommandsEnabled: false,
    };
  } catch {
    return base;
  }
}

/**
 * Persist user preferences to localStorage (excluding Sound, Mic Boost & Voice Commands).
 *
 * @param {object} settings
 * @param {string} [storageKey]
 * @returns {boolean} True if persisted cleanly
 */
export function saveSettings(settings, storageKey = STORAGE_KEY) {
  if (!settings || typeof settings !== "object") return false;

  const quality = VALID_QUALITIES.has(settings.quality)
    ? settings.quality
    : VALID_QUALITIES.has(settings.qualityKey)
      ? settings.qualityKey
      : "medium";

  const payload = {
    mirror: Boolean(settings.mirror),
    quality,
    eyeStyle: VALID_EYE_STYLES.has(settings.eyeStyle) ? settings.eyeStyle : "mangekyo",
    eyeLockMode: VALID_EYE_LOCK_MODES.has(settings.eyeLockMode) ? settings.eyeLockMode : "auto",
    eyeRevealSeconds: clampNumber(settings.eyeRevealSeconds, 1.0, 6.0, 3.0),
    rasenganSensitivity: Math.round(clampNumber(settings.rasenganSensitivity, 20, 95, 60)),
    eyeTriggerDistance: Number(
      clampNumber(settings.eyeTriggerDistance, 0.7, 1.6, 1.15).toFixed(2)
    ),
    chakraTheme: VALID_CHAKRA_THEMES.has(settings.chakraTheme)
      ? settings.chakraTheme
      : "classic",
    backgroundMode: VALID_BACKGROUND_MODES.has(settings.backgroundMode)
      ? settings.backgroundMode
      : "webcam",
    dualEyeMode: Boolean(settings.dualEyeMode),
    projectilesEnabled:
      typeof settings.projectilesEnabled === "boolean" ? settings.projectilesEnabled : true,
    fireBreathEnabled:
      typeof settings.fireBreathEnabled === "boolean" ? settings.fireBreathEnabled : true,
    amaterasuEnabled:
      typeof settings.amaterasuEnabled === "boolean" ? settings.amaterasuEnabled : true,
    tsukuyomiAuto:
      typeof settings.tsukuyomiAuto === "boolean" ? settings.tsukuyomiAuto : true,
    tsukuyomiManual: Boolean(settings.tsukuyomiManual),
    impactFramesEnabled:
      typeof settings.impactFramesEnabled === "boolean" ? settings.impactFramesEnabled : true,
    auraMode: VALID_AURA_MODES.has(settings.auraMode) ? settings.auraMode : "off",
    afterimageEnabled: Boolean(settings.afterimageEnabled),
    calligraphyEnabled:
      typeof settings.calligraphyEnabled === "boolean" ? settings.calligraphyEnabled : true,
    arcadeMode: VALID_ARCADE_MODES.has(settings.arcadeMode) ? settings.arcadeMode : "off",
    facingMode: VALID_FACING_MODES.has(settings.facingMode) ? settings.facingMode : "user",
    builderPreset:
      typeof settings.builderPreset === "string" && settings.builderPreset.trim()
        ? settings.builderPreset.trim().slice(0, 48)
        : "default",
    customBuilder: sanitizeCustomBuilder(settings.customBuilder),
  };

  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove stored settings from localStorage.
 *
 * @param {string} [storageKey]
 * @returns {boolean} True if cleared cleanly
 */
export function clearSettings(storageKey = STORAGE_KEY) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    window.localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

/* ============================================================================
   USER-SAVED CUSTOM ELEMENT PRESETS (localStorage)
   ============================================================================ */

function sanitizeSavedPresetEntry(entry, idx = 0) {
  if (!entry || typeof entry !== "object") return null;
  const id =
    typeof entry.id === "string" && entry.id.trim()
      ? entry.id.trim().slice(0, 48)
      : `custom_${Date.now()}_${idx}`;
  const label =
    typeof entry.label === "string" && entry.label.trim()
      ? entry.label.trim().slice(0, 24)
      : `Custom ${idx + 1}`;
  const chakraTheme = VALID_CHAKRA_THEMES.has(entry.chakraTheme)
    ? entry.chakraTheme
    : "classic";
  return {
    id,
    label,
    chakraTheme,
    customBuilder: sanitizeCustomBuilder(entry.customBuilder),
  };
}

/**
 * Load user-saved custom element presets cleanly from localStorage.
 *
 * @param {string} [storageKey]
 * @returns {Array<{ id: string, label: string, chakraTheme: string, customBuilder: object }>}
 */
export function loadCustomPresets(storageKey = CUSTOM_PRESETS_STORAGE_KEY) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list = [];
    for (let i = 0; i < Math.min(parsed.length, 12); i++) {
      const clean = sanitizeSavedPresetEntry(parsed[i], i);
      if (clean) list.push(clean);
    }
    return list;
  } catch {
    return [];
  }
}

/**
 * Persist array of user-saved custom element presets to localStorage.
 *
 * @param {Array<object>} presets
 * @param {string} [storageKey]
 * @returns {boolean}
 */
export function saveCustomPresets(presets, storageKey = CUSTOM_PRESETS_STORAGE_KEY) {
  if (!Array.isArray(presets)) return false;
  const cleanList = [];
  for (let i = 0; i < Math.min(presets.length, 12); i++) {
    const clean = sanitizeSavedPresetEntry(presets[i], i);
    if (clean) cleanList.push(clean);
  }
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(storageKey, JSON.stringify(cleanList));
    return true;
  } catch {
    return false;
  }
}

/**
 * Save (or replace by label/id) a user custom preset and return the updated list.
 *
 * @param {object} preset
 * @param {string} [storageKey]
 */
export function addCustomPreset(preset, storageKey = CUSTOM_PRESETS_STORAGE_KEY) {
  const existing = loadCustomPresets(storageKey);
  const clean = sanitizeSavedPresetEntry(preset, existing.length);
  if (!clean) return existing;

  const filtered = existing.filter(
    (item) => item.id !== clean.id && item.label.toLowerCase() !== clean.label.toLowerCase()
  );
  const updated = [...filtered, clean].slice(-12);
  saveCustomPresets(updated, storageKey);
  return updated;
}

/**
 * Delete a user custom preset by ID and return the updated list.
 *
 * @param {string} id
 * @param {string} [storageKey]
 */
export function deleteCustomPreset(id, storageKey = CUSTOM_PRESETS_STORAGE_KEY) {
  const existing = loadCustomPresets(storageKey);
  const updated = existing.filter((item) => item.id !== id);
  saveCustomPresets(updated, storageKey);
  return updated;
}

/* ============================================================================
   SHAREABLE PRESET QUERY CODECS (?theme=...&preset=...&hue=...&glow=...)
   ============================================================================ */

/**
 * Encode active Chakra Theme + Custom Element Builder configuration into a clean
 * shareable query string (`?theme=...&preset=...&hue=...&glow=...&density=...&swirl=...&gravity=...`).
 *
 * @param {object} settings
 * @returns {string}
 */
export function encodePresetToQuery(settings = {}) {
  const theme = VALID_CHAKRA_THEMES.has(settings.chakraTheme)
    ? settings.chakraTheme
    : "classic";
  const builder = sanitizeCustomBuilder(settings.customBuilder);
  const rawPreset =
    typeof settings.builderPreset === "string" && settings.builderPreset.trim()
      ? settings.builderPreset.trim()
      : "custom";
  const presetKey =
    BUILDER_PRESETS && Object.prototype.hasOwnProperty.call(BUILDER_PRESETS, rawPreset)
      ? rawPreset
      : "custom";

  const params = new URLSearchParams();
  params.set("theme", theme);
  params.set("preset", presetKey);
  params.set("hue", String(builder.hueShift));
  params.set("glow", builder.glowScale.toFixed(2));
  params.set("density", builder.densityScale.toFixed(2));
  params.set("swirl", builder.swirlScale.toFixed(2));
  params.set("gravity", builder.gravityScale.toFixed(2));

  return `?${params.toString()}`;
}

/**
 * Decode theme + preset + Custom Element Builder slider overrides from a URL
 * query string (`window.location.search` or `URLSearchParams`).
 *
 * Built-in presets (`sakura`, `galaxy`, `emerald`, `solar`, `default`) are expanded
 * first, and any explicit slider params (`hue`, `glow`, `density`, `swirl`, `gravity`)
 * override them cleanly.
 *
 * @param {string|URLSearchParams} search
 * @returns {{
 *   hasPresetParams: boolean,
 *   chakraTheme: string | null,
 *   builderPreset: string | null,
 *   customBuilder: { hueShift: number, glowScale: number, densityScale: number, swirlScale: number, gravityScale: number } | null
 * }}
 */
export function decodePresetFromQuery(search = "") {
  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(typeof search === "string" ? search : "");

  const rawTheme = params.get("theme");
  const chakraTheme = rawTheme && VALID_CHAKRA_THEMES.has(rawTheme) ? rawTheme : null;

  const rawPreset = params.get("preset");
  const hasBuiltinPreset =
    Boolean(rawPreset) &&
    Boolean(BUILDER_PRESETS) &&
    Object.prototype.hasOwnProperty.call(BUILDER_PRESETS, rawPreset);

  const hasHue = params.has("hue");
  const hasGlow = params.has("glow");
  const hasDensity = params.has("density");
  const hasSwirl = params.has("swirl");
  const hasGravity = params.has("gravity");
  const hasAnySlider = hasHue || hasGlow || hasDensity || hasSwirl || hasGravity;

  let customBuilder = null;
  let builderPreset = null;

  if (hasBuiltinPreset || hasAnySlider) {
    const basePreset = hasBuiltinPreset
      ? sanitizeCustomBuilder(BUILDER_PRESETS[rawPreset])
      : sanitizeCustomBuilder(DEFAULT_BUILDER || FALLBACK_BUILDER);

    customBuilder = sanitizeCustomBuilder(
      {
        hueShift: hasHue ? params.get("hue") : basePreset.hueShift,
        glowScale: hasGlow ? params.get("glow") : basePreset.glowScale,
        densityScale: hasDensity ? params.get("density") : basePreset.densityScale,
        swirlScale: hasSwirl ? params.get("swirl") : basePreset.swirlScale,
        gravityScale: hasGravity ? params.get("gravity") : basePreset.gravityScale,
      },
      basePreset
    );

    if (hasBuiltinPreset) {
      // Keep the built-in preset ID if sliders match it, otherwise mark "custom"
      const matchesBase =
        customBuilder.hueShift === basePreset.hueShift &&
        customBuilder.glowScale === basePreset.glowScale &&
        customBuilder.densityScale === basePreset.densityScale &&
        customBuilder.swirlScale === basePreset.swirlScale &&
        customBuilder.gravityScale === basePreset.gravityScale;
      builderPreset = matchesBase ? rawPreset : "custom";
    } else {
      builderPreset = rawPreset === "custom" ? "custom" : "custom";
    }
  }

  return {
    hasPresetParams: Boolean(chakraTheme || builderPreset || customBuilder),
    chakraTheme,
    builderPreset,
    customBuilder,
  };
}
