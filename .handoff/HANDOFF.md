# 远端交接说明（Round 2 真机体验缺陷专项修复）

- **任务编号**：`2026-12-10-v4-pixi-matter-real-device-fixes`（Round 2）
- **响应反馈**：`fb-2026-12-10-v4-pixi-matter-storybook-overhaul-20261210143927`（基于 `c353f6a` 增量提交）
- **仓库与分支**：`weitaoxggit/kid-quest` · `feat/v4-pixi-matter-overhaul`（PR #2）
- **本地是否需要 `npm install`**：否（本轮未新增依赖）

## 本轮修复清单（6 项 P0/P1 全覆盖）

1. **[P0] 零控制台报错与零废弃警告（Electron ASR IPC 探测 + `AnalyserNode`）**
   - `shells/desktop/main.cjs` & `shells/desktop/preload.cjs`：新增安全 IPC `kidquest:asr-ready`（仅在 `asrChild` 存活时于 Node 主进程内 180ms TCP 探测 `127.0.0.1:17801`，严格保持 `contextIsolation: true`、`nodeIntegration: false`）。
   - `games/pinyin-td/src/quest/input/VoiceAsrBridge.ts` & `games/pinyin-td/src/app/speech/asr.ts`：Electron 环境下先校验 `window.kidDesktop.isAsrReady()`，未就绪时不发起 `new WebSocket('ws://127.0.0.1:17801')`，彻底消除 3 条 `ERR_CONNECTION_REFUSED` 控制台报错。
   - `VoiceAsrBridge.startMicMonitor()`：使用标准 `AnalyserNode` + 50ms 定时采样替换废弃的 `ScriptProcessorNode`，消除 3 条废弃警告且避免麦克风回声。
2. **[P0] 语音泡泡 256px 3D 图标防溢出与底部避让**
   - `BubbleSpeakScene.ts` + `v3.css`：新增 `.v3-bubble-art` 约束，全局为 `.v3-art-3d` 与 `.v3-bubble-giant .v3-art-3d/.v3-art-svg` 添加 `max-width/max-height: 100%; object-fit: contain;`，彻底防止 256px 图标撑出并遮挡下方文字（如「小兔」）；补充 `max-height: 840px` 紧凑垂直节奏，确保 `.v3-speak-status` 与右下角 `.v3-coach-pill` 零重叠。
3. **[P0] 消除全部 PixiJS 物理玩法画布比例拉伸**
   - `BalanceScalePixiScene.ts` + `v3.css`：保留 `.v3-scale-beam` 类名以兼容 E2E/单测选择器，同时在 `.v3-scale-beam.v3-scale-pixi-host` 中清除旧版 CSS 旋转/内边距/背景，严格锁定 `aspect-ratio: 860 / 285`（修复 1.43x 纵向拉伸）。
   - `ShapeCastlePixiScene.ts` + `v3.css`：`.v3-castle-stage` 严格锁定 `aspect-ratio: 920 / 430`。
   - `v3.css`：`.v3-game-canvas`（切音果/迷宫/开车 960×480）改用 `width: min(1120px, 92vw, calc(64vh * 2)); height: auto; aspect-ratio: 2 / 1;`，所有视口保持严格 1:1 等比渲染。
4. **[P0] 摄像头画中画避让、握拳返回条位置与弹窗期手势防误触**
   - `main.ts` + `v3.css`：摄像头就绪时为 `.v3-shell` 切换 `.has-cam`，使 `.v3-coach-pill` 自动左移至 `right: 210px` 避让 `.v3-cam-box`。
   - `v3.css`：`.v3-fist-bar.is-show` 下移至 `translateY(84px)`，显示在 `.v3-prompt-pill` 下方零遮挡，同时隐藏态维持 `bottom <= 0 && opacity === '0'` 以满足 `e2e/v3-verify.mjs` 断言。
   - `ParentGateModal.ts` + `main.ts`：为家长弹窗与退出确认弹窗补充幂等 `onClose` 回调，并在 `hand.on('cursor', ...)` 中检测 `activeModal || shellEl.querySelector('.v3-modal-backdrop')`，弹窗期间暂停手势悬停/捏合自动点击并隐藏光标。
5. **[P1] 144Hz GPU 峰值与空转 rAF 优化 + 纹理空闲预热**
   - `JuiceFX.ts`：无粒子且无刀光轨迹时停止 `requestAnimationFrame` 空转，在 `burst()` / `addTrail()` 时按需唤醒。
   - `PixiStage.ts` + `main.ts`：为 `app.ticker.maxFPS` 设置 `lowPower ? 30 : 60` 上限，避免 144Hz 屏幕 GPU 峰值飙升；新增 `warmLocalIconTextures()` 在启动空闲期后台预热高频 3D 图标纹理，缩短首次进关耗时。
6. **[P1] 未解锁关卡节点防背景透底**
   - `v3.css`：`.v3-node.is-locked` 改为不透明底色（`background: #e2d9c8; opacity: 1`），仅对内部图标与星标降饱和/降透明度，消除海湾岛第 5 关背景帆船透底。

## 远端自检结果

- `npm run type-check`：通过（0 errors）
- `npm run lint`：通过（0 errors, 0 warnings）
- `npx vitest run`：通过（**18/18 文件，160/160 用例**，含第 2 轮 3 项新增回归单测）
- `npm run build:desktop`：通过

## 请本地执行验收

请将本分支拉取至本地，按 `.handoff/latest.json` 执行全部自动化验证并复测 Electron 真机 + 摄像头场景，完成后更新 `.handoff/local-feedback.json` 与 `.handoff/FEEDBACK.md`。
