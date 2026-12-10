/**
 * Paper-Craft Storybook Vector Artwork & Optional Local Fluent 3D Icon Bridge.
 *
 * - Thick cocoa outlines (#4A342A), warm flat fills, crisp highlight arcs: zero web-admin flatness.
 * - `public/assets/v3/icons-manifest.json` ships with a default `{ "icons": {} }` placeholder so
 *   offline startup never triggers a 404. Running `node scripts/sync-visual-assets.mjs` populates
 *   local MIT Fluent 3D PNGs without requiring any runtime network access.
 */

import type { PetStage } from '../core/SaveStore';

let syncedIconMap: Record<string, string> = {};
let iconBaseUrl = './';

export function resetSyncedIcons(): void {
  syncedIconMap = {};
}

export async function preloadSyncedIcons(baseUrl = './'): Promise<void> {
  iconBaseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  if (typeof fetch !== 'function') return;
  try {
    const res = await fetch(`${iconBaseUrl}assets/v3/icons-manifest.json`);
    if (!res.ok) return;
    const data = (await res.json()) as { icons?: Record<string, string> } | null;
    if (data?.icons && typeof data.icons === 'object') {
      syncedIconMap = { ...data.icons };
    }
  } catch {
    /* local SVG fallback is always complete */
  }
}

const STROKE = '#4A342A';

