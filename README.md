# Elemental Ninja Studio (v3)

Real-time **dual-hand**, **face/eye/mouth/torso tracking**, **anime cinematics**, **pinch calligraphy**, **arcade mini-games**, **voice/mic reactivity**, and **3-panel manga photo booth** built with **HTML5 Canvas 2D**, **MediaPipe Tasks Vision (WebAssembly)**, **Web Audio API**, **MediaRecorder `.webm` Video Export**, and zero build dependencies.

100% client-side — your webcam video and optional microphone input never leave your browser.

---

## Feature Highlights

### Core Dual-Hand & Face Elemental Arsenal
- **Dual-Hand Tracking (6 Independent Elements)**: Tracks both hands simultaneously (`numHands: 2`) with isolated per-hand smoothing, velocity inertia, scale adaptation, and gesture debouncing:
  - **Fireball (`1 Finger`)**: Blazing flame orb along your index finger (`6 → 8`) with embers and motion trails.
  - **Water Bridge (`2 Fingers`)**: Glossy rippling liquid orb stretching into a wavy bridge between index (`8`) and middle (`12`) fingertips.
  - **Chidori Lightning (`3 Fingers`)**: Recursive midpoint-displacement jagged electric arcs leaping across fingertips (`8 ↔ 12 ↔ 16`) and palm.
  - **Wind Vortex (`4 Fingers`, thumb tucked)**: Multi-layered translucent emerald-white gale spirals, inward dust/leaf wisps, and outward wind-slash crescents.
  - **Rasengan (`Cupped Palm`)**: 3D swirling chakra orb offset cleanly along your palm normal with depth-split back/front orbital ribbons.
  - **Chakra Fist & Shockwave Punch (`Closed Fist`)**: Pulsing knuckle chakra aura; punch rapidly toward the camera for radial shockwave rings, Sakuga impact frames, and a crisp micro-shake.
- **Elemental Fusions & Two-Hand Combos**:
  - **Fire + Water → Vapor Style (Steam Burst)**
  - **Fire + Wind → Inferno Tornado**
  - **Water + Lightning → Storm Style (Electrified Storm Sphere)**
  - **Water + Wind → Ice Style (Frost / Ice Mist & Snowflakes)**
  - **Fire + Lightning → Plasma Flare**
  - **Rasengan + Second Hand → Giant Odama Rasengan**
  - **Crossed 2-Finger Seal → Shadow Clone Jutsu (`POOF!`)**
- **Swipe-to-Launch Projectiles & Mid-Air Collisions**: Flick your wrist while holding **Fireball** or **Rasengan** to launch a flying projectile that bounces once off viewport edges — hitting an active **Water Bridge** mid-air triggers a massive **Vapor Explosion**.
- **Mouth-Open Fire Breath (`Katon: Great Fireball`)**: Uses MediaPipe `jawOpen` blendshape (with geometric lip-gap fallback) to blast a roaring directional flame cone from your mouth.
- **7 Dojutsu Eye Styles, Dual-Eye Sync & Amaterasu Blink**: Cover an eye (or nose bridge) and pull away for a dramatic reveal with occlusion fallback, eyelid clipping, and blink tracking. Supports **Itachi Mangekyō**, **Classic Sharingan**, **Rinnegan**, **Byakugan** (with pulsing temple veins), **Sage Mode**, **Six Paths**, and **Dual Split (Sharingan + Rinnegan)**, plus **Dual-Eye Sync** and **Amaterasu Blink** (hard blink in Mangekyō ignites dark obsidian-magenta flames).

