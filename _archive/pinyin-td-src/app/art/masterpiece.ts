/** 拼图原图：纯 Canvas 绘制的 Q 版风景（无外部素材） */
export function paintMasterpiece(canvas: HTMLCanvasElement, size = 480): void {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const sky = ctx.createLinearGradient(0, 0, 0, size);
  sky.addColorStop(0, '#b3e5ff');
  sky.addColorStop(1, '#eef9ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);

  // 太阳
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.arc(392, 82, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(380, 70, 18, 0, Math.PI * 2);
  ctx.fill();

  // 云
  ctx.fillStyle = '#ffffff';
  const cloud = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.arc(x + r * 0.9, y - r * 0.3, r * 0.75, 0, Math.PI * 2);
    ctx.arc(x - r * 0.9, y - r * 0.2, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
  };
  cloud(120, 90, 26);
  cloud(300, 60, 18);

  // 草地与山丘
  ctx.fillStyle = '#8bd17c';
  ctx.beginPath();
  ctx.ellipse(120, 470, 220, 120, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6fbf5f';
  ctx.beginPath();
  ctx.ellipse(400, 490, 240, 140, 0, 0, Math.PI * 2);
  ctx.fill();

  // 房子
  ctx.fillStyle = '#f7b267';
  ctx.fillRect(170, 300, 140, 110);
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(158, 302);
  ctx.lineTo(240, 242);
  ctx.lineTo(322, 302);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8d5524';
  ctx.fillRect(222, 344, 36, 66);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(262, 320, 34, 30);
  ctx.strokeStyle = '#c9a26b';
  ctx.lineWidth = 4;
  ctx.strokeRect(262, 320, 34, 30);

  // 树
  ctx.fillStyle = '#8d5524';
  ctx.fillRect(78, 330, 20, 80);
  ctx.fillStyle = '#4caf50';
  ctx.beginPath();
  ctx.arc(88, 310, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#66bb6a';
  ctx.beginPath();
  ctx.arc(112, 290, 36, 0, Math.PI * 2);
  ctx.fill();

  // 小花
  ctx.fillStyle = '#f06292';
  ctx.beginPath();
  ctx.arc(360, 400, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath();
  ctx.arc(400, 430, 8, 0, Math.PI * 2);
  ctx.fill();

  // 小鸟
  ctx.strokeStyle = '#5b708c';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(300, 150, 9, Math.PI * 1.1, Math.PI * 1.9);
  ctx.arc(318, 150, 9, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
}
