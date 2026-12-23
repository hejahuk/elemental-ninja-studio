# Elemental Ninja Studio

Real-time **dual-hand** and **face/eye/mouth webcam tracking** with anime-inspired elemental VFX built with **HTML5 Canvas 2D**, **MediaPipe Tasks Vision (WebAssembly)**, **Web Audio API**, **MediaRecorder `.webm` Video Export**, and zero build dependencies.

100% client-side — your webcam video never leaves your browser.

---

## Feature Highlights

- **Dual-Hand Tracking (6 Independent Elements)**: Tracks both hands simultaneously (`numHands: 2`) with isolated per-hand smoothing, velocity inertia, scale adaptation, and gesture debouncing so each hand can wield any of the 6 elements simultaneously:
  - **Fireball (`1 Finger`)**: Blazing flame orb along your index finger (`6 → 8`) with embers and motion trails.
  - **Water Bridge (`2 Fingers`)**: Glossy rippling liquid orb that stretches into a wavy bridge between index (`8`) and middle (`12`) fingertips.
  - **Chidori Lightning (`3 Fingers`)**: Recursive midpoint-displacement jagged electric arcs leaping across fingertips (`8 ↔ 12 ↔ 16`) and palm with crackling sparks.
  - **Wind Vortex (`4 Fingers`, thumb tucked)**: Multi-layered translucent emerald-white gale spirals, inward dust/leaf wisps, and outward wind-slash crescents on fast swipes.
  - **Rasengan (`Cupped Palm`)**: 3D swirling chakra orb offset cleanly along your palm normal with depth-split back/front orbital ribbons.
  - **Chakra Fist & Shockwave Punch (`Closed Fist`)**: Pulsing knuckle chakra aura; punch rapidly toward the camera to trigger radial shockwave rings, speed lines, and a crisp micro-shake.
- **Elemental Fusions & Two-Hand Combos**:
  - **Fire + Water → Vapor Style (Steam Burst)**
  - **Fire + Wind → Inferno Tornado**
  - **Water + Lightning → Storm Style (Electrified Storm Sphere)**
  - **Water + Wind → Ice Style (Frost / Ice Mist & Snowflakes)**
  - **Fire + Lightning → Plasma Flare**
  - **Rasengan + Second Hand → Giant Odama Rasengan**
  - **Crossed 2-Finger Seal → Shadow Clone Jutsu (`POOF!`)**
- **Swipe-to-Launch Projectiles & Mid-Air Collisions**: Flick your wrist while holding **Fireball** or **Rasengan** to launch a flying projectile that bounces once off viewport edges — and if a launched Fireball hits an active **Water Bridge** mid-air, it detonates into a massive **Steam Explosion**.
- **Mouth-Open Fire Breath (`Katon: Great Fireball`)**: Uses MediaPipe `jawOpen` blendshape (with geometric lip-gap fallback) to blast a roaring directional cone of flames from your mouth when opened wide.
- **7 Dojutsu Eye Styles, Dual-Eye Sync & Amaterasu Blink**: Cover an eye (or nose bridge) and pull away for a dramatic reveal with occlusion fallback, almond eyelid clipping, and natural blink tracking. Supports **Itachi Mangekyō**, **Classic Sharingan**, **Rinnegan**, **Byakugan** (with pulsing temple/cheek veins), **Sage Mode**, **Six Paths**, and **Dual Split (Sharingan + Rinnegan)**, plus **Dual-Eye Sync** and **Amaterasu Blink** (hard blink in Mangekyō ignites dark obsidian-magenta flames).
- **Anime Jutsu Combo Banner**: Sleek frosted top-center callout banner announces elemental fusions, signature moves, and rapid jutsu chains in real time.
- **Studio Creator Tools**:
  - **5 Chakra Color Themes**: `Classic`, `Amaterasu`, `Cyber Neon`, `Golden Sage`, `Crimson Eclipse` (recolors all elemental VFX live).
  - **3 Background Modes**: `Webcam`, `Dark Studio` (`#07070B`), and pure `Green Screen` (`#00FF00` chroma-key backdrop for OBS/video compositing).
  - **`.webm` Video Recorder (up to 15s)**: Records composite video (respecting Mirror Mode & Background Mode) plus optional synthesized Web Audio directly to a downloadable `.webm` clip.
  - **Instant Snapshot PNG & 3s Pose Countdown Timer**: Capture crisp composite PNGs instantly (`P`) or trigger a centered `3 → 2 → 1` pose timer (`T`).
