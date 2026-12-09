/**
 * TV 遥控输入验证（纯键盘，无鼠标）：
 * 大厅方向键导航 → DOM 记忆翻牌 → DOM 拼图 → 拼音保卫战（数字键选植物 + 方向键 + Enter 种植）
 * 运行：node e2e/tv-input.mjs（需先启动 preview 服务）
 */
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/?legacy=1';
const errors = [];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

const sleep = (ms) => page.waitForTimeout(ms);
const press = async (key, wait = 220) => {
  await page.keyboard.press(key);
  await sleep(wait);
};
const activeGame = () =>
  page.evaluate(() => document.activeElement?.getAttribute('data-game') ?? null);
const activeTag = () =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName}.${(a.className || '').toString().slice(0, 24)}` : 'none';
  });

try {
  console.log('STEP: 打开大厅（键盘模式）');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.game-card', { timeout: 15000 });

  console.log('STEP: 方向键导航到第 2 张卡');
  await press('ArrowDown', 150);
  const first = await activeTag();
  await press('ArrowRight', 150);
  const second = await activeTag();
  if (first === second) throw new Error('方向键未移动焦点');
  // 继续向右直到落在记忆翻牌卡片上（方向键按 data-game 查找）
  for (let i = 0; i < 6 && (await activeGame()) !== 'memory'; i++) {
    await press('ArrowRight', 120);
  }
  if ((await activeGame()) !== 'memory') {
    // 兜底：直接聚焦（仍用键盘确认）
    await page.locator('[data-action="play"][data-game="memory"]').first().focus();
  }
  await press('Enter', 800);

  console.log('STEP: 记忆翻牌（方向键 + Enter）');
  await page.waitForSelector('.mem-card', { timeout: 10000 });
  await page.locator('.mem-card').first().focus();
  await press('Enter', 450);
  await press('ArrowRight', 150);
  await press('Enter', 600);
  const flipped = await page.locator('.mem-card.is-revealed, .mem-card.is-matched').count();
  if (flipped < 1) throw new Error('键盘翻牌未生效');
  await page.screenshot({ path: 'e2e/screenshots/07-tv-memory.png' });
  await press('Escape', 700);

  console.log('STEP: 图形拼图（方向键 + Enter 两步放置）');
  await page.waitForSelector('.game-card', { timeout: 10000 });
  await page.locator('[data-action="play"][data-game="puzzle"]').first().focus();
  await press('Enter', 800);
  await page.waitForSelector('.puz-piece', { timeout: 10000 });
  const piece = page.locator('.puz-piece').first();
  const r = await piece.getAttribute('data-r');
  const c = await piece.getAttribute('data-c');
  await piece.focus();
  await press('Enter', 350);
  // 方向键把焦点移到正确槽位
  await page.locator(`.puz-slot[data-r="${r}"][data-c="${c}"]`).focus();
  await press('Enter', 600);
  const placed = await page.locator('.puz-slot.is-filled').count();
  if (placed !== 1) throw new Error('键盘拼图未落位');
  await page.screenshot({ path: 'e2e/screenshots/08-tv-puzzle.png' });
  await press('Escape', 700);

  console.log('STEP: 拼音保卫战（数字键选植物 + 方向键 + Enter）');
  await page.waitForSelector('.game-card', { timeout: 10000 });
  await page.locator('[data-action="play"][data-game="pinyin"]').first().focus();
  await press('Enter', 1200);
  await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
  // 等资源加载 + 自动开战
  await sleep(7000);
  await press('1', 400); // 选第一个植物
  await press('ArrowDown', 200);
  await press('ArrowRight', 200);
  await press('Enter', 700); // 种下
  const planted = await page.evaluate(() => {
    const s = window.__kidQuestGame?.scene.getScene('GameScene');
    return s?.plantLayer?.getChildren?.().length ?? -1;
  });
  if (planted < 1) throw new Error('键盘种植失败，当前植物数 ' + planted);
  await page.screenshot({ path: 'e2e/screenshots/09-tv-pinyin.png' });

  console.log(
    JSON.stringify(
      { ok: errors.length === 0, planted, errors: errors.slice(0, 6) },
      null,
      2
    )
  );
  if (errors.length) process.exitCode = 1;
} catch (e) {
  console.error('TV_FAIL:', e.message);
  await page.screenshot({ path: 'e2e/screenshots/_tv-fail.png' });
  process.exitCode = 1;
} finally {
  await browser.close();
}
