export type CoachMode =
  | 'fusion'
  | 'slice'
  | 'trace'
  | 'steer'
  | 'fingers'
  | 'tone'
  | 'whack'
  | 'memory'
  | 'shadow'
  | 'bubble';

export interface GestureCoachHandle {
  setMode(mode: CoachMode): void;
  notifyActivity(): void;
  destroy(): void;
}

const COACH_META: Record<CoachMode, { text: string; svg: string }> = {
  fusion: {
    text: '点或念出答案！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <rect x="8" y="16" width="24" height="30" rx="8" fill="#fffdf7" stroke="#4a342a" stroke-width="3.5"/>
      <rect x="48" y="16" width="24" height="30" rx="8" fill="#8ee879" stroke="#4a342a" stroke-width="3.5"/>
      <g class="qcb-pinch-hand">
        <circle cx="40" cy="48" r="12" fill="#ffd95a" stroke="#4a342a" stroke-width="3"/>
        <path d="M35 48 L40 42 L45 48" fill="none" stroke="#4a342a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </svg>`,
  },
  slice: {
    text: '挥挥小手切音果！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <path d="M12 50 Q40 16 68 24" fill="none" stroke="#ffb938" stroke-width="7" stroke-linecap="round"/>
      <g class="qcb-wave-hand">
        <path d="M34 52V32a4 4 0 0 1 8 0v14h3a4 4 0 0 1 8 0v8c0 8-5 13-13 13h-3c-5 0-9-3-11-8l-2-5a4 4 0 0 1 6-4z"
          fill="#fffdf7" stroke="#4a342a" stroke-width="3.2" stroke-linejoin="round"/>
      </g>
    </svg>`,
  },
  trace: {
    text: '伸食指空中写一写！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <line x1="16" y1="26" x2="64" y2="26" stroke="#8ee879" stroke-width="8" stroke-linecap="round" stroke-dasharray="8 8"/>
      <g class="qcb-slide-hand">
        <circle cx="40" cy="26" r="10" fill="#ffb938" stroke="#4a342a" stroke-width="3"/>
        <path d="M35 58V35a4 4 0 0 1 8 0v23z" fill="#fffdf7" stroke="#4a342a" stroke-width="3"/>
      </g>
    </svg>`,
  },
  steer: {
    text: '手掌左右移动接住！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <path d="M12 52 H68 M18 46 L10 52 L18 58 M62 46 L70 52 L62 58" fill="none" stroke="#66c4f4" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <g class="qcb-slide-hand">
        <rect x="28" y="14" width="24" height="28" rx="10" fill="#ffd95a" stroke="#4a342a" stroke-width="3.2"/>
        <circle cx="40" cy="28" r="4" fill="#4a342a"/>
      </g>
    </svg>`,
  },
  fingers: {
    text: '对着镜头伸出手指！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <g class="qcb-pinch-hand">
        <path d="M24 38V18a3.5 3.5 0 0 1 7 0v15h3V12a3.5 3.5 0 0 1 7 0v21h3V15a3.5 3.5 0 0 1 7 0v18h3V22a3.5 3.5 0 0 1 7 0v22c0 10-7 18-17 18h-5c-8 0-14-6-15-14z"
          fill="#fffdf7" stroke="#4a342a" stroke-width="3.2" stroke-linejoin="round"/>
      </g>
    </svg>`,
  },
  tone: {
    text: '手掌跟着山坡划！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <path d="M12 46 Q40 58 68 18" fill="none" stroke="#62c952" stroke-width="8" stroke-linecap="round"/>
      <g class="qcb-wave-hand">
        <circle cx="42" cy="36" r="11" fill="#ffb938" stroke="#4a342a" stroke-width="3"/>
      </g>
    </svg>`,
  },
  whack: {
    text: '移过去向下轻轻拍！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <ellipse cx="40" cy="56" rx="26" ry="9" fill="#8ee879" stroke="#4a342a" stroke-width="3"/>
      <g class="qcb-pinch-hand">
        <circle cx="40" cy="30" r="13" fill="#ffd95a" stroke="#4a342a" stroke-width="3"/>
        <path d="M40 36 L40 48 M34 43 L40 49 L46 43" fill="none" stroke="#4a342a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </svg>`,
  },
  memory: {
    text: '停一停或捏合翻卡！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <rect x="10" y="16" width="24" height="36" rx="7" fill="#ffd95a" stroke="#4a342a" stroke-width="3"/>
      <rect x="46" y="16" width="24" height="36" rx="7" fill="#66c4f4" stroke="#4a342a" stroke-width="3"/>
      <g class="qcb-pinch-hand">
        <circle cx="40" cy="48" r="10" fill="#fffdf7" stroke="#4a342a" stroke-width="3"/>
      </g>
    </svg>`,
  },
  shadow: {
    text: '听声猜影子拍一拍！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <circle cx="34" cy="34" r="16" fill="#4a342a"/>
      <g class="qcb-slide-hand">
        <circle cx="48" cy="36" r="12" fill="rgba(102,196,244,0.45)" stroke="#4a342a" stroke-width="3"/>
        <line x1="57" y1="45" x2="68" y2="56" stroke="#4a342a" stroke-width="4" stroke-linecap="round"/>
      </g>
    </svg>`,
  },
  bubble: {
    text: '大声跟读吹破泡泡！',
    svg: `<svg viewBox="0 0 80 70" width="72" height="62" aria-hidden="true">
      <circle cx="44" cy="32" r="20" fill="#d8f4ff" stroke="#66c4f4" stroke-width="4"/>
      <g class="qcb-pinch-hand">
        <circle cx="38" cy="24" r="5" fill="#ffffff"/>
      </g>
    </svg>`,
  },
};

/**
 * Animated toddler-friendly gesture demonstration badge with 6s idle re-callout.
 */
export function mountGestureCoach(
  host: HTMLElement,
  initialMode: CoachMode,
  opts: { onIdle?: () => void; topOffsetPx?: number } = {}
): GestureCoachHandle {
  let mode = initialMode;
  let destroyed = false;
  let idleTimer = 0;

  const badge = document.createElement('div');
  badge.className = 'quest-coach-badge';
  badge.dataset.gestureCoach = '';
  badge.setAttribute('aria-hidden', 'true');
  badge.style.left = '24px';
  badge.style.bottom = 'auto';
  badge.style.top = `${opts.topOffsetPx ?? 104}px`;
  badge.innerHTML = `<div class="qcb-anim"></div><div class="qcb-text"></div>`;
  host.appendChild(badge);

  const animBox = badge.querySelector<HTMLElement>('.qcb-anim')!;
  const textBox = badge.querySelector<HTMLElement>('.qcb-text')!;

  const render = () => {
    const meta = COACH_META[mode];
    badge.dataset.coachMode = mode;
    animBox.innerHTML = meta.svg;
    textBox.textContent = meta.text;
  };

  const resetIdleTimer = () => {
    window.clearTimeout(idleTimer);
    badge.classList.remove('is-idle-callout');
    if (destroyed) return;
    idleTimer = window.setTimeout(() => {
      if (destroyed) return;
      badge.classList.add('is-idle-callout');
      opts.onIdle?.();
    }, 6000);
  };

  render();
  resetIdleTimer();

  return {
    setMode(nextMode: CoachMode) {
      if (destroyed) return;
      mode = nextMode;
      render();
      resetIdleTimer();
    },
    notifyActivity() {
      resetIdleTimer();
    },
    destroy() {
      destroyed = true;
      window.clearTimeout(idleTimer);
      badge.remove();
    },
  };
}
