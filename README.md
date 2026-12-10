# 宝贝闯关 · 豆豆岛奇幻大冒险（Kid-Quest）

> Kid（孩子）+ Quest（闯关冒险）——给 **3–6 岁学龄前儿童**的全离线、多模态（摄像头体感 + 本地语音开口 + 触控/遥控）纸艺绘本闯关游戏。

> **2026-12-10 v3 架构收口与大地图重做（分支 `feat/v3-pixi-overhaul`）：**
> - 默认打开 `/` 进入 **豆豆岛 v3 五大主题岛 × 30 关 S 形大地图闯关版**（`games/pinyin-td/src/v3/`）；
> - 迁移期保留旧版路由：`/?v2`（3D 糖果版）、`/?kid`（纸艺绘本旧版）、`/?legacy`（早期 DOM+塔防版）；
> - 完整设计与开源整合方案见 [`docs/superpowers/plans/2026-12-10-v3-world-map-overhaul.md`](docs/superpowers/plans/2026-12-10-v3-world-map-overhaul.md)。

## 核心体验与能力矩阵

| 模块 | 能力说明 |
| :--- | :--- |
| **5 大主题岛 × 30 关大地图** | **声音森林**（听音喂怪兽/拼读）、**魔法字谷**（象形/描红/古诗）、**彩虹果园**（伸手指/天平加减/规律火车）、**奇趣图形湾**（沙堡/剪影/翻翻乐/掌心迷宫）、**奇幻探索岛**（双刃切音果/双手方向盘驾驶/拍手英语音乐会），每 3 关设惊喜宝箱 |
| **15 种“单动词”体感/语音玩法** | 玩法模板与内容包解耦；统一 3 步温柔纠错（轻摇重试 → 发光提示 → 豆豆演示），零红叉、零倒计时、零惩罚 |
| **宠物蛋孵化 + 贴纸本** | 每通关赢取能量果与贴纸，在宠物小屋喂果子推动小怪兽 5 阶段孵化进化（参考 `FeedTheMonsterJS`） |
| **双循环双手体感引擎** | 借鉴 `open-source-hands`（MIT）与 `Fruit-ninja`：本地离线 MediaPipe 21 点双手追踪、1€ 滤波、140ms 丢帧惯性外推、双手拍手 `clap`、双手方向盘 `steer`、掌心倾角 `tilt`、320ms 伸手指稳态、左右挥手切岛与 1.2s 握拳返回；`map`/`play` 双模式严格隔离防误触 |
| **标准正音 + 情感语音 + 本地 ASR** | 全离线普通话拼读音库（`hugolpz/audio-cmn`）+ `IndexTTS 2.5` 情感语音 + 串行不打断队列；桌面端内置 `sherpa-onnx` 本地流式 ASR 语音跟读/答题，无设备自动静默降级 |
| **三档分龄与家长长按门禁** | 支持 **小班 3–4 岁 / 中班 4–5 岁 / 大班 5–6 岁**自动调节选项数、题量与语速；家长面板需按住 1.8 秒进入，支持一键解锁全 30 关与桌面安全退出 |
| **可选离线 3D 视觉升级** | 运行 `node scripts/sync-visual-assets.mjs` 可离线缓存 Microsoft Fluent 3D Emoji（MIT），未拉取时自动使用内置粗描边纸艺绘本 SVG，运行时零外网 |

## 快速开始

**开发与测试**
```bash
cd games/pinyin-td
npm run type-check               # TypeScript 严格检查
npx vitest run                   # 单元测试（含 v3 30 关零 404 校验与合成手势测试）
npm run dev                      # http://127.0.0.1:3000（默认打开 v3 大地图）
npm run build                    # 生产构建（适配桌面壳 / TV APK）
```

**可选：同步离线 Fluent 3D 高精图标包**
```bash
cd games/pinyin-td
node scripts/sync-visual-assets.mjs
```

**一键构建桌面版 / 安装包 / TV APK（Windows）**
- 双击根目录 `一键构建.bat` 打开图形化构建器，或双击 `启动宝贝闯关.bat` 启动全屏桌面版。
- 命令行构建：`powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,installer,test" -SkipInstall`

## 仓库目录结构

```text
kid-quest/
├── games/pinyin-td/             # 主应用（TypeScript + Vite + Vitest + Playwright）
│   ├── src/main.ts              # 路由入口（默认 v3；兼容 ?v2 / ?kid / ?legacy）
│   ├── src/v3/                  # 【当前主线】5 岛 30 关大地图 + 15 玩法 + 双手 HandEngine + JuiceFX
│   ├── src/quest/               # v2 音频队列、ASR 桥接、桌面退出桥与手势原语（被 v3 复用）
│   ├── public/audio/            # 100% 离线普通话拼读、英语自然拼读与 IndexTTS 情感语音
│   ├── public/mediapipe/        # 离线手部关键点模型 hand_landmarker.task + WASM
│   ├── public/data/hanzi/       # 离线汉字笔顺 JSON（HanziWriter）
│   └── scripts/                 # 音频标准化、笔顺复制与 sync-visual-assets.mjs
├── shells/desktop/              # Windows Electron 全屏壳（安全退出 IPC + 本地 ASR sidecar）
├── shells/tv/                   # Android TV Capacitor 壳（横屏常亮 + D-pad 遥控适配）
├── tools/                       # 本地 sherpa-onnx ASR sidecar / IndexTTS 2.5 工具链 / TV 无线调试
├── build/                       # PowerShell WinForms 构建器 + Inno Setup 简体中文安装包脚本
└── docs/                        # 完整设计演进、体感实测数据与 Superpowers 实施计划
```

## 开源归因

所有第三方开源音库、手势算法灵感、笔顺数据与可选图标素材均完整登记于根目录 [`CREDITS.md`](CREDITS.md)。
