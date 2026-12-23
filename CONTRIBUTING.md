# Contributing to Elemental Ninja Studio

Thanks for your interest in contributing! Elemental Ninja Studio is intentionally built with **plain browser-native ES modules**, **HTML5 Canvas 2D**, and **zero build steps or npm runtime dependencies** so anyone can hack on it directly and test immediately.

## Adding a New Gesture & Visual Effect

Want to add a new technique—such as **3-Finger Lightning** (`lightning`) or **4-Finger Wind** (`wind`)? The architecture separates gesture recognition from VFX rendering so you only need to touch a few focused files:

### 1. Create Your Effect Module in `src/effects/`

Add a new file such as `src/effects/lightning.js` (or `src/effects/wind.js`) and export a factory function (e.g., `createLightningInstance()`):

```js
import { clamp, randRange } from "../math.js";

export function createLightningInstance() {
  const bolts = [];

  return {
    update(dt, anchor, active, qualityPreset, velocity) {
      const safeDt = Math.min(dt, 0.05);
      // Spawn / update particles respecting qualityPreset caps
      // Keep arrays bounded so FPS stays smooth on all devices
    },

    draw(ctx, anchor, alpha) {
      if (alpha <= 0.01) return;
      ctx.save();
      // Draw crisp Canvas 2D VFX around anchor (x, y, scale, dirX, dirY)
      ctx.restore();
    },

    reset() {
      bolts.length = 0;
    },
  };
}
```

### 2. Register the Effect in `src/effects/index.js`

Import your factory in `src/effects/index.js` and add it to the `EFFECTS` registry (or call `registerEffect("lightning", createLightningInstance)`):

```js
import { createLightningInstance } from "./lightning.js";

// Inside EFFECTS (or via registerEffect):
registerEffect("lightning", createLightningInstance);
```

### 3. Map the Gesture in `src/config.js` and `src/gestures.js`

1. **`src/config.js`**: Add your gesture-to-effect mapping inside `GESTURE_TO_EFFECT`, for example:
   ```js
   three_fingers: "lightning",
   // or four_fingers: "wind",
   ```
2. **`src/gestures.js`**: Inside `classifyHandGesture`, detect the finger extension pattern (for example, index + middle + ring extended with pinky curled for 3-finger Lightning, or all four non-thumb fingers extended with thumb tucked for 4-finger Wind) and return your new gesture key (`"three_fingers"` / `"four_fingers"`).
3. *(Optional)* **`src/audio.js` & `src/ui.js`**: Add a synthesized Web Audio voice for the new element, a badge color dot in `styles/main.css`, and a gesture hint in `index.html`.

## Guidelines & Verification

- **No bundler required**: Use standard browser ES module imports with explicit relative `.js` extensions (e.g., `import { clamp } from "../math.js";`).
- **Frame-rate safety**: Always clamp delta time (`dt <= 0.05`) and enforce strict particle caps scaled by the active quality preset (`low`, `medium`, `high`).
- **Formatting**: Follow `.editorconfig` (UTF-8, LF line endings, 2-space indentation).
- **Syntax check**: Run the built-in Node syntax checker before opening a PR:
  ```bash
  npm run check
  ```
- **Local testing**: Serve the project over HTTP (never `file://`) and test both webcam tracking and Demo Mode:
  ```bash
  python3 -m http.server 8000
  ```
  Then open `http://localhost:8000` (or `http://localhost:8000/?demo=showcase`).
