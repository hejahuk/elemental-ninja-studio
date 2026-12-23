/**
 * ============================================================================
 * MIC SHOUT POWER-UP & HANDS-FREE VOICE COMMANDS ENGINE
 * ----------------------------------------------------------------------------
 * 100% local in-browser Web Audio API (`AnalyserNode`) + Web Speech API
 * (`SpeechRecognition` / `webkitSpeechRecognition`):
 *
 * - Mic Shout Power-Up:
 *   Reads real-time RMS volume locally from the microphone without ever
 *   recording, storing, or transmitting audio, nor routing mic back to speakers.
 *   Produces smoothed `{ level, boost, isShouting }` (`boost` activates above
 *   the `0.14` noise floor; `isShouting` fires on anime shout peaks `> 0.55`).
 *
 * - Hands-Free Voice Commands:
 *   Continuous natural-phrase speech recognition with interim results, automatic
 *   restart while enabled, and ~1.2s per-command deduplication cooldown.
 *   Gracefully degrades when unsupported (e.g., Firefox / Node / insecure ctx).
 * ============================================================================
 */

import { clamp, lerp, smoothFactor } from "./math.js";

const NOISE_FLOOR = 0.14;
const SHOUT_THRESHOLD = 0.55;
const COMMAND_COOLDOWN_MS = 1200;

/**
 * Ordered phrase match rules (more specific / multi-word / "off" phrases first
 * so compound phrases like "mangekyo sharingan", "arcade off", or "golden sage"
 * resolve deterministically).
 */
const VOICE_COMMAND_RULES = [
  // Explicit OFF toggles first
  { phrases: ["arcade off", "stop arcade", "exit arcade"], command: { type: "arcade", value: "off" } },
  { phrases: ["aura off", "stop aura", "disable aura"], command: { type: "aura", value: "off" } },

  // Multi-word & specific Eye Styles
  { phrases: ["six paths", "six path"], command: { type: "eyeStyle", value: "six_paths" } },
  { phrases: ["dual", "split eye"], command: { type: "eyeStyle", value: "dual_split" } },
  { phrases: ["mangekyo", "mangekyou", "itachi"], command: { type: "eyeStyle", value: "mangekyo" } },
  { phrases: ["sharingan"], command: { type: "eyeStyle", value: "sharingan" } },
  { phrases: ["rinnegan"], command: { type: "eyeStyle", value: "rinnegan" } },
  { phrases: ["byakugan"], command: { type: "eyeStyle", value: "byakugan" } },

  // Cinematics & Body Aura
  { phrases: ["tsukuyomi", "domain"], command: { type: "tsukuyomi", value: "toggle" } },
  { phrases: ["susanoo", "susano"], command: { type: "aura", value: "susanoo" } },
  { phrases: ["cloak", "kurama", "nine tails", "kyuubi"], command: { type: "aura", value: "cloak" } },

  // Arcade & Studio Actions
  { phrases: ["target"], command: { type: "arcade", value: "targets" } },
  { phrases: ["seal", "challenge"], command: { type: "arcade", value: "seals" } },
  { phrases: ["arcade"], command: { type: "arcade", value: "targets" } },
  { phrases: ["ignite", "shatter", "clear"], command: { type: "calligraphyIgnite" } },
  { phrases: ["manga", "comic"], command: { type: "mangaStrip" } },
  { phrases: ["snapshot", "photo"], command: { type: "snapshot" } },

  // Themes & Builder Presets (check "golden" before "sage" so "golden sage" picks theme)
  { phrases: ["amaterasu"], command: { type: "theme", value: "amaterasu" } },
  { phrases: ["cyber"], command: { type: "theme", value: "cyber" } },
  { phrases: ["golden"], command: { type: "theme", value: "golden" } },
  { phrases: ["crimson"], command: { type: "theme", value: "crimson" } },
  { phrases: ["classic"], command: { type: "theme", value: "classic" } },
  { phrases: ["sage"], command: { type: "eyeStyle", value: "sage" } },
  { phrases: ["sakura"], command: { type: "preset", value: "sakura" } },
  { phrases: ["galaxy"], command: { type: "preset", value: "galaxy" } },
  { phrases: ["emerald"], command: { type: "preset", value: "emerald" } },
  { phrases: ["solar"], command: { type: "preset", value: "solar" } },
];

