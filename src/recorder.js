/**
 * ============================================================================
 * CLIENT-SIDE WEBM VIDEO RECORDER (100% LOCAL, ZERO BACKEND)
 * ----------------------------------------------------------------------------
 * Composites background/mirrored webcam + live VFX canvas onto an offscreen
 * recording canvas, captures a `MediaStream` at `fps`, optionally mixes in
 * live synthesized Web Audio tracks from `audio.getRecordingStream()`, records
 * up to `maxSeconds` via `MediaRecorder`, and downloads `elemental-ninja-<ts>.webm`.
 * ============================================================================
 */

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

function selectSupportedMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  if (typeof MediaRecorder.isTypeSupported !== "function") return "video/webm";
  for (const mime of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

function buildFilename() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `elemental-ninja-${stamp}.webm`;
}

function triggerDownload(blob, filename) {
  if (typeof document === "undefined" || typeof URL === "undefined") return null;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore cleanup error
    }
  }, 4000);
  return url;
}

/**
 * Creates a client-side composite `.webm` video recorder.
 *
 * @param {{ maxSeconds?: number, fps?: number, videoBitsPerSecond?: number }} [options]
 */
export function createVideoRecorder({
  maxSeconds = 15,
  fps = 30,
  videoBitsPerSecond = 4_500_000,
} = {}) {
  let compositeCanvas = null;
  let compositeCtx = null;
  let mediaRecorder = null;
  let activeStream = null;
  let chunks = [];
  let recording = false;
  let startedAtMs = 0;
  let progressTimer = null;
  let onProgressCb = null;
  let onStopCb = null;
  let activeMimeType = "video/webm";

  function ensureCanvas(width, height) {
    if (typeof document === "undefined") return false;
    if (!compositeCanvas) {
      compositeCanvas = document.createElement("canvas");
      compositeCtx = compositeCanvas.getContext("2d", { alpha: false });
    }
    // Even dimensions improve VP8/VP9 encoder compatibility
    const w = Math.max(2, Math.round(width) & ~1);
    const h = Math.max(2, Math.round(height) & ~1);
    if (compositeCanvas.width !== w || compositeCanvas.height !== h) {
      compositeCanvas.width = w;
      compositeCanvas.height = h;
    }
    return Boolean(compositeCtx);
  }

  function clearTimers() {
    if (progressTimer !== null) {
      clearInterval(progressTimer);
      progressTimer = null;
    }
  }

  function isSupported() {
    return (
      typeof window !== "undefined" &&
      typeof document !== "undefined" &&
      typeof MediaRecorder !== "undefined" &&
      typeof HTMLCanvasElement !== "undefined" &&
      typeof HTMLCanvasElement.prototype.captureStream === "function"
    );
  }

  function getElapsedSeconds() {
    if (!recording || !startedAtMs) return 0;
    return Math.min(maxSeconds, Math.max(0, (performance.now() - startedAtMs) / 1000));
  }

  function stop() {
    if (!recording) return;
    recording = false;
    clearTimers();
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        mediaRecorder.stop();
      } catch (err) {
        console.warn("MediaRecorder stop warning:", err);
      }
    }
  }

  return {
    isSupported,

    isRecording() {
      return recording;
    },

    getElapsedSeconds,

    getMaxSeconds() {
      return maxSeconds;
    },

    /**
     * Starts recording composite frames (plus optional live Web Audio stream).
     *
     * @param {number} width Output video width in pixels
     * @param {number} height Output video height in pixels
     * @param {MediaStream|null} [audioStream] Optional stream from `audio.getRecordingStream()`
     * @param {(elapsedSec: number, maxSec: number) => void} [onProgress]
     * @param {(result: { blob: Blob, filename: string, durationSec: number, mimeType: string }) => void} [onStop]
     * @returns {boolean} True if recording started successfully
     */
    start(width, height, audioStream = null, onProgress = null, onStop = null) {
      if (recording || !isSupported()) return false;
      if (!ensureCanvas(width || 1280, height || 720)) return false;

      onProgressCb = typeof onProgress === "function" ? onProgress : null;
      onStopCb = typeof onStop === "function" ? onStop : null;
      chunks = [];

      const canvasStream = compositeCanvas.captureStream(fps);
      const tracks = [...canvasStream.getVideoTracks()];

      if (audioStream && typeof audioStream.getAudioTracks === "function") {
        for (const aTrack of audioStream.getAudioTracks()) {
          if (aTrack.readyState === "live") {
            tracks.push(aTrack);
          }
        }
      }

      activeStream = new MediaStream(tracks);
      activeMimeType = selectSupportedMimeType();

      const recorderOpts = { videoBitsPerSecond };
      if (activeMimeType) {
        recorderOpts.mimeType = activeMimeType;
      }

      try {
        mediaRecorder = new MediaRecorder(activeStream, recorderOpts);
      } catch {
        mediaRecorder = new MediaRecorder(activeStream);
        activeMimeType = mediaRecorder.mimeType || "video/webm";
      }

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      mediaRecorder.onstop = () => {
        clearTimers();
        const durationSec = startedAtMs
          ? Math.min(maxSeconds, Math.max(0, (performance.now() - startedAtMs) / 1000))
          : 0;
        recording = false;

        // Stop only our canvas video tracks (do NOT stop shared Web Audio destination tracks)
        for (const vTrack of canvasStream.getVideoTracks()) {
          try {
            vTrack.stop();
          } catch {
            // ignore
          }
        }
        activeStream = null;

        const finalMime = activeMimeType || "video/webm";
        const blob = new Blob(chunks, { type: finalMime });
        const filename = buildFilename();
        chunks = [];

        if (blob.size > 0) {
          triggerDownload(blob, filename);
        }

        if (onStopCb) {
          onStopCb({ blob, filename, durationSec, mimeType: finalMime });
        }
      };

      mediaRecorder.onerror = (ev) => {
        console.warn("MediaRecorder error:", ev);
        stop();
      };

      startedAtMs = performance.now();
      recording = true;
      mediaRecorder.start(250);

      if (onProgressCb) {
        onProgressCb(0, maxSeconds);
      }

      progressTimer = setInterval(() => {
        if (!recording) {
          clearTimers();
          return;
        }
        const elapsed = getElapsedSeconds();
        if (onProgressCb) {
          onProgressCb(elapsed, maxSeconds);
        }
        if (elapsed >= maxSeconds) {
          stop();
        }
      }, 100);

      return true;
    },

    /**
     * Draws the current composite frame onto the offscreen recording canvas.
     * Automatically stops once `maxSeconds` is reached.
     *
     * @param {(ctx: CanvasRenderingContext2D, width: number, height: number) => void} drawCompositeFn
     */
    pushFrame(drawCompositeFn) {
      if (!recording || !compositeCtx || !compositeCanvas) return;
      if (typeof drawCompositeFn === "function") {
        drawCompositeFn(compositeCtx, compositeCanvas.width, compositeCanvas.height);
      }
      if (getElapsedSeconds() >= maxSeconds) {
        stop();
      }
    },

    stop,
  };
}