### v3 Cinematics, Aura & Drawing VFX
- **Tsukuyomi World / Domain Expansion (`U`)**: Auto-activates after holding **Mangekyō** or **Dual Split** for `3.0s` (or toggle manually in Settings / press `U`). Shifts the live webcam into stark high-contrast B&W monochrome while painting a glowing **crimson Blood Moon**, eerie crimson sky mist, and silhouetted **flapping crows** — all faithfully captured in PNG Snapshots, 3-Panel Manga Strips, and `.webm` Videos.
- **Sakuga Impact Frames & Manga Speed Lines**: Dramatic split-second high-contrast anime impact flashes and radial manga speed lines triggered automatically on Shockwave Punches, Odama Rasengan, Shadow Clone POOF, Elemental Fusions, Armored Boulder Shatters, and Hand-Seal Finishers.
- **Body Aura Modes (`A`)**: Locks organically onto your smoothed shoulder/torso silhouette (`faceState.torso`) and surges with active jutsu intensity & Mic Shout Boost:
  - **Susanoo Ribcage**: Translucent glowing skeletal chakra ribs curving around both shoulders with upward ghostly chakra wisps.
  - **Tailed-Beast Chakra Cloak**: Bubbling liquid-fire orange-crimson aura wrapping your shoulders with swaying translucent chakra tails.
- **Body Flicker (Shunshin) Afterimage Trail**: Lightweight 5-frame offscreen ring buffer leaving crisp anime speed-echo ghost mirages when moving rapidly.
- **Pinch-to-Draw "Chakra Calligraphy" (`X`)**: Pinch thumb (`4`) and index (`8`) together to draw luminous tapered neon air runes across the screen; flick an open palm rapidly (or press `X` / click **Ignite & Clear**) to shatter every rune into rising glowing embers.

### v3 Arcade Mini-Games (`K`)
- **Target Practice & Kunai Deflection**:
  - **Holographic Targets**: Destroy drifting chakra bullseyes with launched **Projectiles** or direct **Fire / Water / Lightning / Rasengan / Fire Breath** (`+100 × combo`).
  - **Incoming Kunai**: Deflect incoming ninja kunai with **Wind Vortex (`4 Fingers`)** or fast swipes for metallic sparks (`+150 × combo`).
  - **Armored Boulders**: Shatter cracked chakra boulders with **Shockwave Punch (`Closed Fist`)** or **Odama Rasengan** for rock shards + Sakuga impact (`+200 × combo`).
- **Hand-Seal Speed Challenge**: Simon-Says ninja seal chain (`3` to `5` gestures) with a live HUD seal badge tracker, ticking timer bar, progressive rounds, Sakuga finisher bursts, and persisted High Scores (`localStorage`).

### v3 Mic Shout Boost, Voice Commands, Manga Photo Booth & Custom Builder
- **Mic Shout Power-Up (`V`)**: Optional local Web Audio `AnalyserNode` (starts **OFF**, never recorded or uploaded). Shout to supercharge active hand elements, Fire Breath, and Body Auras up to **+45%** scale & glow!
- **Hands-Free Voice Commands**: Optional Web Speech API listener (starts **OFF**) supporting phrases like `"Sharingan"`, `"Rinnegan"`, `"Tsukuyomi"`, `"Susanoo"`, `"Cloak"`, `"Arcade"`, `"Seal Challenge"`, `"Sakura"`, `"Galaxy"`, `"Ignite"`, `"Snapshot"`, and `"Manga"`.
- **3-Panel Manga Strip Photo Booth (`G`)**: Runs 3 consecutive pose countdowns (`Panel 1/3: Charge Chakra!`, `Panel 2/3: Strike Pose!`, `Panel 3/3: Ultimate Finisher!`), detects your active jutsu caption (`KATON!`, `CHIDORI!`, `RASENGAN!`, `TSUKUYOMI!`, etc.), and stitches all 3 composite shots into a downloadable **900×1880** comic poster PNG with ink borders, skewed dividers, speed lines, and halftone accents.
- **Custom Element Builder & Shareable Preset Links**:
  - One-click built-in presets (**Default**, **Sakura Petals**, **Galaxy Rasengan**, **Emerald Plasma**, **Solar Flare**) plus save/delete your own custom presets locally.
  - Real-time sliders: **Hue Shift** (`-180°..180°`), **Glow** (`0.5×..1.8×`), **Particles** (`0.4×..1.6×`), **Swirl Speed** (`0.5×..2.0×`), and **Gravity** (`0.2×..2.0×`).
  - Click **Copy Share Link** to generate a URL (`?theme=...&preset=...&hue=...&glow=...&density=...&swirl=...&gravity=...`) that restores your exact custom VFX setup when opened.
