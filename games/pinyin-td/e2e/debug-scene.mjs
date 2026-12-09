/** 读取 Phaser 场景几何信息，用于校准背景与网格 */
import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3010/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
await page.waitForTimeout(5000);

const info = await page.evaluate(() => {
  const g = window.__kidQuestGame;
  const s = g.scene.getScene('GameScene');
  const canvas = document.querySelector('#game-container canvas');
  const r = canvas.getBoundingClientRect();
  const cam = s.cameras.main;
  return {
    canvas: { x: r.x, y: r.y, w: r.width, h: r.height },
    camera: { scrollX: cam.scrollX, scrollY: cam.scrollY, zoom: cam.zoom, w: cam.width, h: cam.height },
    objects: s.children.list.slice(0, 30).map((o) => ({
      type: o.type,
      x: o.x,
      y: o.y,
      w: o.displayWidth ?? o.width,
      h: o.displayHeight ?? o.height,
      tex: o.texture?.key,
    })),
  };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
