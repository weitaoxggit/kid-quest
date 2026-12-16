import { buildSessionItems, GentleScaffold } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

/**
 * Gross-motor Left/Center/Right zone-based scenes:
 * - `whack_mole`: Listen and pat the right grassy mound
 * - `shadow_guess`: Look at breathing black silhouette -> reveal full-color sticker on match
 */
export function mountWhackOrShadow(
  host: HTMLElement,
  api: V3SceneApi,
  variant: 'whack_mole' | 'shadow_guess'
): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const profile = V3_AGE_PROFILES[api.save.ageBand];
  const shell = createSceneShell(host, api, items.length);
  const scaffold = new GentleScaffold();

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  let activeIdx = 1;
  let cardEls: HTMLButtonElement[] = [];
  let cancelSeq: (() => void) | null = null;
  const timers: number[] = [];

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (!destroyed) fn();
    }, ms);
    timers.push(id);
  };

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    scaffold.reset();
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const count = Math.min(profile.optionCount, 3);
    const dist = (item.distractors ?? []).slice(0, count - 1);
    const distArts = item.distractorArts ?? [];
    const options = [
      { label: item.targetValue, art: item.artId, isTarget: true },
      ...dist.map((d, i) => ({
        label: d,
        art: distArts[i] ?? '',
        isTarget: false,
      })),
    ].sort(() => Math.random() - 0.5);

    const topClue =
      variant === 'shadow_guess'
        ? `<div class="v3-shadow-stage" style="width:170px;height:170px;display:flex;align-items:center;justify-content:center">
             <div class="v3-silhouette" style="width:155px;height:155px">${renderArt(item.artId)}</div>
           </div>`
        : `<div style="font-size:28px;padding:6px 20px;border-radius:999px;background:rgba(255,247,230,0.9);border:4px solid #4A342A">
             👂 听声音，拍对的大卡片！
           </div>`;

    shell.body.innerHTML = `
      ${topClue}
      <div class="v3-choice-row">
        ${options
          .map(
            (o, i) => `
            <button type="button" class="v3-card" data-idx="${i}">
              ${o.art && (variant === 'shadow_guess' ? item.distractorArts : o.art) ? renderArt(o.art) : ''}
              <span class="v3-card-token">${o.label}</span>
            </button>`
          )
          .join('')}
      </div>
    `;

    cardEls = Array.from(shell.body.querySelectorAll<HTMLButtonElement>('.v3-card'));
    const shadowEl = shell.body.querySelector<HTMLElement>('.v3-silhouette');

    const playCue = () => {
      cancelSeq?.();
      cancelSeq = api.audio.playSequence(
        [{ id: item.targetAudioId, text: item.targetValue, rate: profile.speechRate, pauseMs: 100 }],
        () => {
          void api.asr
            .listenForCandidates(
              options.map((o) => o.label),
              4800
            )
            .then((res) => {
              if (!destroyed && !locked && res && res.index >= 0) {
                api.onSpeakSuccess();
                handlePick(res.index);
              }
            });
        }
      );
    };

    const handlePick = (idx: number) => {
      if (locked || destroyed) return;
      const btn = cardEls[idx];
      const opt = options[idx];
      if (!btn || !opt) return;
      const r = btn.getBoundingClientRect();

      if (opt.isTarget) {
        locked = true;
        api.asr.stop();
        api.onRecordWeak(item.id, -1);
        btn.classList.add('is-right');
        shadowEl?.classList.add('is-revealed');
        api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 22, 'star');
        api.fx.playSfx('correct');
        api.audio.playVoice(variant === 'shadow_guess' ? 'shadow_yes' : 'good', '太棒啦！');
        later(() => {
          roundIdx += 1;
          renderRound();
        }, 1050);
      } else {
        api.onRecordWeak(item.id, 1);
        const stage = scaffold.recordMiss();
        btn.classList.add('is-wrong');
        api.fx.playSfx('gentle');
        later(() => btn.classList.remove('is-wrong'), 360);
        const tIdx = options.findIndex((o) => o.isTarget);
        if (stage === 'hint' && tIdx >= 0) {
          cardEls[tIdx]?.classList.add('is-hint');
          api.audio.playVoice(item.targetAudioId, item.targetValue, profile.speechRate);
        } else if (stage === 'demo' && tIdx >= 0) {
          cardEls[tIdx]?.classList.add('is-hint');
          later(() => handlePick(tIdx), 600);
        } else {
          api.audio.playVoice('oops', '再试一次吧');
        }
      }
    };

    cardEls.forEach((b, i) => b.addEventListener('click', () => handlePick(i)));
    shell.promptBtn.onclick = playCue;
    playCue();
  };

  const unsubZone = api.hand.on('zone', ({ zone }) => {
    if (!cardEls.length || locked) return;
    const idx =
      cardEls.length === 2
        ? zone === 'left'
          ? 0
          : 1
        : zone === 'left'
        ? 0
        : zone === 'right'
        ? cardEls.length - 1
        : 1;
    activeIdx = idx;
    cardEls.forEach((c, i) => c.classList.toggle('is-zone-active', i === idx));
  });

  const unsubPat = api.hand.on('pat', () => {
    if (!locked) cardEls[activeIdx]?.click();
  });

  const onKey = (e: KeyboardEvent) => {
    const n = Number(e.key);
    if (n >= 1 && n <= cardEls.length) cardEls[n - 1]?.click();
  };
  window.addEventListener('keydown', onKey);

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      cancelSeq?.();
      api.asr.stop();
      unsubZone();
      unsubPat();
      window.removeEventListener('keydown', onKey);
      shell.wrap.remove();
    },
  };
}

