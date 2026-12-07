import HanziWriter, { type CharacterJson } from 'hanzi-writer';
import { getItemsForAge } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { alignStrokeDirection, type Point2D } from '../input/GesturePrimitives';

const BOARD_SIZE = 320;
const BOARD_PADDING = 16;
const BOARD_INNER = BOARD_SIZE - BOARD_PADDING * 2; // 288

/** Check whether a user trace stroke matches a mapped Hanzi stroke median within child-friendly tolerance. */
export function matchHanziTraceStroke(
  userPts: ReadonlyArray<Point2D>,
  median: ReadonlyArray<[number, number]>
): boolean {
  if (median.length < 2) return false;
  const start = { x: median[0][0], y: median[0][1] };
  const end = { x: median[median.length - 1][0], y: median[median.length - 1][1] };
  return alignStrokeDirection(userPts, start, end, 68);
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

/** Mount Scene 3: Hanzi Radical Magic & Stroke Tracing House with local HanziWriter data and Tianzige guide. */
export function mountHanziMagic(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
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
  let revealRadicals: ((playSparkle: boolean) => void) | null = null;
  const timers = new Set<number>();

  const schedule = (fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  };

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-hanzi';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit aria-label="返回关卡列表">←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🖌️ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:12px">
      <div data-radicals style="display:none;gap:14px;align-items:center;flex-wrap:wrap;justify-content:center"></div>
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
          <canvas data-trace width="320" height="320" style="position:absolute;inset:0;pointer-events:none;z-index:2"></canvas>
        </div>
      </div>
      <div data-mnemonic style="background:rgba(255,253,247,0.92);padding:10px 22px;border-radius:999px;border:3px solid #4a342a;font-size:20px;text-align:center;max-width:min(620px,90vw)"></div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const radicalsEl = wrap.querySelector<HTMLElement>('[data-radicals]')!;
  const boardFrame = wrap.querySelector<HTMLElement>('[data-board-frame]')!;
  const writerBox = wrap.querySelector<HTMLElement>('[data-writer]')!;
  const traceCanvas = wrap.querySelector<HTMLCanvasElement>('[data-trace]')!;
  const traceCtx = traceCanvas.getContext('2d');
  const mnemonicEl = wrap.querySelector<HTMLElement>('[data-mnemonic]')!;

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
      btn.style.cssText = 'width:86px;padding:10px;font-size:32px;cursor:pointer;border:3px solid #4a342a';
      btn.textContent = text;
      return btn;
    };

    const makeOperator = (symbol: string) => {
      const span = document.createElement('span');
      span.style.cssText = 'font-size:28px;font-weight:700';
      span.textContent = symbol;
      return span;
    };

    const leftCard = makeCardBtn(radicals[0], 'radicalLeft');
    const rightCard = makeCardBtn(radicals[1], 'radicalRight');
    const resultCard = document.createElement('button');
    resultCard.type = 'button';
    resultCard.className = 'candy-card';
    resultCard.dataset.radicalResult = '';
    resultCard.style.cssText = 'width:94px;padding:10px;font-size:36px;cursor:pointer;border:3px dashed #ffb938;background:#fff9e6';
    resultCard.textContent = '?';

    const merge = (playSparkle: boolean) => {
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

    leftCard.addEventListener('click', () => merge(true));
    rightCard.addEventListener('click', () => merge(true));
    resultCard.addEventListener('click', () => merge(true));

    radicalsEl.append(leftCard, makeOperator('+'), rightCard, makeOperator('='), resultCard);
    revealRadicals = merge;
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
    revealRadicals?.(false);
    const currentItem = items[idx];
    api.audio.playSfx('merge');
    if (currentItem) {
      api.audio.playTarget(currentItem.targetAudioId, spoken);
    }
    idx += 1;
    schedule(() => {
      void renderRound();
    }, 950);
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
    const item = items[idx];
    const hz = item.hanzi;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    promptEl.textContent = hz ? `${item.promptText}（${hz.pinyin}）` : item.promptText;
    mnemonicEl.textContent = hz ? hz.mnemonic : item.targetValue;
    api.audio.playVoice(item.promptAudioId, item.promptText);

    if (hz?.radicals) {
      buildRadicalCards(hz.radicals, hz.char);
    } else {
      radicalsEl.replaceChildren();
      radicalsEl.style.display = 'none';
      revealRadicals = null;
    }

    writerBox.replaceChildren();
    traceCtx?.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    activeStrokeIdx = 0;
    strokePts = [];
    currentMedians = [];

    const targetChar = hz?.char ?? item.targetValue;
    if (!hz) {
      renderFallbackButton(roundToken, targetChar);
      return;
    }

    try {
      const data = await localCharLoader(hz.char);
      if (destroyed || roundToken !== activeRound) return;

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
          traceCtx?.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
          activeStrokeIdx = Math.max(
            activeStrokeIdx,
            (strokeData.strokeNum ?? activeStrokeIdx) + 1
          );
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

  // Finger air-tracing / pointer trace mapped to the 320x320 board
  const unsubTrace = api.input.on('trace', ({ x, y, active }) => {
    if (destroyed || roundCompleted || pointerDownOnBoard) return;
    const roundToken = activeRound;
    const rect = traceCanvas.getBoundingClientRect();
    const rw = rect.width > 0 ? rect.width : BOARD_SIZE;
    const rh = rect.height > 0 ? rect.height : BOARD_SIZE;
    const rawLx = x - rect.left;
    const rawLy = y - rect.top;
    if (rawLx < -30 || rawLy < -30 || rawLx > rw + 30 || rawLy > rh + 30) return;

    const lx = (rawLx / rw) * BOARD_SIZE;
    const ly = (rawLy / rh) * BOARD_SIZE;

    if (active) {
      revealRadicals?.(false);
      const targetMedian = currentMedians[activeStrokeIdx];
      if (
        targetMedian &&
        targetMedian.length > 0 &&
        strokePts.length > 0 &&
        Math.hypot(strokePts[0].x - targetMedian[0][0], strokePts[0].y - targetMedian[0][1]) > 68
      ) {
        strokePts = [{ x: lx, y: ly }];
        traceCtx?.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
      } else {
        strokePts.push({ x: lx, y: ly });
      }
      if (traceCtx && strokePts.length > 1) {
        const pPrev = strokePts[strokePts.length - 2];
        traceCtx.strokeStyle = '#ffb938';
        traceCtx.lineWidth = 10;
        traceCtx.lineCap = 'round';
        traceCtx.beginPath();
        traceCtx.moveTo(pPrev.x, pPrev.y);
        traceCtx.lineTo(lx, ly);
        traceCtx.stroke();
      }
      if (targetMedian && matchHanziTraceStroke(strokePts, targetMedian)) {
        api.audio.playSfx('sparkle');
        activeStrokeIdx += 1;
        strokePts = [];
        traceCtx?.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
        if (activeStrokeIdx >= currentMedians.length) {
          const item = items[idx];
          finishRound(roundToken, item?.hanzi?.char ?? item?.targetValue ?? '');
        }
      }
    } else {
      strokePts = [];
      traceCtx?.clearRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    }
  });

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  void renderRound();

  return {
    destroy() {
      destroyed = true;
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      unsubTrace();
      boardFrame.removeEventListener('pointerdown', onBoardPointerDown);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      cancelActiveWriter();
      wrap.remove();
    },
  };
}
