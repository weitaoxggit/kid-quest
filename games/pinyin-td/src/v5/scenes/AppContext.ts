import type { SfxEngine } from '../audio/Sfx';
import type { VoicePlayer } from '../audio/Voice';
import type { ExitResult } from '../core/AppExit';
import type { V5Save } from '../core/Save';
import type { TweenManager } from '../core/Tween';
import type { BridgeStatus } from '../input/HandBridge';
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
  goTrain(): void;
  goSlide(): void;
  goBalloon(writing?: boolean): void;
  goHanzi(): void;
  goCount(): void;
  goShape(): void;
  goStickerBook(): void;
  goParent(): void;
  requestExit(): void;
  quitNow(): Promise<ExitResult>;
  toggleGesture(): Promise<boolean>;
  openGestureGuide(): void;
  toggleVoice(): Promise<boolean>;
  getGestureStatus(): BridgeStatus;
  getVoiceStatus(): BridgeStatus;
  /** Seamlessly extends edges outside 1920x1080 stage using exact backdrop edge strips or solid color. */
  setBackdropEdge(texAlias: string | null, fallbackTop: number, fallbackBottom?: number): void;
}
