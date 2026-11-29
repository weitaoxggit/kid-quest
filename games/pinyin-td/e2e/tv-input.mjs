/**
 * TV 遥控输入验证（纯键盘，无鼠标）：
 * 大厅方向键导航 → 拼图（方向键选中/移动 + 确认键拾取/放下通关）
 * → 记忆翻牌（方向键 + 确认键翻牌）→ 拼音保卫战（方向键选题 + 确认键作答）
 * 运行：node e2e/tv-input.mjs（需先启动 preview 服务）
 */
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const errors = [];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 720 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

const sleep = (ms) => page.waitForTimeout(ms);
async function press(key, wait = 200) {
  await page.keyboard.press(key);
  await sleep(wait);
}
async function waitScene(key, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const active = await page.evaluate(
      () => window.__kidQuestGame?.scene.getScenes(true).map((s) => s.scene.key) ?? []
    );
    if (active.includes(key)) return;
    await sleep(250);
  }
  throw new Error('等待场景超时: ' + key);
}
async function waitHubReady() {
  await page.waitForFunction(
    () => {
      const s = window.__kidQuestGame?.scene.getScene('HubScene');
      return !!(s && s.cardNodes && s.cardNodes.length === 3);
    },
    { timeout: 15000 }
  );
  await sleep(500);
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

// ---------- 大厅键盘导航 ----------
console.log('STEP: 打开大厅（键盘模式）');
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('canvas');
await waitScene('HubScene');
await waitHubReady();

// ---------- 拼图：纯键盘通关 ----------
console.log('STEP: 方向键选中第 3 张卡并进入拼图');
await press('ArrowRight', 150);
await press('ArrowRight', 150);
await press('Enter', 500);
await waitScene('ShapePuzzleScene');
await sleep(600);

console.log('STEP: 方向键 + 确认键完成拼图');
let guard = 0;
while (guard++ < 200) {
  const state = await page.evaluate(() => window.__kidQuestPuzzle);
  if (!state) throw new Error('拼图状态未就绪');
  if (state.lockedCount === state.totalPieces) break;
  const piece = state.pieces[state.selected];
  if (!piece) throw new Error('无选中拼图块');
  if (!state.holding) {
    await press('Enter', 120); // 拾取
    continue;
  }
  // 移动到目标槽位（30px 步进，残差 ≤15px，吸附阈值 52px）
  const dx = piece.slotX - piece.x;
  const dy = piece.slotY - piece.y;
  const stepsX = Math.round(dx / 30);
  const stepsY = Math.round(dy / 30);
  for (let i = 0; i < Math.abs(stepsX); i++) await press(stepsX > 0 ? 'ArrowRight' : 'ArrowLeft', 40);
  for (let i = 0; i < Math.abs(stepsY); i++) await press(stepsY > 0 ? 'ArrowDown' : 'ArrowUp', 40);
  await press('Enter', 260); // 放下（触发吸附判定）
}
const puzzleDone = await page.evaluate(() => window.__kidQuestPuzzle);
if (!puzzleDone || puzzleDone.lockedCount !== puzzleDone.totalPieces) {
  throw new Error(`拼图键盘通关失败: ${puzzleDone?.lockedCount}/${puzzleDone?.totalPieces}`);
}
await sleep(1200); // 等待完成回调（300ms）+ 星星写入
let stars = await readStars();
if (stars.puzzle !== 3) throw new Error('拼图星星未入账: ' + JSON.stringify(stars));
console.log('STEP: 拼图键盘通关（4/4 吸附，星星 +3 已入账）');

// ---------- 记忆翻牌：键盘翻牌 + ESC 返回 ----------
console.log('STEP: 重载 → 键盘进入记忆翻牌');
await page.goto(BASE, { waitUntil: 'networkidle' });
await waitScene('HubScene');
await waitHubReady();
await press('ArrowRight', 150);
await press('Enter', 500);
await waitScene('MemoryMatchScene');
await sleep(600);
await press('Enter', 450); // 翻开第一张
const revealed = await page.evaluate(() => window.__kidQuestMemory?.revealedCount ?? 0);
if (revealed < 1) throw new Error('键盘翻牌未生效');
await press('ArrowRight', 150);
await press('Enter', 450);
console.log('STEP: 记忆翻牌键盘翻牌生效（revealed=' + revealed + '）');
await press('Escape', 600);
await waitScene('HubScene');
await waitHubReady();
console.log('STEP: ESC 返回大厅正常');

// ---------- 拼音保卫战：方向键选题 + 确认键作答 ----------
console.log('STEP: 键盘进入拼音保卫战并作答');
await press('ArrowRight', 150); // 焦点复位到 0 后右移再左移?
await press('ArrowLeft', 150);
await press('Enter', 600);
await waitScene('GameScene');
await sleep(4200);
let quiz = null;
for (let i = 0; i < 60; i++) {
  quiz = await page.evaluate(() => window.__kidQuestQuiz ?? null);
  if (quiz && quiz.state === 'open') break;
  await sleep(400);
}
if (!quiz || quiz.state !== 'open') throw new Error('答题未弹出');
for (let i = 0; i < quiz.answer; i++) await press('ArrowRight', 120);
await press('Enter', 1600);
const quizState = await page.evaluate(() => window.__kidQuestQuiz?.state);
if (quizState !== 'correct') throw new Error('方向键作答结果异常: ' + quizState);
console.log('STEP: 方向键选题 + 确认键作答通过');

console.log('---------------------------------');
console.log('TV 遥控输入验证通过，页面错误:', errors.length ? errors : '无');
if (errors.length) process.exitCode = 1;
await browser.close();
