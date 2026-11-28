/**
 * 全流程功能测试（真实浏览器 / 系统 Edge）：
 * 大厅 → 拼音保卫战(答题) → 记忆翻牌(配对通关) → 图形拼图(拖拽通关) → 家长设置
 * 运行：node e2e/smoke.mjs（需先启动 preview 服务）
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const OUT = 'e2e/screenshots';
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const steps = [];
function step(name) {
  steps.push(name);
  console.log('STEP:', name);
}

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 720 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const httpErrors = [];
page.on('response', (r) => {
  if (r.status() >= 400) httpErrors.push(r.status() + ' ' + r.url());
});

async function gamePoint(gx, gy) {
  return await page.evaluate(
    ([x, y]) => {
      const c = document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      return { x: r.left + (r.width * x) / 800, y: r.top + (r.height * y) / 600 };
    },
    [gx, gy]
  );
}
async function clickGame(gx, gy, wait = 500) {
  const p = await gamePoint(gx, gy);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(wait);
}
async function dragGame(fromX, fromY, toX, toY) {
  const a = await gamePoint(fromX, fromY);
  const b = await gamePoint(toX, toY);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(220);
}
async function shot(name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}
async function waitScene(key, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const active = await page.evaluate(
      () => window.__kidQuestGame?.scene.getScenes(true).map((s) => s.scene.key) ?? []
    );
    if (active.includes(key)) return;
    await page.waitForTimeout(300);
  }
  throw new Error(`等待场景 ${key} 超时，当前: ${JSON.stringify(await page.evaluate(() => window.__kidQuestGame?.scene.getScenes(true).map((s) => s.scene.key)))}`);
}
async function readStars() {
  return await page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('kidquest.save.v1') ?? '{}').stars ?? {};
    } catch {
      return {};
    }
  });
}
async function waitHubReady() {
  await page.waitForFunction(
    () => {
      const s = window.__kidQuestGame?.scene.getScene('HubScene');
      return !!(s && s.cardNodes && s.cardNodes.length === 3);    },
    { timeout: 15000 }
  );
  await page.waitForTimeout(600);
}
/** 从大厅点卡片进入目标场景，失败自动重试一次 */
async function enterCard(index, targetScene) {
  const xs = [162, 400, 638];
  for (let attempt = 0; attempt < 2; attempt++) {
    await clickGame(xs[index], 330, 700);
    try {
      await waitScene(targetScene, 8000);
      return;
    } catch {
      // retry
    }
  }
  await waitScene(targetScene);
}

// ---------- 大厅 ----------
step('打开大厅');
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('canvas');
await waitScene('HubScene');
await waitHubReady();
await shot('01-hub');

// ---------- 拼音保卫战 + 答题 ----------
step('进入拼音保卫战');
await enterCard(0, 'GameScene');
await page.waitForTimeout(4200); // 摄像机动画 + 自动开局
await shot('02-td-start');

step('等待答题弹出并答对');
let quiz = null;
for (let i = 0; i < 60; i++) {
  quiz = await page.evaluate(() => window.__kidQuestQuiz ?? null);
  if (quiz && quiz.state === 'open') break;
  await page.waitForTimeout(400);
}
if (!quiz || quiz.state !== 'open') throw new Error('答题未弹出');
await shot('03-quiz');
const xs = quiz.options.length >= 3 ? [182, 400, 618] : [264, 536];
await clickGame(xs[quiz.answer], 320, 1600);
const quizState = await page.evaluate(() => window.__kidQuestQuiz?.state);
if (quizState !== 'correct') throw new Error('答题结果异常: ' + quizState);
await shot('04-quiz-correct');

// ---------- 记忆翻牌（完整通关） ----------
step('回到大厅并进入记忆翻牌');
await page.goto(BASE, { waitUntil: 'networkidle' });
await waitScene('HubScene');
await waitHubReady();
await enterCard(1, 'MemoryMatchScene');
await page.waitForTimeout(600);
await shot('05-memory');

step('按配对翻完所有卡片');
const mem = await page.evaluate(() => window.__kidQuestMemory);
if (!mem) throw new Error('未取到记忆翻牌数据');
const byPair = new Map();
for (const c of mem.cards) {
  if (!byPair.has(c.pairId)) byPair.set(c.pairId, []);
  byPair.get(c.pairId).push(c);
}
for (const [, cards] of byPair) {
  await clickGame(cards[0].x, cards[0].y, 380);
  await clickGame(cards[1].x, cards[1].y, 620);
}
await page.waitForTimeout(1400);
const memDone = await page.evaluate(() => window.__kidQuestMemory?.matchedCount);
if (memDone !== mem.totalPairs) throw new Error(`翻牌未完成: ${memDone}/${mem.totalPairs}`);
await shot('06-memory-done');
let stars = await readStars();
if (stars.memory !== 3) throw new Error('记忆翻牌星星未入账: ' + JSON.stringify(stars));
step('记忆翻牌通关，星星 +3 已入账');

// 回乐园（完成弹窗右侧按钮）
await clickGame(510, 400, 800);
await waitScene('HubScene');
await waitHubReady();

// ---------- 图形拼图（拖拽通关） ----------
step('进入图形拼图');
await enterCard(2, 'ShapePuzzleScene');
await page.waitForTimeout(800);
await shot('07-puzzle');

step('拖拽所有拼图块到正确位置');
const puz = await page.evaluate(() => window.__kidQuestPuzzle);
if (!puz) throw new Error('未取到拼图数据');
for (const p of puz.pieces) {
  await dragGame(p.x, p.y, p.slotX, p.slotY);
}
await page.waitForTimeout(1200);
const locked = await page.evaluate(() => window.__kidQuestPuzzle?.lockedCount);
if (locked !== puz.totalPieces) throw new Error(`拼图未完成: ${locked}/${puz.totalPieces}`);
await shot('08-puzzle-done');
stars = await readStars();
if (stars.puzzle !== 3) throw new Error('拼图星星未入账: ' + JSON.stringify(stars));
step('图形拼图通关，星星 +3 已入账');

// 回乐园 → 家长设置
await clickGame(510, 400, 800);
await waitScene('HubScene');
await waitHubReady();

// ---------- 家长设置 ----------
step('打开家长设置并切换难度');
await clickGame(724, 34, 700);
await shot('09-parent');
await clickGame(400, 190, 500); // 难度行（中班 → 大班）
const level = await page.evaluate(() => {
  try {
    return JSON.parse(localStorage.getItem('kidquest.save.v1') ?? '{}').settings?.level;
  } catch {
    return null;
  }
});
if (level !== 'senior') throw new Error('难度切换失败: ' + level);
await shot('10-parent-senior');
step('难度切换 中班 → 大班 生效');

// ---------- 汇总 ----------
console.log('---------------------------------');
console.log('完成步骤:', steps.length);
console.log('HTTP 错误:', httpErrors.length ? httpErrors : '无');
console.log('页面错误:', errors.length ? errors : '无');
console.log('最终星星:', JSON.stringify(await readStars()));
console.log('难度设置:', level);
if (errors.length || httpErrors.length) process.exitCode = 1;
await browser.close();
