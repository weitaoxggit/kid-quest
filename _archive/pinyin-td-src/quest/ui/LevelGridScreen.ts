import type { AudioDirector } from '../audio/AudioDirector';
import { levelsForSubject, type CurriculumLevel, type SubjectKey } from '../core/CurriculumRegistry';
import type { QuestSave } from '../core/SaveStore';
import type { QuestSceneHandle } from '../core/SceneManager';
import { cartoonArt } from './CandyKit';

const SUBJECT_NAMES: Record<SubjectKey, string> = {
  pinyin: '拼音大冒险',
  hanzi: '汉字魔法屋',
  english: '英语小森林',
  arcade: '体感游乐场',
};

export interface LevelGridOptions {
  subject: SubjectKey;
  save: QuestSave;
  audio: AudioDirector;
  onBack: () => void;
  onSelectLevel: (level: CurriculumLevel) => void;
}

export function mountLevelGrid(host: HTMLElement, opts: LevelGridOptions): QuestSceneHandle {
  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-level-grid';
  const levels = levelsForSubject(opts.subject, opts.save.ageBand);

  const cardsHtml = levels
    .map((lvl, idx) => {
      const prevCleared = idx === 0 || Boolean(opts.save.clearedLevels[levels[idx - 1].id]);
      const unlocked = opts.save.unlockAllLevels || prevCleared;
      const cleared = opts.save.clearedLevels[lvl.id];
      return `
        <article class="candy-card ${unlocked ? '' : 'is-locked'}" ${unlocked ? `data-level-id="${lvl.id}" data-gesture-target role="button" tabindex="0"` : ''}>
          <span class="candy-order-dot">${idx + 1}</span>
          <span class="candy-capsule-tag">${lvl.badgeText}</span>
          <div class="candy-art-box">${cartoonArt(lvl.items[0]?.illustrationId ?? 'pea')}</div>
          <span class="candy-hand-cue" aria-hidden="true">👆</span>
          <h3>${lvl.title}</h3>
          <span class="candy-chip">${cleared ? `已通关 ${'★'.repeat(cleared.stars)}` : unlocked ? lvl.tagText : '先过上一关'}</span>
          <button type="button" class="candy-jelly-btn level-btn" data-level="${lvl.id}" ${unlocked ? '' : 'disabled'}>
            ${unlocked ? '开始冒险 ▶' : '先过上一关 🔒'}
          </button>
        </article>`;
    })
    .join('');

  wrap.innerHTML = `
    <header class="quest-topbar">
      <button type="button" class="quest-circle-btn quest-back-pill" data-back aria-label="返回大厅">← 返回</button>
      <h1 class="quest-title">${SUBJECT_NAMES[opts.subject]}</h1>
      <div class="quest-pill-badge">💧 ${opts.save.dewDrops}</div>
    </header>
    <div class="levels-grid-wrap">${cardsHtml}</div>
  `;

  wrap.querySelector('[data-back]')?.addEventListener('click', () => {
    opts.audio.playSfx('tap');
    opts.onBack();
  });

  let lastSpokenAt = -Infinity;
  const speakLevel = (lvl: CurriculumLevel) => {
    const now = performance.now();
    if (now - lastSpokenAt < 2200) return;
    lastSpokenAt = now;
    opts.audio.playVoice(lvl.items[0]?.promptAudioId ?? 'pick', lvl.title);
  };

  wrap.querySelectorAll<HTMLElement>('.candy-card[data-level-id]').forEach((card) => {
    const lvl = levels.find((l) => l.id === card.dataset.levelId);
    if (!lvl) return;
    const activate = () => {
      opts.audio.playSfx('tap');
      opts.onSelectLevel(lvl);
    };
    card.addEventListener('mouseenter', () => speakLevel(lvl));
    card.addEventListener('quest:gesture-hover', () => speakLevel(lvl));
    card.addEventListener('click', activate);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });

  wrap.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((btn) => {
    const lvl = levels.find((l) => l.id === btn.dataset.level);
    if (lvl && !btn.hasAttribute('disabled')) {
      btn.addEventListener('quest:gesture-hover', (e) => {
        e.stopPropagation();
        speakLevel(lvl);
      });
    }
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!lvl || btn.hasAttribute('disabled')) return;
      opts.audio.playSfx('tap');
      opts.onSelectLevel(lvl);
    });
  });

  host.appendChild(wrap);
  return {
    destroy() {
      wrap.innerHTML = '';
      wrap.remove();
    },
  };
}
