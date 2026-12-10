# AGENTS.md · Kid-Quest 双向协作与远端-本地交接契约指南（v2.0）

本文件固化 **Web/远端 Agent（架构设计、代码开发、根因修复）** 与 **本地 Agent（拉取代码、编译构建、单测/E2E、真机验证与反馈打包）** 之间的**双向落地契约**，通过“接力棒（`nextActor`）”状态机闭环协作，避免口头转述失真、分支找错、覆盖彼此提交或重复消费旧反馈。

---

## 一、双向接力全景（Token-Passing 闭环）

```text
  [Web/远端 Agent]                              [本地 Agent]
  开发/修复 → 写 .handoff/latest.json            拉取分支 → 运行验证脚本
  (nextActor: "local")                          写 .handoff/local-feedback.json + FEEDBACK.md
         │                                      (nextActor: "remote" 或 "user")
         └──── 用户发「验证远端任务」 ───────────────►│
         │                                           │
         │◄──── 用户发「处理本地验证结果 / 继续远端任务」 ──┘
```

| 触发方向 | 用户自然语言触发词（含近似表述） | 执行主体 | 权威输入文件 | 产出交接文件 |
| :--- | :--- | :--- | :--- | :--- |
| **远端 → 本地** | `验证远端任务`、`验收远端分支`、`拉取远端交接`、`跑一下远端提交` | **本地 Agent** | `.handoff/latest.json`<br>`.handoff/HANDOFF.md` | `.handoff/local-feedback.json`<br>`.handoff/FEEDBACK.md`<br>`.handoff/reports/<taskId>-report.md` |
| **本地 → 远端** | `处理本地验证结果`、`拉取本地反馈`、`分析本地验证`、`继续远端任务`、`根据本地验证继续执行` | **Web/远端 Agent** | `.handoff/local-feedback.json`<br>`.handoff/FEEDBACK.md`<br>`.handoff/reports/<taskId>-report.md` | 更新后的 `.handoff/latest.json`（新 `taskId` + `basedOnFeedbackId`）<br>`.handoff/HANDOFF.md` |

详细字段与状态流转规范见 [`.handoff/CONTRACT.md`](.handoff/CONTRACT.md)。

---

## 二、流程 A（本地 Agent 执行）：`验证远端任务`

当用户对**本地 Agent**发送 `验证远端任务` 或近似指令时，严格按序执行以下步骤：

### Step 1：保护本地工作区（安全门禁）
1. 执行 `git status --porcelain`。
2. 若本地存在未提交改动：
   - **禁止**使用 `git reset --hard` 或 `git checkout -- .` 丢弃用户本地代码；
   - 告知用户当前存在未提交变更，询问是 `git stash push -u` 暂存后再切分支，还是先提交。

### Step 2：自动发现待验收的远端任务
1. 执行：
   ```bash
   node tools/handoff/verify-remote-task.mjs discover
   ```
   （自动 `git fetch origin --prune`，扫描所有远端分支上的 `.handoff/latest.json` 与 `.handoff/local-feedback.json`，输出 `recommendedForLocal` 与候选列表。）
2. 目标选择规则：
   - 用户显式指定分支/PR 时优先使用用户指定目标；
   - 否则优先选择 `nextActor === "local"` 且 `status === "ready_for_local_verification"` 的最新分支；
   - 若同时存在多个候选分支，向用户简述候选列表。

### Step 3：拉取切换并读取交接契约
1. 切换到目标远端分支并对齐最新提交：
   ```bash
   git checkout -B <branch> origin/<branch>
   ```
2. 完整读取 `.handoff/latest.json` 与 `.handoff/HANDOFF.md`，核对 `taskId`、`environmentRequirements.installRequired`、`verificationSteps`、`knownRisks` 与 `fixPolicy`。

