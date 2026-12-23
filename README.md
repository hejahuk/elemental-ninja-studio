# Elemental Ninja Studio

Real-time **dual-hand** and **face/eye webcam tracking** with anime-inspired elemental VFX built with **HTML5 Canvas 2D**, **MediaPipe Tasks Vision (WebAssembly)**, **Web Audio API**, and zero build dependencies.

100% client-side — your webcam video never leaves your browser.

---

## Feature Highlights

- **Dual-Hand Tracking**: Tracks both hands simultaneously (`numHands: 2`) with isolated per-hand smoothing, velocity inertia, scale adaptation, and gesture debouncing so each hand can wield a different element at the same time.
- **Fireball (`1 Finger`)**: Point your index finger (`6 → 8` vector) to ignite a blazing fireball with ambient glow, pulsing core, layered additive flame tongues, drifting embers, and motion inertia trails.
- **Water Bridge (`2 Fingers`)**: Make a peace sign away from your face to form a glossy, rippling water orb that dynamically stretches into a wavy, tapering liquid bridge between your index (`8`) and middle (`12`) fingertips with specular highlights, orbiting droplets, and splash bursts.
- **Cupped-Hand Rasengan (`Cupped Palm`)**: Cup your palm like holding a sphere to conjure a 3D swirling chakra orb offset cleanly along your palm normal, complete with depth-split back/front orbital chakra ribbons, swirling core, and wind sparks.
- **Two-Hand Odama Rasengan**: Bring your second hand close to an active Rasengan to expand it into a giant, high-energy **Odama Rasengan**.
- **Fire + Water Steam Burst**: Bring a Fireball hand and a Water hand close together to trigger a billowing, warm/cool-tinted **Steam Burst** with rising wisps.
- **Eye Mode (Sharingan & Rinnegan)**: Cover one eye with 2 fingers or a flat palm and pull away for a dramatic reveal. Supports **Itachi Mangekyō Sharingan** (default), **Classic 3-Tomoe Sharingan**, and **Rinnegan**, with:
  - **Occlusion Fallback**: Estimates the covered eye position using nose bridge, brow, opposite eye, and head roll while your hand is in front of it.
  - **Almond Eye Clip & Blink Support**: Uses MediaPipe face blendshapes (`eyeBlinkLeft` / `eyeBlinkRight`) and eye contour clipping so the iris blinks naturally with your real eyelids.
  - **Auto Reveal & Keep Locked On Modes**: Hold the reveal for a configurable duration (default `3.0s`) with a crow-feather burst, or keep the eye locked on continuously.
- **Web Audio Synth SFX**: Procedural Web Audio synthesizer for Fire, Water, Rasengan, Odama Rasengan, Steam Burst, and Eye activation chimes — zero external audio files. Starts muted (`OFF`) by default.
- **Interactive Demo Mode**: Try every solo effect, two-hand combo, and Eye reveal without a webcam. Also supports direct URL presets like `?demo=showcase`, `?demo=combos`, `?demo=rasengan`, `?demo=odama`, `?demo=eyecover`, and `&style=mangekyo|sharingan|rinnegan`.
- **Snapshot PNG**: Capture crisp PNG snapshots compositing the live webcam feed (respecting Mirror Mode) with the full Canvas 2D VFX overlay — or the dark studio stage in Demo Mode.
- **Persistent Settings**: Mirror Mode, Quality preset, Eye style, Eye lock mode, Reveal hold duration, Rasengan sensitivity, and Eye trigger distance persist automatically in `localStorage` (with a one-click **Reset Defaults** option).

---

## Gesture Reference

| Gesture | Hand(s) | Effect | Notes |
| --- | --- | --- | --- |
| **1 Finger** (index pointing) | 1 hand | **Fireball** | Aims along index finger (`6 → 8`); faster motion leaves ember trails |
| **2 Fingers** (peace sign, away from face) | 1 hand | **Water Bridge** | Spread fingertips (`8` & `12`) to stretch a rippling water bridge |
| **Cupped Palm** (holding an invisible ball) | 1 hand | **Rasengan** | Offset along palm normal; tune sensitivity in Settings |
| **2 Fingers / Flat Palm over Eye** | 1 hand + face | **Eye Mode** | Hold briefly over an eye, then pull away to reveal Sharingan / Rinnegan |
| **Fireball + Water** brought close together | 2 hands | **Steam Burst** | Triggers rising steam puffs and hissing wisps between hands |
| **Rasengan + Second Hand** brought close | 2 hands | **Odama Rasengan** | Expands Rasengan into a giant two-hand chakra sphere |

---

## Keyboard Shortcuts

*(Shortcuts are ignored while typing or adjusting focused form controls.)*

| Key | Action |
| --- | --- |
| `Space` | Start / Stop Camera |
| `M` | Toggle Mirror Mode |
| `S` | Toggle Synthesized Sound Effects |
| `D` | Toggle Hand / Eye Debug Overlay |
| `P` | Capture Snapshot PNG |
| `1` / `2` / `3` | Switch Eye Style (`1` Itachi Mangekyō, `2` Classic Sharingan, `3` Rinnegan) |
| `Escape` | Close Settings Drawer |

