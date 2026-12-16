import HanziWriter, { type CharacterJson } from 'hanzi-writer';
import { getItemsForAge, resolveTokenAudioId } from '../core/CurriculumRegistry';
import { AGE_PROFILES } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { alignStrokeDirection, type Point2D } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';

const BOARD_SIZE = 320;
const BOARD_PADDING = 16;
const BOARD_INNER = BOARD_SIZE - BOARD_PADDING * 2; // 288
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Check whether a user trace stroke matches a mapped Hanzi stroke median within child-friendly tolerance. */
export function matchHanziTraceStroke(
  userPts: ReadonlyArray<Point2D>,
  median: ReadonlyArray<[number, number]>
): boolean {
  if (median.length < 2) return false;
  const start = { x: median[0]![0], y: median[0]![1] };
  const end = { x: median[median.length - 1]![0], y: median[median.length - 1]![1] };
  return alignStrokeDirection(userPts, start, end, 72);
}

/** Map MakeMeAHanzi 0..1024 (inverted Y=900..-124) coordinates into the 320x320 board with 16px padding. */
function mapMedianToBoard(mx: number, my: number): [number, number] {
  return [
    BOARD_PADDING + (mx / 1024) * BOARD_INNER,
    BOARD_PADDING + ((900 - my) / 1024) * BOARD_INNER,
  ];
}

function isValidCharacterJson(data: unknown): data is CharacterJson {
  if (!data || typeof data !== 'object') return false;
  const record = data as Partial<CharacterJson>;
  return Array.isArray(record.strokes) && Array.isArray(record.medians);
}

/**
 * Mount Scene 3: Hanzi Pictograph Morph & 1:1 Air-Trace House:
 * - Speaks the Hanzi immediately alongside pictograph-to-character association visual.
 * - Uses 1:1 local centered workspace mapping for fingertip air-tracing with entry settle.
 * - Persists completed air-trace strokes visually onto [data-ink-svg].
 */
