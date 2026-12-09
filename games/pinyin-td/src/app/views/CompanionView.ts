/** 玩伴设置：手势 / 语音 / 摄像头状态 */
import { handIcon, micBadgeIcon, starIcon } from '@/ui/icons';
import type { TrackerState } from '@/app/motion/HandTracker';
import { openModal, type ModalHandle } from './Modal';

export interface CompanionOptions {
  gestureOn: boolean;
  trackerState: TrackerState;
  trackerMessage?: string;
  voiceOn: boolean;
  onGesture: (on: boolean) => void;
  onVoice: (on: boolean) => void;
  onRestartCamera: () => void;
  onClose?: () => void;
}

const STATE_TEXT: Record<TrackerState, string> = {
  idle: '摄像头未开启',
  loading: '正在打开摄像头…',
  ready: '摄像头已就绪，把手举起来试试',
  error: '手势不可用，点按也能玩',
};

export function openCompanion(o: CompanionOptions): ModalHandle {
  const canGesture = typeof navigator.mediaDevices?.getUserMedia === 'function';
  const html = `
    <h2>${handIcon()} 玩伴设置</h2>
    <p class="sub">不识字也能玩：用小手选，或者直接说。</p>

    <div class="setting-row">
      <div class="s-icon">${handIcon()}</div>
      <div class="s-text">
        <strong>手势玩（摄像头）</strong>
        <span>${STATE_TEXT[o.trackerState]}${o.trackerMessage ? ' · ' + o.trackerMessage : ''}</span>
        ${!canGesture ? '<em>当前设备没有可用的摄像头接口</em>' : ''}
      </div>
      <button class="switch ${o.gestureOn ? 'is-on' : ''}" data-gesture-target data-act="gesture"
              aria-label="手势开关"></button>
    </div>

    ${
      o.gestureOn
        ? `<div class="setting-row">
            <div class="s-icon">${starIcon()}</div>
            <div class="s-text">
              <strong>怎么玩</strong>
              <span>把手放进画面 → 靠近大按钮停一下 = 选中；拇指和食指捏一下 = 马上确认；左右甩手 = 换一个；握拳一会儿 = 返回。</span>
            </div>
            <button class="btn ghost" data-gesture-target data-act="restart">重启摄像头</button>
          </div>`
        : ''
    }

    <div class="setting-row">
      <div class="s-icon">${micBadgeIcon()}</div>
      <div class="s-text">
        <strong>语音</strong>
        <span>读题、欢迎语、鼓励反馈。关闭后完全静音。</span>
      </div>
      <button class="switch ${o.voiceOn ? 'is-on' : ''}" data-gesture-target data-act="voice"
              aria-label="语音开关"></button>
    </div>

    <div class="modal-actions">
      <button class="btn primary" data-gesture-target data-close>好啦</button>
    </div>`;

  const modal = openModal(html, { onClose: o.onClose });
  modal.el.querySelector('[data-act="gesture"]')?.addEventListener('click', () => {
    o.onGesture(!o.gestureOn);
  });
  modal.el.querySelector('[data-act="voice"]')?.addEventListener('click', () => {
    o.onVoice(!o.voiceOn);
  });
  modal.el.querySelector('[data-act="restart"]')?.addEventListener('click', () => {
    o.onRestartCamera();
  });
  return modal;
}
