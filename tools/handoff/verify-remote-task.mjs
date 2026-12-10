#!/usr/bin/env node
/**
 * Bidirectional Remote <-> Local Handoff CLI (zero external dependencies, Contract v2.0).
 *
 * Subcommands:
 *   discover      Fetch origin and scan remote branches for pending local/remote handoffs.
 *   status        Show current branch handoff baton (nextActor), latest.json & local-feedback.json.
 *   inspect       Validate and print .handoff/latest.json (or --file <path>).
 *   run           Execute verificationSteps from .handoff/latest.json and write report + last-run JSON.
 *   pack-feedback Package local verification results + issues/next-requests into
 *                 .handoff/local-feedback.json & .handoff/FEEDBACK.md for Web/Remote Agent consumption.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const HANDOFF_DIR = path.join(REPO_ROOT, '.handoff');
const DEFAULT_CONTRACT_PATH = path.join(HANDOFF_DIR, 'latest.json');
const DEFAULT_FEEDBACK_PATH = path.join(HANDOFF_DIR, 'local-feedback.json');
const DEFAULT_FEEDBACK_MD_PATH = path.join(HANDOFF_DIR, 'FEEDBACK.md');
const REPORTS_DIR = path.join(HANDOFF_DIR, 'reports');

function runGit(args) {
  const res = spawnSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  return {
    ok: res.status === 0,
    status: res.status ?? 1,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
  };
}

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) {
    return process.argv[idx + 1];
  }
  return null;
}

function getArgValues(flag) {
  const values = [];
  for (let i = 0; i < process.argv.length; i += 1) {
    if (process.argv[i] === flag && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) {
      values.push(process.argv[i + 1]);
    }
  }
  return values;
}

function toPosixRel(absPath) {
  return path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
}

function safeReadJson(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function loadContract(contractPath) {
  if (!fs.existsSync(contractPath)) {
    console.error(`[handoff] 未找到交接契约文件: ${contractPath}`);
    process.exit(1);
  }
  const data = safeReadJson(contractPath);
  if (!data) {
    console.error(`[handoff] 无法解析 JSON 契约文件: ${contractPath}`);
    process.exit(1);
  }
  const requiredFields = ['contractVersion', 'taskId', 'title', 'status', 'branch', 'verificationSteps'];
  const missing = requiredFields.filter((k) => data[k] === undefined || data[k] === null);
  if (missing.length > 0) {
    console.error(`[handoff] 契约缺少必填字段: ${missing.join(', ')}`);
    process.exit(1);
  }
  return data;
}

function inferNextActor(contract, feedback) {
  if (contract?.nextActor) return contract.nextActor;
  if (feedback && contract?.basedOnFeedbackId !== feedback.feedbackId) {
    if (feedback.outcome === 'ready_to_merge') return 'user';
    return 'remote';
  }
  if (contract?.status === 'ready_for_local_verification') return 'local';
  if (contract?.status === 'blocked') return 'remote';
  return 'user';
}

function cmdDiscover() {
  const noFetch = process.argv.includes('--no-fetch');
  if (!noFetch) {
    const f = runGit(['fetch', 'origin', '--prune']);
    if (!f.ok) {
      console.error('[handoff] git fetch origin 失败:', f.stderr || f.stdout);
      process.exit(1);
    }
  }

  const refsRes = runGit([
    'for-each-ref',
    '--sort=-committerdate',
    '--format=%(refname:short)|%(objectname:short)|%(committerdate:iso8601)',
    'refs/remotes/origin',
  ]);
  if (!refsRes.ok) {
    console.error('[handoff] 读取远端分支失败:', refsRes.stderr);
    process.exit(1);
  }

  const candidates = [];
  for (const line of refsRes.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [ref, sha, date] = line.split('|');
    if (!ref || ref === 'origin/HEAD' || ref === 'origin/master' || ref === 'origin/main') continue;

    const showLatest = runGit(['show', `${ref}:.handoff/latest.json`]);
    if (!showLatest.ok || !showLatest.stdout) continue;

    const showFeedback = runGit(['show', `${ref}:.handoff/local-feedback.json`]);
    let feedback = null;
    if (showFeedback.ok && showFeedback.stdout) {
      try {
        feedback = JSON.parse(showFeedback.stdout);
      } catch {
        feedback = null;
      }
    }

    try {
      const contract = JSON.parse(showLatest.stdout);
      const feedbackUnconsumed = Boolean(
        feedback && feedback.feedbackId && contract.basedOnFeedbackId !== feedback.feedbackId
      );
      const nextActor = inferNextActor(contract, feedback);
      candidates.push({
        ref,
        branch: contract.branch || ref.replace(/^origin\//, ''),
        sha,
        commitDate: date,
        taskId: contract.taskId || 'unknown',
        round: contract.round ?? 1,
        title: contract.title || '',
        status: contract.status || 'unknown',
        nextActor,
        updatedAt: contract.updatedAt || date,
        pullRequest: contract.pullRequest || null,
        requiredSteps: Array.isArray(contract.verificationSteps)
          ? contract.verificationSteps.filter((s) => s.required).length
          : 0,
        feedback: feedback
          ? {
              feedbackId: feedback.feedbackId,
              outcome: feedback.outcome,
              createdAt: feedback.createdAt,
              unconsumed: feedbackUnconsumed,
            }
          : null,
      });
    } catch {
      candidates.push({
        ref,
        branch: ref.replace(/^origin\//, ''),
        sha,
        commitDate: date,
        taskId: 'parse-error',
        round: 0,
        title: '无法解析 .handoff/latest.json',
        status: 'invalid',
        nextActor: 'user',
        updatedAt: date,
        pullRequest: null,
        requiredSteps: 0,
        feedback: null,
      });
    }
  }

  candidates.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

  const recommendedForLocal =
    candidates.find((c) => c.nextActor === 'local' || c.status === 'ready_for_local_verification') ||
    null;
  const recommendedForRemote =
    candidates.find(
      (c) =>
        c.nextActor === 'remote' ||
        (c.feedback && c.feedback.unconsumed && c.feedback.outcome !== 'ready_to_merge')
    ) || null;

  const statusDirty = runGit(['status', '--porcelain']).stdout;
  const output = {
    currentBranch: runGit(['rev-parse', '--abbrev-ref', 'HEAD']).stdout,
    workspaceClean: statusDirty.length === 0,
    recommended: recommendedForLocal || candidates[0] || null,
    recommendedForLocal,
    recommendedForRemote,
    candidates,
  };

  console.log(JSON.stringify(output, null, 2));
}

function cmdStatus() {
  const currentBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).stdout;
  const currentSha = runGit(['rev-parse', '--short', 'HEAD']).stdout;
  const dirty = runGit(['status', '--porcelain']).stdout;
  const contract = safeReadJson(DEFAULT_CONTRACT_PATH);
  const feedback = safeReadJson(DEFAULT_FEEDBACK_PATH);

  const feedbackConsumed = Boolean(
    feedback && contract && contract.basedOnFeedbackId === feedback.feedbackId
  );

  console.log(
    JSON.stringify(
      {
        currentBranch,
        currentSha,
        workspaceClean: dirty.length === 0,
        nextActor: contract ? inferNextActor(contract, feedback) : null,
        latestTask: contract
          ? {
              taskId: contract.taskId,
              round: contract.round ?? 1,
              title: contract.title,
              status: contract.status,
              basedOnFeedbackId: contract.basedOnFeedbackId ?? null,
              updatedAt: contract.updatedAt,
            }
          : null,
        localFeedback: feedback
          ? {
              feedbackId: feedback.feedbackId,
              forTaskId: feedback.forTaskId,
              outcome: feedback.outcome,
              overallRunStatus: feedback.overallRunStatus,
              verifiedCommitSha: feedback.verifiedCommitSha,
              createdAt: feedback.createdAt,
              consumedByRemote: feedbackConsumed,
            }
          : null,
      },
      null,
      2
    )
  );
}

function cmdInspect() {
  const customFile = getArgValue('--file');
  const contractPath = customFile ? path.resolve(REPO_ROOT, customFile) : DEFAULT_CONTRACT_PATH;
  const contract = loadContract(contractPath);
  const currentBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).stdout;
  const currentSha = runGit(['rev-parse', '--short', 'HEAD']).stdout;

  console.log(
    JSON.stringify(
      {
        valid: true,
        currentBranch,
        currentSha,
        branchMatches: currentBranch === contract.branch,
        contract,
      },
      null,
      2
    )
  );
}

function tailLines(str, maxLines = 45) {
  if (!str) return '';
  const lines = str.split(/\r?\n/);
  if (lines.length <= maxLines) return str.trim();
  return ['...(truncated)...', ...lines.slice(-maxLines)].join('\n').trim();
}

function cmdRun() {
  const customFile = getArgValue('--file');
  const contractPath = customFile ? path.resolve(REPO_ROOT, customFile) : DEFAULT_CONTRACT_PATH;
  const contract = loadContract(contractPath);

  const includeOptional = process.argv.includes('--include-optional');
  const dryRun = process.argv.includes('--dry-run');
  const onlyArg = getArgValue('--only');
  const onlySet = onlyArg ? new Set(onlyArg.split(',').map((s) => s.trim()).filter(Boolean)) : null;

  const currentBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).stdout;
  const currentSha = runGit(['rev-parse', '--short', 'HEAD']).stdout;
  const startedAt = new Date().toISOString();

  const results = [];
  let requiredFailed = 0;

  for (const step of contract.verificationSteps) {
    const shouldRun = onlySet ? onlySet.has(step.id) : Boolean(step.required || includeOptional);
    if (!shouldRun) {
      results.push({
        id: step.id,
        name: step.name,
        required: Boolean(step.required),
        status: 'SKIP',
        exitCode: 0,
        durationMs: 0,
        command: step.command,
        cwd: step.cwd || '.',
        outputTail: '',
      });
      continue;
    }

    const stepCwd = path.resolve(REPO_ROOT, step.cwd || '.');
    if (dryRun) {
      results.push({
        id: step.id,
        name: step.name,
        required: Boolean(step.required),
        status: 'DRY_RUN',
        exitCode: 0,
        durationMs: 0,
        command: step.command,
        cwd: step.cwd || '.',
        outputTail: '',
      });
      continue;
    }

    console.log(`\n[handoff] >>> [${step.id}] ${step.name}`);
    console.log(`[handoff]     cwd: ${step.cwd || '.'} | cmd: ${step.command}`);
    const t0 = Date.now();
    const res = spawnSync(step.command, {
      cwd: stepCwd,
      shell: true,
      encoding: 'utf8',
      timeout: (step.timeoutSec || 300) * 1000,
      windowsHide: true,
    });
    const durationMs = Date.now() - t0;
    const ok = res.status === 0 && !res.error;
    if (!ok && step.required) requiredFailed += 1;

    const combined = [res.stdout || '', res.stderr || '', res.error ? String(res.error) : '']
      .filter(Boolean)
      .join('\n');

    console.log(
      `[handoff] <<< [${step.id}] ${ok ? 'PASS' : 'FAIL'} (${(durationMs / 1000).toFixed(1)}s)`
    );

    results.push({
      id: step.id,
      name: step.name,
      required: Boolean(step.required),
      status: ok ? 'PASS' : 'FAIL',
      exitCode: res.status ?? 1,
      durationMs,
      command: step.command,
      cwd: step.cwd || '.',
      outputTail: tailLines(combined, 45),
    });
  }

  const finishedAt = new Date().toISOString();
  const overall = dryRun ? 'DRY_RUN' : requiredFailed === 0 ? 'PASS' : 'FAIL';

  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const reportFile = path.join(REPORTS_DIR, `${contract.taskId}-report.md`);
  const lastRunJsonFile = path.join(REPORTS_DIR, `${contract.taskId}-last-run.json`);

  const mdLines = [
    `# 本地验证报告 · ${contract.title}`,
    '',
    `- **Task ID**: \`${contract.taskId}\``,
    `- **分支 / Commit**: \`${currentBranch}\` @ \`${currentSha}\`（契约目标分支：\`${contract.branch}\`）`,
    `- **总体结论**: **${overall}**`,
    `- **执行时间**: ${startedAt} → ${finishedAt}`,
    '',
    '## 验证步骤明细',
    '',
    '| ID | 步骤名称 | 必需 | 结果 | 耗时 | 命令 |',
    '| :--- | :--- | :---: | :---: | :---: | :--- |',
    ...results.map(
      (r) =>
        `| \`${r.id}\` | ${r.name} | ${r.required ? '是' : '可选'} | **${r.status}** | ${(r.durationMs / 1000).toFixed(1)}s | \`${r.command}\` |`
    ),
    '',
  ];

  const failedSteps = results.filter((r) => r.status === 'FAIL');
  if (failedSteps.length > 0) {
    mdLines.push('## 失败日志摘录', '');
    for (const f of failedSteps) {
      mdLines.push(`### \`${f.id}\` (${f.name})`, '', '```text', f.outputTail || '(无输出)', '```', '');
    }
  }

  if (Array.isArray(contract.manualCheckpoints) && contract.manualCheckpoints.length > 0) {
    mdLines.push('## 待人工/实机确认项', '');
    for (const cp of contract.manualCheckpoints) {
      mdLines.push(`- [ ] ${cp}`);
    }
    mdLines.push('');
  }

  fs.writeFileSync(reportFile, mdLines.join('\n'), 'utf8');
  fs.writeFileSync(
    lastRunJsonFile,
    JSON.stringify(
      {
        taskId: contract.taskId,
        branch: currentBranch,
        commitSha: currentSha,
        overall,
        startedAt,
        finishedAt,
        reportPath: toPosixRel(reportFile),
        stepResults: results,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  console.log(`\n[handoff] 验证完成：${overall}`);
  console.log(`[handoff] 报告已写入：${toPosixRel(reportFile)}`);
  console.log(`[handoff] 下一步可运行：node tools/handoff/verify-remote-task.mjs pack-feedback --summary "<结论>"`);
  process.exit(overall === 'FAIL' ? 1 : 0);
}

function cmdPackFeedback() {
  const customFile = getArgValue('--file');
  const contractPath = customFile ? path.resolve(REPO_ROOT, customFile) : DEFAULT_CONTRACT_PATH;
  const contract = loadContract(contractPath);

  const lastRunPath = path.join(REPORTS_DIR, `${contract.taskId}-last-run.json`);
  const lastRun = safeReadJson(lastRunPath);

  const currentBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).stdout;
  const currentSha = runGit(['rev-parse', '--short', 'HEAD']).stdout;

  const issuesFound = getArgValues('--issue');
  const nextRequests = getArgValues('--next-request');
  const localFixes = getArgValues('--local-fix');
  const manualPassed = getArgValues('--manual-pass');
  const manualFailed = getArgValues('--manual-fail');

  const stepResults = Array.isArray(lastRun?.stepResults) ? lastRun.stepResults : [];
  const overallRunStatus = lastRun?.overall === 'PASS' || lastRun?.overall === 'FAIL' ? lastRun.overall : 'NOT_RUN';
  const hasFailedSteps = stepResults.some((s) => s.status === 'FAIL');

  const explicitOutcome = getArgValue('--outcome');
  const validOutcomes = new Set(['needs_remote_fix', 'ready_for_next_iteration', 'ready_to_merge']);
  let outcome = explicitOutcome;
  if (!outcome) {
    if (overallRunStatus === 'FAIL' || hasFailedSteps || issuesFound.length > 0 || manualFailed.length > 0) {
      outcome = 'needs_remote_fix';
    } else if (nextRequests.length > 0) {
      outcome = 'ready_for_next_iteration';
    } else {
      outcome = 'ready_to_merge';
    }
  }
  if (!validOutcomes.has(outcome)) {
    console.error(`[handoff] 无效的 --outcome: ${outcome}（可选：needs_remote_fix | ready_for_next_iteration | ready_to_merge）`);
    process.exit(1);
  }

  const nowIso = new Date().toISOString();
  const stamp = nowIso.replace(/[-:TZ.]/g, '').slice(0, 14);
  const feedbackId = `fb-${contract.taskId}-${stamp}`;

  const defaultSummary =
    outcome === 'needs_remote_fix'
      ? `本地验证发现待远端修复的问题（自动步骤：${overallRunStatus}，问题数：${issuesFound.length + manualFailed.length}）`
      : outcome === 'ready_for_next_iteration'
      ? `本地验证通过（${overallRunStatus}），请远端按 nextRequests 推进下一阶段`
      : `本地验证全部通过（${overallRunStatus}），分支已具备合并条件`;

  const summary = getArgValue('--summary') || defaultSummary;
  const reportPath = lastRun?.reportPath || null;

  const feedbackPayload = {
    contractVersion: '2.0',
    feedbackId,
    forTaskId: contract.taskId,
    producer: 'local-agent',
    repo: contract.repo || 'weitaoxggit/kid-quest',
    branch: currentBranch,
    verifiedCommitSha: currentSha,
    createdAt: nowIso,
    outcome,
    summary,
    overallRunStatus,
    reportPath,
    stepResults,
    localFixes,
    manualCheckResults: {
      passed: manualPassed,
      failed: manualFailed,
    },
    issuesFound,
    nextRequests,
  };

  // Update latest.json status & nextActor baton cleanly
  const nextLatestStatus =
    outcome === 'needs_remote_fix'
      ? 'blocked'
      : localFixes.length > 0
      ? 'verified_with_fixes'
      : 'verified_pass';
  const nextActor = outcome === 'ready_to_merge' ? 'user' : 'remote';

  const updatedContract = {
    ...contract,
    contractVersion: '2.0',
    status: nextLatestStatus,
    nextActor,
    updatedAt: nowIso,
  };

  const mdLines = [
    `# 本地验证回流说明 · ${contract.title}`,
    '',
    `- **Feedback ID**: \`${feedbackId}\``,
    `- **对应远端任务**: \`${contract.taskId}\``,
    `- **验证分支 / Commit**: \`${currentBranch}\` @ \`${currentSha}\``,
    `- **回流结论 (\`outcome\`)**: **\`${outcome}\`**`,
    `- **接力棒归属 (\`nextActor\`)**: **\`${nextActor}\`**`,
    `- **自动验证总状态**: **${overallRunStatus}**`,
    reportPath ? `- **完整报告路径**: \`${reportPath}\`` : '',
    '',
    `## 一、验证摘要`,
    '',
    summary,
    '',
  ].filter((l) => l !== '');

  if (stepResults.length > 0) {
    mdLines.push(
      '## 二、自动化验证明细',
      '',
      '| ID | 步骤名称 | 必需 | 结果 | 耗时 |',
      '| :--- | :--- | :---: | :---: | :---: |',
      ...stepResults.map(
        (r) =>
          `| \`${r.id}\` | ${r.name} | ${r.required ? '是' : '可选'} | **${r.status}** | ${(r.durationMs / 1000).toFixed(1)}s |`
      ),
      ''
    );
  }

  if (localFixes.length > 0) {
    mdLines.push('## 三、本地已完成的最小修复', '', ...localFixes.map((x) => `- ${x}`), '');
  }

  if (issuesFound.length > 0 || manualFailed.length > 0) {
    mdLines.push(
      '## 四、需远端分析与修复的问题',
      '',
      ...issuesFound.map((x) => `- [自动/综合] ${x}`),
      ...manualFailed.map((x) => `- [人工/实机] ${x}`),
      ''
    );
  }

  if (manualPassed.length > 0) {
    mdLines.push('## 人工确认已通过项', '', ...manualPassed.map((x) => `- [x] ${x}`), '');
  }

  if (nextRequests.length > 0) {
    mdLines.push('## 下一阶段远端执行需求', '', ...nextRequests.map((x) => `- ${x}`), '');
  }

  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) {
    console.log(JSON.stringify({ dryRun: true, feedbackPayload, updatedContract }, null, 2));
    return;
  }

  fs.mkdirSync(HANDOFF_DIR, { recursive: true });
  fs.writeFileSync(DEFAULT_FEEDBACK_PATH, JSON.stringify(feedbackPayload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(DEFAULT_FEEDBACK_MD_PATH, mdLines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(contractPath, JSON.stringify(updatedContract, null, 2) + '\n', 'utf8');

  console.log(`[handoff] 回流契约已写入：`);
  console.log(`  - ${toPosixRel(DEFAULT_FEEDBACK_PATH)}`);
  console.log(`  - ${toPosixRel(DEFAULT_FEEDBACK_MD_PATH)}`);
  console.log(`  - ${toPosixRel(contractPath)} (status=${nextLatestStatus}, nextActor=${nextActor})`);
  console.log(`\n[handoff] 请提交并推送到当前分支后，通知 Web/远端 Agent 执行「处理本地验证结果」：`);
  console.log(`  git add .handoff/ && git commit -m "chore(handoff): 回传本地验证反馈 (${contract.taskId})" && git push origin ${currentBranch}`);
}

const sub = process.argv[2] || 'help';
if (sub === 'discover') cmdDiscover();
else if (sub === 'status') cmdStatus();
else if (sub === 'inspect') cmdInspect();
else if (sub === 'run') cmdRun();
else if (sub === 'pack-feedback') cmdPackFeedback();
else {
  console.log(`Usage:
  node tools/handoff/verify-remote-task.mjs discover      [--no-fetch]
  node tools/handoff/verify-remote-task.mjs status
  node tools/handoff/verify-remote-task.mjs inspect       [--file .handoff/latest.json]
  node tools/handoff/verify-remote-task.mjs run           [--include-optional] [--dry-run] [--only id1,id2]
  node tools/handoff/verify-remote-task.mjs pack-feedback [--outcome needs_remote_fix|ready_for_next_iteration|ready_to_merge]
                                                          [--summary "..."] [--issue "..."] [--next-request "..."]
                                                          [--local-fix "..."] [--manual-pass "..."] [--manual-fail "..."]`);
}
