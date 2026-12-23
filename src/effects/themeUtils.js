/**
 * ============================================================================
 * CHAKRA THEME COLOR SHIFT & CUSTOM ELEMENT BUILDER UTILITIES
 * ----------------------------------------------------------------------------
 * Lightweight HSL hue-shift helpers and cached theme transformation for the
 * v3 Custom Element Builder (`hueShift`, `glowScale`, `densityScale`,
 * `swirlScale`, `gravityScale`) plus unified `voiceBoost` modifier resolution.
 *
 * Caching strategy:
 *   1. Hue-shifted color palettes are cached by `(themeId, quantizedHueDeg)` so
 *      HSL conversions never repeat during 60 FPS rendering.
 *   2. Returned transformed theme objects (with `_builder` metadata) are cached
 *      by `(themeId, hue, glow, density, swirl, gravity)` for zero per-frame
 *      garbage-collection churn.
 * ============================================================================
 */

import { CHAKRA_THEMES } from "../config.js";
import { clamp } from "../math.js";

export const DEFAULT_BUILDER = Object.freeze({
  hueShift: 0,
  glowScale: 1,
  densityScale: 1,
  swirlScale: 1,
  gravityScale: 1,
});

const PALETTE_KEYS = ["fire", "water", "rasengan", "lightning", "wind", "fist", "steam"];
const HEX_FIELDS = ["core", "primary", "secondary", "glow"];
const RGB_FIELDS = ["coreRgb", "primaryRgb", "secondaryRgb", "glowRgb"];

const paletteCache = new Map();
const themeObjectCache = new Map();

const MAX_PALETTE_CACHE = 48;
const MAX_THEME_CACHE = 64;

/** Normalize angle in degrees into (-180, 180] quantized cleanly. */
function normalizeHueDeg(deg) {
  if (typeof deg !== "number" || !Number.isFinite(deg)) return 0;
  let d = ((deg % 360) + 360) % 360;
  if (d > 180) d -= 360;
  const rounded = Math.round(d);
  return rounded === -180 ? 180 : rounded === 0 ? 0 : rounded;
}

/** Convert RGB (0..255) to HSL (`h` in [0, 360), `s` & `l` in [0, 1]). */
function rgbToHsl(r, g, b) {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) * 0.5;

  if (d === 0) {
    return [0, 0, l];
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [h * 60, s, l];
}

function hueToChannel(p, q, t) {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

/** Convert HSL (`h` in [0, 360), `s` & `l` in [0, 1]) to RGB (0..255 integers). */
function hslToRgb(h, s, l) {
  const hn = (((h % 360) + 360) % 360) / 360;
  if (s <= 0.0001) {
    const v = clamp(Math.round(l * 255), 0, 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clamp(Math.round(hueToChannel(p, q, hn + 1 / 3) * 255), 0, 255),
    clamp(Math.round(hueToChannel(p, q, hn) * 255), 0, 255),
    clamp(Math.round(hueToChannel(p, q, hn - 1 / 3) * 255), 0, 255),
  ];
}

function shiftRgbTriple(r, g, b, deg) {
  const shift = normalizeHueDeg(deg);
  if (shift === 0) {
    return [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255)];
  }
  const [h, s, l] = rgbToHsl(r, g, b);
  if (s <= 0.005) {
    return [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255)];
  }
  return hslToRgb(h + shift, s, l);
}

function toHexByte(v) {
  return clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
}

/**
 * Shifts the HSL hue of a CSS hex color (`#rgb` or `#rrggbb`) by `deg` degrees.
 * Returns the original string gracefully if invalid or if `deg` is 0.
 */
export function shiftHexHue(hex, deg) {
  if (typeof hex !== "string") return hex;
  const trimmed = hex.trim();
  if (!trimmed.startsWith("#")) return hex;

  const shift = normalizeHueDeg(deg);
  if (shift === 0) return trimmed;

  const body = trimmed.slice(1);
  let r;
  let g;
  let b;
  if (body.length === 3) {
    r = parseInt(body[0] + body[0], 16);
    g = parseInt(body[1] + body[1], 16);
    b = parseInt(body[2] + body[2], 16);
  } else if (body.length >= 6) {
    r = parseInt(body.slice(0, 2), 16);
    g = parseInt(body.slice(2, 4), 16);
    b = parseInt(body.slice(4, 6), 16);
  } else {
    return hex;
  }

  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return hex;

  const [nr, ng, nb] = shiftRgbTriple(r, g, b, shift);
  const alphaSuffix = body.length === 8 ? body.slice(6, 8) : "";
  return `#${toHexByte(nr)}${toHexByte(ng)}${toHexByte(nb)}${alphaSuffix}`;
}

