# 豆豆岛方案 A 完整性重构交接单（feat/v4-pixi-matter-overhaul）

- **任务 ID**：`2026-12-10-v4-pixi-matter-storybook-overhaul`（Round 1）
- **目标分支**：`feat/v4-pixi-matter-overhaul`（基于 `master` 增量开发，未合并 `master`）
- **核心架构**：`PixiJS v8` + `Matter.js` + `60fps 骨骼状态机活角色（LiveMascotRig）` + `MaskTransition / ResultStars 商业级游戏壳层`

## 本轮核心交付清单

1. **统一 PixiJS v8 游戏引擎与商业级过场壳层**
   - `games/pinyin-td/src/v3/engine/PixiStage.ts`：统一 WebGL2 舞台封装，内置 TV 低功耗 DPR 控制、微震屏（`shake`）、击中顿帧（`hitStop`）、本地离线 3D 贴图缓存加载与 jsdom 零报错静默降级。
   - `games/pinyin-td/src/v3/engine/MaskTransition.ts`：借鉴 `pixijs/open-games`，实现丝滑圆形光圈过场遮罩。
   - `games/pinyin-td/src/v3/scenes/minigames/SceneTypes.ts`：升级 `openWinModal` 为逐颗弹跳三星（`ResultStars`）+ 交错音效 + 浮动物品奖励盒。
   - `games/pinyin-td/vite.config.ts`：为 `pixi` 与 `matter` 拆分独立生产分包。

2. **5 座主题岛 PixiJS v8 多层视差绘本大地图**
   - `games/pinyin-td/src/v3/render/IslandBackdropPixi.ts` & `WorldMapScene.ts`：彻底替换双色 CSS 背景与静态方框云朵，为森林、山谷、果园、海湾、探索岛分别构建多层视差山峦、太阳光芒、体积飘云、动态风车、摇曳果树、海浪帆船灯塔、热气球与环境粒子，支持指针/体感微视差运镜。

3. **60fps 骨骼/状态机“活角色”系统（豆豆 & 咕噜）**
   - `games/pinyin-td/src/v3/engine/LiveMascotRig.ts`：连续呼吸挤压、自然眨眼、耳朵/小角微摆、360° 眼球与头部追踪、麦克风 RMS 实时口型联动、张嘴吞食与跳跃撒花。
   - 已接入 `WorldMapScene`（豆豆）、`FeedMonsterScene`（咕噜眼神跟随选项+咀嚼弹跳）与 `BubbleSpeakScene`（豆豆口型联动+彩虹声波可视化）。

4. **Matter.js 真实刚体物理四大旗舰玩法 + 绘本公路驾驶舱**
   - `FruitSlicePixiScene.ts`（`fruit_slice` + `steer_drive`）：切中水果真实分裂为两半旋转飞出 + 果汁飞溅 + 微震屏与 65ms 顿帧；驾驶舱升级为绘本公路、滚动标线、路边摇曳树木与卡通敞篷车。
   - `BalanceScalePixiScene.ts`（`balance_scale`）：真实支点约束杠杆 + 重力水果掉落弹跳 + 选对数字雨点般落果平衡发光。
   - `TiltMazePixiScene.ts`（`tilt_maze`）：手掌倾角/指针/方向键实时驱动 `Matter.Engine` 重力矢量、木纹迷宫墙壁弹性反弹与发光弹珠拖尾。
   - `ShapeCastlePixiScene.ts`（`shape_castle`）：阳光沙滩沙堡 + 物理重力沙砖，支持直接拖拽磁吸嵌入城堡窗户（同时保留低龄单点兜底）。

## 本地验收指引

由于新增了 `pixi.js` 与 `matter-js` 依赖，请本地 Agent 执行：
1. `cd games/pinyin-td && npm install`
2. `node scripts/sync-visual-assets.mjs`（一键同步 37 枚 MIT 协议离线 Fluent 3D 图标到 `public/assets/v3/icons/`）
3. `node tools/handoff/verify-remote-task.mjs run --include-optional`