- **Mobile Touch UI & Camera Flip (`F`)**:
  - Responsive layout tested down to `390×844` with non-overlapping top HUD, horizontally scrollable touch toolbar (`44px` tap targets), smooth bottom-sheet Settings drawer, and **Flip Camera** (`user` ↔ `environment` front/rear camera toggle).
- **Studio Creator Tools**:
  - **5 Chakra Color Themes** (`C`), **3 Background Modes** (`B`: `Webcam`, `Dark Studio`, chroma-key `Green Screen`), **Instant Snapshot PNG** (`P`), **3s Pose Countdown** (`T`), **`.webm` Video Recorder** (`R`, up to 15s with optional synthesized Web Audio), and more.

---

## Gesture Reference

| Gesture | Hand(s) / Face | Effect | Notes |
| --- | --- | --- | --- |
| **1 Finger** (index pointing) | 1 hand | **Fireball** | Aims along index (`6 → 8`); flick wrist sharply to launch a Fireball projectile |
| **2 Fingers** (peace sign, away from face) | 1 hand | **Water Bridge** | Spread fingertips (`8` & `12`) to stretch a rippling water bridge |
| **3 Fingers** (index + middle + ring) | 1 hand | **Chidori Lightning** | Crackling lightning bolts arc across fingertips and palm |
| **4 Fingers** (thumb tucked, flat open) | 1 hand | **Wind Vortex** | Swirling gale vortex; swipe for wind-slashes or deflect Arcade Kunai |
| **Cupped Palm** (holding an invisible ball) | 1 hand | **Rasengan** | Offset along palm normal; flick wrist sharply to launch a Rasengan projectile |
| **Closed Fist** (tightly clenched) | 1 hand | **Chakra Fist / Punch** | Punch toward camera for Shockwave Punch, Sakuga impact & Boulder shatter |
| **Pinch (Thumb + Index Touching)** | 1 or 2 hands | **Chakra Calligraphy** | Paint luminous neon air runes; flick open palm (or press `X`) to ignite & shatter |
| **2 Fingers / Flat Palm over Eye** | 1 hand + face | **Dojutsu Eye Mode** | Hold over eye (or nose bridge for dual eyes), pull away to reveal; hold Mangekyō 3s for **Tsukuyomi** |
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
| **Rasengan + Second Hand** | Bring second hand near Rasengan | Giant expanding **Odama Rasengan** + Sakuga impact | `ODAMA RASENGAN!` |
| **2 Fingers + 2 Fingers Crossed** | Overlap both peace signs in center | Cartoon-anime smoke cloud + white flash | `SHADOW CLONE JUTSU!` |
| **Launched Fireball → Water Bridge** | Flick Fireball into active Water hand | Huge mid-air Steam Explosion | `VAPOR EXPLOSION!` |

---

## Dojutsu Eye Styles

| Key | Style ID | Name | Visual Signature |
| --- | --- | --- | --- |
| `1` | `mangekyo` | **Itachi Mangekyō** *(default)* | Crimson 3-blade pinwheel iris + crow feathers + Amaterasu blink + 3s Tsukuyomi trigger |
| `2` | `sharingan` | **Classic Sharingan** | Vivid crimson iris with 3 rotating tomoe |
| `3` | `rinnegan` | **Rinnegan** | Rippled violet concentric rings filling the sclera |
| `4` | `byakugan` | **Byakugan** | Pale milky-lavender iris + pulsing radial temple/cheek veins |
| `5` | `sage` | **Sage Mode** | Golden-amber iris with horizontal toad-bar pupil + orange-red eyeshadow |
| `6` | `six_paths` | **Six Paths** | Luminous golden iris with sharp cross (`+`) slit pupil + golden aura |
| Drawer | `dual_split` | **Dual Split** | Sharingan on one eye + Rinnegan on the other simultaneously |

