/**
 * ============================================================================
 * PROCEDURAL WEB AUDIO SYNTHESIZER (ZERO EXTERNAL AUDIO FILES)
 * ----------------------------------------------------------------------------
 * Synthesizes all elemental sound effects in real time using Web Audio API:
 * - Fire: warm bandpass crackle + gentle rumble
 * - Water: soft shimmering resonant bandpass rush
 * - Rasengan / Giant Odama Rasengan: swirling harmonic air-hum + wind rush
 * - Eye Activation: sharp high-to-low resonant anime chime
 * - Steam Burst: brief high-frequency hiss when Fire + Water collide
 *
 * Lazily unlocks on user gesture when Sound is enabled, using smooth
 * exponential/target gain ramps so transitions have zero clicks or pops.
 * ============================================================================
 */

import { clamp } from "./math.js";

export function createSoundEngine() {
  let ac = null;
  let enabled = false;
  let initialized = false;
  let noiseBuffer = null;

  // Continuous voice nodes
  let masterGain = null;
  let fireGain = null;
  let waterGain = null;
  let waterFilter = null;
  let rasenganGain = null;
  let rasenganOsc1 = null;
  let rasenganOsc2 = null;
  let rasenganFilter = null;
  let lastEyeChimeTime = -10;
  let lastSteamHissTime = -10;

  function createNoiseBuffer(audioCtx) {
    const length = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function initGraph() {
    if (initialized) return;
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ac = new AudioCtx();
    noiseBuffer = createNoiseBuffer(ac);

    masterGain = ac.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ac.destination);

    // --- Fire voice: warm bandpass crackle + gentle low rumble ---
    const fireNoise = ac.createBufferSource();
    fireNoise.buffer = noiseBuffer;
    fireNoise.loop = true;

    const fireBP = ac.createBiquadFilter();
    fireBP.type = "bandpass";
    fireBP.frequency.value = 420;
    fireBP.Q.value = 0.9;

    const fireCrackleNoise = ac.createBufferSource();
    fireCrackleNoise.buffer = noiseBuffer;
    fireCrackleNoise.loop = true;

    const fireHP = ac.createBiquadFilter();
    fireHP.type = "highpass";
    fireHP.frequency.value = 2600;

    const fireCrackleGain = ac.createGain();
    fireCrackleGain.gain.value = 0.22;

    fireGain = ac.createGain();
    fireGain.gain.value = 0.0001;

    fireNoise.connect(fireBP).connect(fireGain);
    fireCrackleNoise.connect(fireHP).connect(fireCrackleGain).connect(fireGain);
    fireGain.connect(masterGain);
    fireNoise.start();
    fireCrackleNoise.start();

    // --- Water voice: soft shimmering resonant bandpass rush ---
    const waterNoise = ac.createBufferSource();
    waterNoise.buffer = noiseBuffer;
    waterNoise.loop = true;

    waterFilter = ac.createBiquadFilter();
    waterFilter.type = "bandpass";
    waterFilter.frequency.value = 820;
    waterFilter.Q.value = 2.6;

    waterGain = ac.createGain();
    waterGain.gain.value = 0.0001;

    waterNoise.connect(waterFilter).connect(waterGain).connect(masterGain);
    waterNoise.start();

    // --- Rasengan voice: swirling air-hum harmonics + wind rush ---
    rasenganOsc1 = ac.createOscillator();
    rasenganOsc1.type = "triangle";
    rasenganOsc1.frequency.value = 185;

    rasenganOsc2 = ac.createOscillator();
    rasenganOsc2.type = "sawtooth";
    rasenganOsc2.frequency.value = 372;

    const rasenganNoise = ac.createBufferSource();
    rasenganNoise.buffer = noiseBuffer;
    rasenganNoise.loop = true;

    rasenganFilter = ac.createBiquadFilter();
    rasenganFilter.type = "bandpass";
    rasenganFilter.frequency.value = 720;
    rasenganFilter.Q.value = 3.2;

    const oscMix = ac.createGain();
    oscMix.gain.value = 0.16;

    const windMix = ac.createGain();
    windMix.gain.value = 0.45;

    rasenganGain = ac.createGain();
    rasenganGain.gain.value = 0.0001;

    rasenganOsc1.connect(oscMix).connect(rasenganFilter);
    rasenganOsc2.connect(oscMix);
    rasenganNoise.connect(windMix).connect(rasenganFilter);
    rasenganFilter.connect(rasenganGain).connect(masterGain);

    rasenganOsc1.start();
    rasenganOsc2.start();
    rasenganNoise.start();

    initialized = true;
  }

  return {
    async setEnabled(next) {
      enabled = Boolean(next);
      if (enabled) {
        initGraph();
        if (ac && ac.state === "suspended") {
          try {
            await ac.resume();
          } catch (e) {
            console.warn("AudioContext resume blocked:", e);
          }
        }
        if (ac && masterGain) {
          masterGain.gain.setTargetAtTime(0.42, ac.currentTime, 0.06);
        }
      } else if (ac && masterGain) {
        masterGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05);
      }
    },

    isEnabled() {
      return enabled;
    },

    /**
     * Smoothly updates continuous elemental audio loops based on active VFX intensities.
     * @param {number} time Elapsed app time in seconds
     * @param {{ fire?: number, water?: number, rasengan?: number, odama?: number }} levels
     */
    updateContinuous(time, levels) {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;

      // Fire crackle modulation
      const fLvl = clamp(levels.fire || 0, 0, 1);
      const fTarget = fLvl > 0.02 ? 0.18 * fLvl * (0.85 + 0.15 * Math.sin(time * 23)) : 0.0001;
      fireGain.gain.setTargetAtTime(fTarget, now, 0.07);

      // Water gentle wave sweep
      const wLvl = clamp(levels.water || 0, 0, 1);
      const wTarget = wLvl > 0.02 ? 0.16 * wLvl : 0.0001;
      waterGain.gain.setTargetAtTime(wTarget, now, 0.08);
      waterFilter.frequency.setTargetAtTime(740 + Math.sin(time * 4.5) * 210, now, 0.08);

      // Rasengan harmonic air-hum (raises pitch and power in Giant Odama mode!)
      const rLvl = clamp(levels.rasengan || 0, 0, 1);
      const odama = clamp(levels.odama || 0, 0, 1);
      const rTarget = rLvl > 0.02 ? (0.18 + odama * 0.11) * rLvl : 0.0001;
      rasenganGain.gain.setTargetAtTime(rTarget, now, 0.07);
      const baseFreq = 185 + odama * 68 + Math.sin(time * 9.5) * 10;
      rasenganOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
      rasenganOsc2.frequency.setTargetAtTime(baseFreq * 2.015, now, 0.06);
      rasenganFilter.frequency.setTargetAtTime(
        680 + odama * 460 + Math.sin(time * 6.5) * 140,
        now,
        0.06
      );
    },

    /** Iconic sharp high-to-low resonant eye-activation chime (Sharingan / Rinnegan). */
    playEyeActivate() {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;
      if (now - lastEyeChimeTime < 0.45) return;
      lastEyeChimeTime = now;

      const oscA = ac.createOscillator();
      const oscB = ac.createOscillator();
      const sub = ac.createOscillator();
      const env = ac.createGain();
      const subEnv = ac.createGain();

      oscA.type = "sine";
      oscB.type = "triangle";
      sub.type = "sine";

      oscA.frequency.setValueAtTime(1640, now);
      oscA.frequency.exponentialRampToValueAtTime(340, now + 0.42);
      oscB.frequency.setValueAtTime(2460, now);
      oscB.frequency.exponentialRampToValueAtTime(510, now + 0.38);

      sub.frequency.setValueAtTime(150, now);
      sub.frequency.exponentialRampToValueAtTime(58, now + 0.36);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.24, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(0.22, now + 0.03);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      oscA.connect(env);
      oscB.connect(env);
      env.connect(masterGain);
      sub.connect(subEnv).connect(masterGain);

      oscA.start(now);
      oscB.start(now);
      sub.start(now);
      oscA.stop(now + 0.6);
      oscB.stop(now + 0.6);
      sub.stop(now + 0.46);
    },

    /** Brief soft steam hiss burst when Fire and Water collide. */
    playSteamHiss() {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;
      if (now - lastSteamHissTime < 0.7) return;
      lastSteamHissTime = now;

      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2400, now);
      filter.frequency.exponentialRampToValueAtTime(980, now + 0.55);
      filter.Q.value = 1.4;

      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.22, now + 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      src.connect(filter).connect(env).connect(masterGain);
      src.start(now);
      src.stop(now + 0.65);
    },

    /** Safely shuts down the AudioContext if the studio is torn down. */
    dispose() {
      enabled = false;
      if (ac) {
        ac.close().catch(() => {});
        ac = null;
        initialized = false;
      }
    },
  };
}
