/**
 * 手势回归：关卡卡 / 森林盘子是否进入手势目标，捏合能否真的点中。
 * 使用虚拟摄像头，先验证目标列表与捏合点击（真实手部识别由设备完成）。
 * 运行：node e2e/kid-gesture.mjs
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

const frame = (x, y, pinch = false) => ({
  present: true,
  palm: { x, y },
  pointer: { x, y },
  pinch,
  pinchRatio: pinch ? 0.2 : 1,
  fist: false,
  open: !pinch,
  velocity: { x: 0, y: 0 },
  scale: 0.2,
});

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.island', { timeout: 8000 });
await page.click('.round-btn-gesture');
await page.waitForFunction(
  () => ['ready', 'error', 'idle'].includes(window.__kidGestureState ?? ''),
  { timeout: 30000 }
);
const state = await page.evaluate(() => window.__kidGestureState);
if (state !== 'ready') throw new Error(`手势未就绪: ${state}`);

// 大厅 → 森林关卡页
await page.click('.portal[data-room="forest"]');
await page.waitForSelector('.levels-grid', { timeout: 6000 });
await page.evaluate((f) => window.__kidQuestCursor.handleFrame(f), frame(0.5, 0.5));
await page.waitForTimeout(600);
const levelTargets = await page.evaluate(() => ({
  hasLevel: window.__kidQuestCursor.targets.some(
    (t) => t.classList && t.classList.contains('level-card')
  ),
  hasLocked: window.__kidQuestCursor.targets.some(
    (t) => t.classList && t.classList.contains('is-locked')
  ),
}));
if (!levelTargets.hasLevel) throw new Error('关卡卡没有进入手势目标');
if (levelTargets.hasLocked) throw new Error('锁定关卡不应进入手势目标');

// 进入第 1 关，验证盘子 + 捏合点击
await page.click('.level-card[data-level="1"]');
await page.waitForSelector('.plate', { timeout: 8000 });
await page.evaluate(() => {
  window.__plateClicks = 0;
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest && e.target.closest('.plate')) window.__plateClicks++;
    },
    true
  );
});
const palm = await page.evaluate(() => {
  const r = document.querySelector('.plate').getBoundingClientRect();
  const sx = (r.left + r.width / 2) / innerWidth;
  const sy = (r.top + r.height / 2) / innerHeight;
  const nx = 0.5 + (sx - 0.5) / 1.7;
  const ny = 0.5 + (sy - 0.5) / 1.7;
  return {
    x: Math.max(0, Math.min(1, nx * 0.92 + 0.04)),
    y: Math.max(0, Math.min(1, ny * 0.9 + 0.05)),
  };
});
await page.evaluate((f) => window.__kidQuestCursor.handleFrame(f), frame(palm.x, palm.y, false));
await page.waitForTimeout(500);
const hasPlate = await page.evaluate(() =>
  window.__kidQuestCursor.targets.some((t) => t.classList && t.classList.contains('plate'))
);
if (!hasPlate) throw new Error('森林盘子没有进入手势目标');
await page.evaluate((f) => window.__kidQuestCursor.handleFrame(f), frame(palm.x, palm.y, true));
await page.waitForTimeout(700);
const clicks = await page.evaluate(() => window.__plateClicks);
if (clicks < 1) throw new Error('捏合没有点中盘子');

console.log(JSON.stringify({ state, levelTargets, hasPlate, pinchClicks: clicks, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
