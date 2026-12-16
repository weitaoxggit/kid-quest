import type { AudioDirector } from '../audio/AudioDirector';
import { levelsForSubject, type CurriculumLevel, type SubjectKey } from '../core/CurriculumRegistry';
import type { QuestSave } from '../core/SaveStore';
import type { QuestSceneHandle } from '../core/SceneManager';
import { cartoonArt } from './CandyKit';

export interface LobbyOptions {
  save: QuestSave;
  audio: AudioDirector;
  gestureState: string;
  initialSubject?: SubjectKey;
  onToggleGesture: () => void;
  onToggleSound: () => void;
  onOpenAlbum: () => void;
  onOpenParent: () => void;
  onExitApp?: () => void;
  onSubjectChange?: (subject: SubjectKey) => void;
  onEnterSubject: (subject: SubjectKey) => void;
  onStartLevel: (level: CurriculumLevel) => void;
}

const TABS: Array<{ key: SubjectKey; label: string; headline: string }> = [
  { key: 'pinyin', label: '拼音大冒险', headline: '拼一拼，合出魔法阳光豆！' },
  { key: 'hanzi', label: '汉字魔法屋', headline: '偏旁变变变，小手隔空写大字！' },
  { key: 'english', label: '英语小森林', headline: '听音接单词，和萌宠一起冒险！' },
  { key: 'arcade', label: '体感游乐场', headline: '比比手指，划出音乐小山坡！' },
];

export function mountLobby(host: HTMLElement, opts: LobbyOptions): QuestSceneHandle {
  let activeSubject: SubjectKey = opts.initialSubject ?? 'pinyin';
  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-lobby';
  const gestureLabel =
    opts.gestureState === 'ready'
      ? '✋ 手势已开启'
      : opts.gestureState === 'loading'
        ? '⌛ 手势开启中…'
        : opts.gestureState === 'error'
          ? '📷 再试开手势'
          : '🖐️ 开启手势';

  wrap.innerHTML = `
    <header class="quest-topbar">
      <div>
        <h1 class="quest-title">学习融合大作战</h1>
        <div class="quest-subtitle"></div>
      </div>
      <div class="quest-icon-row">
        <button type="button" class="quest-pill-badge ${opts.gestureState === 'ready' ? 'is-active' : ''}" data-gesture title="摄像头手势控制">
          <span>${gestureLabel}</span>
        </button>
        <button type="button" class="quest-circle-btn ${opts.save.soundOn ? 'is-active' : ''}" data-sound aria-label="声音开关">${opts.save.soundOn ? '🔊' : '🔇'}</button>
        <button type="button" class="quest-circle-btn" data-album aria-label="贴纸图鉴">📖</button>
        <button type="button" class="quest-circle-btn" data-parent aria-label="家长设置">⚙️</button>
        <button type="button" class="quest-circle-btn quest-exit-btn" data-exit-app aria-label="退出游戏">🚪 退出</button>
      </div>
    </header>
    <nav class="quest-nav-glass" aria-label="学习主题">
      ${TABS.map((t) => `<button type="button" class="quest-tab-btn" data-subject="${t.key}">${t.label}</button>`).join('')}
    </nav>
    <div class="candy-cards-row"></div>
    <div style="text-align:center;padding-bottom:18px">
      <button type="button" class="quest-pill-badge" data-more></button>
    </div>
  `;

  const subtitleEl = wrap.querySelector<HTMLElement>('.quest-subtitle')!;
  const cardsRowEl = wrap.querySelector<HTMLElement>('.candy-cards-row')!;
  const moreBtn = wrap.querySelector<HTMLButtonElement>('[data-more]')!;
  const tabBtns = Array.from(wrap.querySelectorAll<HTMLButtonElement>('[data-subject]'));

  let lastSpokenAt = -Infinity;
  const speakCard = (lvl: CurriculumLevel) => {
    const now = performance.now();
    if (now - lastSpokenAt < 2200) return;
    lastSpokenAt = now;
    opts.audio.playVoice(lvl.items[0]?.promptAudioId ?? 'pick', lvl.title);
  };

  const updateSubjectView = () => {
    const tabMeta = TABS.find((t) => t.key === activeSubject)!;
    const levels = levelsForSubject(activeSubject, opts.save.ageBand).slice(0, 3);

    subtitleEl.textContent = tabMeta.headline;
    moreBtn.textContent = `查看全部 ${tabMeta.label} 关卡 →`;
    for (const btn of tabBtns) {
      btn.classList.toggle('is-active', btn.dataset.subject === activeSubject);
    }

    cardsRowEl.innerHTML = levels
      .map(
        (lvl, idx) => `
        <article class="candy-card" data-level-id="${lvl.id}" data-gesture-target role="button" tabindex="0">
          <span class="candy-order-dot">${idx + 1}</span>
          <span class="candy-capsule-tag">${lvl.badgeText}</span>
          <div class="candy-art-box">${cartoonArt(lvl.items[0]?.illustrationId ?? 'pea')}</div>
          <span class="candy-hand-cue" aria-hidden="true">👆</span>
          <h3>${lvl.title}</h3>
          <span class="candy-chip">${lvl.tagText}</span>
          <button type="button" class="candy-jelly-btn" data-play="${lvl.id}">开始冒险 ▶</button>
        </article>`
      )
      .join('');

    cardsRowEl.querySelectorAll<HTMLElement>('.candy-card[data-level-id]').forEach((card) => {
      const id = card.dataset.levelId!;
      const lvl = levels.find((l) => l.id === id);
      if (!lvl) return;
      const activate = () => {
        opts.audio.playSfx('tap');
        opts.onStartLevel(lvl);
      };
      card.addEventListener('mouseenter', () => speakCard(lvl));
      card.addEventListener('quest:gesture-hover', () => speakCard(lvl));
      card.addEventListener('click', activate);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
      const btn = card.querySelector<HTMLButtonElement>('[data-play]');
      if (btn) {
        btn.addEventListener('quest:gesture-hover', (e) => {
          e.stopPropagation();
          speakCard(lvl);
        });
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          activate();
        });
      }
    });
  };

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      opts.audio.playSfx('tap');
      activeSubject = btn.dataset.subject as SubjectKey;
      opts.onSubjectChange?.(activeSubject);
      const tabMeta = TABS.find((t) => t.key === activeSubject);
      if (tabMeta) opts.audio.playVoice('pick', tabMeta.label);
      updateSubjectView();
    });
  }

  moreBtn.addEventListener('click', () => {
    opts.audio.playSfx('tap');
    opts.onEnterSubject(activeSubject);
  });
  wrap.querySelector('[data-gesture]')?.addEventListener('click', () => {
    opts.audio.playSfx('tap');
    opts.onToggleGesture();
  });
  wrap.querySelector('[data-sound]')?.addEventListener('click', () => opts.onToggleSound());
  wrap.querySelector('[data-album]')?.addEventListener('click', () => opts.onOpenAlbum());
  wrap.querySelector('[data-parent]')?.addEventListener('click', () => opts.onOpenParent());
  wrap.querySelector('[data-exit-app]')?.addEventListener('click', () => {
    opts.audio.playSfx('tap');
    opts.onExitApp?.();
  });

  updateSubjectView();
  host.appendChild(wrap);
  return {
    destroy() {
      wrap.innerHTML = '';
      wrap.remove();
    },
  };
}
