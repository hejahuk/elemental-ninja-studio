/**
 * LocalStorage persistence for Elemental Ninja Studio settings.
 *
 * All reads/writes are wrapped in try/catch so private-browsing or sandboxed
 * iframes with blocked storage degrade gracefully without errors.
 *
 * Note: `soundEnabled` is intentionally NOT restored as `true` on page load
 * so the studio complies with browser autoplay policies and always starts muted.
 */

import { STORAGE_KEY } from "./config.js";

const VALID_QUALITIES = new Set(["low", "medium", "high"]);
const VALID_EYE_STYLES = new Set(["mangekyo", "sharingan", "rinnegan"]);
const VALID_EYE_LOCK_MODES = new Set(["auto", "locked"]);

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(Math.max(num, min), max);
}

/**
 * Load persisted user settings merged safely over `defaults`.
 * Always returns `soundEnabled: false`.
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

  const base = {
    mirror: true,
    quality: defaultQuality,
    qualityKey: defaultQuality,
    eyeStyle: "mangekyo",
    eyeLockMode: "auto",
    eyeRevealSeconds: 3.0,
    rasenganSensitivity: 60,
    eyeTriggerDistance: 1.15,
    ...defaults,
    quality: defaultQuality,
    qualityKey: defaultQuality,
    soundEnabled: false,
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

    return {
      ...base,
      mirror: typeof parsed.mirror === "boolean" ? parsed.mirror : base.mirror,
      quality: savedQuality,
      qualityKey: savedQuality,
      eyeStyle: VALID_EYE_STYLES.has(parsed.eyeStyle) ? parsed.eyeStyle : base.eyeStyle,
      eyeLockMode: VALID_EYE_LOCK_MODES.has(parsed.eyeLockMode)
        ? parsed.eyeLockMode
        : base.eyeLockMode,
      eyeRevealSeconds: clampNumber(
        parsed.eyeRevealSeconds,
        1.0,
        6.0,
        base.eyeRevealSeconds
      ),
      rasenganSensitivity: Math.round(
        clampNumber(parsed.rasenganSensitivity, 20, 95, base.rasenganSensitivity)
      ),
      eyeTriggerDistance: Number(
        clampNumber(parsed.eyeTriggerDistance, 0.7, 1.6, base.eyeTriggerDistance).toFixed(2)
      ),
      // Sound always starts OFF on page load
      soundEnabled: false,
    };
  } catch {
    return base;
  }
}

/**
 * Persist user preferences to localStorage (excluding `soundEnabled`).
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
