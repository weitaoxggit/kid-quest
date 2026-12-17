# 宝贝闯关 · 豆豆黏土岛（Kid-Quest v5.2）

> 专为 **3–6 岁学龄前儿童**设计的 **100% 全离线、软萌 3D 黏土绘本风**识字拼读与数感启蒙闯关游戏（支持触控/鼠标、摄像头隔空魔法手势、麦克风跟读互动与桌面/TV 双端）。

---

## 核心特色

- **工作室级 3D 黏土美术 & 极简零识字界面**：界面仅保留学习目标符号（拼音、汉字、数字、几何图形），全面取消按钮文字、红叉、倒计时与失败惩罚；配合 3 阶零挫败脚手架与立体抬升阴影反馈，适配 16:9、16:10 平板与 4:3 iPad 全屏无黑边。
- **全岛 6 大「三段式」交互关卡**：
  1. **喂咕噜（`FeedGuluScene`）**：覆盖 63 音素 × 9 大部编版拼音单元，按「音素/顺口溜导入 → 形近易混音辨析 → 拼音关联词语喂食」闭环推进（3 档 Leitner 间隔复习，二三档双遍清晰播读防漏听）。
  2. **拼音小火车（`TrainBlendScene`）**：包含 36 个两拼音节、12 个三拼音节与 6 组双音节词列车；支持按声调匹配韵母音高、`j/q/x + ü` 去点魔法与词语列车驾驶。
  3. **声调滑滑梯（`ToneSlideScene`）**：涵盖 `a / o / e / i / u / ü` 共 24 组四声，按「单轨学调 → 多轨听音辨调 → 同音不同调变礼物魔法」递进。
  4. **汉字魔法画（`HanziMagicScene`）**：基于离线 MakeMeAHanzi 笔顺的 30 个汉字，叠加象形底图描红后进阶至 8 组双字根合体成字（`林/森/明/休/鲜/好/尖/看`）与 6 组双字组词挑战。
  5. **数果果（`CountOrchardScene`）**：分龄（2–9）完成 5 轮「十格阵一眼识数 → 果篮接续计数 → 双碗公平平分果实」，支持触控拖拽、伸 1–5 根手指直接飞果入篮或开口报数。
  6. **形状拼拼乐（`ShapeCastleScene`）**：9 套 3D 黏土几何造物（小房子、小火箭、太阳城堡、小帆船、小机器人、小火车、小蝴蝶、许愿树、魔法皇冠），引入干扰积木辨别与拼完互动玩具箱动画。
- **有声贴纸互动舞台 & 地图彩蛋**：
  - 18 张有声贴纸支持「图鉴点读（`album`）」与「草地野餐互动舞台（`stage`）」双模式，拖放摆景可持久保存，拖食物贴纸还能喂食舞台咕噜。
  - 地图新增可互动咕噜，多次点击地图彩蛋可触发拼音语音泡泡。
- **离线配乐、普通话教学与手势互动**
  - 地图、六个关卡和贴纸册各有一首主题曲。角色使用 4 种音色、43 条新配音，保留原有拼音教学音库。说话时自动降低音乐音量，多句对白随机轮换。
  - **隔空魔法手势**：基于本地离线 MediaPipe WASM + 1€ 自适应低通滤波与 2/3 帧抓放防抖，无摄像头或未授权时静默降级、零控制台报错。
  - **麦克风互动**。点麦克风开启。声调滑滑梯根据相对音高给方向提示，音量只用于展示声波。带模型的 Windows 版可在本地识别部分中文目标词和口令。网页和电视端没有该识别进程。没有 AudioWorklet 时保留声波显示。儿童发音、环境噪声和麦克风会影响结果，游戏不提供发音准确率评分。
- **家长控制与分龄自适**：右上齿轮需**长按 3 秒**（带圆形蓄力进度环）方可进入，支持切换 `3–4 岁 / 4–5 岁 / 5–6 岁`、手动切换练习档位与 9 大拼音单元、护眼时长（10/15/20/30 分，到点后等当前语音和拖拽结束再弹窗，继续时重新计时）、开关手势/语音及查看 9 类细分进度与薄弱音素提示。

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
node e2e/v52-verify.mjs          # 需安装 Edge，自启本机预览，检查拖拽、播音结束、合成音高和快进护眼提醒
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

### V5.2 音频维护

配乐和配音已放在 `games/pinyin-td/public/audio/`，正常构建和游玩均无需密钥。以下操作在仓库根目录按需执行。

- 重新编曲用 `python tools/compose-v52.py`，需要 NumPy 和 ffmpeg，会重写八首场景音乐。
- 修改台词时编辑 `games/pinyin-td/src/v5/audio/lines.json`。先备份并移走对应的旧 MP3，在本机进程环境设置 `DOUBAO_SPEECH_KEY`、`DOUBAO_SPEECH_RESOURCE_ID` 和对应角色的音色变量（`DOUBAO_VOICE_DOUDOU`、`DOUBAO_VOICE_GULU`、`DOUBAO_VOICE_TRAIN`、`DOUBAO_VOICE_GUIDE`），运行 `node tools/tts/doubao-v52.mjs yum_0`。省略台词编号会补齐所有缺失的台词。合成会将文本发给豆包并可能产生费用，脚本跳过已有文件。密钥、模型 ID 和音色 ID 仅供本地生成脚本读取，请勿写入仓库或前端环境。
- 桌面识别使用 16 kHz 单声道，最多保留约 3 秒跟读片段，在内存中通过子进程管道识别。关闭麦克风后停止采集。游戏不向豆包上传录音。

### Windows 一键构建安装包 / 免安装桌面版

要在新环境打包本地中文识别，先在仓库根目录运行 `pnpm install` 准备工作区依赖，下载 [sherpa-onnx 中文模型](https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23.tar.bz2) 并解压到 `spikes/asr-bench/models/`，保留原目录名。确认该目录含 `tokens.txt` 和 encoder、decoder、joiner 的三个 FP32 模型。桌面打包时检查产物的 `resources/asr/`。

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
│   ├── public/audio/            # 拼音、引导、场景配乐（music/）与角色配音（v52/）
│   ├── public/mediapipe/        # 离线 hand_landmarker.task 模型与 WASM 运行时
│   ├── public/data/hanzi/       # 离线 MakeMeAHanzi 笔顺 JSON
│   ├── scripts/                 # 音频归一化（prepare-phonics-audio.mjs）与素材合成脚本
│   └── e2e/                     # v5 全流程验收与 31 项硬件/交互完整性压力测试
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
