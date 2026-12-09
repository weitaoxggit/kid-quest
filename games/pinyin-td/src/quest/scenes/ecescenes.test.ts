import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioDirector } from '../audio/AudioDirector';
import type { CurriculumLevel } from '../core/CurriculumRegistry';
import type { AgeBand } from '../core/SaveStore';
import { defaultQuestSave } from '../core/SaveStore';
import type { SceneApi } from '../core/SceneManager';
import { InputRouter } from '../input/InputRouter';
import type { VoiceAsrBridge } from '../input/VoiceAsrBridge';
import type { GardenStage } from '../world3d/GardenStage';
import { mountBubbleSpeak } from './BubbleSpeakScene';
import { buildMemoryDeck, mountMemoryPair } from './MemoryPairScene';
import { mountShadowMatch } from './ShadowMatchScene';
import { mountWhackMole } from './WhackMoleScene';

function makeApi(level: CurriculumLevel, ageBand: AgeBand = 'middle', withSeq = true) {
  const input = new InputRouter({ width: 1024, height: 768 });
  let seqDone: (() => void) | undefined;

  const audio = {
    playSfx: vi.fn(),
    playVoice: vi.fn(),
    playTarget: vi.fn(),
    playSequence: withSeq
      ? vi.fn((_clips: unknown, onDone?: () => void) => {
          seqDone = onDone;
          return () => {
            seqDone = undefined;
          };
        })
      : undefined,
  } as unknown as AudioDirector;

  let asrLevelCb: ((rms: number) => void) | undefined;
  let monitorCb: ((rms: number) => void) | undefined;
  const stopMonitorFn = vi.fn();

  const asr = {
    isAvailable: vi.fn().mockResolvedValue(false),
    listenForCandidates: vi.fn((_cand: string[], _ms?: number, opts?: { onLevel?: (rms: number) => void }) => {
      asrLevelCb = opts?.onLevel;
      return new Promise<string | null>(() => {});
    }),
    startMicMonitor: vi.fn((onLevel: (rms: number) => void) => {
      monitorCb = onLevel;
      return Promise.resolve(stopMonitorFn);
    }),
    stop: vi.fn(),
  } as unknown as VoiceAsrBridge;

  const stage3d = {
    setMode: vi.fn(),
    setDoudouMood: vi.fn(),
    clearBattleActors: vi.fn(),
  } as unknown as GardenStage;

  const api: SceneApi = {
    level,
    save: { ...defaultQuestSave(), ageBand },
    audio,
    input,
    asr,
    stage3d,
    overlayRoot: document.createElement('div'),
    onComplete: vi.fn(),
    onExit: vi.fn(),
  };

  return {
    api,
    input,
    triggerSeqDone: () => seqDone?.(),
    emitAsrLevel: (rms: number) => asrLevelCb?.(rms),
    emitMonitorLevel: (rms: number) => monitorCb?.(rms),
    stopMonitorFn,
  };
}

function makeWhackLevel(): CurriculumLevel {
  return {
    id: 'test-whack',
    subject: 'pinyin',
    scene: 'whack',
    order: 1,
    minAge: 'junior',
    title: '拍地鼠测试',
    badgeText: 'a · o',
    tagText: '听音拍',
    rewardSticker: 'sticker_whack_mole',
    items: [
      {
        id: 'w1',
        kind: 'whack',
        promptText: '拍出韵母 ā',
        promptAudioId: 'guide_whack',
        targetAudioId: 'phonics_py_a',
        targetValue: 'a',
        distractors: ['o', 'e'],
        clueText: '张大嘴巴 ā ā ā',
        illustrationId: 'apple',
      },
      {
        id: 'w2',
        kind: 'whack',
        promptText: '拍出韵母 ō',
        promptAudioId: 'guide_whack',
        targetAudioId: 'phonics_py_o',
        targetValue: 'o',
        distractors: ['a', 'i'],
        illustrationId: 'orange',
      },
    ],
  };
}

