import { buildSessionItems } from '../../core/CurriculumEngine';
import { renderArt, renderShapeSvg } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

const SHAPE_COLORS: Record<string, string> = {
  circle: '#FF7A59',
  square: '#4AB3FF',
  triangle: '#56CC7D',
  star: '#FFD23F',
  heart: '#FF7EA8',
  diamond: '#A87BFF',
};

/** Shape Sandcastle (`shape_castle`): match sand bricks into hollow castle windows. */
export function mountShapeCastle(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let filled = 0;
  let selectedShape: string | null = null;
  let destroyed = false;
  const timers: number[] = [];

  const shapes = items.map((i) => i.shape ?? 'circle');
  const filledSet = new Set<number>();
  const bricks = [...shapes].sort(() => Math.random() - 0.5);
  const usedBricks = new Set<number>();

  shell.setPrompt('把下面形状沙砖放进城堡对应的窗户！');

  const render = () => {
    shell.setProgress(filled, shapes.length);
    shell.body.innerHTML = `
      <div style="padding:24px 32px;border-radius:36px;border:6px solid #4A342A;background:#F9E0A2;box-shadow:0 12px 0 #4A342A">
        <div style="text-align:center;font-size:26px;margin-bottom:14px">🏰 阳光形状沙堡</div>
        <div class="v3-choice-row" style="gap:20px">
          ${shapes
            .map((sh, i) => {
              const isDone = filledSet.has(i);
              return `<button type="button" class="v3-card ${isDone ? 'is-right' : selectedShape === sh ? 'is-hint' : ''}"
                style="min-width:136px;min-height:136px;padding:12px" data-slot="${i}">
                ${renderShapeSvg(sh, SHAPE_COLORS[sh] ?? '#FFD23F', !isDone)}
              </button>`;
            })
            .join('')}
        </div>
      </div>

      <div class="v3-choice-row" style="margin-top:16px">
        ${bricks
          .map((sh, i) => {
            const isUsed = usedBricks.has(i);
            const isSel = selectedShape === sh && !isUsed;
            return `<button type="button" class="v3-card ${isSel ? 'is-zone-active' : ''}"
              style="min-width:128px;min-height:128px;padding:10px;${isUsed ? 'opacity:0.2;pointer-events:none' : ''}"
              data-brick="${i}">
              ${renderShapeSvg(sh, SHAPE_COLORS[sh] ?? '#FFD23F', false)}
            </button>`;
          })
          .join('')}
      </div>
    `;

    shell.body.querySelectorAll<HTMLButtonElement>('[data-brick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bIdx = Number(btn.dataset.brick);
        const sh = bricks[bIdx]!;
        selectedShape = sh;
        api.fx.playSfx('tap');
        // One-tap smart auto-place option if child taps brick twice or clicks matching slot
        render();
      });
    });

    shell.body.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.slot);
        if (filledSet.has(sIdx)) return;
        const need = shapes[sIdx]!;
        // Allow direct click on slot if a matching brick is selected (or pick first unused matching brick)
        const matchBrickIdx = bricks.findIndex((b, bi) => !usedBricks.has(bi) && b === need);
        if (selectedShape === need || selectedShape === null) {
          if (matchBrickIdx >= 0) {
            filledSet.add(sIdx);
            usedBricks.add(matchBrickIdx);
            filled += 1;
            selectedShape = null;
            const r = btn.getBoundingClientRect();
            api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 18, 'star');
            api.fx.playSfx('correct');
            api.audio.playVoice('beach_place', '放对啦！');
            render();
            if (filled >= shapes.length) {
              timers.push(
                window.setTimeout(() => {
                  if (!destroyed) api.onComplete(3);
                }, 750)
              );
            }
          }
        } else {
          btn.classList.add('is-wrong');
          api.fx.playSfx('gentle');
          api.audio.playVoice('beach_wrong', '换一个窗户试试吧');
          timers.push(window.setTimeout(() => btn.classList.remove('is-wrong'), 360));
        }
      });
    });
  };

  api.audio.playVoice('beach_intro', '把形状放进沙堡里吧！');
  render();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      shell.wrap.remove();
    },
  };
}

