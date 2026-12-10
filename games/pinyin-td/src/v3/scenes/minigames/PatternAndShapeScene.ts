import { buildSessionItems } from '../../core/CurriculumEngine';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

export { mountShapeCastlePixi as mountShapeCastle } from './ShapeCastlePixiScene';
export { mountTiltMazePixi as mountTiltMaze } from './TiltMazePixiScene';

/** Candy Pattern Train (`pattern_train`): complete ABAB / AAB carriage sequences. */
export function mountPatternTrain(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  const timers: number[] = [];

  const renderRound = () => {
    if (destroyed) return;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    const item = items[roundIdx]!;
    const pat = item.pattern ?? {
      sequence: ['apple', 'banana', 'apple', '?'],
      answerArt: 'banana',
      choices: ['banana', 'apple', 'orange'],
    };
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const choices = [...pat.choices].sort(() => Math.random() - 0.5);
    shell.body.innerHTML = `
      <div class="v3-train-track">
        <div class="v3-train-car" style="background:#72ceff">${renderArt('train')}</div>
        ${pat.sequence
          .map((tok) =>
            tok === '?'
              ? `<div class="v3-train-car is-slot" data-missing-slot>?</div>`
              : `<div class="v3-train-car">${renderArt(tok)}</div>`
          )
          .join('')}
      </div>

      <div class="v3-choice-row" style="margin-top:20px">
        ${choices
          .map(
            (art) => `<button type="button" class="v3-card" style="min-width:160px;min-height:160px" data-choice="${art}">
              ${renderArt(art)}
            </button>`
          )
          .join('')}
      </div>
    `;

    const slotEl = shell.body.querySelector<HTMLElement>('[data-missing-slot]')!;
    shell.body.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (locked || destroyed) return;
        const pick = btn.dataset.choice!;
        if (pick === pat.answerArt) {
          locked = true;
          slotEl.innerHTML = renderArt(pick);
          slotEl.classList.remove('is-slot');
          slotEl.style.background = '#c7f7c9';
          btn.classList.add('is-right');
          const r = slotEl.getBoundingClientRect();
          api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 22, 'star');
          api.fx.playSfx('correct');
          api.audio.playVoice('good', '呜呜！小火车出发啦！');
          timers.push(
            window.setTimeout(() => {
              if (!destroyed) {
                roundIdx += 1;
                renderRound();
              }
            }, 1050)
          );
        } else {
          btn.classList.add('is-wrong');
          api.fx.playSfx('gentle');
          api.audio.playVoice('oops', '看看前面排队的规律哦');
          timers.push(window.setTimeout(() => btn.classList.remove('is-wrong'), 360));
        }
      });
    });

    shell.promptBtn.onclick = () => api.audio.playVoice(item.promptAudioId, item.promptText);
    api.audio.playVoice(item.promptAudioId, item.promptText);
  };

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      shell.wrap.remove();
    },
  };
}
