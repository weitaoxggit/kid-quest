import type { SfxEngine } from '../audio/Sfx';
import type { VoicePlayer } from '../audio/Voice';
import type { V5Save } from '../core/Save';
import type { TweenManager } from '../core/Tween';
import type { FxLayer } from '../ui/Fx';
import type { Hud } from '../ui/Hud';

export interface AppContext {
  save: V5Save;
  persistSave(): void;
  resetAllSave(): void;
  readonly tweenMgr: TweenManager;
  readonly sfx: SfxEngine;
  readonly voice: VoicePlayer;
  readonly fx: FxLayer;
  readonly hud: Hud;
  hasWelcomed: boolean;
  goMap(): void;
  goFeedGulu(): void;
  goStickerBook(): void;
  goParent(): void;
  setBleed(topColor: number, bottomColor: number): void;
}
