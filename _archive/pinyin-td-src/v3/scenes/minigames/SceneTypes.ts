import type { AudioDirector } from '../../../quest/audio/AudioDirector';
import type { VoiceAsrBridge } from '../../../quest/input/VoiceAsrBridge';
import type { V3Save } from '../../core/SaveStore';
import type { V3LevelDef } from '../../data/islands';
import type { HandEngine } from '../../multimodal/HandEngine';
import type { JuiceFX } from '../../render/JuiceFX';
import { renderArt, renderDoudouSvg } from '../../render/Artwork';

export interface V3SceneHandle {
  destroy(): void;
}

export interface V3SceneApi {
  level: V3LevelDef;
  save: V3Save;
  audio: AudioDirector;
  asr: VoiceAsrBridge;
  hand: HandEngine;
  fx: JuiceFX;
  onSpeakSuccess: () => void;
  onRecordWeak: (itemId: string, delta: 1 | -1) => void;
  onComplete: (stars: number) => void;
  onExit: () => void;
}

const GESTURE_COACH_LABEL: Record<V3LevelDef['gestureHint'], string> = {
  tap_pat: '✋ 左右挥手拍一拍，或直接点按',
  speak: '🎤 听示范，大声读出来（也可点泡泡）',
  slide: '✨ 点两张卡，让它们撞在一起！',
  trace: '☝️ 跟着闪亮笔画描一描',
  fingers: '🖐️ 伸出对应手指，或点果子数一数',
  tilt: '🤲 倾斜手掌（或方向键）滚向宝箱',
  slice: '⚔️ 双手快速挥砍目标音果！',
  steer: '🚗 双手握方向盘左右转（或方向键）',
  clap: '👏 双手拍手打节拍（或点发光方块）',
};

export interface SceneShellParts {
  wrap: HTMLDivElement;
  body: HTMLDivElement;
  promptBtn: HTMLButtonElement;
  dotsEl: HTMLDivElement;
  coachEl: HTMLDivElement;
  setProgress: (idx: number, total: number) => void;
  setPrompt: (text: string) => void;
}

export function createSceneShell(host: HTMLElement, api: V3SceneApi, totalRounds: number): SceneShellParts {
  const wrap = document.createElement('div');
  wrap.className = 'v3-scene';
  wrap.innerHTML = `
    <div class="v3-scene-hud">
      <button type="button" class="v3-btn" data-act="exit">← 回地图</button>
      <button type="button" class="v3-prompt-pill" data-act="replay">🔊 <span class="v3-prompt-text">${api.level.title}</span></button>
      <div class="v3-progress-dots" aria-label="进度"></div>
    </div>
    <div class="v3-scene-body"></div>
    <div class="v3-coach-pill">
      <span style="width:42px;height:42px;display:inline-block">${renderDoudouSvg('idle')}</span>
      <span>${GESTURE_COACH_LABEL[api.level.gestureHint]}</span>
    </div>
  `;

  host.innerHTML = '';
  host.appendChild(wrap);

  const body = wrap.querySelector('.v3-scene-body') as HTMLDivElement;
  const promptBtn = wrap.querySelector('[data-act="replay"]') as HTMLButtonElement;
  const promptText = wrap.querySelector('.v3-prompt-text') as HTMLSpanElement;
  const dotsEl = wrap.querySelector('.v3-progress-dots') as HTMLDivElement;
  const coachEl = wrap.querySelector('.v3-coach-pill') as HTMLDivElement;

  wrap.querySelector('[data-act="exit"]')?.addEventListener('click', () => {
    api.fx.playSfx('tap');
    api.onExit();
  });

  const setProgress = (idx: number, total: number) => {
    dotsEl.innerHTML = Array.from({ length: total }, (_, i) => {
      const cls = i < idx ? 'is-done' : i === idx ? 'is-current' : '';
      return `<span class="v3-dot ${cls}"></span>`;
    }).join('');
  };

  setProgress(0, totalRounds);

  return {
    wrap,
    body,
    promptBtn,
    dotsEl,
    coachEl,
    setProgress,
    setPrompt(text: string) {
      promptText.textContent = text;
    },
  };
}

/**
 * ResultStars Victory Modal (inspired by pixijs/open-games ResultStars):
 * Sequential bouncing gold stars with staggered chime SFX, sunburst halo & reward reveal.
 */
export function openWinModal(
  host: HTMLElement,
  opts: {
    level: V3LevelDef;
    stars: number;
    fx: JuiceFX;
    audio: AudioDirector;
    onNext: () => void;
    onReplay: () => void;
    onMap: () => void;
  }
): { close(): void } {
  opts.fx.celebrate();
  opts.audio.playVoice('yay', `${opts.level.title}，通关啦！`);

  const timers: number[] = [];
  const backdrop = document.createElement('div');
  backdrop.className = 'v3-modal-backdrop';
  const bonusText = opts.level.milestoneChest ? '🎁 打开了惊喜宝箱！+3 颗能量果' : '🍎 获得 1 颗能量果 + 新贴纸！';
  backdrop.innerHTML = `
    <div class="v3-modal v3-win-modal" role="dialog" aria-label="通关奖励">
      <div class="v3-win-stars" aria-label="${opts.stars} 颗星">
        ${Array.from({ length: 3 }, (_, i) => {
          const earned = i < opts.stars;
          return `<span class="v3-win-star ${earned ? 'is-earned' : ''}" style="--star-delay:${i * 180}ms">${earned ? '★' : '☆'}</span>`;
        }).join('')}
      </div>
      <h2>${opts.level.title} 通关啦！</h2>
      <div class="v3-win-reward-wrap">${renderArt(opts.level.rewardStickerId)}</div>
      <p style="font-size:24px;margin:8px 0 22px">${bonusText}</p>
      <div class="v3-modal-row">
        <button type="button" class="v3-btn is-green" data-gesture-target data-act="next">▶ 下一关</button>
        <button type="button" class="v3-btn is-yellow" data-gesture-target data-act="replay">↻ 再玩一次</button>
        <button type="button" class="v3-btn" data-gesture-target data-act="map">🗺️ 回地图</button>
      </div>
    </div>
  `;

  // Staggered star pop SFX
  for (let i = 0; i < opts.stars; i += 1) {
    timers.push(
      window.setTimeout(() => {
        opts.fx.playSfx('pop');
      }, 140 + i * 190)
    );
  }

  const close = () => {
    timers.forEach((t) => window.clearTimeout(t));
    backdrop.remove();
  };
  backdrop.querySelector('[data-act="next"]')?.addEventListener('click', () => {
    opts.fx.playSfx('tap');
    close();
    opts.onNext();
  });
  backdrop.querySelector('[data-act="replay"]')?.addEventListener('click', () => {
    opts.fx.playSfx('tap');
    close();
    opts.onReplay();
  });
  backdrop.querySelector('[data-act="map"]')?.addEventListener('click', () => {
    opts.fx.playSfx('tap');
    close();
    opts.onMap();
  });

  host.appendChild(backdrop);
  return { close };
}
