import { getItemsForAge, resolveTokenAudioId } from '../core/CurriculumRegistry';
import { AGE_PROFILES } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import type { GestureZone } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';
import { createSceneTimers, pickChoiceSlots, playItemCue } from './SceneShared';

const ZONES: readonly GestureZone[] = ['left', 'center', 'right'];

function mapOptionZones(count: number): readonly GestureZone[] {
  return count === 2 ? ['left', 'right'] : ZONES;
}

/**
 * Mount ECE Scene: Shadow & Pictograph Riddle Match (GCompris silhouette + Hongen pictograph morphing).
 * - Displays dark mystery silhouette + verbal/pictorial clue.
 * - Children move Left/Center/Right + pat (or pinch/click/speak/1-3 keys) to unveil full-color character.
 */
export function mountShadowMatch(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  let cancelCue: (() => void) | null = null;
  let asrGen = 0;
  let activeZone: GestureZone = 'left';
  const timers = createSceneTimers(() => destroyed);

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-shadow';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回关卡列表">← 返回</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🔍 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div class="quest-shadow-stage">
      <div class="candy-card quest-shadow-showcase" data-shadow-box>
        <div class="quest-shadow-silhouette" data-silhouette></div>
        <div class="quest-clue-banner" data-clue></div>
      </div>
      <div class="quest-shadow-choices" data-choices></div>
      <div class="quest-hint-footer" data-status>👂 先听提示声音，再拍一拍对应的答案卡！</div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const shadowBox = wrap.querySelector<HTMLElement>('[data-shadow-box]')!;
  const silhouetteEl = wrap.querySelector<HTMLElement>('[data-silhouette]')!;
  const clueEl = wrap.querySelector<HTMLElement>('[data-clue]')!;
  const choicesEl = wrap.querySelector<HTMLElement>('[data-choices]')!;
  const statusEl = wrap.querySelector<HTMLElement>('[data-status]')!;
  const coach = mountGestureCoach(wrap, 'shadow', {
    onIdle: () => {
      const item = items[idx];
      if (item && !roundLocked) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    },
  });

  const choiceMap = new Map<GestureZone, HTMLButtonElement>();

  const highlightZone = (zone: GestureZone) => {
    activeZone = zone;
    for (const [z, btn] of choiceMap) {
      if (z === zone) btn.dataset.zoneActive = 'true';
      else delete btn.dataset.zoneActive;
    }
  };

  const renderRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    roundLocked = false;
    asrGen += 1;
    const myAsrGen = asrGen;
    api.asr.stop();
    cancelCue?.();

    const item = items[idx]!;
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    delete shadowBox.dataset.revealed;
    silhouetteEl.className = 'quest-shadow-silhouette';
    silhouetteEl.innerHTML = cartoonArt(item.illustrationId);
    clueEl.textContent = `💡 ${item.clueText ?? item.hanzi?.mnemonic ?? item.promptText}`;
    statusEl.textContent = '👂 听听是谁躲在影子里？移手到下面卡片拍一下！';

    const choices = pickChoiceSlots(item, ageProfile.optionCount, idx);
    const zoneOrder = mapOptionZones(choices.length);
    choicesEl.replaceChildren();
    choiceMap.clear();

    choices.forEach((choiceValue, i) => {
      const zone = zoneOrder[i] ?? 'right';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'candy-card quest-shadow-choice';
      btn.dataset.shadowChoice = String(i);
      btn.dataset.zone = zone;
      btn.dataset.value = choiceValue;
      btn.innerHTML = `
        <span class="quest-shadow-choice-text">${choiceValue}</span>
        <span class="quest-shadow-choice-badge">${zone === 'left' ? '👈 左' : zone === 'right' ? '👉 右' : '✋ 中'}</span>
      `;
      btn.addEventListener('click', () => handlePick(zone));
      choicesEl.appendChild(btn);
      choiceMap.set(zone, btn);
    });

    highlightZone(zoneOrder[0]!);

    cancelCue = playItemCue(api, item, ageProfile.speechRate, timers, () => {
      if (destroyed || roundLocked || myAsrGen !== asrGen) return;
      statusEl.textContent = '✋ 手向左/右移动选中答案后下拍，或大声说出答案！';
      void (async () => {
        const available = await api.asr.isAvailable();
        if (!available || destroyed || roundLocked || myAsrGen !== asrGen) return;
        const hit = await api.asr.listenForCandidates(choices, 7000);
        if (!hit || destroyed || roundLocked || myAsrGen !== asrGen) return;
        const matchedValue = choices[hit.index];
        const matchedZone = Array.from(choiceMap.entries()).find(([, el]) => el.dataset.value === matchedValue)?.[0];
        if (matchedZone) handlePick(matchedZone);
      })();
    });
  };

  const handlePick = (zone: GestureZone) => {
    const item = items[idx];
    const btn = choiceMap.get(zone);
    if (!item || !btn || destroyed || roundLocked) return;

    highlightZone(zone);
    coach.notifyActivity();
    const picked = btn.dataset.value ?? '';

    if (picked === item.targetValue) {
      roundLocked = true;
      api.asr.stop();
      shadowBox.dataset.revealed = 'true';
      silhouetteEl.classList.add('is-revealed');
      btn.dataset.matched = 'true';
      api.audio.playSfx('sparkle');
      api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
      api.stage3d.setDoudouMood('celebrate', 1.2);
      statusEl.textContent = `✨ 揭晓啦！它就是「${item.targetValue}」！`;
      idx += 1;
      timers.schedule(renderRound, 950);
    } else {
      btn.classList.remove('is-wobble');
      void btn.offsetWidth;
      btn.classList.add('is-wobble');
      const altId = resolveTokenAudioId(picked, item);
      if (altId) {
        api.audio.playTarget(altId, picked, ageProfile.speechRate);
      } else {
        api.audio.playSfx('bounce');
      }
      statusEl.textContent = `这是「${picked}」，再看看影子的形状猜一猜！`;
    }
  };

  const unsubZone = api.input.on('zone', ({ zone }) => {
    if (roundLocked || destroyed) return;
    if (choiceMap.has(zone)) {
      highlightZone(zone);
      return;
    }
    if (choiceMap.size === 2) {
      highlightZone(zone === 'left' ? 'left' : 'right');
    }
  });

  const unsubPat = api.input.on('pat', ({ zone }) => {
    if (roundLocked || destroyed) return;
    const z = choiceMap.has(zone) ? zone : activeZone;
    if (choiceMap.has(z)) handlePick(z);
  });

  const unsubPinch = api.input.on('pinchStart', () => {
    if (roundLocked || destroyed) return;
    if (choiceMap.has(activeZone)) handlePick(activeZone);
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || roundLocked || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const zones = Array.from(choiceMap.keys());
    if (e.key === '1' || e.key === 'ArrowLeft') {
      const z = zones[0];
      if (z) handlePick(z);
    } else if (e.key === '2' || e.key === 'ArrowDown') {
      const z = zones[1];
      if (z) handlePick(z);
    } else if (e.key === '3' || e.key === 'ArrowRight') {
      const z = zones[zones.length - 1];
      if (z) handlePick(z);
    }
  };

  window.addEventListener('keydown', onKeyDown);
  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    const item = items[idx];
    if (item && !roundLocked) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
  });

  renderRound();

  return {
    destroy() {
      destroyed = true;
      asrGen += 1;
      cancelCue?.();
      api.asr.stop();
      timers.clearAll();
      unsubZone();
      unsubPat();
      unsubPinch();
      window.removeEventListener('keydown', onKeyDown);
      coach.destroy();
      wrap.remove();
    },
  };
}
