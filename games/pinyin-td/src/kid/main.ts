/** 豆豆岛启动入口：舞台、存档、声音、路由 */
import './kid.css';
import { createStage } from './stage';
import { loadKidSave, saveKid, type KidSave } from './save';
import { mountIsland, type KidScene } from './screens/island';
import type { RoomKey } from './art/world';
import { setVoiceOn, unlockVoice } from './audio/voice';
import { setSfxMuted, unlockAudio } from './audio/sfx';
import { setMusicMuted, startMusic, duck } from './audio/music';
import { openAlbum, openParent } from './screens/panels';
import { mountFeed } from './games/feed';
import { mountBeach } from './games/beach';
import { clearForestLevel, mountForest, type ForestLevel } from './screens/forest';
import { clearBeachLevel, mountBeachLevels, type BeachLevel } from './screens/beachLevels';
import { mountStory, type StoryGameKey } from './screens/story';
import { mountMemory } from './games/memory';
import { mountPuzzle } from './games/puzzle';
import { mountWhack } from './games/whack';
import { mountShadow } from './games/shadow';
import { createKidGesture, type KidGesture } from './gesture';

let current: KidScene | null = null;
let stage: ReturnType<typeof createStage> | null = null;
let gesture: KidGesture | null = null;
let save: KidSave = loadKidSave();

export function startKid(): void {
  const root = document.getElementById('kid-root');
  if (!root) throw new Error('缺少 #kid-root');
  document.body.classList.add('mode-kid');
  for (const id of ['app', 'game-container']) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }
  const gestureLayer = document.getElementById('gesture-layer');
  if (gestureLayer) gestureLayer.style.display = '';

  stage = createStage(root);
  applyAudioSettings();

  /* ---- 手势：默认点按可用，摄像头按需开启 ---- */
  const layer = gestureLayer ?? document.body;
  gesture = createKidGesture(layer);
  gesture.onChange((state, message) => {
    (window as unknown as { __kidGestureState?: string }).__kidGestureState = state;
    window.dispatchEvent(new CustomEvent('kidquest:gesture-state', { detail: { state, message } }));
  });
  window.addEventListener('kidquest:gesture-toggle', () => gesture?.toggle());
  window.addEventListener('kidquest:gesture-back', () => {
    const overlay = document.querySelector<HTMLElement>('.kid-overlay');
    if (overlay) {
      overlay.click();
      return;
    }
    goBack();
  });

  window.addEventListener('kidquest:voice-start', () => duck(true));
  window.addEventListener('kidquest:voice-end', () => duck(false));

  const unlock = (): void => {
    unlockAudio();
    unlockVoice();
    if (save.settings.voice && save.settings.music) startMusic();
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const overlay = document.querySelector<HTMLElement>('.kid-overlay');
    if (overlay) {
      overlay.click();
      return;
    }
    goBack();
  });

  showIsland();

  // 上次开启过手势：静默恢复（失败会自动降级为点按）
  if (save.settings.gesture) {
    window.setTimeout(() => void gesture?.enable(false), 900);
  }
}

function applyAudioSettings(): void {
  setVoiceOn(save.settings.voice);
  setSfxMuted(!save.settings.voice);
  setMusicMuted(!save.settings.voice || !save.settings.music);
}

function swap(scene: KidScene): void {
  if (!stage) return;
  current?.destroy();
  stage.scene.innerHTML = '';
  current = scene;
  stage.scene.appendChild(scene.el);
  // 场景内所有按钮都可被手势光标停留选中（禁用态由 GestureCursor 自动过滤）
  scene.el.querySelectorAll<HTMLElement>('button').forEach((btn) => {
    if (!btn.hasAttribute('data-gesture-target')) btn.setAttribute('data-gesture-target', '');
  });
}

export function showIsland(): void {
  if (!stage) return;
  save = loadKidSave();
  swap(
    mountIsland(stage.scene, save, {
      onRoom: (room) => showRoom(room),
      onParent: () => openPanelParent(),
      onAlbum: () => openPanelAlbum(),
    })
  );
}

