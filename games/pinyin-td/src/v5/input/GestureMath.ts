export interface Landmark3D {
  x: number;
  y: number;
  z?: number;
}

export interface Point2D {
  x: number;
  y: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

class LowPass {
  private y = 0;
  private ready = false;

  filter(x: number, alpha: number): number {
    if (!this.ready) {
      this.ready = true;
      this.y = x;
      return x;
    }
    this.y = alpha * x + (1 - alpha) * this.y;
    return this.y;
  }

  reset(): void {
    this.ready = false;
  }
}

/**
 * 1€ adaptive low-pass filter: ultra-steady when a toddler's hand hovers,
 * yet zero-lag when they swing fast across the screen.
 */
export class OneEuroFilter {
  private readonly xF = new LowPass();
  private readonly dxF = new LowPass();
  private lastX = 0;
  private lastT = 0;
  private ready = false;

  constructor(
    private readonly minCutoff = 1.6,
    private readonly beta = 12.0,
    private readonly dCutoff = 1.2
  ) {}

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, tSec: number): number {
    if (!this.ready) {
      this.ready = true;
      this.lastX = x;
      this.lastT = tSec;
      return this.xF.filter(x, 1);
    }
    const dt = clamp(tSec - this.lastT, 1 / 120, 0.2);
    const dx = (x - this.lastX) / dt;
    const edx = this.dxF.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const out = this.xF.filter(x, this.alpha(cutoff, dt));
    this.lastX = x;
    this.lastT = tSec;
    return out;
  }

  reset(): void {
    this.ready = false;
    this.xF.reset();
    this.dxF.reset();
  }
}

/**
 * Ergonomic chest-level comfort box mapping: expands the natural mid-frame hand zone
 * around (0.50, 0.55) so 3–6 yr arms can comfortably reach all 4 edges without straining.
 */
export function applyComfortMap(nx: number, ny: number, gain = 1.65): Point2D {
  const x = clamp(0.5 + (nx - 0.5) * gain, 0, 1);
  const y = clamp(0.5 + (ny - 0.55) * gain, 0, 1);
  return { x, y };
}

/**
 * Robust curl-based raised finger counter (0..5) for 21-point MediaPipe hand landmarks.
 */
export function countRaisedFingers(lms: Landmark3D[]): 0 | 1 | 2 | 3 | 4 | 5 {
  if (lms.length < 21) return 0;
  const wrist = lms[0]!;
  const palmCenter = lms[9]!;
  const palmSize = Math.max(0.035, Math.hypot(wrist.x - palmCenter.x, wrist.y - palmCenter.y));

  let raised = 0;

  // 4 long fingers: compare tip-to-wrist vs PIP-to-wrist distance (orientation invariant)
  const fingerPairs: Array<[number, number]> = [
    [8, 6],   // index
    [12, 10], // middle
    [16, 14], // ring
    [20, 18], // pinky
  ];
  for (const [tipId, pipId] of fingerPairs) {
    const tip = lms[tipId]!;
    const pip = lms[pipId]!;
    const tipDist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
    const pipDist = Math.hypot(pip.x - wrist.x, pip.y - wrist.y);
    if (tipDist > pipDist + palmSize * 0.16) {
      raised += 1;
    }
  }

  // Thumb: tip (4) extended well away from index MCP (5) & pinky MCP (17)
  const thumbTip = lms[4]!;
  const thumbIp = lms[3]!;
  const indexMcp = lms[5]!;
  const pinkyMcp = lms[17]!;
  const thumbSpread = Math.hypot(thumbTip.x - indexMcp.x, thumbTip.y - indexMcp.y);
  const tipToPinky = Math.hypot(thumbTip.x - pinkyMcp.x, thumbTip.y - pinkyMcp.y);
  const ipToPinky = Math.hypot(thumbIp.x - pinkyMcp.x, thumbIp.y - pinkyMcp.y);
  if (thumbSpread > palmSize * 0.48 && tipToPinky > ipToPinky + palmSize * 0.06) {
    raised += 1;
  }

  return clamp(raised, 0, 5) as 0 | 1 | 2 | 3 | 4 | 5;
}

const PINCH_ENTER = 0.42;
const PINCH_EXIT = 0.58;
const FIST_ENTER = 0.85;
const FIST_EXIT = 1.05;

/**
 * Toddler-friendly air grab detector with hysteresis:
 * triggers on EITHER thumb-index pinch OR full-hand fist grab,
 * so 3-year-olds can naturally grab cookies/fruits/shapes with their whole fist!
 */
export function detectGrabState(lms: Landmark3D[], wasGrabbing: boolean): boolean {
  if (lms.length < 21) return false;
  const wrist = lms[0]!;
  const palm = lms[9]!;
  const palmSize = Math.max(0.035, Math.hypot(wrist.x - palm.x, wrist.y - palm.y));

  const pinchRatio = Math.hypot(lms[4]!.x - lms[8]!.x, lms[4]!.y - lms[8]!.y) / palmSize;
  let tipSum = 0;
  for (const tid of [8, 12, 16, 20]) {
    tipSum += Math.hypot(lms[tid]!.x - palm.x, lms[tid]!.y - palm.y);
  }
  const avgTipRatio = tipSum / 4 / palmSize;

  if (wasGrabbing) {
    return pinchRatio < PINCH_EXIT || avgTipRatio < FIST_EXIT;
  }
  return pinchRatio < PINCH_ENTER || avgTipRatio < FIST_ENTER;
}

