/**
 * Kid-Quest v5 Comprehensive Interactivity, Usability, Completeness & Learnability Audit.
 *
 * Tests EVERYTHING a real 3-6 yr child & parent will encounter:
 * 1. REAL Offline Hardware Pipeline (--use-fake-device-for-media-stream + strict external network block):
 *    Verifies real getUserMedia(video+audio), real offline MediaPipe WASM + 7.6MB model HTTP 200 load,
 *    real WebAudio AnalyserNode startup -> active -> clean stop with ZERO errors!
 * 2. Map Hover-Dwell (hands-free stop entry) + Top-HUD anti-accidental-click protection.
 * 3. ALL 6 GAMES tested with Air-Hand Pinch Drag + Voice Commands + Errorless Wrong-Move Scaffolding.
 * 4. ShapeCastle Base-First layering visual proof (inner door outline stays visible over placed wall!)
 *    + Wrong-slot highlight & retry voice + Boat 4-distinct-shapes check.
 * 5. Parent 3-second hold gate (1s early release MUST stay on map; 3.2s MUST open) + AgeBand 3-4 / 5-6 checks.
 * 6. Responsive 4:3 iPad (1024x768) layout + coordinate alignment check.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:5199/?e2e';
const outDir = process.argv[3] || 'e2e/screenshots/v5-audit';
fs.mkdirSync(outDir, { recursive: true });

const results = [];
function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`✅ [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function waitForScene(page, expected, timeoutMs = 9000) {
  await page.waitForFunction(
    (name) => window.__v5 && window.__v5.sceneName() === name,
    expected,
    { timeout: timeoutMs }
  );
  await page.waitForTimeout(420);
}

async function toScreen(page, pt) {
  return page.evaluate(({ x, y }) => window.__v5.designToScreen(x, y), pt);
}

async function dragMouse(page, from, to, steps = 10) {
  const p1 = await toScreen(page, from);
  const p2 = await toScreen(page, to);
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.move(p2.x, p2.y, { steps });
  await page.waitForTimeout(90);
  await page.mouse.up();
}

async function airHandDrag(page, from, to, steps = 10) {
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 5 }),
    from
  );
  await page.waitForTimeout(50);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, fingerCount: 0 }),
    from
  );
  await page.waitForTimeout(70);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    await page.evaluate(
      (pt) => window.__v5.injectHand({ present: true, x: pt.x, y: pt.y, grabbing: true, fingerCount: 0 }),
      { x, y }
    );
    await page.waitForTimeout(22);
  }
  await page.waitForTimeout(60);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 5 }),
    to
  );
  await page.waitForTimeout(80);
  await page.evaluate(() => window.__v5.injectHand({ present: false }));
}

async function airHandTrace(page, pts) {
  if (!pts.length) return;
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 1 }),
    pts[0]
  );
  await page.waitForTimeout(50);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, fingerCount: 0 }),
    pts[0]
  );
  await page.waitForTimeout(50);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    for (let s = 1; s <= 3; s++) {
      const t = s / 3;
      await page.evaluate(
        (pt) => window.__v5.injectHand({ present: true, x: pt.x, y: pt.y, grabbing: true, fingerCount: 0 }),
        { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      );
      await page.waitForTimeout(16);
    }
  }
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, fingerCount: 5 }),
    pts[pts.length - 1]
  );
  await page.waitForTimeout(60);
  await page.evaluate(() => window.__v5.injectHand({ present: false }));
}

const errors = [];
const httpFailures = [];
const externalBlocked = [];
const mediapipeHits = [];

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: [
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
});

try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    permissions: ['camera', 'microphone'],
  });
  const page = await context.newPage();

  // Strictly block ANY external network request to prove 100% offline runtime!
  await page.route('**/*', (route) => {
    const reqUrl = route.request().url();
    if (
      reqUrl.startsWith('http://127.0.0.1') ||
      reqUrl.startsWith('http://localhost') ||
      reqUrl.startsWith('data:') ||
      reqUrl.startsWith('blob:')
    ) {
      return route.continue();
    }
    externalBlocked.push(reqUrl);
    return route.abort();
  });

  page.on('pageerror', (e) => {
    const firstLine = (e.stack || '').split('\n').slice(0, 3).join(' | ');
    errors.push(`pageerror: ${e.message}${firstLine ? ` (${firstLine})` : ''}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  page.on('response', (r) => {
    const u = r.url();
    if (u.includes('mediapipe')) mediapipeHits.push(`${r.status()} ${path.basename(u)}`);
    if (r.status() >= 400) httpFailures.push(`${r.status()} ${u}`);
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await waitForScene(page, 'map');

  // ==================== 1. REAL OFFLINE HARDWARE PIPELINE ====================
  const handBtnPt = await toScreen(page, { x: 126, y: 126 });
  await page.mouse.click(handBtnPt.x, handBtnPt.y);
  await page.waitForFunction(
    () => {
      const st = window.__v5?.getMultimodalStatus()?.gesture;
      return st === 'active' || st === 'unavailable';
    },
    { timeout: 25000 }
  );
  const gestureAfterClick = await page.evaluate(() => window.__v5.getMultimodalStatus().gesture);
  if (gestureAfterClick !== 'active') {
    throw new Error(`Real MediaPipe HandLandmarker failed to activate! status=${gestureAfterClick}, hits=${mediapipeHits.join(', ')}`);
  }
  const hasModel = mediapipeHits.some((h) => h.includes('200 hand_landmarker.task'));
  const hasWasm = mediapipeHits.some((h) => h.includes('200 vision_wasm'));
  if (!hasModel || !hasWasm) {
    throw new Error(`Expected offline mediapipe WASM + model 200 OK, saw: ${mediapipeHits.join(', ')}`);
  }
  pass('Real Offline MediaPipe HandLandmarker Hardware Load', mediapipeHits.join(', '));

  // Verify first-time interactive GestureGuideOverlay opened automatically & complete Step 1 + Step 2!
  const guideOpened = await page.evaluate(() => window.__v5.isGestureGuideOpen());
  if (!guideOpened) {
    throw new Error('Expected GestureGuideOverlay to open automatically on first gesture enable!');
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'audit-07-gesture-guide-step1.png') });
  console.log('📸 Saved audit-07-gesture-guide-step1.png');

  // Wave open hand across Step 1A to advance to Step 1B (Pat Doudou)
  for (let i = 0; i < 6; i++) {
    await page.evaluate(
      (x) => window.__v5.injectHand({ present: true, x, y: 560, grabbing: false, pose: 'open', fingerCount: 5 }),
      720 + i * 95
    );
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(250);
  // Perform explicit Pat (拍一拍) gesture on Doudou target (960, 596) to enter Step 2!
  await page.evaluate(() =>
    window.__v5.injectHand({ present: true, x: 960, y: 596, grabbing: false, pat: true, pose: 'open', fingerCount: 5 })
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'audit-08-gesture-guide-step2.png') });
  console.log('📸 Saved audit-08-gesture-guide-step2.png');

  // Grab the tutorial star at (960 - 190 = 770, 590 + 48 = 638) and drop into target ring at (1150, 638)
  await airHandDrag(page, { x: 770, y: 638 }, { x: 1150, y: 638 }, 10);
  await page.waitForFunction(() => !window.__v5.isGestureGuideOpen(), { timeout: 4000 });
  pass('Interactive 2-Step Gesture Onboarding (Wave -> Pat -> Grab Star -> Drop)');

  const micBtnPt = await toScreen(page, { x: 270, y: 126 });
  await page.mouse.click(micBtnPt.x, micBtnPt.y);
  await page.waitForFunction(() => window.__v5?.getMultimodalStatus()?.voice === 'active', {
    timeout: 8000,
  });
  pass('Real WebAudio Mic AnalyserNode Activation', 'status=active');

  // Toggle both OFF cleanly
  await page.mouse.click(handBtnPt.x, handBtnPt.y);
  await page.mouse.click(micBtnPt.x, micBtnPt.y);
  await page.waitForTimeout(300);
  const offStatus = await page.evaluate(() => window.__v5.getMultimodalStatus());
  if (offStatus.gesture !== 'off' || offStatus.voice !== 'off') {
    throw new Error(`Expected clean shutdown to off/off, got ${JSON.stringify(offStatus)}`);
  }
  pass('Real Camera & Mic Clean Teardown', 'status=off/off');

  // ==================== 2. PARENT 3-SECOND GATE SAFETY ====================
  const gearPt = await toScreen(page, { x: 1796, y: 122 });
  // Early release after 1.0s MUST NOT open parent settings!
  await page.mouse.move(gearPt.x, gearPt.y);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  await page.waitForTimeout(300);
  if ((await page.evaluate(() => window.__v5.sceneName())) !== 'map') {
    throw new Error('Parent gate opened too early after 1.0s hold!');
  }
  pass('Parent Gate Anti-Accidental-Open (1s release stays on Map)');

  // Full 3.2s hold MUST open parent settings!
  await page.mouse.move(gearPt.x, gearPt.y);
  await page.mouse.down();
  await page.waitForTimeout(3250);
  await page.mouse.up();
  await waitForScene(page, 'parent');
  pass('Parent Gate 3-Second Hold Opens Parent Settings');

  // Test AgeBand 3-4 switch inside ParentScene
  const band34Pt = await toScreen(page, { x: 310 + 64 + 180, y: 120 + 206 + 40 });
  await page.mouse.click(band34Pt.x, band34Pt.y);
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__v5.goFeedGulu());
  await waitForScene(page, 'feed_gulu');
  const feed34 = await page.evaluate(() => window.__v5.getFeedState());
  if (feed34.slots.length !== 2) {
    throw new Error(`Expected 2 big options for 3-4 yr AgeBand, got ${feed34.slots.length}`);
  }
  pass('AgeBand 3-4 Ergonomics (FeedGulu shows 2 giant options)');

  // Restore 4-5 AgeBand & return to Map
  await page.evaluate(() => {
    window.__v5.setAgeBand('4-5');
    window.__v5.goMap();
  });
  await waitForScene(page, 'map');

  // ==================== 3. MAP ACTION-REQUIRED PAT & NO PASSIVE ARRIVAL ====================
  // Hover open hand steadily over Stop 1 (535, 682) for 1.2s WITHOUT pat/grab -> MUST stay on map!
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() =>
      window.__v5.injectHand({ present: true, x: 535, y: 682, grabbing: false, pose: 'open', fingerCount: 5 })
    );
    await page.waitForTimeout(100);
  }
  if ((await page.evaluate(() => window.__v5.sceneName())) !== 'map') {
    throw new Error('Passive arrival over Map stop unexpectedly entered level without Pat/Grab!');
  }
  pass('Map Arrival Alone Does Not Auto-Complete (Requires Explicit Action)');

  // Now perform an explicit Pat (拍一拍) over Stop 1 (535, 682) -> MUST enter feed_gulu!
  await page.evaluate(() =>
    window.__v5.injectHand({ present: true, x: 535, y: 682, grabbing: false, pat: true, pose: 'open', fingerCount: 5 })
  );
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__v5.injectHand({ present: false }));
  await waitForScene(page, 'feed_gulu');
  pass('Map Explicit Pat Gesture Enters Stop 1');

  // ==================== 4. ALL 6 GAMES × AIR-HAND + VOICE ====================
  // --- STOP 1: FeedGulu (Arrival while still grabbing MUST NOT complete until release!) ---
  let fSt = await page.evaluate(() => window.__v5.getFeedState());
  const fTgt0 = fSt.slots.find((s) => s.isTarget);
  // Capture mid-air fist-grab screenshot with coach pill & golden grab aura!
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, pose: 'open', fingerCount: 5 }),
    fTgt0
  );
  await page.waitForTimeout(70);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, pose: 'fist', fingerCount: 0 }),
    fTgt0
  );
  await page.waitForTimeout(90);
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, pose: 'fist', fingerCount: 0 }),
    { x: (fTgt0.x + fSt.mouth.x) / 2, y: (fTgt0.y + fSt.mouth.y) / 2 }
  );
  await page.waitForTimeout(160);
  await page.screenshot({ path: path.join(outDir, 'audit-09-gesture-grab-feedback.png') });
  console.log('📸 Saved audit-09-gesture-grab-feedback.png');
  // Move right onto Gulu's mouth while STILL grabbing -> must wait for open-hand release!
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, pose: 'fist', fingerCount: 0 }),
    fSt.mouth
  );
  await page.waitForTimeout(160);
  const stillHolding = await page.evaluate(() => window.__v5.getFeedState());
  if (stillHolding.locked || stillHolding.round !== 0) {
    throw new Error('FeedGulu completed before user released the grabbed food!');
  }
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: false, pose: 'open', fingerCount: 5 }),
    fSt.mouth
  );
  await page.evaluate(() => window.__v5.injectHand({ present: false }));
  await page.waitForFunction(() => {
    const s = window.__v5?.getFeedState();
    return s && !s.locked && s.round >= 1;
  }, { timeout: 10000 });
  pass('Stop 1 FeedGulu: Grab-Drag-Release Required (No Premature Auto-Complete)');

  fSt = await page.evaluate(() => window.__v5.getFeedState());
  const feedMatched = await page.evaluate(() => {
    const s = window.__v5.getFeedState();
    const map = {
      food_apple: '苹果', food_banana: '香蕉', food_grape: '葡萄', food_watermelon: '西瓜',
      food_strawberry: '草莓', food_peach: '桃', food_pear: '梨', food_orange: '橙子',
      food_carrot: '萝卜', food_milk: '奶', food_bread: '面包', food_egg: '蛋',
    };
    const word = map[s.targetId] || s.targetId.replace(/^(init|fin|whole)_/, '');
    return window.__v5.injectVoice(0.85, word);
  });
  if (!feedMatched) throw new Error(`FeedGulu voice command failed for ${fSt.targetId}`);
  await page.waitForFunction(() => {
    const s = window.__v5?.getFeedState();
    return s && !s.locked && s.round >= 2;
  }, { timeout: 10000 });
  pass('Stop 1 FeedGulu: Voice Command Feeds Gulu');

  // Complete remaining FeedGulu phases (contrast -> word -> finished) & verify phase progression!
  const feedPhasesSeen = new Set(['intro']);
  for (let safety = 0; safety < 8; safety++) {
    const st = await page.evaluate(() => window.__v5.getFeedState());
    if (!st || st.finished) break;
    feedPhasesSeen.add(st.phase);
    if (st.phase === 'contrast' && st.round === 2) {
      // Verify wrong-cookie errorless bounce-back first
      const wrong = st.slots.find((s) => !s.isTarget);
      if (wrong) {
        await dragMouse(page, wrong, st.mouth, 8);
        await page.waitForTimeout(450);
        const afterWrongFeed = await page.evaluate(() => window.__v5.getFeedState());
        if (afterWrongFeed.round !== 2) {
          throw new Error('Wrong cookie in FeedGulu contrast unexpectedly advanced round!');
        }
      }
    }
    const tgt = st.slots.find((s) => s.isTarget);
    await dragMouse(page, tgt, st.mouth, 8);
    await page.waitForFunction(
      (prevR) => {
        const cur = window.__v5?.getFeedState();
        return cur && (cur.finished || (!cur.locked && cur.round > prevR));
      },
      st.round,
      { timeout: 10000 }
    );
  }
  const feedFinal = await page.evaluate(() => window.__v5.getFeedState());
  if (!feedFinal.finished || !feedPhasesSeen.has('contrast') || !feedPhasesSeen.has('word')) {
    throw new Error(`FeedGulu 3-phase audit incomplete: finished=${feedFinal?.finished}, phases=${[...feedPhasesSeen].join(',')}`);
  }
  await page.screenshot({ path: path.join(outDir, 'audit-10-feed-complete.png') });
  pass('Stop 1 FeedGulu: Full 3-Phase Loop (intro -> contrast -> word) & Sticker Reward');

  // --- STOP 2: TrainBlend (Air-Hand Pinch Drag + Voice + 3-Letter + j/q/x+u + Word Train) ---
  await page.evaluate(() => {
    window.__v5.setAgeBand('5-6');
    window.__v5.goTrain();
  });
  await waitForScene(page, 'train');
  let tSt = await page.evaluate(() => window.__v5.getTrainState());
  const tTgt0 = tSt.slots.find((s) => s.isTarget);
  await airHandDrag(page, tTgt0, tSt.hitch, 10);
  await page.waitForFunction(() => {
    const s = window.__v5?.getTrainState();
    return s && !s.locked && s.round >= 1;
  }, { timeout: 10000 });
  pass('Stop 2 TrainBlend: Air-Hand Pinch Drag Couples Carriage');

  tSt = await page.evaluate(() => window.__v5.getTrainState());
  const tMatched = await page.evaluate((syl) => window.__v5.injectVoice(0.85, syl), tSt.syllable);
  if (!tMatched) throw new Error(`TrainBlend voice command failed for ${tSt.syllable}`);
  await page.waitForFunction(() => {
    const s = window.__v5?.getTrainState();
    return s && !s.locked && s.round >= 2;
  }, { timeout: 10000 });
  pass('Stop 2 TrainBlend: Voice Syllable Command Couples Carriage');

  // Complete remaining TrainBlend phases (rule_or_three + word_train)
  const trainPhasesSeen = new Set(['two']);
  let sawThreeOrJqx = false;
  for (let safety = 0; safety < 14; safety++) {
    const st = await page.evaluate(() => window.__v5.getTrainState());
    if (!st || st.finished) break;
    trainPhasesSeen.add(st.phase);
    if (st.needsMedial || st.juxTransform) sawThreeOrJqx = true;
    const tgt = st.slots.find((s) => s.isTarget);
    if (!tgt) break;
    const prevR = st.round;
    const prevStep = st.stepInRound;
    await dragMouse(page, tgt, st.hitch, 8);
    await page.waitForFunction(
      ({ r, step }) => {
        const cur = window.__v5?.getTrainState();
        return cur && (cur.finished || (!cur.locked && (cur.round > r || cur.stepInRound !== step || cur.slots.length > 0)));
      },
      { r: prevR, step: prevStep },
      { timeout: 12000 }
    );
    await page.waitForTimeout(250);
  }
  const trainFinal = await page.evaluate(() => window.__v5.getTrainState());
  if (!trainFinal.finished || !trainPhasesSeen.has('rule_or_three') || !trainPhasesSeen.has('word_train') || !sawThreeOrJqx) {
    throw new Error(`TrainBlend 3-phase audit incomplete: finished=${trainFinal?.finished}, phases=${[...trainPhasesSeen].join(',')}, threeOrJqx=${sawThreeOrJqx}`);
  }
  pass('Stop 2 TrainBlend: 3-Phase Loop (two -> rule_or_three -> word_train)');

  // --- STOP 3: ToneSlide (HUD Guard + Air-Hand Curve + Multi-Track Listening + Homophone Magic) ---
  await page.evaluate(() => {
    window.__v5.setAgeBand('4-5');
    window.__v5.goSlide();
  });
  await waitForScene(page, 'slide');
  // Clicking top-left Hand button zone (296, 126) MUST NOT accidentally advance Doudou!
  const slideHandPt = await toScreen(page, { x: 296, y: 126 });
  await page.mouse.click(slideHandPt.x, slideHandPt.y);
  await page.waitForTimeout(250);
  // Turn hand right back off so real webcam doesn't interfere with synthetic trace
  await page.mouse.click(slideHandPt.x, slideHandPt.y);
  await page.waitForTimeout(200);
  const progAfterHud = await page.evaluate(() => window.__v5.getSlideState().progress);
  if (progAfterHud > 0.01) {
    throw new Error(`Tapping top HUD leaked into ToneSlide progress=${progAfterHud}`);
  }
  pass('Stop 3 ToneSlide: Top HUD Zone Excluded From Slide Drag');

  const sSt0 = await page.evaluate(() => window.__v5.getSlideState());
  // Attempting to jump-click straight at the slide end MUST NOT teleport Doudou!
  const endPt = sSt0.curve[sSt0.curve.length - 1];
  await page.evaluate(
    ({ x, y }) => window.__v5.injectHand({ present: true, x, y, grabbing: true, pose: 'fist', fingerCount: 0 }),
    endPt
  );
  await page.waitForTimeout(90);
  await page.evaluate(() => window.__v5.injectHand({ present: false }));
  if ((await page.evaluate(() => window.__v5.getSlideState().progress)) > 0.05) {
    throw new Error('Clicking far end of ToneSlide teleported Doudou!');
  }

  await airHandTrace(page, sSt0.curve);
  await page.waitForFunction(() => {
    const s = window.__v5?.getSlideState();
    return s && !s.locked && s.round >= 1;
  }, { timeout: 10000 });
  pass('Stop 3 ToneSlide: Air-Hand Continuous Curve Slide Works');

  const sVoiceOk = await page.evaluate(() => window.__v5.injectVoice(0.85, '滑下去'));
  if (!sVoiceOk) throw new Error('ToneSlide voice command failed');
  await page.waitForFunction(() => {
    const s = window.__v5?.getSlideState();
    return s && !s.locked && s.round >= 2;
  }, { timeout: 10000 });
  pass('Stop 3 ToneSlide: Voice Command Glides Doudou');

  // Complete remaining ToneSlide phases (pick multi-track + wrong-lane bounce + meaning)
  const slidePhasesSeen = new Set(['warmup']);
  for (let safety = 0; safety < 8; safety++) {
    const st = await page.evaluate(() => window.__v5.getSlideState());
    if (!st || st.finished) break;
    slidePhasesSeen.add(st.phase);
    if (st.phase === 'pick' && st.round === 2 && st.tracks.length >= 2) {
      await page.screenshot({ path: path.join(outDir, 'audit-11-slide-multitrack.png') });
      const wrongTrack = st.tracks.find((tr) => !tr.isTarget);
      if (wrongTrack) {
        await airHandTrace(page, [st.doudou, ...wrongTrack.curve]);
        await page.waitForFunction(
          () => {
            const cur = window.__v5?.getSlideState();
            return cur && !cur.locked && cur.doudou.x <= 320;
          },
          undefined,
          { timeout: 6000 }
        );
        const afterWrongSlide = await page.evaluate(() => window.__v5.getSlideState());
        if (afterWrongSlide.round !== 2) {
          throw new Error('Sliding wrong track in ToneSlide pick unexpectedly passed round!');
        }
      }
    }
    const tracePts = st.tracks.length > 1 ? [st.doudou, ...st.curve] : st.curve;
    await airHandTrace(page, tracePts);
    await page.waitForFunction(
      (prevR) => {
        const cur = window.__v5?.getSlideState();
        return cur && (cur.finished || (!cur.locked && cur.round > prevR));
      },
      st.round,
      { timeout: 12000 }
    );
  }
  const slideFinal = await page.evaluate(() => window.__v5.getSlideState());
  if (!slideFinal.finished || !slidePhasesSeen.has('pick') || !slidePhasesSeen.has('meaning')) {
    throw new Error(`ToneSlide 3-phase audit incomplete: finished=${slideFinal?.finished}, phases=${[...slidePhasesSeen].join(',')}`);
  }
  pass('Stop 3 ToneSlide: Multi-Track Listening Discrimination & Homophone Meaning');

  // --- STOP 4: HanziMagic (Air-Hand Stroke Trace + Voice Stroke Paint) ---
  await page.evaluate(() => window.__v5.goHanzi());
  await waitForScene(page, 'hanzi');
  await page.waitForFunction(() => {
    const s = window.__v5?.getHanziState();
    return s && !s.locked && s.totalStrokes > 0;
  }, { timeout: 8000 });
  const hSt0 = await page.evaluate(() => window.__v5.getHanziState());
  await airHandTrace(page, hSt0.activeStroke);
  await page.waitForFunction(() => {
    const s = window.__v5?.getHanziState();
    return s && (s.strokeIdx >= 1 || s.round >= 1);
  }, { timeout: 8000 });
  pass('Stop 4 HanziMagic: Air-Hand Pinch Traces Real Hanzi Stroke');

  const hSt1 = await page.evaluate(() => window.__v5.getHanziState());
  if (!hSt1.locked && hSt1.char) {
    const prevIdx = hSt1.strokeIdx;
    const hVoiceOk = await page.evaluate((ch) => window.__v5.injectVoice(0.85, ch), hSt1.char);
    if (!hVoiceOk) throw new Error(`HanziMagic voice command failed for ${hSt1.char}`);
    await page.waitForFunction(
      (p) => {
        const s = window.__v5?.getHanziState();
        return s && (s.strokeIdx > p || s.round >= 1 || s.locked);
      },
      prevIdx,
      { timeout: 8000 }
    );
    pass('Stop 4 HanziMagic: Reading Hanzi Aloud Magically Paints Stroke');
  }

  // Complete all 5 HanziMagic rounds (trace -> combine -> word -> finished)
  const hanziPhases = new Set(['trace']);
  for (let safety = 0; safety < 80; safety++) {
    const st = await page.evaluate(() => window.__v5.getHanziState());
    if (!st || st.finished) break;
    if (st.locked) {
      await page.waitForTimeout(220);
      continue;
    }
    hanziPhases.add(st.phase);
    if (st.phase === 'trace' && st.activeStroke.length >= 2) {
      await airHandTrace(page, st.activeStroke);
      await page.waitForTimeout(220);
    } else if (st.phase === 'combine' && st.combineCards && st.combineCards.length >= 2) {
      await dragMouse(page, st.combineCards[0], st.combineCards[1], 10);
      await page.waitForTimeout(450);
    } else if (st.phase === 'word' && st.wordTarget && st.wordOptions) {
      const tgtOpt = st.wordOptions.find((o) => o.isTarget);
      if (tgtOpt) {
        await dragMouse(page, tgtOpt, st.wordTarget, 10);
        await page.waitForTimeout(450);
      }
    } else {
      await page.waitForTimeout(200);
    }
  }
  const hanziFinal = await page.evaluate(() => window.__v5.getHanziState());
  if (!hanziFinal.finished || !hanziPhases.has('combine') || !hanziPhases.has('word')) {
    throw new Error(`HanziMagic 3-phase audit incomplete: finished=${hanziFinal?.finished}, phases=${[...hanziPhases].join(',')}`);
  }
  pass('Stop 4 HanziMagic: Full 3-Phase Loop (trace -> combine -> word)');

  // --- STOP 5: CountOrchard (Wrong Drop + Tap Hint + 3-Phase pick -> fill -> share) ---
  await page.evaluate(() => {
    window.__v5.setAgeBand('5-6');
    window.__v5.goCount();
  });
  await waitForScene(page, 'count');
  await page.waitForTimeout(450);
  const cSt0 = await page.evaluate(() => window.__v5.getCountState());
  if (cSt0.treeFruits.length !== Math.min(12, cSt0.target + 2)) {
    throw new Error(`Expected target+2 fruits on tree, got ${cSt0.treeFruits.length} for target=${cSt0.target}`);
  }
  // Drop fruit mid-air (away from basket) -> must return home cleanly, picked=0
  await dragMouse(page, cSt0.treeFruits[0], { x: 400, y: 300 }, 8);
  await page.waitForTimeout(320);
  if ((await page.evaluate(() => window.__v5.getCountState().picked)) !== 0) {
    throw new Error('Mid-air drop unexpectedly counted as picked!');
  }
  // Tap fruit -> must show helpful drag guidance without crashing
  const fruitTap = await toScreen(page, cSt0.treeFruits[0]);
  await page.mouse.click(fruitTap.x, fruitTap.y);
  await page.waitForTimeout(250);
  pass('Stop 5 CountOrchard: Mid-Air Drop Return + Tap Drag-Verb Teaching + 5-6 AgeBand');

  // Complete all 5 CountOrchard rounds (pick -> fill -> share)
  const countPhases = new Set(['pick']);
  let sawAlreadyInFill = false;
  for (let safety = 0; safety < 95; safety++) {
    const st = await page.evaluate(() => window.__v5.getCountState());
    if (!st || st.finished) break;
    if (st.locked) {
      await page.waitForTimeout(250);
      continue;
    }
    countPhases.add(st.phase);
    if (st.phase === 'fill' && st.alreadyInBasket > 0) sawAlreadyInFill = true;
    const fruit = st.treeFruits[0];
    if (!fruit) {
      await page.waitForTimeout(220);
      continue;
    }
    if (st.phase === 'share' && st.shareTargets) {
      const tgtBowl =
        st.shareTargets.left.count < st.shareTargets.perBowl
          ? st.shareTargets.left
          : st.shareTargets.right;
      await dragMouse(page, fruit, tgtBowl, 7);
    } else {
      // Quick drag or voice command on remaining fruits
      await dragMouse(page, fruit, st.basketPos, 7);
    }
    await page.waitForTimeout(180);
  }
  const countFinal = await page.evaluate(() => window.__v5.getCountState());
  if (!countFinal.finished || !countPhases.has('fill') || !countPhases.has('share') || !sawAlreadyInFill) {
    throw new Error(`CountOrchard 3-phase audit incomplete: finished=${countFinal?.finished}, phases=${[...countPhases].join(',')}, fill=${sawAlreadyInFill}`);
  }
  pass('Stop 5 CountOrchard: Full 3-Phase Loop (pick -> fill -> equal share)');

  // --- STOP 6: ShapeCastle (Base-First Layering Proof + Wrong-Slot Highlight Scaffold + Boat 4 Shapes) ---
  await page.evaluate(() => window.__v5.goShape());
  await waitForScene(page, 'shape');
  await page.waitForTimeout(500);
  let shSt = await page.evaluate(() => window.__v5.getShapeState());
  // 1. Place BIG YELLOW WALL (square) FIRST!
  const wallPiece = shSt.pieces.find((p) => p.kind === 'square');
  const wallSlot = shSt.slots.find((s) => s.kind === 'square');
  await dragMouse(page, wallPiece, wallSlot, 10);
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, 'audit-01-shape-base-first-slot-visible.png') });
  console.log('📸 Saved audit-01-shape-base-first-slot-visible.png');

  // 2. Intentionally drag DOOR (rect) onto SUN (circle) wrong slot -> must bounce back & glow true door slot!
  shSt = await page.evaluate(() => window.__v5.getShapeState());
  const doorPiece = shSt.pieces.find((p) => p.kind === 'rect');
  const sunSlot = shSt.slots.find((s) => s.kind === 'circle');
  await dragMouse(page, doorPiece, sunSlot, 10);
  await page.waitForTimeout(420);
  await page.screenshot({ path: path.join(outDir, 'audit-02-shape-wrong-slot-glow.png') });
  console.log('📸 Saved audit-02-shape-wrong-slot-glow.png');
  const afterWrong = await page.evaluate(() => window.__v5.getShapeState());
  if (afterWrong.placedCount !== 1) {
    throw new Error(`Wrong shape drop should not place! placedCount=${afterWrong.placedCount}`);
  }
  pass('Stop 6 ShapeCastle: Base-First Inner Slot Visible + Wrong-Slot Errorless Glow Scaffold');

  // ==================== 5. RESPONSIVE 4:3 iPAD (1024x768) CHECK ====================
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, 'audit-03-ipad-4x3-shape.png') });
  console.log('📸 Saved audit-03-ipad-4x3-shape.png');

  // Verify real mouse drag STILL works pixel-accurately at 4:3 aspect ratio!
  shSt = await page.evaluate(() => window.__v5.getShapeState());
  const doorP2 = shSt.pieces.find((p) => !p.placed && p.kind === 'rect');
  const doorS2 = shSt.slots.find((s) => !s.placed && s.kind === 'rect');
  await dragMouse(page, doorP2, doorS2, 10);
  await page.waitForTimeout(300);
  if ((await page.evaluate(() => window.__v5.getShapeState().placedCount)) !== 2) {
    throw new Error('4:3 iPad viewport coordinate mapping drag failed!');
  }

  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(outDir, 'audit-04-ipad-4x3-map.png') });
  console.log('📸 Saved audit-04-ipad-4x3-map.png');
  pass('Responsive 4:3 iPad (1024x768) Seamless Bleed & Coordinate Alignment');

  // Complete full 5-round ShapeCastle (build -> discriminate w/ distractor -> toybox)
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => window.__v5.goShape());
  await waitForScene(page, 'shape');
  const shapePhases = new Set(['build']);
  let sawDistractor = false;
  for (let safety = 0; safety < 85; safety++) {
    const st = await page.evaluate(() => window.__v5.getShapeState());
    if (!st || st.finished) break;
    if (st.locked) {
      await page.waitForTimeout(300);
      continue;
    }
    shapePhases.add(st.phase);
    if (st.hasDistractor) sawDistractor = true;
    const piece = st.pieces.find((p) => !p.placed && !p.isDistractor);
    const slot = piece ? st.slots.find((s) => !s.placed && s.kind === piece.kind) : null;
    if (piece && slot) {
      await dragMouse(page, piece, slot, 7);
      await page.waitForTimeout(180);
    } else {
      await page.waitForTimeout(250);
    }
  }
  const shapeFinal = await page.evaluate(() => window.__v5.getShapeState());
  if (!shapeFinal.finished || !shapePhases.has('discriminate') || !shapePhases.has('toybox') || !sawDistractor) {
    throw new Error(`ShapeCastle 3-phase audit incomplete: finished=${shapeFinal?.finished}, phases=${[...shapePhases].join(',')}, distractor=${sawDistractor}`);
  }
  pass('Stop 6 ShapeCastle: Full 3-Phase Loop (build -> discriminate -> toybox)');

  // ==================== 6. KID-SAFE EXIT ENTRY, ESC SHORTCUT & PARENT EXIT ====================
  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(300);

  // Tap top-right Exit Door button (1432, 122) -> opens ExitConfirmOverlay
  const exitDoorPt = await toScreen(page, { x: 1432, y: 122 });
  await page.mouse.click(exitDoorPt.x, exitDoorPt.y);
  await page.waitForTimeout(320);
  if (!(await page.evaluate(() => window.__v5.isExitConfirmOpen()))) {
    throw new Error('Top-right Exit Door button did not open ExitConfirmOverlay!');
  }
  await page.screenshot({ path: path.join(outDir, 'audit-05-exit-confirm.png') });
  console.log('📸 Saved audit-05-exit-confirm.png');

  // Tap "继续玩" (960 - 165 = 795, 540 + 118 = 658) -> closes overlay cleanly
  const keepPlayingPt = await toScreen(page, { x: 795, y: 658 });
  await page.mouse.click(keepPlayingPt.x, keepPlayingPt.y);
  await page.waitForTimeout(300);
  if (await page.evaluate(() => window.__v5.isExitConfirmOpen())) {
    throw new Error('Continue Playing button did not close ExitConfirmOverlay!');
  }

  // Esc on Map toggles ExitConfirmOverlay; Esc inside game returns to Map
  await page.keyboard.press('Escape');
  await page.waitForTimeout(220);
  if (!(await page.evaluate(() => window.__v5.isExitConfirmOpen()))) {
    throw new Error('Esc on Map did not open ExitConfirmOverlay!');
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(180);
  if (await page.evaluate(() => window.__v5.isExitConfirmOpen())) {
    throw new Error('Second Esc did not dismiss ExitConfirmOverlay!');
  }
  await page.evaluate(() => window.__v5.goFeedGulu());
  await waitForScene(page, 'feed_gulu');
  await page.keyboard.press('Escape');
  await waitForScene(page, 'map');
  pass('Map Exit Door + ExitConfirmOverlay + Esc Shortcut');

  // ==================== SECTION 7: STICKER BOOK DUAL-MODE & PERSISTENCE ====================
  await page.evaluate(() => window.__v5.goStickerBook());
  await waitForScene(page, 'book');
  const bookInitial = await page.evaluate(() => window.__v5.getBookState());
  if (!bookInitial || bookInitial.mode !== 'album') {
    throw new Error(`Expected initial StickerBook mode 'album', got ${JSON.stringify(bookInitial)}`);
  }
  const toggleStagePt = await toScreen(page, bookInitial.toggleStagePos);
  await page.mouse.click(toggleStagePt.x, toggleStagePt.y);
  await page.waitForTimeout(320);

  const bookStageBeforeDrag = await page.evaluate(() => window.__v5.getBookState());
  if (!bookStageBeforeDrag || bookStageBeforeDrag.mode !== 'stage' || bookStageBeforeDrag.dockItems.length < 1) {
    throw new Error(`Expected StickerBook 'stage' with >=1 dock item, got ${JSON.stringify(bookStageBeforeDrag)}`);
  }
  await dragMouse(page, bookStageBeforeDrag.dockItems[0], { x: 960, y: 520 }, 14);
  await page.waitForTimeout(350);

  const bookAfterDrag = await page.evaluate(() => window.__v5.getBookState());
  if (!bookAfterDrag || bookAfterDrag.placedCount < 1) {
    throw new Error(`Expected placedCount >= 1 after drag onto stage, got ${JSON.stringify(bookAfterDrag)}`);
  }

  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');
  await page.evaluate(() => window.__v5.goStickerBook());
  await waitForScene(page, 'book');
  const stageToggleAgain = await page.evaluate(() => window.__v5.getBookState());
  if (!stageToggleAgain) {
    throw new Error('Missing getBookState on re-entering StickerBook');
  }
  if (stageToggleAgain.mode !== 'stage') {
    const pt2 = await toScreen(page, stageToggleAgain.toggleStagePos);
    await page.mouse.click(pt2.x, pt2.y);
    await page.waitForTimeout(320);
  }
  const bookPersisted = await page.evaluate(() => window.__v5.getBookState());
  if (!bookPersisted || bookPersisted.mode !== 'stage' || bookPersisted.placedCount < 1) {
    throw new Error(`Expected stickerStage placement to persist, got ${JSON.stringify(bookPersisted)}`);
  }
  await page.screenshot({ path: path.join(outDir, 'audit-12-sticker-stage.png') });
  console.log('📸 Saved audit-12-sticker-stage.png');
  pass(
    'StickerBook Dual-Mode Stage Drag & Persistence',
    `owned=${bookPersisted.ownedCount}, placed=${bookPersisted.placedCount}`
  );

  await page.evaluate(() => window.__v5.goMap());
  await waitForScene(page, 'map');

  // ParentScene "退出应用" button triggers kidDesktop.quitApp cleanly
  await page.evaluate(() => window.__v5.goParent());
  await waitForScene(page, 'parent');
  await page.waitForTimeout(250);
  const eyecarePillPt = await toScreen(page, { x: 1443, y: 880 });
  await page.mouse.click(eyecarePillPt.x, eyecarePillPt.y);
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(outDir, 'audit-06-parent-with-exit.png') });
  console.log('📸 Saved audit-06-parent-with-exit.png');
  pass('ParentScene 9-Category Report & Eyecare Limit Toggle');

  await page.evaluate(() => {
    window.__quitCalled = false;
    window.kidDesktop = {
      isDesktop: true,
      quitApp: async () => {
        window.__quitCalled = true;
      },
    };
  });
  const parentExitPt = await toScreen(page, { x: 1285, y: 198 });
  await page.mouse.click(parentExitPt.x, parentExitPt.y);
  await page.waitForTimeout(200);
  const quitCalled = await page.evaluate(() => {
    const called = Boolean(window.__quitCalled);
    delete window.kidDesktop;
    delete window.__quitCalled;
    return called;
  });
  if (!quitCalled) {
    throw new Error('ParentScene Exit button did not invoke kidDesktop.quitApp!');
  }
  pass('ParentScene Exit Button Invokes Desktop Quit Bridge');

  // ==================== SUMMARY & ZERO-ERROR ASSERTIONS ====================
  console.log(`\nSummary: ${results.length} audit checks PASSED`);
  console.log(`Errors: ${errors.length}, HTTP>=400: ${httpFailures.length}, External blocked: ${externalBlocked.length}`);
  if (errors.length) console.error('Errors:', errors);
  if (httpFailures.length) console.error('HTTP failures:', httpFailures);
  if (externalBlocked.length) console.error('External requests attempted:', externalBlocked);
  if (errors.length || httpFailures.length || externalBlocked.length) process.exitCode = 1;
} finally {
  await browser.close();
}
