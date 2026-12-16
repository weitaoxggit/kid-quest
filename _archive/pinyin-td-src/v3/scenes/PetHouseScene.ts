import type { AudioDirector } from '../../quest/audio/AudioDirector';
import {
  feedPetFruit,
  PET_STAGE_THRESHOLDS,
  type V3Save,
} from '../core/SaveStore';
import { V3_LEVELS } from '../data/islands';
import { renderArt, renderPetStageSvg } from '../render/Artwork';
import type { JuiceFX } from '../render/JuiceFX';

const STAGE_NAMES = [
  '魔法蛋蛋（喂果子孵化吧！）',
  '咔嚓！蛋壳裂开啦！',
  '小萌怪破壳而出！',
  '活力小怪兽长高啦！',
  '彩虹王冠大英雄！',
];

export interface PetHouseOptions {
  save: V3Save;
  audio: AudioDirector;
  fx: JuiceFX;
  onSaveChanged: (save: V3Save) => void;
  onBack: () => void;
}

export function mountPetHouse(host: HTMLElement, opts: PetHouseOptions): { destroy(): void } {
  let save = opts.save;
  const allStickers = [...new Set(V3_LEVELS.map((l) => l.rewardStickerId))].slice(0, 20);

  const wrap = document.createElement('div');
  wrap.className = 'v3-scene';

  const render = () => {
    const nextIdx = Math.min(PET_STAGE_THRESHOLDS.length - 1, save.petStage + 1);
    const nextGoal = PET_STAGE_THRESHOLDS[nextIdx]!;
    const progressText =
      save.petStage >= 4
        ? `已经进化到最高阶段！（共喂 ${save.petFedCount} 颗能量果）`
        : `再喂 ${Math.max(0, nextGoal - save.petFedCount)} 颗能量果就会进化！`;

    wrap.innerHTML = `
      <div class="v3-scene-hud">
        <button type="button" class="v3-btn" data-gesture-target data-act="back">← 回地图</button>
        <div class="v3-prompt-pill">🥚 宠物小屋与贴纸本</div>
        <div class="v3-prompt-pill">🍎 能量果：${save.energyFruits}</div>
      </div>

      <div class="v3-scene-body">
        <div class="v3-pet-layout">
          <div class="v3-pet-stage-card">
            <div class="v3-pet-visual">${renderPetStageSvg(save.petStage)}</div>
            <h2 style="margin:8px 0 6px;font-size:28px">${STAGE_NAMES[save.petStage]}</h2>
            <p style="margin:0 0 18px;font-size:20px;opacity:0.85">${progressText}</p>
            <button type="button" class="v3-btn is-green" data-gesture-target data-act="feed"
              ${save.energyFruits <= 0 ? 'disabled style="opacity:0.55"' : ''}>
              🍎 喂一颗能量果
            </button>
          </div>

          <div class="v3-sticker-book">
            <h2 style="margin:0 0 8px;font-size:28px">✨ 我的贴纸本（${save.stickers.length} / ${allStickers.length}）</h2>
            <div class="v3-sticker-grid">
              ${allStickers
                .map((sid) => {
                  const unlocked = save.stickers.includes(sid);
                  return `<div class="v3-sticker-slot ${unlocked ? 'is-unlocked' : 'is-empty'}">
                    ${unlocked ? renderArt(sid) : '<span style="font-size:28px">?</span>'}
                  </div>`;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    wrap.querySelector('[data-act="back"]')?.addEventListener('click', () => {
      opts.fx.playSfx('tap');
      opts.onBack();
    });

    wrap.querySelector('[data-act="feed"]')?.addEventListener('click', (e) => {
      const res = feedPetFruit();
      if (!res.fed) {
        opts.fx.playSfx('gentle');
        opts.audio.playVoice('oops', '去闯关赚更多能量果吧！');
        return;
      }
      save = res.save;
      opts.onSaveChanged(save);
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      opts.fx.burst(r.left + r.width / 2, r.top - 40, res.evolved ? 32 : 16, res.evolved ? 'confetti' : 'star');
      opts.fx.playSfx(res.evolved ? 'chest' : 'chew');
      opts.audio.playVoice(res.evolved ? 'yay' : 'feed_yum', res.evolved ? '哇！小怪兽进化啦！' : '啊呜！真好吃！');
      render();
    });
  };

  host.innerHTML = '';
  host.appendChild(wrap);
  render();

  return {
    destroy() {
      wrap.remove();
    },
  };
}