export interface FingerHoldResult {
  count: 0 | 1 | 2 | 3 | 4 | 5;
  progress: number;
  confirmed: boolean;
}

/**
 * Confirms a steady raised finger count (1..5) after holding for `holdMs` (default 300ms),
 * emitting `confirmed: true` once per steady hold until the child changes finger count.
 */
export class FingerHoldTracker {
  private candidate: 0 | 1 | 2 | 3 | 4 | 5 = 0;
  private sinceMs = 0;
  private fired = false;

  constructor(private readonly holdMs = 300) {}

  update(count: 0 | 1 | 2 | 3 | 4 | 5, nowMs: number): FingerHoldResult {
    if (count === 0) {
      this.reset();
      return { count: 0, progress: 0, confirmed: false };
    }
    if (count !== this.candidate) {
      this.candidate = count;
      this.sinceMs = nowMs;
      this.fired = false;
      return { count, progress: 0, confirmed: false };
    }
    const elapsed = Math.max(0, nowMs - this.sinceMs);
    const progress = Math.min(1, elapsed / this.holdMs);
    const confirmed = !this.fired && progress >= 1;
    if (confirmed) this.fired = true;
    return { count, progress, confirmed };
  }

  reset(): void {
    this.candidate = 0;
    this.sinceMs = 0;
    this.fired = false;
  }
}

export interface VoiceCandidate {
  token: string;
  aliases: string[];
}

const DIGIT_NORM_MAP: Record<string, string> = {
  '10': '十',
  '1': '一',
  '2': '二',
  '3': '三',
  '4': '四',
  '5': '五',
  '6': '六',
  '7': '七',
  '8': '八',
  '9': '九',
  两: '二',
  俩: '二',
  幺: '一',
};

export function normalizeSpokenText(raw: string): string {
  let s = raw
    .toLowerCase()
    .replace(/[\s，。！？、,.!?~～'"“”‘’()（）]/g, '');
  // Replace multi-char '10' before single digits
  s = s.replace(/10/g, '十');
  let out = '';
  for (const ch of s) {
    out += DIGIT_NORM_MAP[ch] ?? ch;
  }
  return out;
}

const NATURAL_VOICE_ALIASES: Record<string, string[]> = {
  food_pear: ['梨子', '梨', '大梨', '香梨'],
  food_peach: ['桃子', '桃', '蜜桃', '水蜜桃'],
  food_orange: ['橘子', '桔子', '橙子', '橘', '橙'],
  food_carrot: ['胡萝卜', '萝卜'],
  food_egg: ['鸡蛋', '蛋'],
  food_milk: ['牛奶', '奶'],
  food_watermelon: ['西瓜', '瓜'],
  food_apple: ['苹果', '红苹果'],
  food_banana: ['香蕉', '蕉'],
  food_strawberry: ['草莓'],
  food_grape: ['葡萄'],
  food_bread: ['面包'],
  a: ['a', '啊', '阿'],
  o: ['o', '哦', '喔', '噢'],
  e: ['e', '鹅', '额', '呃'],
  i: ['i', '衣', '一', '伊'],
  u: ['u', '乌', '屋', '五'],
  v: ['ü', 'v', '鱼', '雨', '迂'],
  b: ['b', '波', '播', '啵'],
  p: ['p', '坡', '泼'],
  m: ['m', '摸', '魔'],
  f: ['f', '佛'],
  d: ['d', '得', '德'],
  t: ['t', '特'],
  n: ['n', '呢', '讷'],
  l: ['l', '乐', '勒'],
  g: ['g', '哥', '歌'],
  k: ['k', '科', '棵'],
  h: ['h', '喝', '禾'],
  j: ['j', '鸡', '机'],
  q: ['q', '七', '期'],
  x: ['x', '西', '希'],
};

/** Expand an item id/letter with natural toddler Chinese speech & zh-CN ASR homophone aliases. */
export function expandVoiceAliases(key: string, extra: string[] = []): string[] {
  const short = key.replace(/^(init|fin)_/, '');
  const list = new Set<string>(extra.filter(Boolean));
  for (const a of NATURAL_VOICE_ALIASES[key] ?? []) list.add(a);
  for (const a of NATURAL_VOICE_ALIASES[short] ?? []) list.add(a);
  return [...list];
}

/**
 * Matches a Chinese/pinyin speech transcript against a prioritized list of candidate tokens.
 * Longer alias matches win first so "长方形" never mistakenly matches "方形".
 */
export function matchSpokenText(transcript: string, candidates: VoiceCandidate[]): string | null {
  const norm = normalizeSpokenText(transcript);
  if (!norm) return null;

  let bestToken: string | null = null;
  let bestLen = 0;

  for (const c of candidates) {
    for (const rawAlias of c.aliases) {
      const alias = normalizeSpokenText(rawAlias);
      if (!alias) continue;
      if (norm.includes(alias) && alias.length > bestLen) {
        bestLen = alias.length;
        bestToken = c.token;
      }
    }
  }
  return bestToken;
}
