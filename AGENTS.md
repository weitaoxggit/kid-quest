# AGENTS.md · Kid-Quest 协作与远端-本地交接验证指南

本文件固化 **远端 Agent（架构/代码交付）** 与 **本地 Agent（拉取/编译/测试/真机验证）** 之间的标准化落地契约，消除口头转述、分支找错、漏跑测试或误改工作区等交互问题。

---

## 一、核心触发指令：验证远端任务

当用户发送以下任一意图或近似表述时，**立即触发本验证工作流**：
- `验证远端任务`
- `验收远端任务` / `验收远端分支`
- `拉取远端交接` / `检查远端交付` / `跑一下远端提交`

### 标准执行步骤（必须严格按序执行）

#### Step 1：保护本地工作区（安全门禁）
1. 执行 `git status --porcelain`。
2. 若本地存在未提交改动：
   - **禁止**使用 `git reset --hard` 或 `git checkout -- .` 丢弃用户本地代码；
   - 告知用户当前存在未提交变更，询问是 `git stash push -u` 暂存后再切分支，还是先提交。

#### Step 2：自动发现远端任务与交接契约
1. 执行同步与扫描脚本：
   ```bash
   node tools/handoff/verify-remote-task.mjs discover
   ```
   （脚本会自动执行 `git fetch origin --prune`，扫描所有远端分支上的 `.handoff/latest.json`，并按 `updatedAt` 倒序列出状态为 `ready_for_local_verification` 的任务。）
2. 目标分支选择规则：
   - 若用户明确指定了分支名或 PR 号，优先使用用户指定的目标；
   - 若用户未指定，自动选择最新更新时间且 `status === "ready_for_local_verification"` 的分支，并向用户汇报发现的其他候选分支（如有）。
   - 若远端没有任何含 `.handoff/latest.json` 的分支，则检查最新活跃的非 `master` 分支并提示缺少标准交接契约。

#### Step 3：拉取并切换至目标分支
1. 切换到对应远端分支并对齐最新提交：
   ```bash
   git checkout -B <branch> origin/<branch>
   ```
2. 完整读取以下两份交接契约文件（作为本次验证的唯一权威依据）：
   - **机读契约**：`.handoff/latest.json`
   - **人机说明**：`.handoff/HANDOFF.md`
3. 核对关键信息：`taskId`、`branch`、`pullRequest`、`environmentRequirements`（是否需要 `npm install`）、`verificationSteps`、`knownRisks` 与 `fixPolicy`。

#### Step 4：按契约执行本地验证流水线
1. 若 `environmentRequirements.installRequired === true`，先按说明安装依赖；若为 `false`，直接跳过依赖安装以节省时间。
2. 执行契约验证脚本：
   ```bash
   node tools/handoff/verify-remote-task.mjs run
   ```
   - 如用户同时要求跑可选步骤（如拉取离线 3D 图标或 Electron 打包），追加 `--include-optional`。
   - 脚本会按序在各步骤指定的 `cwd` 执行命令，记录退出码、耗时与日志尾部，并自动在 `.handoff/reports/<taskId>-report.md` 生成结构化验证报告。
3. **失败处理与自动修复策略（遵循 `fixPolicy`）**：
   - 若 `required: true` 的步骤失败，且契约中 `fixPolicy.autoFixAllowed === true`：
     - 仅在 `fixPolicy.allowedScopes` 范围内（如 TS 类型错误、导入路径、单测断言/音频键名对齐、局部 CSS 修复）进行最小修复，最多自动尝试 `fixPolicy.maxAutoFixRounds` 轮，并重新执行验证；
     - 超过轮次或涉及架构级分歧时，**立即停止并输出根因定位与修复建议**。
   - 严禁触碰 `fixPolicy.forbiddenActions`（默认包括：禁止未经确认合并到 `master`、禁止 `git push --force`、禁止关闭 Electron `contextIsolation`、禁止引入运行时外网强依赖）。

#### Step 5：输出结构化验收结论
向用户汇报以下固定结构（避免冗长刷屏）：
1. **交接任务信息**：`taskId`、分支名、PR 链接、当前 commit SHA。
2. **验证步骤结果表**：步骤 ID / 是否必需 / 状态（PASS / FAIL / SKIP）/ 耗时。
3. **本地修复记录**（如有）：修改了哪些文件、解决了什么问题（提醒用户是否提交并推送到该分支）。
4. **人工/视觉确认项**：列出 `.handoff/latest.json` 中 `manualCheckpoints` 供用户实机确认。
5. **下一步建议**：全部通过时询问是否推送本地修复或合并 PR；存在阻断项时给出明确修复方案。

---

## 二、远端 Agent 交付规范（反向约束）

当远端 Agent 在新分支完成开发并准备交接给本地验证时，**必须**在分支根目录写入并更新以下文件（详细字段见 `.handoff/CONTRACT.md`）：
1. `.handoff/latest.json`：严格符合 `contractVersion: "1.0"` 规范，`status` 设为 `"ready_for_local_verification"`，填齐 `verificationSteps`、`deliverables`、`knownRisks` 与 `fixPolicy`。
2. `.handoff/HANDOFF.md`：简明说明变更摘要、测试重点、回退方式与已知限制。
3. 如开启 PR，将 `pullRequest.number` 与 `pullRequest.url` 同步写入 `.handoff/latest.json`。

---

## 三、项目硬约束（Kid-Quest 通用）

- **全离线运行**：游戏构建后零运行时外网依赖（音频、字体、MediaPipe 模型、汉字笔顺均本地化）。
- **3–6 岁幼儿体验**：目标尺寸大、零识字门槛、零红叉/倒计时惩罚；无摄像头或无本地 ASR 时静默降级且零控制台报错。
- **双端安全**：`shells/desktop/` 保持 `contextIsolation: true`、`nodeIntegration: false`。
- **路径兼容**：主前端工程位于 `games/pinyin-td/`，保持与 `build/build.ps1`、`shells/desktop/`、`shells/tv/` 兼容。
