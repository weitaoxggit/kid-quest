/**
 * 幼儿引导（Coach）：聚光灯指向 + 语音 + 大按钮，不依赖识字。
 *
 * 设计依据：
 * - 4-6 岁孩子不看说明文字，需要"指给他看"（spotlight + arrow）；
 * - 一次只教一个动作，3 步以内；
 * - 每步停留 3 秒左右，可点"知道啦"提前过；
 * - 每个引导只出现一次，之后不再打扰（localStorage 记忆）；
 * - 遮罩不吃指针事件，孩子随时可以直接操作真实界面。
 */
import { speak, stopVoice } from '@/app/voice';

export interface CoachStep {
  /** 气泡文字（家长可读；孩子主要听语音） */
  text: string;
  /** 预生成语音 id */
  voice?: string;
  /** 指向的元素选择器；不填则居中显示 */
  target?: string;
  /** 箭头方向 */
  arrow?: 'up' | 'down' | 'left' | 'right';
  /** 本步停留毫秒 */
  ms?: number;
  /** 只有孩子点了这个元素才进入下一步 */
  waitFor?: string;
}

export interface CoachOptions {
  /** 只教一次的键；同一 key 第二次不再显示 */
  key: string;
  force?: boolean;
  onDone?: () => void;
}

const SEEN_KEY = 'kidquest.coach.v1';
const DEFAULT_MS = 3400;

