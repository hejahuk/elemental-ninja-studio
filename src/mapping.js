/**
 * ============================================================================
 * COORDINATE MAPPING (object-fit: cover + Mirror Mode)
 * ----------------------------------------------------------------------------
 * Converts MediaPipe normalized landmarks [0..1] from the raw webcam frame
 * into exact CSS pixel coordinates on the full-viewport VFX canvas, matching
 * CSS `object-fit: cover; object-position: center center` on any screen size.
 * ============================================================================
 */

/**
 * Computes the rendered box of a `<video>` element styled with `object-fit: cover`
 * inside a viewport of size `viewW x viewH`.
 * When no live video stream is active (e.g., Demo Mode), falls back cleanly to
 * the viewport size so normalized [0..1] landmarks fill the canvas naturally.
 */
export function getCoverTransform(videoEl, viewW, viewH) {
  const videoW = (videoEl && videoEl.videoWidth) || viewW || 1280;
  const videoH = (videoEl && videoEl.videoHeight) || viewH || 720;
  const scale = Math.max(viewW / videoW, viewH / videoH);
  const renderedW = videoW * scale;
  const renderedH = videoH * scale;
  const offsetX = (viewW - renderedW) * 0.5;
  const offsetY = (viewH - renderedH) * 0.5;
  return { renderedW, renderedH, offsetX, offsetY, videoW, videoH, scale };
}

/**
 * Maps a single MediaPipe normalized landmark `{ x, y, z }` into canvas pixels.
 * When `mirrored` is true, flips `x` horizontally so overlays align identically
 * with the CSS `transform: scaleX(-1)` webcam feed.
 */
export function mapLandmarkToCanvas(lm, cover, mirrored) {
  const nx = mirrored ? 1 - lm.x : lm.x;
  return {
    x: nx * cover.renderedW + cover.offsetX,
    y: lm.y * cover.renderedH + cover.offsetY,
    z: lm.z || 0,
  };
}

/**
 * Maps an entire array of MediaPipe landmarks into canvas pixel coordinates.
 */
export function mapLandmarksToCanvas(landmarks, cover, mirrored) {
  return landmarks.map((lm) => mapLandmarkToCanvas(lm, cover, mirrored));
}

/**
 * Inverse mapping: converts a canvas pixel point `{ x, y }` back into
 * normalized `[0..1]` video coordinates (useful for interactive debugging).
 */
export function unmapCanvasToNormalized(pt, cover, mirrored) {
  const rawNx = (pt.x - cover.offsetX) / (cover.renderedW || 1);
  return {
    x: mirrored ? 1 - rawNx : rawNx,
    y: (pt.y - cover.offsetY) / (cover.renderedH || 1),
  };
}
