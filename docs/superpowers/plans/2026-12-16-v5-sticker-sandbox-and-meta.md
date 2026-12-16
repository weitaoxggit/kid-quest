# Kid-Quest v5 第 3 期（贴纸互动舞台与元循环深化）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 升级贴纸册为支持图鉴/互动小舞台双模式的 Sago Mini 式玩具屋，丰富地图角色彩蛋，并在家长区呈现全维学情报告与防沉迷时长调节。

**Architecture:** 在 `Save.ts` 增量加入向后兼容的 `stickerStage` 状态，`stickers.ts` 扩充至 18 张带配音贴纸，重构 `StickerBookScene.ts` 实现“图鉴/舞台”切换与拖放持久化，升级 `MapScene.ts` 与 `ParentScene.ts`，最后跑通全量测试与 E2E 审计。

**Tech Stack:** TypeScript, PixiJS v8, Vitest, Playwright, Edge TTS.

---

### Task 1: 生成 18 张贴纸与舞台互动静态配音
- Create: `tools/tts/manifest-v5-phase3.csv`
- Run: `node tools/tts/edge-tts.mjs --manifest tools/tts/manifest-v5-phase3.csv --outdir games/pinyin-td/public/audio/tts-v5 --concurrency 6`

### Task 2: 贴纸库扩至 18 张 + `Save.ts` 舞台状态迁移单测
- Modify: `games/pinyin-td/src/v5/content/stickers.ts`
- Modify: `games/pinyin-td/src/v5/core/Save.ts`
- Modify: `games/pinyin-td/src/v5/core/core.test.ts`（覆盖 `stickerStage` 序列化与损坏容错）

### Task 3: 重构 `StickerBookScene.ts` 为「图鉴 + 互动玩具小舞台」
- Modify: `games/pinyin-td/src/v5/scenes/StickerBookScene.ts`（支持图鉴/舞台双切换、自由拖放摆放持久化、咕噜喂食互动彩蛋、点按贴纸配音与清空舞台）

### Task 4: 深化 `MapScene.ts` 彩蛋与 `ParentScene.ts` 全维学情面板
- Modify: `games/pinyin-td/src/v5/scenes/MapScene.ts`（增设咕噜互动伙伴与彩蛋惊喜）
- Modify: `games/pinyin-td/src/v5/scenes/ParentScene.ts`（分项掌握率卡片、薄弱项提示与护眼时长调节按钮）

### Task 5: 第 3 期全量测试、E2E 审计与文档收尾
- Modify: `games/pinyin-td/e2e/v5-usability-audit.mjs`（新增贴纸册舞台拖放与图鉴切换验证、家长时长切换验证）
- Run: `type-check`, `lint`, `test`, `build:desktop`, Playwright audit.
