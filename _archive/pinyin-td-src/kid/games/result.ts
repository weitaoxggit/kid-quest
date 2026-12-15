/** 小游戏通用结算卡：贴纸 + 再玩一次 / 回小屋 */
import { stickerById } from '../art/stickers';
import { addSticker } from '../save';
import { playVoice } from '../audio/voice';
import { puddingButton } from '../ui/button';
import { iconReplay, iconHome } from '../ui/icons';

export interface KidResultOptions {
  stickerId: string;
  title: string;
  sub: string;
  againLabel?: string;
  exitLabel?: string;
  onAgain: () => void;
  onExit: () => void;
}

export function showKidResult(host: HTMLElement, opts: KidResultOptions): void {
  const fresh = addSticker(opts.stickerId);
  const sticker = stickerById(opts.stickerId);
  const layer = document.createElement('div');
  layer.className = 'feed-result';
  layer.innerHTML = `
    <div class="result-card">
      <div class="result-burst">${sticker?.art ?? ''}</div>
      <div class="result-title">${fresh ? '新贴纸！' : opts.title}</div>
      <div class="result-sub">${opts.sub}</div>
      <div class="result-actions"></div>
    </div>`;
  host.appendChild(layer);
  playVoice(fresh ? 'sticker' : 'yay');

  const actions = layer.querySelector<HTMLElement>('.result-actions')!;
  actions.appendChild(
    puddingButton({
      label: opts.againLabel ?? '再玩一次',
      tone: 'leaf',
      icon: iconReplay(),
      onTap: () => {
        layer.remove();
        opts.onAgain();
      },
    })
  );
  actions.appendChild(
    puddingButton({
      label: opts.exitLabel ?? '回小屋',
      tone: 'cream',
      icon: iconHome(),
      onTap: () => {
        layer.remove();
        opts.onExit();
      },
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
