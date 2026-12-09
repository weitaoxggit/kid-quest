/**
 * 豆豆岛 e2e 冒烟：大厅 → 声音森林 → 一回合 → 截图
 * 运行：node e2e/kid-smoke.mjs（需先 npm run dev -- --port 3010）
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.KID_BASE ?? 'http://localhost:3010/';
const OUT = 'e2e/screenshots/kid';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.island', { timeout: 8000 });
await page.waitForTimeout(1400);
await page.screenshot({ path: `${OUT}/01-island.png` });

const t0 = Date.now();
await page.click('.portal[data-room="forest"]');
await page.waitForSelector('.levels-grid', { timeout: 8000 });
await page.click('.level-card[data-level="1"]');
await page.waitForSelector('.plate', { timeout: 8000 });
const enterMs = Date.now() - t0;
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/02-feed.png` });

const question = await page.textContent('.feed-question .q-text');
const plates = page.locator('.plate');
const count = await plates.count();

const tap0 = Date.now();
await plates.first().click();
const tapFeedback = await page.evaluate(async () => {
  const t = performance.now();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return performance.now() - t;
});
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/03-feed-tap.png` });

console.log(JSON.stringify({ enterMs, question, plates: count, firstTapToPaintMs: Math.round(tapFeedback), tap0, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
