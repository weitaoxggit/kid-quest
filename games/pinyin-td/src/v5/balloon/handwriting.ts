// 统一在声调关卡的 1000 × 560 坐标中处理触摸、笔和鼠标。
export type Dot = { x: number; y: number };

// 书写时描的是拼音声调符号。跟读时才显示录音的基频曲线。
export function toneStroke(tone: number, portrait: boolean): Dot[] {
  const left = portrait ? 160 : 190;
  const right = portrait ? 850 : 846;
  const high = portrait ? 236 : 265;
  const low = portrait ? 364 : 370;
  const middle = (left + right) / 2;
  switch (tone) {
    case 2: return [{ x: left, y: low }, { x: right, y: high }];
    case 3: return [{ x: left, y: high }, { x: middle, y: low }, { x: right, y: high }];
    case 4: return [{ x: left, y: high }, { x: right, y: low }];
    default: return [{ x: left, y: 317 }, { x: right, y: 317 }];
  }
}

export function onStart(dot: Dot, start: Dot): boolean {
  return Math.abs(dot.x - start.x) <= 66 && Math.abs(dot.y - start.y) <= 49;
}

// 给手腕抖动留余地，要求经过整条笔画。三声必须实际写到折点附近。
export function strokeStep(points: Dot[], progress: number, dot: Dot): number | null {
  const start = points[0], end = points[points.length - 1];
  const t = Math.max(0, Math.min(1, (dot.x - start.x) / (end.x - start.x)));
  if (dot.x < start.x - 76 || dot.x > end.x + 110 || t < progress - 0.12 || t > progress + 0.29) return null;
  const pos = t * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(pos));
  const y = points[i].y + (points[i + 1].y - points[i].y) * (pos - i);
  if (Math.abs(dot.y - y) > 45) return null;
  if (points.length === 3 && progress < 0.40 && t > 0.60) return null;
  return Math.max(t, progress);
}
