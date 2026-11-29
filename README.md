# kid-quest · 宝贝闯关

> Kid（孩子）+ Quest（闯关冒险）——给学龄前儿童的寓教于乐游戏：把学习内容变成游戏里的武器和技能。

## 当前进度（2026-11-29）

**v0.1 可玩**：Windows 桌面可运行，包含「乐园大厅 + 3 个游戏 + 家长设置」，全离线，含全程语音引导。

| 能力 | 状态 |
|---|---|
| 拼音保卫战（PvZ 塔防改造：答题得阳光） | ✅ 中班/大班题库、语音读题、答对 +50 阳光 |
| 记忆翻牌（中班 emoji 配对 / 大班 图-词配对） | ✅ 通关 +3 星 |
| 图形拼图（2×2 / 3×3 拖拽吸附） | ✅ 通关 +3 星 |
| 乐园大厅（星星、难度切换、家长页） | ✅ 键盘焦点导航（TV 遥控预留） |
| 全程语音（TTS 预生成 54 条，离线） | ✅ Windows SAPI Huihui |
| 自动化测试 | ✅ 单测 31/31；Playwright（系统 Edge）11 步全流程 0 错误 |
| Windows 桌面版（Electron 全屏壳） | ✅ 已实测启动 |
| 体感（MediaPipe 手部追踪尖刺） | 🧪 技术验证完成，待接入游戏 |
| 语音答题（sherpa-onnx 流式 ASR 台架） | 🧪 文本 3/3 命中、延迟 ~236ms，待接入 sidecar |

## 快速开始

**一键构建（推荐）**
- 双击 `一键构建.bat` → 打开图形化构建器（勾选 构建游戏 / 打包 Windows 免安装版 / 运行测试 / 打包 TV APK），实时日志、可中止、可清理
- 产物：`build/out/<版本>/KidQuest-win32-x64/KidQuest.exe`（Windows 免安装）、`KidQuest-tv-debug.apk`（电视）

**Windows 双击即玩（推荐）**
- `启动宝贝闯关.bat` —— 直接打开全屏桌面版
- `构建并运行桌面版.bat` —— 改了代码后重新构建并启动

**开发调试**
```bash
cd games/pinyin-td
npm install
npm run dev            # http://127.0.0.1:3000
npm run test           # 单元测试（31 个）
npm run build          # 生产构建（相对路径，适配桌面/APK）
node e2e/smoke.mjs     # 全流程功能测试（需先 npm run preview）
```

**体感尖刺**
```bash
cd spikes/hand-tracking && pnpm dev     # 手部追踪（http://127.0.0.1:5173）
cd spikes/asr-bench && pnpm bench       # 语音识别台架（sherpa-onnx）
```

## 目录结构

```
kid-quest/
├── games/pinyin-td/          # 主应用：乐园大厅 + 三个游戏（Phaser 3 + TS + Vite）
│   ├── src/games/            # Hub / 记忆翻牌 / 图形拼图 / 答题叠层 / 题库 / 存档
│   ├── src/game/             # PvZ 基座（Apache-2.0，来自 evilgaoshu/PvZ）
│   ├── public/audio/tts/     # 预生成语音（54 条）
│   └── e2e/smoke.mjs         # 全流程功能测试（Playwright + 系统 Edge）
├── shells/desktop/           # Windows 桌面壳（Electron + 内置静态服务）
├── shells/tv/                # 智能电视壳（Capacitor Android，横屏/沉浸/常亮，遥控已适配）
├── build/                    # 一键构建器（PowerShell WinForms GUI + 构建编排）
│   ├── launcher-gui.ps1      # GUI（多选目标、实时日志、自检 -SelfTest、截图 -Snap）
│   └── build.ps1             # 命令行构建（game / desktop / test / tv / -Clean）
├── spikes/hand-tracking/     # MediaPipe 手部追踪尖刺
├── spikes/asr-bench/         # sherpa-onnx 语音识别台架
├── tools/tts/                # 语音生成脚本 + 文案清单
├── tools/tv-debug/           # 电视无线调试工具（ADB over Wi-Fi：安装/截图/按键/日志/WebView）
├── docs/                     # 设计方案 / 实施计划 / 基线记录 / 语音链路结论
└── 启动宝贝闯关.bat           # 双击启动
```

## 版权与素材说明

- **代码基座**：`evilgaoshu/PvZ`（Apache-2.0，commit `db730ab`）。改造后保留上游许可证。
- **原版素材**：上游自带的《植物大战僵尸》音效/BGM/美术归 PopCap/EA 所有，**仅用于本机开发调试，分发前必须全部替换**（计划：Kenney CC0 + AI 生成 Q 版素材）。
- **新增内容**：题库、场景、语音、UI 为原创或 CC0/TTS 生成。
- 详见 `CREDITS.md`。

## 里程碑（详见 docs/2026-11-29-综合方案设计.md）

- [x] M0 技术尖刺：MediaPipe 手部追踪 / sherpa-onnx 语音台架
- [x] M1 基座跑通：安装、资产、关卡、31 单测、构建
- [x] M2 教育化改造：答题经济、中班/大班题库、TTS、温和失败
- [x] M3 大厅 + 记忆翻牌 + 图形拼图 + 家长页
- [x] M4 Windows 桌面版（Electron 全屏壳，已实测）
- [x] M4.5 一键构建器 + 免安装独立 exe（electron-packager，产物 build/out/）
- [ ] M5 TV：Capacitor APK → 华为智慧屏 S65 实测（U 盘安装，鸿蒙 ≤4）
  - [x] Capacitor 工程 + 横屏/沉浸/常亮 + 遥控 D-pad 全场景适配（tv-input 测试通过）
  - [ ] APK 构建产物（M5 进行中）与 S65 实机安装/摄像头/麦克风实测
- [ ] M6 正式 Q 版素材替换 + 大班内容扩充
- [ ] M7 第二批游戏（按成本：打地鼠 → 音节渔场 → 影子配对 → 糖果排队 → 切水果 → 字母火车 → 找不同）

## 设计文档

- 综合方案：`docs/2026-11-29-综合方案设计.md`
- 实施计划：`docs/plans/2026-11-29-m0-m1-实施计划.md`
- 基线记录：`docs/基线记录.md`
- 语音链路结论：`docs/语音WASM链路结论.md`
- TV 适配与安装：`docs/TV适配与安装指南.md`
- TV 无线调试通道调研：`docs/TV调试通道调研.md`
