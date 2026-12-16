/**
 * Kid-Quest v5 M3 + Multimodal Comprehensive E2E & Visual Audit Script (12 checkpoints).
 * Real pointer, air-hand gesture, finger-count & voice command testing across:
 * - Map with ALL 6 stops unlocked + clean Hand & Mic clay HUD buttons
 * - Silent graceful degradation when clicking Hand/Mic in headless Chromium (0 errors!)
 * - Stop 5: Count Orchard — real fruit drags + synthetic Air-Hand Pinch Drag + Air-Hand Finger Counting (3 fingers) + Voice Counting + 5-round Reward
 * - Stop 6: Shape Castle — real 3D clay block drags + Voice Shape Command + Come-Alive Finale + 5-creation Reward
 * - Multimodal Visual Overlay check (floating 3D clay magic hand + golden pinch halo + finger badge + rainbow voice equalizer pill)
 * - All-6-stops 18-star Map with Doudou golden crown + Updated 6-game Parent Settings!
 * Asserts ZERO console/page errors and ZERO HTTP >= 400 failures.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5198/?e2e';
const outDir = process.argv[3] || 'e2e/screenshots/v5-m3';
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

async function dragDesign(page, from, to, { release = true, steps = 12 } = {}) {
  const p1 = await toScreen(page, from);
  const p2 = await toScreen(page, to);
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.move(p2.x, p2.y, { steps });
  await page.waitForTimeout(100);
  if (release) await page.mouse.up();
}

/** Synthesize a full air-hand pinch-and-drag sequence using HandBridge (tests real PointerEvent synthesis!). */
async function airHandDrag(page, from, to, steps = 10) {
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 5 }),
    from
  );
  await page.waitForTimeout(60);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, fingerCount: 0 }),
    from
  );
  await page.waitForTimeout(80);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    await page.evaluate(
      (pt) => window.__v5.injectHand({ present: true, x: pt.x, y: pt.y, grabbing: true, fingerCount: 0 }),
      { x, y }
    );
    await page.waitForTimeout(24);
  }
  await page.waitForTimeout(70);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 5 }),
    to
  );
  await page.waitForTimeout(90);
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

  // 1. All-6-stops Unlocked Map + Top-Left Hand & Mic clay buttons!
  await page.screenshot({ path: path.join(outDir, '01-map-all-6-unlocked.png') });
  console.log('✓ 01-map-all-6-unlocked.png');

  // Verify silent degradation on missing camera/mic in headless Chromium (ZERO errors!)
  const degRes = await page.evaluate(async () => {
    const g = await window.__v5.toggleGesture();
    const v = await window.__v5.toggleVoice();
    return { g, v, status: window.__v5.getMultimodalStatus() };
  });
  console.log('Headless graceful fallback status:', JSON.stringify(degRes));

  // ==================== STOP 5: COUNT ORCHARD ====================
  const stop5 = await toScreen(page, { x: 1418, y: 642 });
  await page.mouse.click(stop5.x, stop5.y);
  await waitForScene(page, 'count');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, '02-count-start.png') });
  console.log('✓ 02-count-start.png');

  // Round 1 (target = 3):
  // - Fruit #1 picked by synthetic Air-Hand Pinch Drag! (capture mid-air hand + rainbow voice overlay!)
  let cState = await page.evaluate(() => window.__v5.getCountState());
  const f0 = cState.treeFruits[0];
  await page.evaluate(
    ({ x, y }) => {
      window.__v5.injectVoice(0.76);
      window.__v5.injectHand({ present: true, x, y, grabbing: true, fingerCount: 0 });
    },
    { x: f0.x, y: f0.y }
  );
  await page.waitForTimeout(160);
  // Drag halfway down and capture the Multimodal Overlay (3D magic hand + pinch halo + rainbow voice pill!)
  const midPt = { x: (f0.x + cState.basketPos.x) / 2, y: (f0.y + cState.basketPos.y) / 2 };
  await page.evaluate(
    ({ x, y }) => {
      window.__v5.injectVoice(0.84);
      window.__v5.injectHand({ present: true, x, y, grabbing: true, fingerCount: 0 });
    },
    midPt
  );
  await page.waitForTimeout(180);
  await page.screenshot({ path: path.join(outDir, '03-count-airhand-voice-overlay.png') });
  console.log('✓ 03-count-airhand-voice-overlay.png');

  // Release fruit #1 into basket via Air-Hand!
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, fingerCount: 0 }),
    cState.basketPos
  );
  await page.waitForTimeout(90);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 2 }),
    { x: cState.basketPos.x + 120, y: cState.basketPos.y - 120 }
  );
  await page.waitForTimeout(260);

  // Verify fruit #1 was genuinely collected via synthetic Air-Hand PointerEvent!
  const afterAirGrab = await page.evaluate(() => window.__v5.getCountState());
  if (afterAirGrab.picked !== 1) {
    throw new Error(`Expected picked=1 after Air-Hand drag, got ${afterAirGrab.picked}`);
  }
  await page.screenshot({ path: path.join(outDir, '04-count-mid-basket.png') });
  console.log('✓ 04-count-mid-basket.png');

  // Show Finger-Count magic: hold up remaining (2) fingers -> flies remaining 2 fruits straight into basket!
  const rem = afterAirGrab.target - afterAirGrab.picked;
  await page.evaluate(
    (cnt) =>
      window.__v5.injectHand({
        present: true,
        x: 1320,
        y: 660,
        grabbing: false,
        fingerCount: cnt,
        confirmFingers: true,
      }),
    rem
  );
  await page.waitForTimeout(420);
  await page.evaluate(() => window.__v5.injectHand({ present: false }));

  // Clear remaining Count Orchard rounds 2..5 (using Voice on round 2 + real mouse drags on rounds 3..5!)
  for (let r = 2; r <= 5; r++) {
    await page.waitForFunction(
      (round) => {
        const s = window.__v5?.getCountState();
        return s && (s.finished || (!s.locked && s.round >= round && s.treeFruits.length > 0));
      },
      r,
      { timeout: 10000 }
    );
    await page.waitForTimeout(350);
    const st = await page.evaluate(() => window.__v5.getCountState());
    if (st.finished) break;

    if (r === 2) {
      // Voice Counting command!
      const spoken = `${st.target}个`;
      const matched = await page.evaluate((txt) => window.__v5.injectVoice(0.85, txt), spoken);
      if (!matched) throw new Error(`Voice command "${spoken}" did not match in CountOrchard`);
    } else {
      // Real pointer drags!
      for (let k = 0; k < st.target; k++) {
        const cur = await page.evaluate(() => window.__v5.getCountState());
        if (cur.locked || cur.finished || !cur.treeFruits.length) break;
        await dragDesign(page, cur.treeFruits[0], cur.basketPos, { steps: 8 });
        await page.waitForTimeout(160);
      }
    }
  }
  await page.waitForFunction(() => window.__v5?.getCountState()?.finished === true, { timeout: 14000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, '05-count-reward.png') });
  console.log('✓ 05-count-reward.png');

  // ==================== STOP 6: SHAPE CASTLE ====================
  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  const stop6 = await toScreen(page, { x: 1388, y: 408 });
  await page.mouse.click(stop6.x, stop6.y);
  await waitForScene(page, 'shape');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, '06-shape-house-start.png') });
  console.log('✓ 06-shape-house-start.png');

  // Assemble all 5 clay creations!
  for (let r = 1; r <= 5; r++) {
    await page.waitForFunction(
      (round) => {
        const s = window.__v5?.getShapeState();
        return s && (s.finished || (!s.locked && s.round >= round && s.pieces.length > 0));
      },
      r,
      { timeout: 10000 }
    );
    await page.waitForTimeout(420);

    let capturedMid = false;
    while (true) {
      const st = await page.evaluate(() => window.__v5.getShapeState());
      if (!st || st.finished || st.locked || st.round !== r) break;
      const nextPiece = st.pieces.find((p) => !p.placed);
      if (!nextPiece) break;
      const matchingSlot = st.slots.find((s) => !s.placed && s.kind === nextPiece.kind);
      if (!matchingSlot) break;

      if (r === 1 && st.placedCount === 0) {
        // Test Voice shape command on first piece!
        const voiceWord = { circle: '圆形', square: '正方形', triangle: '三角形', star: '星星', rect: '长方形' }[
          nextPiece.kind
        ];
        await page.evaluate((w) => window.__v5.injectVoice(0.8, w), voiceWord);
        await page.waitForTimeout(480);
      } else if (r === 1 && st.placedCount === 1) {
        // Test Air-Hand drag on second piece!
        await airHandDrag(page, nextPiece, matchingSlot, 8);
        await page.evaluate(() => window.__v5.injectHand({ present: false }));
        await page.waitForTimeout(220);
      } else {
        // Real mouse drag!
        await dragDesign(page, nextPiece, matchingSlot, { steps: 10 });
        await page.waitForTimeout(220);
      }

      if (r === 1 && !capturedMid) {
        const check = await page.evaluate(() => window.__v5.getShapeState());
        if (check && check.placedCount === 2) {
          capturedMid = true;
          await page.screenshot({ path: path.join(outDir, '07-shape-house-mid.png') });
          console.log('✓ 07-shape-house-mid.png');
        }
      }
    }

    if (r === 1) {
      await page.waitForTimeout(650);
      await page.screenshot({ path: path.join(outDir, '08-shape-house-alive.png') });
      console.log('✓ 08-shape-house-alive.png');
    } else if (r === 2) {
      await page.waitForTimeout(650);
      await page.screenshot({ path: path.join(outDir, '09-shape-rocket-alive.png') });
      console.log('✓ 09-shape-rocket-alive.png');
    }
  }

  await page.waitForFunction(() => window.__v5?.getShapeState()?.finished === true, { timeout: 14000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, '10-shape-reward.png') });
  console.log('✓ 10-shape-reward.png');

  // ==================== ALL 18 STARS MAP + 6-GAME PARENT PANEL ====================
  await page.evaluate(() => {
    window.__v5.setAllStars();
    window.__v5.goMap();
  });
  await waitForScene(page, 'map');
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(outDir, '11-map-all-18-stars-crown.png') });
  console.log('✓ 11-map-all-18-stars-crown.png');

  await page.evaluate(() => window.__v5.goParent());
  await waitForScene(page, 'parent');
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, '12-parent-6games-multimodal.png') });
  console.log('✓ 12-parent-6games-multimodal.png');

  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v5.save') || '{}'));
  console.log('Saved stars:', save.levelStars, 'Stickers:', save.stickers?.length);
  if (save.levelStars?.count !== 3 || save.levelStars?.shape !== 3) {
    throw new Error(`Expected 3 stars on count & shape, got ${JSON.stringify(save.levelStars)}`);
  }

  console.log('Errors:', errors.length, '404/HTTP>=400:', notFound.length);
  if (errors.length) console.error('Errors:', errors);
  if (notFound.length) console.error('HTTP failures:', notFound);
  if (errors.length || notFound.length) process.exitCode = 1;
} finally {
  await browser.close();
}
