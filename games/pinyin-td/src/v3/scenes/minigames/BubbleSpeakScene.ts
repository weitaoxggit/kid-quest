import { Graphics } from 'pixi.js';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { LiveMascotRig } from '../../engine/LiveMascotRig';
import { PixiStage } from '../../engine/PixiStage';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

const WAVE_COLORS = [0xff6b5b, 0xffd23f, 0x56cc7d, 0x4ab3ff, 0xa87bff, 0xff7ea8];

/**
 * Voice Bubble Speak (`bubble_speak`):
 * Enhanced with Chrome Music Lab-inspired live rainbow PixiJS soundwave visualizer
 * and a living Doudou mascot whose mouth opens in real time with microphone RMS!
 */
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
  let currentRms = 0;
  let waveStage: PixiStage | null = null;
  let doudouRig: LiveMascotRig | null = null;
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
    currentRms = 0;
    doudouRig?.setVoiceRms(0);
  };

  const cleanupVisuals = () => {
    waveStage?.destroy();
    waveStage = null;
    doudouRig?.destroy();
    doudouRig = null;
  };

  const renderRound = () => {
    if (destroyed) return;
    cleanupMic();
    cleanupVisuals();
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }

    locked = false;
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    shell.body.innerHTML = `
      <div class="v3-speak-arena">
        <div class="v3-speak-doudou-slot"></div>
        <button type="button" class="v3-bubble-giant" data-act="pop">
          <div style="width:130px;height:130px">${renderArt(item.artId)}</div>
          <div class="v3-card-token" style="font-size:52px;margin-top:4px">${item.targetValue}</div>
        </button>
      </div>
      <div class="v3-soundwave-host" aria-label="声波可视化"></div>
      <div class="v3-mic-ring" aria-label="声波倾听中">🎤</div>
      <div style="font-size:22px;opacity:0.88" class="v3-speak-status">先听豆豆示范读一遍…</div>
    `;

    const bubbleBtn = shell.body.querySelector<HTMLButtonElement>('[data-act="pop"]')!;
    const micRing = shell.body.querySelector<HTMLElement>('.v3-mic-ring')!;
    const statusEl = shell.body.querySelector<HTMLElement>('.v3-speak-status')!;
    const doudouSlot = shell.body.querySelector<HTMLElement>('.v3-speak-doudou-slot')!;
    const waveHost = shell.body.querySelector<HTMLElement>('.v3-soundwave-host')!;

    // Live Doudou listening & lip-syncing
    doudouRig = new LiveMascotRig({
      host: doudouSlot,
      kind: 'doudou',
      size: 138,
      initialState: 'talk',
      lowPower: api.save.qualityMode === 'tv',
    });
    doudouRig.setLookTarget(0.7, 0);

    // Chrome Music Lab-inspired rainbow soundwave bars in PixiJS
    const W = 520;
    const H = 76;
    const stage = new PixiStage({
      host: waveHost,
      width: W,
      height: H,
      className: 'v3-soundwave-canvas',
      lowPower: api.save.qualityMode === 'tv',
    });
    waveStage = stage;
    const waveGfx = new Graphics();
    stage.root.addChild(waveGfx);

    void stage.whenReady().then((ok) => {
      if (!ok || destroyed) return;
      stage.onTick((_dt, elapsed) => {
        waveGfx.clear();
        const barCount = 18;
        const barW = 16;
        const gap = 11;
        const startX = (W - (barCount * (barW + gap) - gap)) / 2;
        const energy = Math.max(0.12, currentRms * 2.2);
        for (let i = 0; i < barCount; i += 1) {
          const centerDist = Math.abs(i - (barCount - 1) / 2) / (barCount / 2);
          const env = 1 - centerDist * 0.55;
          const h = Math.max(
            12,
            (16 + Math.abs(Math.sin(elapsed * 7 + i * 0.55)) * 46 * energy) * env
          );
          const x = startX + i * (barW + gap);
          const y = (H - h) / 2;
          const color = WAVE_COLORS[i % WAVE_COLORS.length]!;
          waveGfx.roundRect(x, y, barW, h, 8).fill(color).stroke({ color: 0x4a342a, width: 2.5 });
        }
      });
    });

    const popBubble = (byVoice: boolean) => {
      if (locked || destroyed) return;
      locked = true;
      cleanupMic();
      if (byVoice) api.onSpeakSuccess();
      doudouRig?.setState('celebrate');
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

    const onLevel = (rms: number) => {
      currentRms = rms;
      micRing.style.setProperty('--rms', rms.toFixed(2));
      bubbleBtn.style.transform = `scale(${(1 + rms * 0.16).toFixed(2)})`;
      doudouRig?.setVoiceRms(rms);
    };

    const startDemoAndListen = () => {
      cleanupMic();
      cancelSeq?.();
      doudouRig?.setState('talk');
      statusEl.textContent = '先听豆豆读一遍～';
      cancelSeq = api.audio.playSequence(
        [
          { id: item.targetAudioId, text: item.targetValue, rate: profile.speechRate, pauseMs: 180 },
          { id: 'speak_now', text: '现在轮到你大声读出来！', pauseMs: 60 },
        ],
        () => {
          if (destroyed || locked) return;
          doudouRig?.setState('idle');
          statusEl.textContent = '🎤 大声读出来吹破泡泡！（也可以挥手/点泡泡）';
          const candidates = [item.targetValue, ...(item.speakAliases ?? [])];
          void api.asr
            .listenForCandidates(candidates, 6500, { onLevel })
            .then(async (res) => {
              if (destroyed || locked) return;
              if (res && res.index >= 0) {
                popBubble(true);
                return;
              }
              stopMonitor = await api.asr.startMicMonitor((rms) => {
                if (destroyed || locked) return;
                onLevel(rms);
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
      cleanupVisuals();
      unsubPat();
      unsubClap();
      window.removeEventListener('keydown', onKey);
      shell.wrap.remove();
    },
  };
}
