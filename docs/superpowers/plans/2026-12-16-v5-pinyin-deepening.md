# Kid-Quest v5 第 1 期（拼音全面重做与离线音频）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 Kid-Quest v5 升级为覆盖完整部编版 63 知识点（23 声母 + 24 韵母 + 16 整体认读 + 两拼/三拼/`j q x` 遇 `ü` + 四声词义对比）的 3 阶段微冒险闭环，并构建 100% 离线的真人音节与口诀音频管线。

**Architecture:** 在保留现有 `bg_*` 黏土岛美术与 6 关入口的基础上，抽离统一的 `pinyinCurriculum.ts` 课纲与 `PinyinSession.ts` 纯函数编排器，配合 Canvas2D 生成的零锯齿象形口型徽章（`PinyinArtBadge.ts`）和零文字单元切换胶囊（`UnitSelectorPill.ts`），把 `FeedGuluScene`、`TrainBlendScene`、`ToneSlideScene` 重构为“玩认 → 听辨/变奏 → 词义落地”3 阶段闭环，同时保持 `V5TestHook` 向后兼容。

**Tech Stack:** TypeScript, PixiJS v8, Vite, Vitest, Playwright, Node.js, ffmpeg, Edge TTS (`tools/tts/edge-tts.mjs`), `audio-cmn`.

## Global Constraints

- **全离线运行**：构建完成后游戏运行时零外部网络请求（所有音频、字体、模型、笔顺均在 `games/pinyin-td/public/` 本地化）。
- **3–6 岁幼儿体验**：可交互目标 ≥ 160 设计像素（1920×1080 基准），零红叉、零倒计时惩罚、零识字门槛（除拼音字母与汉字学习内容外不依赖界面文字说明）。
- **音频质量与一致**：取消 `0.23s` 生硬截断声母；小火车车厢点按必须与目标声调一致。
- **兼容性**：保持 `V5Save` 向后迁移兼容、`V5TestHook` 既有字段完整、`shells/desktop/` 安全配置及既有 33 条单测全通过。

---

### Task 1: 离线拼音真人音节与口诀配音管线全量补全

**Files:**
- Modify: `games/pinyin-td/scripts/prepare-phonics-audio.mjs`
- Create: `tools/tts/manifest-v5-pinyin.csv`
- Verify: `games/pinyin-td/public/audio/phonics/*.mp3`, `games/pinyin-td/public/audio/tts-v5/*.mp3`

**Interfaces:**
- Produces:
  - `public/audio/phonics/py_init_<23声母>.mp3`（自然轻短呼读，0.34s 柔收）
  - `public/audio/phonics/py_<单韵母><1..4>.mp3`（含 `v1..v4` 即 `ü`）
  - `public/audio/phonics/py_fin_<24韵母>.mp3` & `py_whole_<16整体认读>.mp3`
  - `public/audio/phonics/py_<36两拼+14三拼+声调对比音节>.mp3`
  - `public/audio/tts-v5/v5_py_rhyme_<id>.mp3`（63 字母口诀）与规则/引导语音

- [ ] **Step 1: 扩展 `prepare-phonics-audio.mjs` 映射表与柔和呼读包络**

更新 `CMN_SYLLABLES`、`FULL_SYLLABLE_MAP`、`INITIAL_BURST_MAP`（补齐 `zh ch sh r z c s y w` 及全复/鼻韵母代表音节、16 整体认读、两拼/三拼例词音节、声调对比词），并将 `shortInitial` 的 ffmpeg 滤镜改为 `atrim=0:0.34,afade=t=out:st=0.22:d=0.12`，版本戳升至 `version: 5`。对于 `audio-cmn` 中无独立单字的 `ong`（如 `f/h/k` 等缺字声调），在脚本中加入回退查表或利用现有 `tools/tts/edge-tts.mjs` 生成标准单音兜底，确保所有清单 100% 落地。

- [ ] **Step 2: 编写 `tools/tts/manifest-v5-pinyin.csv`**

包含 63 条字母趣味口诀（每条 ≤ 18 字，如 `v5_py_rhyme_b,b，右下半圆 b b b，听广播！`）、`j/q/x+ü` 与三拼口诀、声调词义对比词句（如 `mā 亲爱的妈妈`、`mǎ 哒哒哒的小马`）、以及三关新阶段引导台词。

- [ ] **Step 3: 执行脚本生成并校验全量静态音频**

