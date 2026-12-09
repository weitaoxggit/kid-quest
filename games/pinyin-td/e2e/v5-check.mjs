/** 分龄 / 跟读 / 连击 验收 */
import { chromium } from '@playwright/test';
const url = 'http://127.0.0.1:3010/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1600);

// 关掉首次引导，避免挡操作
for (let i = 0; i < 3; i++) {
  const btn = page.locator('.coach-next');
  if (await btn.count()) await btn.click().catch(() => {});
  await page.waitForTimeout(400);
}

const countCards = () => page.locator('.game-card').count();
console.log('中班卡片', await countCards(), await page.locator('.hero p').first().textContent());

// 切小班
await page.locator('[data-action="parent"]').first().click();
await page.waitForTimeout(500);
await page.locator('[data-level="junior"]').first().click();
await page.waitForTimeout(600);
await page.locator('[data-close]').first().click();
await page.waitForTimeout(600);
console.log('小班卡片', await countCards(), await page.locator('.hero p').first().textContent());

// 切大班
await page.locator('[data-action="parent"]').first().click();
await page.waitForTimeout(500);
await page.locator('[data-level="senior"]').first().click();
await page.waitForTimeout(600);
await page.locator('[data-close]').first().click();
await page.waitForTimeout(600);
console.log('大班卡片', await countCards(), await page.locator('.hero p').first().textContent());

// 回中班，进塔防验证跟读
await page.locator('[data-action="parent"]').first().click();
await page.waitForTimeout(400);
await page.locator('[data-level="middle"]').first().click();
await page.waitForTimeout(500);
await page.locator('[data-close]').first().click();
await page.waitForTimeout(500);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.locator('.quiz-hit').first().waitFor({ timeout: 40000 });
const quiz = await page.evaluate(() => window.__kidQuestQuiz);
console.log('题目', JSON.stringify(quiz));
await page.locator('.quiz-hit').nth(quiz.answer).click();
await page.waitForTimeout(1400);
const readLayer = page.locator('.read-layer');
console.log('跟读层出现', await readLayer.count());
if (await readLayer.count()) {
  await page.screenshot({ path: 'e2e/screenshots/repro/v5-readalong.png' });
  console.log('跟读提示', await page.locator('.read-hint').textContent());
  await page.locator('.read-done').click();
  await page.waitForTimeout(1200);
}
console.log('答完后', JSON.stringify(await page.evaluate(() => window.__kidQuestQuiz)));
console.log('ERRORS', errs.length ? errs.slice(0, 8).join('\n') : 'none');
await browser.close();
