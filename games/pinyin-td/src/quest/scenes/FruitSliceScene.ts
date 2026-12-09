import { getItemsForAge } from '../core/CurriculumRegistry';
import { AGE_PROFILES } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { segmentCircleIntersect, type SliceSegment } from '../input/GesturePrimitives';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';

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

const FRUIT_KIND_ORDER = ['apple', 'orange', 'watermelon', 'strawberry', 'banana'] as const;
type FruitShapeKind = (typeof FRUIT_KIND_ORDER)[number];

/** Mount Scene 2: Fruit Slice Phonics/Letters orchard with distinct fruit shapes, staggered non-overlapping tosses, and rainbow blade. */
export function mountFruitSlice(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  let cancelSeq: (() => void) | null = null;
  const timers = new Set<number>();

  const schedule = (fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  };

  const playPromptAndTarget = (promptAudioId: string, promptText: string, targetAudioId: string, targetValue: string) => {
    cancelSeq?.();
    if (typeof api.audio.playSequence === 'function') {
      cancelSeq = api.audio.playSequence([
        { id: promptAudioId, text: promptText, rate: ageProfile.speechRate, pauseMs: 120 },
        { id: targetAudioId, text: targetValue, rate: ageProfile.speechRate, pauseMs: 0 },
      ]);
    } else {
      api.audio.playVoice(promptAudioId, promptText);
      schedule(() => api.audio.playTarget(targetAudioId, targetValue), 600);
    }
  };

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-slice';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回">← 返回</button>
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
  let highlightTarget = false;
  const coach = mountGestureCoach(wrap, 'slice', {
    onIdle: () => {
      highlightTarget = true;
      const item = items[idx];
      if (item && !roundLocked) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    },
  });

  interface ActiveFruit extends FruitEntity {
    vx: number;
    vy: number;
    color: string;
    shape: FruitShapeKind;
    laneMinX: number;
    laneMaxX: number;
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
    highlightTarget = false;
    coach.notifyActivity();
    const item = items[idx]!;
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    playPromptAndTarget(item.promptAudioId, item.promptText, item.targetAudioId, item.targetValue);

    const maxDistractors = api.save.ageBand === 'senior' ? 2 : 1;
    const labels = shuffleInPlace([
      item.targetValue,
      ...(item.distractors ?? []).slice(0, maxDistractors),
    ]);
    const palette: Record<FruitShapeKind, string> = {
      apple: '#f26d5b',
      orange: '#ff9f43',
      watermelon: '#62c952',
      strawberry: '#ff6575',
      banana: '#ffd160',
    };
    const w = canvas.width;
    const h = canvas.height;
    const span = Math.max(1, labels.length - 1);
    const laneHalf = w / (labels.length * 2.1);

    fruits = labels.map((label, i) => {
      const centerX = w * (0.28 + (i / span) * 0.44);
      const preferred = FRUIT_KIND_ORDER.includes(item.illustrationId as FruitShapeKind)
        ? (item.illustrationId as FruitShapeKind)
        : FRUIT_KIND_ORDER[(idx + i) % FRUIT_KIND_ORDER.length]!;
      const shape = label === item.targetValue ? preferred : FRUIT_KIND_ORDER[(i + 1) % FRUIT_KIND_ORDER.length]!;
      return {
        id: `${idx}-${i}`,
        label,
        isTarget: label === item.targetValue,
        x: centerX,
        y: h * 0.72 + i * 25,
        vx: (Math.random() - 0.5) * 90,
        vy: -(505 + i * 38),
        radius: 84,
        sliced: false,
        color: palette[shape],
        shape,
        laneMinX: Math.max(100, centerX - laneHalf),
        laneMaxX: Math.min(w - 100, centerX + laneHalf),
      };
    });
  };

  const triggerHit = (f: ActiveFruit) => {
    if (destroyed || roundLocked) return;
    coach.notifyActivity();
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
      const item = items[idx]!;
      api.audio.playSfx('slice');
      api.audio.playSfx('sparkle');
      api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
      showCelebrationCard(item.targetValue, item.illustrationId);
      idx += 1;
      schedule(spawnRound, 900);
    } else {
      highlightTarget = true;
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

  const unsubPinch = api.input.on('pinchStart', (pt) => {
    if (destroyed) return;
    const scale = getScale();
    const x = pt.x * scale.x;
    const y = pt.y * scale.y;
    const hit = checkFruitHits(fruits, { x1: x, y1: y, x2: x, y2: y, speed: 1 });
    if (hit) triggerHit(hit as ActiveFruit);
  });

  const drawFruitBubble = (c: CanvasRenderingContext2D, f: ActiveFruit, now: number) => {
    c.save();

    if (highlightTarget && f.isTarget) {
      const pulse = 8 + Math.sin(now * 0.008) * 5;
      c.beginPath();
      c.arc(f.x, f.y, f.radius + pulse, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255, 212, 76, 0.94)';
      c.lineWidth = 8;
      c.stroke();
    }

    // 果蒂与叶子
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

    // 按水果品类渲染真实卡通果形
    c.beginPath();
    if (f.shape === 'strawberry') {
      c.moveTo(f.x, f.y - f.radius * 0.88);
      c.bezierCurveTo(f.x + f.radius * 1.05, f.y - f.radius * 0.85, f.x + f.radius * 0.95, f.y + f.radius * 0.6, f.x, f.y + f.radius * 0.96);
      c.bezierCurveTo(f.x - f.radius * 0.95, f.y + f.radius * 0.6, f.x - f.radius * 1.05, f.y - f.radius * 0.85, f.x, f.y - f.radius * 0.88);
    } else if (f.shape === 'watermelon') {
      c.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    } else if (f.shape === 'banana') {
      c.ellipse(f.x, f.y, f.radius * 1.05, f.radius * 0.82, -0.18, 0, Math.PI * 2);
    } else {
      c.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    }
    c.fillStyle = f.color;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = '#4a342a';
    c.stroke();

    // 西瓜条纹或草莓籽质感
    if (f.shape === 'watermelon') {
      c.strokeStyle = '#3f9c31';
      c.lineWidth = 7;
      for (const ox of [-30, 0, 30]) {
        c.beginPath();
        c.arc(f.x + ox, f.y, f.radius * 0.65, -0.8, 0.8);
        c.stroke();
      }
    }

    // 中央奶油贴纸圆盘保证字母极高对比度
    c.beginPath();
    c.arc(f.x, f.y + 4, 48, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255, 253, 247, 0.94)';
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = '#4a342a';
    c.stroke();

    c.fillStyle = '#4a342a';
    c.font = 'bold 48px "ZCOOL KuaiLe", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(f.label, f.x, f.y + 6);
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

    for (const f of fruits) {
      if (f.sliced) continue;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 470 * dt;

      if (f.x < f.laneMinX) {
        f.x = f.laneMinX;
        f.vx = Math.abs(f.vx);
      } else if (f.x > f.laneMaxX) {
        f.x = f.laneMaxX;
        f.vx = -Math.abs(f.vx);
      }

      if (f.y > canvas.height + 90) {
        f.y = canvas.height * 0.86;
        f.vy = -(520 + Math.random() * 55);
      }

      if (ctx) drawFruitBubble(ctx, f, now);
    }

    for (const t of trail) t.life -= dt * 4.8;
    trail = trail.filter((t) => t.life > 0);
    if (ctx && trail.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(trail[0]!.x, trail[0]!.y);
      for (let i = 1; i < trail.length; i += 1) ctx.lineTo(trail[i]!.x, trail[i]!.y);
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
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
  });

  spawnRound();
  raf = requestAnimationFrame(loop);

  return {
    destroy() {
      destroyed = true;
      cancelSeq?.();
      cancelAnimationFrame(raf);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      window.removeEventListener('resize', resize);
      unsubSlice();
      unsubPinch();
      coach.destroy();
      wrap.remove();
    },
  };
}
