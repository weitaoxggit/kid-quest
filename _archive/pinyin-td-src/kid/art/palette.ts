/** 豆豆岛色板与基础绘制常量（1920×1080 设计空间） */
export const C = {
  cocoa: '#4a342a',
  cocoaSoft: '#6b5242',
  cream: '#fff6e3',
  paper: '#fdf0d5',
  paperDeep: '#f3dfba',
  sky: '#bfe7f5',
  skyLight: '#e8f7fb',
  leaf: '#6fbf73',
  moss: '#3e7c4f',
  sage: '#a8d5a2',
  tomato: '#f26d5b',
  mustard: '#f2b441',
  plum: '#8c6bb1',
  fox: '#f08a4b',
  foxDark: '#d96c34',
  blush: '#f7a6a0',
  white: '#fffdf6',
} as const;

/** 1920 基准下的统一描边宽度 */
export const STROKE = 8;

export function svg(viewBox: string, body: string, cls = '', label = ''): string {
  const aria = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="art ${cls}" viewBox="${viewBox}" xmlns="http://www.w3.org/2000/svg" ${aria}>${body}</svg>`;
}

/** 纸片投影：硬投影 + 轻环境影，避免网页式的弥散阴影 */
export function paperShadow(px = 12, alpha = 0.16): string {
  return `drop-shadow(0 ${px}px 0 rgba(74,52,42,${alpha})) drop-shadow(0 ${px + 10}px ${px + 6}px rgba(74,52,42,.10))`;
}
