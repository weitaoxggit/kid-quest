/**
 * v3 验收截图：引导 / 大目标布局 / 拼读题 / 家长设置
 * 用法：node e2e/v3-shot.mjs [url]
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] || 'http://127.0.0.1:3010/';
const outDir = 'e2e/screenshots/v3';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const notFound = [];
page.on('response', (r) => {
  if (r.status() === 404) notFound.push(r.url().replace(url, ''));
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2200);

// 1. 首次进入的引导
await page.screenshot({ path: `${outDir}/01-home-coach.png` });
await page.locator('.coach-next').click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/02-home-coach-step2.png` });
await page.locator('.coach-next').click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${outDir}/03-home.png` });

// 2. 记忆翻牌（3 列 + 引导）
await page.locator('[data-action="play"][data-game="memory"]').first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/04-memory-coach.png` });
const cards = page.locator('.mem-card');
await cards.nth(0).click();
await page.waitForTimeout(700);
await cards.nth(1).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${outDir}/05-memory-flip.png` });
await page.locator('[data-act="back"]').first().click();
await page.waitForTimeout(700);

// 3. 图形拼图
await page.locator('[data-action="play"][data-game="puzzle"]').first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/06-puzzle.png` });
await page.locator('[data-act="back"]').first().click();
await page.waitForTimeout(700);

// 4. 打地鼠（含拼读题的布局）
await page.locator('[data-action="play"][data-game="whack"]').first().click();
await page.waitForTimeout(1400);
await page.screenshot({ path: `${outDir}/07-whack.png` });
await page.locator('[data-act="back"]').first().click();
await page.waitForTimeout(700);

// 5. 影子配对（2×2）
await page.locator('[data-action="play"][data-game="shadow"]').first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/08-shadow.png` });
await page.locator('[data-act="back"]').first().click();
await page.waitForTimeout(700);

// 6. 家长设置（含手势灵敏度）
await page.locator('[data-action="parent"]').first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${outDir}/09-parent.png` });
await page.locator('[data-close]').first().click();
await page.waitForTimeout(400);

// 7. 开启手势（假摄像头）→ 手势引导
await page.evaluate(() => {
  const raw = localStorage.getItem('kidquest.save.v1');
  const d = raw ? JSON.parse(raw) : { stars: {}, settings: {}, wrongBook: [] };
  d.settings = { ...(d.settings || {}), gestureOn: true, voiceOn: false, gestureGain: 1.5 };
  localStorage.setItem('kidquest.save.v1', JSON.stringify(d));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(9000);
await page.screenshot({ path: `${outDir}/10-gesture-coach.png` });

// 画布手势高亮（塔防）：直接派发事件验证吸附格子
await page.locator('.coach-next').click();
await page.waitForTimeout(300);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.waitForTimeout(6000);
await page.evaluate(() => {
  window.dispatchEvent(new CustomEvent('kidquest:gesture-move', { detail: { x: 900, y: 700 } }));
});
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/11-td-gesture-cell.png` });

// 8. 电视 1280×720 检查
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${outDir}/12-tv-720p.png` });

console.log('--- 404 ---');
console.log(notFound.length ? notFound.join('\n') : 'none');
console.log('--- errors ---');
console.log(errors.length ? errors.slice(0, 20).join('\n') : 'none');

await browser.close();
