import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const RAW_BASE = process.env.QUEST_BASE ?? 'http://127.0.0.1:3010/?v2';
const BASE = (() => {
  const u = new URL(RAW_BASE);
  if (!u.searchParams.has('v2') && !u.searchParams.has('kid') && !u.searchParams.has('legacy')) {
    u.searchParams.set('v2', '1');
  }
  return u.toString();
})();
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

// 验收大厅退出确认弹层（防误触）
await page.click('[data-exit-app]');
await page.waitForSelector('.quest-modal [data-confirm-exit]', { timeout: 4000 });
await page.click('.quest-modal [data-keep-playing]');
await page.waitForFunction(() => !document.querySelector('.quest-modal-backdrop'));

// 验收手势大光标响应（注入合成手势帧显示磁吸光标与悬停状态）
await page.evaluate(() => {
  window.__questTest.feedHandFrame({
    present: true,
    palm: { x: 0.5, y: 0.55 },
    pointer: { x: 0.5, y: 0.55 },
    pinch: false,
    pinchRatio: 0.8,
    fist: false,
    open: true,
    velocity: { x: 0, y: 0 },
    scale: 0.16,
  });
});
await page.waitForSelector('.quest-gesture-cursor.is-visible', { timeout: 4000 });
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
await page.waitForSelector('.quest-modal [data-gain]', { timeout: 4000 });
await page.waitForSelector('.quest-modal [data-parent-exit]', { timeout: 4000 });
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
await page.waitForSelector('.quest-defense [data-gesture-coach]', { timeout: 4000 });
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

// 场景五：手势数字与声调魔法阵（arc-1）+ 注入两帧间隔 340ms 的 1 指姿态帧（匹配 280ms 稳定蓄力）验证自动推进
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="arcade"]');
await page.click('[data-play="arc-1"]');
await page.waitForSelector('.quest-tone', { timeout: 6000 });
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/07-tone-pose.png` });
const lm1 = makeOneFingerLandmarks();
const feedOneFinger = () =>
  page.evaluate((landmarks) => {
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
await feedOneFinger();
await page.waitForTimeout(340);
await feedOneFinger();
await page.waitForTimeout(950);
const toneProgress = await page.textContent('.quest-tone [data-progress]');

// 新增场景 A：听音拍地鼠（pinyin -> py-j1，使用 zone + pat 手势触发）
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="pinyin"]');
await page.click('[data-play="py-j1"]');
await page.waitForSelector('.quest-whack [data-mound]', { timeout: 6000 });
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/09-whack-mole.png` });
await page.click('.quest-whack [data-mound][data-value="a"]');
await page.waitForTimeout(1050);
const whackProgress = await page.textContent('.quest-whack [data-progress]');

// 新增场景 B：象形影子猜猜（hanzi -> hz-j1）
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="hanzi"]');
await page.click('[data-play="hz-j1"]');
await page.waitForSelector('.quest-shadow [data-shadow-box]', { timeout: 6000 });
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/10-shadow-match.png` });
await page.click('.quest-shadow [data-shadow-choice][data-value="日"]');
await page.waitForTimeout(1150);
const shadowProgress = await page.textContent('.quest-shadow [data-progress]');

// 新增场景 C：音图翻翻配对（english -> en-m3）
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="english"]');
await page.click('[data-play="en-m3"]');
await page.waitForSelector('.quest-memory [data-mem-card]', { timeout: 6000 });
await page.waitForTimeout(450);
const memCardCount = await page.locator('.quest-memory [data-mem-card]').count();
await page.locator('.quest-memory [data-mem-card]').first().click();
await page.waitForTimeout(250);
await page.screenshot({ path: `${OUT}/11-memory-pair.png` });

// 新增场景 D：大声泡泡跟读（pinyin -> py-4，在二级列表点击进入）
await page.click('[data-exit]');
await page.click('[data-back]');
await page.click('[data-subject="pinyin"]');
await page.click('[data-more]');
await page.click('.levels-grid-wrap [data-level="py-4"]');
await page.waitForSelector('.quest-bubble [data-target-bubble]', { timeout: 6000 });
await page.waitForSelector('.quest-bubble [data-wave-svg]', { timeout: 4000 });
await page.waitForTimeout(550);
await page.screenshot({ path: `${OUT}/12-bubble-speak.png` });
await page.click('.quest-bubble [data-blow-btn]');
await page.waitForTimeout(1050);
const bubbleProgress = await page.textContent('.quest-bubble [data-progress]');

// TV 1280x720 视口与小班 ageBand 切换检验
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
await page.click('[data-parent]');
await page.waitForSelector('.quest-modal', { timeout: 4000 });
const eqText2 = await page.textContent('.quest-modal p');
const m2 = eqText2?.match(/(\d+)\s*\+\s*(\d+)/);
if (!m2) throw new Error(`Unexpected parent math text: ${eqText2}`);
await page.click(`.quest-modal [data-ans="${Number(m2[1]) + Number(m2[2])}"]`);
await page.selectOption('.quest-modal [data-age]', 'junior');
await page.click('.quest-modal [data-done]');
await page.waitForTimeout(350);
const juniorSaveAge = await page.evaluate(() => window.__questTest.getSave().ageBand);
await page.screenshot({ path: `${OUT}/08-lobby-720p-tv.png` });

console.log(
  JSON.stringify(
    {
      base: BASE,
      defProgress,
      toneProgress,
      whackProgress,
      shadowProgress,
      memCardCount,
      bubbleProgress,
      juniorSaveAge,
      errors,
      http404,
    },
    null,
    2
  )
);
await browser.close();

if (
  defProgress !== '2 / 4' ||
  toneProgress !== '2 / 4' ||
  whackProgress !== '2 / 4' ||
  shadowProgress !== '2 / 4' ||
  memCardCount !== 6 ||
  bubbleProgress !== '2 / 4' ||
  juniorSaveAge !== 'junior'
) {
  throw new Error(
    `Unexpected quest progression: def=${defProgress}, tone=${toneProgress}, whack=${whackProgress}, shadow=${shadowProgress}, mem=${memCardCount}, bubble=${bubbleProgress}, age=${juniorSaveAge}`
  );
}
if (errors.length || http404.length) {
  process.exitCode = 1;
}
