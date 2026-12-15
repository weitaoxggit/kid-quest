/**
 * Phaser 懒加载引导：仅「拼音保卫战」使用。
 * 资源加载完成后停在 BootScene，由 DOM 外壳决定何时进入游戏场景。
 */
import Phaser from 'phaser';
import { BootScene } from '@/game/scenes/BootScene';
import { GameScene } from '@/game/scenes/GameScene';
import { PauseScene } from '@/game/scenes/PauseScene';
import { GameOverScene } from '@/game/scenes/GameOverScene';

export interface PhaserBoot {
  game: Phaser.Game;
  startScene: (key: string, data?: Record<string, unknown>) => void;
  leaveGame: () => void;
  sleep: () => void;
  wake: () => void;
}

const GAME_SCENES = ['GameScene', 'PauseScene', 'GameOverScene', 'MemoryMatchScene', 'ShapePuzzleScene'];

async function waitAssets(game: Phaser.Game): Promise<void> {
  if (game.registry.get('assets-ready')) return;
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(() => resolve(), 20000);
    game.events.once('assets-ready', () => {
      window.clearTimeout(timer);
      resolve();
    });
  });
}

export async function bootPhaser(parent: HTMLElement, onHome: () => void): Promise<PhaserBoot> {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    parent,
    backgroundColor: '#a8e88a',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { y: 0, x: 0 }, debug: false },
    },
    scene: [BootScene, GameScene, PauseScene, GameOverScene],
    banner: false,
    disableContextMenu: true,
  });

  game.events.on('kidquest:home', onHome);
  (window as unknown as { __kidQuestGame?: Phaser.Game }).__kidQuestGame = game;

  await waitAssets(game);

  return {
    game,
    startScene(key, data) {
      game.loop.wake();
      const current = game.scene.getScenes(true).filter((s) => GAME_SCENES.includes(s.scene.key));
      for (const s of current) {
        if (s.scene.key !== key) game.scene.stop(s.scene.key);
      }
      game.scene.start(key, data);
    },
    leaveGame() {
      for (const key of GAME_SCENES) {
        if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key);
      }
    },
    sleep() {
      game.loop.sleep();
    },
    wake() {
      game.loop.wake();
    },
  };
}
