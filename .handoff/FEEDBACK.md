# 本地验证回流说明 · 豆豆岛 v3 收口加固：离线零 404、全 15 模板单测、家长门禁与 v3/v2 Playwright E2E 对齐
- **Feedback ID**: `fb-2026-12-10-v3-hardening-and-e2e-20261210020303`
- **对应远端任务**: `2026-12-10-v3-hardening-and-e2e`
- **验证分支 / Commit**: `feat/v3-pixi-overhaul` @ `307d4d3`
- **回流结论 (`outcome`)**: **`needs_remote_fix`**
- **接力棒归属 (`nextActor`)**: **`remote`**
- **自动验证总状态**: **PASS**
- **完整报告路径**: `.handoff/reports/2026-12-10-v3-hardening-and-e2e-report.md`
## 一、验证摘要
核心自动化（typecheck/lint/155单测/build-desktop/e2e-v3/v2与legacy E2E）全部通过；但桌面端 1280x800 实机截屏发现 4 处地图UI布局/遮挡/图标缺陷，且 build.ps1 在精简 PowerShell 下缺 Get-FileHash 导致打包流程中断。
## 二、自动化验证明细

| ID | 步骤名称 | 必需 | 结果 | 耗时 |
| :--- | :--- | :---: | :---: | :---: |
| `typecheck` | TypeScript 严格类型检查 | 是 | **PASS** | 3.5s |
| `lint` | ESLint 语法与规则检查 | 是 | **PASS** | 3.5s |
| `unit-all` | 全量单元测试（含 v3 全 15 模板、家长门禁、HandEngine 无摄像头降级与离线零 404） | 是 | **PASS** | 4.9s |
| `build-desktop` | 桌面/TV 相对路径生产构建（--base=./） | 是 | **PASS** | 20.5s |
| `e2e-v3` | 可选：v3 专用 Playwright E2E（5岛/宠物屋/家长长按/5代表关卡/1080p+720p/零404） | 可选 | **PASS** | 16.4s |
| `sync-fluent-icons` | 可选：同步离线 Microsoft Fluent 3D 图标（MIT） | 可选 | **SKIP** | 0.0s |
| `desktop-package` | 可选：打包 Windows 桌面版并运行全链路测试（含已对齐 /?v2 的 quest-verify.mjs） | 可选 | **FAIL** | 94.8s |

## 三、本地已完成的最小修复

- games/pinyin-td/src/v3/v3.test.ts: 为家长长按测试补齐 vi.useFakeTimers({ toFake: [..., 'performance', 'Date'] }) 与 vi.useRealTimers() 恢复
- tools/handoff/verify-remote-task.mjs: 修复第542-543行 pack-feedback 模板字符串中未转义反引号导致的 SyntaxError

## 四、需远端分析与修复的问题

- [自动/综合] [UI-1280x800桌面实机] 左下角小狐狸豆豆提示气泡(.v3-doudou-dock)遮挡第1关节点下方的标题文字（建议上移第1关 mapPos.y 或把豆豆/气泡移至右下角或缩小占位）
- [自动/综合] [UI-1280x800桌面实机] .v3-topbar 在 1280px 宽度下过挤，导致左侧5个岛屿 Tab 折成两行、右侧「体感开启」折成三行椭圆、「退出」竖排换行；建议在 <=1360px 下紧凑排布或采用两行独立分区
- [自动/综合] [UI-桌面端字体] WorldMapScene.ts 退出按钮中的 🚪 emoji 在 Windows Electron 环境下渲染为方块乱码（--v3-font 首选 ZCOOL KuaiLe 回退缺失），建议替换为绘本风 SVG 图标
- [自动/综合] [UI-全局细节] v3.css 第744行 .v3-fist-bar 默认 top:18px + translateY(-120%) 无法完全移出视口，导致屏幕最顶部中央始终露出一截底边与阴影，建议改为 translateY(calc(-100% - 32px)) + opacity:0
- [自动/综合] [构建脚本] build/build.ps1 第327行 Get-FileHash 在本机精简 Windows PowerShell 5.1 下报 CommandNotFoundException 导致 desktop-package 步骤未能继续跑 test 目标（单独运行 -Targets test 全部通过），建议增加 .NET SHA256 兜底
- [人工/实机] Electron 1280x800 实机截屏 (desktop-smoke.png) 发现顶栏折行挤压、第1关标题被豆豆气泡遮挡、顶部 .v3-fist-bar 露边与 🚪 emoji 渲染方框

## 人工确认已通过项

- [x] e2e/v3-verify.mjs (5岛各6关、宠物小屋喂果、家长一键解锁全30关、5代表关卡、1080p/720p零横向溢出、零404/零console.error)
- [x] build/build.ps1 -Targets test (18文件155单测 + smoke.mjs + tv-input.mjs + quest-verify.mjs/?v2 全部通过)
- [x] Electron 打包产物 KidQuest.exe (KIDQUEST_SMOKE) 成功启动离线桌面服务并渲染豆豆岛 v3 与摄像头画面

## 下一阶段远端执行需求

- 修复 WorldMapScene.ts + v3.css + islands.ts 在 1280x800/1280x720 下的顶栏折行挤压、豆豆遮挡第1关标题、.v3-fist-bar 露边与 🚪 emoji 方框问题
- 更新 e2e/v3-verify.mjs 增加元素碰撞/遮挡断言（例如第1关标题包围盒与 .v3-doudou-dock 不相交、顶栏不折行挤压、.v3-fist-bar 完全在视口外）
- 在 build/build.ps1 第327行（及 Update-Sums 相关哈希计算）为 Get-FileHash 增加 [System.Security.Cryptography.SHA256]::Create() 兼容兜底，确保 desktop-package 一次跑通

