import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioDirector } from '../audio/AudioDirector';
import type { CurriculumItem, CurriculumLevel } from '../core/CurriculumRegistry';
import { defaultQuestSave, loadQuestSave } from '../core/SaveStore';
import type { SceneApi } from '../core/SceneManager';
import type { InputRouter } from '../input/InputRouter';
import type { VoiceAsrBridge } from '../input/VoiceAsrBridge';
import type { GardenStage } from '../world3d/GardenStage';
import { buildRoundDeck, mountGardenDefense } from './GardenDefenseScene';

function makeTestLevel(): CurriculumLevel {
  return {
    id: 'test-def-1',
    subject: 'pinyin',
    scene: 'defense',
    order: 1,
    minAge: 'middle',
    title: '测试拼音守护战',
    badgeText: 'b + ā',
    tagText: '测试',
    rewardSticker: 'sticker_pea_hero',
    items: [
      {
        id: 'item-1',
        kind: 'fusion',
        promptText: '拼出 bā（八）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_ba1',
        targetValue: 'bā',
        distractors: ['p', 'o'],
        fusion: { left: 'b', right: 'ā', result: 'bā', meaning: '八', illustrationId: 'eight' },
        illustrationId: 'eight',
      },
      {
        id: 'item-2',
        kind: 'fusion',
        promptText: '拼出 mā（妈）',
        promptAudioId: 'guide_fusion_pinyin',
        targetAudioId: 'phonics_py_ma1',
        targetValue: 'mā',
        distractors: ['f', 'o'],
        fusion: { left: 'm', right: 'ā', result: 'mā', meaning: '妈妈', illustrationId: 'mom' },
        illustrationId: 'mom',
      },
    ],
  };
}

function makeMockApi(overrides: Partial<SceneApi> = {}) {
  const monsters: Array<{ group: { position: { x: number; y: number; z: number } }; hitReaction: ReturnType<typeof vi.fn> }> = [];
  const plants: Array<{ group: { position: { x: number; y: number; z: number } }; firePulse: ReturnType<typeof vi.fn> }> = [];

  const stage3d = {
    setMode: vi.fn(),
    clearBattleActors: vi.fn(),
    spawnMonster: vi.fn((lane: number) => {
      const m = {
        group: { position: { x: 8.2, y: 0.15, z: -3.6 + lane * 1.8 } },
        hitReaction: vi.fn(),
      };
      monsters.push(m);
      return m;
    }),
    spawnPlant: vi.fn((lane: number, col: number) => {
      const p = {
        group: { position: { x: -4.2 + col * 1.8, y: 0.15, z: -3.6 + lane * 1.8 } },
        firePulse: vi.fn(),
      };
      plants.push(p);
      return p;
    }),
    removeMonster: vi.fn(),
    getDefenseGridCoords: vi.fn((lane: number, col: number) => ({
      x: -4.2 + col * 1.8,
      y: 0.15,
      z: -3.6 + lane * 1.8,
    })),
    projectToScreen: vi.fn((pos: { x: number; y: number; z: number }) => ({
      x: 500 + pos.x * 40,
      y: 320 + pos.z * 30,
    })),
    setDoudouMood: vi.fn(),
  } as unknown as GardenStage;

  const audio = {
    playSfx: vi.fn(),
    playVoice: vi.fn(),
    playTarget: vi.fn(),
  } as unknown as AudioDirector;

  const asr = {
    isAvailable: vi.fn().mockResolvedValue(false),
    listenForCandidates: vi.fn().mockResolvedValue(null),
    stop: vi.fn(),
  } as unknown as VoiceAsrBridge;

  const input = {
    on: vi.fn(() => () => {}),
  } as unknown as InputRouter;

  const api: SceneApi = {
    level: makeTestLevel(),
    save: defaultQuestSave(),
    audio,
    input,
    asr,
    stage3d,
    overlayRoot: document.createElement('div'),
    onComplete: vi.fn(),
    onExit: vi.fn(),
    ...overrides,
  };

  return { api, monsters, plants };
}

