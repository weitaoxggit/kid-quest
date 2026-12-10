import { buildSessionItems } from '../../core/CurriculumEngine';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

export { mountFruitSlicePixi as mountFruitSlice, mountSteerDrivePixi as mountSteerDrive } from './FruitSlicePixiScene';

/**
 * Two-Hand Clap Rhythm Concert (`clap_rhythm`, powered by open-source-hands clap detection):
 * Clap hands together (or press Space / tap tile) on each glowing poem/rhythm beat!
 */
export function mountClapRhythm(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let beatIdx = 0;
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
    beatIdx = 0;
    const item = items[roundIdx]!;
    const beats = item.beats ?? ['ONE', 'TWO', 'THREE'];
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const drawBeats = () => {
      shell.body.innerHTML = `
        <div style="width:130px;height:130px">${renderArt(item.artId)}</div>
        <div class="v3-beats-row">
          ${beats
            .map((b, i) => {
              const cls = i < beatIdx ? 'is-hit' : i === beatIdx ? 'is-now' : '';
              return `<button type="button" class="v3-beat-tile ${cls}" data-beat="${i}">${b}</button>`;
            })
            .join('')}
        </div>
        <button type="button" class="v3-btn is-yellow" data-act="clap-btn">👏 拍一下手（或按空格）</button>
      `;

      shell.body.querySelector('[data-act="clap-btn"]')?.addEventListener('click', triggerBeat);
      shell.body.querySelectorAll<HTMLButtonElement>('[data-beat]').forEach((el) => {
        el.addEventListener('click', triggerBeat);
      });
    };

    const triggerBeat = () => {
      if (locked || destroyed) return;
      api.fx.playSfx('clap');
      const activeTile = shell.body.querySelector<HTMLElement>(`[data-beat="${beatIdx}"]`);
      if (activeTile) {
        const r = activeTile.getBoundingClientRect();
        api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 14, 'star');
      }
      beatIdx += 1;
      drawBeats();
      if (beatIdx >= beats.length) {
        locked = true;
        api.fx.playSfx('correct');
        api.audio.playVoice('yay', '节奏真准！太棒啦！');
        timers.push(
          window.setTimeout(() => {
            if (!destroyed) {
              roundIdx += 1;
              renderRound();
            }
          }, 1050)
        );
      }
    };

    (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat = triggerBeat;
    drawBeats();
    api.audio.playVoice(item.targetAudioId, item.promptText);
  };

  const unsubClap = api.hand.on('clap', () => {
    (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat?.();
  });
  const unsubPat = api.hand.on('pat', () => {
    (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat?.();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      (shell.body as unknown as { __triggerBeat?: () => void }).__triggerBeat?.();
    }
  };
  window.addEventListener('keydown', onKey);

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      unsubClap();
      unsubPat();
      window.removeEventListener('keydown', onKey);
      shell.wrap.remove();
    },
  };
}
