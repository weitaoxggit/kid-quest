import { Container, Graphics } from 'pixi.js';
import { PixiStage } from './PixiStage';
import { renderDoudouSvg, renderGuluSvg } from '../render/Artwork';

export type MascotKind = 'doudou' | 'gulu';
export type MascotState = 'idle' | 'happy' | 'open' | 'chew' | 'curious' | 'talk' | 'celebrate';

export interface LiveMascotOptions {
  host: HTMLElement;
  kind: MascotKind;
  size?: number;
  initialState?: MascotState;
  lowPower?: boolean;
}

const STROKE = 0x4a342a;

/**
 * Living 60fps Skeletal/Procedural PixiJS Character Rig for Doudou (Fox) & Gulu (Monster).
 *
 * Replaces static SVG string-swapping with continuous animated bones:
 * - Organic breathing squash-and-stretch
 * - Automatic natural eye blinking
 * - 360-degree smooth pupil & subtle head tracking toward pointer / hand cursor
 * - Real-time microphone RMS mouth-open lip-sync
 * - Spring-physics ear perks, joyful jumps, and chewing bounce
 * - Gracefully preserves SVG fallback class (`.v3-gulu-svg` / `.v3-doudou-svg`) when WebGL is unavailable
 */
export class LiveMascotRig {
  private readonly host: HTMLElement;
  private readonly kind: MascotKind;
  private readonly size: number;
  private stage: PixiStage | null = null;
  private destroyed = false;

  private state: MascotState;
  private stateTimer = 0;
  private lookTargetX = 0;
  private lookTargetY = 0;
  private lookX = 0;
  private lookY = 0;
  private voiceRms = 0;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private jumpVel = 0;
  private jumpOffset = 0;

  // Rig containers
  private rigRoot = new Container();
  private bodyGroup = new Container();
  private earLeft = new Container();
  private earRight = new Container();
  private eyeLeftPupil = new Graphics();
  private eyeRightPupil = new Graphics();
  private eyelids = new Graphics();
  private mouthGfx = new Graphics();
  private sparkleGroup = new Container();

  constructor(opts: LiveMascotOptions) {
    this.host = opts.host;
    this.kind = opts.kind;
    this.size = opts.size ?? 140;
    this.state = opts.initialState ?? 'idle';

    // Always mount an accessible semantic wrapper; in jsdom it displays SVG fallback,
    // in real browsers PixiJS renders live 60fps animated mascot over it.
    this.host.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = `v3-live-mascot is-${this.kind}`;
    wrapper.style.position = 'relative';
    wrapper.style.width = `${this.size}px`;
    wrapper.style.height = `${this.size}px`;
    wrapper.style.display = 'inline-flex';
    wrapper.style.alignItems = 'center';
    wrapper.style.justifyContent = 'center';

    const fallback = document.createElement('div');
    fallback.className = 'v3-mascot-fallback';
    fallback.style.width = '100%';
    fallback.style.height = '100%';
    fallback.innerHTML =
      this.kind === 'gulu' ? renderGuluSvg('open') : renderDoudouSvg('happy');
    wrapper.appendChild(fallback);
    this.host.appendChild(wrapper);

    const stage = new PixiStage({
      host: wrapper,
      width: this.size,
      height: this.size,
      className: 'v3-mascot-canvas',
      lowPower: opts.lowPower,
    });
    stage.canvas.style.position = 'absolute';
    stage.canvas.style.inset = '0';
    stage.canvas.style.width = '100%';
    stage.canvas.style.height = '100%';
    stage.canvas.style.pointerEvents = 'none';
    this.stage = stage;

    void stage.whenReady().then((ok) => {
      if (!ok || this.destroyed) return;
      // Hide static SVG once WebGL rig is live
      fallback.style.opacity = '0';
      this.buildRig();
      stage.root.addChild(this.rigRoot);
      stage.onTick((dt, elapsed) => this.update(dt, elapsed));
    });
  }

