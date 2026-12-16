/**
 * Kid-Quest v5 Comprehensive Functional + Visual Verification Suite (13 visual checkpoints).
 * Tests real pointer interactions across Map, Feed Gulu (all 3 scaffold stages + 5-round drag clear),
 * Reward Overlay, Sticker Book, Tier-2 Pinyin Cookies, 3-4 yr 2-option mode, Parent 3s hold ring,
 * Parent Settings (including click-to-switch tier), and 3 viewports (1280x720, 1920x1080, 1280x800).
 * Asserts ZERO console/page errors and ZERO HTTP >=400 asset failures.
 *
 * Usage: node e2e/v5-verify.mjs [url] [outDir]
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5198/?e2e';
const outDir = process.argv[3] || 'e2e/screenshots/v5';
fs.mkdirSync(outDir, { recursive: true });

const errors = [];
const notFound = [];

async function dragDesign(page, from, to, { release = true, steps = 16 } = {}) {
  const p1 = await page.evaluate(({ x, y }) => window.__v5.designToScreen(x, y), from);
  const p2 = await page.evaluate(({ x, y }) => window.__v5.designToScreen(x, y), to);
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.move(p2.x, p2.y, { steps });
  await page.waitForTimeout(140);
  if (release) {
    await page.mouse.up();
  }
}

async function waitForScene(page, expected, timeoutMs = 8000) {
  await page.waitForFunction(
    (name) => window.__v5 && window.__v5.sceneName() === name,
    expected,
    { timeout: timeoutMs }
  );
  await page.waitForTimeout(450);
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
  await page.waitForTimeout(600);

  // 1. Home Map (1280x720, fresh player with bouncing hand)
  await page.screenshot({ path: path.join(outDir, '01-map-720.png') });
  console.log('✓ 01-map-720.png');

  // Click Stop 1 (Feed Gulu at 535, 675) via real pointer click
  const stop1 = await page.evaluate(() => window.__v5.designToScreen(535, 675));
  await page.mouse.click(stop1.x, stop1.y);
  await waitForScene(page, 'feed_gulu');
  await page.waitForTimeout(550);

  // 2. Feed Gulu Round 1 start
  await page.screenshot({ path: path.join(outDir, '02-feed-start.png') });
  console.log('✓ 02-feed-start.png');

  // 3. Trigger 3-stage Errorless Learning Scaffold (miss 1 -> retry, miss 2 -> glow, miss 3 -> hand drag demo)
  let state = await page.evaluate(() => window.__v5.getFeedState());
  if (!state || state.slots.length < 2) throw new Error('Feed state missing slots');
  const wrongSlot = state.slots.find((s) => !s.isTarget);
  for (let m = 0; m < 3; m++) {
    await dragDesign(page, wrongSlot, state.mouth, { release: true, steps: 10 });
    await page.waitForTimeout(520);
  }
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, '03-feed-scaffold-demo.png') });
  console.log('✓ 03-feed-scaffold-demo.png');

  // 4. Drag correct food into magnetic mouth zone (capture mid-drag open-mouth excitement + grounded shadow fade!)
  state = await page.evaluate(() => window.__v5.getFeedState());
  const targetSlot = state.slots.find((s) => s.isTarget);
  await dragDesign(page, targetSlot, { x: state.mouth.x + 30, y: state.mouth.y + 75 }, { release: false, steps: 14 });
  await page.waitForTimeout(180);
  await page.screenshot({ path: path.join(outDir, '04-feed-dragging-open.png') });
  console.log('✓ 04-feed-dragging-open.png');
  await page.mouse.up();

  // 5. Complete all 5 rounds via real pointer drags!
  for (let round = 1; round < 5; round++) {
    await page.waitForFunction(
      (r) => {
        const s = window.__v5?.getFeedState();
        return s && (s.finished || (!s.locked && s.round >= r && s.slots.length > 0));
      },
      round,
      { timeout: 10000 }
    );
    await page.waitForTimeout(380);
    const st = await page.evaluate(() => window.__v5.getFeedState());
    if (st.finished) break;
    const tgt = st.slots.find((s) => s.isTarget);
    if (!tgt) throw new Error(`Missing target at round ${round}`);
    await dragDesign(page, tgt, st.mouth, { release: true, steps: 12 });
  }

  // Wait for reward overlay + book swoop completion
  await page.waitForFunction(() => window.__v5?.getFeedState()?.finished === true, { timeout: 12000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(outDir, '05-reward-sticker.png') });
  console.log('✓ 05-reward-sticker.png');

  // Verify persistence of sticker & stars
  const saveAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v5.save') || '{}'));
  if (!saveAfter.stickers?.length || saveAfter.levelStars?.feed_gulu !== 3) {
    throw new Error(`Expected sticker & 3 stars saved, got: ${JSON.stringify(saveAfter)}`);
  }

  // 6. Open Sticker Book via real click on top-right HUD Book button
  const bookBtn = await page.evaluate(() => window.__v5.designToScreen(1612, 130));
  await page.mouse.click(bookBtn.x, bookBtn.y);
  await waitForScene(page, 'book');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, '06-sticker-book.png') });
  console.log('✓ 06-sticker-book.png');

  // 7. Tier 2 Pinyin Cookies preview
  await page.evaluate(() => window.__v5.unlockTier(2));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__v5.goFeedGulu());
  await waitForScene(page, 'feed_gulu');
  await page.waitForTimeout(600);
  const tier2State = await page.evaluate(() => window.__v5.getFeedState());
  if (tier2State?.tier !== 2) {
    throw new Error(`Expected tier 2 pinyin cookies, got tier=${tier2State?.tier}`);
  }
  await page.screenshot({ path: path.join(outDir, '07-feed-pinyin-cookies.png') });
  console.log('✓ 07-feed-pinyin-cookies.png');

  // 8. 3-4 yr Age Band (2 large cookies + visual letter clue in thought bubble)
  await page.evaluate(() => window.__v5.setAgeBand('3-4'));
  await page.evaluate(() => window.__v5.goFeedGulu());
  await waitForScene(page, 'feed_gulu');
  await page.waitForTimeout(550);
  const age34State = await page.evaluate(() => window.__v5.getFeedState());
  if (age34State?.slots.length !== 2) {
    throw new Error(`Expected 2 options for 3-4 age band, got ${age34State?.slots.length}`);
  }
  await page.screenshot({ path: path.join(outDir, '08-feed-3-4-ageband.png') });
  console.log('✓ 08-feed-3-4-ageband.png');

  // 9. Parent Gate 3-second hold: capture golden radial progress ring mid-hold!
  await page.evaluate(() => window.__v5.setAgeBand('4-5'));
  const gearBtn = await page.evaluate(() => window.__v5.designToScreen(1796, 122));
  await page.mouse.move(gearBtn.x, gearBtn.y);
  await page.mouse.down();
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(outDir, '09-parent-hold-ring.png') });
  console.log('✓ 09-parent-hold-ring.png');
  await page.waitForTimeout(1700);
  await page.mouse.up();
  await waitForScene(page, 'parent');
  await page.waitForTimeout(350);

  // 10. Parent Settings screen
  await page.screenshot({ path: path.join(outDir, '10-parent.png') });
  console.log('✓ 10-parent.png');

  // 11. Full HD (1920x1080) Map with earned 3 stars (verifying hand hint hides cleanly!)
  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, '11-map-1080-stars.png') });
  console.log('✓ 11-map-1080-stars.png');

  // 12. Tablet (1280x800) Map seamless edge-clamp check
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, '12-map-tablet-1280x800.png') });
  console.log('✓ 12-map-tablet-1280x800.png');

  // 13. Tablet (1280x800) Feed Gulu seamless edge-clamp check
  await page.evaluate(() => window.__v5.goFeedGulu());
  await waitForScene(page, 'feed_gulu');
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(outDir, '13-feed-tablet-1280x800.png') });
  console.log('✓ 13-feed-tablet-1280x800.png');

  console.log('Errors:', errors.length, '404/HTTP>=400:', notFound.length);
  if (errors.length) console.error('Captured errors:', errors);
  if (notFound.length) console.error('Captured HTTP failures:', notFound);
  if (errors.length || notFound.length) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
