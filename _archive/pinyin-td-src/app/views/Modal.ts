/** 通用弹层：遮罩 + 面板，支持点遮罩/Esc 关闭 */
export interface ModalHandle {
  el: HTMLElement;
  close: () => void;
}

export function openModal(
  html: string,
  opts: { onClose?: () => void; mount?: HTMLElement } = {}
): ModalHandle {
  const mask = document.createElement('div');
  mask.className = 'modal-mask';
  mask.innerHTML = `<div class="modal-panel" role="dialog" aria-modal="true">${html}</div>`;
  (opts.mount ?? document.getElementById('app') ?? document.body).appendChild(mask);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const close = () => {
    window.removeEventListener('keydown', onKey);
    mask.remove();
    opts.onClose?.();
  };
  mask.addEventListener('pointerdown', (e) => {
    if (e.target === mask) close();
  });
  window.addEventListener('keydown', onKey);

  mask.querySelectorAll<HTMLElement>('[data-close]').forEach((el) => {
    el.addEventListener('click', close);
  });

  return { el: mask, close };
}
