export interface Point2D {
  x: number;
  y: number;
}

export interface SliceSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
}

export type PoseKind =
  | 'fingers_1'
  | 'fingers_2'
  | 'fingers_3'
  | 'fingers_4'
  | 'fingers_5'
  | 'tone_1'
  | 'tone_2'
  | 'tone_3'
  | 'tone_4'
  | 'open_palm'
  | 'fist';

/** 线段与圆碰撞判定（防止快速挥手穿透目标） */
export function segmentCircleIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  if (r < 0) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(cx - x1, cy - y1) <= r;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(cx - px, cy - py) <= r;
}

/** 根据 MediaPipe 21 关节点统计伸出手指数量 (0-5) */
export function detectFingerCount(landmarks: ReadonlyArray<Point2D>): 0 | 1 | 2 | 3 | 4 | 5 {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[0];
  let count = 0;

  // 拇指：比较指尖(4)到小指根(17)与指关节(3)到(17)的距离比，适配左右手与不同朝向
  const pinkyMcp = landmarks[17];
  const thumbTipDist = Math.hypot(landmarks[4].x - pinkyMcp.x, landmarks[4].y - pinkyMcp.y);
  const thumbIpDist = Math.hypot(landmarks[3].x - pinkyMcp.x, landmarks[3].y - pinkyMcp.y);
  if (thumbTipDist > thumbIpDist * 1.18) count += 1;

  // 食指(8/6)、中指(12/10)、无名指(16/14)、小指(20/18)：指尖距手腕显著大于第二关节距手腕
  const pairs: ReadonlyArray<readonly [number, number]> = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  for (const [tipIdx, pipIdx] of pairs) {
    const tipDist = Math.hypot(landmarks[tipIdx].x - wrist.x, landmarks[tipIdx].y - wrist.y);
    const pipDist = Math.hypot(landmarks[pipIdx].x - wrist.x, landmarks[pipIdx].y - wrist.y);
    if (tipDist > pipDist * 1.16) count += 1;
  }
  return count as 0 | 1 | 2 | 3 | 4 | 5;
}

/** 四声调垂直轨迹分类器（y=0 为画面顶部，y=1 为底部） */
export function classifyToneTrajectory(
  samples: ReadonlyArray<{ y: number; t: number }>
): 1 | 2 | 3 | 4 | null {
  if (samples.length < 3) return null;
  const first = samples[0].y;
  const last = samples[samples.length - 1].y;
  let minY = first;
  let maxY = first;
  let maxIdx = 0;
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].y < minY) minY = samples[i].y;
    if (samples[i].y > maxY) {
      maxY = samples[i].y;
      maxIdx = i;
    }
  }
  const range = maxY - minY;
  const netDelta = last - first; // 负数表示向上，正数表示向下

  // 三声：中间先明显下沉 (maxY 在中间段) 再回升
  if (
    maxIdx > 0 &&
    maxIdx < samples.length - 1 &&
    maxY - first >= 0.12 &&
    maxY - last >= 0.12
  ) {
    return 3;
  }
  // 一声：高度变化平稳
  if (range < 0.12 && Math.abs(netDelta) < 0.1) {
    return 1;
  }
  // 二声：总体明显向上（y 变小）
  if (netDelta <= -0.16) {
    return 2;
  }
  // 四声：总体明显向下（y 变大）
  if (netDelta >= 0.16) {
    return 4;
  }
  return null;
}

/** 幼儿宽容描红方向对齐（支持手部轻微抖动） */
export function alignStrokeDirection(
  points: ReadonlyArray<Point2D>,
  startPt: Point2D,
  endPt: Point2D,
  tolerancePx = 56
): boolean {
  if (points.length < 2) return false;
  const p0 = points[0];
  const p1 = points[points.length - 1];
  const dStart = Math.hypot(p0.x - startPt.x, p0.y - startPt.y);
  const dEnd = Math.hypot(p1.x - endPt.x, p1.y - endPt.y);
  if (dStart > tolerancePx || dEnd > tolerancePx) return false;

  const targetDx = endPt.x - startPt.x;
  const targetDy = endPt.y - startPt.y;
  const userDx = p1.x - p0.x;
  const userDy = p1.y - p0.y;
  const tLen = Math.hypot(targetDx, targetDy);
  const uLen = Math.hypot(userDx, userDy);
  if (tLen < 1 || uLen < tLen * 0.45) return false;

  const cos = (targetDx * userDx + targetDy * userDy) / (tLen * uLen);
  return cos >= 0.45;
}
