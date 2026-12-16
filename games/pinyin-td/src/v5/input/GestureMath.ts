export interface Landmark3D {
  x: number;
  y: number;
  z?: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export type HandPoseKind = 'none' | 'open' | 'point' | 'pinch' | 'fist';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist3(a: Landmark3D, b: Landmark3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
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
  const palmSize = Math.max(0.035, dist3(wrist, palmCenter));

  let raised = 0;

  // 4 long fingers: compare 3D tip-to-wrist vs PIP-to-wrist distance (orientation & tilt invariant)
  const fingerPairs: Array<[number, number]> = [
    [8, 6],   // index
    [12, 10], // middle
    [16, 14], // ring
    [20, 18], // pinky
  ];
  for (const [tipId, pipId] of fingerPairs) {
    const tipDist = dist3(lms[tipId]!, wrist);
    const pipDist = dist3(lms[pipId]!, wrist);
    if (tipDist > pipDist + palmSize * 0.16) {
      raised += 1;
    }
  }

  // Thumb: tip (4) extended well away from index MCP (5) & pinky MCP (17)
  const thumbTip = lms[4]!;
  const thumbIp = lms[3]!;
  const indexMcp = lms[5]!;
  const pinkyMcp = lms[17]!;
  const thumbSpread = dist3(thumbTip, indexMcp);
  const tipToPinky = dist3(thumbTip, pinkyMcp);
  const ipToPinky = dist3(thumbIp, pinkyMcp);
  if (thumbSpread > palmSize * 0.48 && tipToPinky > ipToPinky + palmSize * 0.06) {
    raised += 1;
  }

  return clamp(raised, 0, 5) as 0 | 1 | 2 | 3 | 4 | 5;
}

const PINCH_ENTER = 0.42;
const PINCH_EXIT = 0.58;
const FIST_ENTER = 0.92;
const FIST_EXIT = 1.05;
const LONG_FINGER_PAIRS: Array<[number, number]> = [
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
];

function countExtendedLongFingers(lms: Landmark3D[], palmSize: number, margin: number): number {
  const wrist = lms[0]!;
  let count = 0;
  for (const [tipId, pipId] of LONG_FINGER_PAIRS) {
    if (dist3(lms[tipId]!, wrist) > dist3(lms[pipId]!, wrist) + palmSize * margin) {
      count += 1;
    }
  }
  return count;
}

/**
 * Toddler-friendly air grab detector with hysteresis:
 * triggers on EITHER thumb-index pinch OR full-hand fist grab (all 4 long fingers curled),
 * NEVER false-triggering on 1-3 finger pointing or tilted open palms.
 */
export function detectGrabState(lms: Landmark3D[], wasGrabbing: boolean): boolean {
  if (lms.length < 21) return false;
  const wrist = lms[0]!;
  const palm = lms[9]!;
  const palmSize = Math.max(0.035, dist3(wrist, palm));

  const pinchRatio = dist3(lms[4]!, lms[8]!) / palmSize;
  let tipSum = 0;
  for (const tid of [8, 12, 16, 20]) {
    tipSum += dist3(lms[tid]!, palm);
  }
  const avgTipRatio = tipSum / 4 / palmSize;

  if (wasGrabbing) {
    const extendedOnRelease = countExtendedLongFingers(lms, palmSize, 0.2);
    return pinchRatio < PINCH_EXIT || (extendedOnRelease === 0 && avgTipRatio < FIST_EXIT);
  }
  const extendedOnEnter = countExtendedLongFingers(lms, palmSize, 0.12);
  return pinchRatio < PINCH_ENTER || (extendedOnEnter === 0 && avgTipRatio < FIST_ENTER);
}

/** Classifies current 21-point hand posture for crisp visual cursor & guidance feedback. */
export function classifyHandPose(lms: Landmark3D[], isGrabbing: boolean): HandPoseKind {
  if (lms.length < 21) return 'none';
  const wrist = lms[0]!;
  const palm = lms[9]!;
  const palmSize = Math.max(0.035, dist3(wrist, palm));

  if (isGrabbing) {
    const pinchRatio = dist3(lms[4]!, lms[8]!) / palmSize;
    const extended = countExtendedLongFingers(lms, palmSize, 0.14);
    return pinchRatio < PINCH_EXIT && extended >= 1 ? 'pinch' : 'fist';
  }

  const indexUp = dist3(lms[8]!, wrist) > dist3(lms[6]!, wrist) + palmSize * 0.14;
  const otherUp =
    dist3(lms[12]!, wrist) > dist3(lms[10]!, wrist) + palmSize * 0.16 ||
    dist3(lms[16]!, wrist) > dist3(lms[14]!, wrist) + palmSize * 0.16 ||
    dist3(lms[20]!, wrist) > dist3(lms[18]!, wrist) + palmSize * 0.16;

  return indexUp && !otherUp ? 'point' : 'open';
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

interface PatSample {
  t: number;
  palm2D: number;
  x: number;
  y: number;
}

/**
 * Detects an intentional forward palm "pat" (拍一拍) toward the camera:
 * - Rapid >=18% 2D palm expansion within 55..260ms while aimed steadily (<160px drift)
 * - Ignored while grabbing or sweeping sideways; enforces 700ms cooldown.
 */
export class PatDetector {
  private history: PatSample[] = [];
  private cooldownUntil = 0;

  update(
    lms: Landmark3D[],
    isGrabbing: boolean,
    x: number,
    y: number,
    nowMs: number
  ): boolean {
    if (isGrabbing || lms.length < 21) {
      this.history.length = 0;
      return false;
    }

    const wrist = lms[0]!;
    const palm = lms[9]!;
    const palm2D = Math.hypot(wrist.x - palm.x, wrist.y - palm.y);

    // Prune older samples (>260ms)
    while (this.history.length > 0 && nowMs - this.history[0]!.t > 260) {
      this.history.shift();
    }

    let fired = false;
    if (nowMs >= this.cooldownUntil && palm2D >= 0.08) {
      let minBase = Infinity;
      for (const s of this.history) {
        const dt = nowMs - s.t;
        if (dt >= 55 && dt <= 260 && Math.hypot(x - s.x, y - s.y) <= 160) {
          if (s.palm2D < minBase) minBase = s.palm2D;
        }
      }
      if (minBase < Infinity && palm2D >= minBase * 1.18) {
        fired = true;
        this.cooldownUntil = nowMs + 700;
        this.history.length = 0;
      }
    }

    if (!fired) {
      this.history.push({ t: nowMs, palm2D, x, y });
    }
    return fired;
  }

  reset(): void {
    this.history.length = 0;
    this.cooldownUntil = 0;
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
  zh: ['zh', '知', '织'],
  ch: ['ch', '吃', '痴'],
  sh: ['sh', '诗', '狮'],
  r: ['r', '日'],
  z: ['z', '资', '字'],
  c: ['c', '刺', '次'],
  s: ['s', '思', '丝'],
  y: ['y', '衣', '一'],
  w: ['w', '乌', '屋'],
  ai: ['ai', '爱', '哀'],
  ei: ['ei', '诶'],
  ui: ['ui', '威', '微'],
  ao: ['ao', '熬', '奥'],
  ou: ['ou', '欧', '藕'],
  iu: ['iu', '优', '邮'],
  ie: ['ie', '耶', '叶'],
  ve: ['üe', 've', '约', '月'],
  er: ['er', '耳', '儿'],
  an: ['an', '安'],
  en: ['en', '恩'],
  in: ['in', '因', '音'],
  un: ['un', '温'],
  vn: ['ün', 'vn', '晕', '云'],
  ang: ['ang', '昂'],
  eng: ['eng', '鞥'],
  ing: ['ing', '英', '鹰'],
  ong: ['ong', '翁'],
  zhi: ['zhi', '知', '织'],
  chi: ['chi', '吃'],
  shi: ['shi', '狮', '十'],
  ri: ['ri', '日'],
  zi: ['zi', '字', '紫'],
  ci: ['ci', '刺'],
  si: ['si', '丝', '四'],
  yi: ['yi', '衣', '一'],
  wu: ['wu', '屋', '五'],
  yu: ['yu', '鱼', '雨'],
  ye: ['ye', '叶', '椰'],
  yue: ['yue', '月'],
  yuan: ['yuan', '圆'],
  yin: ['yin', '音'],
  yun: ['yun', '云'],
  ying: ['ying', '鹰'],
};

/** Expand an item id/letter with natural toddler Chinese speech & zh-CN ASR homophone aliases. */
export function expandVoiceAliases(key: string, extra: string[] = []): string[] {
  const short = key.replace(/^(init|fin|whole)_/, '');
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
