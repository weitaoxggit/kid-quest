/**
 * 全流程功能测试（系统 Edge）：
 * 大厅 → 拼音保卫战 → 记忆翻牌 → 图形拼图 → 家长设置
 * 运行：node e2e/smoke.mjs（需先启动 preview 服务，或 node preview 由构建脚本拉起）
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/?legacy=1';
const OUT = 'e2e/screenshots';
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const steps = [];
const step = (name) => {
  steps.push(name);
  console.log('STEP:', name);
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const httpErrors = [];
page.on('response', (r) => {
  if (r.status() >= 400) httpErrors.push(r.status() + ' ' + r.url());
});
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });

async function waitPhaserScene(key, timeout = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const active = await page.evaluate(
      () => window.__kidQuestGame?.scene.getScenes(true).map((s) => s.scene.key) ?? []
    );
    if (active.includes(key)) return;
    await page.waitForTimeout(300);
  }
  throw new Error(`等待场景 ${key} 超时`);
}

try {
  step('打开大厅');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.game-card', { timeout: 15000 });
  if ((await page.locator('.game-card').count()) !== 5) throw new Error('大厅卡片数量不是 5');
  if (!(await page.locator('.brand-text strong').innerText()).includes('宝贝闯关'))
    throw new Error('大厅标题缺失');
  await shot('01-hub');

  step('进入拼音保卫战');
  await page.locator('[data-action="play"][data-game="pinyin"]').first().click();
  await page.waitForSelector('#game-container.is-active canvas', { timeout: 30000 });
  // Phaser 首次加载 + 入场动画；画面出现即视为进入成功
  await page.waitForTimeout(8000);
  await shot('02-pinyin');

  step('返回乐园');
  await page.locator('.game-shell [data-act="back"]').click();
  await page.waitForSelector('.game-card', { timeout: 10000 });

  step('记忆翻牌');
  await page.locator('[data-action="play"][data-game="memory"]').first().click();
  await page.waitForSelector('.mem-card', { timeout: 10000 });
  const cardCount = await page.locator('.mem-card').count();
  if (cardCount !== 12) throw new Error('中班记忆卡数量应为 12，实际 ' + cardCount);
  await page.locator('.mem-card').nth(0).click();
  await page.waitForTimeout(500);
  await page.locator('.mem-card').nth(1).click();
  await page.waitForTimeout(500);
  await shot('03-memory');
  await page.locator('[data-act="back"]').first().click();
  await page.waitForSelector('.game-card', { timeout: 10000 });

  step('图形拼图');
  await page.locator('[data-action="play"][data-game="puzzle"]').first().click();
  await page.waitForSelector('.puz-piece', { timeout: 10000 });
  const pieceCount = await page.locator('.puz-piece').count();
  if (pieceCount !== 4) throw new Error('中班拼图块数应为 4，实际 ' + pieceCount);
  const piece = page.locator('.puz-piece').first();
  const r = await piece.getAttribute('data-r');
  const c = await piece.getAttribute('data-c');
  await piece.click();
  await page.waitForTimeout(300);
  await page.locator(`.puz-slot[data-r="${r}"][data-c="${c}"]`).click();
  await page.waitForTimeout(600);
  const placed = await page.locator('.puz-slot.is-filled').count();
  if (placed !== 1) throw new Error('拼图落位失败');
  await shot('04-puzzle');
  await page.locator('[data-act="back"]').first().click();
  await page.waitForSelector('.game-card', { timeout: 10000 });

  step('打地鼠');
  await page.locator('[data-action="play"][data-game="whack"]').first().click();
  await page.waitForSelector('.whack-hole.has-item', { timeout: 10000 });
  const whackItems = await page.locator('.whack-hole.has-item').count();
  if (whackItems !== 4) throw new Error('打地鼠应有 4 个可选项，实际 ' + whackItems);
  await page.locator('.whack-hole.has-item').first().click();
  await page.waitForTimeout(700);
  await shot('07-whack');
  await page.locator('[data-act="back"]').first().click();
  await page.waitForSelector('.game-card', { timeout: 10000 });

  step('影子配对');
  await page.locator('[data-action="play"][data-game="shadow"]').first().click();
  await page.waitForSelector('.shadow-option', { timeout: 10000 });
  const shadowOptions = await page.locator('.shadow-option').count();
  if (shadowOptions !== 4) throw new Error('影子配对应有 4 个选项，实际 ' + shadowOptions);
  await page.locator('.shadow-option').first().click();
  await page.waitForTimeout(700);
  await shot('08-shadow');
  await page.locator('[data-act="back"]').first().click();
  await page.waitForSelector('.game-card', { timeout: 10000 });

  step('家长设置');
  await page.locator('[data-action="parent"]').first().click();
  await page.waitForSelector('.modal-panel', { timeout: 8000 });
  await page.locator('[data-level="senior"]').click();
  await page.waitForTimeout(400);
  const saveLevel = await page.evaluate(
    () => JSON.parse(localStorage.getItem('kidquest.save.v1') ?? '{}').settings?.level
  );
  if (saveLevel !== 'senior') throw new Error('难度切换未写入存档');
  await shot('05-parent');
  await page.keyboard.press('Escape');

  step('玩伴设置');
  await page.locator('[data-action="companion"]').first().click();
  await page.waitForSelector('.modal-panel', { timeout: 8000 });
  await shot('06-companion');
  await page.keyboard.press('Escape');

  const failedHttp = httpErrors.filter((e) => !/favicon/.test(e));
  console.log(
    JSON.stringify(
      {
        ok: errors.length === 0 && failedHttp.length === 0,
        steps: steps.length,
        errors: errors.slice(0, 8),
        httpErrors: failedHttp.slice(0, 8),
      },
      null,
      2
    )
  );
  if (errors.length || failedHttp.length) process.exitCode = 1;
} catch (e) {
  console.error('SMOKE_FAIL:', e.message);
  await shot('_smoke-fail');
  process.exitCode = 1;
} finally {
  await browser.close();
}
