# 远端交接说明 · 豆豆岛 v3 收口加固与 E2E 对齐（`feat/v3-pixi-overhaul`）

- **Task ID**：`2026-12-10-v3-hardening-and-e2e`（Round 2，契约版本 `2.0`）
- **当前接力棒 (`nextActor`)**：`local`
- **目标分支**：`feat/v3-pixi-overhaul`（已基于本地修复 `b499820` 继续提交）
- **关联 PR**：[#1](https://github.com/weitaoxggit/kid-quest/pull/1)
- **机读契约**：[`.handoff/latest.json`](./latest.json)

---

## 一、本次加固完成项

1. **消除默认离线启动 `icons-manifest.json` 404**
   - 新增 `games/pinyin-td/public/assets/v3/icons-manifest.json` 默认占位文件（`{ "icons": {} }`）并加固 `Artwork.ts`。
2. **补全 `v3.test.ts` 全模板与关键路径单测**
   - 覆盖全部 **15 种小游戏模板**挂载与销毁、`WorldMapScene` 长按门禁、`ParentGateModal`、`ExitConfirmModal` 及 `HandEngine` 无摄像头静默降级；
   - 加固 `HanziAndSlideScene.ts` 与 `src/v3/main.ts` 手势按钮原地刷新。
3. **对齐 v2 与新增 v3 Playwright E2E 脚本**
   - 更新 `e2e/quest-verify.mjs` 默认入口至 `/?v2`；
   - 新增 `e2e/v3-verify.mjs`（覆盖 5 岛切换、宠物小屋、家长防误触长按、5 岛代表性关卡进出、1080p/720p 零溢出与零 404）。
4. **升级双向交接契约 v2.0**
   - 同步 `AGENTS.md`、`.handoff/CONTRACT.md`、`.handoff/TEMPLATE.local-feedback.json` 与 `tools/handoff/verify-remote-task.mjs`（新增 `status` 与 `pack-feedback`）。

---

## 二、本地验证与回流给远端的标准步骤

```bash
# 1. 执行本地必需验证（可追加 e2e-v3）
node tools/handoff/verify-remote-task.mjs run --only typecheck,lint,unit-all,build-desktop,e2e-v3

# 2. 验证结束后打包回流契约（生成 .handoff/local-feedback.json 与 .handoff/FEEDBACK.md）
node tools/handoff/verify-remote-task.mjs pack-feedback \
  --summary "<一句话总结本地验证结果>" \
  --next-request "<如有下一阶段需求可写在这里>"

# 3. 推送回分支，随后在 Web/远端 Agent 发送「处理本地验证结果」即可闭环续作
git add .handoff/
git commit -m "chore(handoff): 回传本地验证反馈 (2026-12-10-v3-hardening-and-e2e)"
git push origin feat/v3-pixi-overhaul
```
