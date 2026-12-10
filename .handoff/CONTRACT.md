# 远端-本地双向交接落地契约规范（Handoff Contract v2.0）

本规范定义了 `kid-quest` 仓库中 **Web/远端 Agent ↔ 本地 Agent** 之间双向零歧义交接的文件结构、JSON 字段契约、接力棒状态机与防重复消费规则。

---

## 1. 目录结构

```text
.handoff/
├── CONTRACT.md                     # 本双向契约规范（v2.0）
├── TEMPLATE.handoff.json           # 远端 → 本地 交接契约模板
├── TEMPLATE.local-feedback.json    # 本地 → 远端 回流反馈模板
├── latest.json                     # 【远端 → 本地】当前分支最新交付任务（机读唯一事实来源）
├── HANDOFF.md                      # 【远端 → 本地】人机可读交付说明
├── local-feedback.json             # 【本地 → 远端】本地验证后的最新结构化回流契约
├── FEEDBACK.md                     # 【本地 → 远端】人机可读验证结论与问题补充
└── reports/
    ├── <taskId>-report.md          # 本地自动生成的 Markdown 验证报告（可随反馈入库）
    └── <taskId>-last-run.json      # 本地最近一次 run 的机读原始结果（供 pack-feedback 自动采集）
tools/handoff/
└── verify-remote-task.mjs          # 零依赖 Node 双向契约工具（discover / status / inspect / run / pack-feedback）
```

---

## 2. 双向状态机与接力棒（`nextActor`）

用 `nextActor` 明确当前这一棒在谁手里，彻底消除“到底该本地跑还是远端改”的歧义：

| 阶段 | `latest.json.status` | `latest.json.nextActor` | `local-feedback.json.outcome` | 下一步触发方 |
| :--- | :--- | :---: | :---: | :--- |
| 远端开发中 | `in_progress` | `remote` | — | Web/远端 Agent 继续开发 |
| 远端交付完成 | `ready_for_local_verification` | `local` | *(尚未生成或为上一轮旧反馈)* | 本地 Agent（用户发 `验证远端任务`） |
| 本地验证失败/发现缺陷 | `blocked` | `remote` | `needs_remote_fix` | Web/远端 Agent（用户发 `处理本地验证结果`） |
| 本地通过，请求下一阶段 | `verified_pass` / `verified_with_fixes` | `remote` | `ready_for_next_iteration` | Web/远端 Agent（用户发 `继续远端任务`） |
| 全部通过，等待合并 | `verified_pass` / `verified_with_fixes` | `user` | `ready_to_merge` | 用户决定是否合并到 `master` |

### 防重复消费契约（Idempotency）
- 每次本地运行 `pack-feedback` 生成唯一的 `feedbackId`（如 `fb-<taskId>-<timestamp>`），记录它对应的 `forTaskId` 与 `verifiedCommitSha`。
- 远端 Agent 消费该反馈并产出新一轮交付时，在 `.handoff/latest.json` 中写入 `basedOnFeedbackId: "<feedbackId>"`，并将 `nextActor` 重新置为 `"local"`。
- 当 `latest.json.basedOnFeedbackId === local-feedback.json.feedbackId` 时，表示该份本地反馈**已被远端消费**，禁止再次重复触发。

---

## 3. 远端 → 本地契约：`.handoff/latest.json`（v2.0）

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
| `contractVersion` | `"2.0"` *(兼容 `"1.0"`)* | 是 | 契约协议版本 |
| `taskId` | `string` | 是 | 全局唯一任务 ID（建议 `YYYY-MM-DD-slug`） |
| `round` | `number` | 建议 | 本分支当前迭代轮次（从 `1` 递增） |
| `basedOnFeedbackId` | `string \| null` | 建议 | 本轮远端交付消费的上一份 `local-feedback.json.feedbackId` |
| `nextActor` | `"local" \| "remote" \| "user"` | 建议 | 当前接力棒归属方 |
| `status` | `string` | 是 | 见状态机表 |
| `branch` / `baseBranch` | `string` | 是 | 特性分支与目标合并基线 |
| `environmentRequirements` | `object` | 是 | `node`、`installRequired`、`networkRequiredForCore` |
| `deliverables` | `string[]` | 是 | 本轮核心新增/变更文件清单 |
| `verificationSteps` | `Step[]` | 是 | 标准化验证命令队列（`id`/`name`/`cwd`/`command`/`required`/`timeoutSec`） |
| `manualCheckpoints` | `string[]` | 否 | 需实机或视觉确认的体验要点 |
| `knownRisks` | `string[]` | 否 | 远端验证盲区与风险提示 |
| `fixPolicy` | `object` | 是 | 本地自动修复边界（`autoFixAllowed`、`maxAutoFixRounds`、`allowedScopes`、`forbiddenActions`） |

---

## 4. 本地 → 远端回流契约：`.handoff/local-feedback.json`（v2.0）

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
| `contractVersion` | `"2.0"` | 是 | 契约协议版本 |
| `feedbackId` | `string` | 是 | 本次本地验证反馈的唯一 ID |
| `forTaskId` | `string` | 是 | 对应验证的 `latest.json.taskId` |
| `branch` | `string` | 是 | 验证所在分支 |
| `verifiedCommitSha` | `string` | 是 | 本次验证时的本地 HEAD 提交 SHA（供远端核对防覆盖） |
| `createdAt` | `ISO-8601` | 是 | 反馈生成时间 |
| `outcome` | `"needs_remote_fix" \| "ready_for_next_iteration" \| "ready_to_merge"` | 是 | 决定远端 Agent 的分流处理策略 |
| `summary` | `string` | 是 | 一句话验证结论 |
| `overallRunStatus` | `"PASS" \| "FAIL" \| "NOT_RUN"` | 是 | 来自自动验证脚本的总体执行状态 |
| `reportPath` | `string \| null` | 否 | 相对仓库根目录的 Markdown 报告路径（统一使用 `/` 分隔） |
| `stepResults` | `StepResult[]` | 是 | 每个步骤的 `id`/`name`/`required`/`status`/`exitCode`/`durationMs`/`outputTail` |
| `localFixes` | `string[]` | 否 | 本地 Agent 在 `fixPolicy` 内顺手修复的内容摘要 |
| `manualCheckResults` | `{ passed: string[]; failed: string[] }` | 否 | 人工或真机检查的通过项与异常项 |
| `issuesFound` | `string[]` | 否 | 需要远端 Agent 深入分析与修复的具体问题列表 |
| `nextRequests` | `string[]` | 否 | 需要远端 Agent 在下一轮继续推进的新需求或里程碑 |

---

## 5. 防交互错位设计原则

1. **双向机读，消除人工粘贴报错**：本地 `run` 自动落盘 `-last-run.json`，`pack-feedback` 自动采集命令退出码与日志尾部写入 `local-feedback.json`，远端直接精准归因。
2. **明确接力棒归属**：通过 `nextActor` + `basedOnFeedbackId`，无论本地还是远端，一眼即可判断当前分支是否轮到自己行动。
3. **零覆盖安全保护**：远端在写代码前校验 `verifiedCommitSha` 并基于远端最新分支头增量提交，绝不冲掉本地已经推送的修复。
4. **截图不进 Git，结论进契约**：大体积截图仍由 `.gitignore` 忽略，本地将视觉检查结论写入 `manualCheckResults` 与 `issuesFound`，保持仓库轻量。
