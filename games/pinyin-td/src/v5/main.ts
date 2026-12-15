import './v5.css';
import { Application, Container, Graphics } from 'pixi.js';
import { SfxEngine } from './audio/Sfx';
import { VoicePlayer } from './audio/Voice';
import { FEED_ITEMS } from './content/feedItems';
import { loadAllV5Assets } from './core/Assets';
import { computeLayout, DESIGN_H, DESIGN_W, type LayoutMetrics } from './core/Layout';
import { loadSave, resetSave, writeSave, type V5Save } from './core/Save';
import { SceneManager } from './core/SceneManager';
import { TweenManager } from './core/Tween';
import type { AppContext } from './scenes/AppContext';
import { FeedGuluScene, type FeedDebugState } from './scenes/FeedGuluScene';
import { MapScene } from './scenes/MapScene';
import { ParentScene } from './scenes/ParentScene';
import { StickerBookScene } from './scenes/StickerBookScene';
import { FxLayer } from './ui/Fx';
import { Hud } from './ui/Hud';

interface V5TestHook {
  readonly sceneName: () => string;
  readonly layout: () => LayoutMetrics;
  readonly designToScreen: (x: number, y: number) => { x: number; y: number };
  readonly getFeedState: () => FeedDebugState | null;
  readonly goMap: () => void;
  readonly goFeedGulu: () => void;
  readonly goStickerBook: () => void;
  readonly goParent: () => void;
  readonly setAgeBand: (band: V5Save['ageBand']) => void;
  readonly unlockTier: (tier: 1 | 2 | 3) => void;
}

