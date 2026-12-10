# 远端交接说明 · 豆豆岛 v3 收口加固与 E2E 对齐（`feat/v3-pixi-overhaul`）

- **Task ID**：`2026-12-10-v3-hardening-and-e2e`
- **目标分支**：`feat/v3-pixi-overhaul`（已基于本地修复 `b499820` 继续提交）
- **关联 PR**：[#1](https://github.com/weitaoxggit/kid-quest/pull/1)
- **机读契约**：[`.handoff/latest.json`](./latest.json)

---

## 一、本次加固完成项

1. **消除默认离线启动 `icons-manifest.json` 404**
   - 新增 `games/pinyin-td/public/assets/v3/icons-manifest.json` 默认占位文件（`{ "icons": {} }`），Vite 开发/预览与 `npm run build:desktop` 均直接产出该文件；
   - 强化 `src/v3/render/Artwork.ts` 边界判断并新增 `resetSyncedIcons()` 辅助测试；未运行 `sync-visual-assets.mjs` 时保持 HTTP 200、零 404、零控制台报错并无缝渲染纸艺粗描边 SVG。
2. **补全 `v3.test.ts` 全模板与关键路径单测**
   - 覆盖全部 **15 种小游戏模板**（`feed_monster`、`whack_mole`、`bubble_speak`、`slide_blend`、`shadow_guess`、`hanzi_trace`、`memory_pair`、`clap_rhythm`、`finger_pick`、`pattern_train`、`balance_scale`、`shape_castle`、`tilt_maze`、`fruit_slice`、`steer_drive`）的挂载与销毁清理验证；
   - 同步加固 `HanziAndSlideScene.ts`（预取离线笔顺 JSON 再注入 `HanziWriter.create`，避免任何未捕获异步异常）；
   - 新增 `WorldMapScene` 家长按钮防误触长按（短按不打开、1.8s 长按打开）、`ParentGateModal` 分龄/灵敏度/解锁/退出测试、`ExitConfirmModal` 测试，以及 `HandEngine.start()` 在无 `navigator.mediaDevices` 时静默降级不抛异常单测；
   - 加固 `src/v3/main.ts`：手势状态异步切换时仅原地更新按钮文案，不再整页重建地图而打断家长长按或关闭弹层（同时完整保留 `b499820` 的 `currentIsland` 闭包窄化修复）。
3. **对齐 v2 与新增 v3 Playwright E2E 脚本**
   - 更新 `games/pinyin-td/e2e/quest-verify.mjs`：默认入口切换为 `/?v2`，并在 `QUEST_BASE` 未显式带版本参数时自动补齐 `?v2=1`，确保独立运行与 `build/build.ps1` 的 `test` 目标均保持 v2 回归通过；
   - 新增 `games/pinyin-td/e2e/v3-verify.mjs`：验证 `/` 首屏 5 岛切换、宠物小屋喂果、家长门禁防误触短按+长按、5 岛代表性关卡进入与退出、退出确认弹层，以及 `1920×1080` 与 `1280×720` 零横向溢出、零 `console.error`、零 HTTP 404（支持自动拉起与回收 `vite preview`）。
4. **更新交接契约**
   - `.handoff/latest.json` 已升级至 `2026-12-10-v3-hardening-and-e2e`，`verificationSteps` 包含必需的 `typecheck`、`lint`、`unit-all`、`build-desktop` 以及可选的 `e2e-v3`、`sync-fluent-icons`、`desktop-package`。

---

## 二、本地推荐验收命令

```bash
# 必需验收（type-check + lint + vitest + build:desktop）
node tools/handoff/verify-remote-task.mjs run

# 包含 v3 Playwright E2E（或连同桌面打包）
node tools/handoff/verify-remote-task.mjs run --only typecheck,lint,unit-all,build-desktop,e2e-v3
```
