import { segmentCircleIntersect } from '../../../quest/input/GesturePrimitives';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

/**
 * Dual-Blade Fruit Slice (`fruit_slice`, inspired by sadewadee/Fruit-ninja):
 * Staggered non-overlapping floating fruit targets sliced by dual hands or pointer swipe.
 */
export function mountFruitSlice(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const profile = V3_AGE_PROFILES[api.save.ageBand];
  const shell = createSceneShell(host, api, items.length);

  shell.body.innerHTML = `<canvas class="v3-game-canvas" width="960" height="480"></canvas>`;
  const canvas = shell.body.querySelector<HTMLCanvasElement>('.v3-game-canvas')!;
  const ctx = canvas.getContext('2d');

  interface FruitBody {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    label: string;
    isTarget: boolean;
    color: string;
    sliced: boolean;
  }

  let roundIdx = 0;
  let destroyed = false;
  let raf = 0;
  let lastT = performance.now();
  let fruits: FruitBody[] = [];
  let prevPtr: { x: number; y: number } | null = null;
  let ptrDown = false;

  const COLORS = ['#FF6B5B', '#FFD23F', '#6EE08D', '#58C7FF'];

  const spawnRound = () => {
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 100 },
      { id: item.targetAudioId, text: item.targetValue, rate: profile.speechRate, pauseMs: 0 },
    ]);

    const count = Math.min(profile.optionCount, 3);
    const labels = [item.targetValue, ...(item.distractors ?? []).slice(0, count - 1)].sort(
      () => Math.random() - 0.5
    );
    const lanes = count === 2 ? [290, 670] : [200, 480, 760];
    fruits = labels.map((label, i) => ({
      x: lanes[i]!,
      y: 440 + i * 30,
      vx: (Math.random() - 0.5) * 28,
      vy: -(280 + i * 16),
      r: 62,
      label,
      isTarget: label === item.targetValue,
      color: COLORS[i % COLORS.length]!,
      sliced: false,
    }));
  };

  const testSlice = (x1: number, y1: number, x2: number, y2: number, slot: 0 | 1) => {
    const rect = canvas.getBoundingClientRect();
    const toLocal = (sx: number, sy: number) => ({
      x: ((sx - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((sy - rect.top) / Math.max(1, rect.height)) * canvas.height,
    });
    const a = toLocal(x1, y1);
    const b = toLocal(x2, y2);
    api.fx.addTrail(x1, y1, x2, y2, slot);

    for (const f of fruits) {
      if (f.sliced) continue;
      if (segmentCircleIntersect(a.x, a.y, b.x, b.y, f.x, f.y, f.r + 12)) {
        f.sliced = true;
        api.fx.playSfx('slice');
        if (f.isTarget) {
          api.fx.burst(x2, y2, 24, 'star');
          api.fx.playSfx('correct');
          api.audio.playVoice('good', '切中啦！');
          roundIdx += 1;
          window.setTimeout(() => {
            if (!destroyed) spawnRound();
          }, 720);
          return;
        } else {
          api.fx.playSfx('gentle');
          api.audio.playVoice('oops', '再找一找目标字母哦');
        }
      }
    }
  };

  const unsubSlice = api.hand.on('slice', ({ x1, y1, x2, y2, slot }) => {
    testSlice(x1, y1, x2, y2, slot);
  });

  const onDown = (e: PointerEvent) => {
    ptrDown = true;
    prevPtr = { x: e.clientX, y: e.clientY };
    // Also allow gentle tap directly on fruit for toddlers
    testSlice(e.clientX - 4, e.clientY - 4, e.clientX + 4, e.clientY + 4, 0);
  };
  const onMove = (e: PointerEvent) => {
    if (!ptrDown || !prevPtr) return;
    testSlice(prevPtr.x, prevPtr.y, e.clientX, e.clientY, 0);
    prevPtr = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => {
    ptrDown = false;
    prevPtr = null;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const tick = (now: number) => {
    if (destroyed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.04, Math.max(0.004, (now - lastT) / 1000));
    lastT = now;

    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const f of fruits) {
      if (f.sliced) continue;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 155 * dt;
      // Gentle loop bounce so toddlers never lose due to time running out
      if (f.y > canvas.height + 50) {
        f.y = canvas.height + 20;
        f.vy = -310;
      }
      if (f.x < f.r + 16 || f.x > canvas.width - f.r - 16) f.vx *= -1;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = f.color;
      ctx.fill();
      ctx.strokeStyle = '#4A342A';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.fillStyle = '#4A342A';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.label, f.x, f.y + 2);
    }
  };

  spawnRound();
  raf = requestAnimationFrame(tick);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      unsubSlice();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      shell.wrap.remove();
    },
  };
}