/** Talking Memory Pair cards (`art <-> token`), speaks immediately when flipped. */
export function mountMemoryPair(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const pairCount = api.save.ageBand === 'junior' ? 2 : api.save.ageBand === 'middle' ? 3 : 4;
  const chosen = items.slice(0, Math.min(pairCount, items.length));
  const shell = createSceneShell(host, api, chosen.length);

  interface CardData {
    pairId: string;
    kind: 'art' | 'token';
    artId: string;
    token: string;
    audioId: string;
    matched: boolean;
  }

  const deck: CardData[] = chosen
    .flatMap((it): CardData[] => [
      { pairId: it.id, kind: 'art', artId: it.artId, token: it.targetValue, audioId: it.targetAudioId, matched: false },
      { pairId: it.id, kind: 'token', artId: it.artId, token: it.targetValue, audioId: it.targetAudioId, matched: false },
    ])
    .sort(() => Math.random() - 0.5);

  let openIndices: number[] = [];
  let matchedPairs = 0;
  let busy = false;
  let destroyed = false;
  const timers: number[] = [];

  shell.setPrompt('翻开两张好朋友，配成一对！');
  shell.body.innerHTML = `<div class="v3-memory-grid"></div>`;
  const grid = shell.body.querySelector('.v3-memory-grid') as HTMLDivElement;

  const render = () => {
    shell.setProgress(matchedPairs, chosen.length);
    grid.innerHTML = deck
      .map((card, i) => {
        const isOpen = card.matched || openIndices.includes(i);
        const cls = card.matched ? 'is-matched' : isOpen ? 'is-open' : '';
        const inner = isOpen
          ? card.kind === 'art'
            ? `<div style="width:76%;height:76%">${renderArt(card.artId)}</div>`
            : `<span>${card.token}</span>`
          : '<span>?</span>';
        return `<button type="button" class="v3-mem-card ${cls}" data-i="${i}">${inner}</button>`;
      })
      .join('');

    grid.querySelectorAll<HTMLButtonElement>('.v3-mem-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.i);
        const card = deck[idx];
        if (!card || busy || card.matched || openIndices.includes(idx)) return;

        api.fx.playSfx('tap');
        api.audio.playVoice(card.audioId, card.token);
        openIndices.push(idx);
        render();

        if (openIndices.length === 2) {
          busy = true;
          const [aIdx, bIdx] = openIndices as [number, number];
          const a = deck[aIdx]!;
          const b = deck[bIdx]!;
          if (a.pairId === b.pairId) {
            a.matched = true;
            b.matched = true;
            matchedPairs += 1;
            const r = btn.getBoundingClientRect();
            api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 18, 'star');
            api.fx.playSfx('correct');
            timers.push(
              window.setTimeout(() => {
                if (destroyed) return;
                openIndices = [];
                busy = false;
                render();
                if (matchedPairs >= chosen.length) api.onComplete(3);
              }, 520)
            );
          } else {
            api.fx.playSfx('gentle');
            timers.push(
              window.setTimeout(() => {
                if (destroyed) return;
                openIndices = [];
                busy = false;
                render();
              }, 820)
            );
          }
        }
      });
    });
  };

  api.audio.playVoice('guide_memory', '翻翻找朋友！');
  render();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      shell.wrap.remove();
    },
  };
}
