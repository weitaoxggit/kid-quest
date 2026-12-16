import type { ToneNumber } from '../learn/TonePath';

export interface ToneItem {
  id: string;
  tone: ToneNumber;
  vowel: string;
  /** Marked vowel printed cleanly on the wooden slide sign (e.g. ā / á / ǎ / à) */
  marked: string;
  audioPath: string;
  rhymeAudio: string;
  rhymeText: string;
  slideColor: number;
  slideShadow: number;
}

const TONE_META: Record<
  ToneNumber,
  { rhymeAudio: string; rhymeText: string; color: number; shadow: number }
> = {
  1: {
    rhymeAudio: 'tts-v5/v5_slide_t1.mp3',
    rhymeText: '一声平，高高平平向前飞！',
    color: 0xff9552,
    shadow: 0xc95e22,
  },
  2: {
    rhymeAudio: 'tts-v5/v5_slide_t2.mp3',
    rhymeText: '二声扬，顺着山坡往上爬！',
    color: 0x4db5ff,
    shadow: 0x247cc2,
  },
  3: {
    rhymeAudio: 'tts-v5/v5_slide_t3.mp3',
    rhymeText: '三声拐弯，先往下再往上！',
    color: 0x55cc88,
    shadow: 0x2b9459,
  },
  4: {
    rhymeAudio: 'tts-v5/v5_slide_t4.mp3',
    rhymeText: '四声降，咻的一下往下滑！',
    color: 0xff6e9a,
    shadow: 0xc73b69,
  },
};

const mk = (tone: ToneNumber, vowel: string, marked: string, audioPath: string): ToneItem => {
  const m = TONE_META[tone];
  return {
    id: `tone_${vowel}${tone}`,
    tone,
    vowel,
    marked,
    audioPath,
    rhymeAudio: m.rhymeAudio,
    rhymeText: m.rhymeText,
    slideColor: m.color,
    slideShadow: m.shadow,
  };
};

/** 16 verified 4-tone items covering a / o / e / i (100% local offline MP3s). */
export const TONE_ITEMS: ToneItem[] = [
  mk(1, 'a', 'ā', 'phonics/py_a1.mp3'),
  mk(2, 'a', 'á', 'phonics/py_a2.mp3'),
  mk(3, 'a', 'ǎ', 'phonics/py_a3.mp3'),
  mk(4, 'a', 'à', 'phonics/py_a4.mp3'),
  mk(1, 'o', 'ō', 'tts-v5/v5_tone_o1.mp3'),
  mk(2, 'o', 'ó', 'tts-v5/v5_tone_o2.mp3'),
  mk(3, 'o', 'ǒ', 'tts-v5/v5_tone_o3.mp3'),
  mk(4, 'o', 'ò', 'tts-v5/v5_tone_o4.mp3'),
  mk(1, 'e', 'ē', 'tts-v5/v5_tone_e1.mp3'),
  mk(2, 'e', 'é', 'tts-v5/v5_tone_e2.mp3'),
  mk(3, 'e', 'ě', 'tts-v5/v5_tone_e3.mp3'),
  mk(4, 'e', 'è', 'tts-v5/v5_tone_e4.mp3'),
  mk(1, 'i', 'ī', 'tts-v5/v5_tone_i1.mp3'),
  mk(2, 'i', 'í', 'tts-v5/v5_tone_i2.mp3'),
  mk(3, 'i', 'ǐ', 'tts-v5/v5_tone_i3.mp3'),
  mk(4, 'i', 'ì', 'tts-v5/v5_tone_i4.mp3'),
];
