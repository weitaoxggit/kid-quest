import { describe, expect, it } from 'vitest';
import { computeLayout, DESIGN_H, DESIGN_W, screenToDesign } from './Layout';
import { createDefaultSave, loadSave, resetSave, SAVE_KEY, writeSave } from './Save';
import { Ease, TweenManager } from './Tween';

describe('v5/core/Tween', () => {
  it('evaluates easing endpoints accurately', () => {
    for (const fn of Object.values(Ease)) {
      expect(fn(0)).toBeCloseTo(0, 4);
      expect(fn(1)).toBeCloseTo(1, 4);
    }
    expect(Ease.outBack(0.6)).toBeGreaterThan(0.95);
  });

  it('interpolates properties over duration and respects delay', async () => {
    const mgr = new TweenManager();
    const obj = { x: 10, y: 100 };
    let done = false;
    const p = mgr.to(obj, { x: 110, y: 200 }, { duration: 200, delay: 50, ease: Ease.linear }).then(() => {
      done = true;
    });

    mgr.step(50); // delay finishes
    expect(obj.x).toBe(10);
    expect(done).toBe(false);

    mgr.step(100); // halfway
    expect(obj.x).toBeCloseTo(60, 2);
    expect(obj.y).toBeCloseTo(150, 2);

    mgr.step(120); // overshoot completes cleanly
    await p;
    expect(obj.x).toBe(110);
    expect(obj.y).toBe(200);
    expect(done).toBe(true);
  });

  it('cancels active tweens for a target without rejecting', async () => {
    const mgr = new TweenManager();
    const obj = { alpha: 1 };
    const p = mgr.to(obj, { alpha: 0 }, { duration: 300, ease: Ease.linear });
    mgr.step(75);
    mgr.step(75);
    expect(obj.alpha).toBeCloseTo(0.5, 4);
    mgr.cancelTarget(obj);
    await p;
    mgr.step(100);
    mgr.step(100);
    expect(obj.alpha).toBeCloseTo(0.5, 4);
  });
});

describe('v5/core/Layout', () => {
  it('computes contain & cover scales for 16:9, 16:10, and ultra-wide screens', () => {
    const hd = computeLayout(1280, 720);
    expect(hd.scale).toBeCloseTo(1280 / DESIGN_W, 5);
    expect(hd.coverScale).toBeCloseTo(hd.scale, 5);
    expect(hd.offsetX).toBeCloseTo(0, 5);
    expect(hd.offsetY).toBeCloseTo(0, 5);

    const tablet = computeLayout(1280, 800);
    expect(tablet.scale).toBeCloseTo(1280 / DESIGN_W, 5);
    expect(tablet.coverScale).toBeCloseTo(800 / DESIGN_H, 5);
    expect(tablet.offsetX).toBeCloseTo(0, 5);
    expect(tablet.offsetY).toBeCloseTo(40, 2);

    const wide = computeLayout(2560, 1080);
    expect(wide.scale).toBeCloseTo(1, 5);
    expect(wide.offsetX).toBeCloseTo(320, 2);
    expect(wide.offsetY).toBeCloseTo(0, 5);

    const pt = screenToDesign(wide.offsetX + 960, 540, wide);
    expect(pt.x).toBeCloseTo(960, 2);
    expect(pt.y).toBeCloseTo(540, 2);
  });
});

describe('v5/core/Save', () => {
  const makeStorage = () => {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
  };

  it('persists and loads valid saves', () => {
    const store = makeStorage();
    const s = createDefaultSave();
    s.ageBand = '5-6';
    s.stickers = ['sticker_star'];
    s.mastery.apple = { box: 2, seen: 3, last: 1000 };
    writeSave(s, store);

    const loaded = loadSave(store);
    expect(loaded.ageBand).toBe('5-6');
    expect(loaded.stickers).toEqual(['sticker_star']);
    expect(loaded.mastery.apple.box).toBe(2);
  });

  it('falls back safely when storage JSON is corrupted or invalid', () => {
    const store = makeStorage();
    store.setItem(SAVE_KEY, '{broken json');
    const loaded = loadSave(store);
    expect(loaded.version).toBe(1);
    expect(loaded.ageBand).toBe('4-5');

    store.setItem(SAVE_KEY, JSON.stringify({ ageBand: '99-100', stickers: 'not-array' }));
    const sanitized = loadSave(store);
    expect(sanitized.ageBand).toBe('4-5');
    expect(sanitized.stickers).toEqual([]);

    resetSave(store);
    expect(store.getItem(SAVE_KEY)).toBeNull();
  });
});
