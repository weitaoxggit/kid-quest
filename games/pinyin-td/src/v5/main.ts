import './v5.css';
import { Application, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { SfxEngine } from './audio/Sfx';
import { VoicePlayer } from './audio/Voice';
import { FEED_ITEMS } from './content/feedItems';
import { getTex, loadAllV5Assets } from './core/Assets';
import { exitApplication, registerTvBackButton } from './core/AppExit';
import { computeLayout, DESIGN_H, DESIGN_W, type LayoutMetrics } from './core/Layout';
import { loadSave, resetSave, writeSave, type V5Save } from './core/Save';
import { SceneManager } from './core/SceneManager';
import { TweenManager } from './core/Tween';
import { HandBridge, type BridgeStatus, type SyntheticHandFrame } from './input/HandBridge';
import { VoiceBridge } from './input/VoiceBridge';
import type { AppContext } from './scenes/AppContext';
import { CountOrchardScene, type CountDebugState } from './scenes/CountOrchardScene';
import { FeedGuluScene, type FeedDebugState } from './scenes/FeedGuluScene';
import { HanziMagicScene, type HanziDebugState } from './scenes/HanziMagicScene';
import { BalloonScene } from './scenes/BalloonScene';
import { MapScene } from './scenes/MapScene';
import { ParentScene } from './scenes/ParentScene';
import { ShapeCastleScene, type ShapeDebugState } from './scenes/ShapeCastleScene';
import { StickerBookScene, type StickerBookDebugState } from './scenes/StickerBookScene';
import { ToneSlideScene, type SlideDebugState } from './scenes/ToneSlideScene';
import { TrainBlendScene, type TrainDebugState } from './scenes/TrainBlendScene';
import { FxLayer } from './ui/Fx';
import { makeRestDialog, PlayClock } from './ui/RestReminder';
import { getDragInteractionPhase, stepDragPhysics } from './ui/DragController';
import { ExitConfirmOverlay } from './ui/ExitConfirmOverlay';
import { GestureGuideOverlay } from './ui/GestureGuideOverlay';
import { Hud } from './ui/Hud';
import { MultimodalOverlay } from './ui/MultimodalOverlay';

interface V5TestHook {
  readonly sceneName: () => string;
  readonly layout: () => LayoutMetrics;
  readonly designToScreen: (x: number, y: number) => { x: number; y: number };
  readonly getFeedState: () => FeedDebugState | null;
  readonly getTrainState: () => TrainDebugState | null;
  readonly getSlideState: () => SlideDebugState | null;
  readonly getHanziState: () => HanziDebugState | null;
  readonly getCountState: () => CountDebugState | null;
  readonly getShapeState: () => ShapeDebugState | null;
  readonly getBookState: () => StickerBookDebugState | null;
  readonly goMap: () => void;
  readonly goFeedGulu: () => void;
  readonly goTrain: () => void;
  readonly goSlide: () => void;
  readonly goHanzi: () => void;
  readonly goCount: () => void;
  readonly goShape: () => void;
  readonly goStickerBook: () => void;
  readonly goParent: () => void;
  readonly requestExit: () => void;
  readonly isExitConfirmOpen: () => boolean;
  readonly openGestureGuide: () => void;
  readonly isGestureGuideOpen: () => boolean;
  readonly setAgeBand: (band: V5Save['ageBand']) => void;
  readonly unlockTier: (tier: 1 | 2 | 3) => void;
  readonly injectHand: (frame: SyntheticHandFrame) => void;
  readonly injectVoice: (level: number, transcript?: string) => boolean;
  readonly toggleGesture: () => Promise<boolean>;
  readonly toggleVoice: () => Promise<boolean>;
  readonly getMultimodalStatus: () => { gesture: BridgeStatus; voice: BridgeStatus };
  readonly advancePlayTime: (ms: number) => void;
  readonly setAllStars: () => void;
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

  // Preload all offline 3D clay & Fluent 3D assets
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

  const designToScreen = (x: number, y: number): { x: number; y: number } => {
    const rect = app.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / DESIGN_W, rect.height / DESIGN_H);
    const ox = (rect.width - DESIGN_W * scale) / 2;
    const oy = (rect.height - DESIGN_H * scale) / 2;
    return { x: rect.left + ox + x * scale, y: rect.top + oy + y * scale };
  };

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
  const sfx = new SfxEngine(baseUrl);
  const voice = new VoicePlayer(baseUrl, sfx);
  const playClock = new PlayClock();
  const rest = makeRestDialog(root, baseUrl, () => {
    voice.stop();
    sfx.pauseMusic(document.hidden);
    designRoot.interactiveChildren = true;
  });
  document.addEventListener('visibilitychange', () => sfx.pauseMusic(document.hidden || rest.open));
  sfx.setSoundOn(save.soundOn);
  sfx.setMusicOn(save.musicOn);
  voice.setSoundOn(save.soundOn);

  // Unlock WebAudio cleanly on first user interaction
  const unlockOnce = () => {
    sfx.unlock();
    voice.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });

  // Layered stage hierarchy: Scenes -> Persistent HUD -> Celebration FX -> Multimodal Magic Hand & Soundwave
  const scenes = new SceneManager(designRoot, tweenMgr);
  const hud = new Hud(tweenMgr, sfx, {
    onHome: () => ctx.goMap(),
    onBook: () => ctx.goStickerBook(),
    onParent: () => ctx.goParent(),
    onExit: () => ctx.requestExit(),
    onToggleGesture: () => {
      void ctx.toggleGesture();
    },
    onGestureGuide: () => {
      ctx.openGestureGuide();
    },
    onToggleVoice: () => {
      void ctx.toggleVoice();
    },
  });
  designRoot.addChild(hud);

  const fx = new FxLayer();
  designRoot.addChild(fx);

  // Multimodal Hand Gesture + Voice Bridges (opt-in on tap, 100% silent fallback if hardware absent)
  const handBridge = new HandBridge({
    canvas: app.canvas,
    baseUrl,
    designToScreen,
    onStatusChange: (status) => {
      hud.setGestureStatus(status);
      if (status === 'off' || status === 'unavailable') {
        gestureGuide.close();
      }
      if (status === 'unavailable') {
        multimodalOverlay.showUnavailableToast();
      }
    },
    onFingersConfirmed: (count) => {
      if (rest.open || gestureGuide.isOpen() || exitOverlay.isOpen()) return;
      scenes.active?.onFingerCount?.(count);
    },
  });

  const voiceBridge = new VoiceBridge({
    onStatusChange: (status) => hud.setVoiceStatus(status),
    canListen: () => !(scenes.active instanceof BalloonScene) && !voice.isPlaying && !rest.open && !document.hidden && !scenes.isTransitioning &&
      !exitOverlay.isOpen() && !gestureGuide.isOpen() && getDragInteractionPhase() !== 'grab',
    getToneTarget: () => scenes.active instanceof ToneSlideScene ? scenes.active.getToneTarget() : undefined,
    onTone: (tone) => {
      if (scenes.active instanceof ToneSlideScene) scenes.active.respondToTone(tone);
    },
    getCandidates: () => scenes.active?.getVoiceCandidates?.() ?? [],
    onVoiceMatch: (token, transcript) => {
      if (rest.open || gestureGuide.isOpen() || exitOverlay.isOpen()) return;
      scenes.active?.onVoiceCommand?.(token, transcript);
    },
  });

  const exitOverlay = new ExitConfirmOverlay(tweenMgr, sfx, {
    onConfirmExit: () => {
      void ctx.quitNow();
    },
    onCancel: () => {
      handBridge.setHoverDwellEnabled(scenes.active?.name === 'map' && !gestureGuide.isOpen());
    },
  });
  designRoot.addChild(exitOverlay);

  const gestureGuide = new GestureGuideOverlay(handBridge, tweenMgr, sfx, fx, {
    onComplete: () => {
      save.gestureGuided = true;
      writeSave(save);
      handBridge.setHoverDwellEnabled(scenes.active?.name === 'map' && !exitOverlay.isOpen());
    },
    onSkip: () => {
      save.gestureGuided = true;
      writeSave(save);
      handBridge.setHoverDwellEnabled(scenes.active?.name === 'map' && !exitOverlay.isOpen());
    },
  });
  designRoot.addChild(gestureGuide);

  const multimodalOverlay = new MultimodalOverlay(handBridge, voiceBridge, () => ({
    sceneName: scenes.active?.name ?? '',
    isModalOpen: exitOverlay.isOpen(),
    isGuideOpen: gestureGuide.isOpen(),
    countTarget:
      scenes.active instanceof CountOrchardScene ? scenes.active.getDebugState().target : undefined,
  }));
  designRoot.addChild(multimodalOverlay);

  let pendingGestureGuide = false;

  const isInteractivePlayScene = (name?: string) =>
    name === 'map' ||
    name === 'feed_gulu' ||
    name === 'train' ||
    name === 'slide' ||
    name === 'hanzi' ||
    name === 'count' ||
    name === 'shape';

  const goScene = (scene: Parameters<SceneManager['go']>[0], opts?: { instant?: boolean }) => {
    exitOverlay.close();
    gestureGuide.close();
    handBridge.setHoverDwellEnabled(scene.name === 'map');
    if (scenes.isTransitioning) return;
    sfx.setScene(scene.name);
    const done = scenes.go(scene, opts);
    if (
      pendingGestureGuide &&
      handBridge.getStatus() === 'active' &&
      !save.gestureGuided &&
      isInteractivePlayScene(scene.name)
    ) {
      pendingGestureGuide = false;
      ctx.openGestureGuide();
    }
    return done;
  };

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
      handBridge.stop();
      voiceBridge.stop();
      playClock.reset();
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
      void goScene(new MapScene(ctx), { instant: scenes.active instanceof BalloonScene });
    },
    goFeedGulu() {
      void goScene(new FeedGuluScene(ctx));
    },
    goTrain() {
      void goScene(new TrainBlendScene(ctx));
    },
    goSlide() {
      void goScene(new ToneSlideScene(ctx));
    },
    goBalloon(writing = false) {
      void goScene(new BalloonScene(ctx, baseUrl, writing), { instant: true });
    },
    goHanzi() {
      void goScene(new HanziMagicScene(ctx, baseUrl));
    },
    goCount() {
      void goScene(new CountOrchardScene(ctx));
    },
    goShape() {
      void goScene(new ShapeCastleScene(ctx));
    },
    goStickerBook() {
      void goScene(new StickerBookScene(ctx));
    },
    goParent() {
      void goScene(new ParentScene(ctx));
    },
    requestExit() {
      gestureGuide.close();
      handBridge.setHoverDwellEnabled(false);
      exitOverlay.open();
    },
    async quitNow() {
      voice.stop();
      handBridge.stop();
      voiceBridge.stop();
      const res = await exitApplication();
      if (res === 'browser') {
        handBridge.setHoverDwellEnabled(false);
        exitOverlay.showBrowserNotice();
      }
      return res;
    },
    openGestureGuide() {
      if (exitOverlay.isOpen()) return;
      handBridge.setHoverDwellEnabled(false);
      gestureGuide.open(handBridge.getSnapshot().present ? 2 : 1);
    },
    async toggleGesture() {
      if (handBridge.getStatus() === 'active' || handBridge.getStatus() === 'loading') {
        pendingGestureGuide = false;
        gestureGuide.close();
        handBridge.stop();
        save.gestureOn = false;
        writeSave(save);
        return false;
      }
      const ok = await handBridge.start();
      save.gestureOn = ok;
      writeSave(save);
      if (ok) {
        sfx.play('sparkle');
        void voice.play('tts-v5/v5_hand_on.mp3', '魔法小手打开啦，对着镜头伸出小手试一试吧！');
        if (!save.gestureGuided && !exitOverlay.isOpen()) {
          if (isInteractivePlayScene(scenes.active?.name)) {
            pendingGestureGuide = false;
            ctx.openGestureGuide();
          } else {
            pendingGestureGuide = true;
          }
        }
      } else {
        sfx.play('boing');
        multimodalOverlay.showUnavailableToast();
      }
      return ok;
    },
    async toggleVoice() {
      if (voiceBridge.getStatus() === 'active' || voiceBridge.getStatus() === 'loading') {
        voiceBridge.stop();
        save.voiceOn = false;
        writeSave(save);
        return false;
      }
      const ok = await voiceBridge.start();
      save.voiceOn = ok;
      writeSave(save);
      if (ok) {
        sfx.play('sparkle');
        void voice.append([{ path: 'tts-v5/v5_mic_on.mp3', fallback: '小话筒打开啦，大声说出来一起玩吧！' }]);
      } else {
        sfx.play('boing');
      }
      return ok;
    },
    getGestureStatus() {
      return handBridge.getStatus();
    },
    getVoiceStatus() {
      return voiceBridge.getStatus();
    },
    setBackdropEdge(texAlias: string | null, fallbackTop: number, fallbackBottom = fallbackTop) {
      bleedAlias = texAlias;
      bleedTopColor = fallbackTop;
      bleedBotColor = fallbackBottom;
      drawBleed();
    },
  };

  // Drive Tweens, Drag Physics, Active Scene, HUD, Particles & Multimodal Overlay from Pixi Ticker
  app.ticker.add((ticker) => {
    if (rest.open) return;
    const dtMs = ticker.deltaMS;
    if (playClock.step(
      Math.min(1000, ticker.elapsedMS), save.playMinutesLimit,
      !document.hidden && !document.querySelector('.voice-dialog[open]') && scenes.active?.name !== 'parent' && !exitOverlay.isOpen() && !gestureGuide.isOpen(),
      !scenes.isTransitioning && !voice.isPlaying && !(scenes.active instanceof BalloonScene && scenes.active.busy) &&
      getDragInteractionPhase() !== 'grab'
    )) {
      designRoot.interactiveChildren = false;
      sfx.pauseMusic(true);
      rest.showModal();
      void voice.say('rest');
      return;
    }
    tweenMgr.step(dtMs);
    stepDragPhysics(dtMs);
    scenes.update(dtMs);
    hud.update(dtMs);
    fx.update(dtMs);
    gestureGuide.update(dtMs);
    multimodalOverlay.update(dtMs);
  });

  // Keyboard Esc / Android TV Back button: return to map from sub-scenes, or open exit confirmation on map
  const handleBackOrExit = () => {
    const picker = document.querySelector<HTMLDialogElement>('.voice-dialog[open]');
    if (picker && !rest.open) { picker.close(); return; }
    if (rest.open) {
      rest.dispatchEvent(new Event('cancel', { cancelable: true }));
      return;
    }
    if (exitOverlay.isOpen()) {
      exitOverlay.close();
      return;
    }
    if (gestureGuide.isOpen()) {
      gestureGuide.close();
      save.gestureGuided = true;
      writeSave(save);
      handBridge.setHoverDwellEnabled(scenes.active?.name === 'map');
      return;
    }
    if (scenes.isTransitioning) return;
    const activeName = scenes.active?.name;
    if (activeName && activeName !== 'map') {
      ctx.goMap();
    } else {
      ctx.requestExit();
    }
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleBackOrExit();
    }
  });
  registerTvBackButton(handleBackOrExit);

  // Expose structured debug/E2E hook only in DEV or when `?e2e` query param is present
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV || params.has('e2e')) {
    const hook: V5TestHook = {
      sceneName: () => scenes.active?.name ?? '',
      layout: () => currentLayout,
      designToScreen,
      getFeedState: () =>
        scenes.active instanceof FeedGuluScene ? scenes.active.getDebugState() : null,
      getTrainState: () =>
        scenes.active instanceof TrainBlendScene ? scenes.active.getDebugState() : null,
      getSlideState: () =>
        scenes.active instanceof ToneSlideScene ? scenes.active.getDebugState() : null,
      getHanziState: () =>
        scenes.active instanceof HanziMagicScene ? scenes.active.getDebugState() : null,
      getCountState: () =>
        scenes.active instanceof CountOrchardScene ? scenes.active.getDebugState() : null,
      getShapeState: () =>
        scenes.active instanceof ShapeCastleScene ? scenes.active.getDebugState() : null,
      getBookState: () =>
        scenes.active instanceof StickerBookScene ? scenes.active.getDebugState() : null,
      goMap: () => ctx.goMap(),
      goFeedGulu: () => ctx.goFeedGulu(),
      goTrain: () => ctx.goTrain(),
      goSlide: () => ctx.goSlide(),
      goHanzi: () => ctx.goHanzi(),
      goCount: () => ctx.goCount(),
      goShape: () => ctx.goShape(),
      goStickerBook: () => ctx.goStickerBook(),
      goParent: () => ctx.goParent(),
      requestExit: () => ctx.requestExit(),
      isExitConfirmOpen: () => exitOverlay.isOpen(),
      openGestureGuide: () => ctx.openGestureGuide(),
      isGestureGuideOpen: () => gestureGuide.isOpen(),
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
      injectHand: (frame) => handBridge.injectFrame(frame),
      injectVoice: (level, transcript) => voiceBridge.injectSyntheticVoice(level, transcript),
      toggleGesture: () => ctx.toggleGesture(),
      toggleVoice: () => ctx.toggleVoice(),
      getMultimodalStatus: () => ({
        gesture: handBridge.getStatus(),
        voice: voiceBridge.getStatus(),
      }),
      advancePlayTime: (ms) => { playClock.step(ms, save.playMinutesLimit, true, false); },
      setAllStars: () => {
        save.levelStars = {
          feed_gulu: 3,
          train: 3,
          slide: 3,
          hanzi: 3,
          count: 3,
          shape: 3,
        };
        writeSave(save);
      },
    };
    (window as unknown as { __v5?: V5TestHook }).__v5 = hook;
  }

  // Launch straight onto the Clay Island Map!
  await goScene(new MapScene(ctx), { instant: true });
  bootEl.classList.add('is-done');
  window.setTimeout(() => bootEl.remove(), 400);
}
