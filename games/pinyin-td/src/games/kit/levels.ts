/**
 * 分龄配置：3-4 / 4-5 / 5-6 三档。
 *
 * 依据：
 * - 皮亚杰前运算阶段：一次只变一个维度、具体形象、允许重来；
 * - 蒙台梭利：自纠正、提示可选、单次时长短；
 * - 教育部《3-6 岁儿童学习与发展指南》：语言领域按三档描述典型表现。
 */
import type { KidLevel } from '@/games/kit/save';

export interface LevelProfile {
  /** 家长页显示名 */
  label: string;
  /** 大厅副标题 */
  tagline: string;
  /** 一次最多几个选项 */
  maxOptions: number;
  /** 小游戏单局轮数 */
  rounds: number;
  /** 语音播放速率（1 = 正常） */
  voiceRate: number;
  /** 手势停留时间倍率 */
  dwellScale: number;
  /** 磁吸半径（px） */
  snapRadius: number;
  /** 答错几次给提示 */
  hintAfter: number;
  /** 小游戏开放列表 */
  games: string[];
  /** 开口任务形态 */
  speakMode: 'word' | 'syllable' | 'say';
  /** 每日目标（分钟 / 开口次数） */
  dailyMinutes: number;
  dailySpeak: number;
}

export const LEVEL_PROFILE: Record<'junior' | 'middle' | 'senior', LevelProfile> = {
  junior: {
    label: '小班 · 3-4 岁',
    tagline: '慢慢来，先听懂，再开口',
    maxOptions: 2,
    rounds: 4,
    voiceRate: 0.85,
    dwellScale: 1.25,
    snapRadius: 130,
    hintAfter: 1,
    games: ['whack', 'memory', 'shadow'],
    speakMode: 'word',
    dailyMinutes: 5,
    dailySpeak: 5,
  },
  middle: {
    label: '中班 · 4-5 岁',
    tagline: '听清声音，说出名字',
    maxOptions: 2,
    rounds: 5,
    voiceRate: 0.95,
    dwellScale: 1,
    snapRadius: 112,
    hintAfter: 2,
    games: ['whack', 'memory', 'shadow', 'puzzle', 'pinyin'],
    speakMode: 'syllable',
    dailyMinutes: 8,
    dailySpeak: 8,
  },
  senior: {
    label: '大班 · 5-6 岁',
    tagline: '拼一拼，说完整',
    maxOptions: 3,
    rounds: 6,
    voiceRate: 1,
    dwellScale: 0.8,
    snapRadius: 92,
    hintAfter: 3,
    games: ['whack', 'memory', 'shadow', 'puzzle', 'pinyin'],
    speakMode: 'say',
    dailyMinutes: 12,
    dailySpeak: 10,
  },
};

export function profileOf(level: KidLevel): LevelProfile {
  if (level === 'grade1') return LEVEL_PROFILE.senior;
  return LEVEL_PROFILE[level] ?? LEVEL_PROFILE.middle;
}

export function levelLabel(level: KidLevel): string {
  return profileOf(level).label;
}

/** 题目选项是否超出该档位（供题库过滤） */
export function fitsLevel(optionCount: number, level: KidLevel): boolean {
  return optionCount <= profileOf(level).maxOptions;
}