- **Procedural Web Audio Synth**: Real-time synthesized sound effects for every element, fusion, shockwave punch, projectile launch, Shadow Clone POOF, Amaterasu ignition, and countdown beeps — zero external audio files. Always starts muted (`OFF`).
- **Interactive Demo Mode (10 Scenes)**: Preview every technique without a webcam via the built-in Demo chip bar or shareable URL parameters (`?demo=showcase&style=mangekyo&theme=classic&bg=webcam&dual=1&dots=1`).

---

## Gesture Reference

| Gesture | Hand(s) / Face | Effect | Notes |
| --- | --- | --- | --- |
| **1 Finger** (index pointing) | 1 hand | **Fireball** | Aims along index (`6 → 8`); flick wrist sharply to launch a Fireball projectile |
| **2 Fingers** (peace sign, away from face) | 1 hand | **Water Bridge** | Spread fingertips (`8` & `12`) to stretch a rippling water bridge |
| **3 Fingers** (index + middle + ring) | 1 hand | **Chidori Lightning** | Crackling lightning bolts arc across fingertips and palm |
| **4 Fingers** (thumb tucked, flat open) | 1 hand | **Wind Vortex** | Swirling gale vortex; swipe quickly to fling wind-slash crescents |
| **Cupped Palm** (holding an invisible ball) | 1 hand | **Rasengan** | Offset along palm normal; flick wrist sharply to launch a Rasengan projectile |
| **Closed Fist** (tightly clenched) | 1 hand | **Chakra Fist / Punch** | Pulsing knuckle aura; punch toward camera for a radial Shockwave Punch |
| **2 Fingers / Flat Palm over Eye** | 1 hand + face | **Dojutsu Eye Mode** | Hold briefly over eye (or nose bridge for dual eyes), then pull away to reveal |
| **Hard Blink** (while Mangekyō active) | Face / Eyes | **Amaterasu** | Ignites crimson tear trail + rising dark purple-black flames |
| **Open Mouth Wide** (`jawOpen`) | Face / Mouth | **Katon Fire Breath** | Streams a roaring directional cone of flames from your mouth |

---

## Elemental Fusions & Combos

| Combination | Trigger | Combo VFX | Banner Callout |
| --- | --- | --- | --- |
| **Fire + Water** | Bring hands close together | Billowing Steam Burst + rising wisps | `VAPOR STYLE!` |
| **Fire + Wind** | Bring hands close together | Towering swirling Inferno Tornado + embers | `INFERNO TORNADO!` |
| **Water + Lightning** | Bring hands close together | Crackling Electrified Storm Sphere + arcs | `STORM STYLE!` |
| **Water + Wind** | Bring hands close together | Shimmering Frost / Ice Mist + snowflakes | `ICE STYLE!` |
| **Fire + Lightning** | Bring hands close together | High-voltage magenta-violet Plasma Flare | `PLASMA FLARE!` |
| **Rasengan + Second Hand** | Bring second hand near Rasengan | Giant expanding **Odama Rasengan** | `ODAMA RASENGAN!` |
| **2 Fingers + 2 Fingers Crossed** | Overlap both peace signs in center | Cartoon-anime smoke cloud + white flash | `SHADOW CLONE JUTSU!` |
| **Launched Fireball → Water Bridge** | Flick Fireball into active Water hand | Huge mid-air Steam Explosion | `VAPOR STYLE!` |

