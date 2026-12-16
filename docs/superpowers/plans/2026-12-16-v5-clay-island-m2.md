# v5 豆豆黏土岛 · M2 实施计划

**Goal:** 解锁并交付 M2 三大“玩法动词”核心关卡（拼音小火车、声调滑滑梯、汉字魔法画），保持 100% 统一真 3D 黏土美术、零文字操作与无错学习体验，并在全部验证通过后归档旧版 v3。

**Architecture:** 复用 v5 核心引擎（PixiJS v8 + Tween + Layout 边缘延展 + Mastery + Scaffold + DragController + Voice/Sfx），把轨道滑行投影（`TonePath.ts`）和汉字笔顺匹配（`StrokeMatcher.ts`）拆成纯函数，先行单测再接场景。

## Global Constraints
- 运行时零外网依赖，所有图片、笔顺 JSON、MP3 均打包在 `public/` 下。
- 零文字 UI（仅学习内容本身的拼音字母、声调符号、汉字除外）。
- 目标 ≥ 160 设计像素，答错零惩罚（弹回 → 高亮 → 小手示范）。
- 分支：`feat/v5-redesign`，禁止合并 `master`。

---

### Task 1: M2 3D 黏土美术、Fluent 配图与离线童声配音
- 生成 3 张 16:9 真 3D 黏土背景（`bg_train`、`bg_playground`、`bg_studio`）+ 3 个黏土精灵（`train_engine`、`train_car`、`magic_brush`），统一经 `scripts/v5-process-clay.mjs` 抠图压缩至 WebP/PNG。
- 扩充 `scripts/v5-fetch-fluent.mjs` 下载 M2 象形字与拼读配图（太阳、月亮、山、水滴、火、大树、小马、大象、小鸡、嫩芽等）。
- 生成 `tools/tts/manifest-v5-m2.csv` → `public/audio/tts-v5/*.mp3`（3 个新玩法的语音引导、四声示范与象形变身赞美词）。

### Task 2: 拼音小火车（`TrainBlendScene.ts` + `content/trainItems.ts`）
- 声母火车头在左、2–3 节韵母车厢在右侧待命；拖对车厢磁吸挂接（`CLANK!`）→ 依次弹跳发声 `b` → `a` → `ba` → 弹出 3D 物品彩图 → 火车鸣笛冒蒸汽开走。
- 三级无错脚手架 + 6 秒空闲温柔提醒 + Leitner 掌握度 + 5 题发贴纸。

### Task 3: 声调滑滑梯（`ToneSlideScene.ts` + `learn/TonePath.ts` + `content/toneItems.ts`）
- 纯函数 `TonePath.ts`：定义 4 种声调滑梯贝塞尔/折线轨道（1 声平、2 声扬、3 声拐弯、4 声降）与宽容磁吸投影 `projectAlongPath(pt, path, currentT, corridor)`（单测覆盖）。
- 孩子拖着豆豆沿发光星轨滑行，实时 WebAudio 滑音随高度起伏，到达终点飞跃爆星 + 播放标准四声读音；4–6 岁后两题加入双滑梯听音辨调。

### Task 4: 汉字魔法画（`HanziMagicScene.ts` + `learn/StrokeMatcher.ts` + `content/hanziItems.ts`）
- 纯函数 `StrokeMatcher.ts`：解析 MakeMeAHanzi `medians` 并做幼儿宽容笔顺进度判定（`advanceStrokeProgress`，允许 130px 宽通道，单测覆盖）。
- 12 个 2–4 画象形字（`日 月 山 水 火 木 口 人 大 小 马 土`），逐笔描出金色魔法笔迹与星尘，落笔瞬间整字变形爆出对应 3D 实物动画 + 欢呼豆豆读词。

### Task 5: 解锁地图 2–4 关、扩展家长区进度 & 归档 v3
- `MapScene.ts` 开放前 4 关（`feed_gulu / train / slide / hanzi`），每关独立展示通关三星，仅 5–6 关留云雾待 M3。
- `ParentScene.ts` 展示 4 关掌握进度概览。
- 归档 `src/v3` 及仅剩的 6 个 `src/quest` 文件至 `_archive/pinyin-td-src/`，收口 `src/main.ts` 直入 v5。

### Task 6: 全面测试与目视验收
- `type-check`、`lint`、`vitest`（含 `TonePath` 与 `StrokeMatcher` 新单测）、`build:desktop`。
- 扩充 `e2e/v5-verify.mjs` 实操测试全部 4 关的真实鼠标拖拽/滑行/描红并截取全场景实机图，逐张目视审查修复任何瑕疵。
