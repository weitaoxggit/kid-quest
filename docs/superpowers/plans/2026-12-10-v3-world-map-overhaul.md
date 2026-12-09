# Kid-Quest v3（豆豆岛奇幻大冒险）架构收口、视觉升级与开源整合实施计划

- **日期**：2026-12-10
- **分支**：`feat/v3-pixi-overhaul`
- **适用范围**：`games/pinyin-td/src/v3/`、`games/pinyin-td/src/main.ts`、`games/pinyin-td/scripts/`、`CREDITS.md`
- **目标**：解决原有三套前端分裂、页面质感偏后台化、场景交互偏“点选项试卷”的核心痛点，融合优质开源项目设计（`open-source-hands`、`FeedTheMonsterJS`、`pixijs/open-games`、`dhjz/hanzi-study`、`microsoft/fluentui-emoji`、`Kenney CC0`），构建面向 3–6 岁儿童的 **5 大主题岛 × 30 关 S 形大地图闯关体验**。

---

## 1. 全局设计约束与合规边界

1. **幼儿交互硬指标（3–6 岁三档：`junior` / `middle` / `senior`）**
   - 核心按钮与目标物尺寸 ≥ `96×96px`（1920×1080 基准）；
   - 零文字门槛：儿童端去掉所有说明段落，依靠角色示范 + 动效 + 语音驱动；
   - 零惩罚：无红叉、无倒计时、无扣分；采用「1 错轻摇 → 2 错发光提示 → 3 错豆豆亲自演示」温柔脚手架；
   - 手感（Juice）：点击/命中反馈 < 80ms，配备挤压回弹、粒子特效与 ±8% 随机音高物理音效。
2. **100% 运行时离线 & 多端兼容**
   - 复用现有全离线普通话拼读音库（`public/audio/phonics`）、IndexTTS 情感语音（`public/audio/tts-v3`）、`public/mediapipe/models/hand_landmarker.task`、`public/data/hanzi/` 与本地 `sherpa-onnx` ASR sidecar；
   - 保持 Electron 桌面安全退出桥（`window.kidDesktop.quitApp()`）与 Android TV Capacitor / D-pad 遥控导航可用；无摄像头或无 ASR 时静默降级，零报错。
3. **开源协议边界**
   - 直接引入/参考代码与素材（MIT / Apache-2.0 / CC0）：`abouchedidxcode/open-source-hands`（MIT）、`microsoft/fluentui-emoji`（MIT）、`Kenney`（CC0）、`dhjz/hanzi-study`（MIT）、`pixijs/open-games`（MIT）、`rive-app/rive-wasm`（MIT）。全部在 `CREDITS.md` 归因。
   - 仅借鉴交互范式与教学逻辑（GPLv3 / AGPL-3.0）：`GCompris`、`prehistoric-animal-museum` 不拷贝源码与资源。

---

## 2. 架构收口与目录规划

保留 `games/pinyin-td/` 目录不变以兼容 `build/build.ps1`、`shells/desktop/` 与 `shells/tv/`，在 `src/v3/` 构建统一主线，过渡期通过 `?v2` / `?kid` / `?legacy` 保留旧版回退：

