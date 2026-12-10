# 本地验证回流说明 · 豆豆岛 v3：1280×800 桌面端布局/遮挡/图标修复与 build.ps1 SHA256 兼容加固
- **Feedback ID**: `fb-2026-12-10-v3-ui-layout-and-build-hash-fix-20261210060211`
- **对应远端任务**: `2026-12-10-v3-ui-layout-and-build-hash-fix`
- **验证分支 / Commit**: `feat/v3-pixi-overhaul` @ `03e9d3b`
- **回流结论 (`outcome`)**: **`ready_to_merge`**
- **接力棒归属 (`nextActor`)**: **`user`**
- **自动验证总状态**: **PASS**
- **完整报告路径**: `.handoff/reports/2026-12-10-v3-ui-layout-and-build-hash-fix-report.md`
## 一、验证摘要
Round 3 全部自动化验证（typecheck/lint/155单测/build-desktop/e2e-v3/desktop-package）与 Electron 1280x800 实机截屏复检全部通过，此前发现的5项布局与构建问题已彻底闭环，分支已具备合并条件。
## 二、自动化验证明细

| ID | 步骤名称 | 必需 | 结果 | 耗时 |
| :--- | :--- | :---: | :---: | :---: |
| `typecheck` | TypeScript 类型检查 | 是 | **PASS** | 5.5s |
| `lint` | ESLint 语法与规则检查 | 是 | **PASS** | 4.9s |
| `unit-all` | 全量单元测试（含 v3 全 15 模板、家长门禁、HandEngine 无摄像头降级与离线零 404） | 是 | **PASS** | 6.7s |
| `build-desktop` | 桌面/TV 相对路径生产构建（--base=./） | 是 | **PASS** | 33.5s |
| `e2e-v3` | 可选：v3 Playwright E2E（含 1920x1080 / 1280x800 / 1280x720 布局、遮挡、握拳条与 SVG 图标回归断言） | 可选 | **PASS** | 21.2s |
| `sync-fluent-icons` | 可选：同步离线 Microsoft Fluent 3D 图标（MIT） | 可选 | **SKIP** | 0.0s |
| `desktop-package` | 可选：打包 Windows 桌面版并运行全链路测试（验证 build.ps1 Get-Sha256Hex 兼容兜底） | 可选 | **PASS** | 228.5s |

## 人工确认已通过项

- [x] Electron 1280x800 实机截屏 (desktop-smoke-r3.png)：顶栏5岛与右侧5按钮单行排布零折行、第1关「听叫声喂咕噜」与左下角豆豆气泡完全无遮挡
- [x] 大地图右上角退出按钮渲染纸艺 SVG 门图标且无缺字方框；屏幕顶部居中无 .v3-fist-bar 露边阴影
- [x] e2e/v3-verify.mjs (1920x1080/1280x800/1280x720 布局、碰撞与图标断言) 全量通过，零 404 与零 console error
- [x] build/build.ps1 -Targets 'game,desktop,test' -SkipInstall 在本机 PowerShell 一次跑通：生成 KidQuest.exe 与 SHA256SUMS.txt，且全量单测+smoke.mjs+tv-input.mjs+quest-verify.mjs 全过

