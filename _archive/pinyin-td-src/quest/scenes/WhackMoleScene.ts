import { getItemsForAge, resolveTokenAudioId } from '../core/CurriculumRegistry';
import { AGE_PROFILES } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import type { GestureZone } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';
import { createSceneTimers, pickChoiceSlots, playItemCue } from './SceneShared';

const ZONES: readonly GestureZone[] = ['left', 'center', 'right'];

function slotToZone(slotCount: number, choiceIdx: number): GestureZone {
  if (slotCount === 2) {
    return choiceIdx === 0 ? 'left' : 'right';
  }
  return ZONES[choiceIdx] ?? 'center';
}

/**
 * Mount ECE Scene: Auditory Whack-a-Mole (GCompris auditory discrimination + gross-motor pat).
 * - Junior: 2 wide mounds (left/right); Middle/Senior: 3 mounds (left/center/right).
 * - Responds to spatial zone + downward `pat`, `pinchStart`, click, keyboard 1-3, and post-cue ASR.
 */
export function mountWhackMole(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  let cancelCue: (() => void) | null = null;
  let asrGen = 0;
  let activeZone: GestureZone = 'center';
  const timers = createSceneTimers(() => destroyed);

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-whack';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回关卡列表">← 返回</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🔨 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div class="quest-whack-stage">
      <div class="quest-clue-banner" data-clue hidden></div>
      <div class="quest-whack-field" data-field></div>
      <div class="quest-hint-footer" data-status>👂 先听声音，把手移到地鼠上方往下拍！</div>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const clueEl = wrap.querySelector<HTMLElement>('[data-clue]')!;
  const fieldEl = wrap.querySelector<HTMLElement>('[data-field]')!;
  const statusEl = wrap.querySelector<HTMLElement>('[data-status]')!;
  const coach = mountGestureCoach(wrap, 'whack', {
    onIdle: () => {
      const item = items[idx];
      if (item && !roundLocked) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    },
  });

  const activeZonesMap = new Map<GestureZone, HTMLButtonElement>();

  const highlightZone = (zone: GestureZone) => {
    activeZone = zone;
    for (const [z, btn] of activeZonesMap) {
      if (z === zone) {
        btn.dataset.zoneActive = 'true';
      } else {
        delete btn.dataset.zoneActive;
      }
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
    if (item.clueText) {
      clueEl.hidden = false;
      clueEl.textContent = `💡 ${item.clueText}`;
    } else {
      clueEl.hidden = true;
    }
    statusEl.textContent = '👂 认真听目标音，然后拍打对应的小地鼠！';

    const choices = pickChoiceSlots(item, ageProfile.optionCount, idx);
    fieldEl.replaceChildren();
    activeZonesMap.clear();

    ZONES.forEach((zone, holeIdx) => {
      const moundWrap = document.createElement('div');
      moundWrap.className = 'quest-mole-hole';
      moundWrap.dataset.holeZone = zone;

      const choiceIdx = choices.length === 2 ? (zone === 'left' ? 0 : zone === 'right' ? 1 : -1) : holeIdx;
      const choiceValue = choiceIdx >= 0 ? choices[choiceIdx] : undefined;

      if (!choiceValue) {
        moundWrap.classList.add('is-sleeping');
        moundWrap.innerHTML = `<div class="quest-mole-hill">💤</div>`;
        fieldEl.appendChild(moundWrap);
        return;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quest-mole-btn';
      btn.dataset.mound = String(holeIdx);
      btn.dataset.zone = zone;
      btn.dataset.value = choiceValue;
      const art = choiceValue === item.targetValue ? cartoonArt(item.illustrationId) : cartoonArt('star');
      btn.innerHTML = `
        <span class="quest-mallet-badge" aria-hidden="true">🔨</span>
        <div class="quest-mole-pop">
          <div class="quest-mole-art">${art}</div>
          <span class="quest-mole-token">${choiceValue}</span>
        </div>
        <div class="quest-mole-hill"></div>
      `;
      btn.addEventListener('click', () => handleWhack(zone));
      moundWrap.appendChild(btn);
      fieldEl.appendChild(moundWrap);
      activeZonesMap.set(zone, btn);
    });

    highlightZone(choices.length === 2 ? 'left' : 'center');

    cancelCue = playItemCue(api, item, ageProfile.speechRate, timers, () => {
      if (destroyed || roundLocked || myAsrGen !== asrGen) return;
      statusEl.textContent = '👋 伸手向左/中/右挥拍，或大声读出答案！';
      void (async () => {
        const available = await api.asr.isAvailable();
        if (!available || destroyed || roundLocked || myAsrGen !== asrGen) return;
        const hit = await api.asr.listenForCandidates(choices, 7000);
        if (!hit || destroyed || roundLocked || myAsrGen !== asrGen) return;
        const matchedValue = choices[hit.index];
        const matchedZone = Array.from(activeZonesMap.entries()).find(([, el]) => el.dataset.value === matchedValue)?.[0];
        if (matchedZone) handleWhack(matchedZone);
      })();
    });
  };

  const handleWhack = (zone: GestureZone) => {
    const item = items[idx];
    const btn = activeZonesMap.get(zone);
    if (!item || !btn || destroyed || roundLocked) return;

    highlightZone(zone);
    coach.notifyActivity();
    const picked = btn.dataset.value ?? '';

    if (picked === item.targetValue) {
      roundLocked = true;
      api.asr.stop();
      btn.dataset.whackHit = 'true';
      api.audio.playSfx('sparkle');
      api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
      api.stage3d.setDoudouMood('celebrate', 1.2);
      statusEl.textContent = `🎉 拍对啦！是 ${item.targetValue}！`;
      idx += 1;
      timers.schedule(renderRound, 850);
    } else {
      btn.classList.remove('is-wobble');
      void btn.offsetWidth;
      btn.classList.add('is-wobble');
      const altAudioId = resolveTokenAudioId(picked, item);
      if (altAudioId) {
        api.audio.playTarget(altAudioId, picked, ageProfile.speechRate);
      } else {
        api.audio.playSfx('bounce');
      }
      statusEl.textContent = `这是「${picked}」，再听一次找「${item.targetValue}」哦！`;
    }
  };

  const unsubZone = api.input.on('zone', ({ zone }) => {
    if (roundLocked || destroyed) return;
    if (activeZonesMap.has(zone)) {
      highlightZone(zone);
      return;
    }
    if (activeZonesMap.size === 2) {
      highlightZone(zone === 'left' ? 'left' : 'right');
    }
  });

  const unsubPat = api.input.on('pat', ({ zone }) => {
    if (roundLocked || destroyed) return;
    const targetZone = activeZonesMap.has(zone) ? zone : activeZone;
    if (activeZonesMap.has(targetZone)) {
      handleWhack(targetZone);
    }
  });

  const unsubPinch = api.input.on('pinchStart', () => {
    if (roundLocked || destroyed) return;
    if (activeZonesMap.has(activeZone)) {
      handleWhack(activeZone);
    }
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || roundLocked || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const activeEntries = Array.from(activeZonesMap.keys());
    if (e.key === '1' || e.key === 'ArrowLeft') {
      const z = activeEntries[0];
      if (z) handleWhack(z);
    } else if (e.key === '2' || e.key === 'ArrowDown') {
      const z = activeEntries.length === 2 ? activeEntries[1] : activeEntries[1];
      if (z) handleWhack(z);
    } else if (e.key === '3' || e.key === 'ArrowRight') {
      const z = activeEntries[activeEntries.length - 1];
      if (z) handleWhack(z);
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
