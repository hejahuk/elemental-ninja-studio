/**
 * ============================================================================
 * MATH UTILITIES & PRE-RENDERED OFFSCREEN SPRITE CACHE
 * ----------------------------------------------------------------------------
 * Small, fast 2D/3D vector helpers plus pre-baked offscreen radial-gradient
 * sprite canvases so particle effects draw with a single `drawImage()` call
 * instead of recreating CanvasGradient objects every frame.
 * ============================================================================
 */

/** Restrict `v` to the inclusive range [min, max]. */
export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

/** Linear interpolation between `a` and `b` at factor `t` (0..1). */
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Frame-rate independent exponential smoothing factor in [0..1].
 * Higher `speed` tracks faster; safe for any positive `dt` (seconds).
 */
export const smoothFactor = (speed, dt) => 1 - Math.exp(-speed * dt);

/** Euclidean distance between two 2D points `{ x, y }`. */
export const dist2D = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/** Euclidean distance between two 3D points `{ x, y, z }`. */
export const dist3D = (a, b) =>
  Math.hypot(b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0));

/** Subtract two 3D vectors: `a - b`. */
export const sub3 = (a, b) => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: (a.z || 0) - (b.z || 0),
});

/** 3D cross product: `a × b`. */
export const cross3 = (a, b) => ({
  x: a.y * (b.z || 0) - (a.z || 0) * b.y,
  y: (a.z || 0) * b.x - a.x * (b.z || 0),
  z: a.x * b.y - a.y * b.x,
});

/** 3D dot product: `a · b`. */
export const dot3 = (a, b) =>
  a.x * b.x + a.y * b.y + (a.z || 0) * (b.z || 0);

/** Return a unit-length copy of 3D vector `v` (safe if vector length is 0). */
export const norm3 = (v) => {
  const len = Math.hypot(v.x, v.y, v.z || 0) || 1;
  return {
    x: v.x / len,
    y: v.y / len,
    z: (v.z || 0) / len,
  };
};

/** Random floating-point number in `[min, max)`. */
export const randRange = (min, max) => min + Math.random() * (max - min);

/** Concise alias for `randRange(min, max)` used across VFX emitters. */
export const rand = randRange;

/**
 * Pre-renders a soft radial gradient into an offscreen `<canvas>` sprite.
 * In non-DOM environments (e.g., Node syntax/unit checks) returns `null`.
 */
export function createRadialSprite(size, stops) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const gctx = c.getContext("2d");
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

/**
 * Pre-rendered offscreen glow and particle sprites shared by all VFX modules.
 */
export const SPRITES = {
  fireAmbient: createRadialSprite(128, [
    [0.0, "rgba(255, 196, 92, 0.56)"],
    [0.32, "rgba(255, 108, 20, 0.28)"],
    [0.68, "rgba(195, 36, 0, 0.08)"],
    [1.0, "rgba(120, 10, 0, 0)"],
  ]),
  fireCore: createRadialSprite(96, [
    [0.0, "rgba(255, 255, 250, 1.0)"],
    [0.28, "rgba(255, 246, 176, 0.96)"],
    [0.58, "rgba(255, 168, 38, 0.55)"],
    [1.0, "rgba(255, 84, 0, 0)"],
  ]),
  flameYellow: createRadialSprite(64, [
    [0.0, "rgba(255, 252, 214, 0.95)"],
    [0.38, "rgba(255, 212, 72, 0.72)"],
    [0.75, "rgba(255, 136, 16, 0.22)"],
    [1.0, "rgba(255, 92, 0, 0)"],
  ]),
  flameOrange: createRadialSprite(64, [
    [0.0, "rgba(255, 186, 56, 0.86)"],
    [0.42, "rgba(255, 92, 10, 0.62)"],
    [0.78, "rgba(204, 28, 0, 0.18)"],
    [1.0, "rgba(140, 12, 0, 0)"],
  ]),
  flameRed: createRadialSprite(64, [
    [0.0, "rgba(235, 58, 8, 0.72)"],
    [0.45, "rgba(168, 22, 0, 0.42)"],
    [0.8, "rgba(88, 10, 4, 0.12)"],
    [1.0, "rgba(40, 4, 2, 0)"],
  ]),
  spark: createRadialSprite(32, [
    [0.0, "rgba(255, 255, 240, 1.0)"],
    [0.35, "rgba(255, 215, 100, 0.85)"],
    [0.75, "rgba(255, 110, 18, 0.25)"],
    [1.0, "rgba(255, 60, 0, 0)"],
  ]),
  waterMist: createRadialSprite(128, [
    [0.0, "rgba(86, 232, 255, 0.46)"],
    [0.38, "rgba(14, 165, 233, 0.22)"],
    [0.72, "rgba(6, 95, 188, 0.07)"],
    [1.0, "rgba(4, 52, 128, 0)"],
  ]),
  waterGlowDot: createRadialSprite(32, [
    [0.0, "rgba(240, 253, 255, 0.96)"],
    [0.35, "rgba(56, 225, 255, 0.68)"],
    [0.75, "rgba(14, 140, 225, 0.2)"],
    [1.0, "rgba(6, 78, 179, 0)"],
  ]),
  rasenganAura: createRadialSprite(128, [
    [0.0, "rgba(232, 253, 255, 0.95)"],
    [0.24, "rgba(104, 224, 255, 0.68)"],
    [0.54, "rgba(14, 152, 245, 0.34)"],
    [0.82, "rgba(12, 74, 198, 0.10)"],
    [1.0, "rgba(6, 36, 120, 0)"],
  ]),
  rasenganCore: createRadialSprite(96, [
    [0.0, "rgba(255, 255, 255, 1.0)"],
    [0.34, "rgba(218, 250, 255, 0.96)"],
    [0.64, "rgba(56, 205, 255, 0.56)"],
    [1.0, "rgba(14, 130, 235, 0)"],
  ]),
  eyeRedGlow: createRadialSprite(128, [
    [0.0, "rgba(255, 86, 86, 0.85)"],
    [0.3, "rgba(220, 22, 32, 0.48)"],
    [0.65, "rgba(155, 10, 22, 0.14)"],
    [1.0, "rgba(80, 0, 10, 0)"],
  ]),
  eyePurpleGlow: createRadialSprite(128, [
    [0.0, "rgba(224, 184, 255, 0.82)"],
    [0.32, "rgba(168, 85, 247, 0.44)"],
    [0.68, "rgba(107, 33, 168, 0.12)"],
    [1.0, "rgba(59, 7, 100, 0)"],
  ]),
  steamPuff: createRadialSprite(128, [
    [0.0, "rgba(244, 248, 255, 0.48)"],
    [0.42, "rgba(214, 224, 238, 0.28)"],
    [0.76, "rgba(180, 194, 212, 0.08)"],
    [1.0, "rgba(148, 163, 184, 0)"],
  ]),
};
