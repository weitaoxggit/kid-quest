import { Container, Graphics, Sprite, Text, TextStyle } from 'pixi.js';
import { getTex } from '../core/Assets';
import { DESIGN_W } from '../core/Layout';
import type { HandBridge } from '../input/HandBridge';
import type { VoiceBridge } from '../input/VoiceBridge';

const WAVE_COLORS = [0xff6b8b, 0xff9f43, 0xffd23f, 0x5cd87b, 0x4cc9f0, 0x8b7bff, 0xff7eb6];

interface SparkleDot {
  gfx: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * Pure PixiJS visual layer for Multimodal Hand + Voice interaction:
 * - Floating 3D clay magic hand cursor with golden pinch halo, dwell ring & finger-count badge
 * - Compact bottom-center rainbow voice equalizer pill when mic is active
 * Zero DOM clutter, zero camera debug box, eventMode='none' so it never intercepts clicks!
 */
export class MultimodalOverlay extends Container {
  private readonly handGroup = new Container();
  private readonly handSprite: Sprite;
  private readonly handBaseScale: number;
  private readonly haloRing = new Graphics();
  private readonly dwellRing = new Graphics();
  private readonly fingerBadge = new Container();
  private readonly fingerText: Text;

  private readonly voicePill = new Container();
  private readonly voiceBars: Graphics[] = [];

  private readonly sparkleLayer = new Container();
  private readonly sparkles: SparkleDot[] = [];
  private lastSparkleX = -999;
  private lastSparkleY = -999;
  private animT = 0;

  constructor(
    private readonly hand: HandBridge,
    private readonly voice: VoiceBridge
  ) {
    super();
    this.eventMode = 'none';
    this.interactiveChildren = false;

    this.addChild(this.sparkleLayer);

    // Compact bottom-center rainbow soundwave pill (only visible while voice is active)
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

    // Floating 3D clay magic hand cursor
    this.handGroup.addChild(this.haloRing, this.dwellRing);
    this.handSprite = new Sprite(getTex('prop_hand_clay'));
    this.handSprite.anchor.set(0.28, 0.14);
    const texMax = Math.max(1, this.handSprite.texture.width, this.handSprite.texture.height);
    this.handBaseScale = 116 / texMax;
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

  update(dtMs: number): void {
    this.animT += dtMs * 0.008;

    // 1. Update magic hand cursor
    const snap = this.hand.getSnapshot();
    this.handGroup.visible = snap.present;
    if (snap.present) {
      this.handGroup.position.set(snap.x, snap.y);
      const targetScale = this.handBaseScale * (snap.grabbing ? 0.86 : 1.0);
      this.handSprite.scale.set(
        this.handSprite.scale.x + (targetScale - this.handSprite.scale.x) * 0.3
      );
      this.handSprite.rotation = snap.grabbing ? -0.18 : 0.04;

      // Golden pinch/grab halo ring
      this.haloRing.clear();
      if (snap.grabbing) {
        const pulseR = 42 + Math.sin(this.animT * 2.4) * 5;
        this.haloRing
          .circle(0, 0, pulseR)
          .fill({ color: 0xffe478, alpha: 0.28 })
          .stroke({ color: 0xffb703, width: 7 });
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

      // Steady finger count badge (1..5)
      if (!snap.grabbing && snap.fingerCount >= 1 && snap.fingerHoldProgress > 0.2) {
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
    }

    // 2. Update rainbow voice equalizer pill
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

    // 3. Step sparkles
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
