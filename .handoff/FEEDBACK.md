# 本地验证回流说明 · 豆豆岛方案 A 完整性重构：PixiJS v8 多层视差大地图 + Matter.js 刚体物理四大玩法 + 60fps 骨骼活角色与离线 3D 美术资产
- **Feedback ID**: `fb-2026-12-10-v4-pixi-matter-storybook-overhaul-20261210143927`
- **对应远端任务**: `2026-12-10-v4-pixi-matter-storybook-overhaul`
- **验证分支 / Commit**: `feat/v4-pixi-matter-overhaul` @ `bc49190`
- **回流结论 (`outcome`)**: **`needs_remote_fix`**
- **接力棒归属 (`nextActor`)**: **`remote`**
- **自动验证总状态**: **PASS**
- **完整报告路径**: `.handoff/reports/2026-12-10-v4-pixi-matter-storybook-overhaul-report.md`
## 一、验证摘要
真机 Electron（Intel Iris Xe WebGL2 + 真实摄像头 1280x800）实测：自动化构建/单测/E2E 全过，但真机运行暴露 4 项 P0 体验/控制台缺陷与 3 项 P1 性能优化点（语音泡泡 3D 图标遮字与底部提示重叠、天平 1.43x 纵向拉伸、摄像头画中画/握拳条遮挡与家长弹窗误触、ws://127.0.0.1:17801 报错、144Hz 未限帧导致 GPU 峰值 853MB），回流远端统一修复。
## 二、自动化验证明细

| ID | 步骤名称 | 必需 | 结果 | 耗时 |
| :--- | :--- | :---: | :---: | :---: |
| `typecheck` | TypeScript 类型检查 | 是 | **PASS** | 4.8s |
| `lint` | ESLint 语法与规则检查 | 是 | **PASS** | 4.0s |
| `unit-all` | 全量单元测试（含方案 A PixiStage / MaskTransition / LiveMascotRig / ResultStars 与全 15 模板） | 是 | **PASS** | 6.1s |
| `build-desktop` | 桌面/TV 相对路径生产构建（--base=./，校验 pixi/matter 独立分包） | 是 | **PASS** | 27.3s |
| `sync-fluent-icons` | 可选：同步离线 37 枚 Microsoft Fluent 3D 图标（MIT） | 可选 | **PASS** | 0.2s |
| `e2e-v3` | 可选：v3/v4 Playwright E2E 视觉与布局回归（1920x1080 / 1280x800 / 1280x720） | 可选 | **PASS** | 32.3s |

## 三、本地已完成的最小修复

- games/pinyin-td/src/v3/v3.css: 已提交 bc49190 修复 1280x800/1280x720 左下角豆豆画布溢出圆框
- games/pinyin-td/package-lock.json: 已提交 bc49190 同步 pixi.js / matter-js / @types/matter-js 依赖锁

## 四、需远端分析与修复的问题

- [自动/综合] [P0] BubbleSpeakScene.ts + v3.css: 为 .v3-bubble-giant .v3-art-3d/.v3-art-svg 补充 width:100%;height:100%;object-fit:contain 防止 256px 3D PNG 遮挡文字，并调整 .v3-speak-status 位置避免与 .v3-coach-pill 重叠
- [自动/综合] [P0] BalanceScalePixiScene.ts + v3.css: 为 .v3-scale-pixi-host 与 .v3-game-canvas 设置严格 aspect-ratio（或 ResizeObserver 同步 stage.resize）消除 1.43x 纵向拉伸变形
- [自动/综合] [P0] main.ts + v3.css: 摄像头激活(.v3-cam-box.is-show)时自动避让 .v3-coach-pill；调整 .v3-fist-bar 避开 .v3-prompt-pill；打开 activeModal 时暂停手势 dwell/pinch 自动点击
- [自动/综合] [P0] VoiceAsrBridge.ts / asr.ts / Electron preload: 无本地 ASR 模型或 sidecar 未监听 17801 时避免直接发起 ws://127.0.0.1:17801 连接产生 console.error，满足零控制台报错约束
- [自动/综合] [P1] PixiStage.ts + JuiceFX.ts: JuiceFX 在无粒子与拖尾时休眠 rAF 停止全屏 clearRect 空转；PixiStage 默认 maxFPS=60（TV 模式可更低）以降低 144Hz 屏幕下 853MB GPU 峰值占用与发热
- [自动/综合] [P1] v3.css: .v3-node.is-locked 改用不透明底色并仅对内部图标降透明度，避免海湾岛第 5 关圆框透出背景帆船造成视觉杂乱
- [人工/实机] BubbleSpeakScene: 3D 兔子 PNG 按原尺寸溢出 130x130 盒遮挡下方「小兔」文字，且底部状态文案与右下角 .v3-coach-pill 重叠裁切
- [人工/实机] BalanceScalePixiScene: 860x285 画布被 flex 拉伸为 916x433（1.43x 纵向变形），水果与天平木板压扁；tilt_maze/fruit_slice/steer_drive 亦存在 960x480->1132x524 轻微非等比拉伸
- [人工/实机] 真实摄像头开启时：右下角 .v3-cam-box 压住 .v3-coach-pill；顶部居中 .v3-fist-bar 遮挡关卡提示 .v3-prompt-pill；打开家长弹窗时 main.ts 手势 dwell 仍会误点按钮导致重绘脱离 DOM
- [人工/实机] 控制台日志出现 3 条 ws://127.0.0.1:17801/ ERR_CONNECTION_REFUSED 报错及 3 条 ScriptProcessorNode 弃用警告

## 人工确认已通过项

- [x] Electron 桌面壳真机启动 609ms、大地图就绪 1345ms，全流程 0 外网请求、0 HTTP 404、0 未捕获 pageerror，走查后 JS 堆稳定在 17.66MB 且无 Canvas 泄漏
- [x] 非摄像头模式下 5 座岛屿与四大 Matter.js 物理玩法帧率稳定 123-144 FPS，ResultStars 三星弹窗与 MaskTransition 正常渲染

## 下一阶段远端执行需求

- 完成上述 P0/P1 修复并考虑复用共享 PixiStage/预热 3D 图标纹理缩短切关挂载耗时（当前 763-1038ms），更新 .handoff/latest.json 与 HANDOFF.md 交还本地真机复验