function seen(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

export function shouldCoach(key: string): boolean {
  return !seen()[key];
}

function markSeen(key: string): void {
  try {
    const all = seen();
    all[key] = Date.now();
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

export function resetCoach(key?: string): void {
  try {
    if (!key) localStorage.removeItem(SEEN_KEY);
    else {
      const all = seen();
      delete all[key];
      localStorage.setItem(SEEN_KEY, JSON.stringify(all));
    }
  } catch {
    /* ignore */
  }
}

export interface CoachHandle {
  close: () => void;
}

export function runCoach(steps: CoachStep[], opts: CoachOptions): CoachHandle {
  if (!opts.force && !shouldCoach(opts.key)) {
    opts.onDone?.();
    return { close: () => {} };
  }
  markSeen(opts.key);

  const valid = steps.filter((s) => (s.target ? !!document.querySelector(s.target) : true));
  if (!valid.length) {
    opts.onDone?.();
    return { close: () => {} };
  }

  const layer = document.createElement('div');
  layer.className = 'coach-layer';
  layer.innerHTML = `
    <div class="coach-spot"></div>
    <div class="coach-bubble" role="dialog" aria-live="polite">
      <div class="coach-fox">${foxSvg()}</div>
      <div class="coach-text"><p></p><div class="coach-dots"></div></div>
      <button class="coach-next" type="button">知道啦</button>
    </div>
    <div class="coach-arrow" aria-hidden="true"></div>`;
  document.body.appendChild(layer);

  const spot = layer.querySelector('.coach-spot') as HTMLDivElement;
  const bubble = layer.querySelector('.coach-bubble') as HTMLDivElement;
  const textEl = bubble.querySelector('p') as HTMLParagraphElement;
  const dotsEl = bubble.querySelector('.coach-dots') as HTMLDivElement;
  const nextBtn = bubble.querySelector('.coach-next') as HTMLButtonElement;
  const arrow = layer.querySelector('.coach-arrow') as HTMLDivElement;

  let index = 0;
  let timer = 0;
  let waitHandler: ((e: Event) => void) | null = null;
  let closed = false;

  dotsEl.innerHTML = valid.map((_, i) => `<i data-i="${i}"></i>`).join('');

  function cleanupStep(): void {
    window.clearTimeout(timer);
    if (waitHandler) {
      document.removeEventListener('click', waitHandler, true);
      waitHandler = null;
    }
    document.querySelectorAll('.gesture-guide').forEach((el) => el.classList.remove('gesture-guide'));
  }

  function showStep(i: number): void {
    if (closed) return;
    cleanupStep();
    if (i >= valid.length) {
      close();
      return;
    }
    index = i;
    const step = valid[i]!;
    textEl.textContent = step.text;
    dotsEl.querySelectorAll('i').forEach((d, di) => {
      d.classList.toggle('is-on', di === i);
      d.classList.toggle('is-past', di < i);
    });
    nextBtn.textContent = i === valid.length - 1 ? '开始玩' : '知道啦';

    const el = step.target ? document.querySelector<HTMLElement>(step.target) : null;
    const r = el?.getBoundingClientRect();
    const bw = Math.min(560, window.innerWidth - 40);
    bubble.style.width = `${bw}px`;
    const bh = 128;

    if (el && r && r.width > 4) {
      el.classList.add('gesture-guide');
      const pad = 10;
      spot.style.display = 'block';
      spot.style.left = `${r.left - pad}px`;
      spot.style.top = `${r.top - pad}px`;
      spot.style.width = `${r.width + pad * 2}px`;
      spot.style.height = `${r.height + pad * 2}px`;

      // 气泡固定在底部（不挡目标）；大目标/贴底目标则放顶部或底部固定位
      const bottomY = window.innerHeight - bh - 28;
      const topY = 24;
      const huge = r.height > window.innerHeight * 0.6;
      const overlaps = (by: number) => !(r.bottom < by - 10 || r.top > by + bh + 10);
      const by = huge ? bottomY : overlaps(bottomY) ? topY : bottomY;
      const bx = Math.max(16, Math.min(window.innerWidth - bw - 16, r.left + r.width / 2 - bw / 2));
      bubble.style.left = `${bx}px`;
      bubble.style.top = `${by}px`;

      // 箭头贴在目标与气泡之间，指向目标；目标太大时箭头反而挡字，直接省略
      const areaRatio = (r.width * r.height) / (window.innerWidth * window.innerHeight);
      if (areaRatio > 0.22) {
        arrow.style.display = 'none';
      } else {
        const tx = r.left + r.width / 2;
        const targetAbove = r.top + r.height / 2 < by;
        arrow.style.display = 'block';
        arrow.style.left = `${tx}px`;
        arrow.style.top = `${targetAbove ? r.bottom + 20 : r.top - 20}px`;
        arrow.dataset.dir = targetAbove ? 'up' : 'down';
      }
    } else {
      spot.style.display = 'none';
      arrow.style.display = 'none';
      bubble.style.left = `${(window.innerWidth - bw) / 2}px`;
      bubble.style.top = `${Math.max(60, window.innerHeight * 0.18)}px`;
    }

    if (step.voice) speak(step.voice, { priority: 2, interrupt: true });

    if (step.waitFor) {
      waitHandler = (e) => {
        const t = e.target as Element | null;
        if (t?.closest(step.waitFor!)) {
          window.setTimeout(() => showStep(i + 1), 320);
        }
      };
      document.addEventListener('click', waitHandler, true);
      // 孩子不操作也不能卡死：8 秒后自动继续
      timer = window.setTimeout(() => showStep(i + 1), 8000);
    } else {
      timer = window.setTimeout(() => showStep(i + 1), step.ms ?? DEFAULT_MS);
    }
  }

  function close(): void {
    if (closed) return;
    closed = true;
    cleanupStep();
    stopVoice();
    layer.classList.add('is-out');
    window.setTimeout(() => layer.remove(), 220);
    opts.onDone?.();
  }

  nextBtn.addEventListener('click', () => {
    if (closed) return;
    showStep(index + 1);
  });

  // 点击目标本身也算"我知道了"，直接推进（不阻断真实操作）
  layer.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.coach-bubble')) return;
    showStep(index + 1);
  });

  showStep(0);
  return { close };
}

function foxSvg(): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M12 14 L22 26 L42 26 L52 14 L50 40 Q50 52 32 52 Q14 52 14 40 Z" fill="#f59e0b"/>
    <path d="M12 14 L22 26 L16 28 Z" fill="#b45309"/>
    <path d="M52 14 L42 26 L48 28 Z" fill="#b45309"/>
    <ellipse cx="32" cy="40" rx="15" ry="11" fill="#fff7e6"/>
    <circle cx="25" cy="36" r="2.6" fill="#26313f"/>
    <circle cx="39" cy="36" r="2.6" fill="#26313f"/>
    <path d="M29 42 Q32 45 35 42" stroke="#26313f" stroke-width="2" fill="none" stroke-linecap="round"/>
    <circle cx="32" cy="40" r="2" fill="#26313f"/>
  </svg>`;
}
