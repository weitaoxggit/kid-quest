/** 布丁按钮：厚边、按压下沉、回弹、音效；键盘/遥控同样可用 */
import { press } from '../audio/sfx';

export interface PuddingOptions {
  label: string;
  icon?: string;
  tone?: 'cream' | 'leaf' | 'tomato' | 'mustard' | 'plum';
  className?: string;
  ariaLabel?: string;
  onTap: () => void;
}

export function puddingButton(o: PuddingOptions): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `pudding tone-${o.tone ?? 'cream'} ${o.className ?? ''}`.trim();
  btn.setAttribute('aria-label', o.ariaLabel ?? o.label);
  btn.innerHTML = `
    <span class="pudding-face">
      ${o.icon ? `<span class="pudding-icon">${o.icon}</span>` : ''}
      ${o.label ? `<span class="pudding-label">${o.label}</span>` : ''}
    </span>
    <span class="pudding-edge"></span>`;

  let inside = false;
  const down = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    inside = true;
    btn.classList.add('is-pressed');
    press();
  };
  const move = (e: PointerEvent): void => {
    if (!inside) return;
    const r = btn.getBoundingClientRect();
    inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    btn.classList.toggle('is-pressed', inside);
  };
  const up = (): void => {
    if (!inside) return;
    inside = false;
    btn.classList.remove('is-pressed');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointermove', move);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', () => {
    if (!inside) btn.classList.remove('is-pressed');
  });
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    o.onTap();
  });
  return btn;
}

/** 圆形小按钮（声音/家长/返回），同样有点按反馈 */
export function roundButton(o: {
  icon: string;
  ariaLabel: string;
  className?: string;
  onTap: () => void;
  holdMs?: number;
}): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `round-btn ${o.className ?? ''}`.trim();
  btn.setAttribute('aria-label', o.ariaLabel);
  btn.innerHTML = o.icon;
  let holdTimer = 0;
  let fired = false;
  const start = (): void => {
    fired = false;
    btn.classList.add('is-pressed');
    press();
    if (o.holdMs) {
      holdTimer = window.setTimeout(() => {
        fired = true;
        btn.classList.remove('is-pressed');
        o.onTap();
      }, o.holdMs);
    }
  };
  const cancel = (): void => {
    btn.classList.remove('is-pressed');
    window.clearTimeout(holdTimer);
  };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  btn.addEventListener('pointerleave', cancel);
  btn.addEventListener('click', () => {
    if (o.holdMs) return;
    if (!fired) o.onTap();
  });
  return btn;
}