function wrapSvg(body: string, cls = 'v3-art-svg'): string {
  return `<svg class="${cls}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
}

const VECTOR_ARTS: Record<string, string> = {
  apple: wrapSvg(`
    <path d="M60 32 C62 18 76 14 82 22 C74 30 66 32 60 32 Z" fill="#6BCB77" stroke="${STROKE}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M60 32 L58 18" stroke="${STROKE}" stroke-width="6" stroke-linecap="round"/>
    <path d="M60 34 C40 28 20 44 22 68 C24 94 42 106 60 102 C78 106 96 94 98 68 C100 44 80 28 60 34 Z" fill="#FF5D5D" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M36 56 C38 46 46 42 52 44" stroke="#FFF4E6" stroke-width="5" stroke-linecap="round"/>
  `),
  banana: wrapSvg(`
    <path d="M26 84 C44 102 86 94 96 42 C98 32 92 26 86 28 C80 58 58 76 30 74 C22 74 20 79 26 84 Z" fill="#FFD93D" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M88 26 L94 20" stroke="${STROKE}" stroke-width="6" stroke-linecap="round"/>
    <path d="M48 84 C66 80 78 68 84 52" stroke="#FFF6CC" stroke-width="4.5" stroke-linecap="round"/>
  `),
  orange: wrapSvg(`
    <circle cx="60" cy="64" r="36" fill="#FF9F38" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M60 28 C64 16 78 14 84 22 C76 30 66 30 60 28 Z" fill="#6BCB77" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M38 54 C40 44 48 38 56 38" stroke="#FFE7B8" stroke-width="5" stroke-linecap="round"/>
    <circle cx="72" cy="76" r="2.8" fill="#E07B18"/>
    <circle cx="80" cy="66" r="2.8" fill="#E07B18"/>
  `),
  strawberry: wrapSvg(`
    <path d="M60 98 C40 94 26 68 32 46 C38 30 82 30 88 46 C94 68 80 94 60 98 Z" fill="#FF5277" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M40 36 L52 42 L60 28 L68 42 L80 36 L72 24 L60 20 L48 24 Z" fill="#6BCB77" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="48" cy="58" r="3" fill="#FFF3B0"/><circle cx="66" cy="54" r="3" fill="#FFF3B0"/>
    <circle cx="58" cy="72" r="3" fill="#FFF3B0"/><circle cx="72" cy="72" r="3" fill="#FFF3B0"/>
    <circle cx="46" cy="76" r="3" fill="#FFF3B0"/>
  `),
  watermelon: wrapSvg(`
    <path d="M18 52 A44 44 0 0 0 102 52 Z" fill="#4EB865" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M26 52 A35 35 0 0 0 94 52 Z" fill="#FFF6E5"/>
    <path d="M31 52 A30 30 0 0 0 89 52 Z" fill="#FF5A6E" stroke="${STROKE}" stroke-width="4"/>
    <circle cx="48" cy="64" r="3" fill="${STROKE}"/><circle cx="60" cy="72" r="3" fill="${STROKE}"/><circle cx="72" cy="64" r="3" fill="${STROKE}"/>
  `),
  grape: wrapSvg(`
    <path d="M60 20 L60 32" stroke="${STROKE}" stroke-width="6" stroke-linecap="round"/>
    <circle cx="46" cy="46" r="13" fill="#9D6BFF" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="74" cy="46" r="13" fill="#9D6BFF" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="60" cy="42" r="13" fill="#B287FF" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="52" cy="66" r="13" fill="#9D6BFF" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="68" cy="66" r="13" fill="#9D6BFF" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="60" cy="84" r="13" fill="#8A55F0" stroke="${STROKE}" stroke-width="4.5"/>
  `),
  peach: wrapSvg(`
    <path d="M60 32 C64 18 78 16 84 24 C74 30 66 32 60 32 Z" fill="#6BCB77" stroke="${STROKE}" stroke-width="4.5"/>
    <path d="M60 34 C36 28 22 50 26 72 C30 92 48 102 60 104 C72 102 90 92 94 72 C98 50 84 28 60 34 Z" fill="#FF9E8A" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M60 36 C56 54 56 76 60 98" stroke="#E8725E" stroke-width="4" stroke-linecap="round"/>
  `),
  egg: wrapSvg(`
    <path d="M60 20 C82 20 94 52 92 74 C90 94 76 102 60 102 C44 102 30 94 28 74 C26 52 38 20 60 20 Z" fill="#FFF3D6" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M44 46 C44 36 52 30 58 30" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round"/>
  `),
  cat: wrapSvg(`
    <path d="M28 54 L22 22 L50 38 Z" fill="#FFB35C" stroke="${STROKE}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M92 54 L98 22 L70 38 Z" fill="#FFB35C" stroke="${STROKE}" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="60" cy="66" rx="38" ry="32" fill="#FFC478" stroke="${STROKE}" stroke-width="5.5"/>
    <circle cx="46" cy="62" r="5" fill="${STROKE}"/><circle cx="74" cy="62" r="5" fill="${STROKE}"/>
    <circle cx="48" cy="60" r="1.8" fill="#FFF"/><circle cx="76" cy="60" r="1.8" fill="#FFF"/>
    <polygon points="56,72 64,72 60,77" fill="#FF7C8B"/>
    <path d="M52 80 Q60 86 68 80" stroke="${STROKE}" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="36" cy="74" rx="6" ry="4" fill="#FF9CA8" opacity="0.7"/>
    <ellipse cx="84" cy="74" rx="6" ry="4" fill="#FF9CA8" opacity="0.7"/>
  `),
  dog: wrapSvg(`
    <ellipse cx="26" cy="60" rx="14" ry="26" fill="#A96E44" stroke="${STROKE}" stroke-width="5"/>
    <ellipse cx="94" cy="60" rx="14" ry="26" fill="#A96E44" stroke="${STROKE}" stroke-width="5"/>
    <ellipse cx="60" cy="64" rx="34" ry="32" fill="#E6AE75" stroke="${STROKE}" stroke-width="5.5"/>
    <ellipse cx="60" cy="76" rx="18" ry="13" fill="#FFF3E0"/>
    <circle cx="46" cy="58" r="5" fill="${STROKE}"/><circle cx="74" cy="58" r="5" fill="${STROKE}"/>
    <ellipse cx="60" cy="70" rx="7" ry="5" fill="${STROKE}"/>
    <path d="M52 81 Q60 88 68 81" stroke="${STROKE}" stroke-width="4" stroke-linecap="round"/>
  `),
  duck: wrapSvg(`
    <circle cx="60" cy="56" r="32" fill="#FFE047" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M54 24 C56 14 66 14 66 24" stroke="${STROKE}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="46" cy="50" r="5" fill="${STROKE}"/><circle cx="74" cy="50" r="5" fill="${STROKE}"/>
    <ellipse cx="60" cy="68" rx="18" ry="10" fill="#FF8F38" stroke="${STROKE}" stroke-width="4.5"/>
    <ellipse cx="36" cy="62" rx="6" ry="4" fill="#FF9CA8" opacity="0.7"/>
    <ellipse cx="84" cy="62" rx="6" ry="4" fill="#FF9CA8" opacity="0.7"/>
  `),
  frog: wrapSvg(`
    <circle cx="38" cy="36" r="14" fill="#7AD969" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="82" cy="36" r="14" fill="#7AD969" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="38" cy="36" r="6" fill="#FFF"/><circle cx="38" cy="36" r="3.5" fill="${STROKE}"/>
    <circle cx="82" cy="36" r="6" fill="#FFF"/><circle cx="82" cy="36" r="3.5" fill="${STROKE}"/>
    <ellipse cx="60" cy="68" rx="40" ry="28" fill="#7AD969" stroke="${STROKE}" stroke-width="5.5"/>
    <ellipse cx="60" cy="78" rx="26" ry="14" fill="#DDF7B8"/>
    <path d="M40 68 Q60 82 80 68" stroke="${STROKE}" stroke-width="4.5" stroke-linecap="round"/>
  `),
  pig: wrapSvg(`
    <path d="M26 42 L20 22 L44 30 Z" fill="#FFA6B8" stroke="${STROKE}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M94 42 L100 22 L76 30 Z" fill="#FFA6B8" stroke="${STROKE}" stroke-width="5" stroke-linejoin="round"/>
    <circle cx="60" cy="64" r="36" fill="#FFBDD0" stroke="${STROKE}" stroke-width="5.5"/>
    <circle cx="45" cy="54" r="4.5" fill="${STROKE}"/><circle cx="75" cy="54" r="4.5" fill="${STROKE}"/>
    <ellipse cx="60" cy="72" rx="16" ry="11" fill="#FF8FA8" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="54" cy="72" r="3" fill="${STROKE}"/><circle cx="66" cy="72" r="3" fill="${STROKE}"/>
  `),
  bear: wrapSvg(`
    <circle cx="30" cy="34" r="14" fill="#B87A4B" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="90" cy="34" r="14" fill="#B87A4B" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="60" cy="64" r="36" fill="#C98A5B" stroke="${STROKE}" stroke-width="5.5"/>
    <ellipse cx="60" cy="74" rx="17" ry="13" fill="#F7DEC4"/>
    <circle cx="46" cy="56" r="4.8" fill="${STROKE}"/><circle cx="74" cy="56" r="4.8" fill="${STROKE}"/>
    <ellipse cx="60" cy="68" rx="6.5" ry="4.5" fill="${STROKE}"/>
    <path d="M52 79 Q60 85 68 79" stroke="${STROKE}" stroke-width="4" stroke-linecap="round"/>
  `),
  rabbit: wrapSvg(`
    <ellipse cx="44" cy="30" rx="10" ry="24" fill="#FFF7EE" stroke="${STROKE}" stroke-width="5"/>
    <ellipse cx="76" cy="30" rx="10" ry="24" fill="#FFF7EE" stroke="${STROKE}" stroke-width="5"/>
    <ellipse cx="44" cy="32" rx="4.5" ry="14" fill="#FFB3C1"/>
    <ellipse cx="76" cy="32" rx="4.5" ry="14" fill="#FFB3C1"/>
    <ellipse cx="60" cy="72" rx="34" ry="28" fill="#FFF7EE" stroke="${STROKE}" stroke-width="5.5"/>
    <circle cx="46" cy="66" r="4.5" fill="${STROKE}"/><circle cx="74" cy="66" r="4.5" fill="${STROKE}"/>
    <polygon points="56,74 64,74 60,79" fill="#FF8FA8"/>
    <path d="M52 84 Q60 89 68 84" stroke="${STROKE}" stroke-width="3.8" stroke-linecap="round"/>
  `),
  fish: wrapSvg(`
    <path d="M84 60 L106 38 L106 82 Z" fill="#FF8D47" stroke="${STROKE}" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="54" cy="60" rx="34" ry="24" fill="#4DC4FF" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M54 36 C60 22 72 24 70 38" fill="#FFD23F" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="36" cy="54" r="5" fill="#FFF"/><circle cx="35" cy="54" r="2.8" fill="${STROKE}"/>
    <path d="M28 66 Q36 72 44 66" stroke="${STROKE}" stroke-width="3.8" stroke-linecap="round"/>
  `),
  goose: wrapSvg(`
    <path d="M36 78 C36 62 56 60 80 62 C92 64 96 76 86 86 C72 96 40 94 36 78 Z" fill="#FFFFFF" stroke="${STROKE}" stroke-width="5"/>
    <path d="M46 70 C40 50 42 28 56 26 C64 25 68 32 64 38" fill="#FFFFFF" stroke="${STROKE}" stroke-width="11" stroke-linecap="round"/>
    <path d="M62 32 L76 36 L64 40 Z" fill="#FF8F38" stroke="${STROKE}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="56" cy="31" r="3" fill="${STROKE}"/>
  `),
  sun: wrapSvg(`
    <g stroke="#FFAE2B" stroke-width="7" stroke-linecap="round">
      <line x1="60" y1="12" x2="60" y2="24"/><line x1="60" y1="96" x2="60" y2="108"/>
      <line x1="12" y1="60" x2="24" y2="60"/><line x1="96" y1="60" x2="108" y2="60"/>
      <line x1="26" y1="26" x2="35" y2="35"/><line x1="85" y1="85" x2="94" y2="94"/>
      <line x1="94" y1="26" x2="85" y2="35"/><line x1="35" y1="85" x2="26" y2="94"/>
    </g>
    <circle cx="60" cy="60" r="28" fill="#FFD93D" stroke="${STROKE}" stroke-width="5.5"/>
    <circle cx="50" cy="56" r="3.5" fill="${STROKE}"/><circle cx="70" cy="56" r="3.5" fill="${STROKE}"/>
    <path d="M52 67 Q60 74 68 67" stroke="${STROKE}" stroke-width="4" stroke-linecap="round"/>
  `),
  moon: wrapSvg(`
    <path d="M74 22 C44 22 24 44 24 66 C24 88 46 102 74 96 C54 90 48 72 52 54 C56 38 64 28 74 22 Z" fill="#FFE169" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <circle cx="84" cy="40" r="5" fill="#FFF3B0"/>
  `),
  star: wrapSvg(`
    <path d="M60 16 L73 43 L103 47 L81 68 L86 98 L60 84 L34 98 L39 68 L17 47 L47 43 Z" fill="#FFD93D" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <circle cx="51" cy="58" r="3.5" fill="${STROKE}"/><circle cx="69" cy="58" r="3.5" fill="${STROKE}"/>
    <path d="M54 68 Q60 74 66 68" stroke="${STROKE}" stroke-width="3.8" stroke-linecap="round"/>
  `),
  water: wrapSvg(`
    <path d="M60 16 C60 16 26 56 26 76 C26 94 41 104 60 104 C79 104 94 94 94 76 C94 56 60 16 60 16 Z" fill="#4FC3FF" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M42 74 C42 62 50 52 54 46" stroke="#E0F7FF" stroke-width="5" stroke-linecap="round"/>
  `),
  wave: wrapSvg(`
    <path d="M16 74 C28 52 46 52 58 68 C70 50 92 50 104 74 L104 94 L16 94 Z" fill="#3EB8FF" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M26 82 Q44 74 60 82 T94 82" stroke="#DFF6FF" stroke-width="4.5" stroke-linecap="round"/>
  `),
  fire: wrapSvg(`
    <path d="M62 16 C76 34 94 52 90 76 C86 94 74 104 60 104 C44 104 30 92 30 74 C30 56 44 46 48 34 C54 42 56 30 62 16 Z" fill="#FF6B3D" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M60 56 C70 66 74 78 68 88 C64 94 56 94 52 88 C46 78 52 66 60 56 Z" fill="#FFD93D"/>
  `),
  mountain: wrapSvg(`
    <path d="M14 96 L48 34 L72 74 L84 54 L106 96 Z" fill="#70C27C" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M38 52 L48 34 L58 52 L50 48 L46 54 Z" fill="#FFF9F0"/>
  `),
  tree: wrapSvg(`
    <rect x="51" y="68" width="18" height="34" rx="6" fill="#A66B43" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="42" cy="54" r="22" fill="#63C66E" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="78" cy="54" r="22" fill="#63C66E" stroke="${STROKE}" stroke-width="5"/>
    <circle cx="60" cy="38" r="24" fill="#7DE082" stroke="${STROKE}" stroke-width="5"/>
  `),
  flower: wrapSvg(`
    <circle cx="60" cy="32" r="16" fill="#FF85B3" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="86" cy="52" r="16" fill="#FF85B3" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="76" cy="82" r="16" fill="#FF85B3" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="44" cy="82" r="16" fill="#FF85B3" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="34" cy="52" r="16" fill="#FF85B3" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="60" cy="60" r="18" fill="#FFD93D" stroke="${STROKE}" stroke-width="5"/>
  `),
  cloud: wrapSvg(`
    <path d="M32 86 H88 C99 86 106 78 106 68 C106 58 98 51 89 51 C87 36 74 26 59 26 C46 26 35 35 32 48 C22 49 14 57 14 68 C14 78 22 86 32 86 Z" fill="#FFFFFF" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
  `),
  car: wrapSvg(`
    <path d="M22 68 L34 42 H82 L96 68 Z" fill="#FF6B5B" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <rect x="14" y="64" width="92" height="24" rx="10" fill="#FF6B5B" stroke="${STROKE}" stroke-width="5.5"/>
    <rect x="38" y="48" width="20" height="14" rx="4" fill="#CCF2FF" stroke="${STROKE}" stroke-width="3.5"/>
    <rect x="64" y="48" width="18" height="14" rx="4" fill="#CCF2FF" stroke="${STROKE}" stroke-width="3.5"/>
    <circle cx="36" cy="88" r="11" fill="#4A342A"/><circle cx="36" cy="88" r="4.5" fill="#FFF"/>
    <circle cx="84" cy="88" r="11" fill="#4A342A"/><circle cx="84" cy="88" r="4.5" fill="#FFF"/>
  `),
  bus: wrapSvg(`
    <rect x="16" y="34" width="88" height="52" rx="12" fill="#FFD23F" stroke="${STROKE}" stroke-width="5.5"/>
    <rect x="24" y="44" width="20" height="18" rx="4" fill="#CCF2FF" stroke="${STROKE}" stroke-width="3.5"/>
    <rect x="50" y="44" width="20" height="18" rx="4" fill="#CCF2FF" stroke="${STROKE}" stroke-width="3.5"/>
    <rect x="76" y="44" width="20" height="18" rx="4" fill="#CCF2FF" stroke="${STROKE}" stroke-width="3.5"/>
    <circle cx="36" cy="88" r="10" fill="#4A342A"/><circle cx="84" cy="88" r="10" fill="#4A342A"/>
  `),
  train: wrapSvg(`
    <rect x="20" y="46" width="80" height="38" rx="10" fill="#52B6FF" stroke="${STROKE}" stroke-width="5.5"/>
    <rect x="62" y="28" width="32" height="24" rx="6" fill="#FF7A59" stroke="${STROKE}" stroke-width="5"/>
    <rect x="28" y="30" width="14" height="18" rx="4" fill="#FFD23F" stroke="${STROKE}" stroke-width="4.5"/>
    <circle cx="38" cy="86" r="10" fill="#4A342A"/><circle cx="62" cy="86" r="10" fill="#4A342A"/><circle cx="86" cy="86" r="10" fill="#4A342A"/>
  `),
  rocket: wrapSvg(`
    <path d="M60 14 C78 28 82 54 78 80 H42 C38 54 42 28 60 14 Z" fill="#FFF8EE" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M42 64 L22 86 L42 82 Z" fill="#FF6B5B" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M78 64 L98 86 L78 82 Z" fill="#FF6B5B" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="60" cy="48" r="11" fill="#58C7FF" stroke="${STROKE}" stroke-width="4.5"/>
    <path d="M50 82 L60 106 L70 82 Z" fill="#FFD23F" stroke="${STROKE}" stroke-width="4"/>
  `),
  bed: wrapSvg(`
    <rect x="18" y="54" width="84" height="34" rx="8" fill="#8C6BB1" stroke="${STROKE}" stroke-width="5"/>
    <rect x="24" y="44" width="26" height="14" rx="6" fill="#FFF6E5" stroke="${STROKE}" stroke-width="4"/>
    <path d="M18 36 V96 M102 52 V96" stroke="${STROKE}" stroke-width="6" stroke-linecap="round"/>
  `),
  drum: wrapSvg(`
    <ellipse cx="60" cy="42" rx="38" ry="14" fill="#FFF3D6" stroke="${STROKE}" stroke-width="5"/>
    <path d="M22 42 V78 C22 88 98 88 98 78 V42" fill="#FF6B5B" stroke="${STROKE}" stroke-width="5"/>
    <path d="M26 52 L42 74 L60 54 L78 74 L94 52" stroke="#FFD93D" stroke-width="5" stroke-linejoin="round"/>
  `),
  candy: wrapSvg(`
    <path d="M24 60 L10 44 V76 Z" fill="#FF8CC6" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M96 60 L110 44 V76 Z" fill="#FF8CC6" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <circle cx="60" cy="60" r="28" fill="#FF699B" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M44 46 C54 38 72 48 68 62 C64 74 48 72 48 60" stroke="#FFF6E5" stroke-width="5" stroke-linecap="round"/>
  `),
  chest: wrapSvg(`
    <rect x="20" y="46" width="80" height="50" rx="10" fill="#E3934B" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M20 56 C20 34 100 34 100 56 Z" fill="#F2AE57" stroke="${STROKE}" stroke-width="5.5"/>
    <rect x="52" y="48" width="16" height="22" rx="4" fill="#FFD93D" stroke="${STROKE}" stroke-width="4"/>
  `),
  trophy: wrapSvg(`
    <path d="M32 26 H88 V52 C88 70 76 80 60 80 C44 80 32 70 32 52 Z" fill="#FFD93D" stroke="${STROKE}" stroke-width="5.5"/>
    <rect x="52" y="80" width="16" height="14" fill="#F2AE2E" stroke="${STROKE}" stroke-width="4.5"/>
    <rect x="36" y="92" width="48" height="10" rx="5" fill="#C97B36" stroke="${STROKE}" stroke-width="4.5"/>
  `),
};

export function renderArt(artId: string, cls = 'v3-art-svg'): string {
  const synced = syncedIconMap[artId];
  if (synced) {
    return `<img class="${cls} v3-art-3d" src="${iconBaseUrl}${synced}" alt="" draggable="false" />`;
  }
  return VECTOR_ARTS[artId] ?? VECTOR_ARTS.star!;
}

export function renderShapeSvg(
  shape: 'circle' | 'square' | 'triangle' | 'star' | 'heart' | 'diamond',
  color: string,
  hollow = false
): string {
  const fill = hollow ? 'rgba(74, 52, 42, 0.14)' : color;
  const dash = hollow ? 'stroke-dasharray="9 7"' : '';
  const sw = hollow ? 5 : 6;
  let path = '';
  switch (shape) {
    case 'circle':
      path = `<circle cx="60" cy="60" r="42" fill="${fill}" stroke="${STROKE}" stroke-width="${sw}" ${dash}/>`;
      break;
    case 'square':
      path = `<rect x="20" y="20" width="80" height="80" rx="14" fill="${fill}" stroke="${STROKE}" stroke-width="${sw}" ${dash}/>`;
      break;
    case 'triangle':
      path = `<path d="M60 16 L104 98 H16 Z" fill="${fill}" stroke="${STROKE}" stroke-width="${sw}" stroke-linejoin="round" ${dash}/>`;
      break;
    case 'star':
      path = `<path d="M60 14 L73 43 L104 47 L81 68 L87 100 L60 84 L33 100 L39 68 L16 47 L47 43 Z" fill="${fill}" stroke="${STROKE}" stroke-width="${sw}" stroke-linejoin="round" ${dash}/>`;
      break;
    case 'heart':
      path = `<path d="M60 98 C22 72 16 48 26 32 C35 18 52 22 60 36 C68 22 85 18 94 32 C104 48 98 72 60 98 Z" fill="${fill}" stroke="${STROKE}" stroke-width="${sw}" stroke-linejoin="round" ${dash}/>`;
      break;
    case 'diamond':
      path = `<path d="M60 14 L102 60 L60 106 L18 60 Z" fill="${fill}" stroke="${STROKE}" stroke-width="${sw}" stroke-linejoin="round" ${dash}/>`;
      break;
  }
  return wrapSvg(path, 'v3-shape-svg');
}

export type DoudouMood = 'idle' | 'happy' | 'curious' | 'talk' | 'celebrate';

/** Living Doudou fox mascot with animated ears, eyes (look-tracking via CSS vars), and mouth. */
export function renderDoudouSvg(mood: DoudouMood = 'idle'): string {
  const mouth =
    mood === 'happy' || mood === 'celebrate'
      ? `<path d="M46 76 Q60 90 74 76 Z" fill="#FF7C8B" stroke="${STROKE}" stroke-width="4" stroke-linejoin="round"/>`
      : mood === 'talk'
      ? `<ellipse class="v3-fox-mouth-talk" cx="60" cy="80" rx="10" ry="7" fill="#FF7C8B" stroke="${STROKE}" stroke-width="4"/>`
      : mood === 'curious'
      ? `<circle cx="60" cy="80" r="6" fill="#FF7C8B" stroke="${STROKE}" stroke-width="4"/>`
      : `<path d="M51 77 Q60 84 69 77" stroke="${STROKE}" stroke-width="4.2" stroke-linecap="round"/>`;

  return `<svg class="v3-doudou-svg is-${mood}" viewBox="0 0 120 120" fill="none" aria-hidden="true">
    <path class="v3-fox-ear-l" d="M24 52 L16 14 L50 32 Z" fill="#F08A4B" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M24 44 L22 24 L40 34 Z" fill="#FFD7B5"/>
    <path class="v3-fox-ear-r" d="M96 52 L104 14 L70 32 Z" fill="#F08A4B" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M96 44 L98 24 L80 34 Z" fill="#FFD7B5"/>
    <path d="M20 62 C20 38 38 28 60 28 C82 28 100 38 100 62 C100 88 82 102 60 102 C38 102 20 88 20 62 Z" fill="#F08A4B" stroke="${STROKE}" stroke-width="5.5"/>
    <path d="M26 74 C36 62 48 64 60 66 C72 64 84 62 94 74 C90 92 76 100 60 100 C44 100 30 92 26 74 Z" fill="#FFF7E6"/>
    <g class="v3-fox-eyes">
      <circle cx="44" cy="58" r="7" fill="#FFF" stroke="${STROKE}" stroke-width="3.5"/>
      <circle class="v3-pupil" cx="44" cy="58" r="4" fill="${STROKE}"/>
      <circle cx="76" cy="58" r="7" fill="#FFF" stroke="${STROKE}" stroke-width="3.5"/>
      <circle class="v3-pupil" cx="76" cy="58" r="4" fill="${STROKE}"/>
    </g>
    <ellipse cx="32" cy="70" rx="6.5" ry="4" fill="#F7A6A0" opacity="0.8"/>
    <ellipse cx="88" cy="70" rx="6.5" ry="4" fill="#F7A6A0" opacity="0.8"/>
    <ellipse cx="60" cy="69" rx="6.5" ry="4.5" fill="${STROKE}"/>
    ${mouth}
  </svg>`;
}

/** Green fuzzy monster Gulu for FeedMonsterScene. */
export function renderGuluSvg(state: 'idle' | 'open' | 'happy' | 'curious' = 'idle'): string {
  const eyes =
    state === 'happy'
      ? `<path d="M40 52 Q47 42 54 52" stroke="${STROKE}" stroke-width="5" stroke-linecap="round"/>
         <path d="M66 52 Q73 42 80 52" stroke="${STROKE}" stroke-width="5" stroke-linecap="round"/>`
      : `<circle cx="46" cy="52" r="9" fill="#FFF" stroke="${STROKE}" stroke-width="4"/>
         <circle cx="46" cy="52" r="4.5" fill="${STROKE}"/>
         <circle cx="74" cy="52" r="9" fill="#FFF" stroke="${STROKE}" stroke-width="4"/>
         <circle cx="74" cy="52" r="4.5" fill="${STROKE}"/>`;
  const mouth =
    state === 'open'
      ? `<ellipse cx="60" cy="80" rx="22" ry="16" fill="#D94B64" stroke="${STROKE}" stroke-width="5"/>
         <rect x="48" y="65" width="9" height="8" rx="2" fill="#FFF" stroke="${STROKE}" stroke-width="3"/>
         <rect x="63" y="65" width="9" height="8" rx="2" fill="#FFF" stroke="${STROKE}" stroke-width="3"/>`
      : state === 'happy'
      ? `<path d="M40 76 Q60 94 80 76 Z" fill="#FF7C8B" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>`
      : state === 'curious'
      ? `<circle cx="60" cy="78" r="7" fill="#FF8FA8" stroke="${STROKE}" stroke-width="4.5"/>`
      : `<path d="M44 76 Q60 86 76 76" stroke="${STROKE}" stroke-width="5" stroke-linecap="round"/>`;

  return `<svg class="v3-gulu-svg is-${state}" viewBox="0 0 120 120" fill="none" aria-hidden="true">
    <path d="M36 28 L28 12 L46 22 Z" fill="#FFD93D" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M84 28 L92 12 L74 22 Z" fill="#FFD93D" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M22 68 C20 36 38 22 60 22 C82 22 100 36 98 68 C96 96 82 106 60 106 C38 106 24 96 22 68 Z" fill="#6BCB77" stroke="${STROKE}" stroke-width="5.5"/>
    <ellipse cx="60" cy="84" rx="28" ry="18" fill="#B6F0B0" opacity="0.65"/>
    ${eyes}
    ${mouth}
  </svg>`;
}

/** 5-stage Pet Egg -> Hatched Crown Monster (FeedTheMonsterJS-inspired progression). */
export function renderPetStageSvg(stage: PetStage): string {
  if (stage === 0) {
    return wrapSvg(`
      <path d="M60 18 C84 18 96 52 94 76 C92 98 76 106 60 106 C44 106 28 98 26 76 C24 52 36 18 60 18 Z" fill="#FFF3D1" stroke="${STROKE}" stroke-width="5.5"/>
      <circle cx="44" cy="60" r="9" fill="#FF9CA8"/><circle cx="76" cy="52" r="7" fill="#6FD2FF"/><circle cx="64" cy="82" r="10" fill="#7CE08A"/>
    `, 'v3-pet-svg');
  }
  if (stage === 1) {
    return wrapSvg(`
      <path d="M60 18 C84 18 96 52 94 76 C92 98 76 106 60 106 C44 106 28 98 26 76 C24 52 36 18 60 18 Z" fill="#FFE8B5" stroke="${STROKE}" stroke-width="5.5"/>
      <path d="M30 62 L46 52 L58 66 L74 50 L92 64" stroke="${STROKE}" stroke-width="5.5" stroke-linejoin="round"/>
      <circle cx="48" cy="40" r="5" fill="#FF8A4C"/><circle cx="72" cy="82" r="7" fill="#6FD2FF"/>
    `, 'v3-pet-svg');
  }
  const crown =
    stage >= 4
      ? `<path d="M38 24 L46 8 L60 20 L74 8 L82 24 Z" fill="#FFD93D" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>`
      : '';
  const bodyColor = stage === 2 ? '#7AE2A0' : stage === 3 ? '#5AC8FA' : '#B784FF';
  return wrapSvg(`
    ${crown}
    <path d="M24 68 C22 38 40 24 60 24 C80 24 98 38 96 68 C94 96 80 104 60 104 C40 104 26 96 24 68 Z" fill="${bodyColor}" stroke="${STROKE}" stroke-width="5.5"/>
    <circle cx="46" cy="56" r="8" fill="#FFF" stroke="${STROKE}" stroke-width="4"/><circle cx="46" cy="56" r="4" fill="${STROKE}"/>
    <circle cx="74" cy="56" r="8" fill="#FFF" stroke="${STROKE}" stroke-width="4"/><circle cx="74" cy="56" r="4" fill="${STROKE}"/>
    <path d="M46 76 Q60 90 74 76 Z" fill="#FF7C8B" stroke="${STROKE}" stroke-width="4.5" stroke-linejoin="round"/>
    <ellipse cx="32" cy="70" rx="6" ry="4" fill="#FF9CA8" opacity="0.8"/>
    <ellipse cx="88" cy="70" rx="6" ry="4" fill="#FF9CA8" opacity="0.8"/>
  `, 'v3-pet-svg');
}
