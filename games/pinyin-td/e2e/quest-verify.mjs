import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = process.env.QUEST_BASE ?? 'http://127.0.0.1:3010/';
const OUT = 'e2e/screenshots/quest';
mkdirSync(OUT, { recursive: true });

function makeOneFingerLandmarks() {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  pts[0] = { x: 0.5, y: 0.9 };
  pts[2] = { x: 0.45, y: 0.8 };
  pts[3] = { x: 0.41, y: 0.75 };
  pts[4] = { x: 0.48, y: 0.76 };
  pts[5] = { x: 0.45, y: 0.7 };
  pts[6] = { x: 0.45, y: 0.58 };
  pts[8] = { x: 0.45, y: 0.35 };
  pts[9] = { x: 0.5, y: 0.68 };
  pts[10] = { x: 0.5, y: 0.56 };
  pts[12] = { x: 0.5, y: 0.67 };
  pts[13] = { x: 0.55, y: 0.7 };
  pts[14] = { x: 0.55, y: 0.58 };
  pts[16] = { x: 0.55, y: 0.68 };
  pts[17] = { x: 0.6, y: 0.72 };
  pts[18] = { x: 0.6, y: 0.62 };
  pts[20] = { x: 0.6, y: 0.7 };
  return pts;
}

const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
const http404 = [];

page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', (res) => {
  if (res.status() >= 400) http404.push(`${res.status()} ${res.url()}`);
});

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('.quest-lobby .candy-card', { timeout: 12000 });
await page.waitForTimeout(1000);
await page.screenshot({ path: `${OUT}/01-lobby-1080p.png` });

// 切学科 + 打开贴纸图鉴 + 解锁全关卡方便逐关验收
await page.click('[data-album]');
await page.waitForSelector('.quest-modal', { timeout: 4000 });
await page.click('.quest-modal [data-close]');

await page.click('[data-parent]');
await page.waitForSelector('.quest-modal', { timeout: 4000 });
const eqText = await page.textContent('.quest-modal p');
const m = eqText?.match(/(\d+)\s*\+\s*(\d+)/);
if (!m) throw new Error(`Unexpected parent math text: ${eqText}`);
const ans = Number(m[1]) + Number(m[2]);
await page.click(`.quest-modal [data-ans="${ans}"]`);
await page.waitForSelector('.quest-modal [data-unlock]', { timeout: 4000 });
await page.check('.quest-modal [data-unlock]');
await page.click('.quest-modal [data-done]');

// 二级选关：汉字魔法屋
await page.click('[data-subject="hanzi"]');
await page.click('[data-more]');
await page.waitForSelector('.levels-grid-wrap .candy-card', { timeout: 6000 });
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/02-levels-hanzi.png` });

// 场景一：3D 花园拼合守护战（拼音 py-1）
await page.click('[data-back]');
await page.click('[data-subject="pinyin"]');
await page.click('[data-play="py-1"]');
await page.waitForSelector('.quest-defense [data-seed]', { timeout: 6000 });
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/03-defense-3d.png` });

// 触发第一轮拼合（b + ā -> bā）确认进度推进
await page.click('.quest-defense [data-seed="b"]');
await page.click('.quest-defense [data-seed="ā"]');
await page.waitForTimeout(1300);
const defProgress = await page.textContent('.quest-defense [data-progress]');

// 场景二：果园挥手切音果（py-2）+ 注入合成挥砍手势帧
await page.click('[data-exit]');
await page.click('[data-level="py-2"]');
await page.waitForSelector('.quest-slice canvas', { timeout: 6000 });
await page.waitForTimeout(600);
await page.evaluate(() => {
  const qt = window.__questTest;
  qt.feedHandFrame({
    present: true,
    palm: { x: 0.25, y: 0.6 },
    pointer: { x: 0.25, y: 0.6 },
    pinch: false,
    pinchRatio: 0.8,
    fist: false,
    open: true,
    velocity: { x: 0, y: 0 },
    scale: 0.15,
  });
  qt.feedHandFrame({
    present: true,
    palm: { x: 0.72, y: 0.45 },
    pointer: { x: 0.72, y: 0.45 },
    pinch: false,
    pinchRatio: 0.8,
    fist: false,
    open: true,
    velocity: { x: 2.2, y: -0.5 },
    scale: 0.15,
  });
});
await page.waitForTimeout(250);
await page.screenshot({ path: `${OUT}/04-fruit-slice.png` });
await page.evaluate(() => {
  window.__questTest.feedHandFrame({
    present: false,
    palm: null,
    pointer: null,
    pinch: false,
    pinchRatio: 1,
    fist: false,
    open: false,
    velocity: { x: 0, y: 0 },
    scale: 0.1,
  });
});

// 场景三：汉字偏旁魔法描红屋（hz-1 离线 hanzi-writer）
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="hanzi"]');
await page.click('[data-play="hz-1"]');
await page.waitForSelector('.quest-hanzi [data-writer] svg', { timeout: 6000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/05-hanzi-magic.png` });

// 场景四：云朵接接乐（en-1）
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="english"]');
await page.click('[data-play="en-1"]');
await page.waitForSelector('.quest-catch [data-cart]', { timeout: 6000 });
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/06-cloud-catch.png` });

// 场景五：手势数字与声调魔法阵（arc-1）+ 注入 1 指姿态帧验证自动推进
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="arcade"]');
await page.click('[data-play="arc-1"]');
await page.waitForSelector('.quest-tone', { timeout: 6000 });
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/07-tone-pose.png` });
const lm1 = makeOneFingerLandmarks();
await page.evaluate((landmarks) => {
  window.__questTest.feedHandFrame({
    present: true,
    palm: { x: 0.5, y: 0.5 },
    pointer: { x: 0.45, y: 0.35 },
    pinch: false,
    pinchRatio: 0.8,
    fist: false,
    open: false,
    velocity: { x: 0, y: 0 },
    scale: 0.18,
    landmarks,
  });
}, lm1);
await page.waitForTimeout(950);
const toneProgress = await page.textContent('.quest-tone [data-progress]');

// TV 1280x720 视口检验（先清除测试手势状态）
await page.evaluate(() => {
  window.__questTest.feedHandFrame({
    present: false,
    palm: null,
    pointer: null,
    pinch: false,
    pinchRatio: 1,
    fist: false,
    open: false,
    velocity: { x: 0, y: 0 },
    scale: 0.1,
  });
});
await page.setViewportSize({ width: 1280, height: 720 });
await page.click('[data-exit]');
await page.click('[data-back]');
await page.waitForSelector('.quest-lobby', { timeout: 6000 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/08-lobby-720p-tv.png` });

console.log(JSON.stringify({ defProgress, toneProgress, errors, http404 }, null, 2));
await browser.close();

if (defProgress !== '2 / 4' || toneProgress !== '2 / 4') {
  throw new Error(`Unexpected quest progression: defProgress=${defProgress}, toneProgress=${toneProgress}`);
}
if (errors.length || http404.length) {
  process.exitCode = 1;
}