function showRoom(room: RoomKey): void {
  if (!stage) return;
  if (room === 'forest') {
    showForestLevels();
    return;
  }
  if (room === 'beach') {
    showBeachLevels();
    return;
  }
  showStoryLevels();
}

/** 声音森林：先选关，再进入喂食小游戏 */
function showForestLevels(): void {
  if (!stage) return;
  save = loadKidSave();
  swap(
    mountForest(stage.scene, save, {
      onBack: showIsland,
      onStart: (level) => showFeedLevel(level),
      onRoom: (room) => showRoom(room),
    })
  );
}

function showFeedLevel(level: ForestLevel): void {
  if (!stage) return;
  save = loadKidSave();
  swap(
    mountFeed(
      stage.scene,
      save,
      {
        onExit: showForestLevels,
        scale: () => stage!.scale(),
      },
      {
        levelId: level.id,
        pool: level.animals,
        rounds: level.rounds,
        mode: level.mode,
        onWin: (id) => clearForestLevel(id),
      }
    )
  );
}

/** 形状沙滩：先选关，再进入搭沙堡 */
function showBeachLevels(): void {
  if (!stage) return;
  save = loadKidSave();
  swap(
    mountBeachLevels(stage.scene, save, {
      onBack: showIsland,
      onStart: (level) => showBeachLevel(level),
      onRoom: (room) => showRoom(room),
    })
  );
}

function showBeachLevel(level: BeachLevel): void {
  if (!stage) return;
  save = loadKidSave();
  swap(
    mountBeach(
      stage.scene,
      save,
      {
        onExit: showBeachLevels,
        scale: () => stage!.scale(),
      },
      {
        levelId: level.id,
        slots: level.slots,
        onWin: (id) => clearBeachLevel(id),
      }
    )
  );
}

/** 故事小屋：四个小游戏合集 */
function showStoryLevels(): void {
  if (!stage) return;
  save = loadKidSave();
  swap(
    mountStory(stage.scene, save, {
      onBack: showIsland,
      onStart: (game) => showStoryGame(game),
      onRoom: (room) => showRoom(room),
    })
  );
}

function showStoryGame(game: StoryGameKey): void {
  if (!stage) return;
  save = loadKidSave();
  const api = { onExit: showStoryLevels };
  switch (game) {
    case 'memory':
      swap(mountMemory(stage.scene, save, api));
      break;
    case 'puzzle':
      swap(mountPuzzle(stage.scene, save, api));
      break;
    case 'whack':
      swap(mountWhack(stage.scene, save, api));
      break;
    case 'shadow':
      swap(mountShadow(stage.scene, save, api));
      break;
  }
}

/** 按场景层级返回：小游戏 → 关卡页 → 大厅 */
function goBack(): void {
  if (!current) return;
  const cls = current.el.className;
  if (cls.includes('island')) return;
  const game = current.el.dataset.game;
  const isLevels = cls.includes('levels');
  if (game === 'forest') {
    if (isLevels) showIsland();
    else showForestLevels();
    return;
  }
  if (game === 'beach') {
    if (isLevels) showIsland();
    else showBeachLevels();
    return;
  }
  if (game === 'story') {
    if (isLevels) showIsland();
    else showStoryLevels();
    return;
  }
  showIsland();
}

function openPanelParent(): void {
  if (!stage) return;
  openParent(stage.overlay, save, {
    onChange(next) {
      save = next;
      saveKid(save);
      applyAudioSettings();
      if (save.settings.voice && save.settings.music) startMusic();
    },
    onClose() {
      /* 面板自行关闭 */
    },
  });
}

function openPanelAlbum(): void {
  if (!stage) return;
  openAlbum(stage.overlay, save);
}

/* 供调试与 e2e 使用 */
export function __kidDebug(): { save: KidSave; current: string | null } {
  return { save: loadKidSave(), current: current?.el.className ?? null };
}
