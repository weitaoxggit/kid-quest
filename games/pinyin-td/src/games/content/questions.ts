/**
 * 题库（中班/大班，一年级预留）。
 * 每个题目对应一条预生成 TTS（speakId），选项为 emoji 或字母/数字。
 */

export type KidLevel = 'middle' | 'senior' | 'grade1';

export interface QuizOption {
  label: string;
  emoji?: string;
}

export interface QuizQuestion {
  id: string;
  level: KidLevel;
  topic: 'pinyin' | 'letter' | 'number' | 'word';
  /** 预生成 TTS id（见 tools/tts/manifest.csv） */
  speakId: string;
  /** 屏幕上的题干（家长/识字孩子可读） */
  prompt: string;
  options: QuizOption[];
  answer: number;
}

export const QUESTIONS: QuizQuestion[] = [
  // ===== 中班：听音选字母（二选一）=====
  { id: 'py-b', level: 'middle', topic: 'pinyin', speakId: 'py_b', prompt: '听一听，哪个是 b？', options: [{ label: 'b' }, { label: 'p' }], answer: 0 },
  { id: 'py-p', level: 'middle', topic: 'pinyin', speakId: 'py_p', prompt: '听一听，哪个是 p？', options: [{ label: 'p' }, { label: 'b' }], answer: 0 },
  { id: 'py-m', level: 'middle', topic: 'pinyin', speakId: 'py_m', prompt: '听一听，哪个是 m？', options: [{ label: 'm' }, { label: 'f' }], answer: 0 },
  { id: 'py-f', level: 'middle', topic: 'pinyin', speakId: 'py_f', prompt: '听一听，哪个是 f？', options: [{ label: 'f' }, { label: 'm' }], answer: 0 },
  { id: 'py-d', level: 'middle', topic: 'pinyin', speakId: 'py_d', prompt: '听一听，哪个是 d？', options: [{ label: 'd' }, { label: 't' }], answer: 0 },
  { id: 'py-t', level: 'middle', topic: 'pinyin', speakId: 'py_t', prompt: '听一听，哪个是 t？', options: [{ label: 't' }, { label: 'd' }], answer: 0 },
  { id: 'py-n', level: 'middle', topic: 'pinyin', speakId: 'py_n', prompt: '听一听，哪个是 n？', options: [{ label: 'n' }, { label: 'l' }], answer: 0 },
  { id: 'py-l', level: 'middle', topic: 'pinyin', speakId: 'py_l', prompt: '听一听，哪个是 l？', options: [{ label: 'l' }, { label: 'n' }], answer: 0 },
  // 单韵母
  { id: 'py-a', level: 'middle', topic: 'pinyin', speakId: 'py_a', prompt: '听一听，哪个是 a？', options: [{ label: 'a' }, { label: 'o' }], answer: 0 },
  { id: 'py-o', level: 'middle', topic: 'pinyin', speakId: 'py_o', prompt: '听一听，哪个是 o？', options: [{ label: 'o' }, { label: 'e' }], answer: 0 },
  { id: 'py-e', level: 'middle', topic: 'pinyin', speakId: 'py_e', prompt: '听一听，哪个是 e？', options: [{ label: 'e' }, { label: 'a' }], answer: 0 },
  { id: 'py-i', level: 'middle', topic: 'pinyin', speakId: 'py_i', prompt: '听一听，哪个是 i？', options: [{ label: 'i' }, { label: 'u' }], answer: 0 },
  // 听音选图（词语）
  { id: 'w-apple', level: 'middle', topic: 'word', speakId: 'word_apple', prompt: '听一听，哪个是苹果？', options: [{ label: '苹果', emoji: '🍎' }, { label: '香蕉', emoji: '🍌' }], answer: 0 },
  { id: 'w-banana', level: 'middle', topic: 'word', speakId: 'word_banana', prompt: '听一听，哪个是香蕉？', options: [{ label: '香蕉', emoji: '🍌' }, { label: '葡萄', emoji: '🍇' }], answer: 0 },
  { id: 'w-cat', level: 'middle', topic: 'word', speakId: 'word_cat', prompt: '听一听，哪个是小猫？', options: [{ label: '小猫', emoji: '🐱' }, { label: '小狗', emoji: '🐶' }], answer: 0 },
  { id: 'w-dog', level: 'middle', topic: 'word', speakId: 'word_dog', prompt: '听一听，哪个是小狗？', options: [{ label: '小狗', emoji: '🐶' }, { label: '小猫', emoji: '🐱' }], answer: 0 },
  { id: 'w-elephant', level: 'middle', topic: 'word', speakId: 'word_elephant', prompt: '听一听，哪个是大象？', options: [{ label: '大象', emoji: '🐘' }, { label: '兔子', emoji: '🐰' }], answer: 0 },
  { id: 'w-rabbit', level: 'middle', topic: 'word', speakId: 'word_rabbit', prompt: '听一听，哪个是兔子？', options: [{ label: '兔子', emoji: '🐰' }, { label: '大象', emoji: '🐘' }], answer: 0 },
  { id: 'w-fish', level: 'middle', topic: 'word', speakId: 'word_fish', prompt: '听一听，哪个是小鱼？', options: [{ label: '小鱼', emoji: '🐟' }, { label: '葡萄', emoji: '🍇' }], answer: 0 },
  { id: 'w-grape', level: 'middle', topic: 'word', speakId: 'word_grape', prompt: '听一听，哪个是葡萄？', options: [{ label: '葡萄', emoji: '🍇' }, { label: '苹果', emoji: '🍎' }], answer: 0 },
  // 数字
  { id: 'n-3', level: 'middle', topic: 'number', speakId: 'num_3', prompt: '听一听，哪个是三？', options: [{ label: '3' }, { label: '5' }], answer: 0 },
  { id: 'n-7', level: 'middle', topic: 'number', speakId: 'num_7', prompt: '听一听，哪个是七？', options: [{ label: '7' }, { label: '2' }], answer: 0 },
  { id: 'n-9', level: 'middle', topic: 'number', speakId: 'num_9', prompt: '听一听，哪个是九？', options: [{ label: '9' }, { label: '6' }], answer: 0 },

  // ===== 大班：三选一（听音/拼读/数字）=====
  { id: 's-py-b', level: 'senior', topic: 'pinyin', speakId: 'py_b', prompt: '听一听，哪个是 b？', options: [{ label: 'b' }, { label: 'p' }, { label: 'd' }], answer: 0 },
  { id: 's-py-p', level: 'senior', topic: 'pinyin', speakId: 'py_p', prompt: '听一听，哪个是 p？', options: [{ label: 'p' }, { label: 'b' }, { label: 'q' }], answer: 0 },
  { id: 's-py-m', level: 'senior', topic: 'pinyin', speakId: 'py_m', prompt: '听一听，哪个是 m？', options: [{ label: 'm' }, { label: 'f' }, { label: 'n' }], answer: 0 },
  { id: 's-py-f', level: 'senior', topic: 'pinyin', speakId: 'py_f', prompt: '听一听，哪个是 f？', options: [{ label: 'f' }, { label: 'm' }, { label: 't' }], answer: 0 },
  { id: 's-py-d', level: 'senior', topic: 'pinyin', speakId: 'py_d', prompt: '听一听，哪个是 d？', options: [{ label: 'd' }, { label: 't' }, { label: 'b' }], answer: 0 },
  { id: 's-py-a', level: 'senior', topic: 'pinyin', speakId: 'py_a', prompt: '听一听，哪个是 a？', options: [{ label: 'a' }, { label: 'o' }, { label: 'e' }], answer: 0 },
  { id: 's-py-e', level: 'senior', topic: 'pinyin', speakId: 'py_e', prompt: '听一听，哪个是 e？', options: [{ label: 'e' }, { label: 'a' }, { label: 'i' }], answer: 0 },
  { id: 's-w-apple', level: 'senior', topic: 'word', speakId: 'word_apple', prompt: '听一听，哪个是苹果？', options: [{ label: '苹果', emoji: '🍎' }, { label: '香蕉', emoji: '🍌' }, { label: '葡萄', emoji: '🍇' }], answer: 0 },
  { id: 's-w-cat', level: 'senior', topic: 'word', speakId: 'word_cat', prompt: '听一听，哪个是小猫？', options: [{ label: '小猫', emoji: '🐱' }, { label: '小狗', emoji: '🐶' }, { label: '兔子', emoji: '🐰' }], answer: 0 },
  { id: 's-n-3', level: 'senior', topic: 'number', speakId: 'num_3', prompt: '听一听，哪个是三？', options: [{ label: '3' }, { label: '5' }, { label: '8' }], answer: 0 },
  { id: 's-n-7', level: 'senior', topic: 'number', speakId: 'num_7', prompt: '听一听，哪个是七？', options: [{ label: '7' }, { label: '2' }, { label: '9' }], answer: 0 },
];

/** 所有需要预加载的 TTS id */
export const ALL_SPEAK_IDS: string[] = [
  ...new Set(QUESTIONS.map((q) => q.speakId)),
];

export function questionsForLevel(level: KidLevel): QuizQuestion[] {
  const pool = QUESTIONS.filter((q) =>
    level === 'senior' ? q.level === 'senior' : q.level === 'middle'
  );
  const arr = [...pool];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
