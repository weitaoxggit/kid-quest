/**
 * 跟读回合：答对后让孩子开口读一遍。
 *
 * 设计依据：
 * - 教育部指南"倾听与表达"是语言领域主线，开口量比答题量更重要；
 * - 皮亚杰前运算阶段：一次只读一个目标，具体字形/图 + 声音同时给；
 * - 蒙台梭利：自纠正、可重试、成人退后；
 * - 无识别设备时退化为"和爸爸妈妈一起读三遍"，点一下确认，绝不卡死。
 */
import { speak } from '@/app/voice';
import { addSpeak, addStars, loadSave } from '@/games/kit/save';
import { asrAvailable, listenOnce } from '@/app/speech/asr';
import { profileOf } from '@/games/kit/levels';
import { burst } from '@/app/effects';

const MAX_PER_SESSION = 3;
const MIN_GAP_MS = 12000;

let used = 0;
let lastAt = 0;
let active = false;

export function resetReadAlongSession(): void {
  used = 0;
  lastAt = 0;
}

export function canReadAlong(): boolean {
  if (active) return false;
  if (used >= MAX_PER_SESSION) return false;
  return performance.now() - lastAt > MIN_GAP_MS;
}

/** 答对后调用；target 是孩子要读的字/词 */
export function maybeReadAlong(target: string, onDone?: () => void): void {
  if (!target || !canReadAlong()) {
    onDone?.();
    return;
  }
  used++;
  lastAt = performance.now();
  openReadAlong(target, onDone).catch(() => onDone?.());
}

async function openReadAlong(target: string, onDone?: () => void): Promise<void> {
  active = true;
  const level = loadSave().settings.level;
  const profile = profileOf(level);

  const layer = document.createElement('div');
  layer.className = 'read-layer';
  layer.innerHTML = `
    <div class="read-card">
      <div class="read-fox">${foxSvg()}</div>
      <p class="read-title">跟着豆豆读</p>
      <div class="read-target">${escapeHtml(target)}</div>
      <div class="read-mic"><span class="mic-ring"></span>🎤</div>
      <p class="read-hint">大声读出来，我听着呢</p>
      <div class="read-actions">
        <button class="read-done" type="button" data-gesture-target>读好啦</button>
        <button class="read-later" type="button" data-gesture-target>下次再读</button>
      </div>
    </div>`;
  document.body.appendChild(layer);
  requestAnimationFrame(() => layer.classList.add('is-show'));

  const hint = layer.querySelector('.read-hint') as HTMLParagraphElement;
  const doneBtn = layer.querySelector('.read-done') as HTMLButtonElement;
  const laterBtn = layer.querySelector('.read-later') as HTMLButtonElement;
  let closed = false;

  const finish = (spoken: boolean) => {
    if (closed) return;
    closed = true;
    if (spoken) {
      addSpeak(1);
      addStars('speak', 1);
      speak('read_ok', { priority: 2, interrupt: true });
      const r = layer.querySelector('.read-target')?.getBoundingClientRect();
      if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 10);
    }
    layer.classList.add('is-out');
    window.setTimeout(() => {
      layer.remove();
      active = false;
      onDone?.();
    }, 620);
  };

  doneBtn.addEventListener('click', () => finish(true));
  laterBtn.addEventListener('click', () => finish(false));

  // 先念提示，再开麦，避免录到自己的声音
  speak('read_prompt', { priority: 2, interrupt: true });
  const listenAfter = Math.max(1200, (target.length + 4) * 160);
  window.setTimeout(async () => {
    if (closed) return;
    const ok = await asrAvailable();
    if (!ok || closed) {
      hint.textContent = '和爸爸妈妈一起读三遍，读好啦点一下';
      return;
    }
    hint.textContent = '我在听……大声读出来吧';
    for (let attempt = 0; attempt < 2 && !closed; attempt++) {
      const res = await listenOnce([target], 5000);
      if (closed) return;
      if (res?.index === 0) {
        finish(true);
        return;
      }
      speak('read_again', { priority: 2, interrupt: true });
      hint.textContent = '再大声一点，我听着呢';
    }
    if (!closed) hint.textContent = '和爸爸妈妈一起读三遍，读好啦点一下';
  }, listenAfter);

  // 跟读卡最长 15 秒，避免卡流程
  window.setTimeout(() => {
    if (!closed) finish(false);
  }, 15000 + Math.max(0, 0));
  void profile;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
