import { cpSync, mkdirSync, existsSync } from "node:fs";

const src = "node_modules/@mediapipe/tasks-vision/wasm";
if (!existsSync(src)) {
  console.error("未找到 @mediapipe/tasks-vision/wasm，请先 pnpm install");
  process.exit(1);
}
mkdirSync("public/wasm", { recursive: true });
cpSync(src, "public/wasm", { recursive: true });
console.log("wasm copied");
