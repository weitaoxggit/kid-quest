/** 家长面板与贴纸本（唯一允许出现成段文字的地方） */
import { C, svg } from '../art/palette';
import { STICKERS } from '../art/stickers';
import { saveKid, type KidSave } from '../save';
import { iconBack } from '../ui/icons';

function closeIcon(): string {
  return svg(
    '0 0 64 64',
    `<path d="M18 18l28 28M46 18L18 46" fill="none" stroke="${C.cocoa}" stroke-width="8" stroke-linecap="round"/>`
  );
}

function openOverlay(overlay: HTMLElement, cls: string): { mask: HTMLElement; panel: HTMLElement; close: () => void } {
  const mask = document.createElement('div');
  mask.className = 'kid-overlay';
  mask.innerHTML = `<div class="kid-panel ${cls}" role="dialog" aria-modal="true"></div>`;
  const panel = mask.querySelector<HTMLElement>('.kid-panel')!;
  const close = (): void => {
    mask.remove();
  };
  mask.addEventListener('click', (e) => {
    if (e.target === mask) close();
  });
  overlay.appendChild(mask);
  return { mask, panel, close };
}

export interface ParentHandlers {
  onChange: (save: KidSave) => void;
  onClose: () => void;
}

export function openParent(overlay: HTMLElement, save: KidSave, h: ParentHandlers): void {
  const { panel, close } = openOverlay(overlay, 'panel-parent');
  panel.innerHTML = `
    <header class="panel-head">
      <h2>家长设置</h2>
      <button class="panel-close" type="button" aria-label="关闭">${closeIcon()}</button>
    </header>
    <div class="panel-row">
      <span class="panel-label">年龄</span>
      <div class="seg" role="group" aria-label="年龄">
        <button type="button" data-level="middle" class="${save.level === 'middle' ? 'is-on' : ''}">中班</button>
        <button type="button" data-level="senior" class="${save.level === 'senior' ? 'is-on' : ''}">大班</button>
      </div>
    </div>
    <div class="panel-row">
      <span class="panel-label">全部声音</span>
      <button class="switch ${save.settings.voice ? 'is-on' : ''}" type="button" role="switch"
        aria-checked="${save.settings.voice}" data-key="voice"><span></span></button>
    </div>
    <div class="panel-row">
      <span class="panel-label">背景音乐</span>
      <button class="switch ${save.settings.music ? 'is-on' : ''}" type="button" role="switch"
        aria-checked="${save.settings.music}" data-key="music"><span></span></button>
    </div>
    <div class="panel-row panel-stat">
      <span class="panel-label">今天玩了</span><b>${Math.round(save.minutes)} 分钟</b>
    </div>
    <div class="panel-row panel-stat">
      <span class="panel-label">已收集贴纸</span><b>${save.stickers.length} / ${STICKERS.length}</b>
    </div>
    <p class="panel-note">豆豆岛里没有分数、排名和倒计时。孩子玩完一局会得到一枚贴纸；答错不会被扣分，只会再试一次。</p>
    <p class="panel-note">部分语音由 AI 合成（IndexTTS 2.5），仅用于本游戏角色配音。</p>
    <p class="panel-note">手势已接入：点右上角手掌按钮开启摄像头；也支持鼠标、触屏和键盘。</p>
    <p class="panel-note">豆豆岛 v0.5 · 2026-12-03</p>`;

  panel.querySelector('.panel-close')?.addEventListener('click', () => {
    close();
    h.onClose();
  });

  panel.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((b) => {
    b.addEventListener('click', () => {
      save.level = b.dataset.level === 'senior' ? 'senior' : 'middle';
      saveKid(save);
      panel.querySelectorAll('[data-level]').forEach((x) => x.classList.toggle('is-on', x === b));
      h.onChange({ ...save });
    });
  });

  panel.querySelectorAll<HTMLButtonElement>('.switch').forEach((sw) => {
    sw.addEventListener('click', () => {
      const key = sw.dataset.key as 'voice' | 'music' | 'gesture';
      const on = !(save.settings[key]);
      save.settings[key] = on;
      sw.classList.toggle('is-on', on);
      sw.setAttribute('aria-checked', String(on));
      saveKid(save);
      h.onChange({ ...save });
    });
  });
}

export function openAlbum(overlay: HTMLElement, save: KidSave): void {
  const { panel, close } = openOverlay(overlay, 'panel-album');
  const got = new Set(save.stickers);
  panel.innerHTML = `
    <header class="panel-head">
      <h2>我的贴纸本</h2>
      <div class="album-progress">${got.size} / ${STICKERS.length}</div>
      <button class="panel-close" type="button" aria-label="关闭">${closeIcon()}</button>
    </header>
    <div class="album-grid">
      ${STICKERS.map((s) => {
        const has = got.has(s.id);
        return `<div class="album-cell ${has ? 'is-got' : 'is-locked'}">
          <div class="album-art">${has ? s.art : lockArt()}</div>
          <span>${has ? s.name : '？'}</span>
        </div>`;
      }).join('')}
    </div>
    <p class="panel-note">每玩完一局，豆豆会送一枚贴纸。全部集齐后，贴纸本会变成一张会动的大画。</p>`;

  panel.querySelector('.panel-close')?.addEventListener('click', close);
}

function lockArt(): string {
  return svg(
    '0 0 120 120',
    `<circle cx="60" cy="60" r="38" fill="none" stroke="${C.cocoa}" stroke-width="4" stroke-dasharray="7 9" opacity=".45"/>
     <rect x="46" y="54" width="28" height="24" rx="6" fill="none" stroke="${C.cocoa}" stroke-width="5" opacity=".45"/>
     <path d="M52 54v-8a8 8 0 0 1 16 0v8" fill="none" stroke="${C.cocoa}" stroke-width="5" opacity=".45"/>`,
    'lock-art'
  );
}
