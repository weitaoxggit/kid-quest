import { pinyinSource, pinyinVoices, preferredVoice, saveVoice, type PinyinVoice } from '../audio/PinyinVoice';
import type { VoicePlayer } from '../audio/Voice';
import './pinyinVoice.css';

export function mountPinyinVoicePicker(player: VoicePlayer, openLesson: (writing: boolean) => void): () => void {
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="phone-sky" aria-hidden="true">
      <img src="${import.meta.env.BASE_URL}assets/v5/clay/prop_fog_cloud.png" alt="">
      <strong>豆豆黏土岛</strong>
      <img src="${import.meta.env.BASE_URL}assets/v5/clay/prop_fog_cloud.png" alt="">
    </div>
    <div class="phone-play">
      <span>声调热气球</span>
      <div>
        <button id="learnByVoice">
          <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="2" width="18" height="28" rx="9" fill="currentColor"/><path d="M7 21a17 17 0 0 0 34 0M24 38V46M15 46H33" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="4"/></svg>跟读声调
        </button>
        <button id="learnByHand">
          <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="M4 44L7 31 32 6Q36 2 40 6L44 10Q47 13 43 17L18 42Z"/><path d="M10 31l7 7-9 2Z" fill="#fff0af"/><path d="M27 11l11 11" stroke="#fffde6" stroke-width="3"/></svg>手写声调
        </button>
      </div>
    </div>
    <button class="voice-entry" aria-haspopup="dialog" id="mapVoice">
      <svg viewBox="0 0 40 40" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" d="M5 16V24M12 10V30M20 4V36M28 10V30M35 16V24"/></svg>
      <span>拼音音色<small></small></span>
    </button>
    <dialog class="voice-dialog" aria-labelledby="voiceTitle">
      <button class="voice-close" aria-label="关闭音色选择">×</button>
      <h2 id="voiceTitle">拼音音色</h2>
      <p>点选音色，听一听同一个 <b lang="zh-Latn">bā</b>。</p>
      <div class="voice-list"></div>
      <p class="voice-info" role="status"></p>
      <p>选豆豆老师，拼音和教学提示都由开场的豆豆来读。其他音色只替换有录音的拼音，热气球缺音时整组由豆豆来读。</p>
      <button class="voice-save" disabled>用这个声音</button>
    </dialog>`;
  wrap.querySelector<HTMLButtonElement>('#learnByVoice')!.onclick = () => openLesson(false);
  wrap.querySelector<HTMLButtonElement>('#learnByHand')!.onclick = () => openLesson(true);
  const trigger = wrap.querySelector<HTMLButtonElement>('#mapVoice')!;
  const dialog = wrap.querySelector('dialog')!;
  const save = wrap.querySelector<HTMLButtonElement>('.voice-save')!;
  const list = wrap.querySelector<HTMLElement>('.voice-list')!;
  const info = wrap.querySelector<HTMLElement>('.voice-info')!;
  const detail = {
    original: '游戏原声', m01: '中国社科院 · 普通话单音节库',
    female: 'CEDICT', male: 'CEDICT', ai: '豆包童声 · 和开场同声',
  };
  let sample: HTMLAudioElement | undefined;
  let selected = preferredVoice();
  const display = () => {
    trigger.querySelector('small')!.textContent = pinyinVoices[preferredVoice()];
    for (const button of list.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.voice === selected));
    }
  };
  function stop() {
    if (sample) {
      sample.pause();
      sample.onended = sample.onerror = null;
      sample = undefined;
    }
  }
  for (const id of Object.keys(pinyinVoices) as PinyinVoice[]) {
    const button = document.createElement('button');
    button.dataset.voice = id;
    button.innerHTML = '<span>' + pinyinVoices[id] + '</span><small>' + detail[id] + '</small>';
    button.onclick = () => {
      stop();
      selected = id;
      display();
      save.disabled = true;
      info.textContent = '正在试听…';
      const audio = new Audio(import.meta.env.BASE_URL + pinyinSource(id, 'ba1'));
      sample = audio;
      audio.onended = () => {
        if (sample !== audio) return;
        save.disabled = false;
        info.textContent = '已试听' + pinyinVoices[id] + '，点下方按钮保存。';
      };
      const fail = () => {
        if (sample === audio) info.textContent = '没能播放，请再点一次。';
      };
      audio.onerror = fail;
      void audio.play().catch(fail);
    };
    list.appendChild(button);
  }
  trigger.onclick = () => {
    player.stop();
    selected = preferredVoice();
    display();
    save.disabled = true;
    info.textContent = '当前使用' + pinyinVoices[selected] + '。';
    dialog.showModal();
  };
  save.onclick = () => {
    saveVoice(selected);
    display();
    dialog.close();
  };
  dialog.onclose = stop;
  wrap.querySelector<HTMLButtonElement>('.voice-close')!.onclick = () => dialog.close();
  display();
  document.getElementById('kid-root')!.appendChild(wrap);
  return () => { stop(); dialog.close(); wrap.remove(); };
}