### Step 4：按契约执行本地验证流水线
1. 仅当 `environmentRequirements.installRequired === true` 时安装依赖。
2. 执行契约验证脚本：
   ```bash
   node tools/handoff/verify-remote-task.mjs run
   ```
   - 如用户要求连跑可选步骤（如 `e2e-v3`、`sync-fluent-icons`、`desktop-package`），追加 `--include-optional` 或 `--only <ids>`。
   - 脚本会自动生成 `.handoff/reports/<taskId>-report.md` 与 `.handoff/reports/<taskId>-last-run.json`。
3. **受控本地最小修复（遵循 `fixPolicy`）**：
   - 若 `required: true` 步骤失败且 `fixPolicy.autoFixAllowed === true`，仅在 `fixPolicy.allowedScopes` 范围内进行最多 `fixPolicy.maxAutoFixRounds` 轮最小修复并重跑验证；
   - 超出范围、超出轮次或需要较大架构调整时，**停止本地修改**，改为把完整失败现象打包回流给远端 Agent 处理。
   - 严禁触碰 `fixPolicy.forbiddenActions`。

### Step 5：生成回流契约（Local → Remote）并推送
验证结束后（无论通过、带修复通过，还是失败阻断），**必须**执行回流打包脚本，把本次本地验证证据固化为结构化契约：

```bash
node tools/handoff/verify-remote-task.mjs pack-feedback \
  --outcome <needs_remote_fix|ready_for_next_iteration|ready_to_merge> \
  --summary "<一句话总结本次本地验证结论>" \
  --issue "<可选，可重复：未解决的失败/界面/体感问题>" \
  --next-request "<可选，可重复：希望远端继续执行的下一阶段需求>" \
  --local-fix "<可选，可重复：本地顺手修复的说明>" \
  --manual-pass "<可选，可重复：人工已确认通过的条目>" \
  --manual-fail "<可选，可重复：人工发现异常的条目>"
```

脚本会自动：
1. 写入 `.handoff/local-feedback.json`（含唯一 `feedbackId`、`forTaskId`、`verifiedCommitSha`、各步骤耗时与失败日志尾部、问题列表与下一步指令）；
2. 写入 `.handoff/FEEDBACK.md`（人机可读回流摘要）；
3. 更新 `.handoff/latest.json` 的 `status` 与 `nextActor`（需远端处理时翻转为 `"remote"`，已就绪待合并时设为 `"user"`）。

随后向用户汇报结构化验收表，并将本次本地修复（如有）与 `.handoff/` 反馈文件提交并推送至**当前特性分支**（禁止强推，禁止合并 `master`）：
```bash
git add .handoff/ <已修改源码文件>
git commit -m "chore(handoff): 回传本地验证反馈 (<taskId>)"
git push origin <branch>
```
并在结尾提示用户：现在可在 Web/远端 Agent 发送 **`处理本地验证结果`** 或 **`继续远端任务`**。

---

## 三、流程 B（Web/远端 Agent 执行）：`处理本地验证结果` / `继续远端任务`

当用户对**Web/远端 Agent**发送 `处理本地验证结果`、`拉取本地反馈`、`继续远端任务`、`根据本地验证继续执行` 或近似指令时，严格按序执行以下步骤：

### Step 1：自动发现含本地反馈的目标分支
1. 通过 GitHub 仓库工具列出活跃分支（`list_branches`）与近期提交（`list_commits`）；若用户指定分支或 PR 号则直达目标。
2. 读取候选分支上的 `.handoff/latest.json` 与 `.handoff/local-feedback.json`，筛选满足以下任一条件的最新分支：
   - `latest.json` 中 `nextActor === "remote"`；
   - 或存在尚未被消费的 `local-feedback.json`（即 `latest.json.basedOnFeedbackId !== local-feedback.json.feedbackId`）。
3. 若分支存在更新的本地提交但缺少 `local-feedback.json`，则读取最新提交 diff 与 `.handoff/reports/` 报告，同时提示用户本地未运行 `pack-feedback`。

