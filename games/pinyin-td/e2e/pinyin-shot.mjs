/**
 * 拼音保卫战外壳验收：从大厅进入、等待 Phaser 加载、截图、返回
 * 用法：node e2e/pinyin-shot.mjs [url]
 */
import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3010/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300));
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1600);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();

// Phaser 资源加载
await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: 'e2e/screenshots/29-pinyin.png' });

// 返回乐园
await page.locator('.game-shell [data-act="back"]').click();
await page.waitForTimeout(1200);
await page.screenshot({ path: 'e2e/screenshots/30-back-home.png' });

console.log(JSON.stringify({ errors }, null, 2));
await browser.close();
