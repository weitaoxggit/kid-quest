/** 家长设置页 */
import { parentIcon, handIcon, clockIcon, starIcon, micBadgeIcon } from '@/ui/icons';
import { updateSave, todaySpeak, type SaveData } from '@/games/kit/save';
import { profileOf } from '@/games/kit/levels';
import { openModal, type ModalHandle } from './Modal';

export interface ParentOptions {
  save: SaveData;
  rerender: () => void;
  onGesture: (on: boolean) => void;
  /** 手势灵敏度变化（立即作用到正在运行的光标） */
  onGain: (gain: number) => void;
  onResetStars: () => void;
  /** 关闭时回调（外壳用来刷新大厅） */
  onClose?: () => void;
}

export function openParent(o: ParentOptions): ModalHandle {
  const { save } = o;
  const html = `
    <h2>${parentIcon()} 家长设置</h2>
    <p class="sub">这里的调整会立刻生效，存档只在本机。</p>

    <div class="setting-row">
      <div class="s-icon">${starIcon()}</div>
      <div class="s-text">
        <strong>学习难度</strong>
        <span>小班先听懂、多开口；中班辨音配对；大班加拼读和表达。</span>
      </div>
      <div class="seg">
        <button data-gesture-target data-level="junior" class="${save.settings.level === 'junior' ? 'is-on' : ''}">小班</button>
        <button data-gesture-target data-level="middle" class="${save.settings.level === 'middle' ? 'is-on' : ''}">中班</button>
        <button data-gesture-target data-level="senior" class="${save.settings.level === 'senior' ? 'is-on' : ''}">大班</button>
      </div>
    </div>

    <div class="setting-row">
      <div class="s-icon">${micBadgeIcon()}</div>
      <div class="s-text">
        <strong>开口练习</strong>
        <span>今天 ${todaySpeak()} 次 · 累计 ${save.speak?.total ?? 0} 次 · 目标 ${profileOf(save.settings.level).dailySpeak} 次/天</span>
      </div>
    </div>

    <div class="setting-row">
      <div class="s-icon">${micBadgeIcon()}</div>
      <div class="s-text">
        <strong>语音</strong>
        <span>朗读题目和鼓励语。</span>
      </div>
      <button class="switch ${save.settings.voiceOn ? 'is-on' : ''}" data-gesture-target data-act="voice"
              aria-label="语音开关"></button>
    </div>

    <div class="setting-row">
      <div class="s-icon">${handIcon()}</div>
      <div class="s-text">
        <strong>手势玩</strong>
        <span>用摄像头识别手掌，适合 4-6 岁孩子自己选。</span>
      </div>
      <button class="switch ${save.settings.gestureOn ? 'is-on' : ''}" data-gesture-target data-act="gesture"
              aria-label="手势开关"></button>
    </div>

    <div class="setting-row">
      <div class="s-icon">${handIcon()}</div>
      <div class="s-text">
        <strong>手势灵敏度</strong>
        <span>孩子手小、坐得远，就调“快一点”，手不用抬太高。</span>
      </div>
      <div class="seg">
        ${[
          [1.3, '稳'],
          [1.7, '刚好'],
          [2.1, '快'],
        ]
          .map(
            ([v, label]) =>
              `<button data-gesture-target data-gain="${v}" class="${Math.abs(save.settings.gestureGain - Number(v)) < 0.01 ? 'is-on' : ''}">${label}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="setting-row">
      <div class="s-icon">${clockIcon()}</div>
      <div class="s-text">
        <strong>每天时长</strong>
        <span>到点会提醒休息。</span>
      </div>
      <div class="seg">
        ${[10, 15, 20, 30]
          .map(
            (m) =>
              `<button data-gesture-target data-minutes="${m}" class="${save.settings.dailyMinutes === m ? 'is-on' : ''}">${m} 分</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="setting-row">
      <div class="s-icon">${starIcon('#ff9bc6')}</div>
      <div class="s-text">
        <strong>星星与错题</strong>
        <span>当前 ${Object.values(save.stars).reduce((a, b) => a + b, 0)} 颗星 · 错题本 ${save.wrongBook.length} 条</span>
      </div>
      <button class="btn warn" data-gesture-target data-act="reset">清空重来</button>
    </div>

    <div class="modal-actions">
      <button class="btn ghost" data-gesture-target data-close>关闭</button>
    </div>`;

  const modal = openModal(html, { onClose: o.onClose });

  modal.el.querySelectorAll<HTMLElement>('[data-level]').forEach((el) => {
    el.addEventListener('click', () => {
      const level = el.dataset.level as 'junior' | 'middle' | 'senior';
      updateSave((d) => {
        d.settings.level = level;
      });
      o.rerender();
    });
  });
  modal.el.querySelectorAll<HTMLElement>('[data-minutes]').forEach((el) => {
    el.addEventListener('click', () => {
      const m = Number(el.dataset.minutes);
      updateSave((d) => {
        d.settings.dailyMinutes = m;
      });
      o.rerender();
    });
  });
  modal.el.querySelectorAll<HTMLElement>('[data-gain]').forEach((el) => {
    el.addEventListener('click', () => {
      const g = Number(el.dataset.gain);
      updateSave((d) => {
        d.settings.gestureGain = g;
      });
      o.onGain(g);
      o.rerender();
    });
  });
  modal.el.querySelector('[data-act="voice"]')?.addEventListener('click', () => {
    updateSave((d) => {
      d.settings.voiceOn = !d.settings.voiceOn;
    });
    o.rerender();
  });
  modal.el.querySelector('[data-act="gesture"]')?.addEventListener('click', () => {
    o.onGesture(!save.settings.gestureOn);
  });
  modal.el.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
    o.onResetStars();
  });
  return modal;
}