  public setState(next: MascotState): void {
    this.state = next;
    this.stateTimer = 0;
    if (next === 'happy' || next === 'celebrate' || next === 'chew') {
      this.jumpVel = -210;
    }
  }

  /** Set normalized look target in [-1, 1] for both axes. */
  public setLookTarget(nx: number, ny: number): void {
    this.lookTargetX = Math.max(-1, Math.min(1, nx));
    this.lookTargetY = Math.max(-1, Math.min(1, ny));
  }

  /** Drive live lip-sync mouth opening from microphone RMS (0..1). */
  public setVoiceRms(rms: number): void {
    this.voiceRms = Math.max(0, Math.min(1, rms));
  }

  public triggerJump(): void {
    this.jumpVel = -240;
  }

  private buildRig(): void {
    const s = this.size / 120;
    this.rigRoot.position.set(this.size / 2, this.size * 0.56);
    this.rigRoot.scale.set(s);

    this.bodyGroup = new Container();
    this.rigRoot.addChild(this.bodyGroup);

    // Soft ground contact shadow
    const shadow = new Graphics();
    shadow.ellipse(0, 46, 36, 9).fill({ color: 0x4a342a, alpha: 0.18 });
    this.rigRoot.addChildAt(shadow, 0);

    if (this.kind === 'doudou') {
      this.buildDoudouParts();
    } else {
      this.buildGuluParts();
    }

    this.bodyGroup.addChild(this.eyelids);
    this.bodyGroup.addChild(this.mouthGfx);
    this.rigRoot.addChild(this.sparkleGroup);
    this.buildSparkles();
    this.redrawMouth(0);
  }

  private buildDoudouParts(): void {
    // Left Ear (pivoted at base for independent twitch/perk)
    this.earLeft = new Container();
    this.earLeft.position.set(-28, -22);
    const elG = new Graphics();
    elG
      .moveTo(-8, 12)
      .lineTo(-16, -26)
      .lineTo(18, -8)
      .closePath()
      .fill(0xf08a4b)
      .stroke({ color: STROKE, width: 5, join: 'round' });
    elG.moveTo(-5, 6).lineTo(-9, -14).lineTo(10, -4).closePath().fill(0xffd7b5);
    this.earLeft.addChild(elG);

    // Right Ear
    this.earRight = new Container();
    this.earRight.position.set(28, -22);
    const erG = new Graphics();
    erG
      .moveTo(8, 12)
      .lineTo(16, -26)
      .lineTo(-18, -8)
      .closePath()
      .fill(0xf08a4b)
      .stroke({ color: STROKE, width: 5, join: 'round' });
    erG.moveTo(5, 6).lineTo(9, -14).lineTo(-10, -4).closePath().fill(0xffd7b5);
    this.earRight.addChild(erG);

    this.bodyGroup.addChild(this.earLeft, this.earRight);

    // Warm plush fox head/body
    const head = new Graphics();
    head
      .ellipse(0, 2, 41, 37)
      .fill(0xf08a4b)
      .stroke({ color: STROKE, width: 5 });
    // Soft highlight arc on forehead
    head.ellipse(-12, -20, 14, 6).fill({ color: 0xffb782, alpha: 0.55 });
    // Cream cheek ruff
    head
      .moveTo(-36, 10)
      .quadraticCurveTo(-18, -4, 0, 2)
      .quadraticCurveTo(18, -4, 36, 10)
      .quadraticCurveTo(30, 36, 0, 38)
      .quadraticCurveTo(-30, 36, -36, 10)
      .closePath()
      .fill(0xfff7e6);
    // Rosy cheeks
    head.ellipse(-27, 10, 7, 4.5).fill({ color: 0xff8ea0, alpha: 0.78 });
    head.ellipse(27, 10, 7, 4.5).fill({ color: 0xff8ea0, alpha: 0.78 });
    // Cute nose
    head.ellipse(0, 8, 6.5, 4.5).fill(STROKE);
    head.circle(-2, 6.5, 1.6).fill(0xffffff);
    this.bodyGroup.addChild(head);

    // Eyes sclera
    const eyes = new Graphics();
    eyes.circle(-16, -4, 8).fill(0xffffff).stroke({ color: STROKE, width: 3.4 });
    eyes.circle(16, -4, 8).fill(0xffffff).stroke({ color: STROKE, width: 3.4 });
    this.bodyGroup.addChild(eyes);

    // Pupils with specular glints
    this.eyeLeftPupil = new Graphics();
    this.eyeLeftPupil.circle(0, 0, 4.3).fill(STROKE);
    this.eyeLeftPupil.circle(-1.5, -1.5, 1.6).fill(0xffffff);
    this.eyeLeftPupil.position.set(-16, -4);

    this.eyeRightPupil = new Graphics();
    this.eyeRightPupil.circle(0, 0, 4.3).fill(STROKE);
    this.eyeRightPupil.circle(-1.5, -1.5, 1.6).fill(0xffffff);
    this.eyeRightPupil.position.set(16, -4);

    this.bodyGroup.addChild(this.eyeLeftPupil, this.eyeRightPupil);
  }

