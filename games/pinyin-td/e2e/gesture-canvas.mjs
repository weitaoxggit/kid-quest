/** 手势点击画布验证：假装手掌停在植物卡与草地上 */
import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3011/';
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, permissions: ['camera'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
// 开启手势
await page.locator('[data-action="enable-gesture"]').first().click();
await page.waitForTimeout(4000);
// 进入塔防
await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
await page.waitForTimeout(6000);

const point = async (x, y) => {
  await page.evaluate(
    ([px, py]) => {
      // 模拟"手持续出现在摄像头里"：每 50ms 喂一帧
      window.__handSim && clearInterval(window.__handSim);
      window.__handSim = setInterval(() => {
        window.__kidQuestCursor.handleFrame({
          present: true,
          palm: { x: 0.14 + (px / window.innerWidth) * 0.72, y: 0.12 + (py / window.innerHeight) * 0.7 },
          pinch: false,
          pinchRatio: 1,
        });
      }, 50);
    },
    [x, y]
  );
};

// 指向第一张植物卡（屏幕约 575,80）
await point(575, 80);
await page.waitForTimeout(2200);
const afterCard = await page.evaluate(() => {
  const s = window.__kidQuestGame.scene.getScene('GameScene');
  return { selected: s.selectedPlant, focus: document.querySelector('.gesture-focus')?.className ?? null };
});

// 指向第 3 行第 2 列的草地
await point(800, 560);
await page.waitForTimeout(2400);
const afterGrid = await page.evaluate(() => {
  const s = window.__kidQuestGame.scene.getScene('GameScene');
  const plants = s.plantLayer?.getChildren?.() ?? [];
  return { selected: s.selectedPlant, plants: plants.length };
});

console.log(JSON.stringify({ afterCard, afterGrid, errors: errors.slice(0, 5) }, null, 2));
await page.screenshot({ path: 'e2e/screenshots/33-gesture-pinyin.png' });
await browser.close();
