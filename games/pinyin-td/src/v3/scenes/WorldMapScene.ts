import type { AudioDirector } from '../../quest/audio/AudioDirector';
import {
  getIsland,
  getIslandStats,
  getLevelsForIsland,
  isLevelUnlocked,
  type V3LevelDef,
} from '../core/CurriculumEngine';
import { ISLANDS } from '../data/islands';
import type { IslandId, V3Save } from '../core/SaveStore';
import { LiveMascotRig } from '../engine/LiveMascotRig';
import type { HandEngineState } from '../multimodal/HandEngine';
import { renderArt } from '../render/Artwork';
import { IslandBackdropPixi } from '../render/IslandBackdropPixi';
import type { JuiceFX } from '../render/JuiceFX';

const EXIT_ICON_SVG =
  '<svg class="v3-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';

export interface WorldMapOptions {
  save: V3Save;
  audio: AudioDirector;
  fx: JuiceFX;
  gestureState: HandEngineState;
  onSelectIsland: (island: IslandId) => void;
  onStartLevel: (level: V3LevelDef) => void;
  onOpenPetHouse: () => void;
  onOpenParent: () => void;
  onToggleGesture: () => void;
  onToggleSound: () => void;
  onRequestExit: () => void;
}

export function mountWorldMap(host: HTMLElement, opts: WorldMapOptions): { destroy(): void } {
  const island = getIsland(opts.save.activeIsland);
  const levels = getLevelsForIsland(island.id);
  const stats = getIslandStats(island.id, opts.save);

  const shell = host.closest<HTMLElement>('.v3-shell');
  if (shell) {
    shell.style.setProperty('--sky-top', island.skyTop);
    shell.style.setProperty('--sky-bottom', island.skyBottom);
    shell.style.setProperty('--ground', island.groundColor);
  }

  // Build smooth cubic S-curve SVG path connecting all 6 level nodes
  let roadD = '';
  for (let i = 0; i < levels.length; i += 1) {
    const cur = levels[i]!;
    const cx = cur.mapPos.x * 10;
    const cy = cur.mapPos.y * 5.6;
    if (i === 0) {
      roadD += `M ${cx} ${cy}`;
    } else {
      const prev = levels[i - 1]!;
      const px = prev.mapPos.x * 10;
      const py = prev.mapPos.y * 5.6;
      const mx = (px + cx) / 2;
      roadD += ` C ${mx} ${py}, ${mx} ${cy}, ${cx} ${cy}`;
    }
  }

  const gestureBadge =
    opts.gestureState === 'ready'
      ? '✋ 体感开启'
      : opts.gestureState === 'loading'
      ? '✋ 连接中'
      : '✋ 开体感';

  const wrap = document.createElement('div');
  wrap.className = 'v3-map-screen';
  wrap.innerHTML = `
    <div class="v3-map-pixi-host" aria-hidden="true"></div>

    <header class="v3-topbar">
      <nav class="v3-island-tabs" aria-label="主题岛屿">
        ${ISLANDS.map(
          (isl) => `
          <button type="button" class="v3-island-tab ${isl.id === island.id ? 'is-active' : ''}"
            data-gesture-target data-island="${isl.id}" data-voice="${isl.name}">
            ${renderArt(isl.heroArt)}
            <span>${isl.name}</span>
          </button>`
        ).join('')}
      </nav>

      <div class="v3-top-actions">
        <button type="button" class="v3-btn is-yellow" data-gesture-target data-act="pet" data-voice="去宠物小屋">
          🥚 <span>${opts.save.energyFruits}</span>
        </button>
        <button type="button" class="v3-btn is-blue" data-gesture-target data-act="gesture" data-voice="切换手势">
          ${gestureBadge}
        </button>
        <button type="button" class="v3-btn" data-gesture-target data-act="sound" aria-label="声音开关">
          ${opts.save.soundOn ? '🔊' : '🔇'}
        </button>
        <button type="button" class="v3-btn v3-parent-hold" data-act="parent" title="按住 2 秒进入家长设置">
          ⚙️ 家长
          <span class="v3-parent-hold-bar"></span>
        </button>
        <button type="button" class="v3-btn is-coral" data-gesture-target data-act="exit" data-voice="退出游戏">
          ${EXIT_ICON_SVG} 退出
        </button>
      </div>
    </header>

    <div class="v3-map-banner">
      <div class="v3-map-title">
        <span>${island.name}</span>
        <span style="font-size:20px;opacity:0.8">⭐ ${stats.stars} / ${stats.total * 3}</span>
      </div>
    </div>

    <main class="v3-map-canvas">
      <svg class="v3-map-road" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
        <path d="${roadD}" fill="none" stroke="#4A342A" stroke-width="28" stroke-linecap="round" opacity="0.24" />
        <path d="${roadD}" fill="none" stroke="#FFF7E6" stroke-width="18" stroke-linecap="round" stroke-dasharray="22 18" />
      </svg>

      ${levels
        .map((lvl) => {
          const stars = opts.save.clearedLevels[lvl.id] ?? 0;
          const unlocked = isLevelUnlocked(lvl, opts.save);
          const isNext = unlocked && lvl.id === stats.nextLevel.id;
          const cls = !unlocked ? 'is-locked' : stars > 0 ? 'is-cleared' : isNext ? 'is-next' : '';
          const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : unlocked ? '玩!' : '🔒';
          return `
            <button type="button" class="v3-node ${cls}"
              style="left:${lvl.mapPos.x}%;top:${lvl.mapPos.y}%"
              data-gesture-target data-level="${lvl.id}" data-voice="${lvl.title}"
              ${unlocked ? '' : 'aria-disabled="true"'}>
              <span class="v3-node-badge">${lvl.order}</span>
              ${lvl.milestoneChest ? `<span class="v3-node-chest">${renderArt('chest')}</span>` : ''}
              ${renderArt(lvl.nodeArt)}
              <span class="v3-node-stars">${starStr}</span>
              <span class="v3-node-label">${lvl.title}</span>
            </button>`;
        })
        .join('')}
    </main>

    <div class="v3-doudou-dock">
      <button type="button" class="v3-doudou-btn" data-gesture-target data-act="doudou" aria-label="点一点豆豆"></button>
      <div class="v3-doudou-bubble">点发光的圆圈，一起去闯关吧！</div>
    </div>
  `;

  host.innerHTML = '';
  host.appendChild(wrap);

  // Mount full-bleed 60fps PixiJS v8 multi-layer parallax storybook backdrop
  const pixiHost = wrap.querySelector<HTMLElement>('.v3-map-pixi-host')!;
  const backdrop = new IslandBackdropPixi(pixiHost, island.id, opts.save.qualityMode === 'tv');

  // Mount living 60fps skeletal Doudou mascot
  const doudouBtn = wrap.querySelector<HTMLElement>('[data-act="doudou"]')!;
  const doudouRig = new LiveMascotRig({
    host: doudouBtn,
    kind: 'doudou',
    size: 112,
    initialState: 'idle',
    lowPower: opts.save.qualityMode === 'tv',
  });

  // Island switching
  wrap.querySelectorAll<HTMLButtonElement>('[data-island]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.island as IslandId;
      opts.fx.playSfx('tap');
      const target = getIsland(id);
      opts.audio.playVoice(target.introAudioId, target.name);
      opts.onSelectIsland(id);
    });
  });

  // Level nodes
  wrap.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvl = levels.find((l) => l.id === btn.dataset.level);
      if (!lvl) return;
      if (!isLevelUnlocked(lvl, opts.save)) {
        opts.fx.playSfx('gentle');
        doudouRig.setState('curious');
        btn.classList.add('is-wrong');
        window.setTimeout(() => {
          btn.classList.remove('is-wrong');
          doudouRig.setState('idle');
        }, 420);
        opts.audio.playVoice('oops', '先玩前面一关哦');
        return;
      }
      const r = btn.getBoundingClientRect();
      opts.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 18, 'star');
      opts.fx.playSfx('pop');
      doudouRig.setState('celebrate');
      opts.onStartLevel(lvl);
    });
  });

  // Top utility buttons
  wrap.querySelector('[data-act="pet"]')?.addEventListener('click', () => {
    opts.fx.playSfx('tap');
    opts.onOpenPetHouse();
  });
  wrap.querySelector('[data-act="gesture"]')?.addEventListener('click', () => {
    opts.fx.playSfx('tap');
    opts.onToggleGesture();
  });
  wrap.querySelector('[data-act="sound"]')?.addEventListener('click', () => {
    opts.onToggleSound();
  });
  wrap.querySelector('[data-act="exit"]')?.addEventListener('click', () => {
    opts.fx.playSfx('tap');
    opts.onRequestExit();
  });
  doudouBtn.addEventListener('click', (e) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    doudouRig.setState('happy');
    doudouRig.triggerJump();
    window.setTimeout(() => doudouRig.setState('idle'), 900);
    opts.fx.burst(r.left + r.width / 2, r.top + r.height / 3, 14, 'star');
    opts.fx.playSfx('pop');
    opts.audio.playVoice('hi', '嗨！我是豆豆，选一关玩吧！');
  });

  // 2-second hold gate for Parent Panel (prevents toddlers from opening settings by accident)
  const parentBtn = wrap.querySelector<HTMLButtonElement>('[data-act="parent"]');
  const holdBar = wrap.querySelector<HTMLElement>('.v3-parent-hold-bar');
  let holdTimer = 0;
  let holdStart = 0;
  const HOLD_MS = 1800;

  const cancelHold = () => {
    if (holdTimer) {
      window.clearInterval(holdTimer);
      holdTimer = 0;
    }
    if (holdBar) holdBar.style.setProperty('--hold', '0%');
  };

  if (parentBtn) {
    parentBtn.addEventListener('pointerdown', () => {
      holdStart = performance.now();
      cancelHold();
      holdTimer = window.setInterval(() => {
        const p = Math.min(1, (performance.now() - holdStart) / HOLD_MS);
        holdBar?.style.setProperty('--hold', `${Math.round(p * 100)}%`);
        if (p >= 1) {
          cancelHold();
          opts.fx.playSfx('tap');
          opts.onOpenParent();
        }
      }, 40);
    });
    parentBtn.addEventListener('pointerup', cancelHold);
    parentBtn.addEventListener('pointerleave', cancelHold);
    parentBtn.addEventListener('pointercancel', cancelHold);
    parentBtn.addEventListener('dblclick', () => {
      cancelHold();
      opts.onOpenParent();
    });
  }

  // Smooth parallax & 360° Doudou pupil tracking
  const onPointerMove = (e: PointerEvent) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    backdrop.setParallax(nx, ny);
    doudouRig.setLookTarget(nx, ny);
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  return {
    destroy() {
      cancelHold();
      window.removeEventListener('pointermove', onPointerMove);
      doudouRig.destroy();
      backdrop.destroy();
      wrap.remove();
    },
  };
}
