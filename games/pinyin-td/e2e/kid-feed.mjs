/**
 * 喂喂小怪兽：5 回合完整流程 + 一次错误路径
 * 运行：node e2e/kid-feed.mjs（需先 npm run dev -- --port 3010）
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
await page.click('.portal[data-room="forest"]');
await page.waitForSelector('.levels-grid', { timeout: 8000 });
await page.click('.level-card[data-level="1"]');
await page.waitForSelector('.plate', { timeout: 8000 });

let wrongTested = false;
let states = [];
for (let i = 0; i < 3; i++) {
  await page.waitForSelector('.plate');
  await page.waitForTimeout(250);
  const st = await page.evaluate(() => window.__feed());
  states.push(st);
  if (!st.options.includes(st.target)) throw new Error(`目标不在选项里: ${JSON.stringify(st)}`);
  // 第一回合先点错两次，验证「不惩罚 + 高亮正确」
  if (!wrongTested) {
    const wrong = st.options.find((x) => x !== st.target);
    await page.click(`.plate[data-id="${wrong}"]`);
    await page.waitForTimeout(300);
    await page.click(`.plate[data-id="${wrong}"]`);
    await page.waitForTimeout(350);
    const hint = await page.locator('.plate.is-hint').count();
    if (hint !== 1) throw new Error('答错两次后没有高亮正确项');
    wrongTested = true;
  }
  await page.click(`.plate[data-id="${st.target}"]`);
  await page.waitForTimeout(2300);
}

await page.waitForSelector('.feed-result', { timeout: 8000 });
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/04-feed-win.png` });
const result = await page.textContent('.feed-result .result-title');
await page.locator('.feed-result .pudding').last().click();
await page.waitForSelector('.levels-grid', { timeout: 5000 });
await page.click('.levels-back');
await page.waitForSelector('.island', { timeout: 5000 });
const count = await page.textContent('.album-count');

console.log(
  JSON.stringify(
    { rounds: states.map((s) => `${s.type}:${s.target}`), result, albumCount: count, errors },
    null,
    2
  )
);
await browser.close();
if (errors.length) process.exitCode = 1;
