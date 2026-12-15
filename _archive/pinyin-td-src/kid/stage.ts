/**
 * 固定舞台：1920×1080 设计空间，等比缩放居中。
 * 好处：所有坐标/尺寸/动画参数都是绝对值，电视与桌面表现一致，不会出现"大屏留白"。
 */
export interface Stage {
  root: HTMLElement;
  el: HTMLElement;
  scene: HTMLElement;
  overlay: HTMLElement;
  /** 屏幕坐标 → 设计坐标 */
  toStage(clientX: number, clientY: number): { x: number; y: number };
  /** 当前缩放比（屏幕 px / 设计 px） */
  scale(): number;
  dispose(): void;
}

export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export function createStage(root: HTMLElement): Stage {
  root.innerHTML = `
    <div class="stage" id="stage">
      <div class="stage-scene" id="stage-scene"></div>
      <div class="stage-overlay" id="stage-overlay"></div>
    </div>`;
  const el = root.querySelector<HTMLElement>('#stage')!;
  const scene = root.querySelector<HTMLElement>('#stage-scene')!;
  const overlay = root.querySelector<HTMLElement>('#stage-overlay')!;

  const fit = (): void => {
    const s = Math.min(window.innerWidth / DESIGN_W, window.innerHeight / DESIGN_H);
    el.style.transform = `translate(-50%, -50%) scale(${s})`;
    root.style.setProperty('--stage-scale', String(s));
  };
  fit();
  window.addEventListener('resize', fit);

  return {
    root,
    el,
    scene,
    overlay,
    toStage(clientX, clientY) {
      const r = el.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / r.width) * DESIGN_W,
        y: ((clientY - r.top) / r.height) * DESIGN_H,
      };
    },
    scale() {
      const r = el.getBoundingClientRect();
      return r.width / DESIGN_W;
    },
    dispose() {
      window.removeEventListener('resize', fit);
    },
  };
}
