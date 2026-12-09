# 幼儿免鼠标「听→读→动」与手势/退出重构实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复桌面全屏缺少退出、手势失效与未沿用调优算法的问题，并打造适合 4–6 岁幼儿的明显动态图标与免鼠标「听→读→手跟着动」交互闭环。

**Architecture:** 保留现有 `games/pinyin-td/src/quest/` 3D 糖果世界与 5 大场景，通过 `shells/desktop/preload.cjs` 打通桌面安全退出并修复 `.wasm` MIME；将调优后的手势响应模型封装为 `QuestGestureCursor.ts` 与升级版 `InputRouter.ts`；在 UI 与场景层注入 `GestureCoachBadge.ts` 动态示范图标及自动语音/ASR 并行闭环。

**Tech Stack:** TypeScript, Vite, Electron (`contextBridge`/`ipcMain`), MediaPipe HandLandmarker, Three.js, HanziWriter, Vitest, Playwright.

## Global Constraints
- 儿童端严禁依赖识字正文与鼠标精确点击，主操作目标尺寸 ≥ `76×76px`。
- 禁止使用 `alert`/`confirm` 等原生弹窗阻断交互；无摄像头或无 ASR 服务时必须静默/温和降级且 0 控制台错误。
- `shells/desktop/` 必须保持 `contextIsolation: true`、`nodeIntegration: false`。
- 所有新逻辑遵循 TDD（先写失败测试 → 确认失败 → 最小实现 → 通过验证）。

---

### Task 1: 修复桌面退出桥与静态服务器 MIME 类型

**Files:**
- Create: `shells/desktop/preload.cjs`
- Modify: `shells/desktop/main.cjs`
- Create: `games/pinyin-td/src/quest/core/AppShell.ts`
- Test: `games/pinyin-td/src/quest/core/core.test.ts`

**Interfaces:**
- Produces: `window.kidDesktop?: { isDesktop: boolean; quitApp: () => Promise<void> }`, `exitApplication(): Promise<'desktop' | 'capacitor' | 'fullscreen' | 'browser'>`

- [ ] **Step 1: Write failing unit tests for `exitApplication()` covering desktop bridge, Capacitor App plugin, fullscreen exit, and browser fallback**
- [ ] **Step 2: Run `npm run test -- src/quest/core/core.test.ts` to verify FAIL**
- [ ] **Step 3: Implement `shells/desktop/preload.cjs`, update `shells/desktop/main.cjs` (MIME `.wasm/.mjs/.task/.tflite/.ttf` + `kidquest:quit` IPC + `preload`), and implement `AppShell.ts`**
- [ ] **Step 4: Run `npm run test -- src/quest/core/core.test.ts` and `npm run type-check` to verify PASS**

---

### Task 2: 扩展 `SaveStore` 与 `InputRouter` 手势响应度参数

**Files:**
- Modify: `games/pinyin-td/src/quest/core/SaveStore.ts`
- Modify: `games/pinyin-td/src/quest/input/InputRouter.ts`
- Test: `games/pinyin-td/src/quest/core/core.test.ts`
- Test: `games/pinyin-td/src/quest/input/gesture.test.ts`

**Interfaces:**
- Produces: `QuestSave.gestureGain` (`1.3 | 1.7 | 2.1`), `defaultQuestSave().gestureOn === true`, `InputRouter.setGain(gain: number)`, `InputRouter` events `'fistProgress'` (`{ progress: number }`) & `'swipe'` (`{ dir: 'left' | 'right' }`), `palm`-anchored pointer mapping (`0.04..0.96` crop + gain).

- [ ] **Step 1: Write failing tests in `core.test.ts` (default `gestureOn: true`, `gestureGain: 1.7`, migration) and `gesture.test.ts` (`setGain`, `0.04..0.96` mapping, `palm` stability over `pointer`, `fistProgress`, `swipe`)**
- [ ] **Step 2: Run `npm run test -- src/quest/core/core.test.ts src/quest/input/gesture.test.ts` to verify FAIL**
- [ ] **Step 3: Update `SaveStore.ts` and `InputRouter.ts`**
- [ ] **Step 4: Run tests to verify PASS**

---

### Task 3: 实现高响应度糖果大光标 `QuestGestureCursor`（磁吸/预测/自适应停留/悬停触发）

**Files:**
- Create: `games/pinyin-td/src/quest/input/QuestGestureCursor.ts`
- Test: `games/pinyin-td/src/quest/input/cursor.test.ts`

**Interfaces:**
- Produces: `QuestGestureCursor` class accepting `HandFrame`, performing `55ms` velocity prediction, `SMOOTH=0.7` interpolation, target snapping (`112px` radius, `0.24` large / `0.44` small, `0.45` fast-pass dampening), adaptive dwell (`440/580/760ms`), speed gate (`> 0.5`), `420ms` hand-loss grace, `.is-gesture-hover` + `quest:gesture-hover` event dispatch, pinch immediate click, and fist progress bar updates.

