import type { AudioDirector } from '../../quest/audio/AudioDirector';
import { updateV3Save, V3_AGE_PROFILES, type AgeBand, type V3Save } from '../core/SaveStore';
import type { JuiceFX } from '../render/JuiceFX';

const EXIT_ICON_SVG =
  '<svg class="v3-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';

export interface ParentGateOptions {
  save: V3Save;
  audio: AudioDirector;
  fx: JuiceFX;
  onUpdate: (next: V3Save) => void;
  onQuitApp: () => void;
  onClose?: () => void;
}

export function openParentModal(host: HTMLElement, opts: ParentGateOptions): { close(): void } {
  let save = opts.save;
  let closed = false;
  const backdrop = document.createElement('div');
  backdrop.className = 'v3-modal-backdrop';

  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.remove();
    opts.onClose?.();
  };

  const render = () => {
    const ages: AgeBand[] = ['junior', 'middle', 'senior'];
    const gains = [
      { label: '稳 (1.3)', val: 1.3 },
      { label: '刚好 (1.6)', val: 1.6 },
      { label: '快 (2.0)', val: 2.0 },
    ];

    backdrop.innerHTML = `
      <div class="v3-modal" role="dialog" aria-label="家长设置">
        <h2>⚙️ 家长控制中心</h2>
        <p style="font-size:19px;margin:0 0 14px;opacity:0.85">
          今日开口次数：<b>${save.speakToday.count}</b> 次 · 已收集贴纸：<b>${save.stickers.length}</b> 枚
        </p>

        <div style="text-align:left;margin:14px 0 6px;font-size:20px;font-weight:700">1. 选择孩子年龄段（自动调整难度与选项数）</div>
        <div class="v3-modal-row">
          ${ages
            .map(
              (a) => `<button type="button" class="v3-btn ${save.ageBand === a ? 'is-yellow' : ''}" data-age="${a}" style="min-height:66px;font-size:20px">
                ${V3_AGE_PROFILES[a].label}
              </button>`
            )
            .join('')}
        </div>

        <div style="text-align:left;margin:16px 0 6px;font-size:20px;font-weight:700">2. 体感手势灵敏度</div>
        <div class="v3-modal-row">
          ${gains
            .map(
              (g) => `<button type="button" class="v3-btn ${Math.abs(save.gestureGain - g.val) < 0.08 ? 'is-blue' : ''}" data-gain="${g.val}" style="min-height:64px;font-size:20px">
                ${g.label}
              </button>`
            )
            .join('')}
        </div>

        <div class="v3-modal-row" style="margin-top:20px">
          <button type="button" class="v3-btn ${save.unlockAllLevels ? 'is-green' : ''}" data-act="unlock" style="min-height:66px;font-size:20px">
            ${save.unlockAllLevels ? '🔓 已解锁全 30 关' : '🔒 一键解锁全 30 关'}
          </button>
          <button type="button" class="v3-btn ${save.musicOn ? 'is-green' : ''}" data-act="music" style="min-height:66px;font-size:20px">
            ${save.musicOn ? '🎵 背景音：开' : '🔇 背景音：关'}
          </button>
        </div>

        <p style="font-size:15px;opacity:0.7;margin:14px 0">
          全离线运行 · 部分引导配音由本地 AI 语音模型（IndexTTS 2.5）生成
        </p>

        <div class="v3-modal-row">
          <button type="button" class="v3-btn is-green" data-act="close">✓ 完成返回</button>
          <button type="button" class="v3-btn is-coral" data-act="quit">${EXIT_ICON_SVG} 退出应用</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll<HTMLButtonElement>('[data-age]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const age = btn.dataset.age as AgeBand;
        save = updateV3Save((d) => {
          d.ageBand = age;
        });
        opts.fx.playSfx('tap');
        opts.onUpdate(save);
        render();
      });
    });

    backdrop.querySelectorAll<HTMLButtonElement>('[data-gain]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = Number(btn.dataset.gain);
        save = updateV3Save((d) => {
          d.gestureGain = g;
        });
        opts.fx.playSfx('tap');
        opts.onUpdate(save);
        render();
      });
    });

    backdrop.querySelector('[data-act="unlock"]')?.addEventListener('click', () => {
      save = updateV3Save((d) => {
        d.unlockAllLevels = !d.unlockAllLevels;
      });
      opts.fx.playSfx('pop');
      opts.onUpdate(save);
      render();
    });

    backdrop.querySelector('[data-act="music"]')?.addEventListener('click', () => {
      save = updateV3Save((d) => {
        d.musicOn = !d.musicOn;
      });
      opts.fx.playSfx('tap');
      opts.onUpdate(save);
      render();
    });

    backdrop.querySelector('[data-act="close"]')?.addEventListener('click', () => {
      opts.fx.playSfx('tap');
      close();
    });

    backdrop.querySelector('[data-act="quit"]')?.addEventListener('click', () => {
      opts.fx.playSfx('tap');
      close();
      opts.onQuitApp();
    });
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  host.appendChild(backdrop);
  render();
  return { close };
}

export function openExitConfirmModal(
  host: HTMLElement,
  audio: AudioDirector,
  fx: JuiceFX,
  onConfirm: () => void,
  onClose?: () => void
): { close(): void } {
  const backdrop = document.createElement('div');
  backdrop.className = 'v3-modal-backdrop';
  backdrop.innerHTML = `
    <div class="v3-modal" role="dialog" aria-label="退出确认">
      <h2>要离开豆豆岛了吗？</h2>
      <p style="font-size:22px;margin:0 0 22px">进度和贴纸都已经保存好啦～</p>
      <div class="v3-modal-row">
        <button type="button" class="v3-btn is-green" data-gesture-target data-act="stay">🎮 继续玩</button>
        <button type="button" class="v3-btn is-coral" data-gesture-target data-act="quit">${EXIT_ICON_SVG} 确认退出</button>
      </div>
    </div>
  `;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    backdrop.remove();
    onClose?.();
  };
  backdrop.querySelector('[data-act="stay"]')?.addEventListener('click', () => {
    fx.playSfx('tap');
    close();
  });
  backdrop.querySelector('[data-act="quit"]')?.addEventListener('click', () => {
    fx.playSfx('tap');
    close();
    onConfirm();
  });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  host.appendChild(backdrop);
  audio.playVoice('bye', '要离开豆豆岛了吗？');
  return { close };
}