/**
 * Two-Hand Steering Cockpit (`steer_drive`):
 * Hold imaginary steering wheel with both hands (or move palm/arrow keys) to drive toward the target sign.
 */
export function mountSteerDrive(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  shell.body.innerHTML = `<canvas class="v3-game-canvas" width="960" height="480"></canvas>`;
  const canvas = shell.body.querySelector<HTMLCanvasElement>('.v3-game-canvas')!;
  const ctx = canvas.getContext('2d');

  let roundIdx = 0;
  let destroyed = false;
  let raf = 0;
  let lastT = performance.now();
  let carX = 480;
  let targetCarX = 480;
  let wheelAngle = 0;
  let gates: Array<{ x: number; y: number; label: string; isTarget: boolean }> = [];

  const spawnRound = () => {
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);
    api.audio.playSequence([
      { id: item.promptAudioId, text: item.promptText, pauseMs: 100 },
      { id: item.targetAudioId, text: item.targetValue, pauseMs: 0 },
    ]);

    const labels = [item.targetValue, ...(item.distractors ?? []).slice(0, 2)].sort(() => Math.random() - 0.5);
    const xs = [200, 480, 760];
    gates = labels.map((label, i) => ({
      x: xs[i]!,
      y: -50,
      label,
      isTarget: label === item.targetValue,
    }));
  };

  const unsubSteer = api.hand.on('steer', ({ normalizedX, angleRad }) => {
    targetCarX = 120 + normalizedX * (canvas.width - 240);
    wheelAngle = angleRad;
  });

  const onPointerMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    targetCarX = 120 + nx * (canvas.width - 240);
    wheelAngle = (nx - 0.5) * 1.1;
  };
  canvas.addEventListener('pointermove', onPointerMove);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') targetCarX = Math.max(140, targetCarX - 180);
    if (e.key === 'ArrowRight') targetCarX = Math.min(canvas.width - 140, targetCarX + 180);
  };
  window.addEventListener('keydown', onKeyDown);

  const tick = (now: number) => {
    if (destroyed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.04, Math.max(0.004, (now - lastT) / 1000));
    lastT = now;

    carX += (targetCarX - carX) * Math.min(1, dt * 10);

    for (const g of gates) {
      g.y += 95 * dt;
      if (g.y >= 340 && g.y <= 415 && Math.abs(g.x - carX) < 110) {
        if (g.isTarget) {
          const rect = canvas.getBoundingClientRect();
          api.fx.burst(
            rect.left + (carX / canvas.width) * rect.width,
            rect.top + 0.75 * rect.height,
            24,
            'star'
          );
          api.fx.playSfx('correct');
          api.audio.playVoice('good', '嘀嘀！开对啦！');
          roundIdx += 1;
          spawnRound();
          break;
        } else {
          api.fx.playSfx('gentle');
          g.y = -100;
        }
      }
      if (g.y > canvas.height + 40) {
        g.y = -60;
      }
    }

    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Three-lane sunlit road
    ctx.fillStyle = '#89D97A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#6B7280';
    ctx.fillRect(90, 0, canvas.width - 180, canvas.height);
    ctx.strokeStyle = '#FFF7E6';
    ctx.setLineDash([28, 24]);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(340, 0);
    ctx.lineTo(340, canvas.height);
    ctx.moveTo(620, 0);
    ctx.lineTo(620, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw road signs
    for (const g of gates) {
      ctx.fillStyle = g.isTarget ? '#FFF2A6' : '#FFF7E6';
      ctx.strokeStyle = '#4A342A';
      ctx.lineWidth = 5;
      ctx.fillRect(g.x - 90, g.y - 36, 180, 72);
      ctx.strokeRect(g.x - 90, g.y - 36, 180, 72);
      ctx.fillStyle = '#4A342A';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(g.label, g.x, g.y);
    }

    // Draw player red car
    ctx.save();
    ctx.translate(carX, 395);
    ctx.rotate(wheelAngle * 0.25);
    ctx.fillStyle = '#FF6B5B';
    ctx.strokeStyle = '#4A342A';
    ctx.lineWidth = 5;
    ctx.fillRect(-46, -34, 92, 68);
    ctx.strokeRect(-46, -34, 92, 68);
    ctx.fillStyle = '#CCF2FF';
    ctx.fillRect(-32, -20, 64, 22);
    ctx.restore();
  };

  spawnRound();
  raf = requestAnimationFrame(tick);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      unsubSteer();
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      shell.wrap.remove();
    },
  };
}