```text
games/pinyin-td/src/v3/
├── main.ts                       # v3 总入口（路由、手势/语音/键盘初始化、测试钩子）
├── v3.css                        # 暖纸绘本视觉系统（果冻立体按钮、S形岛屿地图、84px魔法光手）
├── core/
│   ├── SaveStore.ts              # 存档 v4（迁移 v1/v2/v3，含岛屿进度、宠物蛋孵化、贴纸册）
│   └── CurriculumEngine.ts       # 三档分龄课程引擎 + 温柔 3 步纠错脚手架
├── data/
│   └── islands.ts                # 5 大主题岛 × 6 关 = 30 关数据配置（玩法模板与内容包解耦）
├── multimodal/
│   ├── HandEngine.ts             # 移植 open-source-hands 1€ 滤波 + 双手拍手/方向盘/掌心倾角/140ms惯性外推
│   └── HandSynthetic.ts          # 无摄像头合成手掌帧生成器（供 Vitest / Playwright 使用）
├── render/
│   ├── JuiceFX.ts                # 60fps Canvas 粒子引擎（星屑/水花/泡泡/彩屑）+ WebAudio 物理音效
│   └── Artwork.ts                # 统一 3D/纸艺绘本图库（支持本地 Fluent 3D WebP + 高精 SVG 无缝兜底）
└── scenes/
    ├── WorldMapScene.ts          # 豆豆岛 S 形闯关大地图（5 岛切换、宝箱、豆豆陪伴、安全退出）
    ├── PetHouseScene.ts          # 宠物蛋孵化养成室 + 贴纸绘本
    ├── ParentGateModal.ts        # 长按 2.5s 解锁的家长设置面板
    └── minigames/                # 全部多学科体感/语音玩法模板
        ├── SceneTypes.ts         # 统一场景 API、极简顶栏 HUD、豆豆动态示范与声波环
        ├── FeedMonsterScene.ts   # 喂喂小怪兽（听音/押韵/词汇）
        ├── BubbleSpeakScene.ts   # 声波泡泡屋（示范 → 跟读吹破 / 拍破平替）
        ├── WhackZoneScene.ts     # 拍拍小地鼠 & 影子象形猜猜看（左中右大区拍击）
        ├── FingerOrchardScene.ts # 伸手指摘果园 & 小兔天平跷跷板（1–5 指数数与具象加减）
        ├── PatternAndShapeScene.ts # 形状沙堡 & 糖果规律火车 & 掌心滚球迷宫
        ├── ActionArcadeScene.ts  # 双刃切音果 & 小小驾驶舱（方向盘）& 拍手音乐会（古诗/节奏）
        └── HanziTraceScene.ts    # 象形空中描红（HanziWriter 1:1）& 滑滑梯拼读站
```

---

## 3. 五大主题岛与 30 关内容矩阵

| 主题岛 | 核心学科 | 轮换玩法模板 | 主打多模态交互 |
| :--- | :--- | :--- | :--- |
| **1. 声音森林 (`forest`)** | 听音辨物、动物叫声、单韵母与拼读 | 喂喂小怪兽、拍拍小地鼠、声波泡泡屋、滑滑梯拼读站 | 左中右挥拍、ASR 跟读破泡、滑梯撞击 |
| **2. 魔法字谷 (`valley`)** | 象形汉字、独体字笔顺、偏旁合体、启蒙古诗 | 影子象形猜猜看、象形空中描红、滑滑梯合体、拍手古诗舞台 | 食指 1:1 描红、双手拍手读诗、语音跟读 |
| **3. 彩虹果园 (`orchard`)** | 1–5 点数、1–10 具象加减、比较与规律 | 伸手指摘果园、小兔天平跷跷板、糖果规律小火车 | 举 1–5 根手指充能、大声报数、点选/拖放 |
| **4. 奇趣图形湾 (`bay`)** | 几何形状、空间方位、影子观察与记忆 | 形状沙堡、掌心滚球迷宫、影子猜猜看、翻翻找朋友 | 掌心倾角控制迷宫滚珠、区域拍选 |
| **5. 奇幻探索岛 (`discovery`)** | 英语自然拼读、高频词、交通/动物与音乐律动 | 双刃切音果、小小驾驶舱、声波英语泡泡、拍手音乐会 | 双手双刃挥砍、双手虚拟方向盘、双手拍手 `clap` |

---

## 4. 分阶段实施任务与验收

- [x] **Task 1**：创建分支 `feat/v3-pixi-overhaul`，落盘实施计划、更新 `CREDITS.md` 并编写离线视觉资产同步脚本 `scripts/sync-visual-assets.mjs`。
- [x] **Task 2**：落地 `SaveStore v4`、`CurriculumEngine`、5 岛 30 关数据表与 `HandEngine` / `HandSynthetic`（支持双手拍手、方向盘、掌心倾角、140ms 丢帧惯性外推与 `map`/`play` 隔离）。
- [x] **Task 3**：落地 `v3.css` 暖纸绘本样式、`JuiceFX` 粒子与手感音效引擎、`Artwork` 图库、`WorldMapScene` S 形大地图、`PetHouseScene` 宠物孵化室与 `ParentGateModal` 长按门禁。
- [x] **Task 4**：落地全部 7 大类（覆盖 12 种玩法）小游戏场景模板，并接通 `src/v3/main.ts` 与 `src/main.ts` 默认路由。
- [x] **Task 5**：补齐 Vitest 单元测试（`src/v3/v3.test.ts`），校验 30 关音频 0 404、手势原语与存档迁移。
- [ ] **Task 6（本地实机阶段）**：在本地运行 `node scripts/sync-visual-assets.mjs` 拉取可选高清 Fluent 3D 图集，`npm run type-check && npx vitest run && npm run build`，并执行 `build/build.ps1` 打包桌面版与 TV APK 验收。
