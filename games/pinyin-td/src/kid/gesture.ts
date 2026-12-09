/**
 * 豆豆岛手势交互：摄像头追踪 + 屏幕光标 + 停留/捏合选中。
 * 完全复用旧版的 HandTracker / GestureCursor，默认点按始终可用。
 */
import {
  HandTracker,
  type HandFrame,
  type TrackerState,
} from '../app/motion/HandTracker';
import { GestureCursor, createCamPreview } from '../app/motion/GestureCursor';
import { updateKid } from './save';

export type KidGestureState = TrackerState;

export interface KidGesture {
  readonly state: KidGestureState;
  enable(userAction?: boolean): Promise<void>;
  disable(): void;
  toggle(): void;
  destroy(): void;
  onChange(fn: (state: KidGestureState, message?: string) => void): () => void;
}

export function createKidGesture(layer: HTMLElement): KidGesture {
  let tracker: HandTracker | null = null;
  let cursor: GestureCursor | null = null;
  let preview: HTMLDivElement | null = null;
  let state: KidGestureState = 'idle';
  let busy = false;
  const listeners = new Set<(state: KidGestureState, message?: string) => void>();

  const emit = (next: KidGestureState, message?: string): void => {
    state = next;
    listeners.forEach((fn) => fn(next, message));
  };

  const teardown = (): void => {
    tracker?.stop();
    tracker = null;
    cursor?.destroy();
    cursor = null;
    preview?.remove();
    preview = null;
    busy = false;
    emit('idle');
  };

  const enable = async (userAction = true): Promise<void> => {
    if (busy || state === 'ready' || state === 'loading') return;
    busy = true;

    preview = createCamPreview();
    document.body.appendChild(preview);

    const c = new GestureCursor({
      layer,
      preview,
      gain: 1.7,
      dwellScale: 1,
      snapRadius: 112,
      onClosePreview: () => disable(),
    });
    cursor = c;
    (window as unknown as { __kidQuestCursor?: GestureCursor }).__kidQuestCursor = c;

    const t = new HandTracker(
      {
        onFrame: (f: HandFrame) => c.handleFrame(f),
        onState: (s, message) => {
          emit(s, message);
          if (s === 'ready') {
            busy = false;
            updateKid((save) => {
              save.settings.gesture = true;
            });
            if (userAction) c.showToast('摄像头好了，把手举起来试试 ✋', 3200);
          }
          if (s === 'error') {
            updateKid((save) => {
              save.settings.gesture = false;
            });
            c.showToast(message ?? '手势暂时用不了，点按也能玩', 3600);
            window.setTimeout(teardown, 120);
          }
        },
      },
      { preview }
    );
    tracker = t;

    try {
      await t.start();
    } catch {
      teardown();
    } finally {
      busy = false;
    }
  };

  const disable = (): void => {
    teardown();
    updateKid((save) => {
      save.settings.gesture = false;
    });
  };

  const toggle = (): void => {
    if (state === 'ready' || state === 'loading') disable();
    else void enable(true);
  };

  return {
    get state() {
      return state;
    },
    enable,
    disable,
    toggle,
    destroy: teardown,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