Run:
```bash
node games/pinyin-td/scripts/prepare-phonics-audio.mjs --refresh
node tools/tts/edge-tts.mjs --manifest tools/tts/manifest-v5-pinyin.csv --outdir games/pinyin-td/public/audio/tts-v5 --concurrency 4
```
Expected: 所有音节和口诀 `.mp3` 文件均成功生成且体积 `> 1000` 字节，无下载失败项。

- [ ] **Step 4: Commit**

```bash
git add games/pinyin-td/scripts/prepare-phonics-audio.mjs tools/tts/manifest-v5-pinyin.csv games/pinyin-td/public/audio/
git commit -m "feat(v5/audio): expand offline Mandarin phonics syllables and 63 Pinyin mnemonic voice clips"
```

---

### Task 2: 完整 63 知识点课纲、9 单元学习编排器与存档/家长区兼容

**Files:**
- Create: `games/pinyin-td/src/v5/content/pinyinCurriculum.ts`
- Create: `games/pinyin-td/src/v5/learn/PinyinSession.ts`
- Modify: `games/pinyin-td/src/v5/core/Save.ts`
- Modify: `games/pinyin-td/src/v5/content/feedItems.ts`
- Modify: `games/pinyin-td/src/v5/content/trainItems.ts`
- Modify: `games/pinyin-td/src/v5/content/toneItems.ts`
- Modify: `games/pinyin-td/src/v5/scenes/ParentScene.ts`
- Test: `games/pinyin-td/src/v5/learn/pinyin-curriculum.test.ts`

**Interfaces:**
- Produces in `pinyinCurriculum.ts`:
  - `PINYIN_PHONEMES: PinyinPhoneme[]`（共 63 项：23 initial + 24 final + 16 whole）
  - `PINYIN_UNITS: PinyinUnitDef[]`（9 单元：Unit 1..9）
  - `TWO_LETTER_BLENDS: BlendItem[]`（36+ 两拼，含 `j/q/x + ü` 标记 `isJqxU: true`）
  - `THREE_LETTER_BLENDS: BlendItem[]`（14 三拼，`medial` 字段非空）
  - `TONE_CONTRAST_GROUPS: ToneContrastGroup[]`（同音四调变词义对，如 `ma / ba / yi / tu`）
  - `CONFUSABLE_GROUPS: Record<string, string[]>`
- Produces in `PinyinSession.ts`:
  - `unlockedPinyinUnit(mastery, ageBand): number`
  - `buildFeedPinyinSession(opts): FeedRoundPlan[]`（3 阶段 6 步）
  - `buildTrainPinyinSession(opts): TrainRoundPlan[]`（3 阶段 5 步，含两拼、规则/三拼、双词专列）
  - `buildTonePinyinSession(opts): ToneRoundPlan[]`（3 阶段 5 步，含单轨热身、多轨听辨、变词义）
  - `applyJqxUStripRule(initial: string, final: string): { display: string; stripped: boolean }`

- [ ] **Step 1: 编写失败的 TDD 单测 `pinyin-curriculum.test.ts`**

断言：
1. `PINYIN_PHONEMES` 精确包含 23 声母 + 24 韵母 + 16 整体认读 = 63 项且 ID 唯一；
2. 所有 `artKey` 与音频路径格式合法且存在于 `public/assets/v5/manifest.json` 与音频清单中；
3. `applyJqxUStripRule('j', 'ü')` 返回 `{ display: 'ju', stripped: true }`，而 `applyJqxUStripRule('l', 'ü')` 返回 `{ display: 'lü', stripped: false }`；
4. `buildFeedPinyinSession` 产出 3 个 phase（`intro` / `contrast` / `word`）且 `b/p/d/q` 组互为干扰项；
5. `buildTrainPinyinSession` 在 Unit 9 下产出含 `medial` 的三拼步骤及双词步骤；
6. `buildTonePinyinSession` 产出含 `ü`、多滑梯干扰调及词义对比步。

- [ ] **Step 2: 运行单测确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/v5/learn/pinyin-curriculum.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: 实现 `pinyinCurriculum.ts`、`PinyinSession.ts` 并升级 `Save.ts` / `ParentScene.ts` 与兼容导出**