/** Candy Pattern Train (`pattern_train`): complete ABAB / AAB carriage sequences. */
export function mountPatternTrain(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  const timers: number[] = [];

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    const item = items[roundIdx]!;
    const pat = item.pattern ?? {
      sequence: ['apple', 'banana', 'apple', '?'],
      answerArt: 'banana',
      choices: ['banana', 'apple', 'orange'],
    };
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const choices = [...pat.choices].sort(() => Math.random() - 0.5);
    shell.body.innerHTML = `
      <div class="v3-train-track">
        <div class="v3-train-car" style="background:#72ceff">${renderArt('train')}</div>
        ${pat.sequence
          .map((tok) =>
            tok === '?'
              ? `<div class="v3-train-car is-slot" data-missing-slot>?</div>`
              : `<div class="v3-train-car">${renderArt(tok)}</div>`
          )
          .join('')}
      </div>

      <div class="v3-choice-row" style="margin-top:20px">
        ${choices
          .map(
            (art) => `<button type="button" class="v3-card" style="min-width:160px;min-height:160px" data-choice="${art}">
              ${renderArt(art)}
            </button>`
          )
          .join('')}
      </div>
    `;

    const slotEl = shell.body.querySelector<HTMLElement>('[data-missing-slot]')!;
    shell.body.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (locked || destroyed) return;
        const pick = btn.dataset.choice!;
        if (pick === pat.answerArt) {
          locked = true;
          slotEl.innerHTML = renderArt(pick);
          slotEl.classList.remove('is-slot');
          slotEl.style.background = '#c7f7c9';
          btn.classList.add('is-right');
          const r = slotEl.getBoundingClientRect();
          api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 22, 'star');
          api.fx.playSfx('correct');
          api.audio.playVoice('good', '呜呜！小火车出发啦！');
          timers.push(
            window.setTimeout(() => {
              if (!destroyed) {
                roundIdx += 1;
                renderRound();
              }
            }, 1050)
          );
        } else {
          btn.classList.add('is-wrong');
          api.fx.playSfx('gentle');
          api.audio.playVoice('oops', '看看前面排队的规律哦');
          timers.push(window.setTimeout(() => btn.classList.remove('is-wrong'), 360));
        }
      });
    });

    shell.promptBtn.onclick = () => api.audio.playVoice(item.promptAudioId, item.promptText);
    api.audio.playVoice(item.promptAudioId, item.promptText);
  };

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      shell.wrap.remove();
    },
  };
}

/**
 * Palm-Tilt Rolling Maze (`tilt_maze`, inspired by abouchedidxcode/open-source-hands):
 * Tilt your palm (pitch/roll), drag with pointer, or use arrow keys to roll the glowing marble
 * into the target treasure pocket!
 */
