import type { AudioDirector } from '../audio/AudioDirector';
import type { InputRouter } from '../input/InputRouter';
import type { VoiceAsrBridge } from '../input/VoiceAsrBridge';
import type { GardenStage } from '../world3d/GardenStage';
import type { CurriculumLevel } from './CurriculumRegistry';
import type { QuestSave } from './SaveStore';

export interface QuestSceneHandle {
  destroy(): void;
}

export interface SceneApi {
  level: CurriculumLevel;
  save: QuestSave;
  audio: AudioDirector;
  input: InputRouter;
  asr: VoiceAsrBridge;
  stage3d: GardenStage;
  overlayRoot: HTMLElement;
  onComplete: (stars: number, stickerId?: string) => void;
  onExit: () => void;
}

/** Coordinates mounting and tearing down the currently active quest screen or mini-game scene. */
export class SceneManager {
  private active: QuestSceneHandle | null = null;

  mount(factory: () => QuestSceneHandle): void {
    this.active?.destroy();
    this.active = factory();
  }

  destroy(): void {
    this.active?.destroy();
    this.active = null;
  }
}
