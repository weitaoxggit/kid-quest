import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { getTex } from '../core/Assets';
import { DESIGN_W } from '../core/Layout';
import type { HandPoseKind } from '../input/GestureMath';
import type { BridgeStatus, HandBridge } from '../input/HandBridge';
import type { VoiceBridge } from '../input/VoiceBridge';
import { getClayHandTextures, handPoseVisual } from './ClayHandArt';
import { getDragInteractionPhase } from './DragController';

const FONT = "'ZCOOL KuaiLe', 'PingFang SC', 'Microsoft YaHei', sans-serif";
const WAVE_COLORS = [0xff6b8b, 0xff9f43, 0xffd23f, 0x5cd87b, 0x4cc9f0, 0x8b7bff, 0xff7eb6];

interface SparkleDot {
  gfx: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface PatRipple {
  gfx: Graphics;
  life: number;
  maxLife: number;
}

export interface MultimodalContextInfo {
  sceneName: string;
  isModalOpen: boolean;
  isGuideOpen: boolean;
  countTarget?: number;
}

/**
 * Pure PixiJS visual & guidance layer for Multimodal Hand + Voice interaction:
 * - Floating 3D clay magic hand cursor that transforms between open / point / pinch / fist poses
 * - Pre-grab hover capture reticle + golden grab burst & grip lock ring
 * - Compact bottom-left mirrored camera preview bubble (auto-highlights when hand is missing!)
 * - Zero-clutter contextual gesture coach pill + friendly unavailable toast
 * - Compact bottom-center rainbow voice equalizer pill when mic is active
 */
export class MultimodalOverlay extends Container {
  private readonly handGroup = new Container();
  private readonly handSprite: Sprite;
  private handBaseScale: number;
  private lastPose: HandPoseKind = 'point';
  private wasGrabbing = false;
  private readonly haloRing = new Graphics();
  private readonly dwellRing = new Graphics();
  private readonly fingerBadge = new Container();
  private readonly fingerText: Text;

  private readonly voicePill = new Container();
  private readonly voiceBars: Graphics[] = [];

  // Live mirrored webcam preview bubble (bottom-left corner)
  private readonly camBubble = new Container();
  private readonly camCanvas: HTMLCanvasElement | null = null;
  private readonly camCtx: CanvasRenderingContext2D | null = null;
  private readonly camTex: Texture = Texture.EMPTY;
  private readonly camSprite: Sprite;
  private readonly camBorder = new Graphics();
  private readonly camMissingMask = new Graphics();
  private readonly camMissingHand: Sprite;
  private camRefreshAcc = 0;

  // Contextual gesture coach pill (sits right beside camBubble or cleanly at bottom-left)
  private readonly coachPill = new Container();
  private readonly coachBg = new Graphics();
  private readonly coachIcon: Sprite;
  private readonly coachText: Text;
  private unavailableToastUntil = 0;
  private lastStatus: BridgeStatus = 'off';

  private readonly sparkleLayer = new Container();
  private readonly sparkles: SparkleDot[] = [];
  private readonly ripples: PatRipple[] = [];
  private lastSparkleX = -999;
  private lastSparkleY = -999;
  private animT = 0;

  constructor(
    private readonly hand: HandBridge,
    private readonly voice: VoiceBridge,
    private readonly getContext?: () => MultimodalContextInfo
  ) {
    super();
    this.eventMode = 'none';
    this.interactiveChildren = false;

    this.addChild(this.sparkleLayer);

    // 1. Compact bottom-center rainbow soundwave pill (only visible while voice is active)
    const pillBg = new Graphics();
    pillBg
      .roundRect(-132, -30, 264, 60, 30)
      .fill({ color: 0xfff8ea, alpha: 0.92 })
      .stroke({ color: 0xe3b97c, width: 5 });
    this.voicePill.addChild(pillBg);

    const micIcon = new Sprite(getTex('prop_mic'));
    micIcon.anchor.set(0.5);
    micIcon.width = 40;
    micIcon.height = 40;
    micIcon.position.set(-96, 0);
    this.voicePill.addChild(micIcon);

    for (let i = 0; i < WAVE_COLORS.length; i++) {
      const bar = new Graphics();
      bar.position.set(-48 + i * 24, 0);
      this.voiceBars.push(bar);
      this.voicePill.addChild(bar);
    }
    this.voicePill.position.set(DESIGN_W / 2, 1026);
    this.voicePill.visible = false;
    this.addChild(this.voicePill);

    // 2. Bottom-left mini mirrored camera bubble (148x110)
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 120;
      const ctx2d = c.getContext('2d');
      if (ctx2d) {
        this.camCanvas = c;
        this.camCtx = ctx2d;
        this.camTex = Texture.from(c);
      }
    }
    this.camBubble.position.set(114, 968);

