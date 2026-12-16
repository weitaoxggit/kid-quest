import './v5.css';
import { Application, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { SfxEngine } from './audio/Sfx';
import { VoicePlayer } from './audio/Voice';
import { FEED_ITEMS } from './content/feedItems';
import { getTex, loadAllV5Assets } from './core/Assets';
import { computeLayout, DESIGN_H, DESIGN_W, type LayoutMetrics } from './core/Layout';
import { loadSave, resetSave, writeSave, type V5Save } from './core/Save';
import { SceneManager } from './core/SceneManager';
import { TweenManager } from './core/Tween';
import type { AppContext } from './scenes/AppContext';
import { FeedGuluScene, type FeedDebugState } from './scenes/FeedGuluScene';
import { HanziMagicScene, type HanziDebugState } from './scenes/HanziMagicScene';
import { MapScene } from './scenes/MapScene';
import { ParentScene } from './scenes/ParentScene';
import { StickerBookScene } from './scenes/StickerBookScene';
import { ToneSlideScene, type SlideDebugState } from './scenes/ToneSlideScene';
import { TrainBlendScene, type TrainDebugState } from './scenes/TrainBlendScene';
import { FxLayer } from './ui/Fx';
import { Hud } from './ui/Hud';

interface V5TestHook {
  readonly sceneName: () => string;
  readonly layout: () => LayoutMetrics;
  readonly designToScreen: (x: number, y: number) => { x: number; y: number };
  readonly getFeedState: () => FeedDebugState | null;
  readonly getTrainState: () => TrainDebugState | null;
  readonly getSlideState: () => SlideDebugState | null;
  readonly getHanziState: () => HanziDebugState | null;
  readonly goMap: () => void;
  readonly goFeedGulu: () => void;
  readonly goTrain: () => void;
  readonly goSlide: () => void;
  readonly goHanzi: () => void;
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

  // Edge-clamped seamless bleed layer behind designRoot so ANY aspect ratio (16:10, 4:3, 21:9) has ZERO seams!
  const bleedLayer = new Container();
  const bleedSolid = new Graphics();
  const bleedTopSp = new Sprite();
  const bleedBotSp = new Sprite();
  const bleedLeftSp = new Sprite();
  const bleedRightSp = new Sprite();
  bleedLayer.addChild(bleedSolid, bleedTopSp, bleedBotSp, bleedLeftSp, bleedRightSp);
  app.stage.addChild(bleedLayer);

  // Unified 1920x1080 design stage centered inside the viewport
  const designRoot = new Container();
  app.stage.addChild(designRoot);

  let bleedAlias: string | null = 'bg_map';
  let bleedTopColor = 0x6ec2f2;
  let bleedBotColor = 0xd6f3ff;
  let currentLayout = computeLayout(app.renderer.width, app.renderer.height);

  const destroyEdgeTex = (sp: Sprite) => {
    if (sp.texture && sp.texture !== Texture.EMPTY) {
      sp.texture.destroy(false);
    }
    sp.texture = Texture.EMPTY;
  };

  const drawBleed = () => {
    const { viewW, viewH, scale, offsetX, offsetY } = currentLayout;
    const stageW = DESIGN_W * scale;
    const stageH = DESIGN_H * scale;
    bleedSolid.clear();
    bleedSolid.rect(0, 0, viewW, viewH / 2).fill({ color: bleedTopColor });
    bleedSolid.rect(0, viewH / 2, viewW, viewH / 2 + 2).fill({ color: bleedBotColor });

    destroyEdgeTex(bleedTopSp);
    destroyEdgeTex(bleedBotSp);
    destroyEdgeTex(bleedLeftSp);
    destroyEdgeTex(bleedRightSp);

    const baseTex = bleedAlias ? getTex(bleedAlias) : Texture.EMPTY;
    if (!baseTex || baseTex === Texture.EMPTY || baseTex.width < 10) {
      bleedTopSp.visible = bleedBotSp.visible = bleedLeftSp.visible = bleedRightSp.visible = false;
      return;
    }

    const tw = baseTex.width;
    const th = baseTex.height;
    const src = baseTex.source;

    if (offsetY > 0.5) {
      bleedTopSp.texture = new Texture({ source: src, frame: new Rectangle(0, 0, tw, 3) });
      bleedTopSp.position.set(offsetX, 0);
      bleedTopSp.width = stageW;
      bleedTopSp.height = offsetY + 2;
      bleedTopSp.visible = true;

      bleedBotSp.texture = new Texture({ source: src, frame: new Rectangle(0, th - 3, tw, 3) });
      bleedBotSp.position.set(offsetX, offsetY + stageH - 1);
      bleedBotSp.width = stageW;
      bleedBotSp.height = viewH - (offsetY + stageH) + 3;
      bleedBotSp.visible = true;
    } else {
      bleedTopSp.visible = bleedBotSp.visible = false;
    }

    if (offsetX > 0.5) {
      bleedLeftSp.texture = new Texture({ source: src, frame: new Rectangle(0, 0, 3, th) });
      bleedLeftSp.position.set(0, offsetY);
      bleedLeftSp.width = offsetX + 2;
      bleedLeftSp.height = stageH;
      bleedLeftSp.visible = true;

      bleedRightSp.texture = new Texture({ source: src, frame: new Rectangle(tw - 3, 0, 3, th) });
      bleedRightSp.position.set(offsetX + stageW - 1, offsetY);
      bleedRightSp.width = viewW - (offsetX + stageW) + 3;
      bleedRightSp.height = stageH;
      bleedRightSp.visible = true;
    } else {
      bleedLeftSp.visible = bleedRightSp.visible = false;
    }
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
    goTrain() {
      void scenes.go(new TrainBlendScene(ctx));
    },
    goSlide() {
      void scenes.go(new ToneSlideScene(ctx));
    },
    goHanzi() {
      void scenes.go(new HanziMagicScene(ctx, baseUrl));
    },
    goStickerBook() {
      void scenes.go(new StickerBookScene(ctx));
    },
    goParent() {
      void scenes.go(new ParentScene(ctx));
    },
    setBackdropEdge(texAlias: string | null, fallbackTop: number, fallbackBottom = fallbackTop) {
      bleedAlias = texAlias;
      bleedTopColor = fallbackTop;
      bleedBotColor = fallbackBottom;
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
      getTrainState: () =>
        scenes.active instanceof TrainBlendScene ? scenes.active.getDebugState() : null,
      getSlideState: () =>
        scenes.active instanceof ToneSlideScene ? scenes.active.getDebugState() : null,
      getHanziState: () =>
        scenes.active instanceof HanziMagicScene ? scenes.active.getDebugState() : null,
      goMap: () => ctx.goMap(),
      goFeedGulu: () => ctx.goFeedGulu(),
      goTrain: () => ctx.goTrain(),
      goSlide: () => ctx.goSlide(),
      goHanzi: () => ctx.goHanzi(),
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
