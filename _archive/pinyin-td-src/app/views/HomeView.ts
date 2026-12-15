/**
 * 乐园大厅（DOM 版）
 * 布局参考：顶栏 + 左侧导航 + 分组大卡片 + 底部提示
 */
import { foxMascot, sunflower, memoryCards, puzzlePieces, whackMole, shadowPair, starIcon, handIcon, micBadgeIcon, bookIcon, homeIcon, parentIcon, clockIcon, checkIcon, backIcon } from '@/ui/icons';
import { todaySpeak, type SaveData } from '@/games/kit/save';
import { profileOf } from '@/games/kit/levels';

export type GameKey = 'pinyin' | 'memory' | 'puzzle' | 'whack' | 'shadow';

export interface HomeHandlers {
  play: (key: GameKey) => void;
  parent: () => void;
  companion: () => void;
  enableGesture: () => void;
  replayVoice: () => void;
  home: () => void;
}

export interface HomeOptions {
  gestureOn: boolean;
  gestureBusy: boolean;
  showGuide: boolean;
  save: SaveData;
}

interface CardDef {
  key: GameKey;
  title: string;
  desc: string;
  color: string;
  art: string;
  voice: string;
}

const CORE_GAMES: CardDef[] = [
  { key: 'pinyin', title: '拼音保卫战', desc: '答题种花，守住小花园', color: 'c-green', art: sunflower, voice: '拼音保卫战' },
  { key: 'memory', title: '记忆翻牌', desc: '翻开卡片，找出好朋友', color: 'c-orange', art: memoryCards, voice: '记忆翻牌' },
  { key: 'puzzle', title: '图形拼图', desc: '点一点，拼出完整图案', color: 'c-blue', art: puzzlePieces, voice: '图形拼图' },
];

const CHALLENGE_GAMES: CardDef[] = [
  {
    key: 'whack',
    title: '打地鼠',
    desc: '听一听，点出正确的字母',
    color: 'c-violet',
    art: whackMole,
    voice: '打地鼠',
  },
  {
    key: 'shadow',
    title: '影子配对',
    desc: '看影子，找出是哪一个',
    color: 'c-pink',
    art: shadowPair,
    voice: '影子配对',
  },
];

function totalStars(save: SaveData): number {
  return Object.values(save.stars).reduce((a, b) => a + (b || 0), 0);
}

function cardHtml(games: CardDef[], opts: HomeOptions, compact = false): string {
  return games
    .map(
      (g, i) => `
      <button class="game-card ${g.color} ${compact ? 'compact' : ''} rise-in" style="animation-delay:${0.05 + i * 0.07}s"
              data-gesture-target data-action="play" data-game="${g.key}" data-voice="${g.voice}">
        <div class="card-art">${g.art}</div>
        <div class="card-body">
          <h3>${g.title}</h3>
          <p>${g.desc}</p>
          <div class="card-stars">${starIcon()} ${opts.save.stars[g.key === 'pinyin' ? 'pinyin-td' : g.key] ?? 0}</div>
        </div>
        <span class="card-go">›</span>
      </button>`
    )
    .join('');
}

