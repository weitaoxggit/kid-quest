/**
 * 复制 MediaPipe 运行时到 public/mediapipe（构建前自动执行）。
 * - WASM：来自 @mediapipe/tasks-vision 包，避免运行时依赖 node_modules
 * - 手部模型：仓库内自带 public/mediapipe/models/hand_landmarker.task
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dstDir = path.join(root, 'public', 'mediapipe', 'wasm');

const files = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js',
  'vision_wasm_nosimd_internal.wasm',
];

if (!fs.existsSync(srcDir)) {
  console.warn('[mediapipe] 未找到 @mediapipe/tasks-vision，跳过 WASM 复制');
  process.exit(0);
}

fs.mkdirSync(dstDir, { recursive: true });
let copied = 0;
for (const name of files) {
  const from = path.join(srcDir, name);
  const to = path.join(dstDir, name);
  if (!fs.existsSync(from)) {
    console.warn(`[mediapipe] 缺少 ${name}`);
    continue;
  }
  if (fs.existsSync(to) && fs.statSync(to).mtimeMs >= fs.statSync(from).mtimeMs) continue;
  fs.copyFileSync(from, to);
  copied++;
}
console.log(`[mediapipe] WASM 就绪（复制 ${copied} 个文件）→ public/mediapipe/wasm`);