### Step 2：核对基线与完整读取本地证据
1. 检查分支最新 commit SHA，确保后续所有写操作均**基于该分支最新 SHA 增量提交**，严禁覆盖本地 Agent 已推送的修复。
2. 完整读取：
   - `.handoff/local-feedback.json`（机读反馈事实来源）
   - `.handoff/FEEDBACK.md`（人工/本地 Agent 补充说明）
   - `local-feedback.json.reportPath` 指向的 `.handoff/reports/<taskId>-report.md`（如已入库）
3. **防重复消费校验**：若 `latest.json.basedOnFeedbackId === local-feedback.json.feedbackId` 且用户未提出新需求，直接告知该份本地反馈已处理并等待新一轮本地验证，避免死循环。

### Step 3：按 `outcome` 分流分析与执行
根据 `local-feedback.json.outcome` 执行对应动作：
- **`needs_remote_fix`（阻断/失败/实机缺陷）**：
  1. 逐条分析 `stepResults` 中的失败退出码与 `outputTail`、`issuesFound` 与 `manualCheckResults.failed`；
  2. 先输出精炼的根因定位，再直接修改对应源码、测试或配置并推送到当前特性分支；
  3. 确保修复不违反 `fixPolicy.forbiddenActions` 与项目硬约束。
- **`ready_for_next_iteration`（本轮通过，推进下一阶段）**：
  1. 确认本轮验证已通过并吸收本地已提交的微调（`localFixes`）；
  2. 按 `nextRequests`（以及用户当前消息补充的需求和 `planDoc` 后续里程碑）继续落地新功能、优化或补齐测试并推送到当前特性分支。
- **`ready_to_merge`（全部验收通过，无后续开发）**：
  1. 核对 PR 状态、交付清单与文档一致性；
  2. 若用户未明确指令合并，**禁止擅自合并到 `master`**，向用户汇报已具备合并条件并等待确认。

### Step 4：翻新远端交接契约（Remote → Local）
完成代码推送后，**必须**同步更新目标分支的：
1. `.handoff/latest.json`：
   - 生成新的 `taskId`（并递增 `round`）；
   - 设置 `status: "ready_for_local_verification"`、`nextActor: "local"`；
   - 写入 `basedOnFeedbackId: "<本次消费的 local-feedback.json.feedbackId>"`（完成消费闭环）；
   - 准确更新 `deliverables`、`environmentRequirements`、`verificationSteps`、`knownRisks` 与 `manualCheckpoints`。
2. `.handoff/HANDOFF.md`：记录本轮针对上一份本地反馈的修复清单、新增交付与重点验证项。

### Step 5：输出结构化回流交付汇报
向用户汇报固定 4 项内容：
1. **已消费的本地反馈**：`feedbackId`、本地验证 commit SHA、`outcome` 摘要。
2. **本轮分析与变更**：逐条回应 `issuesFound` / `failedSteps` / `nextRequests` 的落地点与新提交 SHA。
3. **新一轮交接契约**：新的 `taskId`、`round`、是否需要 `npm install`、关键验证步骤。
4. **下一步指令**：提示用户在本地 Agent 发送 **`验证远端任务`** 开启下一轮自动验收。

---

## 四、项目硬约束（Kid-Quest 通用）

- **全离线运行**：游戏构建后零运行时外网依赖（音频、字体、MediaPipe 模型、汉字笔顺均本地化）。
- **3–6 岁幼儿体验**：目标尺寸大、零识字门槛、零红叉/倒计时惩罚；无摄像头或无本地 ASR 时静默降级且零控制台报错。
- **双端安全**：`shells/desktop/` 保持 `contextIsolation: true`、`nodeIntegration: false`。
- **路径兼容**：主前端工程位于 `games/pinyin-td/`，保持与 `build/build.ps1`、`shells/desktop/`、`shells/tv/` 兼容。
- **分支与合并红线**：未经用户明确确认禁止合并到 `master`，禁止 `git push --force`。