- `Save.ts` 增加 `pinyinUnitOverride?: number`（保留旧版读取默认值安全回退）。
- `ParentScene.ts` 在底部显示完整拼音进度 `声母/韵母/整体认读/拼读` 统计，并支持点击切换/解锁当前拼音单元（1..9）。
- `feedItems.ts` / `trainItems.ts` / `toneItems.ts` 保留旧导出签名（如 `FEED_ITEMS`, `TRAIN_ITEMS`, `TONE_ITEMS`, `audioForFinal`）并扩展接入新课纲（例如 `TONE_ITEMS` 补全 `ü` 四声，`TRAIN_ITEMS` 扩至 36+）。

- [ ] **Step 4: 运行全量单测确认通过**

Run: `npm test --prefix games/pinyin-td`
Expected: PASS（原有 33 个 + 新增课纲/编排单测全部通过）。

- [ ] **Step 5: Commit**

```bash
git add games/pinyin-td/src/v5/content/ games/pinyin-td/src/v5/learn/ games/pinyin-td/src/v5/core/Save.ts games/pinyin-td/src/v5/scenes/ParentScene.ts
git commit -m "feat(v5/learn): add full 63-phoneme Pinyin curriculum, 9-unit progression, and 3-phase session engine"
```

---

### Task 3: Canvas2D 拼音象形徽章与零文字单元切换胶囊 UI

**Files:**
- Create: `games/pinyin-td/src/v5/ui/PinyinArtBadge.ts`
- Create: `games/pinyin-td/src/v5/ui/UnitSelectorPill.ts`
- Test: `games/pinyin-td/src/v5/ui/pinyin-ui.test.ts`

**Interfaces:**
- Produces in `PinyinArtBadge.ts`:
  - `getMnemonicHintSpec(phonemeId: string): { glyph: string; motif: string; accent: number }`（纯函数可单测）
  - `createMnemonicBadgeTexture(phonemeId: string): Texture`（Canvas2D 绘制软萌象形插画贴片，带内存缓存）
  - `createToneFlagTexture(tone: 1 | 2 | 3 | 4, color: number): Texture`（绘制直观的平/升/拐/降曲线旗帜）
- Produces in `UnitSelectorPill.ts`:
  - `UnitSelectorPill` Pixi 容器类：顶部左侧/居中紧凑圆角木框，点击展开 9 单元纯字母/图标小气泡（已解锁单元明亮可点、未解锁单元带软萌云朵微透明，家长/探索点击切换后回调刷新当前关卡）。

- [ ] **Step 1: 编写失败的单测 `pinyin-ui.test.ts`**

测试 `getMnemonicHintSpec` 对全部 63 个 `PINYIN_PHONEMES` 均有非空 `motif` 与合法颜色值；测试 `UnitSelectorPill` 在 jsdom/node 下几何布局坐标计算无重叠且点击回调正确触发。

- [ ] **Step 2: 运行单测确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/v5/ui/pinyin-ui.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `PinyinArtBadge.ts` 与 `UnitSelectorPill.ts`**

确保 Canvas2D 仅在 `typeof document !== 'undefined'` 时绘图，在无 DOM 单测环境下优雅返回 `Texture.EMPTY`。

- [ ] **Step 4: 运行单测确认通过**

