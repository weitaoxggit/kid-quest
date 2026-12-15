import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HandFrame } from '../../app/motion/HandTracker';
import { InputRouter } from './InputRouter';
import { QuestGestureCursor } from './QuestGestureCursor';

function mockRect(el: HTMLElement, left: number, top: number, width: number, height: number): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: () => ({}),
  });
}

function makeFrame(overrides: Partial<HandFrame> = {}): HandFrame {
  return {
    present: true,
    palm: { x: 0.5, y: 0.5 },
    pointer: { x: 0.5, y: 0.5 },
    pinch: false,
    pinchRatio: 0.8,
    fist: false,
    open: true,
    velocity: { x: 0, y: 0 },
    scale: 0.16,
    ...overrides,
  };
}

describe('QuestGestureCursor', () => {
  let nowMs = 1000;
  let rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
  let nextRafId = 1;

  beforeEach(() => {
    nowMs = 1000;
    rafQueue = [];
    nextRafId = 1;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 });
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextRafId++;
      rafQueue.push({ id, cb });
      return id;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      rafQueue = rafQueue.filter((q) => q.id !== id);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  const stepRaf = (dtMs = 16) => {
    nowMs += dtMs;
    const batch = rafQueue.splice(0, rafQueue.length);
    for (const item of batch) item.cb(nowMs);
  };

  it('magnetically snaps toward nearby target, triggers hover callback, and clicks after adaptive dwell', () => {
    const host = document.createElement('div');
    const uiRoot = document.createElement('div');
    const bigCard = document.createElement('button');
    bigCard.textContent = '拼音大冒险';
    mockRect(bigCard, 420, 420, 220, 180); // area = 39600 >= 30000 -> 440ms dwell
    const clicked = vi.fn();
    bigCard.addEventListener('click', clicked);
    uiRoot.appendChild(bigCard);
    host.appendChild(uiRoot);
    document.body.appendChild(host);

    const input = new InputRouter({ width: 1000, height: 1000 }, 1.7);
    const onHoverVoice = vi.fn();
    const cursor = new QuestGestureCursor({ host, uiRoot, input, onHoverVoice });

    // Hand palm near edge of bigCard (center=530,510). Feed palm slightly to the left (x=0.45, ergonomic y=0.56)
    input.feedHandFrame(makeFrame({ palm: { x: 0.45, y: 0.56 } }));
    stepRaf(16);

    expect(bigCard.classList.contains('is-gesture-hover')).toBe(true);
    expect(onHoverVoice).toHaveBeenCalledWith(bigCard);
    expect(clicked).not.toHaveBeenCalled();

    // Dwell 340ms for large menu card -> activates fast without mouse click
    stepRaf(180);
    expect(clicked).not.toHaveBeenCalled();
    stepRaf(180);
    expect(clicked).toHaveBeenCalledTimes(1);

    cursor.destroy();
  });

  it('hides global cursor and disables dwell/pinch clicking in scene mode while preserving fist bar', () => {
    const host = document.createElement('div');
    const uiRoot = document.createElement('div');
    const backBtn = document.createElement('button');
    mockRect(backBtn, 460, 460, 120, 80);
    const backClicked = vi.fn();
    backBtn.addEventListener('click', backClicked);
    uiRoot.appendChild(backBtn);
    host.appendChild(uiRoot);
    document.body.appendChild(host);

    const input = new InputRouter({ width: 1000, height: 1000 }, 1.7);
    const cursor = new QuestGestureCursor({ host, uiRoot, input });
    cursor.setMode('scene');

    input.feedHandFrame(makeFrame({ palm: { x: 0.5, y: 0.56 }, pinch: true }));
    stepRaf(700);
    expect(host.querySelector('.quest-gesture-cursor')?.classList.contains('is-visible')).toBe(false);
    expect(backClicked).not.toHaveBeenCalled();

    input.emit('fistProgress', { progress: 0.7 });
    expect(host.querySelector('.quest-fist-bar')?.classList.contains('is-show')).toBe(true);
    cursor.destroy();
  });

  it('suppresses dwell timer while hand is moving fast (>0.5 speed) and triggers on pinchStart within snap radius', () => {
    const host = document.createElement('div');
    const uiRoot = document.createElement('div');
    const btn = document.createElement('button');
    mockRect(btn, 460, 460, 80, 80); // small button -> 760ms dwell
    const clicked = vi.fn();
    btn.addEventListener('click', clicked);
    uiRoot.appendChild(btn);
    host.appendChild(uiRoot);
    document.body.appendChild(host);

    const input = new InputRouter({ width: 1000, height: 1000 }, 1.7);
    const cursor = new QuestGestureCursor({ host, uiRoot, input });

    // Fast movement over button must NOT start dwell or click even over 600ms
    input.feedHandFrame(makeFrame({ palm: { x: 0.5, y: 0.5 }, velocity: { x: 1.2, y: 0 } }));
    stepRaf(300);
    stepRaf(350);
    expect(clicked).not.toHaveBeenCalled();

    // Pinch while near button activates immediately
    input.feedHandFrame(makeFrame({ palm: { x: 0.5, y: 0.5 }, pinch: true, velocity: { x: 0, y: 0 } }));
    expect(clicked).toHaveBeenCalledTimes(1);

    cursor.destroy();
  });

  it('keeps cursor visible across brief 420ms hand loss and hides after >420ms, while updating fist progress bar', () => {
    const host = document.createElement('div');
    const uiRoot = document.createElement('div');
    host.appendChild(uiRoot);
    document.body.appendChild(host);

    const input = new InputRouter({ width: 1000, height: 1000 }, 1.7);
    const cursor = new QuestGestureCursor({ host, uiRoot, input });

    input.feedHandFrame(makeFrame({ palm: { x: 0.5, y: 0.5 } }));
    stepRaf(16);
    const cursorEl = host.querySelector<HTMLElement>('.quest-gesture-cursor')!;
    expect(cursorEl.classList.contains('is-visible')).toBe(true);

    // Hand disappears for 250ms (< 420ms) -> stays visible
    nowMs += 250;
    input.feedHandFrame(makeFrame({ present: false, palm: null, pointer: null }));
    stepRaf(16);
    expect(cursorEl.classList.contains('is-visible')).toBe(true);

    // Hand still absent at +250ms (> 420ms total) -> hides cleanly
    nowMs += 250;
    input.feedHandFrame(makeFrame({ present: false, palm: null, pointer: null }));
    stepRaf(16);
    expect(cursorEl.classList.contains('is-visible')).toBe(false);

    // Fist progress updates visible .quest-fist-bar
    input.emit('fistProgress', { progress: 0.6 });
    const fistBar = host.querySelector<HTMLElement>('.quest-fist-bar')!;
    expect(fistBar.classList.contains('is-show')).toBe(true);
    expect(fistBar.style.getPropertyValue('--p')).toBe('60%');

    input.emit('fistProgress', { progress: 0 });
    expect(fistBar.classList.contains('is-show')).toBe(false);

    cursor.destroy();
  });
});
