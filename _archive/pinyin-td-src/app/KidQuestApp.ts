/**
 * 应用外壳：DOM 大厅 / 家长页 / 玩伴设置 / 手势 / Phaser 游戏宿主
 */
import { loadSave, updateSave } from '@/games/kit/save';
import { speak, say, unlockVoice, voiceEnabled, preloadVoice } from '@/app/voice';
import { runCoach, shouldCoach, type CoachHandle } from '@/app/guide/Coach';
import { profileOf } from '@/games/kit/levels';
import { resetReadAlongSession } from '@/app/guide/ReadAlong';
import { renderHome, type GameKey, type HomeHandlers } from '@/app/views/HomeView';
import { openCompanion } from '@/app/views/CompanionView';
import { openParent } from '@/app/views/ParentView';
import { type ModalHandle } from '@/app/views/Modal';
import { HandTracker, type TrackerState } from '@/app/motion/HandTracker';
import { GestureCursor, createCamPreview } from '@/app/motion/GestureCursor';
import { mountMemory } from '@/app/views/MemoryGameView';
import { mountPuzzle } from '@/app/views/PuzzleGameView';
import { mountWhack } from '@/app/views/WhackGameView';
import { mountShadow } from '@/app/views/ShadowGameView';
import type { PhaserBoot } from '@/app/phaserBoot';
import { cloudSvg, sunSvg, hillSvg, bushSvg, flowerSvg } from '@/ui/icons';

const GUIDE_KEY = 'kidquest.guide.v1';

type ViewKey = 'home' | 'pinyin' | 'memory' | 'puzzle' | 'whack' | 'shadow';

export class KidQuestApp {
  private readonly root = document.getElementById('app') as HTMLElement;
  private readonly viewRoot = document.getElementById('view-root') as HTMLElement;
  private readonly layer = document.getElementById('gesture-layer') as HTMLElement;
  private readonly gameHost = document.getElementById('game-container') as HTMLElement;

  private tracker: HandTracker | null = null;
  private cursor: GestureCursor | null = null;
  private preview: HTMLDivElement | null = null;
  private trackerState: TrackerState = 'idle';
  private trackerMessage = '';

  private boot: PhaserBoot | null = null;
  private booting: Promise<void> | null = null;
  private gameShell: HTMLElement | null = null;
  private current: ViewKey = 'home';

  private companionModal: ModalHandle | null = null;
  private parentModal: ModalHandle | null = null;
  private guideDismissed = false;
  private coach: CoachHandle | null = null;

  start(): void {
    this.renderSky();
    this.root.classList.add('is-ready');
    this.showHome(true);
    this.bindGlobal();
    this.initVoices();

    if (loadSave().settings.gestureOn) {
      // 上次开启过：静默恢复（失败会自动降级）
      void this.enableGesture(false);
    }

    // 首次进入：豆豆带路（等首页入场动画和欢迎语）
    window.setTimeout(() => this.runHomeCoach(), 1500);
  }

  /* ---------------- 背景 ---------------- */
  private renderSky(): void {
    const sky = document.createElement('div');
    sky.className = 'sky';
    sky.innerHTML = `
      <div class="sky-sun">${sunSvg}</div>
      <div class="sky-cloud c1">${cloudSvg(0.95)}</div>
      <div class="sky-cloud c2">${cloudSvg(0.85)}</div>
      <div class="sky-cloud c3">${cloudSvg(0.7)}</div>
      <div class="sky-hill">${hillSvg}</div>
      <div class="sky-grassline"></div>
      <div class="sky-bush b1">${bushSvg}</div>
      <div class="sky-bush b2">${bushSvg}</div>
      <div class="sky-flower f1">${flowerSvg('#ff9bc6')}</div>
      <div class="sky-flower f2">${flowerSvg('#ffd23f')}</div>
      <div class="sky-flower f3">${flowerSvg('#a78bfa')}</div>
      <div class="sky-flower f4">${flowerSvg('#7cc4ff')}</div>`;
    this.root.insertBefore(sky, this.viewRoot);
  }

  private initVoices(): void {
    try {
      // 预取系统语音列表（Chromium 首次为空）
      window.speechSynthesis?.getVoices();
      window.speechSynthesis?.addEventListener?.('voiceschanged', () => {
        window.speechSynthesis.getVoices();
      });
    } catch {
      /* ignore */
    }
  }

