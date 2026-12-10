#!/usr/bin/env node
/**
 * Remote-to-Local Handoff Discovery & Verification Runner (zero external dependencies).
 *
 * Usage:
 *   node tools/handoff/verify-remote-task.mjs discover [--no-fetch]
 *   node tools/handoff/verify-remote-task.mjs inspect  [--file .handoff/latest.json]
 *   node tools/handoff/verify-remote-task.mjs run      [--include-optional] [--dry-run] [--only <id1,id2>]
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_CONTRACT_PATH = path.join(REPO_ROOT, '.handoff', 'latest.json');
const REPORTS_DIR = path.join(REPO_ROOT, '.handoff', 'reports');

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
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return null;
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

    const show = runGit(['show', `${ref}:.handoff/latest.json`]);
    if (!show.ok || !show.stdout) continue;

    try {
      const contract = JSON.parse(show.stdout);
      candidates.push({
        ref,
        branch: contract.branch || ref.replace(/^origin\//, ''),
        sha,
        commitDate: date,
        taskId: contract.taskId || 'unknown',
        title: contract.title || '',
        status: contract.status || 'unknown',
        updatedAt: contract.updatedAt || date,
        pullRequest: contract.pullRequest || null,
        requiredSteps: Array.isArray(contract.verificationSteps)
          ? contract.verificationSteps.filter((s) => s.required).length
          : 0,
      });
    } catch {
      candidates.push({
        ref,
        branch: ref.replace(/^origin\//, ''),
        sha,
        commitDate: date,
        taskId: 'parse-error',
        title: '无法解析 .handoff/latest.json',
        status: 'invalid',
        updatedAt: date,
        pullRequest: null,
        requiredSteps: 0,
      });
    }
  }

  candidates.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const recommended =
    candidates.find((c) => c.status === 'ready_for_local_verification') || candidates[0] || null;

  const statusDirty = runGit(['status', '--porcelain']).stdout;
  const output = {
    currentBranch: runGit(['rev-parse', '--abbrev-ref', 'HEAD']).stdout,
    workspaceClean: statusDirty.length === 0,
    recommended,
    candidates,
  };

  console.log(JSON.stringify(output, null, 2));
}

function loadContract(contractPath) {
  if (!fs.existsSync(contractPath)) {
    console.error(`[handoff] 未找到交接契约文件: ${contractPath}`);
    process.exit(1);
  }
  const raw = fs.readFileSync(contractPath, 'utf8');
  const data = JSON.parse(raw);
  const requiredFields = ['contractVersion', 'taskId', 'title', 'status', 'branch', 'verificationSteps'];
  const missing = requiredFields.filter((k) => data[k] === undefined || data[k] === null);
  if (missing.length > 0) {
    console.error(`[handoff] 契约缺少必填字段: ${missing.join(', ')}`);
    process.exit(1);
  }
  return data;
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

function tailLines(str, maxLines = 40) {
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

  // Write structured Markdown verification report
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const reportFile = path.join(REPORTS_DIR, `${contract.taskId}-report.md`);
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

  console.log(`\n[handoff] 验证完成：${overall}`);
  console.log(`[handoff] 报告已写入：${path.relative(REPO_ROOT, reportFile)}`);
  process.exit(overall === 'FAIL' ? 1 : 0);
}

const sub = process.argv[2] || 'help';
if (sub === 'discover') cmdDiscover();
else if (sub === 'inspect') cmdInspect();
else if (sub === 'run') cmdRun();
else {
  console.log(`Usage:
  node tools/handoff/verify-remote-task.mjs discover [--no-fetch]
  node tools/handoff/verify-remote-task.mjs inspect  [--file .handoff/latest.json]
  node tools/handoff/verify-remote-task.mjs run      [--include-optional] [--dry-run] [--only id1,id2]`);
}