/**
 * Two-Hand Clap Rhythm Concert (`clap_rhythm`, powered by open-source-hands clap detection):
 * Clap hands together (or press Space / tap tile) on each glowing poem/rhythm beat!
 */
export function mountClapRhythm(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let beatIdx = 0;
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
    beatIdx = 0;
    const item = items[roundIdx]!;
    const beats = item.beats ?? ['ONE', 'TWO', 'THREE'];
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const drawBeats = () => {
      shell.body.innerHTML = `
        <div style="width:130px;height:130px">${renderArt(item.artId)}</div>
        <div class="v3-beats-row">
          ${beats
            .map((b, i) => {
              const cls = i < beatIdx ? 'is-hit' : i === beatIdx ? 'is-now' : '';
              return `<button type="button" class="v3-beat-tile ${cls}" data-beat="${i}">${b}</button>`;
            })
            .join('')}
        </div>
        <button type="button" class="v3-btn is-yellow" data-act="clap-btn">👏 拍一下手（或按空格）</button>
      `;

      shell.body.querySelector('[data-act="clap-btn"]')?.addEventListener('click', triggerBeat);
      shell.body.querySelectorAll<HTMLButtonElement>('[data-beat]').forEach((el) => {
        el.addEventListener('click', triggerBeat);
      });
    };

    const triggerBeat = () => {
      if (locked || destroyed) return;
      api.fx.playSfx('clap');
      const activeTile = shell.body.querySelector<HTMLElement>(`[data-beat="${beatIdx}"]`);
      if (activeTile) {
        const r = activeTile.getBoundingClientRect();
        api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 14, 'star');
      }
      beatIdx += 1;
      drawBeats();
      if (beatIdx >= beats.length) {
        locked = true;
        api.fx.playSfx('correct');
        api.audio.playVoice('yay', '节奏真准！太棒啦！');
        timers.push(
          window.setTimeout(() => {
            if (!destroyed) {
              roundIdx += 1;
              renderRound();
            }
          }, 1050)
        );
      }
    };

    (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat = triggerBeat;
    drawBeats();
    api.audio.playVoice(item.targetAudioId, item.promptText);
  };

  const unsubClap = api.hand.on('clap', () => {
    (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat?.();
  });
  const unsubPat = api.hand.on('pat', () => {
    (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat?.();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat?.();
    }
  };
  window.addEventListener('keydown', onKey);

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      unsubClap();
      unsubPat();
      window.removeEventListener('keydown', onKey);
      shell.wrap.remove();
    },
  };
}
