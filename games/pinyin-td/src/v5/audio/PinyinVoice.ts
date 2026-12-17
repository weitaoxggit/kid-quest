import catalog from '../balloon/catalog.json';
import m01 from '../balloon/m01.json';

export const pinyinVoices = {
  original: '原版录音',
  m01: '真人男声 M01',
  female: '合成女声',
  male: '合成男声',
  ai: '本地 AI',
};
export type PinyinVoice = keyof typeof pinyinVoices;
const preferenceKey = 'kid-quest.pinyinVoice';
let current: PinyinVoice = 'original';

export function preferredVoice(): PinyinVoice {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved && Object.prototype.hasOwnProperty.call(pinyinVoices, saved)) return saved as PinyinVoice;
  } catch { /* 禁止存储时，游戏内仍可切换。 */ }
  return current;
}

export function saveVoice(voice: PinyinVoice): void {
  current = voice;
  try { localStorage.setItem(preferenceKey, voice); } catch { /* 仅本次使用。 */ }
}

// 只替换带调拼音。角色对白、单独的声母和其他音效保持原声。
export function pinyinSource(voice: PinyinVoice, key: string): string | undefined {
  if (voice === 'm01') {
    return Object.prototype.hasOwnProperty.call(m01, key) ? 'balloon/m01/' + key + '.wav' : undefined;
  }
  if (!catalog[voice].includes(key)) return undefined;
  return voice === 'original' ? 'audio/phonics/py_' + key + '.mp3' : 'balloon/' + voice + '/' + key + '.mp3';
}
