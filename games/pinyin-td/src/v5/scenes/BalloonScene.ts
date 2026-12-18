import { Container } from 'pixi.js';
import type { V5Scene } from '../core/SceneManager';
import type { AppContext } from './AppContext';

/** 独立的声调练习页。与地图共用护眼计时，离开时销毁页面及临时录音。 */
export class BalloonScene implements V5Scene {
  readonly name = 'balloon';
  readonly root = new Container();
  private readonly frame = document.createElement('iframe');

  constructor(private readonly ctx: AppContext, private readonly baseUrl: string, private readonly writing = false) {}

  enter(): void {
    this.ctx.voice.stop();
    this.ctx.setBackdropEdge('bg_playground', 0x9bd7f7, 0x72b652);
    this.ctx.hud.visible = false;
    this.frame.title = '声调热气球';
    this.frame.className = 'balloon-lesson';
    this.frame.allow = "microphone 'self'";
    const url = new URL(this.baseUrl + 'balloon.html', document.baseURI);
    if (!this.ctx.save.soundOn) url.searchParams.set('quiet', '1');
    if (this.writing) url.searchParams.set('mode', 'write');
    this.frame.src = url.href;
    this.frame.addEventListener('back-map', () => this.ctx.goMap());
    document.getElementById('kid-root')!.appendChild(this.frame);
    this.frame.focus();
  }

  get busy(): boolean {
    return this.frame.dataset.busy === 'true';
  }

  exit(): void {
    this.frame.remove();
    this.ctx.hud.visible = true;
  }
}
