import { getItemsForAge, type CurriculumItem } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import type { PoseKind } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';

const SVG_NS = 'http://www.w3.org/2000/svg';

const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

const TONE_PATHS: Record<number, string> = {
  1: 'M 40 70 L 260 70',
  2: 'M 40 120 L 260 40',
  3: 'M 40 65 L 150 130 L 260 55',
  4: 'M 40 40 L 260 125',
};

const TONE_LABELS = ['一声 ā', '二声 á', '三声 ǎ', '四声 à'] as const;

/** Match a finger-count or Mandarin-tone pose against the current curriculum item. */
export function advanceToneOrCountMatch(
  item: Pick<CurriculumItem, 'kind' | 'count' | 'tone'>,
  poseKind: PoseKind
): boolean {
  if (item.kind === 'count' && item.count) {
    return poseKind === `fingers_${item.count}`;
  }
  if (item.kind === 'tone' && item.tone) {
    return poseKind === `tone_${item.tone}`;
  }
  return false;
}

/** Mount Scene 5: Finger-Counting & Mandarin Tone Coaster Pose Arena with live hand-mirror preview. */
export function mountTonePose(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  let lastBounceAt = -Infinity;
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
  wrap.className = 'quest-ui-layer quest-tone';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit aria-label="返回关卡列表">←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>✋ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:16px">
      <div data-stage class="candy-card" style="width:min(680px,90vw);padding:28px"></div>
      <div data-fallback style="display:flex;gap:14px;flex-wrap:wrap;justify-content:center"></div>
    </div>
    <div data-hand-mirror style="position:absolute;left:22px;bottom:22px;background:rgba(255,253,247,0.92);border:3px solid #4a342a;border-radius:22px;padding:8px 10px;box-shadow:0 6px 0 #dfd6c3;display:flex;flex-direction:column;align-items:center;gap:4px">
      <svg data-hand-mirror-svg viewBox="0 0 140 110" width="140" height="110" aria-hidden="true"></svg>
      <div data-hand-status style="font-size:13px;color:#4a342a">等待小手入镜</div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const stageBox = wrap.querySelector<HTMLElement>('[data-stage]')!;
  const fallbackBox = wrap.querySelector<HTMLElement>('[data-fallback]')!;
  const handSvg = wrap.querySelector<SVGSVGElement>('[data-hand-mirror-svg]')!;
  const handStatusEl = wrap.querySelector<HTMLElement>('[data-hand-status]')!;

  const renderHandMirror = () => {
    const landmarks = api.input.getLatestLandmarks();
    handSvg.replaceChildren();
    if (!landmarks || landmarks.length === 0) {
      handStatusEl.textContent = '等待小手入镜';
      return;
    }

    handStatusEl.textContent = '小手已就位';
    const mapped = landmarks.map((pt) => ({
      x: Math.max(6, Math.min(134, 10 + pt.x * 120)),
      y: Math.max(6, Math.min(104, 10 + pt.y * 90)),
    }));

    for (const [aIdx, bIdx] of HAND_CONNECTIONS) {
      const a = mapped[aIdx];
      const b = mapped[bIdx];
      if (!a || !b) continue;
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', a.x.toFixed(1));
      line.setAttribute('y1', a.y.toFixed(1));
      line.setAttribute('x2', b.x.toFixed(1));
      line.setAttribute('y2', b.y.toFixed(1));
      line.setAttribute('stroke', '#8ecae6');
      line.setAttribute('stroke-width', '3');
      line.setAttribute('stroke-linecap', 'round');
      handSvg.appendChild(line);
    }

    mapped.forEach((pt, i) => {
      const dot = document.createElementNS(SVG_NS, 'circle');
      const isTip = FINGERTIP_INDICES.has(i);
      dot.setAttribute('cx', pt.x.toFixed(1));
      dot.setAttribute('cy', pt.y.toFixed(1));
      dot.setAttribute('r', isTip ? '4.2' : '3');
      dot.setAttribute('fill', isTip ? '#ffb938' : '#62c952');
      dot.setAttribute('stroke', '#4a342a');
      dot.setAttribute('stroke-width', '1.2');
      handSvg.appendChild(dot);
    });
  };

  const createPickButton = (pick: PoseKind, label: string, widthPx: number) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'candy-jelly-btn';
    btn.dataset.pick = pick;
    btn.style.width = `${widthPx}px`;
    btn.textContent = label;
    btn.addEventListener('click', () => handlePose(pick));
    return btn;
  };

  const renderRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    roundLocked = false;
    lastBounceAt = -Infinity;
    const item = items[idx];
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    schedule(() => api.audio.playTarget(item.targetAudioId, item.targetValue), 550);

    stageBox.replaceChildren();
    fallbackBox.replaceChildren();

    if (item.kind === 'count') {
      const n = item.count ?? 1;
      const heading = document.createElement('div');
      heading.style.cssText = 'font-size:28px;margin-bottom:8px';
      heading.append('伸出 ');
      const numEl = document.createElement('b');
      numEl.textContent = String(n);
      heading.append(numEl, ' 根手指！');

      const artRow = document.createElement('div');
      artRow.style.cssText = 'display:flex;gap:12px;justify-content:center;flex-wrap:wrap';
      artRow.innerHTML = Array.from({ length: n }, () => cartoonArt(item.illustrationId)).join('');

      stageBox.append(heading, artRow);
      for (const k of [1, 2, 3, 4, 5] as const) {
        fallbackBox.appendChild(createPickButton(`fingers_${k}`, String(k), 92));
      }
    } else {
      const tone = item.tone ?? 1;
      const titleEl = document.createElement('div');
      titleEl.style.cssText = 'font-size:52px;font-weight:700;color:#4a342a';
      titleEl.textContent = item.targetValue;

      const svgWrap = document.createElement('div');
      svgWrap.innerHTML = `<svg viewBox="0 0 300 160" width="300" height="160" aria-hidden="true">
        <path d="${TONE_PATHS[tone] ?? TONE_PATHS[1]}" fill="none" stroke="#62c952" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

      const hintEl = document.createElement('div');
      hintEl.style.fontSize = '20px';
      hintEl.textContent = '用手掌跟着绿色山坡划出声调！';

      stageBox.append(titleEl, svgWrap, hintEl);
      TONE_LABELS.forEach((lbl, i) => {
        fallbackBox.appendChild(createPickButton(`tone_${i + 1}` as PoseKind, lbl, 130));
      });
    }
  };

  const handlePose = (kind: PoseKind) => {
    const item = items[idx];
    if (!item || destroyed || roundLocked) return;
    if (advanceToneOrCountMatch(item, kind)) {
      roundLocked = true;
      api.audio.playSfx('sparkle');
      api.audio.playTarget(item.targetAudioId, item.targetValue);
      idx += 1;
      schedule(renderRound, 750);
    } else {
      const isMatchingFamily =
        (item.kind === 'count' && kind.startsWith('fingers_')) ||
        (item.kind === 'tone' && kind.startsWith('tone_'));
      if (isMatchingFamily) {
        const now = Date.now();
        if (now - lastBounceAt >= 700) {
          lastBounceAt = now;
          api.audio.playSfx('bounce');
        }
      }
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || roundLocked || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const item = items[idx];
    if (!item) return;
    if (item.kind === 'count' && /^[1-5]$/.test(e.key)) {
      handlePose(`fingers_${e.key}` as PoseKind);
    } else if (item.kind === 'tone' && /^[1-4]$/.test(e.key)) {
      handlePose(`tone_${e.key}` as PoseKind);
    }
  };

  const unsubPose = api.input.on('pose', ({ kind }) => {
    renderHandMirror();
    handlePose(kind);
  });
  const unsubPointer = api.input.on('pointerMove', renderHandMirror);
  const mirrorTimer = window.setInterval(() => {
    if (!destroyed) renderHandMirror();
  }, 250);
  window.addEventListener('keydown', onKeyDown);

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  renderHandMirror();
  renderRound();

  return {
    destroy() {
      destroyed = true;
      window.clearInterval(mirrorTimer);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      unsubPose();
      unsubPointer();
      window.removeEventListener('keydown', onKeyDown);
      wrap.remove();
    },
  };
}
