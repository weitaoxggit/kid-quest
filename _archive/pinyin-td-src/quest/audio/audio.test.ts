import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CURRICULUM_LEVELS } from '../core/CurriculumRegistry';
import { AudioDirector, resolveAudioPaths } from './AudioDirector';
import { AUDIO_MANIFEST } from './audio-manifest';
import { VoiceAsrBridge, matchSpokenText } from '../input/VoiceAsrBridge';

describe('matchSpokenText', () => {
  it('matches exact Chinese, homophones, and English words tolerantly', () => {
    expect(matchSpokenText('妈妈', ['bā', 'mā', 'pā'])).toBe(1);
    expect(matchSpokenText('清水', ['明', '清', '李'])).toBe(1);
    expect(matchSpokenText('Cat!', ['dog', 'cat', 'sun'])).toBe(1);
    expect(matchSpokenText('一二三', ['1', '3', '5'])).toBe(0);
    expect(matchSpokenText('无关文本', ['cat', 'dog'])).toBe(-1);
  });

  it('handles empty or punctuation-only transcripts and candidates safely', () => {
    expect(matchSpokenText('！？ ', ['cat', 'dog'])).toBe(-1);
    expect(matchSpokenText('cat', ['', 'cat'])).toBe(1);
    expect(matchSpokenText('小鱼', ['duck', 'ü', 'frog'])).toBe(1);
    expect(matchSpokenText('红色', ['blue', 'red'])).toBe(1);
    expect(matchSpokenText('七', ['5', '7', '9'])).toBe(1);
  });
});

