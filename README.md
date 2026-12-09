# kid-quest · 宝贝闯关

> Kid（孩子）+ Quest（闯关冒险）——给学龄前儿童的寓教于乐游戏：把学习内容变成游戏里的武器和技能。

> **2026-11-30 重做中：儿童端已切换为「豆豆岛」纸艺绘本体验。**
> 默认打开 `/` 是新版（大厅 + 喂喂小怪兽 + 形状沙滩）；旧版在 `/?legacy=1`。
> 语音已换成本地 **IndexTTS 2.5**（情感文本控制，49 条，avg 1.2s）；塔防/拼音测验退役中。
> 设计依据、研究数据与里程碑见 [`docs/2026-11-29-豆豆岛重做方案.md`](docs/2026-11-29-豆豆岛重做方案.md)。
> 新版目录：`games/pinyin-td/src/kid/`；旧版目录：`games/pinyin-td/src/app/`（迁移期保留）。

## 当前进度（2026-11-29）

**v0.4 听得舒服 + 动得省力**：语音换成神经网络音色（双角色、串行队列、三级降级），手势输入管线重写（1€ 滤波、速度预测、磁吸、自适应停留、甩手/握拳），新增分步引导系统与语音拼读题。

| 能力 | 状态 |
|---|---|
| 乐园大厅（DOM） | ✅ 按小班/中班/大班过滤游戏；显示今日开口次数；小狐狸陪伴动画 |
| 三档分龄 | ✅ 3-4 岁（2 选 1、4 题、慢速语音、3 个游戏）/ 4-5 岁 / 5-6 岁（3 选 1、6 题、拼读） |
| 多开口 | ✅ 答对后跟读回合（读对加星、识别失败可重试、无设备改为亲子共读）；开口次数进入存档与家长页 |
| 语音（神经网络 TTS） | ✅ Edge `Xiaoyi`（旁白）+ `Yunxia`（小狐狸豆豆）双角色，101 条预生成；串行队列不打断；mp3→wav→系统语音三级降级；运行时零网络零模型 |
| 体感手势（MediaPipe 手部追踪） | ✅ 1€ 自适应滤波 + 55ms 速度预测 + 1.5× 映射增益 + 目标磁吸 + 按目标大小 0.52/0.7/0.9s 停留 + 捏合即选 |
| 手势快捷动作 | ✅ 左右甩手换焦点、握拳 1.1s 返回、丢手 0.42s 渐隐；家长页可调「稳 / 刚好 / 快」 |
| 手势玩塔防 | ✅ 全屏映射 9×5 靶区、最近格子高亮、相机跟随、预览随格子着色——不用精确点格子 |
| 幼儿引导（Coach） | ✅ 聚光灯 + 箭头 + 语音 + 大按钮；大厅/每个游戏首次进入自动演示，不识字也能跟上；切页自动关闭 |
| 语音拼读 | ✅ 中班/大班新增 `b + a = ?` 题型，语音按「玻—啊—爸」分步拼读，孩子自己合成再选 |
| 拼音保卫战（儿童版节奏） | ✅ 开局每行送 1 棵豌豆、答对题直接补种、危险行自动救援——只答题也能赢；2 波约 1.5 分钟 |
| 打地鼠（听音选字母/词/音节） | ✅ 5 轮、点错不惩罚、答错时正确目标呼吸高亮 |
| 影子配对（看剪影找图案） | ✅ 5 轮、剪影揭晓动画、语音报答案、2×2 大选项 |
| 记忆翻牌（DOM，3D 翻转） | ✅ 中班 6 对（3 列大卡）/ 大班 8 对图-词 |
| 图形拼图（DOM，两步点选） | ✅ 2×2 / 3×3，比拖拽更适合幼儿与手势 |
| 塔防美术 | ✅ 卡片/植物/僵尸/草坪/阳光/小推车重绘；格子棋盘高亮清晰 |
| 遥控 / 键盘 | ✅ DOM 方向键焦点导航（金色粗焦点环）、频道键切换游戏、返回键回大厅、Phaser 方向键格子光标 + Enter 种植 |
| 语音说出来答题（本地 ASR） | ✅ 桌面版：sherpa-onnx sidecar，孩子直接读，同音字宽容匹配，读对自动选中；连不上时静默退回点按 |
| 正向反馈 | ✅ 连对 3/5 题星星爆发 + 语音鼓励；答错只清零连击，不扣星 |
| 自动化测试 | ✅ 单测 31/31；鼠标全流程 9 步；TV 键盘全流程；手势链路冒烟；v3 引导/布局截图 12 张 |

## 快速开始

