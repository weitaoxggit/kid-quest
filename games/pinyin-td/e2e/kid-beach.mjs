/**
 * 形状沙滩：4/6 洞全填 → 沙堡苏醒 → 贴纸 → 回岛
 * 运行：node e2e/kid-beach.mjs（需先 npm run dev -- --port 3010）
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
await page.click('.portal[data-room="beach"]');
await page.waitForSelector('.beach-levels', { timeout: 8000 });
await page.click('.beach-levels .level-card[data-level="1"]');
await page.waitForSelector('.hole', { timeout: 8000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/05-beach.png` });

const holes = await page.locator('.hole').count();
let wrongTested = false;
for (let i = 0; i < holes; i++) {
  const shape = await page.getAttribute('.shape-block:not(.is-used)', 'data-shape');
  await page.click('.shape-block:not(.is-used)');
  if (!wrongTested && holes > 1) {
    const other = await page.evaluate(
      (s) => [...document.querySelectorAll('.hole')].map((h) => h.dataset.shape).find((x) => x !== s),
      shape
    );
    await page.click(`.hole[data-shape="${other}"]`);
    await page.waitForTimeout(300);
    await page.click(`.hole[data-shape="${other}"]`);
    await page.waitForTimeout(300);
    const hint = await page.locator('.hole.is-hint').count();
    if (hint !== 1) throw new Error('答错两次后没有高亮正确的窗');
    wrongTested = true;
  }
  await page.click(`.hole[data-shape="${shape}"]`);
  await page.waitForTimeout(850);
}

await page.waitForSelector('.feed-result', { timeout: 8000 });
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/06-beach-win.png` });
const result = await page.textContent('.feed-result .result-title');
await page.locator('.feed-result .pudding').last().click();
await page.waitForSelector('.beach-levels', { timeout: 5000 });
await page.click('.beach-levels .levels-back');
await page.waitForSelector('.island', { timeout: 5000 });
const count = await page.textContent('.album-count');

console.log(JSON.stringify({ holes, result, albumCount: count, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
