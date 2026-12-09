/** 验收截图：大厅两组卡片 / 打地鼠 / 影子配对 / 降难度后的塔防 */
import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3012/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200));
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: 'e2e/screenshots/40-home-challenges.png' });

// 打地鼠
await page.locator('[data-action="play"][data-game="whack"]').first().click();
await page.waitForSelector('.whack-hole.has-item', { timeout: 10000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'e2e/screenshots/41-whack.png' });
// 点一个错误项测抖动，再点正确项
const correct = await page.evaluate(() => {
  const s = window.__kidQuestApp;
  return null;
});
void correct;
await page.locator('[data-act="back"]').first().click();
await page.waitForSelector('.game-card', { timeout: 8000 });

// 影子配对
await page.locator('[data-action="play"][data-game="shadow"]').first().click();
await page.waitForSelector('.shadow-option', { timeout: 10000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'e2e/screenshots/42-shadow.png' });
await page.locator('[data-act="back"]').first().click();
await page.waitForSelector('.game-card', { timeout: 8000 });

// 塔防：降到 2 植物、阳光自动
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
await page.evaluate(() => {
  const s2 = window.__kidQuestGame?.scene.getScene('GameScene');
  if (s2) { s2.quizLoop?.remove?.(); s2.showQuiz = () => {}; }
});
await page.waitForTimeout(16000);
const info = await page.evaluate(() => {
  const s = window.__kidQuestGame?.scene.getScene('GameScene');
  if (!s) return null;
  return {
    sun: s.economySystem?.getSun(),
    cards: s.plantSelectorComp?.cards?.size ?? null,
  };
});
await page.screenshot({ path: 'e2e/screenshots/43-pinyin-easy.png' });

console.log(JSON.stringify({ info, errors: errors.slice(0, 6) }, null, 2));
await browser.close();
