export const DESIGN_W = 1920;
export const DESIGN_H = 1080;

export interface LayoutMetrics {
  viewW: number;
  viewH: number;
  scale: number;
  coverScale: number;
  offsetX: number;
  offsetY: number;
}

/** Compute uniform contain scale (safe interactive stage) and cover scale (full-bleed sky/bg). */
export function computeLayout(viewW: number, viewH: number): LayoutMetrics {
  const safeW = Math.max(1, viewW);
  const safeH = Math.max(1, viewH);
  const scale = Math.min(safeW / DESIGN_W, safeH / DESIGN_H);
  const coverScale = Math.max(safeW / DESIGN_W, safeH / DESIGN_H);
  const offsetX = (safeW - DESIGN_W * scale) / 2;
  const offsetY = (safeH - DESIGN_H * scale) / 2;
  return { viewW: safeW, viewH: safeH, scale, coverScale, offsetX, offsetY };
}

export function screenToDesign(
  screenX: number,
  screenY: number,
  layout: LayoutMetrics
): { x: number; y: number } {
  return {
    x: (screenX - layout.offsetX) / layout.scale,
    y: (screenY - layout.offsetY) / layout.scale,
  };
}
