# Contributing to Elemental Ninja Studio

Thanks for your interest in contributing! Elemental Ninja Studio is intentionally built with **plain browser-native ES modules**, **HTML5 Canvas 2D**, and **zero build steps or npm runtime dependencies** so anyone can hack on it directly and test immediately.

## Architecture Overview (`src/effects/` Registry)

Elemental Ninja Studio separates gesture/face recognition from Canvas 2D VFX rendering through `src/effects/index.js`:

- **Per-hand element modules** (instantiated independently per hand slot):
  - `src/effects/fire.js` (`fire` — 1-finger Fireball)
  - `src/effects/water.js` (`water` — 2-finger Water Bridge)
  - `src/effects/lightning.js` (`lightning` — 3-finger Chidori Lightning)
  - `src/effects/wind.js` (`wind` — 4-finger Wind Vortex)
  - `src/effects/rasengan.js` (`rasengan` — Cupped-hand Rasengan & Odama expansion)
  - `src/effects/fist.js` (`fist` — Closed-fist Chakra Aura & Shockwave Punch)
- **Global / Face / Combo modules**:
  - `src/effects/eye.js` (`eye` — 7 Dojutsu styles, Dual-Eye Sync, Byakugan veins, Amaterasu blink)
  - `src/effects/steam.js` (`steam` — Fire + Water Steam Burst & mid-air Steam Explosion)
  - `src/effects/combos.js` (`combos` — Inferno Tornado, Storm Sphere, Frost Mist, Plasma Flare, Shadow Clone POOF)
  - `src/effects/projectiles.js` (`projectiles` — Swipe-to-launch Fireball & Rasengan projectiles)
  - `src/effects/fireBreath.js` (`fireBreath` — Mouth-open Katon Fire Breath)

---

## Adding a New Gesture & Per-Hand Visual Effect

Want to add a new technique—such as **Earth Barrier** (`earth`) or **Shadow Tendrils** (`shadow`)? Only a few focused files need changes:

### 1. Create Your Effect Module in `src/effects/`

Add a new file such as `src/effects/earth.js` and export a factory function (e.g., `createEarthInstance()`). Every effect should accept an optional `theme` palette object (falling back cleanly to Classic colors when `theme` is omitted):

```js
import { clamp, randRange } from "../math.js";

export function createEarthInstance() {
  const shards = [];

  return {
    update(dt, time, slot, intensity, qualityPreset, meta) {
      const safeDt = Math.min(dt, 0.05);
      // Spawn / update particles respecting qualityPreset caps
      // Keep arrays bounded so FPS stays smooth on all devices
    },

    draw(ctx, time, slot, intensity, qualityPreset, theme) {
      if (intensity <= 0.01) return;
      ctx.save();
      // Draw crisp Canvas 2D VFX using theme palette fallback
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
2. **`src/gestures.js`**: Inside `classifyHandGesture`, detect the landmark pattern without colliding with existing gestures (`one_finger`, `two_fingers`, `three_fingers`, `four_fingers`, `cupped_hand`, `closed_fist`, `eye_cover`) and return your new gesture key.
3. *(Optional)* **`src/audio.js`, `src/ui.js`, `styles/main.css`, `index.html`**: Add a continuous or one-shot Web Audio synth layer, a status dot color in `styles/main.css`, a label in `src/ui.js`, and a gesture card/legend entry in `index.html`.

---

## Adding a New Chakra Color Theme

Add a new palette entry to `CHAKRA_THEMES` in `src/config.js`, allow its key in `src/storage.js`, and add a segmented button inside `#settings-drawer` in `index.html`. All theme-aware effects in `src/effects/` will automatically pick up the new colors.

---

## Guidelines & Verification

- **No bundler required**: Use standard browser ES module imports with explicit relative `.js` extensions (e.g., `import { clamp } from "../math.js";`).
- **Frame-rate safety**: Always clamp delta time (`dt <= 0.05`) and enforce strict particle caps scaled by the active quality preset (`low`, `medium`, `high`).
- **Formatting**: Follow `.editorconfig` (UTF-8, LF line endings, 2-space indentation).
- **Syntax check**: Run the built-in Node syntax checker (recursively validates all `.js` files in `src/` and `src/effects/`) before opening a PR:
  ```bash
  npm run check
  ```
- **Local testing**: Serve the project over HTTP (never `file://`) and test both webcam tracking and Demo Mode:
  ```bash
  python3 -m http.server 8000
  ```
  Then open `http://localhost:8000` (or `http://localhost:8000/?demo=showcase`).