function normalizeTranscript(raw) {
  return String(raw || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’\-_]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parse a spoken phrase into a structured Elemental Ninja Studio voice command,
 * or `null` if no recognized command phrase appears in `transcript`.
 *
 * @param {string} transcript
 * @returns {{ type: string, value?: string } | null}
 */
export function parseVoiceCommand(transcript) {
  const normalized = normalizeTranscript(transcript);
  if (!normalized) return null;

  for (let i = 0; i < VOICE_COMMAND_RULES.length; i++) {
    const rule = VOICE_COMMAND_RULES[i];
    for (let j = 0; j < rule.phrases.length; j++) {
      if (normalized.includes(rule.phrases[j])) {
        return rule.command.value !== undefined
          ? { type: rule.command.type, value: rule.command.value }
          : { type: rule.command.type };
      }
    }
  }
  return null;
}

function getAudioContextCtor() {
  if (typeof window !== "undefined") {
    return window.AudioContext || window.webkitAudioContext || null;
  }
  if (typeof globalThis !== "undefined") {
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  }
  return null;
}

function getSpeechRecognitionCtor() {
  if (typeof window !== "undefined") {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }
  if (typeof globalThis !== "undefined") {
    return globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
  }
  return null;
}

/**
 * Create the local Mic Shout Power-Up + Hands-Free Voice Commands engine.
 */
export function createVoiceEngine() {
  // Mic boost state (Web Audio AnalyserNode)
  let micEnabled = false;
  let micStream = null;
  let audioCtx = null;
  let micSource = null;
  let analyser = null;
  let timeDomainData = null;
  let smoothedLevel = 0;
  let smoothedBoost = 0;
  let lastMicError = null;

  // Speech recognition state (Web Speech API)
  let voiceEnabled = false;
  let recognition = null;
  let restartTimer = null;
  let onCommandCb = null;
  let onStatusCb = null;
  const lastCommandAt = new Map();

  function isMicSupported() {
    const hasMedia =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
    return hasMedia && Boolean(getAudioContextCtor());
  }

  function isMicEnabled() {
    return micEnabled;
  }

  function isVoiceSupported() {
    return Boolean(getSpeechRecognitionCtor());
  }

  function isVoiceEnabled() {
    return voiceEnabled;
  }

  async function enableMicBoost() {
    if (micEnabled) return true;
    lastMicError = null;

    if (!isMicSupported()) {
      lastMicError = new Error("MIC_UNSUPPORTED");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = getAudioContextCtor();
      const ctx = new AudioCtx();
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const node = ctx.createAnalyser();
      node.fftSize = 512;
      node.smoothingTimeConstant = 0.65;

      // Connect ONLY to analyser (never to destination -> zero feedback, zero recording)
      source.connect(node);

      micStream = stream;
      audioCtx = ctx;
      micSource = source;
      analyser = node;
      timeDomainData = new Uint8Array(node.fftSize);
      smoothedLevel = 0;
      smoothedBoost = 0;
      micEnabled = true;
      return true;
    } catch (err) {
      lastMicError = err;
      disableMicBoost();
      return false;
    }
  }

  function disableMicBoost() {
    micEnabled = false;
    smoothedLevel = 0;
    smoothedBoost = 0;

    if (micSource) {
      try {
        micSource.disconnect();
      } catch {
        // ignore disconnect errors
      }
      micSource = null;
    }

    if (analyser) {
      try {
        analyser.disconnect();
      } catch {
        // ignore disconnect errors
      }
      analyser = null;
    }

    if (micStream) {
      try {
        const tracks = typeof micStream.getTracks === "function" ? micStream.getTracks() : [];
        for (const track of tracks) {
          if (track && typeof track.stop === "function") track.stop();
        }
      } catch {
        // ignore track cleanup errors
      }
      micStream = null;
    }

    if (audioCtx) {
      const toClose = audioCtx;
      audioCtx = null;
      try {
        if (toClose.state !== "closed" && typeof toClose.close === "function") {
          Promise.resolve(toClose.close()).catch(() => {});
        }
      } catch {
        // ignore close errors
      }
    }

    timeDomainData = null;
  }

  function sample(rawDt = 0.016) {
    const dt = clamp(Number(rawDt) || 0.016, 0.001, 0.05);

    if (!micEnabled || !analyser || !timeDomainData) {
      smoothedLevel = lerp(smoothedLevel, 0, smoothFactor(10, dt));
      smoothedBoost = lerp(smoothedBoost, 0, smoothFactor(10, dt));
      if (smoothedLevel < 0.002) smoothedLevel = 0;
      if (smoothedBoost < 0.002) smoothedBoost = 0;
      return {
        level: smoothedLevel,
        boost: smoothedBoost,
        isShouting: false,
      };
    }

    try {
      analyser.getByteTimeDomainData(timeDomainData);
    } catch {
      return { level: smoothedLevel, boost: smoothedBoost, isShouting: false };
    }

    let sumSq = 0;
    const len = timeDomainData.length;
    for (let i = 0; i < len; i++) {
      const centered = (timeDomainData[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, len));
    // Map typical mic RMS (~0.02 quiet room, ~0.08 speech, ~0.22+ shout) into crisp 0..1 range
    const rawLevel = clamp(rms * 3.4, 0, 1);

    const levelSpeed = rawLevel > smoothedLevel ? 18 : 7.5;
    smoothedLevel = lerp(smoothedLevel, rawLevel, smoothFactor(levelSpeed, dt));

    const targetBoost =
      smoothedLevel > NOISE_FLOOR
        ? clamp((smoothedLevel - NOISE_FLOOR) / (0.84 - NOISE_FLOOR), 0, 1)
        : 0;
    const boostSpeed = targetBoost > smoothedBoost ? 16 : 6.2;
    smoothedBoost = lerp(smoothedBoost, targetBoost, smoothFactor(boostSpeed, dt));

    if (smoothedLevel < 0.003) smoothedLevel = 0;
    if (smoothedBoost < 0.003) smoothedBoost = 0;

    return {
      level: smoothedLevel,
      boost: smoothedBoost,
      isShouting: smoothedLevel > SHOUT_THRESHOLD,
    };
  }

  function emitStatus(payload) {
    if (typeof onStatusCb === "function") {
      try {
        onStatusCb(payload);
      } catch {
        // never break recognition loop on UI callback error
      }
    }
  }

  function handleTranscript(transcript) {
    const cmd = parseVoiceCommand(transcript);
    if (!cmd) return false;

    const now = Date.now();
    const key = `${cmd.type}:${cmd.value ?? ""}`;
    const prevTs = lastCommandAt.get(key) || 0;
    if (now - prevTs < COMMAND_COOLDOWN_MS) {
      return false;
    }
    lastCommandAt.set(key, now);

    if (typeof onCommandCb === "function") {
      try {
        onCommandCb(cmd, transcript);
      } catch {
        // isolate command handler errors
      }
    }
    emitStatus({
      state: "command",
      command: cmd,
      transcript: String(transcript || "").trim(),
    });
    return true;
  }

  function clearRestartTimer() {
    if (restartTimer !== null) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  }

  function scheduleRestart(delayMs = 260) {
    clearRestartTimer();
    if (!voiceEnabled || !recognition) return;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (!voiceEnabled || !recognition) return;
      try {
        recognition.start();
      } catch {
        // Ignore InvalidStateError if already running
      }
    }, delayMs);
  }

  function enableVoiceCommands(onCommand, onStatus) {
    onCommandCb = typeof onCommand === "function" ? onCommand : null;
    onStatusCb = typeof onStatus === "function" ? onStatus : null;

    if (!isVoiceSupported()) {
      voiceEnabled = false;
      emitStatus({
        state: "unsupported",
        message: "Web Speech API is not supported in this browser.",
      });
      return false;
    }

    if (voiceEnabled && recognition) {
      emitStatus({ state: "listening", message: "Voice commands active" });
      return true;
    }

    const SpeechRec = getSpeechRecognitionCtor();
    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.maxAlternatives = 2;

      rec.onstart = () => {
        emitStatus({ state: "listening", message: "Listening for jutsu commands…" });
      };

      rec.onresult = (event) => {
        if (!voiceEnabled || !event || !event.results) return;
        const startIdx = typeof event.resultIndex === "number" ? event.resultIndex : 0;
        for (let i = startIdx; i < event.results.length; i++) {
          const result = event.results[i];
          if (!result) continue;
          const altCount = Math.min(result.length || 0, 2);
          for (let a = 0; a < altCount; a++) {
            const alt = result[a];
            if (alt && alt.transcript) {
              if (handleTranscript(alt.transcript)) {
                break;
              }
            }
          }
        }
      };

      rec.onerror = (event) => {
        const errCode = event && event.error ? event.error : "unknown";
        if (
          errCode === "not-allowed" ||
          errCode === "service-not-allowed" ||
          errCode === "audio-capture"
        ) {
          voiceEnabled = false;
          clearRestartTimer();
          emitStatus({
            state: "error",
            error: errCode,
            message:
              errCode === "audio-capture"
                ? "No microphone detected for voice commands."
                : "Microphone permission was blocked for voice commands.",
          });
        } else if (errCode !== "no-speech" && errCode !== "aborted") {
          emitStatus({
            state: "warning",
            error: errCode,
            message: `Voice recognition notice: ${errCode}`,
          });
        }
      };

      rec.onend = () => {
        if (voiceEnabled) {
          scheduleRestart(260);
        } else {
          emitStatus({ state: "stopped", message: "Voice commands off" });
        }
      };

      recognition = rec;
      voiceEnabled = true;
      rec.start();
      return true;
    } catch (err) {
      voiceEnabled = false;
      recognition = null;
      emitStatus({
        state: "error",
        error: err?.name || "START_FAILED",
        message: err?.message || "Could not start voice commands.",
      });
      return false;
    }
  }

  function disableVoiceCommands() {
    const wasEnabled = voiceEnabled;
    voiceEnabled = false;
    clearRestartTimer();

    if (recognition) {
      const rec = recognition;
      recognition = null;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        if (typeof rec.abort === "function") rec.abort();
        else if (typeof rec.stop === "function") rec.stop();
      } catch {
        // ignore stop errors
      }
    }

    if (wasEnabled) {
      emitStatus({ state: "stopped", message: "Voice commands off" });
    }
  }

  function getLastMicError() {
    return lastMicError;
  }

  function dispose() {
    disableMicBoost();
    disableVoiceCommands();
    lastCommandAt.clear();
    onCommandCb = null;
    onStatusCb = null;
  }

  return {
    enableMicBoost,
    disableMicBoost,
    sample,
    isMicEnabled,
    isMicSupported,
    getLastMicError,
    enableVoiceCommands,
    disableVoiceCommands,
    isVoiceEnabled,
    isVoiceSupported,
    parseVoiceCommand,
    dispose,
  };
}