  private buildGuluParts(): void {
    // Little golden horns (use earLeft/earRight pivots for lively wiggle)
    this.earLeft = new Container();
    this.earLeft.position.set(-22, -32);
    const hl = new Graphics();
    hl.moveTo(-4, 6)
      .lineTo(-12, -16)
      .lineTo(10, -2)
      .closePath()
      .fill(0xffd93d)
      .stroke({ color: STROKE, width: 4.5, join: 'round' });
    this.earLeft.addChild(hl);

    this.earRight = new Container();
    this.earRight.position.set(22, -32);
    const hr = new Graphics();
    hr.moveTo(4, 6)
      .lineTo(12, -16)
      .lineTo(-10, -2)
      .closePath()
      .fill(0xffd93d)
      .stroke({ color: STROKE, width: 4.5, join: 'round' });
    this.earRight.addChild(hr);

    this.bodyGroup.addChild(this.earLeft, this.earRight);

    // Plump fuzzy green monster body
    const body = new Graphics();
    body
      .roundRect(-40, -38, 80, 82, 34)
      .fill(0x6bcb77)
      .stroke({ color: STROKE, width: 5.2 });
    // Soft highlight & belly patch
    body.ellipse(-14, -22, 14, 7).fill({ color: 0xa4f0aa, alpha: 0.6 });
    body.ellipse(0, 22, 28, 17).fill({ color: 0xb6f0b0, alpha: 0.72 });
    // Rosy cheeks
    body.ellipse(-28, 6, 7, 4.5).fill({ color: 0xff9ca8, alpha: 0.7 });
    body.ellipse(28, 6, 7, 4.5).fill({ color: 0xff9ca8, alpha: 0.7 });
    this.bodyGroup.addChild(body);

    // Big expressive eyes
    const eyes = new Graphics();
    eyes.circle(-15, -10, 10).fill(0xffffff).stroke({ color: STROKE, width: 3.8 });
    eyes.circle(15, -10, 10).fill(0xffffff).stroke({ color: STROKE, width: 3.8 });
    this.bodyGroup.addChild(eyes);

    this.eyeLeftPupil = new Graphics();
    this.eyeLeftPupil.circle(0, 0, 5).fill(STROKE);
    this.eyeLeftPupil.circle(-1.8, -1.8, 1.8).fill(0xffffff);
    this.eyeLeftPupil.position.set(-15, -10);

    this.eyeRightPupil = new Graphics();
    this.eyeRightPupil.circle(0, 0, 5).fill(STROKE);
    this.eyeRightPupil.circle(-1.8, -1.8, 1.8).fill(0xffffff);
    this.eyeRightPupil.position.set(15, -10);

    this.bodyGroup.addChild(this.eyeLeftPupil, this.eyeRightPupil);
  }

