import { buildSessionItems, GentleScaffold } from '../../core/CurriculumEngine';
import { V3_AGE_PROFILES } from '../../core/SaveStore';
import { LiveMascotRig } from '../../engine/LiveMascotRig';
import { renderArt } from '../../render/Artwork';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

export function mountFeedMonster(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const profile = V3_AGE_PROFILES[api.save.ageBand];
  const shell = createSceneShell(host, api, items.length);
  const scaffold = new GentleScaffold();

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  let activeZoneIdx = 1;
  let timers: number[] = [];
  let cancelAudio: (() => void) | null = null;
  let cardEls: HTMLButtonElement[] = [];
  let guluRig: LiveMascotRig | null = null;

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (!destroyed) fn();
    }, ms);
    timers.push(id);
  };

  const renderRound = () => {
    if (destroyed) return;
    guluRig?.destroy();
    guluRig = null;
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    scaffold.reset();
    const item = items[roundIdx]!;
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const optCount = Math.min(profile.optionCount, 3);
    const distractors = (item.distractors ?? []).slice(0, optCount - 1);
    const distractorArts = item.distractorArts ?? [];
    const options = [
      { label: item.targetValue, art: item.artId, isTarget: true },
      ...distractors.map((d, i) => ({
        label: d,
        art: distractorArts[i] ?? 'star',
        isTarget: false,
      })),
    ].sort(() => Math.random() - 0.5);

    shell.body.innerHTML = `
      <div class="v3-gulu-stage">
        <div class="v3-gulu-host"></div>
      </div>
      <div class="v3-choice-row">
        ${options
          .map(
            (o, i) => `
            <button type="button" class="v3-card" data-idx="${i}" data-target="${o.isTarget ? '1' : '0'}">
              ${renderArt(o.art)}
              <span class="v3-card-sub">${o.label}</span>
            </button>`
          )
          .join('')}
      </div>
    `;

    const guluHost = shell.body.querySelector('.v3-gulu-host') as HTMLElement;
    guluRig = new LiveMascotRig({
      host: guluHost,
      kind: 'gulu',
      size: 185,
      initialState: 'open',
      lowPower: api.save.qualityMode === 'tv',
    });

    cardEls = Array.from(shell.body.querySelectorAll<HTMLButtonElement>('.v3-card'));

    const playPrompt = () => {
      cancelAudio?.();
      cancelAudio = api.audio.playSequence(
        [{ id: item.targetAudioId, text: item.targetValue, rate: profile.speechRate, pauseMs: 120 }],
        () => {
          void api.asr
            .listenForCandidates(
              options.map((o) => o.label),
              4500
            )
            .then((res) => {
              if (!destroyed && !locked && res && res.index >= 0) {
                api.onSpeakSuccess();
                handlePick(res.index);
              }
            });
        }
      );
    };

    const handlePick = (idx: number) => {
      if (locked || destroyed) return;
      const btn = cardEls[idx];
      const opt = options[idx];
      if (!btn || !opt) return;

      const r = btn.getBoundingClientRect();
      if (opt.isTarget) {
        locked = true;
        api.asr.stop();
        api.onRecordWeak(item.id, -1);
        btn.classList.add('is-right');
        guluRig?.setState('chew');
        later(() => guluRig?.setState('happy'), 420);
        api.fx.burst(r.left + r.width / 2, r.top + r.height / 2, 24, 'star');
        api.fx.playSfx('chew');
        api.audio.playVoice('feed_yum', '啊呜！真好吃！');
        later(() => {
          roundIdx += 1;
          renderRound();
        }, 1100);
      } else {
        api.onRecordWeak(item.id, 1);
        const stage = scaffold.recordMiss();
        btn.classList.add('is-wrong');
        guluRig?.setState('curious');
        api.fx.playSfx('gentle');
        later(() => {
          btn.classList.remove('is-wrong');
          if (!locked) guluRig?.setState('open');
        }, 440);

        const targetIdx = options.findIndex((o) => o.isTarget);
        if (stage === 'hint' && targetIdx >= 0) {
          cardEls[targetIdx]?.classList.add('is-hint');
          api.audio.playVoice(item.targetAudioId, item.targetValue, profile.speechRate);
        } else if (stage === 'demo' && targetIdx >= 0) {
          cardEls[targetIdx]?.classList.add('is-hint');
          later(() => handlePick(targetIdx), 600);
        } else {
          api.audio.playVoice('feed_wrong', '唔？再试一次吧');
        }
      }
    };

    cardEls.forEach((btn, i) => {
      btn.addEventListener('click', () => handlePick(i));
      btn.addEventListener('pointerenter', () => {
        const nx = cardEls.length > 1 ? (i / (cardEls.length - 1) - 0.5) * 1.8 : 0;
        guluRig?.setLookTarget(nx, 0.55);
      });
    });
    shell.promptBtn.onclick = () => playPrompt();
    playPrompt();
  };

  const unsubZone = api.hand.on('zone', ({ zone }) => {
    if (!cardEls.length || locked) return;
    const idx =
      cardEls.length === 2
        ? zone === 'left'
          ? 0
          : 1
        : zone === 'left'
        ? 0
        : zone === 'right'
        ? cardEls.length - 1
        : Math.min(1, cardEls.length - 1);
    activeZoneIdx = idx;
    cardEls.forEach((el, i) => el.classList.toggle('is-zone-active', i === idx));
    const nx = cardEls.length > 1 ? (idx / (cardEls.length - 1) - 0.5) * 1.8 : 0;
    guluRig?.setLookTarget(nx, 0.55);
  });

  const unsubPat = api.hand.on('pat', () => {
    if (!locked && cardEls[activeZoneIdx]) {
      cardEls[activeZoneIdx]!.click();
    }
  });

  const onKey = (e: KeyboardEvent) => {
    const n = Number(e.key);
    if (n >= 1 && n <= cardEls.length) cardEls[n - 1]?.click();
  };
  window.addEventListener('keydown', onKey);

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      timers = [];
      cancelAudio?.();
      api.asr.stop();
      guluRig?.destroy();
      unsubZone();
      unsubPat();
      window.removeEventListener('keydown', onKey);
      shell.wrap.remove();
    },
  };
}