export function mountHanziMagic(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let activeRound = 0;
  let destroyed = false;
  let roundCompleted = false;
  let pointerDownOnBoard = false;
  let writer: HanziWriter | null = null;
  let strokePts: Point2D[] = [];
  let activeStrokeIdx = 0;
  let currentMedians: Array<Array<[number, number]>> = [];
  let currentStrokes: string[] = [];
  let revealRadicals: ((playSparkle: boolean) => void) | null = null;
  let guideRaf = 0;
  let cancelSeq: (() => void) | null = null;
  let usingHandAirCursor = false;
  let airPt: Point2D | null = null;
  let airEnterAt = 0;
  const timers = new Set<number>();

  const schedule = (fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  };

  const playOrder = (
    clips: Array<{ id: string; text?: string; pauseMs?: number; rate?: number }>
  ) => {
    cancelSeq?.();
    if (typeof api.audio.playSequence === 'function') {
      cancelSeq = api.audio.playSequence(clips, () => {
        cancelSeq = null;
      });
    } else if (clips[0]) {
      api.audio.playTarget(clips[0].id, clips[0].text ?? '');
    }
  };

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-hanzi';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回关卡列表">← 返回</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🖌️ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:10px">
      <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;justify-content:center">
        <div data-pictograph class="candy-card" style="width:auto;flex-direction:row;padding:10px 18px;gap:12px"></div>
        <div data-radicals style="display:none;gap:12px;align-items:center;flex-wrap:wrap;justify-content:center"></div>
      </div>
      <div data-board-frame style="position:relative;width:360px;height:360px;background:#fffdf7;border:5px solid #4a342a;border-radius:32px;box-shadow:0 10px 0 #dfd6c3;display:grid;place-items:center">
        <div style="position:relative;width:320px;height:320px">
          <svg data-tianzige viewBox="0 0 320 320" width="320" height="320" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none">
            <rect x="4" y="4" width="312" height="312" rx="18" fill="none" stroke="#e4d8c1" stroke-width="3" stroke-dasharray="10 8"/>
            <line x1="160" y1="6" x2="160" y2="314" stroke="#e4d8c1" stroke-width="2.5" stroke-dasharray="8 8"/>
            <line x1="6" y1="160" x2="314" y2="160" stroke="#e4d8c1" stroke-width="2.5" stroke-dasharray="8 8"/>
            <line x1="10" y1="10" x2="310" y2="310" stroke="#efe6d5" stroke-width="2" stroke-dasharray="6 8"/>
            <line x1="310" y1="10" x2="10" y2="310" stroke="#efe6d5" stroke-width="2" stroke-dasharray="6 8"/>
          </svg>
          <div data-writer style="position:relative;width:320px;height:320px;z-index:1"></div>
          <svg data-ink-svg viewBox="0 0 1024 1024" width="320" height="320" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;z-index:2;padding:16px;box-sizing:border-box"></svg>
          <canvas data-trace width="320" height="320" style="position:absolute;inset:0;pointer-events:none;z-index:3"></canvas>
        </div>
      </div>
      <div data-mnemonic style="background:rgba(255,253,247,0.92);padding:10px 22px;border-radius:999px;border:3px solid #4a342a;font-size:20px;text-align:center;max-width:min(620px,90vw)"></div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const pictographEl = wrap.querySelector<HTMLElement>('[data-pictograph]')!;
  const radicalsEl = wrap.querySelector<HTMLElement>('[data-radicals]')!;
  const boardFrame = wrap.querySelector<HTMLElement>('[data-board-frame]')!;
  const writerBox = wrap.querySelector<HTMLElement>('[data-writer]')!;
  const inkSvg = wrap.querySelector<SVGSVGElement>('[data-ink-svg]')!;
  const traceCanvas = wrap.querySelector<HTMLCanvasElement>('[data-trace]')!;
  const traceCtx = traceCanvas.getContext('2d');
  const mnemonicEl = wrap.querySelector<HTMLElement>('[data-mnemonic]')!;
  const coach = mountGestureCoach(wrap, 'trace', {
    onIdle: () => {
      const item = items[idx];
      if (item && !roundCompleted) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    },
  });

  const renderPermanentInk = () => {
    inkSvg.replaceChildren();
    if (activeStrokeIdx <= 0 || currentStrokes.length === 0) return;
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', 'scale(1, -1) translate(0, -900)');
    for (let i = 0; i < Math.min(activeStrokeIdx, currentStrokes.length); i += 1) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', currentStrokes[i]!);
      path.setAttribute('fill', '#4a342a');
      g.appendChild(path);
    }
    inkSvg.appendChild(g);
  };

  const drawStrokeGuide = (now: number) => {
    if (destroyed) return;
    guideRaf = requestAnimationFrame(drawStrokeGuide);
    if (!traceCtx || roundCompleted) return;
    traceCtx.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);

    if (strokePts.length > 1) {
      traceCtx.save();
      traceCtx.strokeStyle = '#ffb938';
      traceCtx.lineWidth = 10;
      traceCtx.lineCap = 'round';
      traceCtx.lineJoin = 'round';
      traceCtx.beginPath();
      traceCtx.moveTo(strokePts[0]!.x, strokePts[0]!.y);
      for (let i = 1; i < strokePts.length; i += 1) {
        traceCtx.lineTo(strokePts[i]!.x, strokePts[i]!.y);
      }
      traceCtx.stroke();
      traceCtx.restore();
    }

    const median = currentMedians[activeStrokeIdx];
    if (median && median.length >= 2 && strokePts.length === 0) {
      const t = (now % 1400) / 1400;
      const segIdx = Math.min(median.length - 2, Math.floor(t * (median.length - 1)));
      const localT = t * (median.length - 1) - segIdx;
      const p0 = median[segIdx]!;
      const p1 = median[segIdx + 1]!;
      const gx = p0[0] + (p1[0] - p0[0]) * localT;
      const gy = p0[1] + (p1[1] - p0[1]) * localT;

      traceCtx.save();
      traceCtx.beginPath();
      traceCtx.arc(gx, gy, 13, 0, Math.PI * 2);
      traceCtx.fillStyle = 'rgba(255, 185, 56, 0.38)';
      traceCtx.fill();
      traceCtx.beginPath();
      traceCtx.arc(gx, gy, 7, 0, Math.PI * 2);
      traceCtx.fillStyle = '#ffb938';
      traceCtx.fill();
      traceCtx.lineWidth = 2.5;
      traceCtx.strokeStyle = '#4a342a';
      traceCtx.stroke();
      traceCtx.restore();
    }

    if (airPt) {
      const ready = performance.now() - airEnterAt >= 160;
      traceCtx.save();
      traceCtx.beginPath();
      traceCtx.arc(airPt.x, airPt.y, 11, 0, Math.PI * 2);
      traceCtx.fillStyle = ready ? '#62c952' : '#66c4f4';
      traceCtx.fill();
      traceCtx.lineWidth = 3;
      traceCtx.strokeStyle = '#ffffff';
      traceCtx.stroke();
      traceCtx.restore();
    }
  };
  if (traceCtx) {
    guideRaf = requestAnimationFrame(drawStrokeGuide);
  }

  const localCharLoader = async (char: string): Promise<CharacterJson> => {
    const base = import.meta.env.BASE_URL ?? './';
    const url = `${base.endsWith('/') ? base : `${base}/`}data/hanzi/${encodeURIComponent(char)}.json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Missing local hanzi data: ${char}`);
    const parsed: unknown = await res.json();
    if (!isValidCharacterJson(parsed)) {
      throw new Error(`Invalid local hanzi data: ${char}`);
    }
    return parsed;
  };

  const cancelActiveWriter = () => {
    if (!writer) return;
    try {
      writer.cancelQuiz?.();
    } catch {
      // Ignore if writer quiz is not active
    }
    writer = null;
  };

  const buildRadicalCards = (radicals: readonly [string, string], targetChar: string) => {
    radicalsEl.replaceChildren();
    radicalsEl.style.display = 'flex';
    let merged = false;

    const makeCardBtn = (text: string, attrName: 'radicalLeft' | 'radicalRight') => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'candy-card';
      btn.dataset[attrName] = '';
      btn.style.cssText = 'width:96px;padding:10px;font-size:36px;cursor:pointer;border:3px solid #4a342a';
      btn.textContent = text;
      return btn;
    };

    const makeOperator = (symbol: string) => {
      const span = document.createElement('span');
      span.style.cssText = 'font-size:26px;font-weight:700';
      span.textContent = symbol;
      return span;
    };

    const leftCard = makeCardBtn(radicals[0], 'radicalLeft');
    const rightCard = makeCardBtn(radicals[1], 'radicalRight');
    const resultCard = document.createElement('button');
    resultCard.type = 'button';
    resultCard.className = 'candy-card';
    resultCard.dataset.radicalResult = '';
    resultCard.style.cssText = 'width:88px;padding:10px;font-size:34px;cursor:pointer;border:3px dashed #ffb938;background:#fff9e6';
    resultCard.textContent = '?';

    const merge = (playSparkle: boolean, spokenToken?: string) => {
      if (spokenToken) {
        const tid = resolveTokenAudioId(spokenToken);
        if (tid) api.audio.playTarget(tid, spokenToken, ageProfile.speechRate);
      }
      if (merged) return;
      merged = true;
      resultCard.textContent = targetChar;
      resultCard.dataset.merged = 'true';
      resultCard.style.border = '3px solid #62c952';
      resultCard.style.background = '#f0fde9';
      if (playSparkle) {
        api.audio.playSfx('sparkle');
      }
    };

    leftCard.addEventListener('click', () => merge(true, radicals[0]));
    rightCard.addEventListener('click', () => merge(true, radicals[1]));
    resultCard.addEventListener('click', () => merge(true, targetChar));

    radicalsEl.append(leftCard, makeOperator('+'), rightCard, makeOperator('='), resultCard);
    revealRadicals = (p: boolean) => merge(p);
  };

  const renderFallbackButton = (roundToken: number, labelChar: string) => {
    writerBox.replaceChildren();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'candy-jelly-btn';
    btn.dataset.fallbackNext = '';
    btn.style.marginTop = '126px';
    btn.textContent = `${labelChar}（点一点继续）`;
    btn.addEventListener('click', () => finishRound(roundToken, labelChar));
    writerBox.appendChild(btn);
  };

  const finishRound = (roundToken: number, spoken: string) => {
    if (destroyed || roundCompleted || roundToken !== activeRound) return;
    roundCompleted = true;
    cancelActiveWriter();
    activeStrokeIdx = currentStrokes.length;
    renderPermanentInk();
    revealRadicals?.(false);
    const currentItem = items[idx];
    api.audio.playSfx('merge');
    if (currentItem) {
      api.audio.playTarget(currentItem.targetAudioId, spoken, ageProfile.speechRate);
    }
    idx += 1;
    schedule(() => {
      void renderRound();
    }, 950);
  };

  const handleTraceCoord = (lx: number, ly: number, active: boolean) => {
    if (destroyed || roundCompleted) return;
    const roundToken = activeRound;
    if (lx < -30 || ly < -30 || lx > BOARD_SIZE + 30 || ly > BOARD_SIZE + 30) return;

    if (active) {
      coach.notifyActivity();
      revealRadicals?.(false);
      const targetMedian = currentMedians[activeStrokeIdx];
      if (
        targetMedian &&
        targetMedian.length > 0 &&
        strokePts.length > 0 &&
        Math.hypot(strokePts[0]!.x - targetMedian[0]![0], strokePts[0]!.y - targetMedian[0]![1]) > 72
      ) {
        strokePts = [{ x: lx, y: ly }];
      } else {
        strokePts.push({ x: lx, y: ly });
      }
      if (targetMedian && matchHanziTraceStroke(strokePts, targetMedian)) {
        api.audio.playSfx('sparkle');
        activeStrokeIdx += 1;
        strokePts = [];
        renderPermanentInk();
        if (activeStrokeIdx >= currentMedians.length) {
          const item = items[idx];
          finishRound(roundToken, item?.hanzi?.char ?? item?.targetValue ?? '');
        }
      }
    } else {
      strokePts = [];
    }
  };

  const renderRound = async () => {
    if (destroyed) return;
    cancelActiveWriter();
    activeRound += 1;
    const roundToken = activeRound;

    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    roundCompleted = false;
    const item = items[idx]!;
    const hz = item.hanzi;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    promptEl.textContent = hz ? `${item.promptText}（${hz.pinyin}）` : item.promptText;
    mnemonicEl.textContent = hz ? hz.mnemonic : item.targetValue;

    // 象形对照图 → 现代字（不识字也能立刻懂字义）
    pictographEl.innerHTML = `<div style="transform:scale(0.68);margin:-14px">${cartoonArt(item.illustrationId)}</div>
      <span style="font-size:24px;color:#ffb938">➜</span>
      <strong style="font-size:42px;color:#4a342a">${hz?.char ?? item.targetValue}</strong>`;

    // 开局先念目标汉字，再温和提示怎么写
    playOrder([
      { id: item.targetAudioId, text: hz?.char ?? item.targetValue, rate: ageProfile.speechRate, pauseMs: 140 },
      { id: item.promptAudioId, text: item.promptText, rate: ageProfile.speechRate, pauseMs: 0 },
    ]);

    if (hz?.radicals) {
      buildRadicalCards(hz.radicals, hz.char);
    } else {
      radicalsEl.replaceChildren();
      radicalsEl.style.display = 'none';
      revealRadicals = null;
    }

    writerBox.replaceChildren();
    inkSvg.replaceChildren();
    traceCtx?.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    activeStrokeIdx = 0;
    strokePts = [];
    currentMedians = [];
    currentStrokes = [];

    const targetChar = hz?.char ?? item.targetValue;
    if (!hz) {
      renderFallbackButton(roundToken, targetChar);
      return;
    }

    try {
      const data = await localCharLoader(hz.char);
      if (destroyed || roundToken !== activeRound) return;

      currentStrokes = data.strokes;
      currentMedians = data.medians.map((stroke) =>
        stroke.map(([mx, my]) => mapMedianToBoard(mx, my))
      );
      strokePts = [];

      writer = HanziWriter.create(writerBox, hz.char, {
        width: BOARD_SIZE,
        height: BOARD_SIZE,
        padding: BOARD_PADDING,
        showOutline: true,
        strokeColor: '#4a342a',
        outlineColor: '#dfd6c3',
        highlightColor: '#ffb938',
        charDataLoader: (_ch, onComplete) => onComplete(data),
      });
      void writer.quiz({
        showHintAfterMisses: 1,
        onCorrectStroke: (strokeData) => {
          if (destroyed || roundCompleted || roundToken !== activeRound) return;
          strokePts = [];
          activeStrokeIdx = Math.max(
            activeStrokeIdx,
            (strokeData.strokeNum ?? activeStrokeIdx) + 1
          );
          renderPermanentInk();
          revealRadicals?.(false);
          api.audio.playSfx('sparkle');
        },
        onComplete: () => finishRound(roundToken, hz.char),
      });
    } catch {
      if (destroyed || roundToken !== activeRound) return;
      renderFallbackButton(roundToken, targetChar);
    }
  };

  const onBoardPointerDown = () => {
    pointerDownOnBoard = true;
  };
  const onWindowPointerEnd = () => {
    pointerDownOnBoard = false;
  };
  boardFrame.addEventListener('pointerdown', onBoardPointerDown);
  window.addEventListener('pointerup', onWindowPointerEnd);
  window.addEventListener('pointercancel', onWindowPointerEnd);

  // 真实摄像头食指隔空描红：改用以胸前为中心 (0.50, 0.56) 的 0.44x0.44 局部 1:1 框，不被全局 1.7x 增益甩出田字格
  const unsubFrame = api.input.on('handFrame', (frame) => {
    if (destroyed || roundCompleted) return;
    if (!frame.present || (!frame.pointer && !frame.palm)) {
      usingHandAirCursor = false;
      airPt = null;
      airEnterAt = 0;
      strokePts = [];
      return;
    }
    usingHandAirCursor = true;
    if (frame.fist) {
      airPt = null;
      airEnterAt = 0;
      strokePts = [];
      return;
    }
    const src = frame.pointer ?? frame.palm!;
    const lx = ((src.x - 0.5) / 0.44 + 0.5) * BOARD_SIZE;
    const ly = ((src.y - 0.56) / 0.44 + 0.5) * BOARD_SIZE;
    const inside = lx >= -24 && lx <= BOARD_SIZE + 24 && ly >= -24 && ly <= BOARD_SIZE + 24;
    if (!inside) {
      airPt = null;
      airEnterAt = 0;
      strokePts = [];
      return;
    }
    const now = performance.now();
    if (!airEnterAt) airEnterAt = now;
    airPt = { x: Math.max(0, Math.min(BOARD_SIZE, lx)), y: Math.max(0, Math.min(BOARD_SIZE, ly)) };
    if (now - airEnterAt >= 160 && !pointerDownOnBoard) {
      handleTraceCoord(airPt.x, airPt.y, true);
    }
  });

  // 鼠标 / 触屏 / 测试脚本直发 trace 映射保持向后兼容
  const unsubTrace = api.input.on('trace', ({ x, y, active }) => {
    if (destroyed || roundCompleted || pointerDownOnBoard || usingHandAirCursor) return;
    const rect = traceCanvas.getBoundingClientRect();
    const rw = rect.width > 0 ? rect.width : BOARD_SIZE;
    const rh = rect.height > 0 ? rect.height : BOARD_SIZE;
    const rawLx = x - rect.left;
    const rawLy = y - rect.top;
    if (rawLx < -30 || rawLy < -30 || rawLx > rw + 30 || rawLy > rh + 30) return;

    const lx = (rawLx / rw) * BOARD_SIZE;
    const ly = (rawLy / rh) * BOARD_SIZE;
    handleTraceCoord(lx, ly, active);
  });

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
  });

  void renderRound();

  return {
    destroy() {
      destroyed = true;
      cancelSeq?.();
      cancelAnimationFrame(guideRaf);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      unsubFrame();
      unsubTrace();
      boardFrame.removeEventListener('pointerdown', onBoardPointerDown);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      cancelActiveWriter();
      coach.destroy();
      wrap.remove();
    },
  };
}