  private buildSparkles(): void {
    const positions = [
      { x: -46, y: -26, r: 6, c: 0xffd23f },
      { x: 46, y: -22, r: 5, c: 0x5be7ff },
      { x: 0, y: -50, r: 6.5, c: 0xff8cc6 },
    ];
    for (const p of positions) {
      const g = new Graphics();
      g.star(0, 0, 4, p.r, p.r * 0.42).fill(p.c).stroke({ color: STROKE, width: 2 });
      g.position.set(p.x, p.y);
      this.sparkleGroup.addChild(g);
    }
    this.sparkleGroup.alpha = 0;
  }

  private redrawMouth(openAmt: number): void {
    const g = this.mouthGfx;
    g.clear();
    const my = this.kind === 'gulu' ? 18 : 19;

    if (this.state === 'open') {
      const rx = 20 + Math.sin(this.stateTimer * 6) * 2;
      const ry = 14 + Math.sin(this.stateTimer * 6) * 2;
      g.ellipse(0, my, rx, ry).fill(0xd94b64).stroke({ color: STROKE, width: 4.5 });
      // Cute teeth
      g.roundRect(-11, my - ry + 1, 8, 7, 2).fill(0xffffff).stroke({ color: STROKE, width: 2.5 });
      g.roundRect(3, my - ry + 1, 8, 7, 2).fill(0xffffff).stroke({ color: STROKE, width: 2.5 });
      // Tongue
      g.ellipse(0, my + ry * 0.48, 10, 5).fill(0xff8fa8);
      return;
    }

    if (this.state === 'chew') {
      const chomp = 0.5 + 0.5 * Math.sin(this.stateTimer * 18);
      g.ellipse(0, my, 12 + chomp * 6, 5 + chomp * 8)
        .fill(0xff7c8b)
        .stroke({ color: STROKE, width: 4 });
      return;
    }

    if (this.state === 'happy' || this.state === 'celebrate') {
      g.moveTo(-16, my - 3)
        .quadraticCurveTo(0, my + 16, 16, my - 3)
        .closePath()
        .fill(0xff7c8b)
        .stroke({ color: STROKE, width: 4, join: 'round' });
      return;
    }

    if (this.state === 'curious') {
      g.circle(0, my + 1, 6.5).fill(0xff8fa8).stroke({ color: STROKE, width: 3.8 });
      return;
    }

    if (this.state === 'talk' || openAmt > 0.08) {
      const ry = 4 + Math.max(openAmt, this.state === 'talk' ? 0.5 + 0.4 * Math.sin(this.stateTimer * 15) : 0) * 11;
      g.ellipse(0, my, 11, ry).fill(0xff7c8b).stroke({ color: STROKE, width: 3.8 });
      return;
    }

    // Warm default smile
    g.moveTo(-11, my - 2)
      .quadraticCurveTo(0, my + 7, 11, my - 2)
      .stroke({ color: STROKE, width: 4.2, cap: 'round' });
  }

