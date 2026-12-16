import { Container, Graphics } from 'pixi.js';
import type { VoiceCandidate } from '../input/GestureMath';
import { DESIGN_H, DESIGN_W } from './Layout';
import { Ease, TweenManager } from './Tween';

export interface V5Scene {
  readonly name: string;
  readonly root: Container;
  enter(): void | Promise<void>;
  exit(): void;
  update?(dtMs: number): void;
  getVoiceCandidates?(): VoiceCandidate[];
  onVoiceCommand?(token: string, transcript: string): void;
  onFingerCount?(count: 1 | 2 | 3 | 4 | 5): void;
}

/**
 * Lightweight scene stack with silky 60fps clay-cream circular wipe transitions inside Pixi.
 */
export class SceneManager {
  readonly stageLayer = new Container();
  private readonly wipeLayer = new Container();
  private readonly wipeGfx = new Graphics();
  private current: V5Scene | null = null;
  private transitioning = false;

  constructor(
    parent: Container,
    private readonly tweenMgr: TweenManager
  ) {
    parent.addChild(this.stageLayer);
    this.wipeLayer.addChild(this.wipeGfx);
    this.wipeLayer.visible = false;
    this.wipeLayer.eventMode = 'static';
    parent.addChild(this.wipeLayer);
  }

  get active(): V5Scene | null {
    return this.current;
  }

  get isTransitioning(): boolean {
    return this.transitioning;
  }

  async go(next: V5Scene, opts: { instant?: boolean } = {}): Promise<void> {
    if (this.transitioning) return;
    this.transitioning = true;
    try {
      const useWipe = !opts.instant && this.current !== null;
      const state = { radius: 0 };
      const maxR = Math.hypot(DESIGN_W / 2, DESIGN_H / 2) + 80;

      const drawWipe = (r: number) => {
        this.wipeGfx.clear();
        this.wipeGfx
          .circle(DESIGN_W / 2, DESIGN_H / 2, Math.max(0, r))
          .fill({ color: 0xfff5dc });
      };

      if (useWipe) {
        this.wipeLayer.visible = true;
        drawWipe(0);
        await this.tweenMgr.to(state, { radius: maxR }, {
          duration: 240,
          ease: Ease.inQuad,
          onUpdate: () => drawWipe(state.radius),
        });
      }

      if (this.current) {
        const old = this.current;
        this.current = null;
        old.exit();
        this.stageLayer.removeChild(old.root);
        old.root.destroy({ children: true });
      }

      this.current = next;
      this.stageLayer.addChild(next.root);
      await next.enter();

      if (useWipe) {
        await this.tweenMgr.to(state, { radius: 0 }, {
          duration: 280,
          ease: Ease.outQuad,
          onUpdate: () => drawWipe(state.radius),
        });
        this.wipeLayer.visible = false;
        this.wipeGfx.clear();
      }
    } finally {
      this.transitioning = false;
    }
  }

  update(dtMs: number): void {
    this.current?.update?.(dtMs);
  }
}