describe('GardenDefenseScene deck builder', () => {
  it('builds seed cards containing both fusion parts and deduplicated distractors', () => {
    const item: CurriculumItem = {
      id: 't1',
      kind: 'fusion',
      promptText: '拼出 mā',
      promptAudioId: 'guide_fusion_pinyin',
      targetAudioId: 'phonics_py_ma1',
      targetValue: 'mā',
      distractors: ['f', 'o', 'm'],
      fusion: { left: 'm', right: 'ā', result: 'mā', illustrationId: 'mom' },
      illustrationId: 'mom',
    };

    const deckMiddle = buildRoundDeck(item, 'middle');
    expect(deckMiddle).toContain('m');
    expect(deckMiddle).toContain('ā');
    expect(new Set(deckMiddle).size).toBe(deckMiddle.length);
    expect(deckMiddle.length).toBe(3);

    const deckSenior = buildRoundDeck(item, 'senior');
    expect(deckSenior).toContain('m');
    expect(deckSenior).toContain('ā');
    expect(new Set(deckSenior).size).toBe(deckSenior.length);
    expect(deckSenior.length).toBe(4);
  });

  it('keeps both parts when fusion left and right are identical (e.g. 木 + 木 = 林)', () => {
    const item: CurriculumItem = {
      id: 'hz2-lin',
      kind: 'fusion',
      promptText: '合出“林”字',
      promptAudioId: 'guide_fusion_hanzi',
      targetAudioId: 'phonics_hz_lin',
      targetValue: '林',
      distractors: ['日', '氵'],
      fusion: { left: '木', right: '木', result: '林', illustrationId: 'tree' },
      illustrationId: 'tree',
    };

    const deck = buildRoundDeck(item, 'senior');
    expect(deck.filter((t) => t === '木').length).toBe(2);
    expect(deck.length).toBe(4);
  });
});

