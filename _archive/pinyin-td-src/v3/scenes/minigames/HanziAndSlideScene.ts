import HanziWriter, { type CharacterJson } from 'hanzi-writer';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

function isValidCharacterJson(data: unknown): data is CharacterJson {
  if (!data || typeof data !== 'object') return false;
  const rec = data as Partial<CharacterJson>;
  return Array.isArray(rec.strokes) && Array.isArray(rec.medians);
}

/**
 * Pictograph Hanzi Stroke Tracing (`hanzi_trace`):
 * Speaks target Hanzi immediately, displays pictograph & mnemonic, and pre-loads offline stroke JSON
 * from `public/data/hanzi/<char>.json` before mounting HanziWriter (with safe glyph fallback).
 */
export function mountHanziTrace(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let roundToken = 0;
  let destroyed = false;
  let writer: HanziWriter | null = null;
  const timers: number[] = [];

  const baseUrl = (import.meta.env?.BASE_URL ?? './').replace(/\/?$/, '/');

  const cancelWriter = () => {
    if (!writer) return;
    try {
      writer.cancelQuiz?.();
    } catch {
      /* ignore */
    }
    writer = null;
  };

  const renderRound = async () => {
    if (destroyed) return;
    cancelWriter();
    roundToken += 1;
    const token = roundToken;

    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    const item = items[roundIdx]!;
    const hz = item.hanzi ?? { char: item.targetValue, pinyin: '', mnemonic: item.promptText };
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(`${hz.char}（${hz.pinyin}）· ${hz.mnemonic}`);

    shell.body.innerHTML = `
      <div style="display:flex;align-items:center;gap:36px;flex-wrap:wrap;justify-content:center">
        <div class="v3-card" style="min-width:210px;min-height:240px;cursor:default">
          ${renderArt(item.artId)}
          <div style="font-size:44px;font-weight:800">${hz.char}</div>
          <div style="font-size:22px;opacity:0.8">${hz.pinyin}</div>
        </div>
        <div class="v3-hanzi-box" id="v3-hanzi-target"></div>
      </div>
      <div class="v3-modal-row">
        <button type="button" class="v3-btn is-yellow" data-act="demo">✨ 示范笔顺</button>
        <button type="button" class="v3-btn is-green" data-act="done">✓ 写好啦</button>
      </div>
    `;

    const targetBox = shell.body.querySelector<HTMLElement>('#v3-hanzi-target')!;
    const finishChar = () => {
      if (destroyed || token !== roundToken) return;
      roundToken += 1;
      cancelWriter();
      const r = targetBox.getBoundingClientRect();
      api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 24, 'star');
      api.fx.playSfx('correct');
      api.audio.playVoice('good', '写得真好看！');
      timers.push(
        window.setTimeout(() => {
          if (!destroyed) {
            roundIdx += 1;
            void renderRound();
          }
        }, 1050)
      );
    };

    shell.body.querySelector('[data-act="demo"]')?.addEventListener('click', () => {
      api.fx.playSfx('tap');
      void writer?.animateCharacter();
    });
    shell.body.querySelector('[data-act="done"]')?.addEventListener('click', finishChar);
    shell.promptBtn.onclick = () => api.audio.playVoice(item.targetAudioId, hz.char);

    // Speak target Hanzi right at round start!
    api.audio.playVoice(item.targetAudioId, hz.char);

    try {
      const res = await fetch(`${baseUrl}data/hanzi/${encodeURIComponent(hz.char)}.json`);
      if (!res.ok) throw new Error(`Missing hanzi JSON ${hz.char}`);
      const parsed: unknown = await res.json();
      if (!isValidCharacterJson(parsed)) throw new Error(`Invalid hanzi JSON ${hz.char}`);
      if (destroyed || token !== roundToken) return;

      writer = HanziWriter.create(targetBox, hz.char, {
        width: 300,
        height: 300,
        padding: 18,
        showOutline: true,
        showCharacter: false,
        strokeColor: '#4A342A',
        outlineColor: '#E0D4BE',
        highlightColor: '#FF7A59',
        drawingColor: '#FF6B5B',
        drawingWidth: 26,
        charDataLoader: (_ch, onComplete) => onComplete(parsed),
      });
      void writer.quiz({
        leniency: 1.5,
        showHintAfterMisses: 1,
        onCorrectStroke: () => {
          if (!destroyed && token === roundToken) api.fx.playSfx('pop');
        },
        onComplete: () => {
          finishChar();
        },
      });
    } catch {
      if (destroyed || token !== roundToken) return;
      targetBox.innerHTML = `<div style="font-size:190px;line-height:300px;text-align:center">${hz.char}</div>`;
    }
  };

  void renderRound();

  return {
    destroy() {
      destroyed = true;
      roundToken += 1;
      cancelWriter();
      timers.forEach((t) => window.clearTimeout(t));
      shell.wrap.remove();
    },
  };
}

/**
 * Rainbow Slide Blending (`slide_blend`, inspired by Hongen Pinyin & Endless Alphabet):
 * Tapping any phonetic/radical card immediately speaks its sound;
 * picking the matching left + right cards slides them together and speaks `left -> right -> result`.
 */
