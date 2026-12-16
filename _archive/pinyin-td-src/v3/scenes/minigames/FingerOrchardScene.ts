import { buildSessionItems } from '../../core/CurriculumEngine';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

export { mountBalanceScalePixi as mountBalanceScale } from './BalanceScalePixiScene';

/**
 * Finger-counting Orchard (`finger_pick`):
 * Kids hold up 1–5 fingers to pick the exact number of fruits from the tree,
 * OR tap fruits one by one with live spoken counting.
 */
export function mountFingerPick(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let picked = 0;
  let locked = false;
  let destroyed = false;
  const timers: number[] = [];

  const later = (fn: () => void, ms: number) => {
    timers.push(
      window.setTimeout(() => {
        if (!destroyed) fn();
      }, ms)
    );
  };

  let fingerBadgeEl: HTMLElement | null = null;

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    picked = 0;
    const item = items[roundIdx]!;
    const target = item.math?.target ?? 3;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const treeCount = Math.max(5, target + 2);
    shell.body.innerHTML = `
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;justify-content:center">
        <div class="v3-prompt-pill" style="background:#ffe066;font-size:38px">
          🎯 目标：<b>${target}</b> 个
        </div>
        <div class="v3-prompt-pill v3-finger-meter" style="background:#dff6ff;font-size:26px">
          🖐️ 举起 ${target} 根手指（或点果子）
        </div>
      </div>
      <div class="v3-choice-row" style="flex-wrap:wrap;max-width:960px">
        ${Array.from(
          { length: treeCount },
          (_, i) => `
          <button type="button" class="v3-card" style="min-width:130px;min-height:130px;padding:12px" data-fruit="${i}">
            ${renderArt(item.artId)}
          </button>
        `
        ).join('')}
      </div>
      <div class="v3-prompt-pill v3-basket" style="background:#c7f7c9;font-size:28px">
        🧺 篮子里：<b>0</b> / ${target}
      </div>
    `;

    fingerBadgeEl = shell.body.querySelector('.v3-finger-meter');
    const basketEl = shell.body.querySelector('.v3-basket')!;
    const fruitBtns = Array.from(shell.body.querySelectorAll<HTMLButtonElement>('[data-fruit]'));

    const completeRound = (cx: number, cy: number) => {
      if (locked || destroyed) return;
      locked = true;
      api.fx.burst(cx, cy, 24, 'star');
      api.fx.playSfx('correct');
      api.audio.playVoice('good', `太棒啦！正好 ${target} 个！`);
      later(() => {
        roundIdx += 1;
        renderRound();
      }, 1050);
    };

    fruitBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (locked || btn.classList.contains('is-right')) return;
        btn.classList.add('is-right');
        btn.style.opacity = '0.35';
        picked += 1;
        const r = btn.getBoundingClientRect();
        api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 10, 'star');
        api.fx.playSfx('pop');
        basketEl.innerHTML = `🧺 篮子里：<b>${picked}</b> / ${target}`;
        if (picked <= 10) api.audio.playVoice(`num_${picked}`, String(picked));
        if (picked >= target) {
          completeRound(r.left + r.width / 2, r.top + r.height / 2);
        }
      });
    });

    shell.promptBtn.onclick = () => api.audio.playVoice(item.targetAudioId, item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 120 },
      { id: item.targetAudioId, text: String(target), pauseMs: 0 },
    ]);
  };

  const unsubFingers = api.hand.on('fingers', ({ count, progress, confirmed }) => {
    if (locked || destroyed) return;
    const item = items[roundIdx];
    const target = item?.math?.target ?? 0;
    if (fingerBadgeEl && count > 0) {
      fingerBadgeEl.textContent = `🖐️ 检测到 ${count} 根手指 (${Math.round(progress * 100)}%)`;
    }
    if (confirmed && count === target) {
      const r = shell.body.getBoundingClientRect();
      locked = true;
      api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 26, 'confetti');
      api.fx.playSfx('correct');
      api.audio.playVoice('yay', `哇！正好 ${target} 根手指！`);
      later(() => {
        roundIdx += 1;
        renderRound();
      }, 1100);
    }
  });

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      unsubFingers();
      shell.wrap.remove();
    },
  };
}
