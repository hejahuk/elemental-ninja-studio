# Contributing to Elemental Ninja Studio

Thanks for your interest in contributing! Elemental Ninja Studio is intentionally built with **plain browser-native ES modules**, **HTML5 Canvas 2D**, and **zero build steps or npm runtime dependencies** so anyone can hack on it directly and test immediately.

## Architecture Overview (`src/` & `src/effects/` Registry)

Elemental Ninja Studio separates gesture/face/torso recognition, gameplay/voice/photo-booth systems, and Canvas 2D VFX rendering cleanly:

- **Core Tracking & Studio Systems (`src/`)**:
  - `src/config.js` — MediaPipe CDN URLs, themes, Custom Element Builder presets, Aura & Arcade modes, landmark indices, and quality presets
  - `src/gestures.js`, `src/hands.js`, `src/face.js` — 2-hand gesture + pinch + open-palm flick classification, smoothed iris/blink/mouth/torso estimation, 2-hand fusions, and jutsu banner chains
  - `src/arcade.js` — Target Practice, Kunai Deflection, Armored Boulders & Hand-Seal Speed Challenge engine
  - `src/voice.js` — Local Web Audio Mic Shout Power-Up analyser & Web Speech API voice command dispatcher
  - `src/mangaBooth.js` — 3-Panel Manga Strip Photo Booth sequencer & 900×1880 comic poster renderer
  - `src/storage.js` — Safe `localStorage` settings & saved custom presets persistence + shareable preset query codecs
  - `src/ui.js` & `src/main.js` — Responsive desktop/mobile UI controller, shared composite renderer, and clamped-dt animation loop
- **Per-hand element modules (`src/effects/`)** (instantiated independently per hand slot):
  - `src/effects/fire.js` (`fire` — 1-finger Fireball)
  - `src/effects/water.js` (`water` — 2-finger Water Bridge)
  - `src/effects/lightning.js` (`lightning` — 3-finger Chidori Lightning)
  - `src/effects/wind.js` (`wind` — 4-finger Wind Vortex)
  - `src/effects/rasengan.js` (`rasengan` — Cupped-hand Rasengan & Odama expansion)
  - `src/effects/fist.js` (`fist` — Closed-fist Chakra Aura & Shockwave Punch)
- **Global / Face / Combo / Cinematic VFX modules (`src/effects/`)**:
  - `src/effects/themeUtils.js` — Cached hue-shift & Custom Element Builder theme transformation helpers (`applyBuilderToTheme`)
  - `src/effects/eye.js` (`eye` — 7 Dojutsu styles, Dual-Eye Sync, Byakugan veins, Amaterasu blink & Mangekyō hold timer)
  - `src/effects/tsukuyomi.js` (`tsukuyomi` — Tsukuyomi World Blood Moon backdrop & flapping silhouetted crows)
  - `src/effects/impact.js` (`impact` — Sakuga Impact Frames & radial Manga Speed Lines)
  - `src/effects/aura.js` (`aura` — Torso-anchored Susanoo Ribcage & Tailed-Beast Chakra Cloak)
  - `src/effects/afterimage.js` (`afterimage` — Body Flicker / Shunshin 5-frame offscreen mirage trail)
  - `src/effects/calligraphy.js` (`calligraphy` — Pinch-to-Draw neon air runes & ignite/shatter embers)
  - `src/effects/steam.js`, `src/effects/combos.js`, `src/effects/projectiles.js`, `src/effects/fireBreath.js`

---

## Adding a New Gesture & Per-Hand Visual Effect

Want to add a new technique—such as **Earth Barrier** (`earth`) or **Shadow Tendrils** (`shadow`)? Only a few focused files need changes:

### 1. Create Your Effect Module in `src/effects/`

Add a new file such as `src/effects/earth.js` and export a factory function (e.g., `createEarthInstance()`). Every effect should accept an optional `theme` palette (which also carries `theme._builder` from the Custom Element Builder) and optional `meta.voiceBoost` (`0..1`) / `meta.builder` so custom sliders and Mic Shout Power-Up scale your effect seamlessly:

```js
import { clamp, randRange } from "../math.js";

export function createEarthInstance() {
  const shards = [];

  return {
    update(dt, time, slot, intensity, qualityPreset, meta) {
      const safeDt = Math.min(dt, 0.05);
      const voiceBoost = meta?.voiceBoost || 0;
      const builder = meta?.builder || { glowScale: 1, densityScale: 1, swirlScale: 1, gravityScale: 1 };
      // Spawn / update particles respecting qualityPreset caps, builder multipliers, and voiceBoost
      // Keep arrays bounded so FPS stays smooth on desktop and mobile devices
    },

    draw(ctx, time, slot, intensity, qualityPreset, theme) {
      if (intensity <= 0.01) return;
      ctx.save();
      // Draw crisp Canvas 2D VFX using theme palette fallback and theme?._builder?.glowScale
      ctx.restore();
    },

    hasLiveVisuals(intensity) {
      return intensity > 0.01 || shards.length > 0;
    },

    reset() {
      shards.length = 0;
    },
  };
}
```

### 2. Register the Effect in `src/effects/index.js`

Import your factory in `src/effects/index.js` and register it in `EFFECTS` (or via `registerEffect`):

```js
import { createEarthInstance } from "./earth.js";

registerEffect("earth", {
  id: "earth",
  label: "Earth",
  createInstance: createEarthInstance,
});
```

### 3. Map the Gesture & Theme Palette in `src/config.js` and `src/gestures.js`

1. **`src/config.js`**:
   - Add your gesture-to-effect entry in `GESTURE_TO_EFFECT`.
   - *(Optional)* Add a color palette key under each preset in `CHAKRA_THEMES` (`classic`, `amaterasu`, `cyber`, `golden`, `crimson`).
2. **`src/gestures.js`**: Inside `classifyHandGesture`, detect the landmark pattern without colliding with existing gestures (`one_finger`, `two_fingers`, `three_fingers`, `four_fingers`, `cupped_hand`, `closed_fist`, `eye_cover`, and pinch calligraphy) and return your new gesture key.
3. *(Optional)* **`src/audio.js`, `src/ui.js`, `styles/main.css`, `index.html`**: Add a continuous or one-shot Web Audio synth layer, a status dot color in `styles/main.css`, a label in `src/ui.js`, and a gesture legend entry in `index.html`.

---

## Adding a New Chakra Color Theme or Builder Preset

- **Chakra Color Theme**: Add a new palette entry to `CHAKRA_THEMES` in `src/config.js`, allow its key in `src/storage.js`, and add a segmented button inside `#settings-drawer` in `index.html`.
- **Custom Element Builder Preset**: Add an entry to `BUILDER_PRESETS` in `src/config.js` (with `hueShift`, `glowScale`, `densityScale`, `swirlScale`, `gravityScale`) and add a `.builder-preset-btn` chip in `index.html`. `encodePresetToQuery` / `decodePresetFromQuery` in `src/storage.js` will automatically support share links for it!

---

## Guidelines & Verification

- **No bundler required**: Use standard browser ES module imports with explicit relative `.js` extensions (e.g., `import { clamp } from "../math.js";`).
- **Frame-rate safety**: Always clamp delta time (`dt <= 0.05`) and enforce strict particle caps scaled by the active quality preset (`low`, `medium`, `high`).
- **Privacy by default**: Audio (`soundEnabled`), Mic Boost (`micBoostEnabled`), and Voice Commands (`voiceCommandsEnabled`) must always default to `false` on page load.
- **Formatting**: Follow `.editorconfig` (UTF-8, LF line endings, 2-space indentation).
- **Syntax check**: Run the built-in Node syntax checker (recursively validates every `.js` file in `src/` and `src/effects/`) before opening a PR:
  ```bash
  npm run check
  ```
- **Local testing**: Serve the project over HTTP (never `file://`) and test desktop, mobile (`390×844`), and live webcam:
  ```bash
  python3 -m http.server 8000
  ```
  Then open `http://localhost:8000`.
