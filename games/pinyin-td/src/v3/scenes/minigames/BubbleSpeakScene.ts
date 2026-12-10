import { buildSessionItems } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

export function mountBubbleSpeak(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const profile = V3_AGE_PROFILES[api.save.ageBand];
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  let cancelSeq: (() => void) | null = null;
  let stopMonitor: (() => void) | null = null;
  let loudFrames = 0;
  const timers: number[] = [];

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (!destroyed) fn();
    }, ms);
    timers.push(id);
  };

  const cleanupMic = () => {
    api.asr.stop();
    stopMonitor?.();
    stopMonitor = null;
    loudFrames = 0;
  };

  const renderRound = () => {
    if (destroyed) return;
    cleanupMic();
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }

    locked = false;
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    shell.body.innerHTML = `
      <button type="button" class="v3-bubble-giant" data-act="pop">
        <div style="width:130px;height:130px">${renderArt(item.artId)}</div>
        <div class="v3-card-token" style="font-size:52px;margin-top:4px">${item.targetValue}</div>
      </button>
      <div class="v3-mic-ring" aria-label="声波倾听中">🎤</div>
      <div style="font-size:22px;opacity:0.85" class="v3-speak-status">先听豆豆示范读一遍…</div>
    `;

    const bubbleBtn = shell.body.querySelector<HTMLButtonElement>('[data-act="pop"]')!;
    const micRing = shell.body.querySelector<HTMLElement>('.v3-mic-ring')!;
    const statusEl = shell.body.querySelector<HTMLElement>('.v3-speak-status')!;

    const popBubble = (byVoice: boolean) => {
      if (locked || destroyed) return;
      locked = true;
      cleanupMic();
      if (byVoice) api.onSpeakSuccess();
      const r = bubbleBtn.getBoundingClientRect();
      bubbleBtn.style.transform = 'scale(1.28)';
      bubbleBtn.style.opacity = '0';
      api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 26, 'bubble');
      api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 16, 'star');
      api.fx.playSfx('pop');
      api.audio.playVoice('bubble_great', '哇！读得真响亮，泡泡破啦！');
      later(() => {
        roundIdx += 1;
        renderRound();
      }, 1150);
    };

    bubbleBtn.addEventListener('click', () => popBubble(false));

    const startDemoAndListen = () => {
      cleanupMic();
      cancelSeq?.();
      statusEl.textContent = '先听豆豆读一遍～';
      cancelSeq = api.audio.playSequence(
        [
          { id: item.targetAudioId, text: item.targetValue, rate: profile.speechRate, pauseMs: 180 },
          { id: 'speak_now', text: '现在轮到你大声读出来！', pauseMs: 60 },
        ],
        () => {
          if (destroyed || locked) return;
          statusEl.textContent = '🎤 大声读出来吹破泡泡！（也可以挥手/点泡泡）';
          const candidates = [item.targetValue, ...(item.speakAliases ?? [])];
          void api.asr
            .listenForCandidates(candidates, 6500, {
              onLevel: (rms) => {
                micRing.style.setProperty('--rms', rms.toFixed(2));
                bubbleBtn.style.transform = `scale(${(1 + rms * 0.14).toFixed(2)})`;
              },
            })
            .then(async (res) => {
              if (destroyed || locked) return;
              if (res && res.index >= 0) {
                popBubble(true);
                return;
              }
              // Fallback: lightweight volume monitor when ASR sidecar is offline
              stopMonitor = await api.asr.startMicMonitor((rms) => {
                if (destroyed || locked) return;
                micRing.style.setProperty('--rms', rms.toFixed(2));
                bubbleBtn.style.transform = `scale(${(1 + rms * 0.16).toFixed(2)})`;
                if (rms > 0.36) {
                  loudFrames += 1;
                  if (loudFrames >= 5) popBubble(true);
                }
              });
            });
        }
      );
    };

    shell.promptBtn.onclick = startDemoAndListen;
    startDemoAndListen();
  };

  // Wave/pat or clap fallback pops bubble cleanly without mouse
  const unsubPat = api.hand.on('pat', () => {
    if (!locked) shell.body.querySelector<HTMLButtonElement>('[data-act="pop"]')?.click();
  });
  const unsubClap = api.hand.on('clap', () => {
    if (!locked) shell.body.querySelector<HTMLButtonElement>('[data-act="pop"]')?.click();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      shell.body.querySelector<HTMLButtonElement>('[data-act="pop"]')?.click();
    }
  };
  window.addEventListener('keydown', onKey);

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      cancelSeq?.();
      cleanupMic();
      unsubPat();
      unsubClap();
      window.removeEventListener('keydown', onKey);
      shell.wrap.remove();
    },
  };
}
