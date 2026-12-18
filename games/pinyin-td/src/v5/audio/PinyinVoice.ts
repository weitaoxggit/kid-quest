import catalog from '../balloon/catalog.json';
import m01 from '../balloon/m01.json';
import guide from '../balloon/guide.json';

export const pinyinVoices = {
  ai: '豆豆老师',
  original: '原版录音',
  m01: '真人男声 M01',
  female: '合成女声',
  male: '合成男声',
};
export type PinyinVoice = keyof typeof pinyinVoices;
// 新版默认使用同一位老师。旧版的试听选择不覆盖新版课堂。
const preferenceKey = 'kid-quest.pinyinVoice.v2';
let current: PinyinVoice = 'ai';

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

// 音库明确选了某个版本时，缺音交给界面提示。
export function pinyinSource(voice: PinyinVoice, key: string): string | undefined {
  if (voice === 'm01') {
    return Object.prototype.hasOwnProperty.call(m01, key) ? 'balloon/m01/' + key + '.wav' : undefined;
  }
  if (!catalog[voice].includes(key)) return undefined;
  return voice === 'original' ? 'audio/phonics/py_' + key + '.mp3' : 'balloon/' + voice + '/' + key + '.mp3';
}

// 只接管拼音教学清单。地图、汉字、数数等场景的角色台词仍由原播放器处理。
export function teachingSource(path: string, voice = preferredVoice()): string | undefined {
  // ong 是独立韵母，原声文件读成 wēng，不作为单字音收录。
  if (path === 'phonics/py_ong1.mp3') return 'balloon/guide/final_ong.mp3';
  const phonics = /^phonics\/py_([a-z]+[1-4])\.mp3$/.exec(path);
  if (phonics) return pinyinSource(voice, phonics[1]);
  if (voice !== 'ai') return undefined;
  const vowel = /^phonics\/py_([aoeiuv])\.mp3$/.exec(path);
  if (vowel) return pinyinSource('ai', vowel[1] + '1');
  const whole = /^phonics\/py_whole_([a-z]+)\.mp3$/.exec(path);
  if (whole) return pinyinSource('ai', whole[1] + (whole[1] === 'ri' ? '4' : '1'));
  const match = /^(?:tts-v5\/|v52\/|phonics\/py_)([a-z0-9_]+)\.mp3$/i.exec(path);
  if (match && guide.includes(match[1])) return 'balloon/guide/' + match[1] + '.mp3';
  return undefined;
}
