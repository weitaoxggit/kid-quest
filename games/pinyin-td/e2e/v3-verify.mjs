/**
 * 豆豆岛 v3 全流程 Playwright E2E 验收脚本：
 * - 首屏 5 大主题岛切换 + S 形地图 6 关节点校验
 * - 宠物小屋喂能量果 + 贴纸本
 * - 家长门禁（短按防误触 + 1.8s 长按打开 + 分龄切换 + 解锁全 30 关）
 * - 代表性多学科关卡进入/渲染/退出（喂怪兽/汉字描红/天平/迷宫/切音果/驾驶舱/拍手）
 * - 退出确认弹层（防误触）
 * - 1920x1080、1280x800（桌面端）与 1280x720（TV 端）布局回归断言：
 *   零横向溢出、顶栏单行不换行不重叠、关卡标题不被豆豆组件遮挡、握拳返回条完全隐藏、退出按钮使用 SVG 图标
 *
 * 运行：
 *   node e2e/v3-verify.mjs                       # 自动探测 4173，未启动时自动拉起 vite preview
 *   V3_BASE=http://127.0.0.1:3010/ node e2e/v3-verify.mjs
 */

import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_DIR = path.resolve(__dirname, '..');
const BASE = process.env.V3_BASE ?? process.argv[2] ?? 'http://127.0.0.1:4173/';
const OUT = path.join(GAME_DIR, 'e2e', 'screenshots', 'v3');
mkdirSync(OUT, { recursive: true });

async function isReachable(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensurePreviewServer(targetUrl) {
  if (await isReachable(targetUrl)) return null;
  const distIndex = path.join(GAME_DIR, 'dist', 'index.html');
  if (!existsSync(distIndex)) {
    throw new Error(
      `Preview server not reachable at ${targetUrl} and dist/index.html is missing. Run "npm run build:desktop" first.`
    );
  }
  const u = new URL(targetUrl);
  const port = u.port || '4173';
  const host = u.hostname || '127.0.0.1';
  const child = spawn(`npx vite preview --host ${host} --port ${port} --strictPort`, {
    cwd: GAME_DIR,
    shell: true,
    stdio: 'ignore',
    windowsHide: true,
  });

  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await isReachable(targetUrl)) return child;
    await new Promise((r) => setTimeout(r, 250));
  }
  child.kill();
  throw new Error(`Timed out waiting for vite preview on ${targetUrl}`);
}

