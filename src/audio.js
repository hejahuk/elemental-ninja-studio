/**
 * ============================================================================
 * PROCEDURAL WEB AUDIO SYNTHESIZER (ZERO EXTERNAL AUDIO FILES)
 * ----------------------------------------------------------------------------
 * Synthesizes all elemental sound effects in real time using Web Audio API:
 * - Continuous layers:
 *     * Fire: warm bandpass crackle + gentle rumble
 *     * Water: soft shimmering resonant bandpass rush
 *     * Rasengan / Giant Odama Rasengan: swirling harmonic air-hum + wind rush
 *     * Lightning (Chidori): high-frequency crackling electric arc + buzz
 *     * Wind Vortex: airy sweeping bandpass whistle/whoosh
 *     * Chakra Fist: deep resonant low chakra hum
 *     * Fire Breath (Katon): deep roaring directional flame
 *     * Fusion Hum: resonant dual-harmonic elemental fusion aura
 * - One-shot SFX:
 *     * Eye Activation chime (`playEyeActivate`)
 *     * Steam Burst hiss (`playSteamHiss`)
 *     * Shockwave Punch impact (`playShockwavePunch`)
 *     * Swipe-to-Launch projectile (`playProjectileLaunch`)
 *     * Shadow Clone POOF (`playShadowClonePoof`)
 *     * Amaterasu ignition (`playAmaterasuIgnite`)
 *     * Pose Timer countdown beep (`playCountdownBeep`)
 * - Recording tap:
 *     * `getRecordingStream()` routes `masterGain` to a `MediaStreamDestination`
 *       so `src/recorder.js` can record live synth audio into `.webm` videos.
 * ============================================================================
 */

import { clamp } from "./math.js";

