# Kid-Quest v5 第 2 期（汉字、数数与形状深化）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 深化「汉字魔法画」「数果果」「形状拼拼乐」三大关卡为 3 阶段微冒险闭环，并补齐 30 汉字及合体组词、十格补数平分、9 套造物与干扰辨形互动。

**Architecture:** 为三大模块分别抽离纯函数课程编排与数据校验单测，Canvas2D 绘制象形叠底/十格阵视觉提示，在场景中通过轻量 phase 状态机切换阶段，保持 `V5TestHook` 与原有 Round 0 E2E 协议完全兼容。

**Tech Stack:** TypeScript, PixiJS v8, Vitest, Playwright, Edge TTS, MakeMeAHanzi offline JSON.

---

### Task 1: 生成第 2 期新增静态离线配音
- Create: `tools/tts/manifest-v5-phase2.csv`
- Run: `node tools/tts/edge-tts.mjs --manifest tools/tts/manifest-v5-phase2.csv --outdir games/pinyin-td/public/audio/tts-v5 --concurrency 6`
- Verify: 全部 MP3 成功生成、无失败项。

### Task 2: 汉字魔法画深化（30 字库 + 象形底纹 + 合体魔法 + 组词）
- Modify: `games/pinyin-td/src/v5/content/hanziItems.ts`（扩展至 30 字 + `HANZI_COMBINES` + `HANZI_WORD_PUZZLES`）
- Create: `games/pinyin-td/src/v5/learn/phase2-curriculum.test.ts`（TDD 验证 30 字 JSON 文件全部存在、所有 artKey & 音频路径存在、合体与组词编排纯函数）
- Create: `games/pinyin-td/src/v5/ui/HanziPictographArt.ts`（Canvas2D 淡雅象形轮廓底纹纹理）
- Modify: `games/pinyin-td/src/v5/scenes/HanziMagicScene.ts`（3 阶段 5 步：`trace` → `combine` → `word`）

### Task 3: 数果果深化（十格阵 + 接着数补篮 + 公平分果果）
- Modify: `games/pinyin-td/src/v5/content/countItems.ts`（`buildCountSessionPlan` 生成 `pick` / `fill` / `share` 3 阶段 5 步）
- Modify: `games/pinyin-td/src/v5/scenes/CountOrchardScene.ts`（实现十格点阵、开局自带 `alreadyInBasket` 补数、双人盘平均分果果及完整多模态/DebugState 适配）

### Task 4: 形状拼拼乐深化（9 套造物 + 干扰积木 + 互动玩具复活）
- Modify: `games/pinyin-td/src/v5/content/shapeItems.ts`（扩至 9 套造型 + `buildShapeSession` + 干扰积木选择）
- Modify: `games/pinyin-td/src/v5/scenes/ShapeCastleScene.ts`（3 阶段 `build` / `discriminate` / `toybox` 可点按玩耍阶段）

### Task 5: 第 2 期全量测试、E2E 扩展与构建提交
- Modify: `games/pinyin-td/e2e/v5-usability-audit.mjs`（补充汉字合体/组词、数果果补篮/分果、形状干扰辨形/互动玩具 E2E 断言）
- Run: `type-check`, `lint`, `test`, `build:desktop`, Playwright audit.
