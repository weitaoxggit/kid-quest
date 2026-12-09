# Kid-Quest v2 幼教交互、标准读音、低延迟手势与 9 场景重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild pronunciation accuracy with real native Mandarin & English phonics audio + serial voice queue, replace sluggish mouse-style air cursor inside gameplay with a low-latency ergonomic gross-motor gesture system, overhaul all 5 existing scenes, add 4 research-backed toddler scenes (`whack`, `memory`, `shadow`, `bubble`), and add full `junior`/`middle`/`senior` (ages 3–6) curriculum coverage.

**Architecture:** Offline-first Vite + Three.js 3D world (`world3d/`) paired with a dual-mode input pipeline (`HandTracker` → `InputRouter` ergonomic zone/motion primitives → `QuestGestureCursor` in `menu` vs hidden `scene` mode), sequential non-chopping `AudioDirector` + post-prompt `VoiceAsrBridge`, and 9 modular scenes sharing `SceneApi` + `CurriculumRegistry`.

**Tech Stack:** TypeScript, Three.js, HanziWriter, MediaPipe Tasks Vision, Node + `ffmpeg` + Edge Neural TTS (`zh-CN-XiaoyiNeural`/`zh-CN-YunxiaNeural`/`en-US-AnaNeural`) + open-source `hugolpz/audio-cmn` & `mp3-chinese-pinyin-sound`, Vitest, Playwright, Electron.

## Global Constraints
- 100% offline runtime after build; zero runtime network fetches for audio, fonts, models, or Hanzi stroke JSON.
- Target ages 3–6 (`junior` 3–4, `middle` 4–5, `senior` 5–6): zero reading barrier, zero red-X/timer punishment, instant audio feedback on card/tile interaction.
- Inside gameplay scenes (`scene` mode), hide global dwell cursor & disable auto-dwell clicking to prevent accidental `← 返回` exits; allow large touch back button + deliberate `1.2s` fist-hold exit.
- Keep desktop `kidDesktop.quitApp()`, TV Capacitor `App.exitApp()`, and exit confirmation modal functioning cleanly.
- All file paths under `games/pinyin-td/` unless otherwise noted (`tools/`, `build/`, `CREDITS.md`).

---

### Task 1: Build Standard Mandarin Pinyin & Phonics Audio Pipeline + Credits

**Files:**
- Modify: `games/pinyin-td/scripts/prepare-phonics-audio.mjs`
- Modify: `tools/tts/manifest-phonics-extra.csv`
- Modify: `tools/tts/manifest-quest-guides.csv`
- Create: `CREDITS.md` (at repo root)
- Generate/Update: `games/pinyin-td/public/audio/phonics/*.mp3`, `games/pinyin-td/public/audio/tts-quest/*.mp3`, `games/pinyin-td/src/quest/audio/audio-manifest.ts`

**Interfaces:**
- Produces deterministic offline MP3 files for every entry in `AUDIO_MANIFEST`, including crisp trimmed initial bursts (`phonics_py_init_b`, `phonics_py_init_p`, `phonics_py_init_m`, `phonics_py_init_f`, `phonics_py_init_d`, `phonics_py_init_t`, `phonics_py_init_n`, `phonics_py_init_l`, `phonics_py_init_g`, `phonics_py_init_k`, `phonics_py_init_h`, `phonics_py_init_j`, `phonics_py_init_q`, `phonics_py_init_x`), true flat-tone finals (`phonics_py_a`..`v`, `phonics_py_a1..4`), target syllables (`phonics_py_ba1`, `ma1`, `pa1`, `bo1`, `fa1`, `da1`, `ta1`, `ni1`, `la1`, `gu1`, `gua1`, `hua1`, `ai1`, `ei1`, `ao1`, `ou1`, `ji1`, `qi1`, `xi1`), Hanzi chars, English letters/phonics/words, and new scene guides (`guide_whack`, `guide_memory`, `guide_shadow`, `guide_bubble`, `speak_now`, `bubble_great`).

