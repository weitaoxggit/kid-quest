import { getItemsForAge } from '../core/CurriculumRegistry';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';

/** Check whether the basket horizontal center is within the cloud drop's catch radius. */
export function resolveCloudCatch(cartX: number, cloudX: number, catchRadius = 110): boolean {
  return Math.abs(cartX - cloudX) <= catchRadius;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const CLOUD_PARACHUTE_SVG = `
  <svg viewBox="0 0 140 52" width="134" height="50" aria-hidden="true" style="display:block;margin:0 auto -6px">
    <line x1="42" y1="32" x2="54" y2="52" stroke="#4a342a" stroke-width="2.6" stroke-linecap="round"/>
    <line x1="98" y1="32" x2="86" y2="52" stroke="#4a342a" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M28 36 C16 36 14 22 26 19 C28 8 44 4 54 12 C62 3 82 3 88 13 C100 6 116 14 114 24 C124 26 122 36 110 36 Z" fill="#ffffff" stroke="#4a342a" stroke-width="3.2" stroke-linejoin="round"/>
    <circle cx="52" cy="24" r="2.2" fill="#4a342a"/>
    <circle cx="88" cy="24" r="2.2" fill="#4a342a"/>
    <path d="M64 26 Q70 30 76 26" fill="none" stroke="#4a342a" stroke-width="2.2" stroke-linecap="round"/>
  </svg>
`;

/** Mount Scene 4: Cloud Catch / Gulu Pet Feeding Station with steer gestures and arrow-key fallback. */
export function mountCloudCatch(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('backdrop');
  const items = getItemsForAge(api.level, api.save.ageBand);
  let idx = 0;
  let destroyed = false;
  let roundLocked = false;
  let cartNormX = 0.5;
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
  wrap.className = 'quest-ui-layer quest-catch';
  wrap.innerHTML = `
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit aria-label="返回">←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>☁️ <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress></div>
    </div>
    <div data-arena style="flex:1;position:relative;overflow:hidden">
      <div data-clouds></div>
      <div data-cart style="position:absolute;bottom:28px;left:50%;transform:translateX(-50%);width:190px;padding:12px 18px;border-radius:30px;background:#fffdf7;border:4px solid #4a342a;box-shadow:0 8px 0 #dfd6c3;text-align:center;transition:transform 0.16s ease">
        <div data-gulu-face style="font-size:44px;line-height:1.1">🦖</div>
        <div data-gulu-status style="font-size:15px">左右移动接云朵！</div>
      </div>
    </div>
  `;
  host.appendChild(wrap);

  const arena = wrap.querySelector<HTMLElement>('[data-arena]')!;
  const cloudsBox = wrap.querySelector<HTMLElement>('[data-clouds]')!;
  const cartEl = wrap.querySelector<HTMLElement>('[data-cart]')!;
  const guluFaceEl = wrap.querySelector<HTMLElement>('[data-gulu-face]')!;
  const guluStatusEl = wrap.querySelector<HTMLElement>('[data-gulu-status]')!;
  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;

  const setGuluMood = (mood: 'idle' | 'happy' | 'sneeze') => {
    if (mood === 'happy') {
      guluFaceEl.textContent = '🦖💖';
      guluStatusEl.textContent = '真香！嚼嚼嚼～';
      cartEl.style.transform = 'translateX(-50%) scale(1.12)';
    } else if (mood === 'sneeze') {
      guluFaceEl.textContent = '🦖💨';
      guluStatusEl.textContent = '阿嚏！再看看哦～';
      cartEl.style.transform = 'translateX(-50%) rotate(-4deg)';
    } else {
      guluFaceEl.textContent = '🦖';
      guluStatusEl.textContent = '左右移动接云朵！';
      cartEl.style.transform = 'translateX(-50%)';
    }
  };

  interface CloudDrop {
    label: string;
    illu: string;
    isTarget: boolean;
    normX: number;
    y: number;
    speed: number;
    el: HTMLDivElement;
  }

  let drops: CloudDrop[] = [];
  let raf = 0;

  const spawnRound = () => {
    if (destroyed) return;
    if (idx >= items.length) {
      api.onComplete(3, api.level.rewardSticker);
      return;
    }
    roundLocked = false;
    setGuluMood('idle');
    const item = items[idx];
    promptEl.textContent = item.promptText;
    progressEl.textContent = `${idx + 1} / ${items.length}`;
    api.audio.playVoice(item.promptAudioId, item.promptText);
    schedule(() => api.audio.playTarget(item.targetAudioId, item.targetValue), 600);

    cloudsBox.innerHTML = '';
    const choices = shuffleInPlace([
      item.targetValue,
      ...(item.distractors ?? []).slice(0, api.save.ageBand === 'middle' ? 1 : 2),
    ]);

    const w = arena.clientWidth || 1280;
    const span = Math.max(1, choices.length - 1);
    drops = choices.map((label, i) => {
      const el = document.createElement('div');
      el.style.cssText = 'position:absolute;width:154px;transition:none';

      const parachute = document.createElement('div');
      parachute.dataset.cloudTop = '';
      parachute.innerHTML = CLOUD_PARACHUTE_SVG;

      const card = document.createElement('div');
      card.className = 'candy-card';
      card.style.cssText = 'width:154px;padding:12px 10px;transition:none';

      const illu = label === item.targetValue ? item.illustrationId : label;
      const artBox = document.createElement('div');
      artBox.className = 'candy-art-box';
      artBox.style.height = '72px';
      artBox.innerHTML = cartoonArt(illu);

      const labelEl = document.createElement('strong');
      labelEl.style.fontSize = '24px';
      labelEl.textContent = label;

      card.append(artBox, labelEl);
      el.append(parachute, card);

      const normX = 0.22 + (i / span) * 0.56;
      const x = w * normX;
      const y = -40 - i * 80;
      el.style.left = `${x - 77}px`;
      el.style.top = `${y}px`;
      cloudsBox.appendChild(el);

      return {
        label,
        illu,
        isTarget: label === item.targetValue,
        normX,
        y,
        speed: 112,
        el,
      };
    });
  };

  const updateCartPosition = (normX: number) => {
    cartNormX = Math.max(0, Math.min(1, normX));
    cartEl.style.left = `${10 + cartNormX * 80}%`;
  };

  const unsubSteer = api.input.on('steer', ({ normalizedX }) => {
    if (destroyed) return;
    updateCartPosition(normalizedX);
  });

  const onKey = (e: KeyboardEvent) => {
    if (destroyed) return;
    if (e.key === 'ArrowLeft') updateCartPosition(cartNormX - 0.08);
    if (e.key === 'ArrowRight') updateCartPosition(cartNormX + 0.08);
  };
  window.addEventListener('keydown', onKey);

  let lastAt = performance.now();
  const loop = (now: number) => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastAt) / 1000));
    lastAt = now;
    raf = requestAnimationFrame(loop);

    if (roundLocked) return;

    const w = arena.clientWidth || 1280;
    const h = arena.clientHeight || 600;
    const cartPx = (0.1 + cartNormX * 0.8) * w;

    for (const d of drops) {
      d.y += d.speed * dt;
      const x = d.normX * w;
      d.el.style.left = `${x - 77}px`;
      d.el.style.top = `${d.y}px`;

      if (d.y >= h - 180 && d.y <= h - 90 && resolveCloudCatch(cartPx, x, 120)) {
        if (d.isTarget) {
          roundLocked = true;
          const item = items[idx];
          api.audio.playSfx('chew');
          api.audio.playTarget(item.targetAudioId, item.targetValue);
          setGuluMood('happy');
          idx += 1;
          drops = [];
          cloudsBox.innerHTML = '';
          schedule(spawnRound, 650);
          return;
        }
        api.audio.playSfx('bounce');
        setGuluMood('sneeze');
        schedule(() => {
          if (!roundLocked) setGuluMood('idle');
        }, 550);
        d.y = -80;
      } else if (d.y > h + 40) {
        d.y = -60;
      }
    }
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
      unsubSteer();
      window.removeEventListener('keydown', onKey);
      wrap.remove();
    },
  };
}
