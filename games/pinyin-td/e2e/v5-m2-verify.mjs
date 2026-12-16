/**
 * Kid-Quest v5 M2 Comprehensive 4-Game E2E + Visual Audit Script (13 checkpoints).
 * Real pointer testing across:
 * - Map (Stops 1-4 unlocked, Stops 5-6 veiled)
 * - Stop 2: Pinyin Train (wrong scaffold + 5 real carriage-coupling drags + reward)
 * - Stop 3: Tone Slide (5 real continuous curve slides + Tone 3 mid-slide capture + reward)
 * - Stop 4: Hanzi Magic Draw (real stroke-by-stroke tracing + magic 3D morph capture + 5-char clear)
 * - Updated Map stars & Parent progress snapshot
 * Asserts ZERO console/page errors and ZERO HTTP >= 400 failures.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5198/?e2e';
const outDir = process.argv[3] || 'e2e/screenshots/v5-m2';
fs.mkdirSync(outDir, { recursive: true });

const errors = [];
const notFound = [];

async function waitForScene(page, expected, timeoutMs = 8000) {
  await page.waitForFunction(
    (name) => window.__v5 && window.__v5.sceneName() === name,
    expected,
    { timeout: timeoutMs }
  );
  await page.waitForTimeout(450);
}

async function toScreen(page, pt) {
  return page.evaluate(({ x, y }) => window.__v5.designToScreen(x, y), pt);
}

async function dragDesign(page, from, to, { release = true, steps = 14 } = {}) {
  const p1 = await toScreen(page, from);
  const p2 = await toScreen(page, to);
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  await page.waitForTimeout(70);
  await page.mouse.move(p2.x, p2.y, { steps });
  await page.waitForTimeout(130);
  if (release) await page.mouse.up();
}

async function tracePolyline(page, pts, { release = true, pauseMidShot = null } = {}) {
  if (!pts.length) return;
  const screenPts = [];
  for (const p of pts) screenPts.push(await toScreen(page, p));
  await page.mouse.move(screenPts[0].x, screenPts[0].y);
  await page.mouse.down();
  await page.waitForTimeout(50);
  const midIdx = Math.floor(screenPts.length * 0.55);
  for (let i = 1; i < screenPts.length; i++) {
    await page.mouse.move(screenPts[i].x, screenPts[i].y, { steps: 4 });
    if (pauseMidShot && i === midIdx) {
      await page.waitForTimeout(120);
      await page.screenshot({ path: pauseMidShot });
      console.log(`✓ ${path.basename(pauseMidShot)}`);
    }
  }
  await page.waitForTimeout(70);
  if (release) await page.mouse.up();
}

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) notFound.push(`${r.status()} ${r.url()}`);
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await waitForScene(page, 'map');
  await page.waitForTimeout(550);

  // 1. M2 Map (Stops 1-4 unlocked!)
  await page.screenshot({ path: path.join(outDir, '01-map-m2-unlocked.png') });
  console.log('✓ 01-map-m2-unlocked.png');

  // ==================== STOP 2: PINYIN TRAIN ====================
  const stop2 = await toScreen(page, { x: 678, y: 468 });
  await page.mouse.click(stop2.x, stop2.y);
  await waitForScene(page, 'train');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, '02-train-start.png') });
  console.log('✓ 02-train-start.png');

  // Trigger 3-stage scaffold with wrong carriage
  let tState = await page.evaluate(() => window.__v5.getTrainState());
  const wrongCar = tState.slots.find((s) => !s.isTarget);
  for (let m = 0; m < 3; m++) {
    await dragDesign(page, wrongCar, tState.hitch, { steps: 10 });
    await page.waitForTimeout(460);
  }
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, '03-train-scaffold.png') });
  console.log('✓ 03-train-scaffold.png');

  // Couple all 5 rounds via real pointer drags!
  for (let r = 0; r < 5; r++) {
    await page.waitForFunction(
      (round) => {
        const s = window.__v5?.getTrainState();
        return s && (s.finished || (!s.locked && s.round >= round && s.slots.length > 0));
      },
      r,
      { timeout: 10000 }
    );
    await page.waitForTimeout(420);
    const st = await page.evaluate(() => window.__v5.getTrainState());
    if (st.finished) break;
    const tgt = st.slots.find((s) => s.isTarget);
    await dragDesign(page, tgt, st.hitch, { steps: 12 });
    if (r === 0) {
      await page.waitForTimeout(380);
      await page.screenshot({ path: path.join(outDir, '04-train-coupled.png') });
      console.log('✓ 04-train-coupled.png');
    }
  }
  await page.waitForFunction(() => window.__v5?.getTrainState()?.finished === true, { timeout: 12000 });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(outDir, '05-train-reward.png') });
  console.log('✓ 05-train-reward.png');

  // ==================== STOP 3: TONE SLIDE ====================
  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  const stop3 = await toScreen(page, { x: 968, y: 486 });
  await page.mouse.click(stop3.x, stop3.y);
  await waitForScene(page, 'slide');
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(outDir, '06-slide-tone1.png') });
  console.log('✓ 06-slide-tone1.png');

  let capturedMidSlide = false;
  for (let r = 0; r < 5; r++) {
    await page.waitForFunction(
      (round) => {
        const s = window.__v5?.getSlideState();
        return s && (s.finished || (!s.locked && s.round >= round && s.curve.length > 2));
      },
      r,
      { timeout: 10000 }
    );
    await page.waitForTimeout(380);
    const st = await page.evaluate(() => window.__v5.getSlideState());
    if (st.finished) break;
    const midShot =
      !capturedMidSlide && st.tone === 3 ? path.join(outDir, '07-slide-tone3-mid.png') : null;
    if (midShot) capturedMidSlide = true;
    await tracePolyline(page, st.curve, { pauseMidShot: midShot });
  }
  await page.waitForFunction(() => window.__v5?.getSlideState()?.finished === true, { timeout: 12000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, '08-slide-reward.png') });
  console.log('✓ 08-slide-reward.png');

  // ==================== STOP 4: HANZI MAGIC DRAW ====================
  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  const stop4 = await toScreen(page, { x: 1132, y: 652 });
  await page.mouse.click(stop4.x, stop4.y);
  await waitForScene(page, 'hanzi');
  await page.waitForFunction(
    () => {
      const s = window.__v5?.getHanziState();
      return s && !s.locked && s.totalStrokes > 0;
    },
    { timeout: 8000 }
  );
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, '09-hanzi-start.png') });
  console.log('✓ 09-hanzi-start.png');

  let capturedTrace = false;
  let capturedMorph = false;
  for (let r = 0; r < 5; r++) {
    await page.waitForFunction(
      (round) => {
        const s = window.__v5?.getHanziState();
        return s && (s.finished || (!s.locked && s.round >= round && s.totalStrokes > 0));
      },
      r,
      { timeout: 10000 }
    );
    let st = await page.evaluate(() => window.__v5.getHanziState());
    if (st.finished) break;

    while (!st.locked && !st.finished && st.strokeIdx < st.totalStrokes && st.round === r) {
      const pts = st.activeStroke;
      const midShot =
        !capturedTrace && r === 0 && st.strokeIdx === 0
          ? path.join(outDir, '10-hanzi-tracing.png')
          : null;
      if (midShot) capturedTrace = true;
      await tracePolyline(page, pts, { pauseMidShot: midShot });
      await page.waitForTimeout(140);
      st = await page.evaluate(() => window.__v5.getHanziState());
    }

    if (!capturedMorph && r === 0) {
      capturedMorph = true;
      await page.waitForTimeout(750);
      await page.screenshot({ path: path.join(outDir, '11-hanzi-magic-morph.png') });
      console.log('✓ 11-hanzi-magic-morph.png');
    }
  }
  await page.waitForFunction(() => window.__v5?.getHanziState()?.finished === true, { timeout: 14000 });
  await page.waitForTimeout(900);

  // ==================== MAP WITH STARS & PARENT PROGRESS ====================
  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(outDir, '12-map-stars-4games.png') });
  console.log('✓ 12-map-stars-4games.png');

  await page.evaluate(() => window.__v5.goParent());
  await waitForScene(page, 'parent');
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, '13-parent-m2-stats.png') });
  console.log('✓ 13-parent-m2-stats.png');

  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v5.save') || '{}'));
  console.log('Saved stars:', save.levelStars, 'Stickers:', save.stickers?.length);
  if (save.levelStars?.train !== 3 || save.levelStars?.slide !== 3 || save.levelStars?.hanzi !== 3) {
    throw new Error(`Expected 3 stars on train/slide/hanzi, got ${JSON.stringify(save.levelStars)}`);
  }

  console.log('Errors:', errors.length, '404/HTTP>=400:', notFound.length);
  if (errors.length) console.error('Errors:', errors);
  if (notFound.length) console.error('HTTP failures:', notFound);
  if (errors.length || notFound.length) process.exitCode = 1;
} finally {
  await browser.close();
}
