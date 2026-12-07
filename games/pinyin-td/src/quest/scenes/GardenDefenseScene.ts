import { checkFusionMatch, getItemsForAge, type CurriculumItem } from '../core/CurriculumRegistry';
import { recordSpeakOnce } from '../core/SaveStore';
import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';
import { cartoonArt } from '../ui/CandyKit';

type MonsterHandle = ReturnType<SceneApi['stage3d']['spawnMonster']>;

/**
 * Build the shuffled seed-card token deck for a GardenDefenseScene round.
 * Keeps both fusion parts (even when identical, e.g. 木 + 木 = 林) and fills remaining slots with unique distractors.
 */
export function buildRoundDeck(item: CurriculumItem, age: 'middle' | 'senior'): string[] {
  const parts = item.fusion ? [item.fusion.left, item.fusion.right] : [item.targetValue];
  const maxLen = age === 'middle' ? 3 : 4;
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
 * Mount the 3D Garden Defense mini-game scene: fuse syllable/radical/CVC seed cards
 * (via click, hand pinch/dwell, drag, keyboard 1-4, or ASR) to grow plants and repel garden monsters.
 */
export function mountGardenDefense(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  api.stage3d.setMode('defense');
  api.stage3d.clearBattleActors();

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
  const timers = new Set<number>();

  const schedule = (fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!destroyed) fn();
    }, delayMs);
    timers.add(id);
    return id;
  };

  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer quest-defense';
  wrap.innerHTML = `
    <div data-fx-layer style="position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2"></div>
    <div class="scene-hud">
      <button type="button" class="quest-circle-btn" data-exit aria-label="返回">←</button>
      <button type="button" class="scene-prompt-pill" data-repeat>🔊 <span data-prompt></span></button>
      <div class="quest-pill-badge" data-progress>1 / ${items.length}</div>
    </div>
    <div style="flex:1;position:relative;pointer-events:none" data-bubble-layer></div>
    <div style="padding:12px 24px 24px;display:flex;flex-direction:column;align-items:center;gap:10px">
      <div data-fusion-slot style="padding:8px 22px;border-radius:999px;background:rgba(255,253,247,0.92);border:3px solid #4a342a;font-size:20px">
        选两张种子卡合体！
      </div>
      <div data-tray style="display:flex;gap:16px;flex-wrap:wrap;justify-content:center"></div>
      <button type="button" class="quest-pill-badge" data-asr style="display:none">🎤 我来大声念出来</button>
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

  void api.asr.isAvailable().then((ok) => {
    if (!destroyed && ok) asrBtn.style.display = 'inline-flex';
  });

  let lastAt = performance.now();
  const advanceMonster = (now: number) => {
    if (destroyed) return;
    const dt = Math.min(0.08, Math.max(0, (now - lastAt) / 1000));
    lastAt = now;
    raf = requestAnimationFrame(advanceMonster);
    if (activeMonster && !roundLocked) {
      activeMonster.group.position.x = Math.max(-0.5, activeMonster.group.position.x - dt * 0.48);
    }
  };
  raf = requestAnimationFrame(advanceMonster);

  const syncSeedCardStyles = (item: CurriculumItem) => {
    const showHint = mistakes >= 2;
    trayEl.querySelectorAll<HTMLButtonElement>('[data-seed]').forEach((el) => {
      const token = el.dataset.seed ?? '';
      const isHint = showHint && (item.fusion ? token === item.fusion.left || token === item.fusion.right : token === item.targetValue);
      const isSelected = el === selectedBtn;

      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-hint', isHint);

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
      'width:32px',
      'height:32px',
      'border-radius:50%',
      `background:${gradient}`,
      'border:2px solid #fffdf7',
      'box-shadow:0 0 16px rgba(255,212,76,0.85)',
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
      bubble.style.transform = `translate(${dx}px, ${dy}px) scale(1.2)`;
      bubble.style.opacity = '0.2';
    });

    schedule(() => {
      bubble.remove();
    }, 450);
  };

  const handleSuccess = (item: CurriculumItem) => {
    if (destroyed || roundLocked) return;
    roundLocked = true;
    selectedBtn = null;
    api.asr.stop();
    asrBtn.textContent = '🎤 我来大声念出来';

    api.audio.playSfx('merge');
    api.stage3d.setDoudouMood('happy', 1.4);

    const variant = api.level.subject === 'hanzi' ? 'splash' : api.level.subject === 'english' ? 'cat' : 'pea';
    const plantCol = Math.min(3, roundIdx);
    const plant = api.stage3d.spawnPlant(monsterLane, plantCol, variant);
    plant.firePulse();
    launchBubbleProjectile(plantCol);
    activeMonster?.hitReaction();

    slotEl.innerHTML = '';
    const okText = document.createElement('span');
    okText.textContent = '✨ 合体成功：';
    const okResult = document.createElement('b');
    okResult.textContent = `${item.fusion?.result ?? item.targetValue}`;
    slotEl.append(okText, okResult, document.createTextNode('！'));

    api.audio.playTarget(item.targetAudioId, item.targetValue);
    roundIdx += 1;
    schedule(renderRound, 1100);
  };

  const handlePick = (btn: HTMLButtonElement, item: CurriculumItem) => {
    if (destroyed || roundLocked) return;
    const token = btn.dataset.seed ?? '';
    api.audio.playSfx('tap');

    if (!item.fusion) {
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
      slotEl.innerHTML = '';
      const b = document.createElement('b');
      b.textContent = token;
      slotEl.append(document.createTextNode('已选 '), b, document.createTextNode(' + ？'));
      syncSeedCardStyles(item);
      return;
    }

    if (selectedBtn === btn) {
      selectedBtn = null;
      slotEl.textContent = '选两张种子卡合体！';
      syncSeedCardStyles(item);
      return;
    }

    const firstToken = selectedBtn.dataset.seed ?? '';
    if (checkFusionMatch(item.fusion, firstToken, token)) {
      handleSuccess(item);
    } else {
      mistakes += 1;
      selectedBtn = null;
      api.audio.playSfx('bounce');
      api.audio.playVoice('oops', '再试一次哦');
      slotEl.textContent = '唔？换两张试试看！';
      syncSeedCardStyles(item);
    }
  };

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      cancelAnimationFrame(raf);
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
    asrSessionId += 1;
    asrBtn.textContent = '🎤 我来大声念出来';

    const item = items[roundIdx];
    monsterLane = (roundIdx * 2 + 1) % 5;
    if (activeMonster) {
      api.stage3d.removeMonster(activeMonster);
    }
    activeMonster = api.stage3d.spawnMonster(monsterLane, roundIdx % 2 === 0 ? 'melon' : 'bucket');

    promptEl.textContent = item.promptText;
    progressEl.textContent = `${roundIdx + 1} / ${items.length}`;

    slotEl.innerHTML = '';
    if (item.fusion) {
      const b = document.createElement('b');
      b.textContent = item.fusion.result;
      slotEl.append(document.createTextNode('目标合体：'), b);
    } else {
      slotEl.textContent = item.promptText;
    }

    api.audio.playVoice(item.promptAudioId, item.promptText);
    schedule(() => {
      api.audio.playTarget(item.targetAudioId, item.targetValue);
    }, 650);

    bubbleLayer.innerHTML = `<div style="position:absolute;right:14%;top:22%;background:#fffdf7;border:3px solid #4a342a;border-radius:24px;padding:10px 18px;box-shadow:0 6px 0 #dfd6c3;display:flex;align-items:center;gap:10px">
      <div style="transform:scale(0.65);margin:-18px">${cartoonArt(item.illustrationId)}</div>
      <span style="font-size:24px"></span>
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
      btn.style.cssText = 'width:118px;padding:16px 12px;cursor:pointer';
      btn.setAttribute('aria-label', `种子卡 ${idx + 1}: ${token}`);

      const span = document.createElement('span');
      span.style.cssText = 'font-size:36px;font-weight:700';
      span.textContent = token;
      btn.appendChild(span);

      btn.addEventListener('click', () => handlePick(btn, item));
      btn.addEventListener('pointerdown', () => {
        dragSourceBtn = btn;
      });
      trayEl.appendChild(btn);
    });
  };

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

  asrBtn.addEventListener('click', async () => {
    if (destroyed || roundLocked) return;
    const activeRound = roundIdx;
    const item = items[activeRound];
    if (!item) return;
    const sessionId = ++asrSessionId;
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
        asrBtn.textContent = '🎤 我来大声念出来';
      }
    }
  });

  wrap.querySelector('[data-repeat]')?.addEventListener('click', () => {
    if (destroyed) return;
    const item = items[roundIdx];
    if (item) api.audio.playTarget(item.targetAudioId, item.targetValue);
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
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      api.asr.stop();
      api.stage3d.clearBattleActors();
      wrap.remove();
    },
  };
}