    const camShadow = new Graphics();
    camShadow.roundRect(-72, -50, 148, 112, 24).fill({ color: 0x3a2510, alpha: 0.22 });
    this.camBubble.addChild(camShadow);

    const camMask = new Graphics();
    camMask.roundRect(-72, -54, 144, 108, 22).fill({ color: 0xffffff });
    this.camSprite = new Sprite(this.camTex);
    this.camSprite.anchor.set(0.5);
    this.camSprite.width = 144;
    this.camSprite.height = 108;
    this.camSprite.mask = camMask;
    this.camBubble.addChild(camMask, this.camSprite);

    this.camMissingMask.roundRect(-72, -54, 144, 108, 22).fill({ color: 0xfff8ea, alpha: 0.85 });
    this.camMissingHand = new Sprite(getClayHandTextures().open);
    this.camMissingHand.anchor.set(0.5);
    this.camMissingHand.scale.set(0.36);
    this.camBubble.addChild(this.camMissingMask, this.camMissingHand);

    this.camBubble.addChild(this.camBorder);
    this.camBubble.visible = false;
    this.addChild(this.camBubble);

    // 3. Bottom-left contextual gesture coach pill
    this.coachPill.position.set(202, 992);
    this.coachPill.addChild(this.coachBg);
    const coachIconBg = new Graphics();
    coachIconBg
      .circle(34, 0, 22)
      .fill({ color: 0x62a8e5, alpha: 0.24 })
      .stroke({ color: 0xffffff, width: 2.5 });
    this.coachPill.addChild(coachIconBg);
    this.coachIcon = new Sprite(getClayHandTextures().open);
    this.coachIcon.anchor.set(0.5);
    this.coachIcon.scale.set(0.22);
    this.coachIcon.position.set(34, 0);
    this.coachPill.addChild(this.coachIcon);

    this.coachText = new Text({
      text: '',
      style: new TextStyle({ fontFamily: FONT, fontSize: 23, fill: 0x5c3718 }),
    });
    this.coachText.anchor.set(0, 0.5);
    this.coachText.position.set(66, 0);
    this.coachPill.addChild(this.coachText);
    this.coachPill.visible = false;
    this.addChild(this.coachPill);

    // 4. Floating 3D clay magic hand cursor
    this.handGroup.addChild(this.haloRing, this.dwellRing);
    const initVis = handPoseVisual('point');
    this.handSprite = new Sprite(initVis.texture);
    this.handSprite.anchor.set(initVis.anchorX, initVis.anchorY);
    const texMax = Math.max(1, this.handSprite.texture.width, this.handSprite.texture.height);
    this.handBaseScale = initVis.baseDim / texMax;
    this.handSprite.scale.set(this.handBaseScale);
    this.handGroup.addChild(this.handSprite);

    // Floating finger count clay bubble badge (shown beside hand when 1..5 fingers steady!)
    const badgeBg = new Graphics();
    badgeBg
      .circle(0, 0, 32)
      .fill({ color: 0xffd23f })
      .stroke({ color: 0xffffff, width: 5 });
    this.fingerText = new Text({
      text: '1',
      style: new TextStyle({
        fontFamily: "'ZCOOL KuaiLe', 'Fredoka', sans-serif",
        fontSize: 40,
        fill: 0x5c3718,
      }),
    });
    this.fingerText.anchor.set(0.5);
    this.fingerBadge.addChild(badgeBg, this.fingerText);
    this.fingerBadge.position.set(74, -18);
    this.fingerBadge.visible = false;
    this.handGroup.addChild(this.fingerBadge);

    this.handGroup.visible = false;
    this.addChild(this.handGroup);
  }

  /** Trigger a short friendly toast when camera is unavailable or denied. */
  showUnavailableToast(): void {
    this.unavailableToastUntil = performance.now() + 4200;
  }