Run: `npm test --prefix games/pinyin-td`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add games/pinyin-td/src/v5/ui/PinyinArtBadge.ts games/pinyin-td/src/v5/ui/UnitSelectorPill.ts games/pinyin-td/src/v5/ui/pinyin-ui.test.ts
git commit -m "feat(v5/ui): add Canvas2D Pinyin mnemonic badges, tone flags, and zero-text unit selector pill"
```

---

### Task 4: 重构关卡一「喂咕噜」为 3 阶段拼音感知与辨音食谱

**Files:**
- Modify: `games/pinyin-td/src/v5/scenes/FeedGuluScene.ts`
- Modify: `games/pinyin-td/src/v5/main.ts`（如需扩展 `FeedDebugState`）

**Interfaces:**
- Consumes: `PinyinSession.buildFeedPinyinSession`, `PinyinArtBadge.createMnemonicBadgeTexture`, `UnitSelectorPill`.
- Produces: `FeedDebugState`（保持 `round / totalRounds / tier / targetId / mouth / slots / locked / finished`，新增 `phase: 'intro' | 'contrast' | 'word' | 'food'` 与 `unitId: number`）。

- [ ] **Step 1: 在 `FeedGuluScene.ts` 接入 `UnitSelectorPill` 与 3 阶段 6 步编排**

- 若 `save.tierOverride === 1` 保持食物启蒙体验；默认/进阶进入拼音单元闭环：
  - **Phase 1 (`intro`)**：展示当前单元主打字母大饼干 + 左上角象形小徽章；点击饼干播「呼读 + 顺口溜」；拖进咕噜嘴里嚼食冒星。
  - **Phase 2 (`contrast`)**：专出 `b/p/d/q`、`zh/z`、`n/l`、`an/ang` 等双胞胎干扰项（依 `AGE_PROFILES` 控制 2/3 个选项及 `5–6 岁` 隐藏锚点角标），拖错播温和对比口诀并走三级脚手架。
  - **Phase 3 (`word`)**：思考泡泡展示目标实物（如小马/西瓜/梨子），语音问“找找它的声母/音节吧！”，喂对后弹出 3D 实物彩蛋。
- 同步适配 `getVoiceCandidates()` 与隔空抓拖 `makeDraggable`。

- [ ] **Step 2: 运行类型检查、Lint 与单测**

Run: `npm run type-check --prefix games/pinyin-td && npm run lint --prefix games/pinyin-td && npm test --prefix games/pinyin-td`
Expected: PASS with 0 errors.

- [ ] **Step 3: Commit**

```bash
git add games/pinyin-td/src/v5/scenes/FeedGuluScene.ts games/pinyin-td/src/v5/main.ts
git commit -m "feat(v5/feed): upgrade FeedGulu to 3-phase Pinyin recognition, confusable contrast & word-sound linking"
```

---

### Task 5: 重构关卡二「拼音小火车」为两拼 / 三拼 / `j q x + ü` 魔法列车

**Files:**
- Modify: `games/pinyin-td/src/v5/scenes/TrainBlendScene.ts`

**Interfaces:**
- Consumes: `PinyinSession.buildTrainPinyinSession`, `applyJqxUStripRule`, `UnitSelectorPill`.
- Produces: `TrainDebugState`（保留原字段，新增 `phase: 'two' | 'rule_or_three' | 'word_train'`、`stepInRound: number`、`needsMedial: boolean`、`juxTransform: boolean`）。

- [ ] **Step 1: 修复车厢带调发音一致与碰撞合体动效**

- 下方每节韵母车厢直接绘制带调字母（如 `ǎ`、`uā`），`onTap` 时严格播放对应带调音节 `slot.audioPath`。
- 挂钩成功时触发车头与车厢“相碰微弹→紧扣冒星”动画，随后让对应 3D 实物 Sprite 跳上车厢欢呼。

- [ ] **Step 2: 实现三拼双节挂接、`j/q/x+ü` 擦眼泪去点特效与双词专列**

- **`j/q/x + ü` 魔法**：当 `juxTransform === true` 时，备选车厢的 `ü` 上方带两颗蓝晶晶小水滴特效，挂钩瞬间两滴水化为星星飞散，字母平滑切换为不带点的 `u` 拼出 `jū/jú/qū/xū` 并播放去点口诀。
- **三拼双节挂接**：当 `item.medial` 存在时，先从货架把介母小车厢（`i/u/ü`）挂到 1 号钩（播 `g-u`），车尾再亮出 2 号钩，继续把韵母车厢（`ā`）挂上完成 `g-u-ā → guā`。
- **双词专列（Phase 3）**：终点关卡连续拼两节熟词音节（如 `xī` + `guā`），合成双节豪华长列车开向终点领贴纸。

- [ ] **Step 3: 运行类型检查、Lint 与单测**

Run: `npm run type-check --prefix games/pinyin-td && npm run lint --prefix games/pinyin-td && npm test --prefix games/pinyin-td`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**

```bash
git add games/pinyin-td/src/v5/scenes/TrainBlendScene.ts
git commit -m "feat(v5/train): fix carriage tone audio, add j/q/x+u magic, 3-letter blending, and 2-syllable word train"
```

---

### Task 6: 重构关卡三「声调滑滑梯」为单轨热身 + 多轨听辨 + 词义变魔术

**Files:**
- Modify: `games/pinyin-td/src/v5/learn/TonePath.ts`
- Modify: `games/pinyin-td/src/v5/scenes/ToneSlideScene.ts`
- Test: `games/pinyin-td/src/v5/learn/m2-learn.test.ts`

**Interfaces:**
- Produces in `TonePath.ts`:
  - `ToneLaneRect` + `sampleLaneCurve(tone, laneRect, steps)` + `pointAtLaneT(tone, laneRect, t)` + `projectAlongLane(pt, tone, laneRect, currentT, corridorPx)`（保留原 `sampleToneCurve` / `pointAtT` / `projectAlongTone` 默认全屏接口零破坏）。
- Produces in `ToneSlideScene.ts`:
  - `SlideDebugState`（保留原字段，新增 `phase: 'warmup' | 'pick' | 'meaning'`、`tracks?: Array<{ tone: ToneNumber; isTarget: boolean; curve: Point2D[] }>`）。

- [ ] **Step 1: 编写 `TonePath.ts` 多轨几何投影单测**

在 `m2-learn.test.ts` 新增测试用例验证 `pointAtLaneT` 与 `projectAlongLane` 在上下双轨/三轨区域内的正确投影与不越界。

- [ ] **Step 2: 运行单测确认失败**

Run: `npx --prefix games/pinyin-td vitest run src/v5/learn/m2-learn.test.ts`
Expected: FAIL

- [ ] **Step 3: 实现 `TonePath.ts` 多轨工具并升级 `ToneSlideScene.ts`**

- **Phase 1 (`warmup`)**：单轨调感练习（补入 `ǖ ǘ ǚ ǜ`），加入起滑小平台与地形标志。
- **Phase 2 (`pick`)**：启用 `v5_slide_pick`！同屏上下错落渲染 2 条（3–4 岁）或 3 条（4–6 岁）不同调型彩色滑梯，左侧统一起点停放豆豆；每条滑梯右端挂纯图形声调旗帜（`createToneFlagTexture`）；播报目标音后，孩子拉着豆豆去滑对的那条滑梯；若拉进错误滑梯，该滑梯微震弹回并先播“这是 X 声哦”，随后走脚手架高亮目标滑梯。
- **Phase 3 (`meaning`)**：同音不同调对比（如 `mā 妈妈` vs `mǎ 小马`），滑完瞬间终点宝箱蹦出对应 3D 实物图片并朗读词句。

- [ ] **Step 4: 运行全量单测、类型检查与 Lint**

Run: `npm run type-check --prefix games/pinyin-td && npm run lint --prefix games/pinyin-td && npm test --prefix games/pinyin-td`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add games/pinyin-td/src/v5/learn/TonePath.ts games/pinyin-td/src/v5/learn/m2-learn.test.ts games/pinyin-td/src/v5/scenes/ToneSlideScene.ts
git commit -m "feat(v5/slide): add u-umlaut tones, multi-track tone listening discrimination, and homophone magic reveal"
```