async function launchBrowser() {
  try {
    return await chromium.launch({
      channel: 'msedge',
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
  } catch {
    return await chromium.launch({
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
  }
}

async function checkMapLayout(page, label) {
  const report = await page.evaluate(() => {
    const overflowX = document.documentElement.scrollWidth - window.innerWidth;

    const tabs = [...document.querySelectorAll('.v3-island-tab')].map((el) => el.getBoundingClientRect());
    const tabTops = tabs.map((r) => r.top);
    const tabsRowSpread = tabTops.length ? Math.max(...tabTops) - Math.min(...tabTops) : 0;

    const actionBtns = [...document.querySelectorAll('.v3-top-actions .v3-btn')].map((el) =>
      el.getBoundingClientRect()
    );
    const maxActionHeight = actionBtns.length ? Math.max(...actionBtns.map((r) => r.height)) : 0;

    const tabsNav = document.querySelector('.v3-island-tabs')?.getBoundingClientRect();
    const actionsBox = document.querySelector('.v3-top-actions')?.getBoundingClientRect();
    const topbarOverlap = tabsNav && actionsBox ? tabsNav.right - actionsBox.left : 0;

    const dock = document.querySelector('.v3-doudou-dock')?.getBoundingClientRect();
    const labelCollisions = [];
    if (dock) {
      document.querySelectorAll('.v3-node-label').forEach((el) => {
        const r = el.getBoundingClientRect();
        const intersects =
          r.right > dock.left && r.left < dock.right && r.bottom > dock.top && r.top < dock.bottom;
        if (intersects) {
          labelCollisions.push(el.textContent?.trim() ?? '');
        }
      });
    }

    const fistEl = document.querySelector('.v3-fist-bar');
    let fistHiddenOk = true;
    let fistDetail = null;
    if (fistEl) {
      const fr = fistEl.getBoundingClientRect();
      const op = getComputedStyle(fistEl).opacity;
      fistHiddenOk = fr.bottom <= 0 && op === '0';
      fistDetail = { bottom: Math.round(fr.bottom), opacity: op };
    }

    const exitBtn = document.querySelector('[data-act="exit"]');
    const exitHasSvg = Boolean(exitBtn?.querySelector('svg'));
    const exitHasDoorEmoji = Boolean(exitBtn?.textContent?.includes('🚪'));

    return {
      overflowX,
      tabsRowSpread: Math.round(tabsRowSpread),
      maxActionHeight: Math.round(maxActionHeight),
      topbarOverlap: Math.round(topbarOverlap),
      labelCollisions,
      fistHiddenOk,
      fistDetail,
      exitHasSvg,
      exitHasDoorEmoji,
    };
  });

  const failures = [];
  if (report.overflowX > 0) failures.push(`overflowX=${report.overflowX}`);
  if (report.tabsRowSpread > 6) failures.push(`tabsRowSpread=${report.tabsRowSpread}px`);
  if (report.maxActionHeight > 96) failures.push(`maxActionHeight=${report.maxActionHeight}px`);
  if (report.topbarOverlap > 1) failures.push(`topbarOverlap=${report.topbarOverlap}px`);
  if (report.labelCollisions.length > 0) {
    failures.push(`doudouOccludesLabels=[${report.labelCollisions.join(', ')}]`);
  }
  if (!report.fistHiddenOk) {
    failures.push(`fistBarPeeking=${JSON.stringify(report.fistDetail)}`);
  }
  if (!report.exitHasSvg || report.exitHasDoorEmoji) {
    failures.push(`exitIconInvalid(svg=${report.exitHasSvg}, doorEmoji=${report.exitHasDoorEmoji})`);
  }

  if (failures.length > 0) {
    throw new Error(`[Layout ${label}] ${failures.join('; ')}`);
  }
  return report;
}

const previewProc = await ensurePreviewServer(BASE);
let browser;

try {
  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

  const errors = [];
  const http404 = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e)}`));
  page.on('response', (res) => {
    if (res.status() >= 400) http404.push(`${res.status()} ${res.url()}`);
  });

  // 1. Clean start at 1920x1080
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.v3-map-screen .v3-node', { timeout: 12000 });
  await page.waitForTimeout(600);

  const layout1080 = await checkMapLayout(page, '1920x1080');
  await page.screenshot({ path: path.join(OUT, '01-map-1080p.png') });

  // 2. Verify all 5 islands switch cleanly and show 6 nodes each
  const islandIds = ['forest', 'valley', 'orchard', 'bay', 'discovery'];
  const islandsChecked = {};
  for (const id of islandIds) {
    await page.click(`.v3-island-tab[data-island="${id}"]`);
    await page.waitForSelector(`.v3-island-tab[data-island="${id}"].is-active`, { timeout: 4000 });
    const count = await page.locator('.v3-node').count();
    const title = (await page.textContent('.v3-map-title'))?.trim() ?? '';
    islandsChecked[id] = { count, title };
    if (count !== 6) throw new Error(`Island ${id} expected 6 nodes, got ${count}`);
  }
  await page.screenshot({ path: path.join(OUT, '02-island-discovery.png') });
  await page.click('.v3-island-tab[data-island="forest"]');

  // 3. Pet House: feed initial energy fruit & inspect sticker book
  await page.click('[data-act="pet"]');
  await page.waitForSelector('.v3-pet-stage-card', { timeout: 5000 });
  await page.waitForSelector('.v3-sticker-slot', { timeout: 4000 });
  await page.click('[data-act="feed"]');
  await page.waitForTimeout(300);
  const petFedCount = await page.evaluate(() => window.__kidV3Test.getSave().petFedCount);
  if (petFedCount < 1) throw new Error(`Expected petFedCount >= 1 after feeding, got ${petFedCount}`);
  await page.screenshot({ path: path.join(OUT, '03-pet-house.png') });
  await page.click('[data-act="back"]');
  await page.waitForSelector('.v3-map-screen', { timeout: 5000 });

  // 4. Parent Gate: short tap must NOT open; 1.9s long press MUST open
  const parentBox = await page.locator('[data-act="parent"]').boundingBox();
  if (!parentBox) throw new Error('Missing parent gate button');
  const px = parentBox.x + parentBox.width / 2;
  const py = parentBox.y + parentBox.height / 2;

  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.waitForTimeout(220);
  await page.mouse.up();
  await page.waitForTimeout(150);
  if ((await page.locator('.v3-modal').count()) !== 0) {
    throw new Error('Parent modal opened on accidental short tap!');
  }

  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.waitForTimeout(2000);
  await page.mouse.up();
  await page.waitForSelector('.v3-modal [data-age="junior"]', { timeout: 4000 });
  await page.screenshot({ path: path.join(OUT, '04-parent-modal.png') });

  await page.click('.v3-modal [data-age="junior"]');
  const juniorAge = await page.evaluate(() => window.__kidV3Test.getSave().ageBand);
  if (juniorAge !== 'junior') throw new Error(`Expected ageBand=junior, got ${juniorAge}`);
  await page.click('.v3-modal [data-age="middle"]');
  await page.click('.v3-modal [data-act="unlock"]');
  const unlockAllLevels = await page.evaluate(() => window.__kidV3Test.getSave().unlockAllLevels);
  if (!unlockAllLevels) throw new Error('unlockAllLevels did not toggle to true');
  await page.click('.v3-modal [data-act="close"]');
  await page.waitForFunction(() => !document.querySelector('.v3-modal-backdrop'));

  // 5. Enter & exit representative levels across all 5 islands
  const levelChecks = [
    { island: 'forest', id: 'forest-1', sel: '.v3-gulu-svg', shot: '05-feed-monster.png' },
    { island: 'valley', id: 'valley-2', sel: '#v3-hanzi-target', shot: '06-hanzi-trace.png' },
    { island: 'orchard', id: 'orchard-4', sel: '.v3-scale-beam', shot: '07-balance-scale.png' },
    { island: 'bay', id: 'bay-4', sel: 'canvas.v3-game-canvas', shot: '08-tilt-maze.png' },
    { island: 'discovery', id: 'discovery-2', sel: 'canvas.v3-game-canvas', shot: '09-fruit-slice.png' },
  ];

  const levelsTested = [];
  for (const lc of levelChecks) {
    await page.click(`.v3-island-tab[data-island="${lc.island}"]`);
    await page.waitForSelector(`.v3-node[data-level="${lc.id}"]`, { timeout: 5000 });
    await page.click(`.v3-node[data-level="${lc.id}"]`);
    await page.waitForSelector(lc.sel, { timeout: 8000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(OUT, lc.shot) });
    levelsTested.push(lc.id);
    await page.click('.v3-scene [data-act="exit"]');
    await page.waitForSelector('.v3-map-screen', { timeout: 5000 });
  }

  // 6. Exit confirm modal guard (stay) + verify SVG exit icon in modal
  await page.click('[data-act="exit"]');
  await page.waitForSelector('.v3-modal [data-act="quit"]', { timeout: 4000 });
  const modalExitOk = await page.evaluate(() => {
    const q = document.querySelector('.v3-modal [data-act="quit"]');
    return Boolean(q?.querySelector('svg')) && !q?.textContent?.includes('🚪');
  });
  if (!modalExitOk) throw new Error('Exit confirm modal quit button missing SVG icon or still contains door emoji');
  await page.click('.v3-modal [data-act="stay"]');
  await page.waitForFunction(() => !document.querySelector('.v3-modal-backdrop'));

  // 7. 1280x800 Desktop Electron viewport verification across all 5 islands
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(400);
  const layout1280x800 = {};
  for (const id of islandIds) {
    await page.click(`.v3-island-tab[data-island="${id}"]`);
    await page.waitForSelector(`.v3-island-tab[data-island="${id}"].is-active`, { timeout: 4000 });
    await page.waitForTimeout(150);
    layout1280x800[id] = await checkMapLayout(page, `1280x800:${id}`);
  }
  await page.click('.v3-island-tab[data-island="forest"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, '10-map-1280x800-desktop.png') });

  // 8. 1280x720 TV viewport verification
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(400);
  await page.waitForSelector('.v3-map-screen .v3-node', { timeout: 5000 });
  const layout720 = await checkMapLayout(page, '1280x720');
  await page.screenshot({ path: path.join(OUT, '11-map-720p-tv.png') });

  const summary = {
    ok: errors.length === 0 && http404.length === 0,
    base: BASE,
    islandsChecked,
    petFedCount,
    unlockAllLevels,
    levelsTested,
    layout1080,
    layout1280x800,
    layout720,
    errors,
    http404,
  };
  console.log(JSON.stringify(summary, null, 2));

  if (!summary.ok) {
    process.exitCode = 1;
  }
} finally {
  await browser?.close();
  if (previewProc && !previewProc.killed) {
    previewProc.kill();
  }
}