- [ ] **Step 1: Expand `tools/tts/manifest-phonics-extra.csv` and `tools/tts/manifest-quest-guides.csv`** with new Hanzi (`da`, `xiao`, `shang`, `xia`, `tian`, `tu`, `yun`, `yu`, `miao`, `zao`), new English letters `E..L` and words (`egg`, `bear`, `duck`, `pig`, `frog`, `rabbit`, `star`, `red`, `blue`, `green`, `six`, `seven`, `eight`), phonics cue phrases (`en_ph_c`, `en_ph_d`, `en_ph_s`, `en_ph_b`, `en_at`, `en_og`, `en_un`, `en_ed`), and new scene voice guides (`guide_whack`, `guide_memory`, `guide_shadow`, `guide_bubble`, `speak_now`, `bubble_great`, `card_flip`, `shadow_reveal`).
- [ ] **Step 2: Update `games/pinyin-td/scripts/prepare-phonics-audio.mjs`** to:
  1. Download authentic native Mandarin recordings (`cmn-a1..4`, `cmn-o1`, `cmn-e1`, `cmn-yi1`, `cmn-wu1`, `cmn-yu1`, `cmn-bo1`, `cmn-po1`, `cmn-mo1`, `cmn-fo1`, `cmn-de1`, `cmn-te1`, `cmn-ne1`, `cmn-le1`, `cmn-ge1`, `cmn-ke1`, `cmn-he1`, `cmn-ji1`, `cmn-qi1`, `cmn-xi1`, `cmn-ba1`, `cmn-pa1`, `cmn-ma1`, `cmn-fa1`, `cmn-da1`, `cmn-ta1`, `cmn-ni1`, `cmn-la1`, `cmn-gu1`, `cmn-gua1`, `cmn-hua1`, `cmn-ai1`, `cmn-ei1`, `cmn-ao1`, `cmn-ou1`) from `hugolpz/audio-cmn` (`64k/syllabs/`) with `davinfifield/mp3-chinese-pinyin-sound` fallback into cached `tools/tts/.cache-cmn/`.
  2. When cached native files & `ffmpeg` are present, overwrite inaccurate `tts-v2`-derived finals (`py_a.mp3`, `py_o.mp3`, `py_e.mp3`, `py_i.mp3`, `py_u.mp3`, `py_v.mp3`) and syllable MP3s cleanly (`silenceremove` + `loudnorm=I=-16:TP=-1.5:LRA=7`) AND slice short crisp initial consonant bursts (`py_init_*.mp3`, ~230ms + 30ms fade-out). If offline without cache (e.g. CI without network), keep already-bundled normalized MP3s intact without crashing.
  3. Rebuild `src/quest/audio/audio-manifest.ts` deterministically.
- [ ] **Step 3: Run TTS generation + `prepare-phonics-audio.mjs` + create `CREDITS.md`**, then verify every MP3 with `ffprobe` (duration > 0.1s, no corrupt/zero-byte files).
- [ ] **Step 4: Commit updated audio & scripts.**

---

### Task 2: Upgrade `AudioDirector` Serial Voice Queue & `VoiceAsrBridge` Level/Homophone Support

**Files:**
- Modify: `games/pinyin-td/src/quest/audio/AudioDirector.ts`
- Modify: `games/pinyin-td/src/quest/input/VoiceAsrBridge.ts`
- Modify: `games/pinyin-td/src/quest/audio/audio.test.ts`

**Interfaces:**
- `AudioClip = { id: string; text?: string; pauseMs?: number; rate?: number }`
- `AudioDirector.playSequence(clips: AudioClip[], onDone?: () => void): () => void`
- `AudioDirector.isSpeaking(): boolean`
- `VoiceAsrBridge.listenForCandidates(candidates: string[], timeoutMs?: number, opts?: { onLevel?: (rms01: number) => void }): Promise<{ index: number; transcript: string } | null>`

- [ ] **Step 1: Write failing unit tests in `audio.test.ts`** verifying `playSequence` chains clips without cutting clip 1 at 650ms, invokes `onDone` strictly after final clip ends, supports cancellation on `stopVoice()` / returned cancel fn, and `VoiceAsrBridge` emits normalized RMS audio level callbacks + matches expanded `junior`/`middle`/`senior` tokens.
- [ ] **Step 2: Implement `playSequence` & `isSpeaking` in `AudioDirector.ts`**, handling `playbackRate`, clean timer tracking (`seqTimer`), Ducking across full sequence, and graceful cleanup in `stopVoice()` / `destroy()`.
- [ ] **Step 3: Implement `onLevel` mic RMS reporting & expanded `HOMOPHONE_ALIASES` in `VoiceAsrBridge.ts`**, ensuring zero regression on immediate `onclose` resource disposal.
- [ ] **Step 4: Run `npx vitest run src/quest/audio/audio.test.ts`** and verify PASS.

