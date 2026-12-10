import { buildSessionItems } from '../../core/CurriculumEngine';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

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
        ${Array.from({ length: treeCount }, (_, i) => `
          <button type="button" class="v3-card" style="min-width:130px;min-height:130px;padding:12px" data-fruit="${i}">
            ${renderArt(item.artId)}
          </button>
        `).join('')}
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

/**
 * Concrete Arithmetic Balance Scale (`balance_scale`, inspired by GCompris & bunny-math):
 * Left pan shows `leftA` fruits + `?`; right pan shows `target` fruits.
 * Child picks the missing number (via tap, number keys, or holding up fingers) to level the beam!
 */
export function mountBalanceScale(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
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

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    const item = items[roundIdx]!;
    const target = item.math?.target ?? 4;
    const leftA = item.math?.leftA ?? 2;
    const missingB = item.math?.missingB ?? Math.max(1, target - leftA);
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const pool = new Set<number>([missingB]);
    const candidates = [missingB + 1, Math.max(1, missingB - 1), missingB + 2, 1, 2, 3, 4, 5];
    for (const c of candidates) {
      if (pool.size >= 3) break;
      if (c > 0 && c <= 6) pool.add(c);
    }
    const choices = [...pool].sort((a, b) => a - b);

    shell.body.innerHTML = `
      <div style="font-size:38px;font-weight:800;margin-bottom:8px">${leftA} + <span class="v3-eq-blank" style="color:#ff6b5b">?</span> = ${target}</div>
      <div class="v3-scale-beam" style="--tilt:12deg">
        <div class="v3-scale-pan v3-pan-left">
          ${Array.from({ length: leftA }, () => renderArt(item.artId)).join('')}
          <span class="v3-pan-added" style="font-size:36px;font-weight:800;color:#ff6b5b">+ ?</span>
        </div>
        <div class="v3-scale-pan v3-pan-right">
          ${Array.from({ length: target }, () => renderArt(item.artId)).join('')}
        </div>
      </div>
      <div class="v3-choice-row" style="margin-top:24px">
        ${choices
          .map(
            (n) => `<button type="button" class="v3-card" style="min-width:150px;min-height:150px" data-num="${n}">
              <span class="v3-card-token">${n}</span>
            </button>`
          )
          .join('')}
      </div>
    `;

    const beam = shell.body.querySelector<HTMLElement>('.v3-scale-beam')!;
    const added = shell.body.querySelector<HTMLElement>('.v3-pan-added')!;
    const blank = shell.body.querySelector<HTMLElement>('.v3-eq-blank')!;
    const btns = Array.from(shell.body.querySelectorAll<HTMLButtonElement>('[data-num]'));

    const pickNum = (val: number, btn?: HTMLButtonElement) => {
      if (locked || destroyed) return;
      if (val === missingB) {
        locked = true;
        beam.style.setProperty('--tilt', '0deg');
        added.innerHTML = Array.from({ length: missingB }, () => renderArt(item.artId)).join('');
        blank.textContent = String(missingB);
        blank.style.color = '#31a354';
        btn?.classList.add('is-right');
        const r = beam.getBoundingClientRect();
        api.fx.burst(r.left + r.width / 2, r.top, 24, 'star');
        api.fx.playSfx('correct');
        api.audio.playVoice('good', '天平平衡啦！太聪明了！');
        later(() => {
          roundIdx += 1;
          renderRound();
        }, 1200);
      } else {
        btn?.classList.add('is-wrong');
        api.fx.playSfx('gentle');
        api.audio.playVoice('oops', '再数一数右边有几个哦');
        later(() => btn?.classList.remove('is-wrong'), 360);
      }
    };

    btns.forEach((b) => b.addEventListener('click', () => pickNum(Number(b.dataset.num), b)));
    shell.promptBtn.onclick = () => api.audio.playVoice(item.promptAudioId, item.promptText);
    api.audio.playVoice(item.promptAudioId, item.promptText);
  };

  const unsubFingers = api.hand.on('fingers', ({ count, confirmed }) => {
    if (!locked && confirmed && count > 0) {
      const btn = shell.body.querySelector<HTMLButtonElement>(`[data-num="${count}"]`);
      btn?.click();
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