---

## Run Locally (3 Steps)

No `npm install` or build step is required.

1. **Clone or download** this repository and open a terminal in the project folder:
   ```bash
   cd elemental-ninja-studio
   ```
2. **Start a local HTTP server** (choose any option):
   ```bash
   # Option A: Python 3 (built-in on macOS/Linux)
   python3 -m http.server 8000

   # Option B: npm script shortcut (runs the same Python server)
   npm run dev
   ```
   Or in **VS Code**, right-click `index.html` and select **Open with Live Server**.
3. **Open in your browser**:
   Visit **[http://localhost:8000](http://localhost:8000)** and click **Start Camera** (or **Try Interactive Demo** to preview without a webcam).

> **Important — Do NOT open `index.html` directly via `file://`:**
> Modern browsers block ES module imports, webcam access (`getUserMedia`), and MediaPipe WebAssembly loading on `file://` URLs. Always serve via `http://localhost` or HTTPS.

To syntax-check all JavaScript modules locally with Node.js:
```bash
npm run check
```

---

## Project Structure

```text
elemental-ninja-studio/
├── index.html                    # Semantic app shell, overlays, toolbar, Settings drawer
├── manifest.webmanifest          # PWA manifest (standalone dark-studio config)
├── package.json                  # Zero-dependency dev & syntax-check scripts
├── styles/
│   └── main.css                  # Dark studio UI theme, responsive layout, controls
├── assets/
│   ├── favicon.svg               # Vector Sharingan/chakra favicon
│   ├── icon-192.svg              # PWA 192×192 SVG icon
│   └── icon-512.svg              # PWA 512×512 SVG icon
├── src/
│   ├── main.js                   # App entrypoint, MediaPipe loader, webcam/demo loop, shortcuts
│   ├── config.js                 # MEDIAPIPE_CONFIG URLs, landmark indices, presets, defaults
│   ├── math.js                   # Vector/scalar math helpers & offscreen sprite cache
│   ├── mapping.js                # object-fit: cover & Mirror coordinate mapping
│   ├── gestures.js               # Palm metrics, cupped score, hand gesture classifier
│   ├── hands.js                  # Dual-hand slot tracking, smoothing, velocity, debounce
│   ├── face.js                   # Face/iris tracking, occlusion fallback, eye proximity check
│   ├── audio.js                  # Procedural Web Audio API elemental synth engine
│   ├── debug.js                  # Hand 21-landmark, palm normal & eye target debug overlay
│   ├── demo.js                   # Interactive Demo Mode synthetic hand/face landmark scenes
│   ├── storage.js                # Safe localStorage settings persistence
│   ├── ui.js                     # DOM wiring, status badges, toasts, PNG snapshot export
│   └── effects/
│       ├── index.js              # EFFECTS registry & registerEffect() extension helper
│       ├── fire.js               # Fireball & ember particle system
│       ├── water.js              # Water orb, liquid bridge & splash droplet system
│       ├── rasengan.js           # 3D orbital Rasengan & Odama expansion VFX
│       ├── eye.js                # Itachi Mangekyō, Sharingan, Rinnegan & crow feathers
│       └── steam.js              # Fire + Water Steam Burst combo VFX
├── .github/
│   └── workflows/
│       └── pages.yml             # Automatic GitHub Pages HTTPS deployment workflow
├── CONTRIBUTING.md               # Guide for adding new gestures & effects
├── LICENSE                       # MIT License
├── .editorconfig
└── .gitignore
```

---

## MediaPipe CDN & Model URLs

All external MediaPipe SDK, WebAssembly, and `.task` model URLs are centralized in **`src/config.js`** inside `MEDIAPIPE_CONFIG` so they are easy to inspect or update if Google AI Edge / MediaPipe publishes a newer version in the future:

- **SDK**: `@mediapipe/tasks-vision@1.5.0`
- **`MEDIAPIPE_CONFIG.moduleUrl`**: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs`
- **`MEDIAPIPE_CONFIG.wasmPath`**: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm`
- **`MEDIAPIPE_CONFIG.handModelUrls`**:
  1. `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  2. `https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task` *(fallback)*
- **`MEDIAPIPE_CONFIG.faceModelUrls`**:
  1. `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
  2. `https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/resolve/main/face_landmarker.task` *(fallback)*

If a future browser or CDN update requires bumping the MediaPipe package or mirror URLs, update those fields in `src/config.js` — no other files hardcode CDN paths.

---

## Deploying to GitHub Pages

This repository includes a ready-to-use workflow at `.github/workflows/pages.yml`:

1. Push the repository to GitHub with `main` as your default branch.
2. In your GitHub repository, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. Every push to `main` (or manual workflow dispatch) deploys the static root directory directly to GitHub Pages.

Because GitHub Pages serves your site over **HTTPS**, browser webcam access (`navigator.mediaDevices.getUserMedia`) works out of the box without any extra configuration.

---

## Contributing & License

Want to add a new gesture or jutsu effect (like 3-finger Lightning or 4-finger Wind)? See [CONTRIBUTING.md](./CONTRIBUTING.md).

Released under the [MIT License](./LICENSE).