---

### Task 3: Low-Latency Ergonomic `HandTracker`, Gross-Motor `InputRouter`, and Dual-Mode `QuestGestureCursor`

**Files:**
- Modify: `games/pinyin-td/src/app/motion/HandTracker.ts`
- Modify: `games/pinyin-td/src/quest/input/GesturePrimitives.ts`
- Modify: `games/pinyin-td/src/quest/input/InputRouter.ts`
- Modify: `games/pinyin-td/src/quest/input/QuestGestureCursor.ts`
- Modify: `games/pinyin-td/src/quest/input/gesture.test.ts`
- Modify: `games/pinyin-td/src/quest/input/cursor.test.ts`

**Interfaces:**
- `GestureZone = 'left' | 'center' | 'right'`
- `GesturePrimitives`: exports `FingerStabilityTracker`, `ToneSegmentDetector` (up to 1.4s arc, explicit horizontal sweep for Tone 1, complete dip-and-rise for Tone 3 without mid-stroke Tone 4 error), `applyErgonomicMap(nx, ny, gain)`.
- `InputRouter` new events:
  - `zone: { zone: GestureZone; normalizedX: number; normalizedY: number }`
  - `pat: { zone: GestureZone; speed: number }`
  - `fingerHoldProgress: { count: 0 | 1 | 2 | 3 | 4 | 5; progress: number }`
- `InputRouter.setErgonomicProfile('menu' | 'scene')`
- `QuestGestureCursor.setMode(mode: 'menu' | 'scene')`

- [ ] **Step 1: Write failing tests in `gesture.test.ts` & `cursor.test.ts`** covering:
  - `HandTracker` keeps brief `<= 140ms` frame-loss carry with decayed velocity instead of instant `present: false` freeze;
  - `ToneSegmentDetector` NEVER triggers `tone_1` when standing idle, and recognizes a full `1.1s` `∨` stroke as `tone_3` without prematurely emitting `tone_4`;
  - `FingerStabilityTracker` emits `fingerHoldProgress` during transitions and requires `~320ms` stability before emitting `fingers_N`;
  - `InputRouter` ergonomic mapping (`yCenter = 0.56`) + debounced `zone` (`left`/`center`/`right`) + `pat` events;
  - `QuestGestureCursor` treats `.candy-card[data-gesture-target]` whole cards as targets in `'menu'` mode (~340ms dwell) and hides visual cursor / disables dwell clicking in `'scene'` mode while preserving `.quest-fist-bar`.
- [ ] **Step 2: Implement `HandTracker.ts`** updates (`OneEuro(2.6, 26.0, 1.2)`, `<= 140ms` velocity carry, `PINCH_DOWN=0.38`, `PINCH_UP=0.56` with 2-frame stability debounce, optional fast `640×360` preset).
- [ ] **Step 3: Implement `GesturePrimitives.ts` & `InputRouter.ts`** updates (`applyErgonomicMap`, `FingerStabilityTracker`, `ToneSegmentDetector`, `zone`, `pat`, preserving `classifyToneTrajectory` & existing API compatibility).
- [ ] **Step 4: Implement `QuestGestureCursor.ts`** dual-mode (`menu` vs `scene`), fast `0.88` response, drift grace decay instead of harsh clear-on-tiny-tremor, whole-card target query.
- [ ] **Step 5: Run `npx vitest run src/quest/input/gesture.test.ts src/quest/input/cursor.test.ts`** and verify PASS.

---

### Task 4: Add `junior` Age Tier & Expand `CurriculumRegistry` to 9 Scenes × 18+ Levels

**Files:**
- Modify: `games/pinyin-td/src/quest/core/SaveStore.ts`
- Modify: `games/pinyin-td/src/quest/core/CurriculumRegistry.ts`
- Modify: `games/pinyin-td/src/quest/core/core.test.ts`