Enable **Dual-Eye Sync** in Settings (or cover the nose bridge between eyes) to mirror any style across both eyes together.

---

## Studio Tools & Shareable URLs

Combine query parameters to launch any scene, cinematic aura, arcade mode, or Custom Element Builder look immediately:

- `&style=mangekyo|sharingan|rinnegan|byakugan|sage|six_paths|dual_split`
- `&theme=classic|amaterasu|cyber|golden|crimson`
- `&bg=webcam|dark|greenscreen`
- `&dual=1&dots=1&quality=low|medium|high`
- `&tsukuyomi=1&aura=susanoo|cloak&afterimage=1`
- `&arcade=targets|seals`
- `&preset=default|sakura|galaxy|emerald|solar&hue=-45&glow=1.35&density=1.25&swirl=1.40&gravity=0.50`

---

## Keyboard Shortcuts

*(Shortcuts are ignored while typing or adjusting focused form controls.)*

| Key | Action |
| --- | --- |
| `Space` | Start / Stop Camera |
| `F` | Flip Front / Rear Camera (`user` ↔ `environment`) |
| `M` | Toggle Mirror Mode |
| `S` | Toggle Synthesized Sound Effects |
| `D` | Toggle Hand / Eye / Pinch / Torso Debug Overlay |
| `P` | Capture Instant Snapshot PNG |
| `T` | Start / Cancel 3-Second Pose Countdown Snapshot |
| `G` | Start / Cancel 3-Panel Manga Strip Photo Booth |
| `R` | Start / Stop `.webm` Video Recording (up to 15s) |
| `B` | Cycle Background Mode (`Webcam` → `Dark Studio` → `Green Screen`) |
| `C` | Cycle Chakra Color Theme (`Classic` → `Amaterasu` → `Cyber Neon` → `Golden Sage` → `Crimson Eclipse`) |
| `U` | Toggle Tsukuyomi World (Monochrome + Blood Moon & Crows) |
| `A` | Cycle Body Aura (`Off` → `Susanoo Ribcage` → `Tailed-Beast Cloak`) |
| `V` | Toggle Mic Shout Power-Up |
| `X` | Ignite & Clear Chakra Calligraphy Runes |
| `K` | Cycle Arcade Mode (`Off` → `Target Practice & Kunai` → `Hand-Seal Challenge`) |
| `1`–`6` | Switch Eye Style (`1` Mangekyō, `2` Sharingan, `3` Rinnegan, `4` Byakugan, `5` Sage Mode, `6` Six Paths) |
| `Escape` | Close Settings Drawer (or cancel active 3s countdown / Manga Strip booth) |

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
   Visit **[http://localhost:8000](http://localhost:8000)** and click **Start Camera**.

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
├── index.html                    # Semantic v3 app shell, Arcade & Voice HUDs, Manga Booth button, responsive toolbar & Settings drawer
├── manifest.webmanifest          # PWA manifest (standalone dark-studio config)
├── package.json                  # Zero-dependency v3.0.0 dev & recursive syntax-check scripts
├── styles/
│   └── main.css                  # Dark studio UI theme, Tsukuyomi filter, Arcade/Voice HUDs, mobile touch toolbar & bottom sheet
├── assets/
│   ├── favicon.svg               # Vector Sharingan/chakra favicon
│   ├── icon-192.svg              # PWA 192×192 SVG icon
│   └── icon-512.svg              # PWA 512×512 SVG icon
├── src/
│   ├── main.js                   # App entrypoint, MediaPipe loader, Camera Flip, v3 VFX/Arcade/Voice/Manga Booth loop & shortcuts
│   ├── config.js                 # MEDIAPIPE_CONFIG URLs, CHAKRA_THEMES, BUILDER_PRESETS, AURA/ARCADE modes, landmarks & presets
│   ├── math.js                   # Vector/scalar math helpers & offscreen sprite cache
│   ├── mapping.js                # object-fit: cover & Mirror coordinate mapping
│   ├── gestures.js               # Palm metrics, cupped score, 6-element + eye-cover + pinch gesture classifier
│   ├── hands.js                  # Dual-hand slots, punch impulse, swipe launch, openFlick, 2-hand fusions & jutsu chain tracker
│   ├── face.js                   # Face/iris/mouth/temple/torso tracking, occlusion fallback, dual-eye & hard-blink detection
│   ├── audio.js                  # Procedural Web Audio API synth engine (v2 + Tsukuyomi, Impact, Arcade, Seal & Calligraphy SFX)
│   ├── recorder.js               # Offscreen composite canvas + MediaRecorder .webm capture (up to 15s)
│   ├── arcade.js                 # Target Practice, Kunai Deflection, Armored Boulders & Hand-Seal Speed Challenge engine
│   ├── voice.js                  # Local Web Audio Mic Shout Power-Up analyser + Web Speech API hands-free command parser
│   ├── mangaBooth.js             # 3-Panel Manga Strip Photo Booth countdown sequencer & 900×1880 comic poster renderer
│   ├── debug.js                  # Hand 21-landmark, pinch marker, torso guide, mouth jawOpen, Mic Boost & eye debug overlay
│   ├── storage.js                # Safe localStorage settings & custom presets persistence + shareable URL query codec
│   ├── ui.js                     # DOM wiring, Arcade/Voice HUDs, Tsukuyomi composite filter, countdown, REC badge & PNG export
│   └── effects/
│       ├── index.js              # EFFECTS registry, applyBuilderToTheme(), per-hand & global/cinematic modules
│       ├── themeUtils.js         # Cached hue-shift & Custom Element Builder theme transformation helpers
│       ├── tsukuyomi.js          # Tsukuyomi World crimson Blood Moon sky & flapping silhouetted crows
│       ├── impact.js             # Sakuga Impact Frames (high-contrast hit flash) & radial Manga Speed Lines
│       ├── aura.js               # Torso-anchored Susanoo Ribcage & Tailed-Beast Chakra Cloak auras
│       ├── afterimage.js         # Body Flicker (Shunshin) 5-frame downscaled motion-echo mirage trail
│       ├── calligraphy.js        # Pinch-to-Draw luminous neon Chakra Calligraphy strokes & ignite/shatter embers
│       ├── fire.js               # Fireball & ember particle system (theme, builder & voiceBoost aware)
│       ├── water.js              # Water orb, liquid bridge & splash droplets (theme, builder & voiceBoost aware)
│       ├── lightning.js          # Chidori 3-finger midpoint-displacement lightning arcs & sparks
│       ├── wind.js               # 4-finger swirling Wind Vortex & swipe wind-slash crescents
│       ├── rasengan.js           # 3D orbital Rasengan & Giant Odama expansion VFX
│       ├── fist.js               # Closed-fist Chakra Aura, Shockwave Punch rings & micro-shake signal
│       ├── eye.js                # 7 Dojutsu styles, Dual-Eye Sync, Byakugan veins, Amaterasu blink & Mangekyō hold timer
│       ├── steam.js              # Fire + Water Steam Burst & mid-air Steam Explosion VFX
│       ├── combos.js             # Inferno Tornado, Storm Sphere, Frost Mist, Plasma Flare & Shadow Clone POOF
│       ├── projectiles.js        # Swipe-to-launch Fireball & Rasengan projectiles + Water & Arcade collision support
│       └── fireBreath.js         # Mouth-open Katon Great Fireball directional flame cone
├── .github/
│   └── workflows/
│       └── pages.yml             # Automatic GitHub Pages HTTPS deployment workflow
├── CONTRIBUTING.md               # Guide for adding new gestures, elements, presets, cinematics & effects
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

Because GitHub Pages serves your site over **HTTPS**, browser webcam access (`navigator.mediaDevices.getUserMedia`), front/rear camera switching, and optional microphone boost work out of the box without extra configuration.

---

## Contributing & License

Want to add a new gesture, elemental fusion, Dojutsu eye style, cinematic overlay, or Custom Element Builder preset? See [CONTRIBUTING.md](./CONTRIBUTING.md).

Released under the [MIT License](./LICENSE).
