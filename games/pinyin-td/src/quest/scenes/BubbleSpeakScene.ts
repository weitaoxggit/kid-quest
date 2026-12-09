import { getItemsForAge } from '../core/CurriculumRegistry';
import { AGE_PROFILES } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';
import { createSceneTimers, playItemCue } from './SceneShared';

const WAVE_BAR_COUNT = 12;

/**
 * Mount ECE Scene: Read-Along Rainbow Soap Bubbles (Khan Academy Kids read-along + live mic wave).
 * - Strictly finishes prompt/target playback BEFORE opening mic/ASR to prevent TTS self-triggering.
 * - Live SVG equalizer reacts to `onLevel(rms01)` via ASR or mic monitor; always offers pat/pinch/click pop fallback.
 */
export function mountBubbleSpeak(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  let listenActive = false;
  let cancelCue: (() => void) | null = null;
  let stopMonitor: (() => void) | null = null;
  let roundGen = 0;
  let loudHoldSince: number | null = null;
  const timers = createSceneTimers(() => destroyed);

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-bubble';
  const waveBarsHtml = Array.from({ length: WAVE_BAR_COUNT }, (_, i) => {
    const x = 14 + i * 18;
    return `<rect data-wave-bar="${i}" x="${x}" y="18" width="10" height="12" rx="5" fill="#66c4f4" stroke="#4a342a" stroke-width="1.5"/>`;
  }).join('');

  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回关卡列表">← 返回</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🫧 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div class="quest-bubble-stage">
      <div class="quest-mic-status" data-mic-status>👂 请先仔细听读音...</div>
      <button type="button" class="quest-hero-bubble" data-target-bubble>
        <div class="quest-bubble-art" data-bubble-art></div>
        <div class="quest-bubble-word" data-bubble-word></div>
        <div class="quest-bubble-sub" data-bubble-sub hidden></div>
      </button>
      <svg data-wave-svg class="quest-wave-svg" viewBox="0 0 240 48" width="280" height="56" aria-hidden="true">
        ${waveBarsHtml}
      </svg>
      <button type="button" class="candy-jelly-btn quest-blow-btn" data-blow-btn>💨 大声读或轻拍吹破泡泡！</button>
    </div>
  `;
  host.appendChild(wrap);

  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const micStatusEl = wrap.querySelector<HTMLElement>('[data-mic-status]')!;
  const targetBubble = wrap.querySelector<HTMLButtonElement>('[data-target-bubble]')!;
  const bubbleArtEl = wrap.querySelector<HTMLElement>('[data-bubble-art]')!;
  const bubbleWordEl = wrap.querySelector<HTMLElement>('[data-bubble-word]')!;
  const bubbleSubEl = wrap.querySelector<HTMLElement>('[data-bubble-sub]')!;
  const blowBtn = wrap.querySelector<HTMLButtonElement>('[data-blow-btn]')!;
  const waveBars = Array.from(wrap.querySelectorAll<SVGRectElement>('[data-wave-bar]'));
  const coach = mountGestureCoach(wrap, 'bubble', {
    onIdle: () => {
      const item = items[idx];
      if (item && !roundLocked) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    },
  });

  const renderWave = (rms01: number) => {
    const level = Math.max(0.05, Math.min(1, rms01));
    targetBubble.style.transform = `scale(${(1 + level * 0.14).toFixed(3)})`;
    waveBars.forEach((bar, i) => {
      const centerWeight = 1 - Math.abs(i - (WAVE_BAR_COUNT - 1) / 2) / (WAVE_BAR_COUNT / 1.5);
      const h = Math.round(10 + level * 32 * Math.max(0.35, centerWeight));
      const y = Math.round(24 - h / 2);
      bar.setAttribute('height', String(h));
      bar.setAttribute('y', String(y));
      bar.setAttribute('fill', level > 0.35 ? '#ffb938' : '#66c4f4');
    });
  };

  const cleanupMic = () => {
    listenActive = false;
    loudHoldSince = null;
    stopMonitor?.();
    stopMonitor = null;
    api.asr.stop();
  };

  const triggerPop = (byVoice: boolean) => {
    const item = items[idx];
    if (!item || destroyed || roundLocked) return;
    roundLocked = true;
    cleanupMic();
    coach.notifyActivity();

    targetBubble.dataset.popped = 'true';
    api.audio.playSfx('pop');
    api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    api.stage3d.setDoudouMood('celebrate', 1.2);
    micStatusEl.textContent = byVoice ? '🎤 发音太棒啦！泡泡嘭地飞走咯！' : '🫧 拍破大泡泡，读音真清晰！';
    timers.schedule(() => api.audio.playSfx('sparkle'), 150);

    idx += 1;
    timers.schedule(renderRound, 900);
  };

  const renderRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    roundLocked = false;
    roundGen += 1;
    const myGen = roundGen;
    cleanupMic();
    cancelCue?.();
    delete targetBubble.dataset.popped;
    renderWave(0.08);

    const item = items[idx]!;
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    micStatusEl.textContent = '👂 先仔细听，记住读音后再开口哦！';
    micStatusEl.dataset.listening = 'false';

    bubbleArtEl.innerHTML = cartoonArt(item.illustrationId);
    bubbleWordEl.textContent = item.targetValue;
    if (item.fusion) {
      bubbleSubEl.hidden = false;
      bubbleSubEl.textContent = `${item.fusion.left} + ${item.fusion.right} = ${item.fusion.result}`;
    } else {
      bubbleSubEl.hidden = true;
    }

    const candidates = [item.targetValue];
    if (item.fusion?.meaning) candidates.push(item.fusion.meaning);

    cancelCue = playItemCue(api, item, ageProfile.speechRate, timers, () => {
      if (destroyed || roundLocked || myGen !== roundGen) return;
      listenActive = true;
      micStatusEl.textContent = '🎤 轮到你啦！大声读出来或挥手拍泡泡！';
      micStatusEl.dataset.listening = 'true';

      const handleLevel = (rms01: number) => {
        if (destroyed || roundLocked || !listenActive || myGen !== roundGen) return;
        renderWave(rms01);
        const now = performance.now();
        if (rms01 >= 0.42) {
          if (loudHoldSince === null) loudHoldSince = now;
          if (now - loudHoldSince >= 380) {
            triggerPop(true);
          }
        } else {
          loudHoldSince = null;
        }
      };

      void (async () => {
        const available = await api.asr.isAvailable();
        if (destroyed || roundLocked || !listenActive || myGen !== roundGen) return;
        if (available) {
          const hit = await api.asr.listenForCandidates(candidates, 7500, { onLevel: handleLevel });
          if (hit && !destroyed && !roundLocked && myGen === roundGen) {
            triggerPop(true);
          }
          return;
        }
        if (typeof api.asr.startMicMonitor === 'function') {
          const stopFn = await api.asr.startMicMonitor(handleLevel);
          if (destroyed || roundLocked || !listenActive || myGen !== roundGen) {
            stopFn();
            return;
          }
          stopMonitor = stopFn;
        }
      })();
    });
  };

  const onAction = () => {
    if (!destroyed && !roundLocked) triggerPop(false);
  };

  targetBubble.addEventListener('click', onAction);
  blowBtn.addEventListener('click', onAction);

  const unsubPat = api.input.on('pat', onAction);
  const unsubPinch = api.input.on('pinchStart', onAction);

  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || roundLocked || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === '1') {
      e.preventDefault();
      onAction();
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
      roundGen += 1;
      cancelCue?.();
      cleanupMic();
      timers.clearAll();
      unsubPat();
      unsubPinch();
      window.removeEventListener('keydown', onKeyDown);
      coach.destroy();
      wrap.remove();
    },
  };
}