**Interfaces:**
- `AgeBand = 'junior' | 'middle' | 'senior'`
- `AGE_PROFILES: Record<AgeBand, { label: string; optionCount: number; itemLimit: number; speechRate: number; zoneHoldMs: number }>`
- `SceneKey = 'defense' | 'slice' | 'hanzi' | 'catch' | 'tone' | 'whack' | 'memory' | 'shadow' | 'bubble'`
- `CurriculumItem` extended with optional `memoryPairs`, `shadowClue`, `speakPhonemes?: string[]`.

- [ ] **Step 1: Write failing tests in `core.test.ts`** checking `'junior' | 'middle' | 'senior'` SaveStore defaults/migration, `AGE_PROFILES` lookups, all 9 `SceneKey` values represented in `CURRICULUM_LEVELS`, age filtering for `junior` vs `middle` vs `senior`.
- [ ] **Step 2: Update `SaveStore.ts`** with `'junior' | 'middle' | 'senior'` and `AGE_PROFILES`.
- [ ] **Step 3: Expand `CurriculumRegistry.ts`** cleanly with levels covering `whack`, `memory`, `shadow`, `bubble` alongside upgraded `defense`, `slice`, `hanzi`, `catch`, `tone` across `pinyin`, `hanzi`, `english`, `arcade`, referencing only valid audio IDs present in `AUDIO_MANIFEST` and existing `public/data/hanzi/*.json`.
- [ ] **Step 4: Run `npx vitest run src/quest/core/core.test.ts src/quest/audio/audio.test.ts`** and verify PASS.

---

### Task 5: Overhaul Existing 5 Scenes (`GardenDefense`, `FruitSlice`, `HanziMagic`, `CloudCatch`, `TonePose`)

**Files:**
- Modify: `games/pinyin-td/src/quest/scenes/GardenDefenseScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/FruitSliceScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/HanziMagicScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/CloudCatchScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/TonePoseScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/defense.test.ts`
- Modify: `games/pinyin-td/src/quest/scenes/arcade.test.ts`
- Modify: `games/pinyin-td/src/quest/scenes/hanzi-tone.test.ts`

- [ ] **Step 1: Update/add failing tests in `defense.test.ts`, `arcade.test.ts`, `hanzi-tone.test.ts`**:
  - `GardenDefenseScene`: selecting/hovering token card plays phoneme audio immediately; fusion triggers slide-track visual merge + sequenced audio -> launches 3D projectile; ASR starts ONLY in `playSequence` `onDone` callback;
  - `FruitSliceScene`: staggered spawns (`x` slots do not overlap, distinct fruit shape type per `illustrationId`), picture badge shown alongside label;
  - `HanziMagicScene`: speaks target Hanzi right at round start; uses 1:1 local centered frame trace mapping without external `1.7x` overshoot; requires brief `180ms` entry settle (unless mouse pointer or explicit fast trace) AND syncs completed air-trace strokes visually onto `writer` / persistent SVG stroke layer;
  - `TonePoseScene`: displays charging ring via `fingerHoldProgress` and dynamic tone trajectory guidance without false bounce from cross-phase transitions.
- [ ] **Step 2: Implement upgrades across the 5 scene files**.
- [ ] **Step 3: Run `npx vitest run src/quest/scenes/defense.test.ts src/quest/scenes/arcade.test.ts src/quest/scenes/hanzi-tone.test.ts`** and verify PASS.

---

### Task 6: Implement 4 Research-Backed New Scenes (`WhackMole`, `MemoryPair`, `ShadowMatch`, `BubbleSpeak`)

**Files:**
- Create: `games/pinyin-td/src/quest/scenes/WhackMoleScene.ts`
- Create: `games/pinyin-td/src/quest/scenes/MemoryPairScene.ts`
- Create: `games/pinyin-td/src/quest/scenes/ShadowMatchScene.ts`
- Create: `games/pinyin-td/src/quest/scenes/BubbleSpeakScene.ts`
- Create: `games/pinyin-td/src/quest/scenes/ecescenes.test.ts`

