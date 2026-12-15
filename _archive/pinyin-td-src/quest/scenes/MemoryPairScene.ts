import { getItemsForAge, type CurriculumItem } from '../core/CurriculumRegistry';
import { AGE_PROFILES } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';
import { createSceneTimers } from './SceneShared';

export interface MemoryCardSpec {
  uid: string;
  pairId: string;
  cardKind: 'word' | 'art';
  label: string;
  illustrationId: string;
  audioId: string;
}

/** Build paired Picture <-> Word cards and deterministically stagger them for child-friendly play. */
export function buildMemoryDeck(
  items: readonly CurriculumItem[],
  pairCount: number,
  seed = 1
): MemoryCardSpec[] {
  const chosen = items.slice(0, Math.max(1, pairCount));
  const raw: MemoryCardSpec[] = [];
  for (const item of chosen) {
    raw.push({
      uid: `${item.id}:word`,
      pairId: item.id,
      cardKind: 'word',
      label: item.targetValue,
      illustrationId: item.illustrationId,
      audioId: item.targetAudioId,
    });
    raw.push({
      uid: `${item.id}:art`,
      pairId: item.id,
      cardKind: 'art',
      label: item.targetValue,
      illustrationId: item.illustrationId,
      audioId: item.targetAudioId,
    });
  }
  // Fisher-Yates with LCG so pairs never sit trivially side-by-side while remaining deterministic when seeded.
  let state = (seed * 9301 + 49297) % 233280;
  for (let i = raw.length - 1; i > 0; i -= 1) {
    state = (state * 9301 + 49297) % 233280;
    const j = state % (i + 1);
    const tmp = raw[i]!;
    raw[i] = raw[j]!;
    raw[j] = tmp;
  }
  return raw;
}

/**
 * Mount ECE Scene: Audio-Picture Memory Pair (GCompris audiovisual matching).
 * - Junior: 2 pairs (4 cards), Middle: 3 pairs (6 cards), Senior: 4 pairs (8 cards).
 * - Speaks target audio immediately on every card flip; supports hand hover-dwell, pinch, click, and keys 1-8.
 */