---

### Task 7: 第 1 期 E2E 全真机链路验证、桌面构建与文档闭环

**Files:**
- Modify: `games/pinyin-td/e2e/v5-usability-audit.mjs`

- [ ] **Step 1: 升级 E2E 审计脚本覆盖第 1 期全环节**

在 `v5-usability-audit.mjs` 中新增/更新断言：
1. `FeedGulu`：验证 `intro` / `contrast` / `word` 阶段流转，错误拖拽弹回脚手架；
2. `TrainBlend`：验证点按车厢播放一致、两拼、`j/q/x+ü` 魔法去点、三拼双节挂接与双词专列；
3. `ToneSlide`：验证 `warmup` 单轨 + `pick` 多轨辨音（滑错弹回不误过关，滑对晋级）+ `meaning` 词义宝箱；
4. 严格屏蔽外网，`console.error === 0` 且 HTTP `>= 400` 数为 `0`。

- [ ] **Step 2: 运行完整构建与 E2E 审计**

Run:
```bash
npm run type-check --prefix games/pinyin-td
npm run lint --prefix games/pinyin-td
npm test --prefix games/pinyin-td
npm run build:desktop --prefix games/pinyin-td
```
并启动本地 Vite/Preview 服务运行 `node games/pinyin-td/e2e/v5-usability-audit.mjs`。
Expected: 全部单测、类型、Lint、桌面打包通过，E2E 全项 ✅ PASS 且截图正常。

- [ ] **Step 3: Commit**

```bash
git add games/pinyin-td/e2e/v5-usability-audit.mjs
git commit -m "test(v5/e2e): verify 3-phase Pinyin overhaul, audio integrity, and zero offline errors"
```