  update(dtMs: number): void {
    this.animT += dtMs * 0.008;
    const nowMs = performance.now();
    const status = this.hand.getStatus();
    if (status === 'unavailable' && this.lastStatus !== 'unavailable') {
      this.unavailableToastUntil = nowMs + 4200;
    }
    this.lastStatus = status;

    const snap = this.hand.getSnapshot();
    const dragPhase = getDragInteractionPhase();
    const ctxInfo = this.getContext?.() ?? { sceneName: 'map', isModalOpen: false, isGuideOpen: false };
    const allowGuidance =
      !ctxInfo.isModalOpen &&
      (ctxInfo.sceneName === 'map' ||
        ctxInfo.sceneName === 'feed_gulu' ||
        ctxInfo.sceneName === 'train' ||
        ctxInfo.sceneName === 'slide' ||
        ctxInfo.sceneName === 'hanzi' ||
        ctxInfo.sceneName === 'count' ||
        ctxInfo.sceneName === 'shape');

    // 1. Update magic hand cursor & pose texture
    this.handGroup.visible = snap.present;
    if (snap.present) {
      if (snap.pose !== this.lastPose) {
        this.lastPose = snap.pose;
        const vis = handPoseVisual(snap.pose);
        this.handSprite.texture = vis.texture;
        this.handSprite.anchor.set(vis.anchorX, vis.anchorY);
        const texMax = Math.max(1, vis.texture.width, vis.texture.height);
        this.handBaseScale = vis.baseDim / texMax;
        this.handSprite.scale.set(this.handBaseScale * (snap.grabbing ? 1.08 : 1.0));
      }

      if (snap.grabbing && !this.wasGrabbing) {
        this.spawnGrabBurst(snap.x, snap.y);
      }
      if (snap.patFired) {
        this.spawnPatRipple(snap.x, snap.y);
      }
      this.wasGrabbing = snap.grabbing;

      this.handGroup.position.set(snap.x, snap.y);
      const hoverBoost = !snap.grabbing && dragPhase === 'hover' ? 1.08 : 1.0;
      const targetScale = this.handBaseScale * (snap.grabbing ? 0.94 : hoverBoost);
      this.handSprite.scale.set(
        this.handSprite.scale.x + (targetScale - this.handSprite.scale.x) * 0.34
      );
      this.handSprite.rotation = snap.grabbing ? -0.08 : 0.03;

      // Capture / Grip halo ring
      this.haloRing.clear();
      if (snap.grabbing) {
        const pulseR = 46 + Math.sin(this.animT * 2.6) * 4;
        this.haloRing
          .circle(0, 0, pulseR)
          .fill({ color: 0xffe478, alpha: 0.34 })
          .stroke({ color: 0xffa703, width: 7 });
        this.haloRing
          .circle(0, 0, pulseR - 11)
          .stroke({ color: 0xffffff, width: 3.5, alpha: 0.88 });
      } else if (dragPhase === 'hover') {
        const pulseR = 36 + Math.sin(this.animT * 2.8) * 4;
        this.haloRing
          .circle(0, 0, pulseR)
          .fill({ color: 0x8ef29e, alpha: 0.28 })
          .stroke({ color: 0x4cd964, width: 6 });
      } else {
        this.haloRing
          .circle(0, 0, 26)
          .fill({ color: 0xffffff, alpha: 0.24 })
          .stroke({ color: 0xffe89e, width: 4 });
      }

      // Map hover-dwell radial ring
      this.dwellRing.clear();
      if (snap.dwellProgress > 0.04) {
        const start = -Math.PI / 2;
        const end = start + Math.PI * 2 * snap.dwellProgress;
        const r = 46;
        this.dwellRing
          .moveTo(Math.cos(start) * r, Math.sin(start) * r)
          .arc(0, 0, r, start, end)
          .stroke({ color: 0x5cd87b, width: 9, cap: 'round' });
      }

      // Steady finger count badge (1..5), only shown in CountOrchard where finger counting is active!
      if (
        ctxInfo.sceneName === 'count' &&
        !snap.grabbing &&
        snap.fingerCount >= 1 &&
        snap.fingerHoldProgress > 0.2
      ) {
        this.fingerBadge.visible = true;
        this.fingerText.text = String(snap.fingerCount);
        const s = 0.85 + 0.2 * snap.fingerHoldProgress;
        this.fingerBadge.scale.set(s);
      } else {
        this.fingerBadge.visible = false;
      }

      // Gentle fairy-dust sparkle trail when hand moves
      const moved = Math.hypot(snap.x - this.lastSparkleX, snap.y - this.lastSparkleY);
      if (moved > 28) {
        this.lastSparkleX = snap.x;
        this.lastSparkleY = snap.y;
        this.spawnSparkle(snap.x, snap.y, snap.grabbing ? 0xffc83d : 0xfff3b0);
      }
    } else {
      this.wasGrabbing = false;
    }

    // 2. Update live mirrored camera preview bubble (only when real video stream is running)
    const video = this.hand.getVideoElement();
    const hasLiveVideo = Boolean(video && video.readyState >= 2);
    const showCamBubble = allowGuidance && status === 'active' && (hasLiveVideo || !snap.present);
    this.camBubble.visible = showCamBubble;
    if (showCamBubble) {
      this.camRefreshAcc += dtMs;
      if (hasLiveVideo && video && this.camCanvas && this.camCtx && this.camRefreshAcc >= 80) {
        this.camRefreshAcc = 0;
        const w = this.camCanvas.width;
        const h = this.camCanvas.height;
        this.camCtx.save();
        this.camCtx.translate(w, 0);
        this.camCtx.scale(-1, 1);
        this.camCtx.drawImage(video, 0, 0, w, h);
        this.camCtx.restore();
        this.camTex.source.update();
      }
      this.camSprite.visible = hasLiveVideo;
      this.camMissingMask.visible = !snap.present;
      this.camMissingHand.visible = !snap.present;
      if (!snap.present) {
        this.camMissingHand.rotation = Math.sin(this.animT * 1.1) * 0.24;
      }
      this.camBubble.alpha = snap.present ? 0.78 : 1;
      this.camBorder.clear();
      this.camBorder
        .roundRect(-72, -54, 144, 108, 22)
        .stroke({ color: snap.present ? 0x5cd87b : 0xffb703, width: snap.present ? 5 : 6 });
    }

    // 3. Update contextual gesture coach pill
    this.updateCoachPill(status, snap, dragPhase, ctxInfo, allowGuidance, showCamBubble, nowMs);

    // 4. Update rainbow voice equalizer pill
    const voiceActive = this.voice.getStatus() === 'active';
    this.voicePill.visible = voiceActive;
    if (voiceActive) {
      const lvl = this.voice.getLevel();
      for (let i = 0; i < this.voiceBars.length; i++) {
        const bar = this.voiceBars[i]!;
        const wave = 0.55 + 0.45 * Math.sin(this.animT * 2.1 + i * 0.9);
        const h = Math.max(10, 10 + (lvl * 34 + 5) * wave);
        bar.clear();
        bar.roundRect(-6, -h / 2, 12, h, 6).fill({ color: WAVE_COLORS[i]! });
      }
    }

    // 5. Step sparkles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i]!;
      sp.life += dtMs;
      if (sp.life >= sp.maxLife) {
        this.sparkleLayer.removeChild(sp.gfx);
        sp.gfx.destroy();
        this.sparkles.splice(i, 1);
        continue;
      }
      const p = sp.life / sp.maxLife;
      sp.gfx.x += sp.vx * (dtMs / 1000);
      sp.gfx.y += sp.vy * (dtMs / 1000);
      sp.gfx.alpha = 1 - p;
      sp.gfx.scale.set(1 - p * 0.55);
    }

