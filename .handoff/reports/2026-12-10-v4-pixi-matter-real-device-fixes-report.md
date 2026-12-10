# 本地验证报告 · 第 2 轮真机体验缺陷专项修复：零控制台报错、零画布拉伸、语音泡泡防溢出、摄像头/握拳条防遮挡与 144Hz GPU/空转优化

- **Task ID**: `2026-12-10-v4-pixi-matter-real-device-fixes`
- **分支 / Commit**: `feat/v4-pixi-matter-overhaul` @ `c43b8df`（契约目标分支：`feat/v4-pixi-matter-overhaul`）
- **总体结论**: **PASS**
- **执行时间**: 2026-12-10T15:06:40.537Z → 2026-12-10T15:07:52.675Z

## 验证步骤明细

| ID | 步骤名称 | 必需 | 结果 | 耗时 | 命令 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `typecheck` | TypeScript 类型检查 | 是 | **PASS** | 4.7s | `npm run type-check` |
| `lint` | ESLint 语法与规则检查 | 是 | **PASS** | 3.7s | `npm run lint` |
| `unit-all` | 全量单元测试（含第 2 轮零 WS 报错、AnalyserNode、JuiceFX 空转休眠与弹窗回调回归） | 是 | **PASS** | 5.5s | `npx vitest run` |
| `build-desktop` | 桌面/TV 相对路径生产构建（--base=./） | 是 | **PASS** | 27.8s | `npm run build:desktop` |
| `e2e-v3` | v3/v4 Playwright E2E 视觉与布局回归（1920x1080 / 1280x800 / 1280x720） | 可选 | **PASS** | 30.3s | `node e2e/v3-verify.mjs` |

## 待人工/实机确认项

- [ ] Electron 真机打开 DevTools 并依次进入喂食咕噜、语音泡泡、打地鼠关卡：确认 0 条 ws://127.0.0.1:17801 ERR_CONNECTION_REFUSED 报错、0 条 ScriptProcessorNode 废弃警告
- [ ] 语音泡泡关（forest-3）在 1280x800 与 1920x1080 下检查 256px 3D 图标是否完整收束在泡泡内、不遮挡下方文字（如「小兔」），且底部提示文字与右下角 .v3-coach-pill 零重叠
- [ ] 依次进入小兔天平（orchard-4）、掌心迷宫（bay-3）、双刃切音果（explore-1）、驾驶舱小车（explore-2）、形状沙堡（bay-1）：确认画布 1:1 等比缩放，无任何纵向/横向拉伸变形
- [ ] 开启真实摄像头体感：确认右下角摄像头画中画出现后 .v3-coach-pill 自动左移避让；握拳返回条弹出时位于顶部提示条下方不遮挡；打开家长弹窗或退出弹窗期间手势悬停/捏合暂停自动触发，关闭弹窗后恢复正常
- [ ] 检查海湾岛第 5 关等未解锁节点底色不透明无背景帆船透底；在 144Hz 屏下观察 PixiStage 帧率上限（60fps）与静止态 GPU 占用明显下降
