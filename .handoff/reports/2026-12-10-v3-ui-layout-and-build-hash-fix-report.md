# 本地验证报告 · 豆豆岛 v3：1280×800 桌面端布局/遮挡/图标修复与 build.ps1 SHA256 兼容加固

- **Task ID**: `2026-12-10-v3-ui-layout-and-build-hash-fix`
- **分支 / Commit**: `feat/v3-pixi-overhaul` @ `03e9d3b`（契约目标分支：`feat/v3-pixi-overhaul`）
- **总体结论**: **PASS**
- **执行时间**: 2026-12-10T05:56:27.788Z → 2026-12-10T06:01:28.095Z

## 验证步骤明细

| ID | 步骤名称 | 必需 | 结果 | 耗时 | 命令 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `typecheck` | TypeScript 类型检查 | 是 | **PASS** | 5.5s | `npm run type-check` |
| `lint` | ESLint 语法与规则检查 | 是 | **PASS** | 4.9s | `npm run lint` |
| `unit-all` | 全量单元测试（含 v3 全 15 模板、家长门禁、HandEngine 无摄像头降级与离线零 404） | 是 | **PASS** | 6.7s | `npx vitest run` |
| `build-desktop` | 桌面/TV 相对路径生产构建（--base=./） | 是 | **PASS** | 33.5s | `npm run build:desktop` |
| `e2e-v3` | 可选：v3 Playwright E2E（含 1920x1080 / 1280x800 / 1280x720 布局、遮挡、握拳条与 SVG 图标回归断言） | 可选 | **PASS** | 21.2s | `node e2e/v3-verify.mjs` |
| `sync-fluent-icons` | 可选：同步离线 Microsoft Fluent 3D 图标（MIT） | 可选 | **SKIP** | 0.0s | `node scripts/sync-visual-assets.mjs` |
| `desktop-package` | 可选：打包 Windows 桌面版并运行全链路测试（验证 build.ps1 Get-Sha256Hex 兼容兜底） | 可选 | **PASS** | 228.5s | `powershell -NoProfile -ExecutionPolicy Bypass -File build/build.ps1 -Targets "game,desktop,test" -SkipInstall` |

## 待人工/实机确认项

- [ ] 桌面端 1280x800 视口下切换全部 5 大主题岛：第 1 关标题与左下角豆豆组件（.v3-doudou-dock）完全无遮挡
- [ ] 桌面端 1280x800 与 TV 1280x720 视口下：顶栏 5 个岛屿 Tab 与右侧功能按钮保持单行，无 2 行换行、无“体感开启”折行、无“退出”竖排
- [ ] 大地图右上角“退出”、家长控制中心“退出应用”、退出确认弹层“确认退出”均渲染粗描边 SVG 门图标，Windows Electron 下无缺字方框
- [ ] 未触发握拳返回手势时，顶部居中无 .v3-fist-bar 残留黑边或阴影露头
- [ ] 在精简 Windows PowerShell 5.1 环境下执行 desktop-package 步骤：成功生成 KidQuest.exe 与 SHA256SUMS.txt，不再报 Get-FileHash 未找到
