/** 声音森林 · 喂喂小怪兽：一个动词「喂」，5 回合，无失败 */
import { ANIMALS, type Animal } from '../art/animals';
import { Monster } from '../art/monster';
import { Mascot } from '../art/mascot';
import { svg } from '../art/palette';
import { butterfly, cloud, flower, shrub, tree, tuft } from '../art/garden';
import { playVoice, preloadVoice, stopVoice } from '../audio/voice';
import { LINES } from '../voice-lines';
import { boing, munch, nope, sparkle, whoosh, yay } from '../audio/sfx';
import { addPlay, addSticker, type KidSave } from '../save';
import { stickerById } from '../art/stickers';
import { puddingButton } from '../ui/button';
import { iconBack, iconReplay, iconHome, iconSound } from '../ui/icons';
import type { KidScene } from '../screens/island';

export interface FeedApi {
  onExit: () => void;
  scale: () => number;
}

const ROUNDS = 5;

export interface FeedOptions {
  levelId?: number;
  pool?: string[];
  rounds?: number;
  mode?: 'snd' | 'name' | 'mix';
  onWin?: (levelId: number) => void;
}

export function mountFeed(
  host: HTMLElement,
  save: KidSave,
  api: FeedApi,
  opts: FeedOptions = {}
): KidScene {
  const rounds = Math.max(1, opts.rounds ?? ROUNDS);
  const animalPool = (() => {
    const list = ANIMALS.filter((a) => !opts.pool || opts.pool.includes(a.id));
    return list.length >= 2 ? list : ANIMALS;
  })();
  const el = document.createElement('div');
  el.className = 'feed';
  el.dataset.game = 'forest';
  el.innerHTML = `
    ${forestBackdrop()}
    <header class="game-bar">
      <button class="game-back" type="button" data-act="back" aria-label="${opts.levelId ? '回关卡' : '回豆豆岛'}">${iconBack()}</button>
      <div class="pips" aria-hidden="true">${Array.from({ length: rounds }, () => '<span class="pip"></span>').join('')}</div>
      <button class="game-audio" type="button" data-act="again" aria-label="再听一遍">${iconReplay()}</button>
    </header>
    <div class="feed-question" aria-live="polite"><span class="q-icon">${iconSound(true)}</span><span class="q-text"></span></div>
    <div class="monster-host"></div>
    <div class="feed-plates"></div>
    <div class="feed-fox"><div class="fox-host"></div></div>
  `;
  host.appendChild(el);

  const monsterHost = el.querySelector<HTMLElement>('.monster-host')!;
  const platesHost = el.querySelector<HTMLElement>('.feed-plates')!;
  const questionEl = el.querySelector<HTMLElement>('.feed-question')!;
  const pips = Array.from(el.querySelectorAll<HTMLElement>('.pip'));
  const foxHost = el.querySelector<HTMLElement>('.fox-host')!;

  const monster = new Monster(monsterHost);
  const fox = new Mascot(foxHost, 'feed-mascot');

  let round = 0;
  let wrong = 0;
  let locked = true;
  let used = new Set<string>();
  let questionId = 'feed_intro';
  let current: { target: Animal; options: Animal[]; type: 'snd' | 'name' } | null = null;
  let idleTimer = 0;
  let nextTimer = 0;
  let over = false;
  const cleanups: Array<() => void> = [];

  (window as unknown as { __feed?: () => unknown }).__feed = () => ({
    round,
    target: current?.target.id,
    options: current?.options.map((a) => a.id),
    type: current?.type,
    q: questionId,
    used: [...used],
    plates: Array.from(platesHost.querySelectorAll<HTMLElement>('.plate')).map((x) => x.dataset.id),
  });

  const later = (fn: () => void, ms: number): number => {
    const t = window.setTimeout(fn, ms);
    cleanups.push(() => window.clearTimeout(t));
    return t;
  };

  const say = (id: string): void => {
    questionId = id;
    const text = LINES[id];
    if (text) {
      const label = questionEl.querySelector('.q-text');
      if (label) label.textContent = text;
      questionEl.classList.remove('is-show');
      void questionEl.offsetWidth;
      questionEl.classList.add('is-show');
    }
    playVoice(id);
  };

  const onVoiceStart = (): void => {
    fox.talk();
  };
  const onVoiceEnd = (): void => {
    fox.stopTalk();
  };
  window.addEventListener('kidquest:voice-start', onVoiceStart);
  window.addEventListener('kidquest:voice-end', onVoiceEnd);

  /* ---------- 开场 ---------- */
  const begin = (): void => {
    monster.rumble();
    say('feed_intro');
    later(() => startRound(), 720);
  };

  function startRound(): void {
    if (over) return;
    if (round >= rounds) {
      finish();
      return;
    }
    round++;
    wrong = 0;
    locked = false;
    current = makeQuestion(round);
    renderPlates(current);
    monster.reset();
    monster.rumble();
    say(`q_${current.type}_${current.target.id}`);
    armIdle();
    pips.forEach((p, i) => p.classList.toggle('is-on', i < round - 1));
  }

  function makeQuestion(r: number): { target: Animal; options: Animal[]; type: 'snd' | 'name' } {
    let target = animalPool.find((a) => !used.has(a.id));
    if (!target) {
      used = new Set();
      target = animalPool[r % animalPool.length]!;
    }
    used.add(target.id);
    const count =
      animalPool.length <= 2 ? 2 : animalPool.length === 3 ? (r <= 2 ? 2 : 3) : r <= 2 ? 2 : 3;
    const distractors = shuffle(animalPool.filter((a) => a.id !== target!.id)).slice(0, count - 1);
    const options = shuffle([target, ...distractors]);
    const type: 'snd' | 'name' =
      opts.mode === 'snd'
        ? 'snd'
        : opts.mode === 'name'
          ? 'name'
          : save.level === 'senior'
            ? 'name'
            : r <= 2
              ? 'snd'
              : 'name';
    return { target, options, type };
  }

  function renderPlates(q: { options: Animal[] }): void {
    platesHost.innerHTML = '';
    platesHost.dataset.count = String(q.options.length);
    q.options.forEach((animal, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'plate';
      b.dataset.id = animal.id;
      b.dataset.index = String(i);
      b.setAttribute('aria-label', animal.name);
      b.innerHTML = `<span class="plate-face">${animal.art}</span>`;
      b.addEventListener('click', () => choose(animal, b));
      platesHost.appendChild(b);
      // 入场：从下方弹入，错开 60ms
      b.animate(
        [
          { transform: 'translateY(70px) scale(.86)', opacity: 0 },
          { transform: 'translateY(-8px) scale(1.03)', opacity: 1, offset: 0.7 },
          { transform: 'translateY(0) scale(1)', opacity: 1 },
        ],
        { duration: 320, delay: i * 60, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' }
      );
    });
  }

  function choose(animal: Animal, plate: HTMLElement): void {
    if (locked || !current || over) return;
    if (animal.id === current.target.id) {
      locked = true;
      clearIdle();
      pips[round - 1]?.classList.add('is-on');
      flyToMonster(plate);
      later(() => {
        monster.openMouth();
        munch();
        monster.chew();
      }, 260);
      later(() => {
        monster.love();
        sparkle();
        yay();
        say('feed_yum');
        fox.cheer();
      }, 620);
      later(() => {
        platesHost.innerHTML = '';
        if (round >= rounds) finish();
        else startRound();
      }, 2100);
    } else {
      wrong++;
      boing();
      nope();
      plate.classList.remove('is-wrong');
      void plate.offsetWidth;
      plate.classList.add('is-wrong');
      monster.sad();
      say('feed_wrong');
      if (wrong === 2) {
        highlight();
        later(() => say('feed_point'), 900);
      }
      if (wrong >= 3) {
        locked = true;
        clearIdle();
        highlight();
        say('feed_demo');
        later(() => {
          const correct = current!.target;
          const btn = platesHost.querySelector<HTMLElement>(`[data-id="${correct.id}"]`);
          if (btn) {
            locked = false;
            choose(correct, btn);
          }
        }, 1300);
      }
    }
  }

  function highlight(): void {
    if (!current) return;
    const btn = platesHost.querySelector<HTMLElement>(`[data-id="${current.target.id}"]`);
    btn?.classList.add('is-hint');
  }

  function flyToMonster(plate: HTMLElement): void {
    const s = api.scale();
    const pr = plate.getBoundingClientRect();
    const mr = monsterHost.getBoundingClientRect();
    const dx = (mr.left + mr.width / 2 - (pr.left + pr.width / 2)) / s;
    const dy = (mr.top + mr.height * 0.65 - (pr.top + pr.height / 2)) / s;
    plate.style.pointerEvents = 'none';
    plate.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 130}px) scale(.86) rotate(-6deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(.22) rotate(12deg)`, opacity: 0.15 },
      ],
      { duration: 460, easing: 'cubic-bezier(.4,0,.55,1)', fill: 'forwards' }
    );
    whoosh();
  }

  function armIdle(): void {
    clearIdle();
    idleTimer = later(() => {
      if (locked || !current) return;
      highlight();
      say('feed_point');
    }, 9000);
  }

  function clearIdle(): void {
    window.clearTimeout(idleTimer);
    idleTimer = 0;
  }

  function finish(): void {
    over = true;
    locked = true;
    clearIdle();
    monster.love();
    yay();
    sparkle();
    say('feed_win');
    addPlay('feed', 1.5);
    if (opts.levelId) opts.onWin?.(opts.levelId);
    const fresh = addSticker('gulu');
    later(() => showResult(fresh), 1900);
  }

  function showResult(fresh: boolean): void {
    const sticker = stickerById('gulu');
    const layer = document.createElement('div');
    layer.className = 'feed-result';
    layer.innerHTML = `
      <div class="result-card">
        <div class="result-burst">${sticker?.art ?? ''}</div>
        <div class="result-title">${opts.levelId ? '过关啦！' : fresh ? '新贴纸！' : '又玩了一次！'}</div>
        <div class="result-sub">${opts.levelId ? `第 ${opts.levelId} 关完成` : '咕噜吃饱啦'}</div>
        <div class="result-actions"></div>
      </div>`;
    el.appendChild(layer);
    playVoice('sticker');
    const actions = layer.querySelector<HTMLElement>('.result-actions')!;
    actions.appendChild(
      puddingButton({ label: '再玩一次', tone: 'leaf', icon: iconReplay(), onTap: () => restart() })
    );
    actions.appendChild(
      puddingButton({
        label: opts.levelId ? '回关卡' : '回豆豆岛',
        tone: 'cream',
        icon: iconHome(),
        onTap: () => api.onExit(),
      })
    );
    layer.querySelector<HTMLElement>('.result-card')?.animate(
      [
        { transform: 'translateY(40px) scale(.9)', opacity: 0 },
        { transform: 'translateY(-8px) scale(1.02)', opacity: 1, offset: 0.7 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ],
      { duration: 420, easing: 'cubic-bezier(.2,1.4,.4,1)' }
    );
  }

  function restart(): void {
    el.querySelector('.feed-result')?.remove();
    over = false;
    round = 0;
    wrong = 0;
    used = new Set();
    pips.forEach((p) => p.classList.remove('is-on'));
    begin();
  }

  /* ---------- 输入 ---------- */
  el.querySelector('[data-act="back"]')?.addEventListener('click', () => api.onExit());
  el.querySelector('[data-act="again"]')?.addEventListener('click', () => {
    if (current) say(`q_${current.type}_${current.target.id}`);
    else say('feed_intro');
  });

  const onKey = (e: KeyboardEvent): void => {
    const buttons = Array.from(platesHost.querySelectorAll<HTMLButtonElement>('.plate'));
    if (!buttons.length) return;
    const idx = buttons.findIndex((b) => b === document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      buttons[(idx + 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
    } else if (/^[1-9]$/.test(e.key)) {
      const target = buttons[Number(e.key) - 1];
      target?.click();
    }
  };
  window.addEventListener('keydown', onKey);
  cleanups.push(() => window.removeEventListener('keydown', onKey));

  preloadVoice([
    'feed_intro',
    'feed_yum',
    'feed_wrong',
    'feed_point',
    'feed_win',
    ...ANIMALS.flatMap((a) => [`q_snd_${a.id}`, `q_name_${a.id}`]),
  ]);

  later(begin, 120);

  return {
    el,
    destroy() {
      over = true;
      cleanups.forEach((fn) => fn());
      window.removeEventListener('kidquest:voice-start', onVoiceStart);
      window.removeEventListener('kidquest:voice-end', onVoiceEnd);
      stopVoice();
      monster.destroy();
      fox.destroy();
      el.remove();
    },
  };
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function forestBackdrop(): string {
  return `
  <div class="feed-bg" aria-hidden="true">
    <div class="feed-sky"></div>
    ${svg(
      '0 0 1920 1080',
      `<defs>
        <radialGradient id="f-glow" cx=".5" cy=".5" r=".5">
          <stop offset="0" stop-color="#fffbe0" stop-opacity=".9"/>
          <stop offset="1" stop-color="#fffbe0" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="f-lawn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#a4dd74"/>
          <stop offset="1" stop-color="#6cba45"/>
        </linearGradient>
      </defs>
      <ellipse cx="960" cy="460" rx="560" ry="470" fill="url(#f-glow)"/>
      ${cloud(210, 90, 0.8, 0.9)}${cloud(760, 40, 0.55, 0.7)}${cloud(1500, 110, 0.7, 0.75)}
      ${tree(100, 806, 1.12)}
      ${tree(1840, 810, 1.08, -1)}
      <path d="M-40 716C180 654 380 700 600 724c220 24 420 16 620-14 220-32 500-40 740 10v360H-40z" fill="url(#f-lawn)"/>
      <path d="M-40 862c260-60 520-30 760 0s520 20 720-10 400-10 520 20v208H-40z" fill="#5cae39" opacity=".5"/>
      <path d="M-40 716C180 654 380 700 600 724c220 24 420 16 620-14 220-32 500-40 740 10" fill="none" stroke="#c2ee9e" stroke-width="7" opacity=".75"/>
      ${flower(330, 792, 1, '#ffd23f')}${flower(420, 828, 0.8, '#ff8fb1')}${flower(250, 836, 0.75, '#c4a9ff')}
      ${flower(1480, 800, 1, '#ff9e6b')}${flower(1580, 832, 0.8, '#ffd23f')}${flower(1690, 796, 0.85, '#ff8fb1')}
      ${shrub(1740, 760, 0.62)}${shrub(176, 752, 0.55)}
      ${tuft(520, 800, 0.9)}${tuft(1380, 806, 0.9)}${tuft(720, 1030, 0.8)}${tuft(1150, 1036, 0.85)}
      ${butterfly(430, 400, 1, '#ff9bc6', '#ffd23f')}
      ${butterfly(1520, 360, 0.85, '#a78bfa', '#7cc4ff')}`,
      'feed-scene'
    )}
    <div class="feed-table"></div>
  </div>`;
}