export function createSoundEngine() {
  let ac = null;
  let enabled = false;
  let initialized = false;
  let noiseBuffer = null;
  let recordDest = null;

  // Continuous voice nodes
  let masterGain = null;
  let fireGain = null;
  let waterGain = null;
  let waterFilter = null;
  let rasenganGain = null;
  let rasenganOsc1 = null;
  let rasenganOsc2 = null;
  let rasenganFilter = null;

  // New v2 continuous voice nodes
  let lightningGain = null;
  let lightningFilter = null;
  let lightningOsc = null;
  let windGain = null;
  let windFilter = null;
  let fistGain = null;
  let fistOsc = null;
  let fireBreathGain = null;
  let fireBreathFilter = null;
  let fusionGain = null;
  let fusionOsc1 = null;
  let fusionOsc2 = null;

  // Cooldown timestamps
  let lastEyeChimeTime = -10;
  let lastSteamHissTime = -10;
  let lastPunchTime = -10;
  let lastLaunchTime = -10;
  let lastPoofTime = -10;
  let lastAmaterasuTime = -10;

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

    // Optional MediaStreamDestination for WebM video recording (parallel tap, zero impact on playback)
    if (typeof ac.createMediaStreamDestination === "function") {
      try {
        recordDest = ac.createMediaStreamDestination();
        masterGain.connect(recordDest);
      } catch {
        recordDest = null;
      }
    }

    // --- 1. Fire voice: warm bandpass crackle + gentle low rumble ---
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

    // --- 2. Water voice: soft shimmering resonant bandpass rush ---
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

    // --- 3. Rasengan voice: swirling air-hum harmonics + wind rush ---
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

    // --- 4. Lightning (Chidori) voice: high-freq crackle + electric arc chirp ---
    const lightningNoise = ac.createBufferSource();
    lightningNoise.buffer = noiseBuffer;
    lightningNoise.loop = true;

    lightningFilter = ac.createBiquadFilter();
    lightningFilter.type = "bandpass";
    lightningFilter.frequency.value = 3200;
    lightningFilter.Q.value = 3.6;

    lightningOsc = ac.createOscillator();
    lightningOsc.type = "sawtooth";
    lightningOsc.frequency.value = 165;

    const lightningOscHP = ac.createBiquadFilter();
    lightningOscHP.type = "bandpass";
    lightningOscHP.frequency.value = 1950;
    lightningOscHP.Q.value = 2.4;

    const lightningOscMix = ac.createGain();
    lightningOscMix.gain.value = 0.25;

    lightningGain = ac.createGain();
    lightningGain.gain.value = 0.0001;

    lightningNoise.connect(lightningFilter).connect(lightningGain);
    lightningOsc.connect(lightningOscHP).connect(lightningOscMix).connect(lightningGain);
    lightningGain.connect(masterGain);
    lightningNoise.start();
    lightningOsc.start();

    // --- 5. Wind Vortex voice: airy sweeping bandpass whistle/whoosh ---
    const windNoise = ac.createBufferSource();
    windNoise.buffer = noiseBuffer;
    windNoise.loop = true;

    windFilter = ac.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 780;
    windFilter.Q.value = 4.2;

    windGain = ac.createGain();
    windGain.gain.value = 0.0001;

    windNoise.connect(windFilter).connect(windGain).connect(masterGain);
    windNoise.start();

    // --- 6. Chakra Fist voice: low resonant chakra hum ---
    fistOsc = ac.createOscillator();
    fistOsc.type = "sine";
    fistOsc.frequency.value = 74;

    const fistOsc2 = ac.createOscillator();
    fistOsc2.type = "triangle";
    fistOsc2.frequency.value = 148;

    const fistLP = ac.createBiquadFilter();
    fistLP.type = "lowpass";
    fistLP.frequency.value = 260;

    const fistSubMix = ac.createGain();
    fistSubMix.gain.value = 0.35;

    fistGain = ac.createGain();
    fistGain.gain.value = 0.0001;

    fistOsc.connect(fistLP);
    fistOsc2.connect(fistSubMix).connect(fistLP);
    fistLP.connect(fistGain).connect(masterGain);
    fistOsc.start();
    fistOsc2.start();

    // --- 7. Fire Breath (Katon) voice: deep roaring directional flame ---
    const fbNoise = ac.createBufferSource();
    fbNoise.buffer = noiseBuffer;
    fbNoise.loop = true;

    fireBreathFilter = ac.createBiquadFilter();
    fireBreathFilter.type = "lowpass";
    fireBreathFilter.frequency.value = 540;
    fireBreathFilter.Q.value = 1.2;

    fireBreathGain = ac.createGain();
    fireBreathGain.gain.value = 0.0001;

    fbNoise.connect(fireBreathFilter).connect(fireBreathGain).connect(masterGain);
    fbNoise.start();

    // --- 8. Elemental Fusion voice: resonant dual-harmonic power hum ---
    fusionOsc1 = ac.createOscillator();
    fusionOsc1.type = "sine";
    fusionOsc1.frequency.value = 112;

    fusionOsc2 = ac.createOscillator();
    fusionOsc2.type = "triangle";
    fusionOsc2.frequency.value = 168.5;

    const fusionLP = ac.createBiquadFilter();
    fusionLP.type = "lowpass";
    fusionLP.frequency.value = 620;

    fusionGain = ac.createGain();
    fusionGain.gain.value = 0.0001;

    fusionOsc1.connect(fusionLP);
    fusionOsc2.connect(fusionLP);
    fusionLP.connect(fusionGain).connect(masterGain);
    fusionOsc1.start();
    fusionOsc2.start();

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
     * Returns the MediaStream audio tap from masterGain for `src/recorder.js`
     * so `.webm` recordings include live synthesized audio when sound is ON.
     */
    getRecordingStream() {
      if (!initialized && enabled) {
        initGraph();
      }
      return recordDest ? recordDest.stream : null;
    },

    /**
     * Smoothly updates continuous elemental audio loops based on active VFX intensities.
     * @param {number} time Elapsed app time in seconds
     * @param {{
     *   fire?: number,
     *   water?: number,
     *   rasengan?: number,
     *   odama?: number,
     *   lightning?: number,
     *   wind?: number,
     *   fist?: number,
     *   fireBreath?: number,
     *   fusion?: number
     * }} levels
     */
    updateContinuous(time, levels = {}) {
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

      // Lightning (Chidori) erratic high-freq crackle
      const lLvl = clamp(levels.lightning || 0, 0, 1);
      const crackleMod = 0.72 + 0.28 * Math.abs(Math.sin(time * 47.3) * Math.cos(time * 19.7));
      const lTarget = lLvl > 0.02 ? 0.20 * lLvl * crackleMod : 0.0001;
      lightningGain.gain.setTargetAtTime(lTarget, now, 0.04);
      lightningFilter.frequency.setTargetAtTime(2800 + Math.sin(time * 31) * 950, now, 0.04);
      lightningOsc.frequency.setTargetAtTime(150 + Math.sin(time * 27) * 42, now, 0.04);

      // Wind Vortex airy sweeping whistle
      const wiLvl = clamp(levels.wind || 0, 0, 1);
      const wiTarget = wiLvl > 0.02 ? 0.17 * wiLvl : 0.0001;
      windGain.gain.setTargetAtTime(wiTarget, now, 0.08);
      windFilter.frequency.setTargetAtTime(760 + Math.sin(time * 5.2) * 340, now, 0.07);

      // Chakra Fist low resonant hum
      const fiLvl = clamp(levels.fist || 0, 0, 1);
      const fiTarget = fiLvl > 0.02 ? 0.16 * fiLvl : 0.0001;
      fistGain.gain.setTargetAtTime(fiTarget, now, 0.07);
      fistOsc.frequency.setTargetAtTime(74 + Math.sin(time * 8) * 6, now, 0.06);

      // Fire Breath deep roaring flame
      const fbLvl = clamp(levels.fireBreath || 0, 0, 1);
      const fbTarget = fbLvl > 0.02 ? 0.26 * fbLvl * (0.88 + 0.12 * Math.sin(time * 17)) : 0.0001;
      fireBreathGain.gain.setTargetAtTime(fbTarget, now, 0.06);
      fireBreathFilter.frequency.setTargetAtTime(420 + fbLvl * 460 + Math.sin(time * 11) * 90, now, 0.06);

      // Active Elemental Fusion resonant aura
      const fuLvl = clamp(levels.fusion || 0, 0, 1);
      const fuTarget = fuLvl > 0.02 ? 0.15 * fuLvl : 0.0001;
      fusionGain.gain.setTargetAtTime(fuTarget, now, 0.08);
      const fuBase = 112 + Math.sin(time * 4.2) * 14;
      fusionOsc1.frequency.setTargetAtTime(fuBase, now, 0.07);
      fusionOsc2.frequency.setTargetAtTime(fuBase * 1.505, now, 0.07);
    },

    /** Iconic sharp high-to-low resonant eye-activation chime (Sharingan / Rinnegan / Byakugan). */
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

    /** Heavy chakra shockwave punch thump + crisp air-crack impact. */
    playShockwavePunch() {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;
      if (now - lastPunchTime < 0.35) return;
      lastPunchTime = now;

      const sub = ac.createOscillator();
      sub.type = "sine";
      sub.frequency.setValueAtTime(155, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.28);

      const subEnv = ac.createGain();
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(0.42, now + 0.012);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      sub.connect(subEnv).connect(masterGain);
      sub.start(now);
      sub.stop(now + 0.36);

      const crack = ac.createBufferSource();
      crack.buffer = noiseBuffer;

      const bp = ac.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1350, now);
      bp.frequency.exponentialRampToValueAtTime(280, now + 0.18);
      bp.Q.value = 1.1;

      const crackEnv = ac.createGain();
      crackEnv.gain.setValueAtTime(0.0001, now);
      crackEnv.gain.linearRampToValueAtTime(0.28, now + 0.008);
      crackEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      crack.connect(bp).connect(crackEnv).connect(masterGain);
      crack.start(now);
      crack.stop(now + 0.24);
    },

    /** Swipe-to-launch projectile whoosh (`"fire"` or `"rasengan"`). */
    playProjectileLaunch(type = "fire") {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;
      if (now - lastLaunchTime < 0.3) return;
      lastLaunchTime = now;

      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      if (type === "rasengan") {
        filter.frequency.setValueAtTime(520, now);
        filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
        filter.frequency.exponentialRampToValueAtTime(640, now + 0.34);
        filter.Q.value = 3.2;
      } else {
        filter.frequency.setValueAtTime(1850, now);
        filter.frequency.exponentialRampToValueAtTime(340, now + 0.36);
        filter.Q.value = 1.3;
      }

      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      src.connect(filter).connect(env).connect(masterGain);
      src.start(now);
      src.stop(now + 0.4);

      if (type === "rasengan") {
        const osc = ac.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.32);

        const oEnv = ac.createGain();
        oEnv.gain.setValueAtTime(0.0001, now);
        oEnv.gain.linearRampToValueAtTime(0.14, now + 0.02);
        oEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

        osc.connect(oEnv).connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.36);
      }
    },

    /** Iconic anime Shadow Clone smoke-cloud POOF! */
    playShadowClonePoof() {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;
      if (now - lastPoofTime < 0.5) return;
      lastPoofTime = now;

      // Crisp woody pop transient
      const pop = ac.createOscillator();
      pop.type = "triangle";
      pop.frequency.setValueAtTime(380, now);
      pop.frequency.exponentialRampToValueAtTime(115, now + 0.09);

      const popEnv = ac.createGain();
      popEnv.gain.setValueAtTime(0.0001, now);
      popEnv.gain.linearRampToValueAtTime(0.32, now + 0.008);
      popEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      pop.connect(popEnv).connect(masterGain);
      pop.start(now);
      pop.stop(now + 0.14);

      // Billowing smoke burst
      const puff = ac.createBufferSource();
      puff.buffer = noiseBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1500, now);
      filter.frequency.exponentialRampToValueAtTime(360, now + 0.42);
      filter.Q.value = 0.85;

      const puffEnv = ac.createGain();
      puffEnv.gain.setValueAtTime(0.0001, now);
      puffEnv.gain.linearRampToValueAtTime(0.34, now + 0.02);
      puffEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);

      puff.connect(filter).connect(puffEnv).connect(masterGain);
      puff.start(now);
      puff.stop(now + 0.48);
    },

    /** Eerie dark crystalline shimmer + low ignition roar for Amaterasu black flames. */
    playAmaterasuIgnite() {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;
      if (now - lastAmaterasuTime < 0.7) return;
      lastAmaterasuTime = now;

      const shimmer = ac.createOscillator();
      shimmer.type = "sawtooth";
      shimmer.frequency.setValueAtTime(1920, now);
      shimmer.frequency.exponentialRampToValueAtTime(220, now + 0.55);

      const shFilter = ac.createBiquadFilter();
      shFilter.type = "bandpass";
      shFilter.frequency.value = 1100;
      shFilter.Q.value = 4.0;

      const shEnv = ac.createGain();
      shEnv.gain.setValueAtTime(0.0001, now);
      shEnv.gain.linearRampToValueAtTime(0.22, now + 0.025);
      shEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      shimmer.connect(shFilter).connect(shEnv).connect(masterGain);
      shimmer.start(now);
      shimmer.stop(now + 0.65);

      const roar = ac.createBufferSource();
      roar.buffer = noiseBuffer;

      const roarLP = ac.createBiquadFilter();
      roarLP.type = "lowpass";
      roarLP.frequency.setValueAtTime(980, now);
      roarLP.frequency.exponentialRampToValueAtTime(240, now + 0.65);

      const roarEnv = ac.createGain();
      roarEnv.gain.setValueAtTime(0.0001, now);
      roarEnv.gain.linearRampToValueAtTime(0.30, now + 0.04);
      roarEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

      roar.connect(roarLP).connect(roarEnv).connect(masterGain);
      roar.start(now);
      roar.stop(now + 0.75);
    },

    /** Clean pose countdown beep (`isFinal = true` plays a crisp shutter chime). */
    playCountdownBeep(isFinal = false) {
      if (!enabled || !initialized || !ac || ac.state !== "running") return;
      const now = ac.currentTime;

      const osc = ac.createOscillator();
      osc.type = isFinal ? "triangle" : "sine";
      osc.frequency.setValueAtTime(isFinal ? 1046.5 : 659.25, now);
      if (isFinal) {
        osc.frequency.exponentialRampToValueAtTime(1318.5, now + 0.12);
      }

      const env = ac.createGain();
      const dur = isFinal ? 0.24 : 0.13;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(isFinal ? 0.22 : 0.15, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(env).connect(masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    },

    /** Safely shuts down the AudioContext if the studio is torn down. */
    dispose() {
      enabled = false;
      recordDest = null;
      if (ac) {
        ac.close().catch(() => {});
        ac = null;
        initialized = false;
      }
    },
  };
}