export function mountSlideBlend(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const profile = V3_AGE_PROFILES[api.save.ageBand];
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  let pickedTokens: string[] = [];
  let cancelSeq: (() => void) | null = null;
  const timers: number[] = [];

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    pickedTokens = [];
    const item = items[roundIdx]!;
    const f = item.fusion ?? {
      left: 'b',
      right: 'ā',
      result: item.targetValue,
      leftAudioId: 'phonics_py_init_b',
      rightAudioId: 'phonics_py_a1',
      meaning: item.promptText,
    };
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const cardDefs = [
      { token: f.left, audioId: f.leftAudioId },
      { token: f.right, audioId: f.rightAudioId },
      ...(item.distractors ?? []).slice(0, api.save.ageBand === 'junior' ? 1 : 2).map((d) => ({
        token: d,
        audioId: '',
      })),
    ].sort(() => Math.random() - 0.5);

    shell.body.innerHTML = `
      <div style="display:flex;align-items:center;gap:22px;padding:18px 34px;border-radius:34px;border:6px solid #4A342A;background:#FFF7E6;box-shadow:0 10px 0 #4A342A">
        <div style="width:110px;height:110px">${renderArt(item.artId)}</div>
        <div class="v3-blend-slot-a" style="min-width:94px;height:94px;border-radius:22px;border:5px dashed #4A342A;display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:800;background:#FFF2A6">?</div>
        <div style="font-size:42px;font-weight:800">+</div>
        <div class="v3-blend-slot-b" style="min-width:94px;height:94px;border-radius:22px;border:5px dashed #4A342A;display:flex;align-items:center;justify-content:center;font-size:48px;font-weight:800;background:#FFF2A6">?</div>
        <div style="font-size:42px;font-weight:800">=</div>
        <div class="v3-blend-result" style="min-width:110px;height:94px;border-radius:22px;border:5px solid #4A342A;display:flex;align-items:center;justify-content:center;font-size:50px;font-weight:800;background:#DFF6FF">?</div>
      </div>

      <div class="v3-choice-row" style="margin-top:16px">
        ${cardDefs
          .map(
            (c, i) => `<button type="button" class="v3-card" style="min-width:155px;min-height:155px" data-idx="${i}">
              <span class="v3-card-token">${c.token}</span>
            </button>`
          )
          .join('')}
      </div>
    `;

    const slotA = shell.body.querySelector<HTMLElement>('.v3-blend-slot-a')!;
    const slotB = shell.body.querySelector<HTMLElement>('.v3-blend-slot-b')!;
    const resEl = shell.body.querySelector<HTMLElement>('.v3-blend-result')!;
    const cardEls = Array.from(shell.body.querySelectorAll<HTMLButtonElement>('.v3-card'));

    const playDemo = () => {
      cancelSeq?.();
      cancelSeq = api.audio.playSequence([
        { id: f.leftAudioId, text: f.left, rate: 1.15, pauseMs: 120 },
        { id: f.rightAudioId, text: f.right, rate: 0.92, pauseMs: 140 },
        { id: item.targetAudioId, text: f.result, rate: profile.speechRate, pauseMs: 0 },
      ]);
    };

    cardEls.forEach((btn, i) => {
      btn.addEventListener('click', () => {
        if (locked || destroyed) return;
        const c = cardDefs[i]!;
        api.fx.playSfx('tap');
        if (c.audioId) api.audio.playVoice(c.audioId, c.token);

        if (pickedTokens.length === 0) {
          pickedTokens = [c.token];
          slotA.textContent = c.token;
          btn.classList.add('is-zone-active');
        } else {
          const [first] = pickedTokens as [string];
          slotB.textContent = c.token;
          const ok =
            (first === f.left && c.token === f.right) || (first === f.right && c.token === f.left);
          if (ok) {
            locked = true;
            resEl.textContent = f.result;
            resEl.style.background = '#8CF2A7';
            const r = resEl.getBoundingClientRect();
            api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 26, 'confetti');
            api.fx.playSfx('correct');
            cancelSeq?.();
            cancelSeq = api.audio.playSequence(
              [
                { id: f.leftAudioId, text: f.left, rate: 1.15, pauseMs: 100 },
                { id: f.rightAudioId, text: f.right, rate: 0.92, pauseMs: 120 },
                { id: item.targetAudioId, text: f.result, pauseMs: 80 },
              ],
              () => {
                timers.push(
                  window.setTimeout(() => {
                    if (!destroyed) {
                      roundIdx += 1;
                      renderRound();
                    }
                  }, 520)
                );
              }
            );
          } else {
            api.fx.playSfx('gentle');
            btn.classList.add('is-wrong');
            api.audio.playVoice('oops', '再换一张卡片拼一拼吧');
            timers.push(
              window.setTimeout(() => {
                if (destroyed) return;
                pickedTokens = [];
                slotA.textContent = '?';
                slotB.textContent = '?';
                cardEls.forEach((el) => el.classList.remove('is-zone-active', 'is-wrong'));
              }, 520)
            );
          }
        }
      });
    });

    shell.promptBtn.onclick = playDemo;
    playDemo();
  };

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      cancelSeq?.();
      shell.wrap.remove();
    },
  };
}