/**
 * Shifts the HSL hue of an RGB string by `deg` degrees.
 * Supports:
 *   - Bare RGB triplets used by `CHAKRA_THEMES`: `"255, 168, 38"` -> `"R, G, B"`
 *   - Functional `rgb(255, 168, 38)` -> `"rgb(R, G, B)"`
 *   - Functional `rgba(255, 168, 38, 0.8)` -> `"rgba(R, G, B, 0.8)"`
 */
export function shiftRgbStrHue(rgbStr, deg) {
  if (typeof rgbStr !== "string") return rgbStr;
  const trimmed = rgbStr.trim();
  const shift = normalizeHueDeg(deg);
  if (shift === 0) return trimmed;

  const rgbaMatch = trimmed.match(
    /^(rgba?)\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([^)]+))?\s*\)$/i
  );
  if (rgbaMatch) {
    const fn = rgbaMatch[1].toLowerCase();
    const [nr, ng, nb] = shiftRgbTriple(
      Number(rgbaMatch[2]),
      Number(rgbaMatch[3]),
      Number(rgbaMatch[4]),
      shift
    );
    if (fn === "rgba" && rgbaMatch[5] !== undefined) {
      return `rgba(${nr}, ${ng}, ${nb}, ${rgbaMatch[5].trim()})`;
    }
    return `rgb(${nr}, ${ng}, ${nb})`;
  }

  const tripletMatch = trimmed.match(/^([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)$/);
  if (tripletMatch) {
    const [nr, ng, nb] = shiftRgbTriple(
      Number(tripletMatch[1]),
      Number(tripletMatch[2]),
      Number(tripletMatch[3]),
      shift
    );
    return `${nr}, ${ng}, ${nb}`;
  }

  return rgbStr;
}

/**
 * Normalizes and clamps Custom Element Builder parameters safely.
 */
export function normalizeBuilder(builder) {
  if (!builder || typeof builder !== "object") {
    return { ...DEFAULT_BUILDER };
  }
  const num = (v, fallback) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  return {
    hueShift: normalizeHueDeg(num(builder.hueShift, 0)),
    glowScale: Math.round(clamp(num(builder.glowScale, 1), 0.35, 2.2) * 100) / 100,
    densityScale: Math.round(clamp(num(builder.densityScale, 1), 0.3, 2.0) * 100) / 100,
    swirlScale: Math.round(clamp(num(builder.swirlScale, 1), 0.35, 2.5) * 100) / 100,
    gravityScale: Math.round(clamp(num(builder.gravityScale, 1), 0.15, 2.5) * 100) / 100,
  };
}

/**
 * Builds or fetches the hue-shifted color sub-objects for `(themeId, hueShift)`.
 */
function getShiftedPaletteColors(baseTheme, hueShift) {
  const themeId = baseTheme.id || "classic";
  const cacheKey = `${themeId}|${hueShift}`;
  let cached = paletteCache.get(cacheKey);
  if (cached) return cached;

  if (paletteCache.size >= MAX_PALETTE_CACHE) {
    const firstKey = paletteCache.keys().next().value;
    if (firstKey !== undefined) paletteCache.delete(firstKey);
  }

  const shifted = {
    id: themeId,
    label: baseTheme.label || themeId,
    accent: hueShift === 0 ? baseTheme.accent : shiftHexHue(baseTheme.accent, hueShift),
    _hueShifted: hueShift !== 0,
  };

  for (const key of PALETTE_KEYS) {
    const src = baseTheme[key];
    if (!src || typeof src !== "object") continue;
    if (hueShift === 0) {
      shifted[key] = src;
      continue;
    }
    const dst = { ...src };
    for (const f of HEX_FIELDS) {
      if (typeof src[f] === "string") dst[f] = shiftHexHue(src[f], hueShift);
    }
    for (const f of RGB_FIELDS) {
      if (typeof src[f] === "string") dst[f] = shiftRgbStrHue(src[f], hueShift);
    }
    shifted[key] = dst;
  }

  paletteCache.set(cacheKey, shifted);
  return shifted;
}