export async function startKidQuestV5(): Promise<void> {
  const root = document.getElementById('kid-root');
  if (!root) throw new Error('Missing #kid-root');

  // Hide legacy mount placeholders cleanly
  for (const id of ['app', 'game-container', 'gesture-layer']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  root.className = 'v5-root';
  root.innerHTML = `
    <div class="v5-boot" aria-hidden="true">
      <div class="v5-boot-dot-row">
        <span class="v5-boot-dot"></span>
        <span class="v5-boot-dot"></span>
        <span class="v5-boot-dot"></span>
      </div>
    </div>
  `;
  const bootEl = root.querySelector<HTMLElement>('.v5-boot')!;

  const baseUrl = import.meta.env?.BASE_URL ?? './';

  // Ensure webfont loads cleanly before Pixi renders pinyin letters
  try {
    await document.fonts?.ready;
  } catch {
    // ignore
  }

  // Initialize PixiJS v8 Application (single crisp canvas, DPR capped at 2)
  const app = new Application();
  await app.init({
    resizeTo: root,
    background: 0x7ecbf5,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  root.appendChild(app.canvas);

  // Preload all 54 offline 3D clay & Fluent 3D assets
  await loadAllV5Assets(baseUrl);

  // Seamless sky-gradient bleed behind designRoot so 16:10 / 4:3 / 21:9 tablets NEVER show edge seams!
  const skyBleed = new Graphics();
  app.stage.addChild(skyBleed);

  // Unified 1920x1080 design stage centered inside the viewport
  const designRoot = new Container();
  app.stage.addChild(designRoot);

  let bleedTop = 0x6bc0f2;
  let bleedBottom = 0xdaf3ff;
  let currentLayout = computeLayout(app.renderer.width, app.renderer.height);
  const drawBleed = () => {
    skyBleed.clear();
    skyBleed.rect(0, 0, currentLayout.viewW, currentLayout.viewH / 2).fill({ color: bleedTop });
    skyBleed
      .rect(0, currentLayout.viewH / 2, currentLayout.viewW, currentLayout.viewH / 2 + 2)
      .fill({ color: bleedBottom });
  };
  const applyLayout = () => {
    currentLayout = computeLayout(app.renderer.width, app.renderer.height);
    designRoot.scale.set(currentLayout.scale);
    designRoot.position.set(currentLayout.offsetX, currentLayout.offsetY);
    drawBleed();
  };
  applyLayout();
  app.renderer.on('resize', applyLayout);

  // Audio, save & tween systems
  let save: V5Save = loadSave();
  const tweenMgr = new TweenManager();
  const sfx = new SfxEngine();
  const voice = new VoicePlayer(baseUrl, sfx);
  sfx.setSoundOn(save.soundOn);
  sfx.setMusicOn(save.musicOn);
  voice.setSoundOn(save.soundOn);

  // Unlock WebAudio cleanly on first user interaction
  const unlockOnce = () => {
    sfx.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });

  // Layered stage hierarchy: Scenes -> Persistent 3-Button HUD -> Celebration FX
  const scenes = new SceneManager(designRoot, tweenMgr);
  const hud = new Hud(tweenMgr, sfx, {
    onHome: () => ctx.goMap(),
    onBook: () => ctx.goStickerBook(),
    onParent: () => ctx.goParent(),
  });
  designRoot.addChild(hud);

  const fx = new FxLayer();
  designRoot.addChild(fx);

  const ctx: AppContext = {
    get save() {
      return save;
    },
    set save(next: V5Save) {
      save = next;
    },
    persistSave() {
      writeSave(save);
    },
    resetAllSave() {
      save = resetSave();
      sfx.setSoundOn(save.soundOn);
      sfx.setMusicOn(save.musicOn);
      voice.setSoundOn(save.soundOn);
    },
    tweenMgr,
    sfx,
    voice,
    fx,
    hud,
    hasWelcomed: false,
    goMap() {
      void scenes.go(new MapScene(ctx));
    },
    goFeedGulu() {
      void scenes.go(new FeedGuluScene(ctx));
    },
    goStickerBook() {
      void scenes.go(new StickerBookScene(ctx));
    },
    goParent() {
      void scenes.go(new ParentScene(ctx));
    },
    setBleed(topColor: number, bottomColor: number) {
      bleedTop = topColor;
      bleedBottom = bottomColor;
      drawBleed();
    },
  };

  // Drive Tweens, Active Scene, HUD hold-ring & Particles from Pixi Ticker
  app.ticker.add((ticker) => {
    const dtMs = ticker.deltaMS;
    tweenMgr.step(dtMs);
    scenes.update(dtMs);
    hud.update(dtMs);
    fx.update(dtMs);
  });

  // Expose structured debug/E2E hook only in DEV or when `?e2e` query param is present
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV || params.has('e2e')) {
    const hook: V5TestHook = {
      sceneName: () => scenes.active?.name ?? '',
      layout: () => currentLayout,
      designToScreen: (x: number, y: number) => {
        const rect = app.canvas.getBoundingClientRect();
        const scale = Math.min(rect.width / DESIGN_W, rect.height / DESIGN_H);
        const ox = (rect.width - DESIGN_W * scale) / 2;
        const oy = (rect.height - DESIGN_H * scale) / 2;
        return { x: rect.left + ox + x * scale, y: rect.top + oy + y * scale };
      },
      getFeedState: () =>
        scenes.active instanceof FeedGuluScene ? scenes.active.getDebugState() : null,
      goMap: () => ctx.goMap(),
      goFeedGulu: () => ctx.goFeedGulu(),
      goStickerBook: () => ctx.goStickerBook(),
      goParent: () => ctx.goParent(),
      setAgeBand: (band) => {
        save.ageBand = band;
        writeSave(save);
      },
      unlockTier: (tier) => {
        for (const it of FEED_ITEMS) {
          if (it.tier < tier) {
            save.mastery[it.id] = { box: 3, seen: 3, last: Date.now() };
          }
        }
        writeSave(save);
      },
    };
    (window as unknown as { __v5?: V5TestHook }).__v5 = hook;
  }

  // Launch straight onto the Clay Island Map!
  await scenes.go(new MapScene(ctx), { instant: true });
  bootEl.classList.add('is-done');
  window.setTimeout(() => bootEl.remove(), 400);
}