---

## Dojutsu Eye Styles

| Key | Style ID | Name | Visual Signature |
| --- | --- | --- | --- |
| `1` | `mangekyo` | **Itachi Mangekyō** *(default)* | Crimson 3-blade pinwheel iris + crow feathers + Amaterasu blink |
| `2` | `sharingan` | **Classic Sharingan** | Vivid crimson iris with 3 rotating tomoe |
| `3` | `rinnegan` | **Rinnegan** | Rippled violet concentric rings filling the sclera |
| `4` | `byakugan` | **Byakugan** | Pale milky-lavender iris + pulsing radial temple/cheek veins |
| `5` | `sage` | **Sage Mode** | Golden-amber iris with horizontal toad-bar pupil + orange-red eyeshadow |
| `6` | `six_paths` | **Six Paths** | Luminous golden iris with sharp cross (`+`) slit pupil + golden aura |
| Drawer | `dual_split` | **Dual Split** | Sharingan on one eye + Rinnegan on the other simultaneously |

Enable **Dual-Eye Sync** in Settings (or cover the nose bridge between eyes) to mirror any style across both eyes together.

---

## Studio Tools & Export

- **Video Recorder (`.webm`)**: Click the red Record button in the top-right (or press `R`) to record up to **15 seconds** of composite video (`30 FPS`) with live `REC 00:04` counter and optional synthesized Web Audio. Respects Mirror Mode and Background Mode (`Webcam`, `Dark Studio`, `Green Screen`).
- **Snapshot PNG & 3s Pose Timer**: Press `P` (or camera button) for an instant composite PNG, or press `T` (or the `3s` stopwatch button) for a centered `3 → 2 → 1` countdown with beeps so you can strike a two-hand pose before capture.
- **Chakra Color Themes (`C`)**: Switch all elemental VFX live between `Classic`, `Amaterasu`, `Cyber Neon`, `Golden Sage`, and `Crimson Eclipse`.
- **Background Modes (`B`)**: Cycle between `Webcam`, `Dark Studio` (`#07070B`), and pure chroma-key `Green Screen` (`#00FF00`) for streaming or compositing.
- **Shareable Demo URLs**: Combine query params such as:
  - `?demo=showcase` (`combos`, `fusions`, `lightning`, `fist`, `rasengan`, `odama`, `clones`, `eyecover`, `breath`)
  - `&style=mangekyo|sharingan|rinnegan|byakugan|sage|six_paths|dual_split`
  - `&theme=classic|amaterasu|cyber|golden|crimson`
  - `&bg=webcam|dark|greenscreen`
  - `&dual=1&dots=1&quality=low|medium|high`

---

## Keyboard Shortcuts

*(Shortcuts are ignored while typing or adjusting focused form controls.)*