describe('AudioDirector path resolution & controls', () => {
  it('resolves phonics, quest-tts, and tts-v3 via zero-404 manifest', () => {
    expect(resolveAudioPaths('./', 'phonics_py_ma1')).toEqual(['./audio/phonics/py_ma1.mp3']);
    expect(resolveAudioPaths('/app', 'phonics_en_cat')).toEqual(['/app/audio/phonics/en_cat.mp3']);
    expect(resolveAudioPaths('./', 'guide_slice')).toEqual(['./audio/tts-quest/guide_slice.mp3']);
    expect(resolveAudioPaths('./', 'q_name_cat')).toEqual(['./audio/tts-v3/q_name_cat.mp3']);
    expect(resolveAudioPaths('./', 'non_existent_id')).toEqual([]);
  });

  it('has every curriculum and core UI audio file present on disk', () => {
    const required = new Set<string>(['hi', 'pick', 'yay', 'oops']);
    for (const lvl of CURRICULUM_LEVELS) {
      for (const item of lvl.items) {
        required.add(item.promptAudioId);
        required.add(item.targetAudioId);
        if (item.fusion?.leftAudioId) required.add(item.fusion.leftAudioId);
        if (item.fusion?.rightAudioId) required.add(item.fusion.rightAudioId);
      }
    }
    const pubDir = resolve(process.cwd(), 'public');
    for (const id of required) {
      const rel = AUDIO_MANIFEST[id];
      expect(rel, `missing manifest entry for ${id}`).toBeTruthy();
      expect(existsSync(resolve(pubDir, rel)), `missing audio file on disk: ${rel}`).toBe(true);
    }
  });

  it('respects soundOn=false without throwing when WebAudio is absent', () => {
    const dir = new AudioDirector('./');
    dir.setSoundOn(false);
    const spy = vi.fn();
    dir.onVoiceEvent(spy);
    dir.playVoice('hi', '你好');
    dir.playTarget('q_name_cat', 'cat');
    dir.playSfx('tap');
    expect(spy).not.toHaveBeenCalled();
    dir.destroy();
  });

  it('supports VoiceAsrBridge availability check safely when WebSocket is missing', async () => {
    const origWs = globalThis.WebSocket;
    vi.stubGlobal('WebSocket', undefined);
    try {
      const bridge = new VoiceAsrBridge();
      await expect(bridge.isAvailable(50)).resolves.toBe(false);
      bridge.stop();
    } finally {
      vi.stubGlobal('WebSocket', origWs);
    }
  });

  it('releases mic and AudioContext immediately on sock.onclose without waiting for timeout', async () => {
    vi.useFakeTimers();
    const instances: Array<{
      onopen: (() => void) | null;
      onerror: (() => void) | null;
      onclose: (() => void) | null;
      onmessage: ((ev: { data: string }) => void) | null;
      close: ReturnType<typeof vi.fn>;
      send: ReturnType<typeof vi.fn>;
      readyState: number;
    }> = [];

    class FakeWebSocket {
      static OPEN = 1;
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      readyState = 1;
      close = vi.fn();
      send = vi.fn();
      constructor(_url: string) {
        instances.push(this);
      }
    }

    const trackStop = vi.fn();
    const ctxClose = vi.fn().mockResolvedValue(undefined);
    const procDisconnect = vi.fn();
    const origWs = globalThis.WebSocket;
    const origCtx = globalThis.AudioContext;
    const origMediaDevices = navigator.mediaDevices;

    vi.stubGlobal('WebSocket', FakeWebSocket as unknown as typeof WebSocket);
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => ({
        destination: {},
        createMediaStreamSource: () => ({ connect: vi.fn() }),
        createScriptProcessor: () => ({ onaudioprocess: null, connect: vi.fn(), disconnect: procDisconnect }),
        close: ctxClose,
      })) as unknown as typeof AudioContext
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: trackStop }],
        }),
      },
    });

    try {
      const bridge = new VoiceAsrBridge();

      // 1. isAvailable() resolves false immediately on onclose without waiting 5000ms
      let availResolved: boolean | undefined;
      const availPromise = bridge.isAvailable(5000).then((v) => {
        availResolved = v;
        return v;
      });
      instances[0].onclose?.();
      await vi.advanceTimersByTimeAsync(0);
      expect(availResolved).toBe(false);
      await expect(availPromise).resolves.toBe(false);

      // 2. listenForCandidates() cleans up mic & AudioContext immediately on onclose without waiting 5500ms
      let listenSettled = false;
      const listenPromise = bridge.listenForCandidates(['cat'], 5500).then((res) => {
        listenSettled = true;
        return res;
      });
      await instances[1].onopen?.();
      expect(listenSettled).toBe(false);

      instances[1].onclose?.();
      await vi.advanceTimersByTimeAsync(0);
      expect(listenSettled).toBe(true);
      await expect(listenPromise).resolves.toBeNull();
      expect(trackStop).toHaveBeenCalledTimes(1);
      expect(ctxClose).toHaveBeenCalledTimes(1);
      expect(procDisconnect).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      vi.stubGlobal('WebSocket', origWs);
      vi.stubGlobal('AudioContext', origCtx);
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });

  it('plays sequential audio clips in order without cutting off previous clip and invokes onDone strictly at end', () => {
    vi.useFakeTimers();
    const createdAudios: Array<{
      src: string;
      playbackRate: number;
      pause: ReturnType<typeof vi.fn>;
      play: ReturnType<typeof vi.fn>;
      listeners: Record<string, Array<() => void>>;
      addEventListener: (ev: string, fn: () => void) => void;
      emit: (ev: string) => void;
    }> = [];
    const origAudio = globalThis.Audio;

    class FakeAudio {
      src: string;
      playbackRate = 1;
      currentTime = 0;
      pause = vi.fn();
      play = vi.fn().mockResolvedValue(undefined);
      listeners: Record<string, Array<() => void>> = {};
      constructor(src: string) {
        this.src = src;
        createdAudios.push(this);
      }
      addEventListener(ev: string, fn: () => void) {
        (this.listeners[ev] ??= []).push(fn);
      }
      emit(ev: string) {
        for (const fn of this.listeners[ev] ?? []) fn();
      }
    }

    vi.stubGlobal('Audio', FakeAudio as unknown as typeof Audio);
    try {
      const dir = new AudioDirector('./');
      const onDone = vi.fn();

      dir.playSequence(
        [
          { id: 'phonics_py_init_b', text: 'b', rate: 1.15, pauseMs: 120 },
          { id: 'phonics_py_a1', text: 'ā', rate: 0.92, pauseMs: 80 },
          { id: 'phonics_py_ba1', text: 'bā', pauseMs: 0 },
        ],
        onDone
      );

      // Clip 1 started; clip 2 must NOT start until clip 1 ends + pauseMs
      expect(createdAudios).toHaveLength(1);
      expect(createdAudios[0].src).toContain('py_init_b.mp3');
      expect(createdAudios[0].playbackRate).toBeCloseTo(1.15, 2);
      expect(dir.isSpeaking()).toBe(true);
      expect(onDone).not.toHaveBeenCalled();

      createdAudios[0].emit('ended');
      vi.advanceTimersByTime(119);
      expect(createdAudios).toHaveLength(1);
      vi.advanceTimersByTime(5);
      expect(createdAudios).toHaveLength(2);
      expect(createdAudios[1].src).toContain('py_a1.mp3');

      createdAudios[1].emit('ended');
      vi.advanceTimersByTime(85);
      expect(createdAudios).toHaveLength(3);
      expect(createdAudios[2].src).toContain('py_ba1.mp3');
      expect(onDone).not.toHaveBeenCalled();

      createdAudios[2].emit('ended');
      expect(dir.isSpeaking()).toBe(false);
      expect(onDone).toHaveBeenCalledTimes(1);

      // Sequence cancellation prevents stale onDone
      const onCancelledDone = vi.fn();
      const cancel = dir.playSequence([{ id: 'phonics_py_o', text: 'ō', pauseMs: 100 }], onCancelledDone);
      cancel();
      expect(onCancelledDone).not.toHaveBeenCalled();
      dir.destroy();
    } finally {
      vi.useRealTimers();
      vi.stubGlobal('Audio', origAudio);
    }
  });
});
