import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioDirector } from '../audio/AudioDirector';
import { defaultQuestSave, loadQuestSave } from '../core/SaveStore';
import { SceneManager } from '../core/SceneManager';
import { cartoonArt, openExitConfirm, openParentPanel, openStickerAlbum, showWinCelebration } from './CandyKit';
import { mountGestureCoach } from './GestureCoachBadge';
import { mountLevelGrid } from './LevelGridScreen';
import { mountLobby } from './LobbyScreen';

describe('LobbyScreen & LevelGridScreen', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches subject tabs and renders crisp custom SVG illustrations', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const onEnterSubject = vi.fn();
    const onSubjectChange = vi.fn();
    const handle = mountLobby(host, {
      save: defaultQuestSave(),
      audio,
      gestureState: 'loading',
      onToggleGesture: vi.fn(),
      onToggleSound: vi.fn(),
      onOpenAlbum: vi.fn(),
      onOpenParent: vi.fn(),
      onSubjectChange,
      onEnterSubject,
      onStartLevel: vi.fn(),
    });

    expect(host.querySelector('[data-gesture]')?.textContent).toContain('⌛ 手势开启中…');

    const hanziTab = host.querySelector<HTMLButtonElement>('[data-subject="hanzi"]')!;
    hanziTab.click();
    expect(hanziTab.classList.contains('is-active')).toBe(true);
    expect(onSubjectChange).toHaveBeenCalledWith('hanzi');
    // Middle ageBand now includes 4 hanzi levels (hz-j1, hz-1, hz-1b, hz-m2), Lobby displays top 3 cards
    expect(host.querySelectorAll('.candy-card').length).toBe(3);

    const englishTab = host.querySelector<HTMLButtonElement>('[data-subject="english"]')!;
    englishTab.click();
    expect(englishTab.classList.contains('is-active')).toBe(true);
    expect(onSubjectChange).toHaveBeenCalledWith('english');
    const cards = host.querySelectorAll('.candy-card');
    expect(cards.length).toBeGreaterThanOrEqual(2);
    const svgs = host.querySelectorAll('.candy-art-box svg');
    expect(svgs.length).toBe(cards.length);

    host.querySelector<HTMLButtonElement>('[data-more]')?.click();
    expect(onEnterSubject).toHaveBeenCalledWith('english');

    handle.destroy();
    audio.destroy();
  });

  it('locks higher levels by default and unlocks when unlockAllLevels=true', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const save = defaultQuestSave();
    const onBack = vi.fn();
    const onSelectLevel = vi.fn();

    const h1 = mountLevelGrid(host, {
      subject: 'pinyin',
      save,
      audio,
      onBack,
      onSelectLevel,
    });
    const unlockedBtns = host.querySelectorAll<HTMLButtonElement>('.level-btn:not([disabled])');
    expect(unlockedBtns.length).toBe(1);
    unlockedBtns[0].click();
    expect(onSelectLevel).toHaveBeenCalledTimes(1);
    host.querySelector<HTMLButtonElement>('[data-back]')?.click();
    expect(onBack).toHaveBeenCalledTimes(1);
    h1.destroy();

    save.unlockAllLevels = true;
    const h2 = mountLevelGrid(host, {
      subject: 'pinyin',
      save,
      audio,
      onBack,
      onSelectLevel,
    });
    expect(host.querySelectorAll('.level-btn:not([disabled])').length).toBeGreaterThan(1);
    h2.destroy();
    audio.destroy();
  });

  it('verifies parent math gate unlocks settings and persists ageBand and unlockAllLevels', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const save = defaultQuestSave();
    const onSaveChanged = vi.fn();

    openParentPanel(host, save, audio, onSaveChanged);

    // Parse math prompt "a + b = ?"
    const promptText = host.querySelector('[data-math-prompt]')?.textContent ?? '';
    const match = promptText.match(/(\d+)\s*\+\s*(\d+)/);
    expect(match).not.toBeNull();
    const expected = Number(match![1]) + Number(match![2]);

    // Wrong answer should close modal without unlocking settings
    const wrongBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-ans]')).find(
      (b) => Number(b.dataset.ans) !== expected
    )!;
    wrongBtn.click();
    expect(host.querySelector('.quest-modal-backdrop')).toBeNull();

    // Re-open and answer correctly
    openParentPanel(host, save, audio, onSaveChanged);
    const promptText2 = host.querySelector('[data-math-prompt]')?.textContent ?? '';
    const match2 = promptText2.match(/(\d+)\s*\+\s*(\d+)/)!;
    const expected2 = Number(match2[1]) + Number(match2[2]);
    const rightBtn = host.querySelector<HTMLButtonElement>(`[data-ans="${expected2}"]`)!;
    rightBtn.click();

    // Settings controls are now visible
    const ageSelect = host.querySelector<HTMLSelectElement>('[data-age]')!;
    const unlockCheckbox = host.querySelector<HTMLInputElement>('[data-unlock]')!;
    expect(ageSelect).toBeTruthy();
    expect(unlockCheckbox).toBeTruthy();

    ageSelect.value = 'junior';
    host.querySelector<HTMLButtonElement>('[data-done]')!.click();
    expect(loadQuestSave().ageBand).toBe('junior');

    // Re-open and persist senior + unlockAllLevels
    openParentPanel(host, loadQuestSave(), audio, onSaveChanged);
    const pSenior = host.querySelector('[data-math-prompt]')?.textContent ?? '';
    const mSenior = pSenior.match(/(\d+)\s*\+\s*(\d+)/)!;
    host.querySelector<HTMLButtonElement>(`[data-ans="${Number(mSenior[1]) + Number(mSenior[2])}"]`)!.click();
    host.querySelector<HTMLSelectElement>('[data-age]')!.value = 'senior';
    host.querySelector<HTMLInputElement>('[data-unlock]')!.checked = true;
    host.querySelector<HTMLButtonElement>('[data-done]')!.click();

    expect(onSaveChanged).toHaveBeenCalledTimes(2);
    const persisted = loadQuestSave();
    expect(persisted.ageBand).toBe('senior');
    expect(persisted.unlockAllLevels).toBe(true);
    expect(host.querySelector('.quest-modal-backdrop')).toBeNull();
    audio.destroy();
  });

  it('opens sticker album and win celebration modals cleanly', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const voiceSpy = vi.spyOn(audio, 'playVoice').mockImplementation(() => {});
    const save = defaultQuestSave();
    save.stickers = ['sticker_pea_hero'];
    save.dewDrops = 15;

    openStickerAlbum(host, save, audio);
    openStickerAlbum(host, save, audio);
    expect(host.querySelectorAll('.quest-modal-backdrop').length).toBe(1);
    expect(host.textContent).toContain('贴纸图鉴（1/');
    host.querySelector<HTMLButtonElement>('[data-close]')?.click();
    expect(host.querySelector('.quest-modal-backdrop')).toBeNull();

    const onReplay = vi.fn();
    const onHome = vi.fn();
    showWinCelebration(host, {
      title: '通关啦',
      stickerId: 'sticker_pea_hero',
      audio,
      onReplay,
      onHome,
    });
    showWinCelebration(host, {
      title: '通关啦',
      stickerId: 'sticker_pea_hero',
      audio,
      onReplay,
      onHome,
    });
    expect(host.querySelectorAll('.quest-modal-backdrop').length).toBe(1);
    expect(voiceSpy).toHaveBeenCalledWith('yay', '哇！你太棒啦！');
    expect(host.textContent).toContain('豌豆小卫士');
    host.querySelector<HTMLButtonElement>('[data-replay]')?.click();
    expect(onReplay).toHaveBeenCalledTimes(1);
    expect(host.querySelector('.quest-modal-backdrop')).toBeNull();

    audio.destroy();
  });

  it('renders Q-version SVG illustrations for pig and Chinese animal/fruit aliases instead of star fallback', () => {
    const starSvg = cartoonArt('star');
    expect(cartoonArt('pig')).not.toBe(starSvg);
    expect(cartoonArt('小猪')).toBe(cartoonArt('pig'));
    expect(cartoonArt('小猫')).toBe(cartoonArt('cat'));

    for (const label of ['小猫', '小狗', '小鸭', '青蛙', '小兔', '小鱼', '小熊', '小猪', '苹果', '香蕉']) {
      expect(cartoonArt(label), `expected real artwork for ${label}`).not.toBe(starSvg);
    }
  });

  it('SceneManager destroys previous scene before mounting next scene', () => {
    const mgr = new SceneManager();
    const destroy1 = vi.fn();
    const destroy2 = vi.fn();

    mgr.mount(() => ({ destroy: destroy1 }));
    expect(destroy1).not.toHaveBeenCalled();

    mgr.mount(() => ({ destroy: destroy2 }));
    expect(destroy1).toHaveBeenCalledTimes(1);
    expect(destroy2).not.toHaveBeenCalled();

    mgr.destroy();
    expect(destroy2).toHaveBeenCalledTimes(1);
  });

  it('renders Lobby exit button, triggers exit confirmation modal, and speaks on gesture-hover', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const playVoiceSpy = vi.spyOn(audio, 'playVoice').mockImplementation(() => {});
    const onExitApp = vi.fn();

    const handle = mountLobby(host, {
      save: defaultQuestSave(),
      audio,
      gestureState: 'ready',
      onToggleGesture: vi.fn(),
      onToggleSound: vi.fn(),
      onOpenAlbum: vi.fn(),
      onOpenParent: vi.fn(),
      onExitApp,
      onSubjectChange: vi.fn(),
      onEnterSubject: vi.fn(),
      onStartLevel: vi.fn(),
    });

    const exitBtn = host.querySelector<HTMLButtonElement>('[data-exit-app]');
    expect(exitBtn).not.toBeNull();
    exitBtn!.click();
    expect(onExitApp).toHaveBeenCalledTimes(1);

    // Gesture-hover over a card button triggers voice readout
    const playBtn = host.querySelector<HTMLButtonElement>('[data-play]')!;
    playBtn.dispatchEvent(new CustomEvent('quest:gesture-hover', { bubbles: true }));
    expect(playVoiceSpy).toHaveBeenCalled();

    // Exit confirmation modal protects toddler from accidental exit
    const onConfirm = vi.fn();
    openExitConfirm(host, audio, onConfirm);
    expect(host.querySelector('.quest-modal-backdrop')).not.toBeNull();
    host.querySelector<HTMLButtonElement>('[data-keep-playing]')!.click();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(host.querySelector('.quest-modal-backdrop')).toBeNull();

    openExitConfirm(host, audio, onConfirm);
    host.querySelector<HTMLButtonElement>('[data-confirm-exit]')!.click();
    expect(onConfirm).toHaveBeenCalledTimes(1);

    handle.destroy();
    audio.destroy();
  });

  it('allows tuning gestureGain and triggering app exit from ParentPanel', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const save = defaultQuestSave();
    const onSaveChanged = vi.fn();
    const onExitApp = vi.fn();

    openParentPanel(host, save, audio, onSaveChanged, onExitApp);

    const promptText = host.querySelector('[data-math-prompt]')?.textContent ?? '';
    const match = promptText.match(/(\d+)\s*\+\s*(\d+)/)!;
    const expected = Number(match[1]) + Number(match[2]);
    host.querySelector<HTMLButtonElement>(`[data-ans="${expected}"]`)!.click();

    const gainSelect = host.querySelector<HTMLSelectElement>('[data-gain]')!;
    expect(gainSelect).toBeTruthy();
    gainSelect.value = '2.1';
    host.querySelector<HTMLButtonElement>('[data-done]')!.click();

    expect(loadQuestSave().gestureGain).toBe(2.1);

    // Re-open to test direct parent exit button
    openParentPanel(host, loadQuestSave(), audio, onSaveChanged, onExitApp);
    const p2 = host.querySelector('[data-math-prompt]')?.textContent ?? '';
    const m2 = p2.match(/(\d+)\s*\+\s*(\d+)/)!;
    host.querySelector<HTMLButtonElement>(`[data-ans="${Number(m2[1]) + Number(m2[2])}"]`)!.click();
    host.querySelector<HTMLButtonElement>('[data-parent-exit]')!.click();
    expect(onExitApp).toHaveBeenCalledTimes(1);

    audio.destroy();
  });

  it('activates whole candy cards for toddler gesture dwelling and renders new coach modes', () => {
    const host = document.createElement('div');
    const audio = new AudioDirector('./');
    const onStartLevel = vi.fn();
    const lobby = mountLobby(host, {
      save: defaultQuestSave(),
      audio,
      gestureState: 'ready',
      onToggleGesture: vi.fn(),
      onToggleSound: vi.fn(),
      onOpenAlbum: vi.fn(),
      onOpenParent: vi.fn(),
      onEnterSubject: vi.fn(),
      onStartLevel,
    });

    const firstCard = host.querySelector<HTMLElement>('.candy-card[data-gesture-target]')!;
    expect(firstCard).not.toBeNull();
    firstCard.click();
    expect(onStartLevel).toHaveBeenCalledTimes(1);

    const innerBtn = firstCard.querySelector<HTMLButtonElement>('[data-play]')!;
    innerBtn.click();
    expect(onStartLevel).toHaveBeenCalledTimes(2);

    const coachHost = document.createElement('div');
    const coach = mountGestureCoach(coachHost, 'whack');
    expect(coachHost.querySelector('[data-coach-mode="whack"]')).not.toBeNull();
    for (const mode of ['memory', 'shadow', 'bubble'] as const) {
      coach.setMode(mode);
      expect(coachHost.querySelector(`[data-coach-mode="${mode}"] svg`)).not.toBeNull();
    }

    coach.destroy();
    lobby.destroy();
    audio.destroy();
  });
});
