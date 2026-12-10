# 远端-本地交接落地契约规范（Handoff Contract v1.0）

本规范定义了 `kid-quest` 仓库中 **远端 Agent → 本地 Agent** 之间零歧义交接的文件结构、JSON 字段契约与状态机。

---

## 1. 目录结构

```text
.handoff/
├── CONTRACT.md                  # 本契约规范
├── TEMPLATE.handoff.json        # 每次新建任务可复制的标准 JSON 模板
├── latest.json                  # 当前分支最新待验收任务的机读契约（唯一事实来源）
├── HANDOFF.md                   # 当前分支人机可读交接说明
└── reports/                     # 本地 verify-remote-task.mjs 自动生成的验证报告（按 taskId 命名）
tools/handoff/
└── verify-remote-task.mjs       # 零依赖 Node 发现/校验/执行/报告工具
```

---

## 2. 状态流转（`status` 字段）

| 状态值 | 含义 | 写入方 |
| :--- | :--- | :--- |
| `in_progress` | 远端仍在开发，暂不建议本地验收 | 远端 Agent |
| `ready_for_local_verification` | 远端交付完成，等待本地拉取验证 | 远端 Agent |
| `verified_pass` | 本地必需项全部通过，可待用户决定合并 | 本地 Agent |
| `verified_with_fixes` | 本地完成最小修复后全部通过，待推送/合并 | 本地 Agent |
| `blocked` | 本地验证遇到无法自动修复的阻断问题 | 本地 Agent |

---

## 3. `.handoff/latest.json` 核心字段说明

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `contractVersion` | `"1.0"` | 是 | 契约协议版本 |
| `taskId` | `string` | 是 | 全局唯一任务标识（建议 `YYYY-MM-DD-slug`） |
| `title` | `string` | 是 | 一句话任务名称 |
| `status` | `string` | 是 | 见上方状态流转表 |
| `updatedAt` | `ISO-8601` | 是 | 最近更新时间，用于多分支时自动选取最新交接 |
| `branch` | `string` | 是 | 目标交付分支名 |
| `baseBranch` | `string` | 是 | 目标合并基线分支（通常为 `master`） |
| `pullRequest` | `{ number, url } \| null` | 否 | 关联 PR 信息 |
| `planDoc` | `string` | 否 | 关联实施计划文档路径 |
| `environmentRequirements` | `object` | 是 | 明确 `node` 版本、`installRequired`、`networkRequiredForCore` |
| `deliverables` | `string[]` | 是 | 本次新增/修改的核心文件或目录清单 |
| `verificationSteps` | `Step[]` | 是 | 按顺序执行的本地命令列表（含 `id`/`name`/`cwd`/`command`/`required`） |
| `manualCheckpoints` | `string[]` | 否 | 需要人工或界面截图确认的体验验收点 |
| `knownRisks` | `string[]` | 否 | 远端无法执行的验证盲区或已知风险提示 |
| `fixPolicy` | `object` | 是 | 明确本地 Agent 自动修复权限、最大轮次、允许范围与红线禁令 |

---

## 4. 防交互错位设计原则

1. **机读优先，杜绝口头猜命令**：所有验证命令与工作目录均固化在 `verificationSteps` 中，本地 Agent 直接调用 `node tools/handoff/verify-remote-task.mjs run`，不再猜测应该在根目录还是子目录跑什么命令。
2. **显式声明依赖变更**：通过 `environmentRequirements.installRequired` 明确告知本地是否需要重装 `node_modules`，避免无谓联网或漏装报错。
3. **划清自动修复红线**：通过 `fixPolicy` 明确哪些小错可以本地直接修、哪些红线绝不越界（如自动合并 `master` 或强推）。
4. **可追溯报告闭环**：每次本地运行自动落盘 `.handoff/reports/<taskId>-report.md`，便于回传或下次对话直接引用。
