# Third-Party Open-Source Audio, Visual & Code Attributions (CREDITS)

All bundled assets run 100% locally offline inside Kid-Quest.

## V5.2 music and character voices
- Eight original instrumental themes are arranged in `tools/compose-v52.py`. The game synthesizes short interaction sounds with Web Audio.
- Character dialogue and whole-word examples in `public/audio/v52/` were synthesized from `src/v5/audio/lines.json` using [Doubao speech synthesis](https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-http?lang=zh). The build-time script `tools/tts/doubao-v52.mjs` reads service and voice settings from the local environment. The number clips are shortened versions of the existing Mandarin recordings under `public/audio/tts-v5/`.

## Tone balloon practice
- [CEDICT TTS](https://github.com/cjhoward/cedict-tts/blob/0155512096a645dd0cfbd88f8d135648c7beb286/README.md) by Christopher J. Howard. The MP3 files are listed as CC0 1.0 Universal by the author. This game includes a selection of the Baidu Speech synthesized files in `public/balloon/female` and `public/balloon/male`.
- The Pinyin samples in `public/balloon/ai` and teaching prompts in `public/balloon/guide` were synthesized with the same [Doubao voice](https://docs.volcengine.com/docs/doubao-voice/tone-list-3?lang=zh) as Doudou in the opening. Praat pitch resynthesis uses relative pitch contours from M01. No speech models are included.
- The user-provided M01 recordings in `public/balloon/m01` are a selection from [SCSC, the Syllable Corpus of Standard Chinese](https://multi.ucass.edu.cn/resources/info/3), Institute of Linguistics, Chinese Academy of Social Sciences. Recordings remain unmodified. Pitch data are derived with Praat. The project's code license does not grant additional rights to these recordings.
- The balloon scene uses the game's clay playground, characters and controls. The completion screen replays each earned star's Pinyin recording.

## Mandarin Pinyin Syllables & Spoken Audio
1. **`hugolpz/audio-cmn`** (`64k/syllabs/cmn-*.mp3`)
   - License: **CC-BY-SA** (Creative Commons Attribution-ShareAlike)
   - Speaker / Recorder: **Chen Wang** (Chinese syllables v2)
   - Curator: Hugo Lopez (PLIDAM, INALCO)
   - URL: https://github.com/hugolpz/audio-cmn
2. **`davinfifield/mp3-chinese-pinyin-sound`** (`mp3/*.mp3`)
   - License: **The Unlicense** (Public Domain dedication)
   - URL: https://github.com/davinfifield/mp3-chinese-pinyin-sound

## Hanzi Stroke Order & Literacy Curriculum References
- **`hanzi-writer` & `hanzi-writer-data`** (derived from **MakeMeAHanzi**)
  - License: **MIT** / **ARPHIC / LGPL** (bundled offline static character JSON under `public/data/hanzi/`)
- **`dhjz/hanzi-study`**
  - License: **MIT**
  - Usage: Reference for preschool Chinese character progression, early arithmetic, and classical poem read-along curriculum structure.
  - URL: https://github.com/dhjz/hanzi-study

## Hand Tracking, Gesture Engine & Speech Recognition Runtime
- **MediaPipe Tasks Vision** (`hand_landmarker.task` & WASM): **Apache-2.0**
- **`abouchedidxcode/open-source-hands`** (`src/kit/` gesture engine architecture, 1€ filter tuning, two-hand clap/steer/palm-tilt concepts, and synthetic hand test harness)
  - License: **MIT**
  - URL: https://github.com/abouchedidxcode/open-source-hands
- **sherpa-onnx** (`streaming-zipformer-zh-14M`): **Apache-2.0**

## Visual Assets, UI Kits & Fonts
- **Microsoft Fluent UI Emoji** (`microsoft/fluentui-emoji` — offline 3D food, prop & sticker pack synced via `scripts/v5-fetch-fluent.mjs` and `scripts/sync-visual-assets.mjs`)
  - License: **MIT**
  - URL: https://github.com/microsoft/fluentui-emoji
- **Kid-Quest v5 Soft 3D Clay Art** (`public/assets/v5/clay/`, processed via `scripts/v5-process-clay.mjs` & `scripts/v5-render-backgrounds.mjs`)
  - Original clay characters, level pedestals, HUD buttons, and island/picnic backdrops created for Kid-Quest.
- **Kenney Game Assets** (UI Pack / Game Icons — optional reference/CC0 pack)
  - License: **CC0 1.0 Universal** (Public Domain)
  - URL: https://kenney.nl/assets
- **站酷快乐体 (`ZCOOLKuaiLe-Regular.ttf`)**: **SIL Open Font License 1.1**
- **Paper-Craft Storybook Vector Art (`v3/render/Artwork.ts`)**: Original procedural/SVG art created for Kid-Quest.
