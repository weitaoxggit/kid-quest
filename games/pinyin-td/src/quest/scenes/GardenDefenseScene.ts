import { checkFusionMatch, getItemsForAge, resolveTokenAudioId, type CurriculumItem } from '../core/CurriculumRegistry';
import { AGE_PROFILES, recordSpeakOnce } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';
import { mountGestureCoach } from '../ui/GestureCoachBadge';

type MonsterHandle = ReturnType<SceneApi['stage3d']['spawnMonster']>;

/**
 * Build the shuffled seed-card token deck for a GardenDefenseScene round.
 * Keeps both fusion parts (even when identical, e.g. 木 + 木 = 林) and fills remaining slots with unique distractors.
 */
export function buildRoundDeck(item: CurriculumItem, age: 'junior' | 'middle' | 'senior'): string[] {
  const parts = item.fusion ? [item.fusion.left, item.fusion.right] : [item.targetValue];
  const maxLen = age === 'junior' ? 2 : age === 'middle' ? 3 : 4;
  const pool = [...parts];

  for (const distractor of item.distractors ?? []) {
    if (pool.length >= maxLen) break;
    if (!pool.includes(distractor)) {
      pool.push(distractor);
    }
  }

  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

/**
 * Mount the 3D Garden Defense mini-game ("Slide Fusion Defense"):
 * - Touching/hovering any card speaks its exact phoneme/radical/chunk immediately.
 * - Picking 2 matching parts triggers a slide-collision animation + sequential phonetic blend + 3D projectile.
 * - ASR starts strictly after the voice prompt finishes (`playSequence(..., onDone)`).
 */
export function mountGardenDefense(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('defense');
  api.stage3d.clearBattleActors();

  const ageProfile = AGE_PROFILES[api.save.ageBand] ?? AGE_PROFILES.middle;
  const items = getItemsForAge(api.level, api.save.ageBand);
  let roundIdx = 0;
  let mistakes = 0;
  let destroyed = false;
  let roundLocked = false;
  let selectedBtn: HTMLButtonElement | null = null;
  let dragSourceBtn: HTMLButtonElement | null = null;
  let activeMonster: MonsterHandle | null = null;
  let monsterLane = 2;
  let raf = 0;
  let asrSessionId = 0;
  let asrAvailable = false;
  let asrListening = false;
  let trayHoverBtn: HTMLButtonElement | null = null;
  let trayHoverSince = 0;
  let lastTokenSpokenAt = -Infinity;
  let cancelAudioSeq: (() => void) | null = null;
  const timers = new Set<number>();

  const schedule = (fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  };

  const playChain = (
    clips: Array<{ id: string; text?: string; pauseMs?: number; rate?: number }>,
    onDone?: () => void
  ) => {
    cancelAudioSeq?.();
    if (typeof api.audio.playSequence === 'function') {
      cancelAudioSeq = api.audio.playSequence(clips, () => {
        cancelAudioSeq = null;
        if (!destroyed) onDone?.();
      });
    } else {
      const first = clips[0];
      if (first) api.audio.playVoice(first.id, first.text);
      const last = clips[clips.length - 1];
      if (last && last !== first) {
        schedule(() => {
          api.audio.playTarget(last.id, last.text ?? '');
          onDone?.();
        }, 650);
      } else {
        onDone?.();
      }
    }
  };

  const speakToken = (token: string, item: CurriculumItem) => {
    const now = performance.now();
    if (now - lastTokenSpokenAt < 220) return;
    lastTokenSpokenAt = now;
    const aid = resolveTokenAudioId(token, item);
    if (aid) {
      api.audio.playTarget(aid, token, ageProfile.speechRate);
    }
  };

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-defense';
  wrap.innerHTML = `
    <div data-fx-layer style="position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2"></div>
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn quest-back-pill" data-exit aria-label="返回">← 返回</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🔊 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;position:relative;pointer-events:none" data-bubble-layer></div>
    <div style="padding:10px 24px 22px;display:flex;flex-direction:column;align-items:center;gap:12px">
      <div data-fusion-slot class="quest-slide-track" style="padding:10px 24px;border-radius:999px;background:rgba(255,253,247,0.95);border:4px solid #4a342a;box-shadow:0 6px 0 #dfd6c3;font-size:22px;font-weight:700;display:flex;align-items:center;gap:10px">
        <span data-fuse-left class="qst-slot">?</span>
        <span>+</span>
        <span data-fuse-right class="qst-slot">?</span>
        <span>＝</span>
        <span data-fuse-result class="qst-result">?</span>
      </div>
      <div data-tray style="display:flex;gap:18px;flex-wrap:wrap;justify-content:center;position:relative"></div>
      <button type="button" class="quest-pill-badge quest-asr-pill" data-asr style="display:none">🎤 我来大声念出来</button>
    </div>
  `;
  host.appendChild(wrap);

  const fxLayer = wrap.querySelector<HTMLElement>('[data-fx-layer]')!;
  const promptEl = wrap.querySelector<HTMLElement>('[data-prompt]')!;
  const progressEl = wrap.querySelector<HTMLElement>('[data-progress]')!;
  const slotEl = wrap.querySelector<HTMLElement>('[data-fusion-slot]')!;
  const trayEl = wrap.querySelector<HTMLElement>('[data-tray]')!;
  const bubbleLayer = wrap.querySelector<HTMLElement>('[data-bubble-layer]')!;
  const asrBtn = wrap.querySelector<HTMLButtonElement>('[data-asr]')!;

  const updateFusionTrack = (leftText: string, rightText: string, resultText: string, sliding = false) => {
    slotEl.classList.toggle('is-sliding', sliding);
    const leftSpan = document.createElement('span');
    leftSpan.dataset.fuseLeft = '';
    leftSpan.className = `qst-slot ${leftText !== '?' ? 'is-filled' : ''}`;
    leftSpan.textContent = leftText;

    const plus = document.createElement('span');
    plus.textContent = sliding ? '🛷➜' : '+';

    const rightSpan = document.createElement('span');
    rightSpan.dataset.fuseRight = '';
    rightSpan.className = `qst-slot ${rightText !== '?' ? 'is-filled' : ''}`;
    rightSpan.textContent = rightText;

    const eq = document.createElement('span');
    eq.textContent = '＝';

    const resSpan = document.createElement('span');
    resSpan.dataset.fuseResult = '';
    resSpan.className = `qst-result ${sliding ? 'is-boom' : ''}`;
    resSpan.textContent = resultText;

    slotEl.replaceChildren(leftSpan, plus, rightSpan, eq, resSpan);
  };

  const coach = mountGestureCoach(wrap, 'fusion', {
    onIdle: () => {
      const item = items[roundIdx];
      if (item && !roundLocked) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    },
  });

  void api.asr.isAvailable().then((ok) => {
    asrAvailable = ok;
    if (!destroyed && ok) asrBtn.style.display = 'inline-flex';
  });

  let lastAt = performance.now();
  const advanceMonster = (now: number) => {
    if (destroyed) return;
    const dt = Math.min(0.08, Math.max(0, (now - lastAt) / 1000));
    lastAt = now;
    raf = requestAnimationFrame(advanceMonster);
    if (activeMonster && !roundLocked) {
      activeMonster.group.position.x = Math.max(-0.5, activeMonster.group.position.x - dt * 0.44);
    }
  };
  raf = requestAnimationFrame(advanceMonster);

  const syncSeedCardStyles = (item: CurriculumItem) => {
    const showHint = mistakes >= (api.save.ageBand === 'junior' ? 1 : 2);
    trayEl.querySelectorAll<HTMLButtonElement>('[data-seed]').forEach((el) => {
      const token = el.dataset.seed ?? '';
      const isHint = showHint && (item.fusion ? token === item.fusion.left || token === item.fusion.right : token === item.targetValue);
      const isSelected = el === selectedBtn;
      const isTrayHover = el === trayHoverBtn;

      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-hint', isHint);
      el.classList.toggle('is-gesture-hover', isTrayHover);

      if (isSelected) {
        el.style.borderColor = '#62c952';
        el.style.boxShadow = '0 0 0 5px rgba(98,201,82,0.38), 0 8px 0 #dfd6c3';
      } else if (isHint) {
        el.style.borderColor = '#ffb938';
        el.style.boxShadow = '0 0 0 5px rgba(255,185,56,0.45), 0 8px 0 #dfd6c3';
      } else {
        el.style.borderColor = '#f0e8d6';
        el.style.boxShadow = '';
      }
    });
  };

  const launchBubbleProjectile = (plantCol: number) => {
    if (!activeMonster) return;
    const plantCoords = api.stage3d.getDefenseGridCoords(monsterLane, plantCol);
    const start = api.stage3d.projectToScreen({ x: plantCoords.x, y: plantCoords.y + 0.9, z: plantCoords.z });
    const mPos = activeMonster.group.position;
    const end = api.stage3d.projectToScreen({ x: mPos.x, y: mPos.y + 0.8, z: mPos.z });

    const bubble = document.createElement('div');
    bubble.dataset.projectile = 'sun-bubble';
    const isSplash = api.level.subject === 'hanzi';
    const gradient = isSplash
      ? 'radial-gradient(circle at 32% 32%, #ffffff 0%, #7fe1ff 45%, #37aee8 100%)'
      : 'radial-gradient(circle at 32% 32%, #fffef0 0%, #ffe066 45%, #69ce57 100%)';
    bubble.style.cssText = [
      'position:absolute',
      `left:${Math.round(start.x - 16)}px`,
      `top:${Math.round(start.y - 16)}px`,
      'width:36px',
      'height:36px',
      'border-radius:50%',
      `background:${gradient}`,
      'border:2.5px solid #fffdf7',
      'box-shadow:0 0 18px rgba(255,212,76,0.9)',
      'pointer-events:none',
      'transform:translate(0px, 0px) scale(0.85)',
      'opacity:1',
      'transition:transform 0.42s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.42s ease',
    ].join(';');
    fxLayer.appendChild(bubble);

    const dx = Math.round(end.x - start.x);
    const dy = Math.round(end.y - start.y);
    requestAnimationFrame(() => {
      if (destroyed) return;
      bubble.style.transform = `translate(${dx}px, ${dy}px) scale(1.25)`;
      bubble.style.opacity = '0.2';
    });

    schedule(() => bubble.remove(), 450);
  };

  const handleSuccess = (item: CurriculumItem) => {
    if (destroyed || roundLocked) return;
    roundLocked = true;
    selectedBtn = null;
    trayHoverBtn = null;
    asrListening = false;
    api.asr.stop();
    asrBtn.classList.remove('is-listening');
    asrBtn.textContent = '🎤 我来大声念出来';
    coach.notifyActivity();

    api.audio.playSfx('merge');
    api.stage3d.setDoudouMood('happy', 1.4);

    const variant = api.level.subject === 'hanzi' ? 'splash' : api.level.subject === 'english' ? 'cat' : 'pea';
    const plantCol = Math.min(3, roundIdx);
    const plant = api.stage3d.spawnPlant(monsterLane, plantCol, variant);
    plant.firePulse();
    launchBubbleProjectile(plantCol);
    activeMonster?.hitReaction();

    if (item.fusion) {
      updateFusionTrack(item.fusion.left, item.fusion.right, item.fusion.result, true);
      const clips = [];
      const lId = resolveTokenAudioId(item.fusion.left, item);
      const rId = resolveTokenAudioId(item.fusion.right, item);
      if (lId) clips.push({ id: lId, text: item.fusion.left, rate: 1.12, pauseMs: 90 });
      if (rId) clips.push({ id: rId, text: item.fusion.right, rate: 0.92, pauseMs: 110 });
      clips.push({ id: item.targetAudioId, text: item.targetValue, rate: ageProfile.speechRate, pauseMs: 0 });
      playChain(clips);
    } else {
      updateFusionTrack(item.targetValue, '✨', item.targetValue, true);
      api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
    }

    roundIdx += 1;
    schedule(renderRound, 1100);
  };

  const handlePick = (btn: HTMLButtonElement, item: CurriculumItem) => {
    if (destroyed || roundLocked) return;
    coach.notifyActivity();
    const token = btn.dataset.seed ?? '';
    api.audio.playSfx('tap');

    if (!item.fusion) {
      speakToken(token, item);
      if (token === item.targetValue) {
        handleSuccess(item);
      } else {
        mistakes += 1;
        api.audio.playSfx('bounce');
        api.audio.playVoice('oops', '再试一次哦');
        syncSeedCardStyles(item);
      }
      return;
    }

    if (!selectedBtn) {
      selectedBtn = btn;
      speakToken(token, item);
      updateFusionTrack(token, '?', item.fusion.result, false);
      syncSeedCardStyles(item);
      return;
    }

    if (selectedBtn === btn) {
      selectedBtn = null;
      updateFusionTrack('?', '?', item.fusion.result, false);
      syncSeedCardStyles(item);
      return;
    }

    const firstToken = selectedBtn.dataset.seed ?? '';
    if (checkFusionMatch(item.fusion, firstToken, token)) {
      handleSuccess(item);
    } else {
      speakToken(token, item);
      mistakes += 1;
      selectedBtn = null;
      api.audio.playSfx('bounce');
      api.audio.playVoice('oops', '再试一次哦');
      updateFusionTrack('?', '?', '唔？换两张试试', false);
      syncSeedCardStyles(item);
    }
  };

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      cancelAnimationFrame(raf);
      cancelAudioSeq?.();
      if (activeMonster) {
        api.stage3d.removeMonster(activeMonster);
        activeMonster = null;
      }
      api.stage3d.setDoudouMood('celebrate', 2.5);
      api.onComplete(3, api.level.rewardSticker);
      return;
    }

    roundLocked = false;
    mistakes = 0;
    selectedBtn = null;
    dragSourceBtn = null;
    trayHoverBtn = null;
    asrListening = false;
    asrSessionId += 1;
    asrBtn.classList.remove('is-listening');
    asrBtn.textContent = '🎤 我来大声念出来';
    coach.notifyActivity();

    const item = items[roundIdx]!;
    monsterLane = (roundIdx * 2 + 1) % 5;
    if (activeMonster) {
      api.stage3d.removeMonster(activeMonster);
    }
    activeMonster = api.stage3d.spawnMonster(monsterLane, roundIdx % 2 === 0 ? 'melon' : 'bucket');

    promptEl.textContent = item.promptText;
    progressEl.textContent = `${roundIdx + 1} / ${items.length}`;

    if (item.fusion) {
      updateFusionTrack('?', '?', item.fusion.result, false);
    } else {
      updateFusionTrack(item.targetValue, '🎯', item.targetValue, false);
    }

    const activeIdx = roundIdx;
    playChain(
      [
        { id: item.promptAudioId, text: item.promptText, rate: ageProfile.speechRate, pauseMs: 140 },
        { id: item.targetAudioId, text: item.targetValue, rate: ageProfile.speechRate, pauseMs: 120 },
      ],
      () => {
        if (asrAvailable && !destroyed && !roundLocked && !asrListening && roundIdx === activeIdx) {
          void startAsrListen(activeIdx, item);
        }
      }
    );

    bubbleLayer.innerHTML = `<div style="position:absolute;right:14%;top:22%;background:#fffdf7;border:4px solid #4a342a;border-radius:26px;padding:12px 20px;box-shadow:0 7px 0 #dfd6c3;display:flex;align-items:center;gap:12px">
      <div style="transform:scale(0.7);margin:-16px">${cartoonArt(item.illustrationId)}</div>
      <span style="font-size:26px;font-weight:700"></span>
    </div>`;
    const bubbleLabel = bubbleLayer.querySelector<HTMLSpanElement>('span');
    if (bubbleLabel) {
      bubbleLabel.textContent = item.fusion?.meaning ?? item.targetValue;
    }

    const deck = buildRoundDeck(item, api.save.ageBand);
    trayEl.innerHTML = '';
    deck.forEach((token, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'candy-card';
      btn.dataset.seed = token;
      btn.style.cssText = 'width:152px;padding:22px 14px;cursor:pointer';
      btn.setAttribute('aria-label', `种子卡 ${idx + 1}: ${token}`);

      const span = document.createElement('span');
      span.style.cssText = 'font-size:44px;font-weight:700';
      span.textContent = token;
      btn.appendChild(span);

      btn.addEventListener('pointerenter', () => {
        if (!destroyed && !roundLocked) speakToken(token, item);
      });
      btn.addEventListener('click', () => handlePick(btn, item));
      btn.addEventListener('pointerdown', () => {
        dragSourceBtn = btn;
      });
      trayEl.appendChild(btn);
    });
  };

  // 场景内无全局鼠标光标时，直接支持手指移动到下方卡槽停留/捏合选择（绝不误触顶部退出键）
  const trayButtons = () => Array.from(trayEl.querySelectorAll<HTMLButtonElement>('[data-seed]'));
  const unsubPointerMove = api.input.on('pointerMove', (pt) => {
    if (destroyed || roundLocked) return;
    const item = items[roundIdx];
    if (!item) return;
    const rect = trayEl.getBoundingClientRect();
    if (rect.width <= 0 || pt.y < rect.top - 50) {
      if (trayHoverBtn) {
        trayHoverBtn = null;
        syncSeedCardStyles(item);
      }
      return;
    }
    let nearest: HTMLButtonElement | null = null;
    let bestD = 96;
    for (const btn of trayButtons()) {
      const r = btn.getBoundingClientRect();
      if (r.width <= 0) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const d = Math.hypot(pt.x - cx, pt.y - cy) - r.width * 0.35;
      if (d < bestD) {
        bestD = d;
        nearest = btn;
      }
    }
    const now = performance.now();
    if (nearest !== trayHoverBtn) {
      trayHoverBtn = nearest;
      trayHoverSince = now;
      syncSeedCardStyles(item);
      if (nearest) speakToken(nearest.dataset.seed ?? '', item);
    } else if (nearest && now - trayHoverSince >= ageProfile.zoneHoldMs + 140) {
      trayHoverSince = now + 1000;
      handlePick(nearest, item);
    }
  });

  const unsubPinch = api.input.on('pinchStart', () => {
    if (destroyed || roundLocked || !trayHoverBtn) return;
    const item = items[roundIdx];
    if (item) handlePick(trayHoverBtn, item);
  });

  const onPointerUp = (e: PointerEvent) => {
    const source = dragSourceBtn;
    dragSourceBtn = null;
    if (!source || destroyed || roundLocked) return;
    const item = items[roundIdx];
    if (!item || typeof document.elementFromPoint !== 'function') return;
    const dropSeed = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('[data-seed]');
    if (!dropSeed || dropSeed === source) return;
    if (selectedBtn && selectedBtn !== source && selectedBtn !== dropSeed) {
      selectedBtn = null;
    }
    if (selectedBtn !== source) {
      handlePick(source, item);
    }
    if (!roundLocked) {
      handlePick(dropSeed, item);
    }
  };
  const onPointerCancel = () => {
    dragSourceBtn = null;
  };
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerCancel);

  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || roundLocked) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key >= '1' && e.key <= '4') {
      const idx = Number(e.key) - 1;
      const btn = trayEl.querySelectorAll<HTMLButtonElement>('[data-seed]')[idx];
      if (btn) {
        e.preventDefault();
        btn.click();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const startAsrListen = async (activeRound: number, item: CurriculumItem) => {
    if (destroyed || roundLocked) return;
    const sessionId = ++asrSessionId;
    asrListening = true;
    asrBtn.classList.add('is-listening');
    asrBtn.textContent = '🎤 请大声读出答案…';
    try {
      const hit = await api.asr.listenForCandidates([item.targetValue]);
      if (
        destroyed ||
        roundLocked ||
        sessionId !== asrSessionId ||
        roundIdx !== activeRound ||
        items[roundIdx] !== item
      ) {
        return;
      }
      if (hit) {
        recordSpeakOnce();
        handleSuccess(item);
      }
    } finally {
      if (!destroyed && sessionId === asrSessionId) {
        asrListening = false;
        asrBtn.classList.remove('is-listening');
        asrBtn.textContent = '🎤 我来大声念出来';
      }
    }
  };

  asrBtn.addEventListener('click', () => {
    if (destroyed || roundLocked) return;
    const item = items[roundIdx];
    if (!item) return;
    coach.notifyActivity();
    void startAsrListen(roundIdx, item);
  });

  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    if (destroyed) return;
    const item = items[roundIdx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue, ageProfile.speechRate);
  });

  wrap.querySelector('[data-exit]')?.addEventListener('click', () => {
    if (destroyed) return;
    api.audio.playSfx('tap');
    api.onExit();
  });

  renderRound();

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAudioSeq?.();
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      unsubPointerMove();
      unsubPinch();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      api.asr.stop();
      api.stage3d.clearBattleActors();
      coach.destroy();
      wrap.remove();
    },
  };
}