- [ ] **Step 1: Write failing unit tests in `cursor.test.ts` covering snap, velocity prediction, adaptive dwell timing, fast-motion dwell gate, 420ms loss grace, pinch activation, and hover event dispatch**
- [ ] **Step 2: Run `npm run test -- src/quest/input/cursor.test.ts` to verify FAIL**
- [ ] **Step 3: Implement `QuestGestureCursor.ts`**
- [ ] **Step 4: Run `npm run test -- src/quest/input/cursor.test.ts` to verify PASS**

---

### Task 4: 改造大厅、家长设置、退出确认与全局手势小窗/光标样式

**Files:**
- Modify: `games/pinyin-td/src/quest/ui/candy.css`
- Modify: `games/pinyin-td/src/quest/ui/CandyKit.ts`
- Modify: `games/pinyin-td/src/quest/ui/LobbyScreen.ts`
- Modify: `games/pinyin-td/src/quest/ui/LevelGridScreen.ts`
- Modify: `games/pinyin-td/src/quest/main.ts`
- Test: `games/pinyin-td/src/quest/ui/ui.test.ts`

**Interfaces:**
- Produces: `openExitConfirm(host, audio, onConfirmExit)`, `LobbyOptions.onExitApp`, `openParentPanel(..., onExitApp?)`, prominent `84px` animated cursor CSS, `.quest-cam-preview`, `.quest-fist-bar`, `.quest-gesture-toast`, card idle/hover bounce animations, hover auto-voice readout (`quest:gesture-hover`), auto-start `HandTracker` with `preview` + non-blocking error toast + global gesture status pill.

- [ ] **Step 1: Write failing tests in `ui.test.ts` for lobby exit button + confirmation modal, parent panel gestureGain + exit button, and gesture-hover voice trigger**
- [ ] **Step 2: Run `npm run test -- src/quest/ui/ui.test.ts` to verify FAIL**
- [ ] **Step 3: Update `candy.css`, `CandyKit.ts`, `LobbyScreen.ts`, `LevelGridScreen.ts`, and `src/quest/main.ts`**
- [ ] **Step 4: Run `npm run test -- src/quest/ui/ui.test.ts` and `npm run type-check` to verify PASS**

---

### Task 5: 场景动态手势示范图标 `GestureCoachBadge` 与幼儿「听→读→动」闭环

**Files:**
- Create: `games/pinyin-td/src/quest/ui/GestureCoachBadge.ts`
- Modify: `games/pinyin-td/src/quest/scenes/GardenDefenseScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/FruitSliceScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/HanziMagicScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/CloudCatchScene.ts`
- Modify: `games/pinyin-td/src/quest/scenes/TonePoseScene.ts`
- Test: `games/pinyin-td/src/quest/scenes/defense.test.ts`
- Test: `games/pinyin-td/src/quest/scenes/arcade.test.ts`
- Test: `games/pinyin-td/src/quest/scenes/hanzi-tone.test.ts`

**Interfaces:**
- Produces: `mountGestureCoach(host, mode: 'fusion' | 'slice' | 'trace' | 'steer' | 'fingers' | 'tone')` with auto-reveal on round start and idle re-prompt, animated SVG hand icons, `CloudCatchScene` custom SVG Gulu pet replacing emoji, `TonePoseScene` enlarged mirror + live hand-height rainbow ball + animated finger/tone guides, `HanziMagicScene` animated moving dot along active stroke, `GardenDefenseScene` automatic non-blocking ASR listening + pulsing mic indicator.

- [ ] **Step 1: Write failing tests across `defense.test.ts`, `arcade.test.ts`, and `hanzi-tone.test.ts` for animated coach badge presence & cleanup, auto ASR listening in `GardenDefenseScene` when available, Gulu SVG & steer feedback, live height ball in `TonePoseScene`, and moving stroke guide in `HanziMagicScene`**
- [ ] **Step 2: Run scene tests to verify FAIL**
- [ ] **Step 3: Implement `GestureCoachBadge.ts` and update all 5 scenes + `candy.css` keyframe animations**
- [ ] **Step 4: Run full unit test suite (`npm run test`) & `npm run type-check` to verify PASS**

---

### Task 6: 构建与端到端全流程验证（Unit + Build + Playwright E2E + Electron Desktop Smoke）

**Files:**
- Modify: `games/pinyin-td/e2e/quest-verify.mjs`

- [ ] **Step 1: Extend `e2e/quest-verify.mjs` to also verify the Lobby Exit confirmation modal, `QuestGestureCursor` magnetic dwell / hover activation, and animated gesture coach icons**
- [ ] **Step 2: Run `npm run type-check`, `npm run test`, and `npm run build` in `games/pinyin-td`**
- [ ] **Step 3: Run preview + Playwright `e2e/quest-verify.mjs`, `e2e/smoke.mjs`, `e2e/tv-input.mjs` and inspect screenshots/results (0 errors, 0 HTTP 404)**
- [ ] **Step 4: Verify Electron desktop shell (`KIDQUEST_SMOKE=...`) loads cleanly with `.wasm` MIME support**
