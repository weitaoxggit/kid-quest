# 宝贝闯关 · 豆豆黏土岛（Kid-Quest v5.0）

> 专为 **3–6 岁学龄前儿童**设计的 **100% 全离线、软萌 3D 黏土绘本风**识字拼读与数感启蒙闯关游戏（支持触控/鼠标、摄像头隔空魔法手势、麦克风跟读互动与桌面/TV 双端）。

---

## 核心特色

- **工作室级 3D 黏土美术 & 极简零识字界面**：界面仅保留学习目标符号（拼音、汉字、数字、几何图形），全面取消按钮文字、红叉、倒计时与失败惩罚；配合 3 阶零挫败脚手架与立体抬升阴影反馈，适配 16:9、16:10 平板与 4:3 iPad 全屏无黑边。
- **全岛 6 大「单动词」交互式关卡**：
  1. **喂咕噜（`FeedGuluScene`）**：把苹果/牛奶或声母、韵母黄油曲奇拖进怪兽咕噜张开的小嘴里（3 档 Leitner 间隔复习，二三档双遍清晰播读防漏听）。
  2. **拼音小火车（`TrainBlendScene`）**：拖动韵母车厢挂接声母蒸汽火车头，15 组声调、音节与 3D 图卡 100% 精准对齐（如 `m + ǎ → mǎ 小马`、`d + à → dà 大象`）。
  3. **声调滑滑梯（`ToneSlideScene`）**：沿着 `ā / á / ǎ / à` 四声形状滑梯拖动豆豆，实时触发音高随滑道起伏的音阶反馈与真人四声巩固发音。
  4. **汉字魔法画（`HanziMagicScene`）**：基于离线 MakeMeAHanzi 笔顺的 12 个经典象形字描红，最后一笔落笔触发汉字幻化为发光 3D 物品的魔法特效。
  5. **数果果（`CountOrchardScene`）**：分龄 1–10 摘果计数（木牌数字+水果点阵脚手架，支持触控拖拽、伸 1–5 根手指直接飞果入篮、或开口报数）。
  6. **形状拼拼乐（`ShapeCastleScene`）**：用 3D 黏土几何积木搭出小房子、小火箭、太阳城堡、小帆船、小机器人 5 座玩具，拼完瞬间触发「活起来」欢呼动画。
- **离线真人普通话 + 双模态交互（手势 & 语音）**：
  - 全课程声母呼读音、全四声单韵母（`a/o/e/i/u/ü`）、拼读音节与 12 个象形汉字均采用真人标准普通话录音并做响度归一化。
  - **隔空魔法手势**：基于本地离线 MediaPipe WASM + 1€ 自适应低通滤波与 2/3 帧抓放防抖，无摄像头或未授权时静默降级、零控制台报错。
  - **麦克风互动**：纯本地 WebAudio `AnalyserNode` 驱动彩虹声波条与响亮跟读星光夸奖，并支持可选中文口令直通作答。
- **家长控制与分龄自适**：右上齿轮需**长按 3 秒**（带圆形蓄力进度环）方可进入，支持切换 `3–4 岁 / 4–5 岁 / 5–6 岁`、手动切换练习档位、开关手势/语音及查看 6 关掌握总览。

---

## 快速开始

### 开发、自检与离线构建

```bash
cd games/pinyin-td
npm run type-check               # TypeScript 严格检查
npm run lint                     # ESLint 规范检查
npm test                         # 单元测试（含全音频存在性与声调一致性门禁）
npm run dev                      # 启动开发服务器（http://127.0.0.1:5173）
npm run build:desktop            # 相对路径离线生产构建（--base=./）
```

### 端到端实机自动化验收

启动预览服务（如 `npx vite preview --host 127.0.0.1 --port 4173`）后，可分别运行或由构建脚本串行调度：

```bash
cd games/pinyin-td
node e2e/v5-verify.mjs "http://127.0.0.1:4173/?e2e"
node e2e/v5-m2-verify.mjs "http://127.0.0.1:4173/?e2e"
node e2e/v5-m3-verify.mjs "http://127.0.0.1:4173/?e2e"
node e2e/v5-usability-audit.mjs "http://127.0.0.1:4173/?e2e"
```

### Windows 一键构建安装包 / 免安装桌面版

- 图形化构建器：双击根目录 `一键构建.bat`
- 命令行构建：`powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,test" -SkipInstall`

---

## 仓库目录结构

```text
kid-quest/
├── games/pinyin-td/             # 主游戏工程（PixiJS v8 + TypeScript + Vite + Vitest + Playwright）
│   ├── src/main.ts              # v5 入口
│   ├── src/v5/                  # 核心引擎、音频、学习模型、输入桥接与全 6 关场景
│   │   ├── core/                # Tween / Layout / Save / Assets / SceneManager
│   │   ├── learn/               # Leitner 复习调度 / 3阶脚手架 / 声调曲线 / 笔顺匹配
│   │   ├── input/               # 离线 MediaPipe HandBridge / WebAudio VoiceBridge / GestureMath
│   │   ├── audio/               # SfxEngine (WebAudio) / VoicePlayer (MP3 队列)
│   │   ├── content/             # 喂咕噜、小火车、声调、象形字、数果果、形状与贴纸数据
│   │   ├── ui/                  # ClayButton / DragController / Hud / Fx / HandHint / MultimodalOverlay
│   │   └── scenes/              # 地图、6 大主关卡、贴纸册、结算遮罩与家长设置页
│   ├── public/assets/v5/        # 3D 黏土背景、角色 props 与 Fluent Emoji 3D 离线贴图
│   ├── public/audio/            # 100% 离线真人普通话拼读（phonics/）与中文引导语音（tts-v5/）
│   ├── public/mediapipe/        # 离线 hand_landmarker.task 模型与 WASM 运行时
│   ├── public/data/hanzi/       # 离线 MakeMeAHanzi 笔顺 JSON
│   ├── scripts/                 # 音频归一化（prepare-phonics-audio.mjs）与素材合成脚本
│   └── e2e/                     # v5 全流程验收与 20 项硬件/交互完整性压力测试
├── _archive/pinyin-td-src/      # v1–v4 历史源码归档（不打入 v5 生产包）
├── shells/desktop/              # Windows Electron 安全全屏壳（contextIsolation: true）
├── shells/tv/                   # Android TV Capacitor 壳
├── build/                       # PowerShell 构建编排与 Inno Setup 简体中文安装包脚本
├── CHANGELOG.md                 # 版本更新说明
└── CREDITS.md                   # 第三方开源音库、模型、字体与美术归因
```

---

## 版本演进与开源归因

- 详细更新日志见 [`CHANGELOG.md`](CHANGELOG.md)
- v5.0 重构设计规范见 [`docs/superpowers/specs/2026-12-15-v5-clay-island-redesign-design.md`](docs/superpowers/specs/2026-12-15-v5-clay-island-redesign-design.md)
- 全部第三方开源音频、算法、笔顺数据与美术资源归因见 [`CREDITS.md`](CREDITS.md)