export function mountMemoryPair(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  const desiredPairs = api.save.ageBand === 'junior' ? 2 : api.save.ageBand === 'middle' ? 3 : 4;
  const pairCount = Math.min(items.length, desiredPairs);
  const deck = buildMemoryDeck(items, pairCount, items.length + 3);

  let destroyed = false;
  let busyLock = false;
  let matchedPairs = 0;
  let firstIdx: number | null = null;
  let secondIdx: number | null = null;
  let hoveredIdx: number | null = null;
  let hoverSince = 0;
  const matchedSet = new Set<number>();
  const timers = createSceneTimers(() => destroyed);

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-memory';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回关卡列表">← 返回</button>
      <div class="scene-prompt-pill">🃏 <span data-prompt>${api.level.title}</span></div>
      <div class="quest-pill-badge" data-progress>0 / ${pairCount} 对</div>
    </div>
    <div class="quest-memory-stage">
      <div class="quest-memory-grid" data-grid style="grid-template-columns:repeat(${Math.min(4, Math.max(2, pairCount))}, minmax(145px, 1fr))"></div>
      <div class="quest-hint-footer" data-status>👀 翻开两张卡片，把图画和它的读音配成一对！</div>
    </div>
  `;
  host.appendChild(wrap);

  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const gridEl = wrap.querySelector<HTMLElement>('[data-grid]')!;
  const statusEl = wrap.querySelector<HTMLElement>('[data-status]')!;
  const coach = mountGestureCoach(wrap, 'memory', {
    onIdle: () => {
      const nextUnmatched = deck.find((c, i) => !matchedSet.has(i));
      if (nextUnmatched && !busyLock) {
        api.audio.playTarget(nextUnmatched.audioId, nextUnmatched.label, ageProfile.speechRate);
      }
    },
  });

  const cardEls: HTMLButtonElement[] = deck.map((spec, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quest-memory-card';
    btn.dataset.memCard = String(i);
    btn.dataset.pairId = spec.pairId;
    btn.dataset.cardKind = spec.cardKind;
    const faceHtml =
      spec.cardKind === 'art'
        ? `<div class="quest-mem-art">${cartoonArt(spec.illustrationId)}</div><div class="quest-mem-sub">🔊 听音图画</div>`
        : `<div class="quest-mem-word">${spec.label}</div><div class="quest-mem-sub">🔊 读一读</div>`;
    btn.innerHTML = `
      <span class="quest-mem-back">
        <span class="quest-mem-star">⭐</span>
        <span class="quest-mem-num">${i + 1}</span>
        <span class="quest-mem-dwell"><span data-dwell-fill style="width:0%"></span></span>
      </span>
      <span class="quest-mem-front">${faceHtml}</span>
    `;
    btn.addEventListener('click', () => flipCard(i));
    gridEl.appendChild(btn);
    return btn;
  });

  const clearHoverDwell = () => {
    for (const el of cardEls) {
      delete el.dataset.hover;
      const fill = el.querySelector<HTMLElement>('[data-dwell-fill]');
      if (fill) fill.style.width = '0%';
    }
    hoveredIdx = null;
    hoverSince = 0;
  };

  const flipCard = (cardIdx: number) => {
    if (destroyed || busyLock) return;
    if (cardIdx < 0 || cardIdx >= deck.length) return;
    if (matchedSet.has(cardIdx) || firstIdx === cardIdx || secondIdx === cardIdx) return;

    coach.notifyActivity();
    const spec = deck[cardIdx]!;
    const cardEl = cardEls[cardIdx]!;
    cardEl.dataset.flipped = 'true';
    delete cardEl.dataset.hover;
    const fill = cardEl.querySelector<HTMLElement>('[data-dwell-fill]');
    if (fill) fill.style.width = '0%';

    api.audio.playSfx('tap');
    api.audio.playTarget(spec.audioId, spec.label, ageProfile.speechRate);

    if (firstIdx === null) {
      firstIdx = cardIdx;
      statusEl.textContent = `👂 听到了「${spec.label}」，再找它的另一半朋友！`;
      return;
    }

    secondIdx = cardIdx;
    busyLock = true;
    const aIdx = firstIdx;
    const bIdx = secondIdx;
    const aSpec = deck[aIdx]!;
    const bSpec = deck[bIdx]!;

    if (aSpec.pairId === bSpec.pairId) {
      matchedSet.add(aIdx);
      matchedSet.add(bIdx);
      cardEls[aIdx]!.dataset.matched = 'true';
      cardEls[bIdx]!.dataset.matched = 'true';
      matchedPairs += 1;
      progressEl.textContent = `${matchedPairs} / ${pairCount} 对`;
      statusEl.textContent = `🎉 配对成功：「${aSpec.label}」找到好朋友啦！`;
      api.audio.playSfx('merge');
      api.stage3d.setDoudouMood('celebrate', 1.1);
      timers.schedule(() => {
        api.audio.playSfx('sparkle');
        firstIdx = null;
        secondIdx = null;
        busyLock = false;
        if (matchedPairs >= pairCount) {
          timers.schedule(() => api.onComplete(3, api.level.rewardSticker), 650);
        }
      }, 360);
    } else {
      statusEl.textContent = `「${aSpec.label}」和「${bSpec.label}」不是一对哦，记住它们的位置！`;
      timers.schedule(() => {
        api.audio.playSfx('bounce');
      }, 220);
      timers.schedule(() => {
        if (!matchedSet.has(aIdx)) delete cardEls[aIdx]!.dataset.flipped;
        if (!matchedSet.has(bIdx)) delete cardEls[bIdx]!.dataset.flipped;
        firstIdx = null;
        secondIdx = null;
        busyLock = false;
      }, 920);
    }
  };

  const resolveCardIndexFromPoint = (pt: { x: number; y: number }): number | null => {
    for (let i = 0; i < cardEls.length; i += 1) {
      const rect = cardEls[i]!.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        if (pt.x >= rect.left && pt.x <= rect.right && pt.y >= rect.top && pt.y <= rect.bottom) {
          return i;
        }
      }
    }
    return null;
  };

  const unsubPointer = api.input.on('pointerMove', (pt) => {
    if (destroyed || busyLock) return;
    const idxUnder = resolveCardIndexFromPoint(pt);
    if (idxUnder === null || matchedSet.has(idxUnder) || firstIdx === idxUnder) {
      clearHoverDwell();
      return;
    }
    const now = performance.now();
    if (hoveredIdx !== idxUnder) {
      clearHoverDwell();
      hoveredIdx = idxUnder;
      hoverSince = now;
      cardEls[idxUnder]!.dataset.hover = 'true';
      return;
    }
    const ratio = Math.min(1, (now - hoverSince) / ageProfile.zoneHoldMs);
    const fill = cardEls[idxUnder]!.querySelector<HTMLElement>('[data-dwell-fill]');
    if (fill) fill.style.width = `${Math.round(ratio * 100)}%`;
    if (ratio >= 1) {
      clearHoverDwell();
      flipCard(idxUnder);
    }
  });

  const unsubPinch = api.input.on('pinchStart', (pt) => {
    if (destroyed || busyLock) return;
    const idxUnder = resolveCardIndexFromPoint(pt) ?? hoveredIdx;
    if (idxUnder !== null) flipCard(idxUnder);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || busyLock || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = Number.parseInt(e.key, 10);
    if (n >= 1 && n <= deck.length) {
      flipCard(n - 1);
    }
  };

  window.addEventListener('keydown', onKeyDown);
  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  if (typeof api.audio.playVoice === 'function') {
    api.audio.playVoice(items[0]?.promptAudioId ?? 'guide_memory', '翻开两张卡配成一对', ageProfile.speechRate);
  }

  return {
    destroy() {
      destroyed = true;
      timers.clearAll();
      unsubPointer();
      unsubPinch();
      window.removeEventListener('keydown', onKeyDown);
      coach.destroy();
      wrap.remove();
    },
  };
}