export function renderHome(root: HTMLElement, opts: HomeOptions, h: HomeHandlers): void {
  const stars = totalStars(opts.save);
  const profile = profileOf(opts.save.settings.level);
  const coreGames = CORE_GAMES.filter((g) => profile.games.includes(g.key));
  const challengeGames = CHALLENGE_GAMES.filter((g) => profile.games.includes(g.key));
  const spoken = todaySpeak();
  const gestureChip = opts.gestureBusy
    ? `<div class="pill mode-chip"><span class="dot-load"></span> 正在打开摄像头…</div>`
    : opts.gestureOn
      ? `<div class="pill mode-chip is-on" tabindex="0" role="button" data-gesture-target data-action="companion">${handIcon()} 手势已开启</div>`
      : `<div class="pill mode-chip" tabindex="0" role="button" data-gesture-target data-action="companion">${handIcon()} 点按模式</div>`;

  root.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <div class="brand-mark">${foxMascot('brand')}</div>
      <div class="brand-text">
        <strong>宝贝闯关</strong>
        <span>KID QUEST · 边玩边学</span>
      </div>
    </div>
    <div class="top-actions">
      <div class="pill" title="收集的星星">${starIcon()} <b>${stars}</b> 颗星</div>
      ${gestureChip}
      <button class="icon-btn" data-gesture-target data-action="parent">${parentIcon()} 家长</button>
    </div>
  </header>

  <div class="layout">
    <nav class="sidebar">
      <button class="nav-item is-active" data-gesture-target data-action="home">${homeIcon()}<span>乐园</span></button>
      <button class="nav-item" data-gesture-target data-action="play" data-game="pinyin">${sunflower}<span>拼音</span><span class="nav-badge">${opts.save.stars['pinyin-td'] ?? 0}</span></button>
      <button class="nav-item" data-gesture-target data-action="play" data-game="memory">${memoryCards}<span>翻牌</span><span class="nav-badge">${opts.save.stars.memory ?? 0}</span></button>
      <button class="nav-item" data-gesture-target data-action="play" data-game="puzzle">${puzzlePieces}<span>拼图</span><span class="nav-badge">${opts.save.stars.puzzle ?? 0}</span></button>
      <div class="sidebar-sep"></div>
      <button class="nav-item" data-gesture-target data-action="companion">${handIcon()}<span>玩伴</span></button>
      <button class="nav-item" data-gesture-target data-action="parent">${parentIcon()}<span>家长</span></button>
      <div class="sidebar-foot">
        <div class="foot-title">${handIcon()} 手势玩法</div>
        <p>把手放进画面，靠近大卡片停一下；捏一下手指就选中。</p>
        <div class="foot-ver">v0.5.0 · 分龄 / 多开口 / 拼音修正</div>
      </div>
    </nav>

    <main class="main">
      <section class="hero rise-in">
        <div class="hero-left">
          <h1>宝贝<em>乐园</em></h1>
          <p>${profile.label} · ${profile.tagline}</p>
        </div>
        <div class="welcome-card" tabindex="0" role="button" data-gesture-target data-action="voice">
          <div class="mascot">${foxMascot('wc')}</div>
          <div class="wc-text">
            <strong>嗨，小朋友！</strong>
            <span>点一点我，再听一遍欢迎语</span>
          </div>
        </div>
      </section>

      ${
        opts.showGuide
          ? `<section class="guide-banner rise-in">
              <div class="g-art">${handIcon()}</div>
              <div class="g-text">
                <strong>想用手势玩吗？</strong>
                <span>打开摄像头后，把手放进画面，靠近大卡片停一下就能选中；捏一下手指也可以。</span>
              </div>
              <div class="g-actions">
                <button class="btn primary" data-gesture-target data-action="enable-gesture">开启手势玩</button>
                <button class="btn ghost" data-gesture-target data-action="dismiss-guide">先点按</button>
              </div>
            </section>`
          : ''
      }

      <div class="group-head">
        ${bookIcon()}
        <h2>学习闯关</h2>
        <span>答对就有星星，集满可以换贴纸</span>
      </div>

      <section class="card-grid">
        ${cardHtml(coreGames, opts)}
      </section>

      <div class="group-head">
        ${starIcon()}
        <h2>今日小挑战</h2>
        <span>每个只要一分钟，点对了就过</span>
      </div>

      <section class="card-grid compact">
        ${cardHtml(challengeGames, opts, true)}
      </section>

      <section class="stat-row">
        <div class="stat-card"><div class="stat-ico">${starIcon()}</div><div><strong>${stars}</strong><span>星星总数</span></div></div>
        <div class="stat-card"><div class="stat-ico">${micBadgeIcon()}</div><div><strong>${spoken}</strong><span>今天开口次数</span></div></div>
        <div class="stat-card"><div class="stat-ico">${clockIcon()}</div><div><strong>${opts.save.settings.dailyMinutes} 分钟</strong><span>今天玩一会儿就休息</span></div></div>
      </section>

      <div class="tip-bar">
        <div class="tip-ico">${handIcon()}</div>
        <div class="tip-text">
          ${
            opts.gestureOn
              ? `<b>手势已开启：</b>把手放进画面，靠近大卡片停一下 = 选中；捏一下手指 = 马上确认；左右甩手 = 换一个。`
              : `<b>小提示：</b>点按也能玩。想让孩子自己动手，可以打开手势，用摄像头选游戏。`
          }
        </div>
        <span class="tip-spacer"></span>
        ${
          opts.gestureOn
            ? `<button class="mini-btn" data-gesture-target data-action="companion">玩伴设置</button>`
            : `<button class="mini-btn" data-gesture-target data-action="enable-gesture">开启手势玩</button>`
        }
      </div>
    </main>
  </div>`;

  bindHome(root, h);
}

function bindHome(root: HTMLElement, h: HomeHandlers): void {
  root.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
    el.addEventListener('click', () => {
      const action = el.dataset.action;
      switch (action) {
        case 'play': {
          const key = el.dataset.game as GameKey | undefined;
          if (key) h.play(key);
          break;
        }
        case 'parent':
          h.parent();
          break;
        case 'companion':
          h.companion();
          break;
        case 'enable-gesture':
          h.enableGesture();
          break;
        case 'dismiss-guide': {
          const banner = el.closest('.guide-banner');
          banner?.remove();
          break;
        }
        case 'voice':
          h.replayVoice();
          break;
        case 'task':
          void import('@/app/voice').then((m) =>
            m.say('和爸爸妈妈说一说，今天你认识了哪个字母呀')
          );
          break;
        case 'home':
          h.home();
          break;
      }
    });
  });

  // 卡片悬停读音（鼠标/手势经过时给一次语音反馈）
  root.querySelectorAll<HTMLElement>('.game-card[data-voice]').forEach((card) => {
    let last = 0;
    card.addEventListener('pointerenter', () => {
      const now = Date.now();
      if (now - last < 2500) return;
      last = now;
      void import('@/app/voice').then((m) => m.say(card.dataset.voice ?? ''));
    });
  });
}

export const HOME_ICONS = { bookIcon, backIcon, micBadgeIcon };