    // 6. Step pat shockwave ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i]!;
      rp.life += dtMs;
      if (rp.life >= rp.maxLife) {
        this.sparkleLayer.removeChild(rp.gfx);
        rp.gfx.destroy();
        this.ripples.splice(i, 1);
        continue;
      }
      const p = rp.life / rp.maxLife;
      rp.gfx.scale.set(0.6 + p * 1.45);
      rp.gfx.alpha = 1 - p;
    }
  }

  private updateCoachPill(
    status: BridgeStatus,
    snap: ReturnType<HandBridge['getSnapshot']>,
    dragPhase: ReturnType<typeof getDragInteractionPhase>,
    ctxInfo: MultimodalContextInfo,
    allowGuidance: boolean,
    hasCamBubble: boolean,
    nowMs: number
  ): void {
    const showToast = status === 'unavailable' && nowMs < this.unavailableToastUntil;
    if (!allowGuidance || ctxInfo.isGuideOpen || (status !== 'active' && status !== 'loading' && !showToast)) {
      this.coachPill.visible = false;
      return;
    }

    const clay = getClayHandTextures();
    let msg = '';
    let iconTex = clay.open;
    let borderCol = 0xe3b97c;

    if (showToast) {
      msg = '未检测到摄像头，用鼠标或触屏继续玩哦';
      iconTex = clay.point;
      borderCol = 0xff9f43;
    } else if (status === 'loading') {
      msg = '正在唤醒魔法小手...';
      iconTex = clay.open;
      borderCol = 0xffb703;
    } else if (!snap.present) {
      msg = '对着镜头伸出小手挥一挥';
      iconTex = clay.open;
      borderCol = 0xffb703;
    } else if (ctxInfo.sceneName === 'map') {
      if (dragPhase === 'hover') {
        msg = '对准啦！向前拍一拍 或 握拳进入';
        iconTex = Math.sin(this.animT * 1.8) > 0 ? clay.fist : clay.open;
        borderCol = 0x5cd87b;
      } else {
        msg = '张开小手移到想玩的小岛上';
        iconTex = clay.open;
        borderCol = 0xe3b97c;
      }
    } else if (dragPhase === 'grab' || snap.grabbing) {
      msg = '抓住啦！移到目标，张手松开';
      iconTex = clay.fist;
      borderCol = 0xffb703;
    } else if (dragPhase === 'hover') {
      msg =
        ctxInfo.sceneName === 'slide'
          ? '抓住豆豆！握拳沿着滑梯滑下去'
          : ctxInfo.sceneName === 'hanzi'
            ? '对准亮点！握拳/捏住跟着写'
            : '对准啦！握拳或捏住抓起来';
      iconTex = Math.sin(this.animT * 1.8) > 0 ? clay.fist : clay.open;
      borderCol = 0x5cd87b;
    } else if (ctxInfo.sceneName === 'slide') {
      msg = '把手移到豆豆上，握拳滑下去';
      iconTex = clay.open;
    } else if (ctxInfo.sceneName === 'hanzi') {
      msg = '移到亮小点，握拳跟着画一画';
      iconTex = clay.open;
    } else if (ctxInfo.sceneName === 'count' && (ctxInfo.countTarget ?? 9) <= 5) {
      msg = '移到果子握拳摘，也可稳定比 1~5 手指';
      iconTex = clay.open;
    } else {
      msg = '张手移到物品上，握拳抓起来';
      iconTex = clay.open;
    }

    this.coachPill.visible = true;
    this.coachPill.position.set(hasCamBubble ? 202 : 44, 992);
    this.coachIcon.texture = iconTex;
    this.coachIcon.scale.set(36 / Math.max(1, iconTex.width, iconTex.height));
    this.coachIcon.rotation = !snap.present ? Math.sin(this.animT * 1.2) * 0.2 : 0;

    if (this.coachText.text !== msg) {
      this.coachText.text = msg;
    }
    const pillW = Math.max(296, Math.min(448, Math.ceil(this.coachText.width) + 94));
    this.coachBg.clear();
    this.coachBg
      .roundRect(0, -30, pillW, 60, 30)
      .fill({ color: 0xfff8ea, alpha: 0.94 })
      .stroke({ color: borderCol, width: 4.5 });
  }

  private spawnPatRipple(x: number, y: number): void {
    const g = new Graphics();
    g.circle(0, 0, 56).stroke({ color: 0x4cd964, width: 8, alpha: 0.92 });
    g.circle(0, 0, 38).stroke({ color: 0xffd23f, width: 5, alpha: 0.85 });
    g.position.set(x, y);
    this.sparkleLayer.addChild(g);
    this.ripples.push({ gfx: g, life: 0, maxLife: 380 });
    this.spawnGrabBurst(x, y);
  }

  private spawnGrabBurst(x: number, y: number): void {
    const count = 8;
    for (let i = 0; i < count; i++) {
      if (this.sparkles.length > 34) break;
      const a = (i / count) * Math.PI * 2;
      const spd = 85 + Math.random() * 55;
      const g = new Graphics();
      g.circle(0, 0, 8).fill({ color: i % 2 === 0 ? 0xffd23f : 0xfff7c2 }).stroke({ color: 0xffffff, width: 2 });
      g.position.set(x, y);
      this.sparkleLayer.addChild(g);
      this.sparkles.push({
        gfx: g,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 340,
      });
    }
  }

  private spawnSparkle(x: number, y: number, color: number): void {
    if (this.sparkles.length > 26) return;
    const g = new Graphics();
    g.circle(0, 0, 7).fill({ color }).stroke({ color: 0xffffff, width: 2 });
    g.position.set(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 20);
    this.sparkleLayer.addChild(g);
    this.sparkles.push({
      gfx: g,
      vx: (Math.random() - 0.5) * 45,
      vy: -20 - Math.random() * 40,
      life: 0,
      maxLife: 420,
    });
  }
}