function makeMemoryLevel(): CurriculumLevel {
  return {
    id: 'test-memory',
    subject: 'english',
    scene: 'memory',
    order: 1,
    minAge: 'middle',
    title: '记忆配对测试',
    badgeText: 'cat · apple',
    tagText: '双卡配对',
    rewardSticker: 'sticker_memory_pair',
    items: [
      { id: 'm1', kind: 'memory', promptText: '找朋友：apple', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_apple', targetValue: 'apple', illustrationId: 'apple' },
      { id: 'm2', kind: 'memory', promptText: '找朋友：cat', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_cat', targetValue: 'cat', illustrationId: 'cat' },
      { id: 'm3', kind: 'memory', promptText: '找朋友：dog', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_dog', targetValue: 'dog', illustrationId: 'dog' },
      { id: 'm4', kind: 'memory', promptText: '找朋友：star', promptAudioId: 'guide_memory', targetAudioId: 'phonics_en_star', targetValue: 'star', illustrationId: 'star' },
    ],
  };
}

function makeShadowLevel(): CurriculumLevel {
  return {
    id: 'test-shadow',
    subject: 'hanzi',
    scene: 'shadow',
    order: 1,
    minAge: 'junior',
    title: '影子猜猜测试',
    badgeText: '☀ → 日',
    tagText: '象形猜',
    rewardSticker: 'sticker_shadow_star',
    items: [
      {
        id: 's1',
        kind: 'shadow',
        promptText: '猜一猜：日',
        promptAudioId: 'guide_shadow',
        targetAudioId: 'phonics_hz_ri',
        targetValue: '日',
        distractors: ['月', '山'],
        clueText: '圆圆红太阳，中间有一横',
        illustrationId: 'sun',
      },
      {
        id: 's2',
        kind: 'shadow',
        promptText: '猜一猜：月',
        promptAudioId: 'guide_shadow',
        targetAudioId: 'phonics_hz_yue',
        targetValue: '月',
        distractors: ['日', '水'],
        clueText: '弯弯小月牙，挂在夜空中',
        illustrationId: 'moon',
      },
    ],
  };
}

function makeBubbleLevel(): CurriculumLevel {
  return {
    id: 'test-bubble',
    subject: 'pinyin',
    scene: 'bubble',
    order: 1,
    minAge: 'middle',
    title: '泡泡跟读测试',
    badgeText: 'bā',
    tagText: '声波泡泡',
    rewardSticker: 'sticker_bubble_pop',
    items: [
      {
        id: 'b1',
        kind: 'bubble',
        promptText: '大声读出：bā',
        promptAudioId: 'guide_bubble',
        targetAudioId: 'phonics_py_ba1',
        targetValue: 'bā',
        fusion: { left: 'b', right: 'ā', result: 'bā', meaning: '八', illustrationId: 'eight' },
        illustrationId: 'eight',
      },
      {
        id: 'b2',
        kind: 'bubble',
        promptText: '大声读出：mā',
        promptAudioId: 'guide_bubble',
        targetAudioId: 'phonics_py_ma1',
        targetValue: 'mā',
        illustrationId: 'mom',
      },
    ],
  };
}

describe('ECE New Scenes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('WhackMoleScene scales options by ageBand, responds to zone+pat, speaks distractor sound, and cleans up', () => {
    const hostJunior = document.createElement('div');
    const juniorCtx = makeApi(makeWhackLevel(), 'junior');
    const hJ = mountWhackMole(hostJunior, juniorCtx.api);
    expect(hostJunior.querySelectorAll('[data-mound]').length).toBe(2);
    hJ.destroy();

    const host = document.createElement('div');
    const { api, input, triggerSeqDone } = makeApi(makeWhackLevel(), 'middle');
    (api.asr.isAvailable as ReturnType<typeof vi.fn>).mockResolvedValue(true);
    const handle = mountWhackMole(host, api);

    expect(host.querySelectorAll('[data-mound]').length).toBe(3);
    // ASR must not start before audio cue finishes
    expect(api.asr.listenForCandidates).not.toHaveBeenCalled();

    // Hit wrong mound first -> speaks token audio, does not lock round
    const wrongBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-mound]')).find(
      (b) => b.dataset.value !== 'a'
    )!;
    const wrongZone = wrongBtn.dataset.zone as 'left' | 'center' | 'right';
    input.emit('zone', { zone: wrongZone, normalizedX: 0.5, normalizedY: 0.5 });
    input.emit('pat', { zone: wrongZone, speed: 1.5 });
    expect(api.audio.playTarget).toHaveBeenCalled();
    expect(host.querySelector('[data-whack-hit="true"]')).toBeNull();

    // Finish sequence then trigger target via zone + pat
    triggerSeqDone();
    const targetBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-mound]')).find(
      (b) => b.dataset.value === 'a'
    )!;
    const targetZone = targetBtn.dataset.zone as 'left' | 'center' | 'right';
    input.emit('zone', { zone: targetZone, normalizedX: 0.2, normalizedY: 0.5 });
    input.emit('pat', { zone: targetZone, speed: 1.4 });
    expect(targetBtn.dataset.whackHit).toBe('true');

    vi.advanceTimersByTime(900);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    // Finish round 2 via keyboard click
    const round2Target = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-mound]')).find(
      (b) => b.dataset.value === 'o'
    )!;
    round2Target.click();
    vi.advanceTimersByTime(900);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_whack_mole');

    handle.destroy();
    expect(host.children.length).toBe(0);
  });

  it('MemoryPairScene builds age-scaled pairs, speaks every flip, handles match/mismatch, and completes', () => {
    const level = makeMemoryLevel();
    expect(buildMemoryDeck(level.items, 2, 1)).toHaveLength(4);
    expect(buildMemoryDeck(level.items, 4, 1)).toHaveLength(8);

    const host = document.createElement('div');
    const { api } = makeApi(level, 'junior');
    const handle = mountMemoryPair(host, api);

    const cards = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-mem-card]'));
    expect(cards.length).toBe(4);

    // Pick a mismatch pair first -> both speak immediately and flip back after 920ms
    const first = cards[0]!;
    const mismatch = cards.find((c) => c.dataset.pairId !== first.dataset.pairId)!;
    first.click();
    expect(api.audio.playTarget).toHaveBeenCalledTimes(1);
    mismatch.click();
    expect(api.audio.playTarget).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(950);
    expect(first.dataset.flipped).toBeUndefined();
    expect(mismatch.dataset.flipped).toBeUndefined();

    // Now match every pair cleanly
    const byPair = new Map<string, HTMLButtonElement[]>();
    for (const c of cards) {
      const list = byPair.get(c.dataset.pairId!) ?? [];
      list.push(c);
      byPair.set(c.dataset.pairId!, list);
    }
    for (const pair of byPair.values()) {
      pair[0]!.click();
      pair[1]!.click();
      vi.advanceTimersByTime(400);
    }
    vi.advanceTimersByTime(700);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_memory_pair');

    handle.destroy();
  });

  it('ShadowMatchScene shows dark silhouette first, reveals art on match, and cleans up safely', () => {
    const host = document.createElement('div');
    const { api, input } = makeApi(makeShadowLevel(), 'junior');
    const handle = mountShadowMatch(host, api);

    expect(host.querySelectorAll('[data-shadow-choice]').length).toBe(2);
    expect(host.querySelector('[data-shadow-box]')?.getAttribute('data-revealed')).toBeNull();
    expect(host.querySelector('[data-clue]')?.textContent).toContain('圆圆红太阳');

    const hitBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-shadow-choice]')).find(
      (b) => b.dataset.value === '日'
    )!;
    const z = hitBtn.dataset.zone as 'left' | 'right';
    input.emit('zone', { zone: z, normalizedX: 0.2, normalizedY: 0.5 });
    input.emit('pat', { zone: z, speed: 1.4 });
    expect(host.querySelector('[data-shadow-box]')?.getAttribute('data-revealed')).toBe('true');

    vi.advanceTimersByTime(1000);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    const hit2 = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-shadow-choice]')).find(
      (b) => b.dataset.value === '月'
    )!;
    hit2.click();
    vi.advanceTimersByTime(1000);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_shadow_star');

    handle.destroy();
  });

  it('BubbleSpeakScene opens mic/ASR strictly after audio cue and supports acoustic + gesture pop', async () => {
    const host = document.createElement('div');
    const { api, triggerSeqDone, emitMonitorLevel, stopMonitorFn } = makeApi(makeBubbleLevel(), 'middle');
    const handle = mountBubbleSpeak(host, api);

    expect(api.asr.listenForCandidates).not.toHaveBeenCalled();
    expect(api.asr.startMicMonitor).not.toHaveBeenCalled();
    expect(host.querySelectorAll('[data-wave-bar]').length).toBe(12);

    // Finish TTS cue -> flush microtasks so isAvailable() and startMicMonitor() settle
    triggerSeqDone();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(api.asr.startMicMonitor).toHaveBeenCalledTimes(1);

    // Sustained loud sound triggers wave growth and auto-pops bubble
    let perfNow = 2000;
    const perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => perfNow);
    emitMonitorLevel(0.6);
    perfNow += 420;
    emitMonitorLevel(0.65);
    perfSpy.mockRestore();

    expect(host.querySelector('[data-target-bubble]')?.getAttribute('data-popped')).toBe('true');
    expect(stopMonitorFn).toHaveBeenCalled();

    // Advance to round 2 and pop via fallback button click
    vi.advanceTimersByTime(950);
    triggerSeqDone();
    host.querySelector<HTMLButtonElement>('[data-blow-btn]')!.click();
    vi.advanceTimersByTime(950);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_bubble_pop');

    handle.destroy();
  });
});
