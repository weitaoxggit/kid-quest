# 语音链路结论（M0 技术尖刺 · Task 4）

- 日期：2026-11-29
- 状态：已决策
- 相关台架：`spikes/asr-bench/`（bench.mjs、bench-kws.mjs）

## 结论

**v1 语音答题采用「流式 ASR + 候选词匹配」，以本地 sidecar 方式接入；KWS 与浏览器 WASM 暂不作为依赖。**

## 依据

1. **KWS 在当前 Node 绑定（sherpa-onnx-node 1.13.8）下不可用**
   - 模型可加载、官方关键词可解析，但对官方测试音频与 TTS 合成音频均不命中（多阈值/多权重均试）；
   - 自定义关键词文件含 `#` 注释会导致原生层直接崩溃；
   - 结论：KWS 需要官方 CLI/Android demo 对齐后再评估，不阻塞 v1。

2. **流式 ASR 达标（实测）**
   - 模型 `sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23`（74MB fp32）；
   - TTS 三词（八/怕/妈）识别 3/3 命中，延迟 212-257ms；
   - 候选词=题目选项时，同音字映射即可得到稳定判定。

3. **浏览器 WASM 链路未验证（风险贵）**
   - 官方 WASM 需自建 Emscripten 产物（约 2-3GB 工具链磁盘 + 构建时间），或依赖社区预构建；
   - 本轮未投入，避免阻塞游戏本体交付。

## 接入方案（v1 推荐）

```
游戏 WebView（PC/TV）
   │  WebSocket ws://127.0.0.1:<port>
   ▼
本地 sidecar（Node 进程，内嵌 sherpa-onnx-node + zh-14M 模型）
   - 麦克风由游戏侧 getUserMedia 采集 16k PCM，分片发送
   - sidecar 流式解码 → 命中候选词 → 回传 {hit: true, word: '八', latencyMs}
```

- 优点：识别引擎与台架完全一致（已验证）；模型不进入 Web 包，APK/前端体积不膨胀；
- 代价：sidecar 需随桌面版打包（Tauri sidecar / Electron child_process）；TV 端麦克风可用性待 M5 实测；
- 降级：无麦克风或无 sidecar 时自动退回点按/体感，不影响游戏可玩性。

## 对产品的影响

- 中班（4-5 岁）不识字，语音答题是核心体验之一；当前方案可满足「听题→说出来」闭环。
- 幼童发音不清仍是最大变量，需真人/儿童样本实测（`samples/README.md`），并保留"宽容阈值 + 可重试 + 点按兜底"。
- 后续若要在浏览器内零安装运行语音，再评估 Emscripten 自建 WASM 或 云端 ASR（需联网，违背离线原则时慎用）。