  private update(dt: number, elapsed: number): void {
    this.stateTimer += dt;

    // Smooth look interpolation
    const followSpeed = Math.min(1, dt * 10);
    this.lookX += (this.lookTargetX - this.lookX) * followSpeed;
    this.lookY += (this.lookTargetY - this.lookY) * followSpeed;

    // Jump spring physics
    if (this.jumpOffset < 0 || this.jumpVel !== 0) {
      this.jumpOffset += this.jumpVel * dt;
      this.jumpVel += 780 * dt;
      if (this.jumpOffset >= 0) {
        this.jumpOffset = 0;
        this.jumpVel = 0;
      }
    }

    // Organic breathing + squash-and-stretch
    const breath = Math.sin(elapsed * 2.8);
    let sx = 1 + breath * 0.025;
    let sy = 1 - breath * 0.025;
    if (this.state === 'chew') {
      const chewWave = Math.sin(this.stateTimer * 18);
      sx = 1 + chewWave * 0.08;
      sy = 1 - chewWave * 0.08;
    } else if (this.state === 'celebrate') {
      const bounce = Math.abs(Math.sin(elapsed * 7));
      this.bodyGroup.y = -bounce * 12;
      sx = 1 + (1 - bounce) * 0.06;
      sy = 1 + bounce * 0.06;
    } else {
      this.bodyGroup.y = this.jumpOffset * 0.35 + breath * 1.6;
    }

    this.bodyGroup.scale.set(sx, sy);
    // Gentle head tilt toward look direction or curious tilt
    const tiltTarget = this.state === 'curious' ? 0.14 : this.lookX * 0.06;
    this.bodyGroup.rotation += (tiltTarget - this.bodyGroup.rotation) * Math.min(1, dt * 8);

    // Lively ear/horn wiggle
    const earWave = Math.sin(elapsed * 3.4) * 0.07 + (this.state === 'happy' || this.state === 'celebrate' ? 0.12 : 0);
    this.earLeft.rotation = -earWave;
    this.earRight.rotation = earWave;

    // Pupil 360° tracking
    const eyeBaseX = this.kind === 'gulu' ? 15 : 16;
    const eyeBaseY = this.kind === 'gulu' ? -10 : -4;
    const maxOffset = this.kind === 'gulu' ? 3.8 : 3.1;
    this.eyeLeftPupil.position.set(-eyeBaseX + this.lookX * maxOffset, eyeBaseY + this.lookY * maxOffset);
    this.eyeRightPupil.position.set(eyeBaseX + this.lookX * maxOffset, eyeBaseY + this.lookY * maxOffset);

    // Automatic natural blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkProgress += dt * 9;
      if (this.blinkProgress >= Math.PI) {
        this.blinkProgress = 0;
        this.blinkTimer = 2.6 + Math.random() * 2.4;
      }
    }
    const blinkAmt = Math.sin(this.blinkProgress);
    this.eyelids.clear();
    if (this.state === 'happy' || this.state === 'celebrate') {
      // Happy curved smiling eyes overlay
      const bg = this.kind === 'gulu' ? 0x6bcb77 : 0xf08a4b;
      const r = this.kind === 'gulu' ? 11.5 : 9.5;
      this.eyelids.circle(-eyeBaseX, eyeBaseY, r).fill(bg);
      this.eyelids.circle(eyeBaseX, eyeBaseY, r).fill(bg);
      this.eyelids
        .moveTo(-eyeBaseX - 7, eyeBaseY + 2)
        .quadraticCurveTo(-eyeBaseX, eyeBaseY - 7, -eyeBaseX + 7, eyeBaseY + 2)
        .stroke({ color: STROKE, width: 4.2, cap: 'round' });
      this.eyelids
        .moveTo(eyeBaseX - 7, eyeBaseY + 2)
        .quadraticCurveTo(eyeBaseX, eyeBaseY - 7, eyeBaseX + 7, eyeBaseY + 2)
        .stroke({ color: STROKE, width: 4.2, cap: 'round' });
    } else if (blinkAmt > 0.15) {
      const bg = this.kind === 'gulu' ? 0x6bcb77 : 0xf08a4b;
      const r = this.kind === 'gulu' ? 11 : 9;
      const h = r * 2 * blinkAmt;
      this.eyelids.rect(-eyeBaseX - r, eyeBaseY - r, r * 2, h).fill(bg);
      this.eyelids.rect(eyeBaseX - r, eyeBaseY - r, r * 2, h).fill(bg);
    }

    // Update sparkles during happy/celebrate
    const wantSparkles = this.state === 'happy' || this.state === 'celebrate' ? 1 : 0;
    this.sparkleGroup.alpha += (wantSparkles - this.sparkleGroup.alpha) * Math.min(1, dt * 8);
    if (this.sparkleGroup.alpha > 0.02) {
      this.sparkleGroup.rotation = Math.sin(elapsed * 4) * 0.08;
      this.sparkleGroup.y = -4 + Math.sin(elapsed * 6) * 3;
    }

    // Live mouth redraw (lip-sync or state)
    this.redrawMouth(this.voiceRms);
  }

  public destroy(): void {
    this.destroyed = true;
    this.stage?.destroy();
    this.stage = null;
  }
}
