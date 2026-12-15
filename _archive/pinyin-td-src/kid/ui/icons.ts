/** 无 emoji 的线性图标，统一可可色描边 */
import { C } from '../art/palette';

const s = `fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;

export const iconSound = (on: boolean): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M12 26h10l14-12v36L22 38H12z" fill="${C.cream}" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/>
  ${on
    ? `<path d="M44 24c5 4 5 12 0 16M50 18c9 8 9 20 0 28" ${s}/>`
    : `<path d="M44 24l12 16M56 24L44 40" ${s}/>`}
</svg>`;

export const iconParent = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <circle cx="24" cy="22" r="9" fill="${C.cream}" stroke="currentColor" stroke-width="6"/>
  <path d="M10 50c0-8 6-14 14-14s14 6 14 14" fill="${C.cream}" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>
  <circle cx="45" cy="27" r="7" fill="${C.cream}" stroke="currentColor" stroke-width="5"/>
  <path d="M35 50c0-6 4-10 10-10s10 4 10 10" fill="${C.cream}" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
</svg>`;

export const iconBack = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M38 12L18 32l20 20" ${s}/>
</svg>`;

export const iconSticker = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M32 8l7 15 17 2-12 12 3 17-15-8-15 8 3-17L8 25l17-2z"
    fill="${C.mustard}" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
</svg>`;

export const iconHand = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M24 36V18a5 5 0 0 1 10 0v14M34 32V14a5 5 0 0 1 10 0v18M44 32v-8a5 5 0 0 1 10 0v16c0 12-8 20-20 20h-4c-8 0-12-4-16-10l-7-12a5 5 0 0 1 8-6l7 7V24a5 5 0 0 1 10 0v12"
    fill="${C.cream}" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const iconMic = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect x="24" y="10" width="16" height="26" rx="8" fill="${C.cream}" stroke="currentColor" stroke-width="5"/>
  <path d="M18 32a14 14 0 0 0 28 0" ${s}/>
  <path d="M32 46v8M24 54h16" ${s}/>
</svg>`;

export const iconReplay = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M20 20a22 22 0 1 1-6 22" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
  <path d="M18 10v14h14" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const iconHome = (): string => `
<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M10 30L32 12l22 18" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M16 30v22h32V30" fill="${C.cream}" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/>
  <path d="M27 52V38h10v14" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
</svg>`;