export function mountTiltMaze(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  shell.body.innerHTML = `<canvas class="v3-game-canvas" width="960" height="480"></canvas>`;
  const canvas = shell.body.querySelector<HTMLCanvasElement>('.v3-game-canvas')!;
  const ctx = canvas.getContext('2d');

  let roundIdx = 0;
  let destroyed = false;
  let raf = 0;
  let lastT = performance.now();

  let ball = { x: 480, y: 240, vx: 0, vy: 0 };
  let tiltInput = { ax: 0, ay: 0 };
  let keys = new Set<string>();
  let pockets: Array<{ x: number; y: number; label: string; isTarget: boolean; color: string }> = [];

  const setupRound = () => {
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 80 },
      { id: item.targetAudioId, text: item.targetValue, pauseMs: 0 },
    ]);

    ball = { x: 480, y: 240, vx: 0, vy: 0 };
    const corners = [
      { x: 150, y: 120, color: '#FFD23F' },
      { x: 810, y: 120, color: '#72CEFF' },
      { x: 810, y: 360, color: '#FF9CA8' },
    ].sort(() => Math.random() - 0.5);

    const others = item.distractorArts ?? ['moon', 'cloud'];
    pockets = [
      { ...corners[0]!, label: item.targetValue, isTarget: true },
      { ...corners[1]!, label: others[0] ?? '?', isTarget: false },
      { ...corners[2]!, label: others[1] ?? '?', isTarget: false },
    ];
  };

  const unsubTilt = api.hand.on('tilt', ({ pitch, roll }) => {
    tiltInput = { ax: roll * 680, ay: pitch * 680 };
  });

  const onPointerMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width)) * canvas.width;
    const py = ((e.clientY - r.top) / Math.max(1, r.height)) * canvas.height;
    tiltInput = {
      ax: Math.max(-650, Math.min(650, (px - ball.x) * 2.4)),
      ay: Math.max(-650, Math.min(650, (py - ball.y) * 2.4)),
    };
  };
  canvas.addEventListener('pointermove', onPointerMove);

  const onKeyDown = (e: KeyboardEvent) => keys.add(e.key);
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const walls = [
    { x: 320, y: 160, w: 30, h: 160 },
    { x: 610, y: 160, w: 30, h: 160 },
  ];

  const tick = (now: number) => {
    if (destroyed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.04, Math.max(0.004, (now - lastT) / 1000));
    lastT = now;

    let ax = tiltInput.ax;
    let ay = tiltInput.ay;
    if (keys.has('ArrowLeft')) ax = -700;
    if (keys.has('ArrowRight')) ax = 700;
    if (keys.has('ArrowUp')) ay = -700;
    if (keys.has('ArrowDown')) ay = 700;

    ball.vx = (ball.vx + ax * dt) * 0.92;
    ball.vy = (ball.vy + ay * dt) * 0.92;
    ball.x = Math.max(36, Math.min(canvas.width - 36, ball.x + ball.vx * dt));
    ball.y = Math.max(36, Math.min(canvas.height - 36, ball.y + ball.vy * dt));

    // Simple wall bounce
    for (const w of walls) {
      const cx = Math.max(w.x, Math.min(ball.x, w.x + w.w));
      const cy = Math.max(w.y, Math.min(ball.y, w.y + w.h));
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 26 && dist > 0.001) {
        ball.x += (dx / dist) * (26 - dist);
        ball.y += (dy / dist) * (26 - dist);
        ball.vx *= -0.4;
        ball.vy *= -0.4;
      }
    }

    // Pocket capture
    for (const p of pockets) {
      if (Math.hypot(ball.x - p.x, ball.y - p.y) < 52) {
        if (p.isTarget) {
          const rect = canvas.getBoundingClientRect();
          api.fx.burst(
            rect.left + (p.x / canvas.width) * rect.width,
            rect.top + (p.y / canvas.height) * rect.height,
            24,
            'star'
          );
          api.fx.playSfx('chest');
          api.audio.playVoice('good', '滚进宝箱啦！');
          roundIdx += 1;
          setupRound();
          break;
        } else {
          // Gently bounce away from wrong pocket
          ball.vx = (ball.x - p.x) * 4;
          ball.vy = (ball.y - p.y) * 4;
          api.fx.playSfx('gentle');
        }
      }
    }

    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Warm wooden board floor
    ctx.fillStyle = '#F7E7C6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw walls
    for (const w of walls) {
      ctx.fillStyle = '#D99B52';
      ctx.strokeStyle = '#4A342A';
      ctx.lineWidth = 5;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    // Draw pockets
    for (const p of pockets) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
      ctx.fillStyle = p.isTarget ? '#FFF2A6' : '#E7D8BE';
      ctx.fill();
      ctx.strokeStyle = '#4A342A';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#4A342A';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.isTarget ? `⭐${p.label}` : p.label, p.x, p.y);
    }

    // Draw rolling marble
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#FF6B5B';
    ctx.fill();
    ctx.strokeStyle = '#4A342A';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ball.x - 8, ball.y - 8, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF5E1';
    ctx.fill();
  };

  setupRound();
  raf = requestAnimationFrame(tick);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      unsubTilt();
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      shell.wrap.remove();
    },
  };
}
