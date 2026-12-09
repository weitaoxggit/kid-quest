/**
 * 界面验收截图：大厅 → 玩伴设置 → 家长页
 * 用法：node e2e/ui-shot.mjs [url]
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] || 'http://localhost:3010/';
const outDir = 'e2e/screenshots';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
await page.screenshot({ path: `${outDir}/20-home.png` });

// 记忆翻牌
await page.locator('[data-action="play"][data-game="memory"]').first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/25-memory.png` });
// 翻开两张
const cards = page.locator('.mem-card');
await cards.nth(0).click();
await page.waitForTimeout(450);
await cards.nth(1).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/26-memory-flip.png` });
await page.locator('[data-act="back"]').first().click();
await page.waitForTimeout(700);

// 图形拼图
await page.locator('[data-action="play"][data-game="puzzle"]').first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${outDir}/27-puzzle.png` });
// 选中一块再点正确槽位
const piece = page.locator('.puz-piece').first();
const r = await piece.getAttribute('data-r');
const c = await piece.getAttribute('data-c');
await piece.click();
await page.waitForTimeout(300);
await page.locator(`.puz-slot[data-r="${r}"][data-c="${c}"]`).click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${outDir}/28-puzzle-placed.png` });
await page.locator('[data-act="back"]').first().click();
await page.waitForTimeout(700);

// 玩伴设置
await page.locator('[data-action="companion"]').first().click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/21-companion.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// 家长页
await page.locator('[data-action="parent"]').first().click();
await page.waitForTimeout(450);
await page.screenshot({ path: `${outDir}/22-parent.png` });
await page.keyboard.press('Escape');

// 窄屏（平板/掌机）
await page.setViewportSize({ width: 1024, height: 768 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/23-home-1024.png` });

// 手机竖屏
await page.setViewportSize({ width: 414, height: 896 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${outDir}/24-home-414.png` });

console.log(JSON.stringify({ errors, url }, null, 2));
await browser.close();
