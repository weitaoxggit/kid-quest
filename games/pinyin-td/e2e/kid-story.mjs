/**
 * 故事小屋四连测：记忆翻牌 / 图形拼图 / 打地鼠 / 影子配对，各自通关并回到小屋。
 * 运行：node e2e/kid-story.mjs
 */
import { chromium } from '@playwright/test';

const BASE = process.env.KID_BASE ?? 'http://localhost:3010/';
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

const wait = (ms) => page.waitForTimeout(ms);
const results = {};

async function backToStory() {
  await page.locator('.feed-result .pudding').last().click();
  await page.waitForSelector('.story-levels', { timeout: 5000 });
  await wait(250);
}

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.island', { timeout: 8000 });
await page.click('.portal[data-room="story"]');
await page.waitForSelector('.story-levels', { timeout: 5000 });

/* ---- 记忆翻牌 ---- */
await page.click('.story-card[data-story="memory"]');
await page.waitForSelector('.kid-mem-board', { timeout: 5000 });
await wait(400);
const pairs = await page.evaluate(() => {
  const map = {};
  document.querySelectorAll('.kid-mem-card').forEach((c, i) => {
    (map[c.dataset.id] ??= []).push(i);
  });
  return map;
});
for (const id of Object.keys(pairs)) {
  const [a, b] = pairs[id];
  await page.locator('.kid-mem-card').nth(a).click();
  await wait(280);
  await page.locator('.kid-mem-card').nth(b).click();
  await wait(650);
}
await page.waitForSelector('.feed-result', { timeout: 6000 });
results.memory = await page.textContent('.feed-result .result-title');
await backToStory();

/* ---- 图形拼图 ---- */
await page.click('.story-card[data-story="puzzle"]');
await page.waitForSelector('.kid-puz-board', { timeout: 5000 });
await wait(400);
const pieces = await page.evaluate(() =>
  [...document.querySelectorAll('.kid-puz-piece')].map((p) => ({
    r: p.dataset.r,
    c: p.dataset.c,
  }))
);
for (const p of pieces) {
  await page.click(`.kid-puz-piece[data-r="${p.r}"][data-c="${p.c}"]`);
  await wait(180);
  await page.click(`.kid-puz-slot[data-r="${p.r}"][data-c="${p.c}"]`);
  await wait(300);
}
await page.waitForSelector('.feed-result', { timeout: 6000 });
results.puzzle = await page.textContent('.feed-result .result-title');
await backToStory();

/* ---- 打地鼠 ---- */
await page.click('.story-card[data-story="whack"]');
await page.waitForSelector('.kid-whack-board', { timeout: 5000 });
for (let i = 0; i < 5; i++) {
  await wait(500);
  const t = await page.evaluate(() => window.__kidWhack().target);
  if (!t) throw new Error('打地鼠没有目标');
  await page.click(`.kid-whack-hole[data-id="${t}"]`);
  await wait(1000);
}
await page.waitForSelector('.feed-result', { timeout: 6000 });
results.whack = await page.textContent('.feed-result .result-title');
await backToStory();

/* ---- 影子配对 ---- */
await page.click('.story-card[data-story="shadow"]');
await page.waitForSelector('.kid-shadow-board', { timeout: 5000 });
for (let i = 0; i < 5; i++) {
  await wait(500);
  const t = await page.evaluate(() => window.__kidShadow().target);
  if (!t) throw new Error('影子配对没有目标');
  await page.click(`.kid-shadow-option[data-id="${t}"]`);
  await wait(1000);
}
await page.waitForSelector('.feed-result', { timeout: 6000 });
results.shadow = await page.textContent('.feed-result .result-title');
await backToStory();

console.log(JSON.stringify({ results, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