**Interfaces:**
- Each exports `mount<SceneName>(host: HTMLElement, api: SceneApi): QuestSceneHandle`, completely cleaning up RAF/timers/listeners/ASR on `destroy()`.
- `WhackMoleScene`: subscribes to `zone` & `pat` + click + keyboard `1..3` + ASR; 3 giant grassy mounds in Left/Center/Right zones.
- `MemoryPairScene`: subscribes to `zone`/pointer hover dwell (`320ms`) + click; flips card -> immediately speaks phoneme/word -> pairs `illustrationId ↔ targetValue`.
- `ShadowMatchScene`: renders breathing black silhouette / pictograph morph visual + audio clue -> 2–3 Left/Center/Right portals -> full-color animated sticker reveal on match + ASR.
- `BubbleSpeakScene`: plays sequential segmented → blended demo (`playSequence`) -> lights rainbow canvas mic waveform (`onLevel`) -> ASR/loud read-along bursts bubble with fireworks (plus wave/tap pop fallback so non-mic devices never block).

- [ ] **Step 1: Write comprehensive unit tests in `ecescenes.test.ts`** testing round progression, Left/Center/Right zone pat/dwell triggers, card talking audio, shadow color reveal, BubbleSpeak sequential audio-before-mic gating + wave fallback + `destroy()` cleanup for all 4 scenes.
- [ ] **Step 2: Implement `WhackMoleScene.ts`, `MemoryPairScene.ts`, `ShadowMatchScene.ts`, `BubbleSpeakScene.ts`**.
- [ ] **Step 3: Run `npx vitest run src/quest/scenes/ecescenes.test.ts`** and verify PASS.

---

### Task 7: Wire `LobbyScreen`, `LevelGridScreen`, `CandyKit`, `GestureCoachBadge`, `candy.css`, and `main.ts`

**Files:**
- Modify: `games/pinyin-td/src/quest/ui/CandyKit.ts`
- Modify: `games/pinyin-td/src/quest/ui/GestureCoachBadge.ts`
- Modify: `games/pinyin-td/src/quest/ui/LobbyScreen.ts`
- Modify: `games/pinyin-td/src/quest/ui/LevelGridScreen.ts`
- Modify: `games/pinyin-td/src/quest/ui/candy.css`
- Modify: `games/pinyin-td/src/quest/main.ts`
- Modify: `games/pinyin-td/src/quest/ui/ui.test.ts`

- [ ] **Step 1: Write failing tests in `ui.test.ts`** verifying `LobbyScreen` whole-card `[data-gesture-target]` targeting and spoken title readout on hover, 3-age (`junior`/`middle`/`senior`) selection in `openParentPanel`, new stickers & SVG art (`duck`/`frog`/`red`/`blue`/`star`/`egg`), and `GestureCoachBadge` modes (`whack`/`memory`/`shadow`/`bubble`).
- [ ] **Step 2: Update `CandyKit.ts`, `GestureCoachBadge.ts`, `LobbyScreen.ts`, `LevelGridScreen.ts`, `candy.css`, and `main.ts`** (`cursor.setMode('menu')` in Lobby/Grid/Modals, `cursor.setMode('scene')` inside all 9 scenes, ergonomic profile switching, clean `SceneManager` routing across all 9 `SceneKey` variants).
- [ ] **Step 3: Run `npx vitest run`** across the entire workspace and verify all suites pass.

---

### Task 8: Full Verification, Playwright Visual E2E Across All 9 Scenes, and Desktop Installer Rebuild

**Files:**
- Modify: `games/pinyin-td/e2e/quest-verify.mjs`
- Inspect screenshots under `games/pinyin-td/e2e/screenshots/` and smoke screenshot under scratch dir.

- [ ] **Step 1: Update `games/pinyin-td/e2e/quest-verify.mjs`** to exercise Lobby, `junior`/`middle`/`senior` levels, representative new scenes (`whack`, `memory`, `shadow`, `bubble`) + upgraded original 5 scenes, exit confirmation modal, and output crisp 1080p & 720p screenshots with `errors: []`, `http404: []`.
- [ ] **Step 2: Run full test & build pipeline**:
  - `npm run type-check`
  - `npx vitest run`
  - `powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,installer,test" -SkipInstall`
- [ ] **Step 3: Launch built `KidQuest.exe` with `KIDQUEST_SMOKE`**, verify `ExitCode = 0`, inspect screenshots via `read_file`, then summarize verified results concisely.
