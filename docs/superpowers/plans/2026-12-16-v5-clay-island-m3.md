# v5 豆豆黏土岛 · M3 收官实施计划（数果果 + 形状拼拼乐 + 手势与语音多模态交互）

**Goal:** 解锁并交付最后两关「数果果」（Stop 5）与「形状拼拼乐」（Stop 6），并把**零报错、不遮挡、幼教友好**的离线摄像头手势与麦克风语音互动统一融入全部 6 个关卡。

**Architecture:**
- 新增 `src/v5/input/HandBridge.ts`（离线 MediaPipe HandLandmarker + 1€ 自适应低通滤波 + 手指计数 + 合成 `PointerEvent` 隔空抓拖 + 画布内 3D 黏土魔法手光标与捏合光环）和 `src/v5/input/VoiceBridge.ts`（离线 WebAudio `AnalyserNode` 语音能量彩虹波 + 可选浏览器语音识别直通作答，严禁连死 WebSocket）。
- 全部纯算法（`OneEuroFilter`、`countRaisedFingers`、`matchSpokenAlias`、`isShapeSlotMatch`）先写单测。
- HUD 左上/右上保持极简零文字，增加柔和的 3D 黏土「手势」与「麦克风」状态按钮（仅点按开启，家长区也可控制），无摄像头或无麦克风时静默降级、零控制台报错。

---

### Task 1: M3 素材与配音
- 生成 `tools/tts/manifest-v5-m3.csv` → `public/audio/tts-v5/*.mp3`（1–10 计数、形状名称、数果果/拼拼乐引导与夸奖、语音/手势表扬）。
- 制作 `bg_orchard.webp`（同源 3D 黏土果园大树 + 阳光草坪）、`bg_shapes.webp`（同源 3D 黏土积木草坪工作台）、`prop_basket.png`（真 3D 黏土编织水果篮）、`btn_hand.png`、`btn_mic.png` 并更新 `manifest.json`。

### Task 2: 幼儿多模态手势 & 语音引擎（`HandBridge` + `VoiceBridge` + `HandCursorOverlay`）
- **手势**：
  - 隔空张手移动 3D 黏土魔法手光标（带金色星尘拖尾，彻底取消旧版绿色调试摄像头盒）；
  - 捏合/握拳自动合成真实 `pointerdown / pointermove / pointerup`，**6 个关卡原生全通用**；
  - 地图悬停 1.1 秒自动触发进入关卡（关卡内禁用返回按钮悬停防误退）；
  - 原生 `fingers` 事件（稳定 280ms 确认 1–5 根手指），供「数果果」伸手指直接飞苹果进篮子！
  - 支持 `?e2e` 合成手势注入（`window.__v5.injectHand(...)`）方便自动化 E2E 完整测试！
- **语音**：
  - 本地 WebAudio `AnalyserNode` 实时检测音量，孩子大声跟读时画布底部跳起可爱彩虹声波并触发豆豆点赞爆星；
  - 可选 `SpeechRecognition` 识别到当前目标词（水果、数字、形状、汉字）时自动触发对应游戏动作（如念“苹果”苹果直接飞入咕噜嘴里、念“三角形”积木飞入凹槽）。
- 单测覆盖：1€ 滤波、伸手指计数（0–5）、语音别名匹配。

### Task 3: 第 5 关 · 数果果（`CountOrchardScene.ts` + `content/countItems.ts`）
- 阳光果树上结满 3D 水果，孩子把水果一个个**拖进**下方黏土编织果篮（或直接对着镜头伸出对应数量手指 / 喊出数字），每放进一个果篮 Q 弹跳起、大声报数 `1! 2! 3!...`，凑齐目标数量果篮欢呼爆星！
- 覆盖数字 1–10（3–4 岁 1–5，4–5 岁 1–7，5–6 岁 2–10），5 轮过关发贴纸。

### Task 4: 第 6 关 · 形状拼拼乐（`ShapeCastleScene.ts` + `content/shapeItems.ts`）
- 5 座由基础几何图形（圆形、正方形、三角形、星星、长方形）组成的 3D 黏土积木作品：小房子、小火箭、太阳城堡、小帆船、机器人！
- 孩子把下方木盘里五彩立体 3D 黏土形状拖进上方发光剪影槽（或大声喊出形状名称），每拼上一块清脆弹响，整座作品拼完瞬间「活起来」欢呼动画（火箭升空、小船摇曳、房子烟囱冒爱心！）+ 5 轮发贴纸！

### Task 5: 解锁全岛 6 关、HUD 多模态按钮、家长区总览与全量测试
- `MapScene.ts` 解锁全部 6 关（1–6 关全亮，集齐 18 颗金星触发展示全岛皇冠烟花彩蛋！）。
- `Hud.ts` 与 `ParentScene.ts` 支持一键切换手势/语音并汇总全部 6 关学习进度。
- 全量跑 `type-check`、`lint`、`vitest`、`build:desktop`，扩充 `e2e/v5-m3-verify.mjs` 实操测试第 5 关、第 6 关、虚拟手势隔空抓拖 + 伸手指计数 + 语音能量波 + 全岛 6 关 18 星状态，逐张目视审查确保完美收官！
