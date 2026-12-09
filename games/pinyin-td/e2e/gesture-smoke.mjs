/**
 * 手势链路冒烟：伪造摄像头设备，验证 MediaPipe 加载、预览挂载、降级逻辑。
 * 用法：node e2e/gesture-smoke.mjs [url]
 */
import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3010/';
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  permissions: ['camera'],
});
const page = await context.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 240)}`);
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

// 打开手势
await page.locator('[data-action="enable-gesture"]').first().click();

// 等摄像头预览出现（MediaPipe 模型 7.5MB，本地加载）
await page.waitForSelector('.cam-preview', { timeout: 15000 });
let state = 'loading';
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(500);
  const chip = await page.locator('.pill.mode-chip').first().innerText().catch(() => '');
  if (/手势已开启/.test(chip)) {
    state = 'ready';
    break;
  }
  if (/点按模式/.test(chip)) {
    state = 'fallback';
    break;
  }
}
await page.screenshot({ path: 'e2e/screenshots/31-gesture.png' });

// 手势光标元素
const hasCursor = (await page.locator('.hand-cursor').count()) > 0;
const hasPreviewVideo = (await page.locator('.cam-preview video').count()) > 0;

// 关闭摄像头（预览右上角 ✕）
if (hasPreviewVideo) {
  await page.locator('.cam-preview .cam-close').click().catch(() => {});
  await page.waitForTimeout(600);
}
const previewGone = (await page.locator('.cam-preview').count()) === 0;

console.log(
  JSON.stringify({ state, hasCursor, hasPreviewVideo, previewGone, logs: logs.slice(0, 12) }, null, 2)
);
await browser.close();