| Key | Action |
| --- | --- |
| `Space` | Start / Stop Camera |
| `M` | Toggle Mirror Mode |
| `S` | Toggle Synthesized Sound Effects |
| `D` | Toggle Hand / Eye / Mouth Debug Overlay |
| `P` | Capture Instant Snapshot PNG |
| `T` | Start / Cancel 3-Second Pose Countdown Snapshot |
| `R` | Start / Stop `.webm` Video Recording (up to 15s) |
| `B` | Cycle Background Mode (`Webcam` → `Dark Studio` → `Green Screen`) |
| `C` | Cycle Chakra Color Theme (`Classic` → `Amaterasu` → `Cyber Neon` → `Golden Sage` → `Crimson Eclipse`) |
| `1`–`6` | Switch Eye Style (`1` Mangekyō, `2` Sharingan, `3` Rinnegan, `4` Byakugan, `5` Sage Mode, `6` Six Paths) |
| `Escape` | Close Settings Drawer (or cancel active 3s countdown) |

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
   Visit **[http://localhost:8000](http://localhost:8000)** and click **Start Camera** (or **Try Interactive Demo** to preview all 10 scenes without a webcam).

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
├── index.html                    # Semantic app shell, HUD, Jutsu banner, countdown, toolbar, Settings drawer
├── manifest.webmanifest          # PWA manifest (standalone dark-studio config)
├── package.json                  # Zero-dependency dev & recursive syntax-check scripts
├── styles/
│   └── main.css                  # Dark studio UI theme, Background Modes, REC pulse, responsive layout
├── assets/
│   ├── favicon.svg               # Vector Sharingan/chakra favicon
│   ├── icon-192.svg              # PWA 192×192 SVG icon
│   └── icon-512.svg              # PWA 512×512 SVG icon
├── src/
│   ├── main.js                   # App entrypoint, MediaPipe loader, tracking/VFX/audio/recorder loop, shortcuts
│   ├── config.js                 # MEDIAPIPE_CONFIG URLs, CHAKRA_THEMES, BACKGROUND_MODES, landmarks, presets
│   ├── math.js                   # Vector/scalar math helpers & offscreen sprite cache
│   ├── mapping.js                # object-fit: cover & Mirror coordinate mapping
│   ├── gestures.js               # Palm metrics, cupped score, 6-element + eye-cover gesture classifier
│   ├── hands.js                  # Dual-hand slots, punch impulse, swipe launch, 2-hand fusions, jutsu chain tracker
│   ├── face.js                   # Face/iris/mouth/temple tracking, occlusion fallback, dual-eye & hard-blink detection
│   ├── audio.js                  # Procedural Web Audio API synth engine + MediaStreamDestination for recording
│   ├── recorder.js               # Offscreen composite canvas + MediaRecorder .webm capture (up to 15s)
│   ├── debug.js                  # Hand 21-landmark, palm normal, mouth jawOpen & eye target debug overlay
│   ├── demo.js                   # Interactive Demo Mode with 10 synthetic hand/face/mouth showcase scenes
│   ├── storage.js                # Safe localStorage settings persistence with validation & defaults reset
│   ├── ui.js                     # DOM wiring, Jutsu banner, 3s countdown, REC badge, shared composite & PNG export
│   └── effects/
│       ├── index.js              # EFFECTS registry, per-hand & global/combo modules, registerEffect() helper
│       ├── fire.js               # Fireball & ember particle system (theme-aware)
│       ├── water.js              # Water orb, liquid bridge & splash droplets (theme-aware)
│       ├── lightning.js          # Chidori 3-finger midpoint-displacement lightning arcs & sparks
│       ├── wind.js               # 4-finger swirling Wind Vortex & swipe wind-slash crescents
│       ├── rasengan.js           # 3D orbital Rasengan & Giant Odama expansion VFX (theme-aware)
│       ├── fist.js               # Closed-fist Chakra Aura, Shockwave Punch rings & micro-shake signal
│       ├── eye.js                # 7 Dojutsu styles, Dual-Eye Sync, Byakugan veins & Amaterasu black flames
│       ├── steam.js              # Fire + Water Steam Burst & mid-air Steam Explosion VFX
│       ├── combos.js             # Inferno Tornado, Storm Sphere, Frost Mist, Plasma Flare & Shadow Clone POOF
│       ├── projectiles.js        # Swipe-to-launch Fireball & Rasengan projectiles + Water collision detection
│       └── fireBreath.js         # Mouth-open Katon Great Fireball directional flame cone
├── .github/
│   └── workflows/
│       └── pages.yml             # Automatic GitHub Pages HTTPS deployment workflow
├── CONTRIBUTING.md               # Guide for adding new gestures, elements, themes & effects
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

Want to add a new gesture, elemental fusion, Dojutsu eye style, or Chakra Color Theme? See [CONTRIBUTING.md](./CONTRIBUTING.md).

Released under the [MIT License](./LICENSE).