/**
 * Applies Custom Element Builder settings (`hueShift`, `glowScale`, `densityScale`,
 * `swirlScale`, `gravityScale`) to a base Chakra Theme object.
 *
 * Cached by `(themeId, hueShift)` for color math AND by full slider tuple for the
 * returned object so repeated 60 FPS calls allocate ZERO objects!
 */
export function applyBuilderToTheme(baseTheme, builder = null) {
  const base =
    baseTheme && typeof baseTheme === "object"
      ? baseTheme
      : CHAKRA_THEMES.classic;
  const norm = normalizeBuilder(builder);
  const themeId = base.id || "classic";

  const fullKey = `${themeId}|${norm.hueShift}|${norm.glowScale}|${norm.densityScale}|${norm.swirlScale}|${norm.gravityScale}`;
  const cachedTheme = themeObjectCache.get(fullKey);
  if (cachedTheme) return cachedTheme;

  if (themeObjectCache.size >= MAX_THEME_CACHE) {
    const firstKey = themeObjectCache.keys().next().value;
    if (firstKey !== undefined) themeObjectCache.delete(firstKey);
  }

  const shiftedColors = getShiftedPaletteColors(base, norm.hueShift);
  const result = {
    ...base,
    ...shiftedColors,
    _builder: Object.freeze({
      hueShift: norm.hueShift,
      glowScale: norm.glowScale,
      densityScale: norm.densityScale,
      swirlScale: norm.swirlScale,
      gravityScale: norm.gravityScale,
    }),
  };

  themeObjectCache.set(fullKey, result);
  return result;
}

/**
 * Resolves live Custom Element Builder & Voice Boost multipliers for any VFX
 * module's `update()` or `draw()` pass.
 *
 * - `voiceBoost` (0..1) pumps effect radius/scale up to +45% (`scaleBoost`),
 *   brightens glow (`glowMult`), and increases particle density/rate (`densityMult`).
 * - When neither `meta` nor `theme._builder` is supplied, every multiplier is `1.0`
 *   and `voiceBoost` is `0`, preserving 100% backwards-compatible behavior.
 */
export function resolveEffectModifiers(meta = null, theme = null, fallbackVoiceBoost = 0, fallbackBuilder = null) {
  const rawBuilder =
    (meta && meta.builder) ||
    (theme && theme._builder) ||
    fallbackBuilder ||
    null;
  const builder = normalizeBuilder(rawBuilder);

  const rawVoice =
    meta && typeof meta.voiceBoost === "number" && Number.isFinite(meta.voiceBoost)
      ? meta.voiceBoost
      : typeof fallbackVoiceBoost === "number" && Number.isFinite(fallbackVoiceBoost)
        ? fallbackVoiceBoost
        : 0;
  const voiceBoost = clamp(rawVoice, 0, 1);

  return {
    builder,
    voiceBoost,
    scaleBoost: 1 + voiceBoost * 0.45,
    glowMult: clamp(builder.glowScale * (1 + voiceBoost * 0.35), 0.35, 2.5),
    densityMult: clamp(builder.densityScale * (1 + voiceBoost * 0.55), 0.3, 2.5),
    swirlMult: clamp(builder.swirlScale * (1 + voiceBoost * 0.25), 0.35, 2.8),
    gravityMult: clamp(builder.gravityScale, 0.15, 2.5),
  };
}

/**
 * Helper to scale an integer particle cap cleanly by `densityMult` with safe bounds.
 */
export function scaleParticleCap(baseCap, densityMult, minCap = 4, maxCap = 320) {
  const safeBase = typeof baseCap === "number" && Number.isFinite(baseCap) ? baseCap : minCap;
  return clamp(Math.round(safeBase * densityMult), minCap, maxCap);
}
