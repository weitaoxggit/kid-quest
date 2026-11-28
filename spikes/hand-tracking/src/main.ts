import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

declare global {
  interface Window {
    __handSpike?: { fps: number; cursor: { x: number; y: number } | null };
  }
}

const video = document.querySelector<HTMLVideoElement>("#cam")!;
const canvas = document.querySelector<HTMLCanvasElement>("#overlay")!;
const ctx = canvas.getContext("2d")!;
const hud = document.querySelector<HTMLPreElement>("#hud")!;

let fps = 0;
let lastTs = 0;

async function main() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 640, height: 480, facingMode: "user" },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();

  const vision = await FilesetResolver.forVisionTasks("/wasm");
  const landmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: "/models/hand_landmarker.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  let lastVideoTime = -1;

  const loop = () => {
    requestAnimationFrame(loop);
    if (video.readyState < 2) return;
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;

    const now = performance.now();
    const result = landmarker.detectForVideo(video, now);

    if (lastTs) {
      const inst = 1000 / (now - lastTs);
      fps = fps ? fps * 0.9 + inst * 0.1 : inst;
    }
    lastTs = now;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const hand = result.landmarks[0];
    let cursor: { x: number; y: number } | null = null;

    if (hand) {
      ctx.fillStyle = "#7CFC00";
      for (const p of hand) {
        ctx.beginPath();
        ctx.arc(p.x * canvas.width, p.y * canvas.height, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // 掌心 ≈ 腕(0)+食指根(5)+中指根(9)+无名指根(13)+小指根(17) 平均
      const ids = [0, 5, 9, 13, 17];
      const palm = ids.reduce(
        (a, i) => ({ x: a.x + hand[i].x / ids.length, y: a.y + hand[i].y / ids.length }),
        { x: 0, y: 0 },
      );
      cursor = { x: +palm.x.toFixed(3), y: +palm.y.toFixed(3) };
      ctx.fillStyle = "#FF4081";
      ctx.beginPath();
      ctx.arc(palm.x * canvas.width, palm.y * canvas.height, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    window.__handSpike = { fps: Math.round(fps), cursor };
    hud.textContent = JSON.stringify(window.__handSpike);
  };
  loop();
}

main().catch((err) => {
  hud.textContent = "错误: " + String(err);
  console.error(err);
});
