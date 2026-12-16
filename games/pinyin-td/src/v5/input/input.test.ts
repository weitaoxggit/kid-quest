import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCountRounds } from '../content/countItems';
import { FEED_ITEMS } from '../content/feedItems';
import { HANZI_ITEMS } from '../content/hanziItems';
import { isShapeMatch, SHAPE_CREATIONS } from '../content/shapeItems';
import { TONE_ITEMS } from '../content/toneItems';
import { TRAIN_ITEMS } from '../content/trainItems';
import {
  applyComfortMap,
  classifyHandPose,
  countRaisedFingers,
  detectGrabState,
  expandVoiceAliases,
  FingerHoldTracker,
  matchSpokenText,
  OneEuroFilter,
  PatDetector,
  type Landmark3D,
} from './GestureMath';

/** Synthesize a clean 21-point open or curled hand for deterministic unit testing. */
function makeHand(opts: {
  raised: [boolean, boolean, boolean, boolean, boolean]; // [thumb, index, middle, ring, pinky]
  pinch?: boolean;
}): Landmark3D[] {
  const lms: Landmark3D[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  // Wrist at bottom (0.5, 0.72), middle MCP (palm) at (0.5, 0.52) -> palmSize = 0.20
  lms[0] = { x: 0.5, y: 0.72, z: 0 };
  lms[5] = { x: 0.44, y: 0.52, z: 0 };
  lms[9] = { x: 0.5, y: 0.52, z: 0 };
  lms[13] = { x: 0.55, y: 0.53, z: 0 };
  lms[17] = { x: 0.6, y: 0.55, z: 0 };

  // Thumb
  lms[2] = { x: 0.42, y: 0.64, z: 0 };
  lms[3] = { x: 0.39, y: 0.59, z: 0 };
  lms[4] = opts.raised[0]
    ? { x: 0.31, y: 0.52, z: 0 } // widely spread thumb
    : { x: 0.45, y: 0.56, z: 0 }; // tucked near index MCP

  const fingerBaseX = [0.44, 0.5, 0.55, 0.6];
  const ids: Array<[number, number, number]> = [
    [6, 7, 8],
    [10, 11, 12],
    [14, 15, 16],
    [18, 19, 20],
  ];
  for (let i = 0; i < 4; i++) {
    const [pip, dip, tip] = ids[i]!;
    const bx = fingerBaseX[i]!;
    if (opts.raised[i + 1]) {
      lms[pip] = { x: bx, y: 0.42, z: 0 };
      lms[dip] = { x: bx, y: 0.35, z: 0 };
      lms[tip] = { x: bx, y: 0.28, z: 0 };
    } else {
      lms[pip] = { x: bx, y: 0.47, z: 0 };
      lms[dip] = { x: bx, y: 0.52, z: 0 };
      lms[tip] = { x: bx, y: 0.55, z: 0 }; // curled into palm
    }
  }

  if (opts.pinch) {
    lms[4] = { x: 0.43, y: 0.44, z: 0 };
    lms[8] = { x: 0.44, y: 0.45, z: 0 };
  }
  return lms;
}

describe('v5 GestureMath & Voice Matching', () => {
  it('OneEuroFilter dampens tiny jitter while tracking rapid movement', () => {
    const f = new OneEuroFilter(1.6, 12.0, 1.2);
    const y0 = f.filter(0.5, 0);
    expect(y0).toBeCloseTo(0.5, 4);
    // Realistic 4px hand tremor (0.002 normalized in 16ms) should be strongly dampened (< 35%)
    const y1 = f.filter(0.502, 0.016);
    expect(Math.abs(y1 - 0.5)).toBeLessThan(0.0008);
    // Big deliberate jump tracks quickly
    let cur = y1;
    for (let i = 2; i <= 8; i++) {
      cur = f.filter(0.9, i * 0.016);
    }
    expect(cur).toBeGreaterThan(0.84);
  });

  it('applyComfortMap maps natural chest center (0.5, 0.55) to screen center (0.5, 0.5)', () => {
    const center = applyComfortMap(0.5, 0.55);
    expect(center.x).toBeCloseTo(0.5, 4);
    expect(center.y).toBeCloseTo(0.5, 4);
    expect(applyComfortMap(0.0, 0.0)).toEqual({ x: 0, y: 0 });
    expect(applyComfortMap(1.0, 1.0)).toEqual({ x: 1, y: 1 });
  });

  it('countRaisedFingers accurately counts 0 through 5 fingers', () => {
    expect(countRaisedFingers(makeHand({ raised: [false, false, false, false, false] }))).toBe(0);
    expect(countRaisedFingers(makeHand({ raised: [false, true, false, false, false] }))).toBe(1);
    expect(countRaisedFingers(makeHand({ raised: [false, true, true, false, false] }))).toBe(2);
    expect(countRaisedFingers(makeHand({ raised: [false, true, true, true, false] }))).toBe(3);
    expect(countRaisedFingers(makeHand({ raised: [false, true, true, true, true] }))).toBe(4);
    expect(countRaisedFingers(makeHand({ raised: [true, true, true, true, true] }))).toBe(5);
  });

  it('detectGrabState triggers on pinch or full fist, NEVER on 1-3 finger pointing or tilted open hand', () => {
    const open = makeHand({ raised: [true, true, true, true, true] });
    const point1 = makeHand({ raised: [false, true, false, false, false] });
    const point2 = makeHand({ raised: [false, true, true, false, false] });
    const point3 = makeHand({ raised: [false, true, true, true, false] });
    const fist = makeHand({ raised: [false, false, false, false, false] });
    const pinch = makeHand({ raised: [false, false, true, true, true], pinch: true });

    // Simulated open hand tilted ~45 deg toward webcam (y foreshortened, z extending toward camera)
    const tiltedOpen = makeHand({ raised: [true, true, true, true, true] }).map((p, idx) => {
      if (idx === 0) return p;
      const dy = p.y - 0.72;
      return { x: p.x, y: 0.72 + dy * 0.55, z: dy * 0.85 };
    });

    expect(detectGrabState(open, false)).toBe(false);
    expect(detectGrabState(point1, false)).toBe(false);
    expect(detectGrabState(point2, false)).toBe(false);
    expect(detectGrabState(point3, false)).toBe(false);
    expect(detectGrabState(tiltedOpen, false)).toBe(false);

    expect(detectGrabState(fist, false)).toBe(true);
    expect(detectGrabState(pinch, false)).toBe(true);

    expect(detectGrabState(open, true)).toBe(false);
    expect(detectGrabState(point2, true)).toBe(false);
    expect(detectGrabState(point3, true)).toBe(false);
    expect(detectGrabState(fist, true)).toBe(true);
    expect(detectGrabState(pinch, true)).toBe(true);
  });

  it('classifyHandPose distinguishes open, point, pinch, and fist poses', () => {
    expect(classifyHandPose(makeHand({ raised: [true, true, true, true, true] }), false)).toBe('open');
    expect(classifyHandPose(makeHand({ raised: [false, true, false, false, false] }), false)).toBe('point');
    expect(classifyHandPose(makeHand({ raised: [false, false, true, true, true], pinch: true }), true)).toBe('pinch');
    expect(classifyHandPose(makeHand({ raised: [false, false, false, false, false] }), true)).toBe('fist');
  });

  it('PatDetector fires once on brisk forward palm push and ignores stationary/grabbing/lateral motion', () => {
    const det = new PatDetector();
    const scaleHand = (s: number) =>
      makeHand({ raised: [true, true, true, true, true] }).map((p) => ({
        x: 0.5 + (p.x - 0.5) * s,
        y: 0.55 + (p.y - 0.55) * s,
        z: 0,
      }));

    // Stationary hand -> never fires pat
    expect(det.update(scaleHand(1.0), false, 960, 540, 100)).toBe(false);
    expect(det.update(scaleHand(1.0), false, 960, 540, 220)).toBe(false);
    expect(det.update(scaleHand(1.0), false, 960, 540, 1500)).toBe(false);

    // Lateral sweep at steady size -> never fires pat
    expect(det.update(scaleHand(1.0), false, 1300, 540, 1580)).toBe(false);

    // Brisk forward push (+24% palm expansion in ~140ms while aimed) -> fires pat!
    expect(det.update(scaleHand(1.0), false, 600, 600, 2000)).toBe(false);
    expect(det.update(scaleHand(1.12), false, 608, 605, 2070)).toBe(false);
    expect(det.update(scaleHand(1.25), false, 615, 610, 2140)).toBe(true);

    // Held forward / cooldown -> does NOT double-fire
    expect(det.update(scaleHand(1.28), false, 615, 610, 2210)).toBe(false);

    // While grabbing -> never triggers pat
    expect(det.update(scaleHand(1.6), true, 615, 610, 3200)).toBe(false);
  });

  it('FingerHoldTracker confirms exactly once after holdMs and resets on change', () => {
    const tracker = new FingerHoldTracker(300);
    expect(tracker.update(3, 100)).toEqual({ count: 3, progress: 0, confirmed: false });
    expect(tracker.update(3, 250)).toEqual({ count: 3, progress: 0.5, confirmed: false });
    expect(tracker.update(3, 400)).toEqual({ count: 3, progress: 1, confirmed: true });
    // Holding longer does not spam duplicate confirmations
    expect(tracker.update(3, 550)).toEqual({ count: 3, progress: 1, confirmed: false });
    // Changing to 2 restarts timer
    expect(tracker.update(2, 600)).toEqual({ count: 2, progress: 0, confirmed: false });
    expect(tracker.update(2, 900)).toEqual({ count: 2, progress: 1, confirmed: true });
  });

  it('matchSpokenText matches Chinese numbers, digits, shapes, and prefers longer aliases', () => {
    const numCandidates = [
      { token: '2', aliases: ['二', '2', '两'] },
      { token: '3', aliases: ['三', '3'] },
      { token: '10', aliases: ['十', '10'] },
    ];
    expect(matchSpokenText('我要两个！', numCandidates)).toBe('2');
    expect(matchSpokenText('3个苹果', numCandidates)).toBe('3');
    expect(matchSpokenText('10', numCandidates)).toBe('10');

    const shapeCandidates = [
      { token: 'square', aliases: ['正方形', '方块', '方形'] },
      { token: 'rect', aliases: ['长方形', '长条'] },
      { token: 'triangle', aliases: ['三角形', '三角'] },
    ];
    expect(matchSpokenText('这是一个长方形！', shapeCandidates)).toBe('rect');
    expect(matchSpokenText('三角形', shapeCandidates)).toBe('triangle');
    expect(matchSpokenText('完全无关的话', shapeCandidates)).toBeNull();

    // Real toddler Chinese short forms & zh-CN ASR homophones
    const foodCands = [
      { token: 'food_pear', aliases: expandVoiceAliases('food_pear', ['梨子']) },
      { token: 'food_orange', aliases: expandVoiceAliases('food_orange', ['橘子']) },
      { token: 'init_b', aliases: expandVoiceAliases('init_b', ['b']) },
    ];
    expect(matchSpokenText('梨', foodCands)).toBe('food_pear');
    expect(matchSpokenText('橙子', foodCands)).toBe('food_orange');
    expect(matchSpokenText('波', foodCands)).toBe('init_b');
  });

  it('isShapeMatch matches identical shapes and rejects mismatches across all 9 creations', () => {
    expect(isShapeMatch('triangle', 'triangle')).toBe(true);
    expect(isShapeMatch('circle', 'square')).toBe(false);
    expect(isShapeMatch('rect', 'square')).toBe(false);
    expect(SHAPE_CREATIONS).toHaveLength(9);
    for (const c of SHAPE_CREATIONS) {
      expect(c.slots.length).toBe(4);
    }
  });

  it('buildCountRounds respects toddler AgeBand ranges (3-4 <= 5, 4-5 <= 7, 5-6 <= 10)', () => {
    const r34 = buildCountRounds('3-4');
    const r45 = buildCountRounds('4-5');
    const r56 = buildCountRounds('5-6');
    expect(r34).toHaveLength(5);
    expect(r34.every((r) => r.target >= 1 && r.target <= 5)).toBe(true);
    expect(r45.every((r) => r.target >= 2 && r.target <= 7)).toBe(true);
    expect(r56.every((r) => r.target >= 3 && r.target <= 10)).toBe(true);
  });

  it('every curriculum audio MP3 exists on disk (>2KB), uses native Mandarin tones, and matches train tones', () => {
    const audioRoot = path.resolve(__dirname, '../../../public/audio');
    const allPaths = new Set<string>();

    for (const f of FEED_ITEMS) {
      allPaths.add(f.promptAudio);
      allPaths.add(f.sayAudio);
    }
    for (const t of TRAIN_ITEMS) {
      allPaths.add(t.initialAudio);
      allPaths.add(t.finalAudio);
      allPaths.add(t.syllableAudio);
      // Verify tone-matched blending: finalAudio & syllableAudio must share identical tone digit (1..4)!
      const finTone = t.finalAudio.match(/([1-4])\.mp3$/)?.[1];
      const sylTone = t.syllableAudio.match(/([1-4])\.mp3$/)?.[1];
      expect(finTone).toBeDefined();
      expect(finTone).toBe(sylTone);
    }
    for (const tn of TONE_ITEMS) {
      // Strictly native human phonics recordings, NEVER broken TTS vowels!
      expect(tn.audioPath.startsWith('phonics/py_')).toBe(true);
      allPaths.add(tn.audioPath);
      allPaths.add(tn.rhymeAudio);
    }
    for (const hz of HANZI_ITEMS) {
      allPaths.add(hz.sayAudio);
      allPaths.add(hz.magicAudio);
    }

    for (const rel of allPaths) {
      const full = path.join(audioRoot, rel);
      expect(fs.existsSync(full), `Missing audio: ${rel}`).toBe(true);
      expect(fs.statSync(full).size, `Audio too small: ${rel}`).toBeGreaterThan(2000);
    }
  });
});
