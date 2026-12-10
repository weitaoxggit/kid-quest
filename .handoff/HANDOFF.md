# 远端交接说明 · 豆豆岛 v3 桌面端视觉布局修复与构建脚本兼容加固（`feat/v3-pixi-overhaul`）

- **Task ID**：`2026-12-10-v3-ui-layout-and-build-hash-fix`（Round 3，契约版本 `2.0`）
- **已消费本地反馈 (`basedOnFeedbackId`)**：`fb-2026-12-10-v3-hardening-and-e2e-20261210020303`
- **当前接力棒 (`nextActor`)**：`local`
- **目标分支**：`feat/v3-pixi-overhaul`（已基于本地验证提交 `13dc2de8` 增量提交，完整保留本地修复）
- **关联 PR**：[#1](https://github.com/weitaoxggit/kid-quest/pull/1)
- **机读契约**：[`.handoff/latest.json`](./latest.json)

---

## 一、本次修复完成项（对应 Round 2 本地反馈全部 5 项问题）

1. **左下角 `.v3-doudou-dock` 遮挡第 1 关标题（1280×800 桌面端）**
   - 调整 `games/pinyin-td/src/v3/data/islands.ts` 全部 5 座岛的 S 形路线坐标：第 1 关节点 `y` 从 `62–66%` 抬高至 `42–44%`，整条路线避开左下角豆豆停靠区（`x < 42%, y > 68%`）；
   - 在 `games/pinyin-td/src/v3/v3.css` 为 `@media (max-width: 1440px), (max-height: 840px)` 收紧 `.v3-doudou-dock` 尺寸与气泡字号（按钮 `92px`、气泡最大宽 `280px`）。
2. **1280px 宽度下 `.v3-topbar` 换行拥挤与按钮文字竖排**
   - 为 `.v3-island-tab` 与 `.v3-top-actions .v3-btn` 增加 `white-space: nowrap; flex-shrink: 0;`；
   - 在 `v3.css` 新增 `@media (max-width: 1440px)` 紧凑规则，使 5 个主题岛 Tab 与右侧 5 个功能按钮在 `1280×800` / `1280×720` 下保持单行、零折行、零重叠，并保留 `<= 1024px` 窄屏安全换行兜底。
3. **Windows Electron 下退出按钮 `🚪` Emoji 渲染为缺字方框**
   - 在 `WorldMapScene.ts` 与 `ParentGateModal.ts`（家长中心与退出确认弹层）将 `🚪` 替换为纸艺粗描边内联 SVG 退出门图标（`.v3-ui-icon`）；
   - 在 `v3.css` 为 `--v3-font` 补充 `'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji'` 字体回退链。
4. **顶部居中 `.v3-fist-bar` 隐藏态黑边与阴影露头**
   - 将 `.v3-fist-bar` 默认隐藏位移改为 `translateX(-50%) translateY(calc(-100% - 36px))` 并叠加 `opacity: 0; pointer-events: none;`，仅在 `.is-show` 时平滑滑出显示。
5. **精简 Windows PowerShell 5.1 缺失 `Get-FileHash` 导致 `desktop-package` 失败**
   - 在 `build/build.ps1` 新增 `Get-Sha256Hex` 辅助函数：优先调用 `Get-FileHash`，若当前环境缺失则自动回退到 .NET `[System.Security.Cryptography.SHA256]::Create()` + `File::OpenRead` 流式计算；替换 `tv`、`desktop`、`installer` 全部 3 处哈希计算调用。
6. **补齐 Playwright E2E 视觉布局回归断言**
   - 更新 `games/pinyin-td/e2e/v3-verify.mjs`：在 `1920×1080`、`1280×800`（遍历全部 5 岛）与 `1280×720` 视口自动断言零横向溢出、顶栏单行不换行不重叠、关卡标题与 `.v3-doudou-dock` 零碰撞、`.v3-fist-bar` 完全移出视口且透明、退出按钮渲染 SVG 且无 `🚪` 字符。

---

## 二、本地推荐验证与回流步骤

```bash
# 1. 运行必需验收 + v3 E2E + Windows 桌面打包回归
node tools/handoff/verify-remote-task.mjs run --only typecheck,lint,unit-all,build-desktop,e2e-v3,desktop-package

# 2. 验证结束后打包回流契约（生成 .handoff/local-feedback.json 与 .handoff/FEEDBACK.md）
node tools/handoff/verify-remote-task.mjs pack-feedback \
  --summary "<一句话总结 Round 3 验证结果>"

# 3. 推送回分支
git add .handoff/
git commit -m "chore(handoff): 回传本地验证反馈 (2026-12-10-v3-ui-layout-and-build-hash-fix)"
git push origin feat/v3-pixi-overhaul
```
