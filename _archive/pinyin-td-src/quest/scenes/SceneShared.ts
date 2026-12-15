import type { CurriculumItem } from '../core/CurriculumRegistry';
import type { SceneApi } from '../core/SceneManager';

export interface SceneTimerPool {
  schedule: (fn: () => void, delayMs: number) => number;
  clearAll: () => void;
}

/** Track window timeouts safely and cancel any queued callback once destroyed. */
export function createSceneTimers(isDestroyed: () => boolean): SceneTimerPool {
  const timers = new Set<number>();
  return {
    schedule(fn: () => void, delayMs: number): number {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!isDestroyed()) fn();
      }, delayMs);
      timers.add(id);
      return id;
    },
    clearAll(): void {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
    },
  };
}

/** Play prompt -> pause -> target cue strictly sequentially without self-overlapping TTS. */
export function playItemCue(
  api: SceneApi,
  item: CurriculumItem,
  speechRate: number,
  timers: SceneTimerPool,
  onDone?: () => void
): () => void {
  let cancelled = false;
  let cancelSeq: (() => void) | null = null;
  if (typeof api.audio.playSequence === 'function') {
    cancelSeq = api.audio.playSequence(
      [
        { id: item.promptAudioId, text: item.promptText, rate: speechRate, pauseMs: 120 },
        { id: item.targetAudioId, text: item.targetValue, rate: speechRate, pauseMs: 0 },
      ],
      () => {
        if (!cancelled) onDone?.();
      }
    );
  } else {
    api.audio.playVoice(item.promptAudioId, item.promptText, speechRate);
    timers.schedule(() => {
      if (cancelled) return;
      api.audio.playTarget(item.targetAudioId, item.targetValue, speechRate);
      timers.schedule(() => {
        if (!cancelled) onDone?.();
      }, 450);
    }, 550);
  }
  return () => {
    cancelled = true;
    cancelSeq?.();
  };
}

/** Build 2 or 3 deduplicated choice strings with deterministic variety per round index. */
export function pickChoiceSlots(
  item: Pick<CurriculumItem, 'targetValue' | 'distractors'>,
  optionCount: number,
  roundIndex: number
): string[] {
  const limit = Math.min(3, Math.max(2, optionCount));
  const pool = [item.targetValue];
  for (const d of item.distractors ?? []) {
    if (d && !pool.includes(d) && pool.length < limit) {
      pool.push(d);
    }
  }
  if (pool.length <= 1) return pool;
  const shift = (roundIndex * 2 + 1) % pool.length;
  return pool.map((_, i) => pool[(i + shift) % pool.length]!);
}
