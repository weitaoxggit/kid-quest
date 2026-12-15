/**
 * 轻量视觉反馈：连击、星星粒子。
 * 纯 DOM/CSS，不占渲染资源，Phaser 场景与 DOM 场景通用。
 */
import { speak } from '@/app/voice';

let combo = 0;

export function currentCombo(): number {
  return combo;
}

/** 答对：连击 +1，返回当前连击数 */
export function bumpCombo(): number {
  combo++;
  if (combo === 3) {
    speak('combo_3', { priority: 2 });
    burst(window.innerWidth / 2, window.innerHeight * 0.35, 10);
  } else if (combo === 5) {
    speak('combo_5', { priority: 2 });
    burst(window.innerWidth / 2, window.innerHeight * 0.3, 16);
  }
  showCombo(combo);
  return combo;
}

export function resetCombo(): void {
  combo = 0;
  const el = document.querySelector('.combo-pill');
  el?.classList.remove('is-show');
}

function showCombo(n: number): void {
  if (n < 2) return;
  let el = document.querySelector<HTMLDivElement>('.combo-pill');
  if (!el) {
    el = document.createElement('div');
    el.className = 'combo-pill';
    document.body.appendChild(el);
  }
  el.textContent = `连对 ${n}！`;
  el.classList.remove('is-show');
  void el.offsetWidth;
  el.classList.add('is-show');
  window.setTimeout(() => el.classList.remove('is-show'), 1600);
}

/** 从 (x,y) 炸出一把星星 */
export function burst(x: number, y: number, count = 8): void {
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.className = 'burst-star';
    s.textContent = '★';
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const dist = 70 + Math.random() * 90;
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    s.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    s.style.setProperty('--dy', `${Math.sin(angle) * dist - 40}px`);
    s.style.setProperty('--rot', `${Math.random() * 240 - 120}deg`);
    s.style.animationDelay = `${Math.random() * 60}ms`;
    document.body.appendChild(s);
    window.setTimeout(() => s.remove(), 900);
  }
}
