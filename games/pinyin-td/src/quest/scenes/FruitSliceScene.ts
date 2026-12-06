import { getItemsForAge } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { segmentCircleIntersect, type SliceSegment } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';

export interface FruitEntity {
  id: string;
  label: string;
  isTarget: boolean;
  x: number;
  y: number;
  radius: number;
  sliced: boolean;
}

/** Return the first unsliced fruit bubble intersected by the slice segment, or null if none. */
export function checkFruitHits(fruits: FruitEntity[], seg: SliceSegment): FruitEntity | null {
  for (const f of fruits) {
    if (f.sliced) continue;
    if (segmentCircleIntersect(seg.x1, seg.y1, seg.x2, seg.y2, f.x, f.y, f.radius)) {
      return f;
    }
  }
  return null;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Mount Scene 2: Fruit Slice Phonics/Letters orchard with parabolic fruit bubbles and rainbow blade trail. */
export function mountFruitSlice(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  const timers = new Set<number>();

  const schedule = (fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  };

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-slice';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit aria-label="返回">←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🍉 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress></div>
    </div>
    <div data-popup-layer style="position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:4"></div>
    <canvas style="position:absolute;inset:0;width:100%;height:100%;z-index:2;touch-action:none"></canvas>
  `;
  host.appendChild(wrap);

  const canvas = wrap.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const popupLayer = wrap.querySelector<HTMLElement>('[data-popup-layer]')!;

  interface ActiveFruit extends FruitEntity {
    vx: number;
    vy: number;
    color: string;
  }
  interface TrailPt {
    x: number;
    y: number;
    life: number;
  }
  interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    life: number;
  }

  let fruits: ActiveFruit[] = [];
  let trail: TrailPt[] = [];
  let particles: Particle[] = [];
  let raf = 0;

  const resize = () => {
    canvas.width = Math.max(1, window.innerWidth || 1280);
    canvas.height = Math.max(1, window.innerHeight || 720);
  };
  resize();
  window.addEventListener('resize', resize);

  const getScale = () => {
    const rect = canvas.getBoundingClientRect();
    const rw = rect.width > 0 ? rect.width : Math.max(1, window.innerWidth || canvas.width);
    const rh = rect.height > 0 ? rect.height : Math.max(1, window.innerHeight || canvas.height);
    return { x: canvas.width / rw, y: canvas.height / rh };
  };

  const showCelebrationCard = (targetValue: string, illustrationId: string) => {
    popupLayer.innerHTML = '';
    const card = document.createElement('div');
    card.dataset.celebrate = '';
    card.className = 'candy-card';
    card.style.cssText = 'width:220px;padding:18px 16px;pointer-events:none;border-color:#62c952;box-shadow:0 10px 0 #dfd6c3,0 18px 34px rgba(74,52,42,0.22)';

    const artBox = document.createElement('div');
    artBox.className = 'candy-art-box';
    artBox.innerHTML = cartoonArt(illustrationId);

    const badge = document.createElement('strong');
    badge.style.cssText = 'font-size:34px;color:#4a342a';
    badge.textContent = targetValue;

    card.append(artBox, badge);
    popupLayer.appendChild(card);
  };

  const spawnRound = () => {
    if (destroyed) return;
    popupLayer.innerHTML = '';
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }
    roundLocked = false;
    const item = items[idx];
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    schedule(() => api.audio.playTarget(item.targetAudioId, item.targetValue), 600);

    const labels = shuffleInPlace([
      item.targetValue,
      ...(item.distractors ?? []).slice(0, api.save.ageBand === 'middle' ? 1 : 2),
    ]);
    const colors = ['#f26d5b', '#ffb938', '#62c952', '#66c4f4'];
    const w = canvas.width;
    const h = canvas.height;
    const span = Math.max(1, labels.length - 1);

    fruits = labels.map((label, i) => ({
      id: `${idx}-${i}`,
      label,
      isTarget: label === item.targetValue,
      x: w * (0.28 + (i / span) * 0.44),
      y: h * 0.72 + i * 25,
      vx: (Math.random() - 0.5) * 140,
      vy: -(495 + Math.random() * 80),
      radius: 74,
      sliced: false,
      color: colors[i % colors.length],
    }));
  };

  const triggerHit = (f: ActiveFruit) => {
    if (destroyed || roundLocked) return;
    f.sliced = true;
    for (let k = 0; k < 14; k += 1) {
      const a = (k / 14) * Math.PI * 2;
      particles.push({
        x: f.x,
        y: f.y,
        vx: Math.cos(a) * 360,
        vy: Math.sin(a) * 360,
        color: f.color,
        life: 1,
      });
    }
    if (f.isTarget) {
      roundLocked = true;
      const item = items[idx];
      api.audio.playSfx('slice');
      api.audio.playSfx('sparkle');
      api.audio.playTarget(item.targetAudioId, item.targetValue);
      showCelebrationCard(item.targetValue, item.illustrationId);
      idx += 1;
      schedule(spawnRound, 850);
    } else {
      api.audio.playSfx('bounce');
      api.audio.playVoice('oops', '再看看哦');
    }
  };

  const unsubSlice = api.input.on('slice', (seg) => {
    if (destroyed) return;
    const scale = getScale();
    const s: SliceSegment = {
      ...seg,
      x1: seg.x1 * scale.x,
      y1: seg.y1 * scale.y,
      x2: seg.x2 * scale.x,
      y2: seg.y2 * scale.y,
    };
    trail.push({ x: s.x2, y: s.y2, life: 1 });
    const hit = checkFruitHits(fruits, s);
    if (hit) triggerHit(hit as ActiveFruit);
  });

  // 支持轻点水果作为低龄兜底，并与 slice 共用缩放基准
  const unsubPinch = api.input.on('pinchStart', (pt) => {
    if (destroyed) return;
    const scale = getScale();
    const x = pt.x * scale.x;
    const y = pt.y * scale.y;
    const hit = checkFruitHits(fruits, { x1: x, y1: y, x2: x, y2: y, speed: 1 });
    if (hit) triggerHit(hit as ActiveFruit);
  });

  const drawFruitBubble = (c: CanvasRenderingContext2D, f: ActiveFruit) => {
    c.save();

    // 可爱果蒂与嫩叶
    c.beginPath();
    c.moveTo(f.x, f.y - f.radius + 4);
    c.quadraticCurveTo(f.x + 6, f.y - f.radius - 16, f.x + 16, f.y - f.radius - 18);
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.strokeStyle = '#6a4636';
    c.stroke();

    c.beginPath();
    c.moveTo(f.x + 4, f.y - f.radius - 6);
    c.quadraticCurveTo(f.x + 26, f.y - f.radius - 22, f.x + 32, f.y - f.radius - 4);
    c.quadraticCurveTo(f.x + 16, f.y - f.radius + 2, f.x + 4, f.y - f.radius - 6);
    c.fillStyle = '#6bd357';
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = '#4a342a';
    c.stroke();

    // 糖果水果主体
    c.beginPath();
    c.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    c.fillStyle = f.color;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = '#4a342a';
    c.stroke();

    // 高光果冻光泽
    c.beginPath();
    c.ellipse(f.x - 22, f.y - 24, 18, 10, -0.45, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.fill();

    c.fillStyle = '#ffffff';
    c.font = 'bold 46px "ZCOOL KuaiLe", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(f.label, f.x, f.y + 4);
    c.restore();
  };

  let lastAt = performance.now();
  const loop = (now: number) => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastAt) / 1000));
    lastAt = now;
    raf = requestAnimationFrame(loop);

    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    // 基于 dt 的柔和抛物线物理（60Hz / 120Hz 速度一致）
    for (const f of fruits) {
      if (f.sliced) continue;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 500 * dt;

      if (f.x < f.radius + 20) {
        f.x = f.radius + 20;
        f.vx = Math.abs(f.vx);
      } else if (f.x > canvas.width - f.radius - 20) {
        f.x = canvas.width - f.radius - 20;
        f.vx = -Math.abs(f.vx);
      }

      if (f.y > canvas.height + 90) {
        f.y = canvas.height * 0.85;
        f.vy = -(520 + Math.random() * 60);
      }

      if (ctx) drawFruitBubble(ctx, f);
    }

    // 彩虹光刃拖尾
    for (const t of trail) {
      t.life -= dt * 4.8;
    }
    trail = trail.filter((t) => t.life > 0);
    if (ctx && trail.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(trail[0].x, trail[0].y);
      for (let i = 1; i < trail.length; i += 1) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.strokeStyle = '#ffb938';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = '#fffdf7';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
    }

    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
      p.life -= dt * 2.4;
      if (ctx) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (ctx) ctx.globalAlpha = 1;
    particles = particles.filter((p) => p.life > 0);
  };

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    if (destroyed || roundLocked) return;
    const item = items[idx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
  });

  spawnRound();
  raf = requestAnimationFrame(loop);

  return {
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      window.removeEventListener('resize', resize);
      unsubSlice();
      unsubPinch();
      wrap.remove();
    },
  };
}
