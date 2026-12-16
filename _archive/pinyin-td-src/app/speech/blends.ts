/**
 * 拼读音频分段表。
 *
 * 为什么不直接播一句"玻，啊，爸"：
 * - TTS 会把三个字都读成完整音节，听不出"声母轻短、韵母响亮"的拼读感；
 * - 音节声调必须是第一声（八/趴/妈），否则孩子会把 bà 当成拼读结果。
 *
 * 播放层按 "声母(短促) → 韵母(拉长) → 音节(清楚)" 依次播放，
 * 段间留 220-380ms，接近课堂上的两拼法节奏。
 */
export interface BlendPart {
  id: string;
  /** 播放速率：>1 更短促，<1 更清楚 */
  rate?: number;
  volume?: number;
  /** 本段结束后到下一段的间隔 */
  gapMs?: number;
}

function parts(initial: string, final: string, syllable: string): BlendPart[] {
  return [
    { id: initial, rate: 1.32, volume: 0.82, gapMs: 240 },
    { id: final, rate: 0.86, volume: 1, gapMs: 420 },
    { id: syllable, rate: 0.82, volume: 1, gapMs: 0 },
  ];
}

export const BLEND_PARTS: Record<string, BlendPart[]> = {
  blend_ba: parts('py_b', 'py_a', 'syl_ba'),
  blend_pa: parts('py_p', 'py_a', 'syl_pa'),
  blend_ma: parts('py_m', 'py_a', 'syl_ma'),
  blend_bo: parts('py_b', 'py_o', 'syl_bo'),
  blend_po: parts('py_p', 'py_o', 'syl_po'),
  blend_mi: parts('py_m', 'py_i', 'syl_mi'),
  blend_ni: parts('py_n', 'py_i', 'syl_ni'),
  blend_da: parts('py_d', 'py_a', 'syl_da'),
  blend_ta: parts('py_t', 'py_a', 'syl_ta'),
  blend_la: parts('py_l', 'py_a', 'syl_la'),
  blend_gu: parts('py_g', 'py_u', 'syl_gu'),
  blend_ku: parts('py_k', 'py_u', 'syl_ku'),
  blend_hu: parts('py_h', 'py_u', 'syl_hu'),
};

/** 拼读音节 → 显示字样（用于合成动画） */
export const BLEND_LABEL: Record<string, { initial: string; final: string; syllable: string }> = {
  blend_ba: { initial: 'b', final: 'a', syllable: 'ba' },
  blend_pa: { initial: 'p', final: 'a', syllable: 'pa' },
  blend_ma: { initial: 'm', final: 'a', syllable: 'ma' },
  blend_bo: { initial: 'b', final: 'o', syllable: 'bo' },
  blend_po: { initial: 'p', final: 'o', syllable: 'po' },
  blend_mi: { initial: 'm', final: 'i', syllable: 'mi' },
  blend_ni: { initial: 'n', final: 'i', syllable: 'ni' },
  blend_da: { initial: 'd', final: 'a', syllable: 'da' },
  blend_ta: { initial: 't', final: 'a', syllable: 'ta' },
  blend_la: { initial: 'l', final: 'a', syllable: 'la' },
  blend_gu: { initial: 'g', final: 'u', syllable: 'gu' },
  blend_ku: { initial: 'k', final: 'u', syllable: 'ku' },
  blend_hu: { initial: 'h', final: 'u', syllable: 'hu' },
};
