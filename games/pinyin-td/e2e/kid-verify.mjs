/**
 * 全页面验收：逐页截图 + 图片加载 / 横向溢出 / 控制台错误检查。
 * 运行：node e2e/kid-verify.mjs
 */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.KID_BASE ?? 'http://localhost:3010/';
const OUT = 'e2e/screenshots/verify';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
const failed = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('requestfailed', (r) => failed.push(`${r.url()} :: ${r.failure()?.errorText}`));

const checks = {};

async function snap(name) {
  await page.waitForTimeout(550);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  checks[name] = await page.evaluate(() => {
    const badImages = [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0)
      .map((i) => i.getAttribute('src'));
    return {
      badImages,
      buttons: document.querySelectorAll('#kid-root button').length,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
}

await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.island', { timeout: 8000 });
await snap('01-home');

// 贴纸本
await page.click('.album-btn');
await page.waitForSelector('.kid-panel', { timeout: 4000 });
await snap('02-album');
await page.click('.panel-close');
await page.waitForTimeout(350);

// 家长面板（长按 2 秒）
await page.evaluate(() => {
  const b = document.querySelector('.round-btn-parent');
  b?.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
});
await page.waitForTimeout(2200);
await page.evaluate(() => {
  const b = document.querySelector('.round-btn-parent');
  b?.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
});
await page.waitForSelector('.kid-panel', { timeout: 4000 });
await snap('03-parent');
await page.click('.panel-close');
await page.waitForTimeout(350);

// 森林关卡 + 第 1 关
await page.click('.portal[data-room="forest"]');
await page.waitForSelector('.levels-grid', { timeout: 5000 });
await snap('04-forest-levels');
await page.click('.level-card[data-level="1"]');
await page.waitForSelector('.plate', { timeout: 6000 });
await snap('05-forest-game');
await page.click('[data-act="back"]');
await page.waitForSelector('.levels-grid', { timeout: 4000 });
await page.click('.levels-back');
await page.waitForSelector('.island', { timeout: 4000 });

// 沙滩关卡 + 第 1 关
await page.click('.portal[data-room="beach"]');
await page.waitForSelector('.beach-levels', { timeout: 5000 });
await snap('06-beach-levels');
await page.click('.beach-levels .level-card[data-level="1"]');
await page.waitForSelector('.hole', { timeout: 6000 });
await snap('07-beach-game');
await page.click('[data-act="back"]');
await page.waitForSelector('.beach-levels', { timeout: 4000 });
await page.click('.beach-levels .levels-back');
await page.waitForSelector('.island', { timeout: 4000 });

// 故事小屋 + 四个游戏
await page.click('.portal[data-room="story"]');
await page.waitForSelector('.story-levels', { timeout: 5000 });
await snap('08-story-levels');
for (const [key, sel, name] of [
  ['memory', '.kid-mem-board', '09-memory'],
  ['puzzle', '.kid-puz-board', '10-puzzle'],
  ['whack', '.kid-whack-board', '11-whack'],
  ['shadow', '.kid-shadow-board', '12-shadow'],
]) {
  await page.click(`.story-card[data-story="${key}"]`);
  await page.waitForSelector(sel, { timeout: 5000 });
  await snap(name);
  await page.click('.game-back');
  await page.waitForSelector('.story-levels', { timeout: 4000 });
  await page.waitForTimeout(250);
}

// 结算卡：影子配对 5 轮
await page.click('.story-card[data-story="shadow"]');
await page.waitForSelector('.kid-shadow-board', { timeout: 5000 });
for (let i = 0; i < 5; i++) {
  await page.waitForTimeout(480);
  const t = await page.evaluate(() => window.__kidShadow().target);
  await page.click(`.kid-shadow-option[data-id="${t}"]`);
  await page.waitForTimeout(1000);
}
await page.waitForSelector('.feed-result', { timeout: 6000 });
await snap('13-result');
await page.locator('.feed-result .pudding').last().click();
await page.waitForSelector('.story-levels', { timeout: 4000 });

console.log(JSON.stringify({ checks, errors, failed }, null, 2));
await browser.close();
if (errors.length || failed.length) process.exitCode = 1;