**一键构建（推荐）**
- 双击 `一键构建.bat` → 打开图形化构建器（勾选 构建游戏 / 打包 Windows 免安装版 / 打包 Windows 安装版 / 运行测试 / 打包 TV APK），实时日志、可中止、可清理
- 产物：`build/out/<版本>/KidQuest-Setup-<版本>.exe`（Windows 安装版，简体中文向导、无需管理员）、`KidQuest-win32-x64/KidQuest.exe`（免安装）、`KidQuest-tv-debug.apk`（电视）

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
node e2e/v3-shot.mjs   # 引导/布局/手势截图验收（需先 npm run dev -- --port 3010）
```

**语音重新生成（改了台词后）**
```bash
cd games/pinyin-td
npm run tts:gen        # 用 Edge 神经网络语音重生成 101 条 mp3（需联网）
npm run tts:lines      # 同步生成 src/app/lines.ts 回退台词表
```
详细说明见 `tools/tts/README.md`。

**体感尖刺**
```bash
cd spikes/hand-tracking && pnpm dev     # 手部追踪（http://127.0.0.1:5173）
cd spikes/asr-bench && pnpm bench       # 语音识别台架（sherpa-onnx）
```

## 目录结构

```
kid-quest/
├── games/pinyin-td/          # 主应用（TS + Vite）
│   ├── src/app/              # DOM 外壳：大厅 / 家长页 / 玩伴设置 / 手势引擎 / 引导 / 小游戏
│   ├── src/app/motion/       # HandTracker（1€ 滤波）+ GestureCursor（磁吸/停留/甩手/握拳）
│   ├── src/app/guide/        # Coach 分步引导（聚光灯 + 箭头 + 语音）
│   ├── src/ui/               # 设计系统 design.css + 自绘 SVG 插画库
│   ├── src/game/             # PvZ 基座（Apache-2.0，来自 evilgaoshu/PvZ）
│   ├── src/games/            # 题库 / 存档 / 答题叠层
│   ├── public/mediapipe/     # 手部追踪 WASM + 模型（29MB）
│   ├── public/assets/images/ # 重绘的卡通植物 / 僵尸 / 草坪 / 阳光
│   ├── public/audio/tts-v2/  # 神经网络语音（101 条 mp3，1.7MB）
│   ├── public/audio/tts/     # 旧 SAPI 语音（54 条 wav，保留为离线回退）
│   └── e2e/                  # smoke / tv-input / gesture-* / v3-shot（引导与布局截图）
├── shells/desktop/           # Windows 桌面壳（Electron + 内置静态服务 + 摄像头/麦克风授权）
├── shells/tv/                # 智能电视壳（Capacitor Android，横屏/沉浸/常亮）
├── build/                    # 一键构建器（PowerShell WinForms GUI + 构建编排）
│   ├── launcher-gui.ps1      # GUI（多选目标、实时日志、自检 -SelfTest、截图 -Snap）
│   ├── build.ps1             # 命令行构建（game / desktop / installer / test / tv / -Clean）
│   ├── installer.iss         # Windows 安装包脚本（Inno Setup 6）
│   └── innosetup/            # 安装向导简体中文语言文件
├── spikes/hand-tracking/     # MediaPipe 手部追踪尖刺
├── spikes/asr-bench/         # sherpa-onnx 语音识别台架
├── tools/tts/                # Edge 神经网络语音生成器 + 文案清单（零依赖）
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
- [x] M4.8 界面重做 + 手势体感全量接入（DOM 大厅 / 两个 DOM 小游戏 / 塔防手势与遥控）
- [x] M4.9 儿童节奏与内容扩充：塔防降难度、打地鼠、影子配对、大厅分组
- [ ] M5 TV：Capacitor APK → 华为智慧屏 S65 实测（U 盘安装，鸿蒙 ≤4）
  - [x] Capacitor 工程 + 横屏/沉浸/常亮 + 遥控 D-pad 全场景适配（tv-input 测试通过）
  - [ ] APK 构建产物（M5 进行中）与 S65 实机安装/摄像头/麦克风实测
- [ ] M6 正式 Q 版素材替换（核心 6 个已重绘；计划引入 Kenney CC0 成套 UI/角色）+ 大班内容扩充
- [ ] M7 语音答题接入（sherpa-onnx WASM 或桌面 sidecar）+ 继续扩充小游戏
  - 小游戏方向（按成本）：音节渔场 → 糖果排队（规律）→ 切水果（拼音）→ 字母火车 → 找不同

## 设计文档

- 综合方案：`docs/2026-11-29-综合方案设计.md`
- 实施计划：`docs/plans/2026-11-29-m0-m1-实施计划.md`
- 基线记录：`docs/基线记录.md`
- 语音链路结论：`docs/语音WASM链路结论.md`
- TV 适配与安装：`docs/TV适配与安装指南.md`
- TV 无线调试通道调研：`docs/TV调试通道调研.md`