describe('mountGardenDefense runtime flow', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('highlights both correct cards after 2 consecutive fusion mistakes', () => {
    const host = document.createElement('div');
    const { api } = makeMockApi();
    const handle = mountGardenDefense(host, api);

    const findBtn = (token: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === token)!;

    // Mistake 1: 'b' + 'p' (wrong)
    findBtn('b').click();
    findBtn('p').click();
    expect(api.audio.playSfx).toHaveBeenCalledWith('bounce');
    expect(host.querySelectorAll('[data-seed].is-hint').length).toBe(0);

    // Mistake 2: 'b' + 'p' again -> triggers gentle 2-mistake hint highlight on 'b' and 'ā'
    findBtn('b').click();
    findBtn('p').click();

    expect(findBtn('b').classList.contains('is-hint')).toBe(true);
    expect(findBtn('ā').classList.contains('is-hint')).toBe(true);
    expect(findBtn('p').classList.contains('is-hint')).toBe(false);

    handle.destroy();
  });

  it('advances rounds on fusion match, fires projected bubble, and calls onComplete on final round', () => {
    const host = document.createElement('div');
    const { api, monsters, plants } = makeMockApi();
    const handle = mountGardenDefense(host, api);

    expect(api.stage3d.setMode).toHaveBeenCalledWith('defense');
    expect(host.querySelector('[data-progress]')?.textContent).toBe('1 / 2');

    // Round 1: pick 'b' and 'ā'
    const r1Btn = (token: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === token)!;
    r1Btn('b').click();
    r1Btn('ā').click();

    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');
    expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);
    expect(plants[0].firePulse).toHaveBeenCalledTimes(1);
    expect(monsters[0].hitReaction).toHaveBeenCalledTimes(1);
    expect(api.stage3d.projectToScreen).toHaveBeenCalled();
    expect(host.querySelector('[data-projectile]')).not.toBeNull();

    // Advance into round 2
    vi.advanceTimersByTime(1150);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');

    // Round 2: pick 'm' and 'ā'
    const r2Btn = (token: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === token)!;
    r2Btn('m').click();
    r2Btn('ā').click();

    // Advance past final round celebration delay -> onComplete
    vi.advanceTimersByTime(1150);
    expect(api.stage3d.setDoudouMood).toHaveBeenCalledWith('celebrate', 2.5);
    expect(api.onComplete).toHaveBeenCalledWith(3, 'sticker_pea_hero');

    handle.destroy();
  });

  it('supports keyboard keys 1-4 to pick seed cards', () => {
    const host = document.createElement('div');
    const { api } = makeMockApi();
    const handle = mountGardenDefense(host, api);

    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]'));
    const bIdx = buttons.findIndex((b) => b.dataset.seed === 'b');
    const aIdx = buttons.findIndex((b) => b.dataset.seed === 'ā');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: String(bIdx + 1) }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: String(aIdx + 1) }));

    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');
    expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);

    handle.destroy();
  });

  it('cleans up pending timers, keydown listeners, ASR, and 3D battle actors on destroy()', async () => {
    const host = document.createElement('div');
    const { api } = makeMockApi();
    const handle = mountGardenDefense(host, api);

    // Trigger a success so the 1100ms round transition timer is pending, and initial 650ms audio timer may also be pending
    const findBtn = (token: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === token)!;
    findBtn('b').click();
    findBtn('ā').click();

    const targetCallsBeforeDestroy = (api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length;
    const clearCallsBeforeDestroy = (api.stage3d.clearBattleActors as ReturnType<typeof vi.fn>).mock.calls.length;

    handle.destroy();

    expect(api.asr.stop).toHaveBeenCalled();
    expect((api.stage3d.clearBattleActors as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(
      clearCallsBeforeDestroy
    );
    expect(host.children.length).toBe(0);

    // Advance timers: no stale playTarget, no round 2 spawnMonster, no onComplete
    const monsterCallsAfterDestroy = (api.stage3d.spawnMonster as ReturnType<typeof vi.fn>).mock.calls.length;
    vi.advanceTimersByTime(3000);
    expect((api.audio.playTarget as ReturnType<typeof vi.fn>).mock.calls.length).toBe(targetCallsBeforeDestroy);
    expect((api.stage3d.spawnMonster as ReturnType<typeof vi.fn>).mock.calls.length).toBe(monsterCallsAfterDestroy);
    expect(api.onComplete).not.toHaveBeenCalled();

    // Keydown listener must be detached
    const tapCallsAfterDestroy = (api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.length;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    expect((api.audio.playSfx as ReturnType<typeof vi.fn>).mock.calls.length).toBe(tapCallsAfterDestroy);
  });

  it('allows deselecting the same card while still fusing two distinct identical-token cards (木 + 木 = 林)', () => {
    const host = document.createElement('div');
    const level = makeTestLevel();
    level.subject = 'hanzi';
    level.items = [
      {
        id: 'hz2-lin',
        kind: 'fusion',
        promptText: '合出“林”字',
        promptAudioId: 'guide_fusion_hanzi',
        targetAudioId: 'phonics_hz_lin',
        targetValue: '林',
        distractors: ['日', '氵'],
        fusion: { left: '木', right: '木', result: '林', meaning: '树林', illustrationId: 'tree' },
        illustrationId: 'tree',
      },
    ];
    const { api } = makeMockApi({ level, save: { ...defaultQuestSave(), ageBand: 'senior' } });
    const handle = mountGardenDefense(host, api);

    const woodBtns = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed="木"]'));
    expect(woodBtns.length).toBe(2);

    // Click same card twice -> selects then deselects
    woodBtns[0].click();
    expect(woodBtns[0].classList.contains('is-selected')).toBe(true);
    woodBtns[0].click();
    expect(woodBtns[0].classList.contains('is-selected')).toBe(false);
    expect(api.stage3d.spawnPlant).not.toHaveBeenCalled();

    // Click two distinct 木 cards -> fuses 林 and spawns 'splash' plant for hanzi
    woodBtns[0].click();
    woodBtns[1].click();
    expect(api.stage3d.spawnPlant).toHaveBeenCalledWith(1, 0, 'splash');
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');

    handle.destroy();
  });

  it('supports ASR voice boost and repeat/exit controls', async () => {
    const host = document.createElement('div');
    const asr = {
      isAvailable: vi.fn().mockResolvedValue(true),
      listenForCandidates: vi.fn().mockResolvedValue({ index: 0, transcript: '八' }),
      stop: vi.fn(),
    } as unknown as VoiceAsrBridge;
    const { api } = makeMockApi({ asr });
    const handle = mountGardenDefense(host, api);

    // Flush isAvailable microtask
    await vi.advanceTimersByTimeAsync(0);
    const asrBtn = host.querySelector<HTMLButtonElement>('[data-asr]')!;
    expect(asrBtn.style.display).toBe('inline-flex');

    host.querySelector<HTMLButtonElement>('[data-repeat]')!.click();
    expect(api.audio.playTarget).toHaveBeenCalledWith('phonics_py_ba1', 'bā', expect.any(Number));

    asrBtn.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.asr.listenForCandidates).toHaveBeenCalledWith(['bā']);
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');

    host.querySelector<HTMLButtonElement>('[data-exit]')!.click();
    expect(api.onExit).toHaveBeenCalledTimes(1);

    handle.destroy();
  });

  it('ignores stale ASR resolution from round 0 after round 1 starts', async () => {
    const host = document.createElement('div');
    const asr0: { resolve?: (hit: { index: number; transcript: string } | null) => void } = {};
    const asr = {
      isAvailable: vi.fn().mockResolvedValue(true),
      listenForCandidates: vi.fn(
        () =>
          new Promise<{ index: number; transcript: string } | null>((resolve) => {
            asr0.resolve = resolve;
          })
      ),
      stop: vi.fn(),
    } as unknown as VoiceAsrBridge;
    const { api } = makeMockApi({ asr });
    const handle = mountGardenDefense(host, api);

    await vi.advanceTimersByTimeAsync(0);
    const asrBtn = host.querySelector<HTMLButtonElement>('[data-asr]')!;
    asrBtn.click();
    expect(api.asr.listenForCandidates).toHaveBeenCalledWith(['bā']);
    expect(asrBtn.textContent).toBe('🎤 请大声读出答案…');

    // Complete round 0 via card clicks before ASR resolves
    const findBtn = (token: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === token)!;
    findBtn('b').click();
    findBtn('ā').click();
    expect(api.asr.stop).toHaveBeenCalledTimes(1);
    expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);

    // Advance into round 1
    vi.advanceTimersByTime(1150);
    expect(host.querySelector('[data-progress]')?.textContent).toBe('2 / 2');
    expect(asrBtn.textContent).toBe('🎤 我来大声念出来');

    // Now stale round-0 ASR resolves with a hit
    asr0.resolve?.({ index: 0, transcript: '八' });
    await vi.advanceTimersByTimeAsync(0);
    vi.advanceTimersByTime(1200);

    expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);
    expect(api.onComplete).not.toHaveBeenCalled();
    expect(loadQuestSave().speakCountToday.count).toBe(0);

    handle.destroy();
  });

  it('records speak count via recordSpeakOnce when valid ASR hit occurs', async () => {
    const host = document.createElement('div');
    const asr = {
      isAvailable: vi.fn().mockResolvedValue(true),
      listenForCandidates: vi.fn().mockResolvedValue({ index: 0, transcript: '八' }),
      stop: vi.fn(),
    } as unknown as VoiceAsrBridge;
    const { api } = makeMockApi({ asr });
    const handle = mountGardenDefense(host, api);

    await vi.advanceTimersByTimeAsync(0);
    expect(loadQuestSave().speakCountToday.count).toBe(0);

    const asrBtn = host.querySelector<HTMLButtonElement>('[data-asr]')!;
    asrBtn.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(loadQuestSave().speakCountToday.count).toBe(1);
    expect(asrBtn.textContent).toBe('🎤 我来大声念出来');
    expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);

    handle.destroy();
  });

  it('supports drag-fusion between two seed cards even when a third card was pre-selected', () => {
    const host = document.createElement('div');
    const { api } = makeMockApi();
    const handle = mountGardenDefense(host, api);

    const findBtn = (token: string) =>
      Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === token)!;

    const pBtn = findBtn('p');
    const bBtn = findBtn('b');
    const aBtn = findBtn('ā');

    // Pre-tap a third distractor card C
    pBtn.click();
    expect(pBtn.classList.contains('is-selected')).toBe(true);

    const origElementFromPoint = document.elementFromPoint;
    document.elementFromPoint = vi.fn(() => aBtn);
    try {
      // Cancelled drag should clear dragSourceBtn before subsequent pointerup
      bBtn.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new Event('pointercancel'));
      window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 120, clientY: 240 }));
      expect(api.stage3d.spawnPlant).not.toHaveBeenCalled();

      // Drag A ('b') -> B ('ā')
      bBtn.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 120, clientY: 240 }));

      expect(api.audio.playSfx).toHaveBeenCalledWith('merge');
      expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);
      expect(pBtn.classList.contains('is-selected')).toBe(false);
    } finally {
      document.elementFromPoint = origElementFromPoint;
    }

    handle.destroy();
  });

  it('ignores superseded ASR resolution from an earlier click in the same round', async () => {
    const host = document.createElement('div');
    const resolvers: Array<(hit: { index: number; transcript: string } | null) => void> = [];
    const asr = {
      isAvailable: vi.fn().mockResolvedValue(true),
      listenForCandidates: vi.fn(
        () =>
          new Promise<{ index: number; transcript: string } | null>((resolve) => {
            resolvers.push(resolve);
          })
      ),
      stop: vi.fn(),
    } as unknown as VoiceAsrBridge;
    const { api } = makeMockApi({ asr });
    const handle = mountGardenDefense(host, api);

    await vi.advanceTimersByTimeAsync(0);
    const asrBtn = host.querySelector<HTMLButtonElement>('[data-asr]')!;

    // Two ASR clicks in the same round -> session 1 is superseded by session 2
    asrBtn.click();
    asrBtn.click();
    expect(resolvers).toHaveLength(2);

    // Stale session 1 resolves first -> must NOT complete round or reset button text while session 2 is active
    resolvers[0]({ index: 0, transcript: '八' });
    await vi.advanceTimersByTimeAsync(0);
    expect(api.stage3d.spawnPlant).not.toHaveBeenCalled();
    expect(loadQuestSave().speakCountToday.count).toBe(0);
    expect(asrBtn.textContent).toBe('🎤 请大声读出答案…');

    // Active session 2 resolves -> succeeds cleanly
    resolvers[1]({ index: 0, transcript: '八' });
    await vi.advanceTimersByTimeAsync(0);
    expect(api.stage3d.spawnPlant).toHaveBeenCalledTimes(1);
    expect(loadQuestSave().speakCountToday.count).toBe(1);

    handle.destroy();
  });

  it('mounts animated GestureCoachBadge and automatically starts non-blocking ASR listening after round prompt when available', async () => {
    const host = document.createElement('div');
    const asr = {
      isAvailable: vi.fn().mockResolvedValue(true),
      listenForCandidates: vi.fn().mockResolvedValue({ index: 0, transcript: '八' }),
      stop: vi.fn(),
    } as unknown as VoiceAsrBridge;
    const { api } = makeMockApi({ asr });
    const handle = mountGardenDefense(host, api);

    const coach = host.querySelector('[data-gesture-coach]');
    expect(coach).not.toBeNull();
    expect(coach?.getAttribute('data-coach-mode')).toBe('fusion');

    // Flush isAvailable() and advance past 1600ms prompt delay -> auto-listening starts without mouse click
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1650);
    expect(api.asr.listenForCandidates).toHaveBeenCalledWith(['bā']);
    expect(api.audio.playSfx).toHaveBeenCalledWith('merge');

    handle.destroy();
    expect(host.querySelector('[data-gesture-coach]')).toBeNull();
  });

  it('speaks token phonetics on pick and triggers slide-track collision + sequenced audio BEFORE starting ASR', async () => {
    const host = document.createElement('div');
    let seqDone: (() => void) | undefined;
    const playSequence = vi.fn((_clips, onDone?: () => void) => {
      seqDone = onDone;
      return () => {};
    });
    const asr = {
      isAvailable: vi.fn().mockResolvedValue(true),
      listenForCandidates: vi.fn().mockResolvedValue(null),
      stop: vi.fn(),
    } as unknown as VoiceAsrBridge;
    const { api } = makeMockApi({ asr });
    (api.audio as unknown as { playSequence: typeof playSequence }).playSequence = playSequence;

    const handle = mountGardenDefense(host, api);
    await vi.advanceTimersByTimeAsync(0);

    // Must wait until playSequence finishes before activating ASR mic (no speaker bleed!)
    expect(playSequence).toHaveBeenCalledTimes(1);
    expect(api.asr.listenForCandidates).not.toHaveBeenCalled();

    seqDone?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.asr.listenForCandidates).toHaveBeenCalledWith(['bā']);

    // Picking 'b' speaks its consonant burst phoneme immediately
    const bBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === 'b')!;
    bBtn.click();
    expect(api.audio.playTarget).toHaveBeenCalledWith('phonics_py_init_b', 'b', expect.any(Number));
    expect(host.querySelector('[data-fuse-left]')?.textContent).toBe('b');

    // Completing fusion triggers .is-sliding slide-collision track and chained phonetic audio
    const aBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-seed]')).find((b) => b.dataset.seed === 'ā')!;
    aBtn.click();
    expect(host.querySelector('[data-fusion-slot]')?.classList.contains('is-sliding')).toBe(true);
    expect(playSequence).toHaveBeenCalledTimes(2);

    handle.destroy();
  });
});
