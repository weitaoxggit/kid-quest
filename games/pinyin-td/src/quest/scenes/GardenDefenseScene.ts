import type { QuestSceneHandle, SceneApi } from '../core/SceneManager';

export function mountGardenDefense(host: HTMLElement, api: SceneApi): QuestSceneHandle {
  const wrap = document.createElement('div');
  wrap.className = 'quest-ui-layer';
  wrap.innerHTML = `<div class="scene-hud">
    <button type="button" class="quest-circle-btn" data-exit aria-label="返回关卡列表">←</button>
    <div class="scene-prompt-pill">${api.level.title}</div>
  </div>`;
  wrap.querySelector('[data-exit]')?.addEventListener('click', () => api.onExit());
  host.appendChild(wrap);
  return {
    destroy() {
      wrap.remove();
    },
  };
}