  private bindGlobal(): void {
    window.addEventListener('pointerdown', () => unlockVoice(), { once: true });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.current !== 'home') {
        if (!document.querySelector('.modal-mask')) this.goHome();
      }
    });
    this.bindDirectionalNav();
    this.bindMotionShortcuts();
  }

  /** 全局手势快捷键：握拳返回、左右甩手换焦点 */
  private bindMotionShortcuts(): void {
    window.addEventListener('kidquest:gesture-back', () => {
      if (document.querySelector('.modal-mask')) {
        const close = document.querySelector<HTMLElement>(
          '.modal-mask .btn.ghost, .modal-mask [data-close]'
        );
        close?.click();
        return;
      }
      if (this.current !== 'home') this.goHome();
      else this.openCompanion();
    });

    window.addEventListener('kidquest:gesture-swipe', (e) => {
      const dir = (e as CustomEvent<{ dir: string }>).detail?.dir;
      if (this.gameHost.classList.contains('is-active')) return;
      if (document.querySelector('.modal-mask')) return;
      const delta = dir === 'right' || dir === 'down' ? 1 : -1;
      const els = Array.from(
        this.root.querySelectorAll<HTMLElement>('[data-gesture-target]')
      ).filter((el) => el.offsetParent !== null && !el.hasAttribute('disabled'));
      if (!els.length) return;
      const cur = document.activeElement as HTMLElement | null;
      const idx = cur ? els.indexOf(cur) : -1;
      const next = els[Math.max(0, Math.min(els.length - 1, (idx < 0 ? 0 : idx) + delta))];
      next?.focus();
      next?.classList.add('gesture-focus');
      window.setTimeout(() => next?.classList.remove('gesture-focus'), 900);
    });
  }

  /** 电视遥控 / 键盘：方向键在可点目标之间移动焦点，Enter 确认 */
  private bindDirectionalNav(): void {
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    window.addEventListener('keydown', (e) => {
      if (!arrows.includes(e.key)) return;
      if (this.gameHost.classList.contains('is-active')) return; // Phaser 内部自己处理
      if (document.querySelector('.modal-mask')) return; // 弹层保留原生 Tab 行为
      const els = Array.from(
        this.root.querySelectorAll<HTMLElement>('[data-gesture-target]')
      ).filter((el) => el.offsetParent !== null && !el.hasAttribute('disabled'));
      if (!els.length) return;
      e.preventDefault();

      const cur = document.activeElement as HTMLElement | null;
      if (!cur || !els.includes(cur)) {
        els[0].focus();
        return;
      }
      const cr = cur.getBoundingClientRect();
      const cx = cr.left + cr.width / 2;
      const cy = cr.top + cr.height / 2;
      let best: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const el of els) {
        if (el === cur) continue;
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - cx;
        const dy = r.top + r.height / 2 - cy;
        let along = 0;
        if (e.key === 'ArrowRight' && dx > 8) along = dx;
        else if (e.key === 'ArrowLeft' && dx < -8) along = -dx;
        else if (e.key === 'ArrowDown' && dy > 8) along = dy;
        else if (e.key === 'ArrowUp' && dy < -8) along = -dy;
        if (!along) continue;
        const perp = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
        const score = along + perp * 2.2;
        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }
      const bestEl = best ?? els[0];
      bestEl.focus();
      bestEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (this.gameHost.classList.contains('is-active')) return;
      if (document.querySelector('.modal-mask')) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && el.matches('[data-gesture-target]') && el.tagName !== 'BUTTON') {
        e.preventDefault();
        el.click();
      }
    });

    // 电视遥控：返回键 / 频道键
    window.addEventListener('keydown', (e) => {
      const isBack = e.key === 'Backspace' || e.key === 'BrowserBack' || e.keyCode === 4;
      if (isBack) {
        if (document.querySelector('.modal-mask')) {
          document.querySelector<HTMLElement>('.modal-mask .btn.ghost, .modal-mask [data-close]')?.click();
          e.preventDefault();
          return;
        }
        if (this.current !== 'home') {
          this.goHome();
          e.preventDefault();
        }
        return;
      }
      const isNext = e.key === 'PageDown' || e.keyCode === 428;
      const isPrev = e.key === 'PageUp' || e.keyCode === 427;
      if ((isNext || isPrev) && this.current === 'home' && !document.querySelector('.modal-mask')) {
        this.cycleHomeFocus(isNext ? 1 : -1);
        e.preventDefault();
      }
    });
  }

  /** 频道键 / 翻页键：在大厅卡片之间切换焦点 */
  private cycleHomeFocus(delta: number): void {
    const cards = Array.from(
      this.root.querySelectorAll<HTMLElement>('.game-card[data-gesture-target]')
    ).filter((el) => el.offsetParent !== null);
    if (!cards.length) return;
    const cur = document.activeElement as HTMLElement | null;
    const idx = cur ? cards.indexOf(cur) : -1;
    const next = cards[(idx + delta + cards.length * 2) % cards.length];
    next?.focus();
    next?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const title = next?.querySelector('h3')?.textContent ?? '';
    if (title) say(title, 'buddy');
  }

  /* ---------------- 大厅 ---------------- */
  private showHome(initial = false): void {
    this.coach?.close();
    this.coach = null;
    this.current = 'home';
    this.leaveGameView();
    this.viewRoot.style.display = '';
    this.refreshHome();
    // 欢迎语交给首次引导（Coach）播放，避免一次进来说两句话
    if (initial) void initial;
  }

  /* ---------------- 幼儿引导 ---------------- */
  private runHomeCoach(): void {
    if (this.current !== 'home') return;
    if (!shouldCoach('home-welcome')) return;
    this.coach?.close();
    this.coach = runCoach(
      [
        {
          text: '嗨，我是小狐狸豆豆！想玩哪个，就点哪个。',
          voice: 'ui_welcome',
          ms: 3400,
        },
        {
          text: '先试这个，听声音敲字母，很简单。',
          voice: 'guide_first_game',
          target: '[data-action="play"][data-game="whack"]',
          arrow: 'up',
          ms: 3800,
        },
      ],
      {
        key: 'home-welcome',
        onDone: () => {
          this.coach = null;
        },
      }
    );
  }

  private runGestureCoach(): void {
    if (!shouldCoach('gesture-basics')) return;
    this.coach?.close();
    this.coach = runCoach(
      [
        {
          text: '把手举到摄像头前面，我就能看见你啦。',
          voice: 'guide_hand_1',
          target: '.cam-preview',
          arrow: 'down',
          ms: 3600,
        },
        {
          text: '停一下下，圆圈转满，就选中啦。',
          voice: 'guide_hand_2',
          target: '.cam-preview',
          ms: 3600,
        },
        {
          text: '捏一下手指，也能马上选中哦。',
          voice: 'guide_hand_3',
          ms: 3200,
        },
      ],
      {
        key: 'gesture-basics',
        onDone: () => {
          this.coach = null;
        },
      }
    );
  }

  private runGameCoach(key: ViewKey): void {
    const steps: Record<string, Parameters<typeof runCoach>[0]> = {
      memory: [
        {
          text: '先翻开一张卡片，看看是什么。',
          voice: 'mem_step_1',
          target: '.mem-card',
          waitFor: '.mem-card',
          ms: 7000,
        },
      ],
      puzzle: [
        {
          text: '先在下面，点一块小拼图。',
          voice: 'puz_step_1',
          target: '.puz-piece',
          waitFor: '.puz-piece',
          ms: 7000,
        },
      ],
      whack: [
        {
          text: '听一听，把对的图片敲出来。',
          voice: 'whack_intro',
          target: '.whack-board',
          ms: 3800,
        },
      ],
      shadow: [
        {
          text: '先看影子，再点下面的图。',
          voice: 'shadow_step',
          target: '.shadow-target',
          ms: 3800,
        },
      ],
      pinyin: [
        {
          text: '答对题，就能种出小植物，保护小花园。',
          voice: 'td_intro',
          target: '#game-container canvas',
          ms: 4200,
        },
      ],
    };
    const s = steps[key];
    if (!s || !shouldCoach(`game-${key}`)) return;
    this.coach?.close();
    this.coach = runCoach(s, {
      key: `game-${key}`,
      onDone: () => {
        this.coach = null;
      },
    });
  }

  private refreshHome(): void {
    if (this.current !== 'home') return;
    const save = loadSave();
    const handlers: HomeHandlers = {
      play: (k) => void this.play(k),
      parent: () => this.openParent(),
      companion: () => this.openCompanion(),
      enableGesture: () => void this.enableGesture(true),
      replayVoice: () => {
        speak('ui_welcome');
      },
      home: () => this.showHome(),
    };
    renderHome(
      this.viewRoot,
      {
        gestureOn: !!this.tracker && this.trackerState === 'ready',
        gestureBusy: this.trackerState === 'loading',
        showGuide:
          !this.guideDismissed &&
          this.trackerState !== 'loading' &&
          !(this.tracker && this.trackerState === 'ready') &&
          !loadSave().settings.gestureOn &&
          localStorage.getItem(GUIDE_KEY) !== 'done',
        save,
      },
      handlers
    );
    // 「先点按」同时记住选择，不再反复打扰
    this.viewRoot.querySelector('[data-action="dismiss-guide"]')?.addEventListener('click', () => {
      this.guideDismissed = true;
      localStorage.setItem(GUIDE_KEY, 'done');
    });
  }

  /* ---------------- 手势 ---------------- */
  private async enableGesture(userAction: boolean): Promise<void> {
    if (this.tracker || this.trackerState === 'loading') return;
    if (voiceEnabled() && userAction) say('把手掌对着摄像头，我们用手势玩');

    this.trackerState = 'loading';
    this.trackerMessage = '';
    this.refreshHome();
    this.refreshOpenModals();

    this.preview = createCamPreview();
    document.body.appendChild(this.preview);

    const profile = profileOf(loadSave().settings.level);
    const cursor = new GestureCursor({
      layer: this.layer,
      preview: this.preview,
      gain: loadSave().settings.gestureGain,
      dwellScale: profile.dwellScale,
      snapRadius: profile.snapRadius,
      onClosePreview: () => {
        void this.disableGesture();
      },
    });
    this.cursor = cursor;
    (window as unknown as { __kidQuestCursor?: GestureCursor }).__kidQuestCursor = cursor;

    const tracker = new HandTracker(
      {
        onFrame: (f) => cursor.handleFrame(f),
        onState: (state, message) => {
          this.trackerState = state;
          this.trackerMessage = message ?? '';
          this.refreshHome();
          this.refreshOpenModals();
          if (state === 'ready') {
            updateSave((d) => {
              d.settings.gestureOn = true;
            });
            if (userAction) cursor.showToast('摄像头好了，把手举起来试试 ✋');
            // 第一次成功启动手势就教一次（刷新后静默恢复也算）
            window.setTimeout(() => this.runGestureCoach(), 700);
          }
          if (state === 'error') {
            updateSave((d) => {
              d.settings.gestureOn = false;
            });
            cursor.showToast(message ?? '手势不可用，点按也能玩', 3600);
            window.setTimeout(() => this.teardownGesture(), 80);
          }
        },
      },
      { preview: this.preview }
    );
    this.tracker = tracker;
    await tracker.start();
  }

  private async disableGesture(): Promise<void> {
    this.teardownGesture();
    updateSave((d) => {
      d.settings.gestureOn = false;
    });
    this.refreshHome();
    this.refreshOpenModals();
    if (voiceEnabled()) speak('ui_back');
  }

  private teardownGesture(): void {
    this.tracker?.stop();
    this.tracker = null;
    this.cursor?.destroy();
    this.cursor = null;
    this.preview?.remove();
    this.preview = null;
    this.trackerState = 'idle';
    this.trackerMessage = '';
  }

  /* ---------------- 弹层 ---------------- */
  private openCompanion(): void {
    this.coach?.close();
    this.coach = null;
    this.companionModal?.close();
    const save = loadSave();
    this.companionModal = openCompanion({
      gestureOn: !!this.tracker || save.settings.gestureOn,
      trackerState: this.trackerState,
      trackerMessage: this.trackerMessage,
      voiceOn: save.settings.voiceOn,
      onGesture: (on) => {
        if (on) void this.enableGesture(true);
        else void this.disableGesture();
      },
      onVoice: (on) => {
        updateSave((d) => {
          d.settings.voiceOn = on;
        });
        if (on) say('语音已打开');
        this.refreshOpenModals();
      },
      onRestartCamera: () => {
        this.teardownGesture();
        window.setTimeout(() => void this.enableGesture(true), 250);
      },
      onClose: () => {
        this.companionModal = null;
        this.refreshHome();
      },
    });
    if (voiceEnabled()) speak('ui_parent');
  }

  private openParent(): void {
    this.coach?.close();
    this.coach = null;
    this.parentModal?.close();
    this.parentModal = openParent({
      save: loadSave(),
      rerender: () => {
        this.refreshOpenModals();
        this.refreshHome();
      },
      onGesture: (on) => {
        if (on) void this.enableGesture(true);
        else void this.disableGesture();
      },
      onGain: (g) => {
        updateSave((d) => {
          d.settings.gestureGain = g;
        });
        this.cursor?.setGain(g);
      },
      onResetStars: () => {
        updateSave((d) => {
          d.stars = {};
          d.wrongBook = [];
        });
        this.refreshOpenModals();
        this.refreshHome();
        if (voiceEnabled()) say('星星已经清零了');
      },
      onClose: () => {
        this.parentModal = null;
        this.refreshHome();
      },
    });
  }

  private refreshOpenModals(): void {
    if (this.companionModal) {
      this.openCompanion();
    } else if (this.parentModal) {
      this.openParent();
    }
  }

  /* ---------------- 游戏 ---------------- */
  private async play(key: GameKey): Promise<void> {
    resetReadAlongSession();
    this.coach?.close();
    this.coach = null;
    if (voiceEnabled()) speak('ui_pick_game');
    // 提前把这条线会用到的语音拉进缓存
    preloadVoice(['ui_correct', 'ui_wrong', 'ui_star', 'ui_ready']);
    if (key === 'pinyin') {
      await this.openPhaser('GameScene', { levelId: '1-1' }, '拼音保卫战');
    } else if (key === 'memory' || key === 'puzzle' || key === 'whack' || key === 'shadow') {
      this.openDomGame(key);
    }
  }

  /** 小游戏合集（记忆 / 拼图 / 打地鼠 / 影子）：DOM 实现，天生支持触摸与手势 */
  private openDomGame(key: 'memory' | 'puzzle' | 'whack' | 'shadow'): void {
    this.current = key;
    this.leaveGameView();
    this.viewRoot.style.display = '';
    const handlers = { onExit: () => this.showHome(), onVoice: () => {} };
    if (key === 'memory') mountMemory(this.viewRoot, handlers);
    else if (key === 'puzzle') mountPuzzle(this.viewRoot, handlers);
    else if (key === 'whack') mountWhack(this.viewRoot, handlers);
    else mountShadow(this.viewRoot, handlers);
    window.setTimeout(() => this.runGameCoach(key), 520);
  }

  private async openPhaser(
    sceneKey: string,
    data: Record<string, unknown>,
    title: string
  ): Promise<void> {
    this.current = sceneKey === 'GameScene' ? 'pinyin' : 'memory';
    this.viewRoot.style.display = 'none';
    this.gameHost.classList.add('is-active');
    this.renderGameShell(title);

    if (!this.boot) {
      this.booting ??= (async () => {
        const { bootPhaser } = await import('@/app/phaserBoot');
        this.boot = await bootPhaser(this.gameHost, () => this.goHome());
      })();
      await this.booting;
    }
    this.boot?.wake();
    this.boot?.startScene(sceneKey, data);
    if (sceneKey === 'GameScene') {
      window.setTimeout(() => this.runGameCoach('pinyin'), 1600);
    }
  }

  private renderGameShell(title: string): void {
    this.gameShell?.remove();
    const shell = document.createElement('div');
    shell.className = 'game-shell';
    shell.innerHTML = `
      <div class="gs-row">
        <button class="gs-btn" data-gesture-target data-act="back">
          <span style="font-size:1.1rem">‹</span> 返回乐园
        </button>
      </div>
      <div class="gs-row is-bottom">
        <div class="gs-hint">${title} · 点植物卡片 → 点草地种植，答对题目获得阳光</div>
        <button class="gs-btn" data-gesture-target data-act="voice">🔊 再读一遍</button>
      </div>`;
    this.gameHost.appendChild(shell);
    this.gameShell = shell;
    shell.querySelector('[data-act="back"]')?.addEventListener('click', () => this.goHome());
    shell.querySelector('[data-act="voice"]')?.addEventListener('click', () => speak('ui_ready'));
  }

  private goHome(): void {
    this.boot?.leaveGame();
    this.showHome();
  }

  private leaveGameView(): void {
    this.boot?.leaveGame();
    this.boot?.sleep();
    this.gameHost.classList.remove('is-active');
    this.gameShell?.remove();
    this.gameShell = null;
  }
}
