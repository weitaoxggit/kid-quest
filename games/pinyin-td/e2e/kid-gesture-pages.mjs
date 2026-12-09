/**
 * 手势逐页验收：每个页面的可交互目标是否进入手势列表。
 * 运行：node e2e/kid-gesture-pages.mjs
 */
import { chromium } from '@playwright/test';

const BASE = process.env.KID_BASE ?? 'http://localhost:3010/';
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, permissions: ['camera'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

const frame = {
  present: true,
  palm: { x: 0.5, y: 0.12 },
  pointer: { x: 0.5, y: 0.12 },
  pinch: false,
  pinchRatio: 1,
  fist: false,
  open: true,
  velocity: { x: 0, y: 0 },
  scale: 0.2,
};

async function targets() {
  await page.evaluate((f) => window.__kidQuestCursor.handleFrame(f), frame);
  await page.waitForTimeout(450);
  return page.evaluate(() => {
    const list = window.__kidQuestCursor.targets;
    const has = (cls) => list.some((t) => t.classList && t.classList.contains(cls));
    return {
      count: list.length,
      portal: has('portal'),
      levelCard: has('level-card'),
      tab: has('is-on'),
      plate: has('plate'),
      storyCard: has('story-card'),
      memCard: has('kid-mem-card'),
      puzPiece: has('kid-puz-piece'),
      puzSlot: has('kid-puz-slot'),
      whackHole: has('kid-whack-hole'),
      shadowOption: has('kid-shadow-option'),
      back: has('game-back') || has('levels-back'),
    };
  });
}

const report = {};

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.island', { timeout: 8000 });
await page.click('.round-btn-gesture');
await page.waitForFunction(
  () => ['ready', 'error', 'idle'].includes(window.__kidGestureState ?? ''),
  { timeout: 30000 }
);
report.state = await page.evaluate(() => window.__kidGestureState);

report.home = await targets();

await page.click('.portal[data-room="forest"]');
await page.waitForSelector('.levels-grid', { timeout: 5000 });
report.forestLevels = await targets();

await page.click('.level-card[data-level="1"]');
await page.waitForSelector('.plate', { timeout: 6000 });
report.forestGame = await targets();
await page.click('[data-act="back"]');
await page.waitForSelector('.levels-grid', { timeout: 4000 });
await page.click('.levels-back');
await page.waitForSelector('.island', { timeout: 4000 });

await page.click('.portal[data-room="beach"]');
await page.waitForSelector('.beach-levels', { timeout: 5000 });
report.beachLevels = await targets();
await page.click('.beach-levels .levels-back');
await page.waitForSelector('.island', { timeout: 4000 });

await page.click('.portal[data-room="story"]');
await page.waitForSelector('.story-levels', { timeout: 5000 });
report.storyLevels = await targets();

for (const [key, sel] of [
  ['memory', '.kid-mem-board'],
  ['puzzle', '.kid-puz-board'],
  ['whack', '.kid-whack-board'],
  ['shadow', '.kid-shadow-board'],
]) {
  await page.click(`.story-card[data-story="${key}"]`);
  await page.waitForSelector(sel, { timeout: 5000 });
  report[key] = await targets();
  await page.click('.game-back');
  await page.waitForSelector('.story-levels', { timeout: 4000 });
  await page.waitForTimeout(250);
}

console.log(JSON.stringify({ report, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
