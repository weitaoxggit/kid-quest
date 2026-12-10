# 远端交接说明 · 豆豆岛 v3（`feat/v3-pixi-overhaul`）

- **Task ID**：`2026-12-10-v3-world-map-overhaul`
- **目标分支**：`feat/v3-pixi-overhaul`（基线 `master`）
- **关联 PR**：[#1](https://github.com/weitaoxggit/kid-quest/pull/1)
- **实施计划**：[`docs/superpowers/plans/2026-12-10-v3-world-map-overhaul.md`](../docs/superpowers/plans/2026-12-10-v3-world-map-overhaul.md)
- **机读契约**：[`.handoff/latest.json`](./latest.json)

---

## 一、交付摘要

本次交付完成了 **豆豆岛 v3 架构收口、视觉质感重塑与多模态体感升级**，不新增运行时 npm 依赖，直接复用仓库内已验证的全离线普通话/英语拼读音频、IndexTTS 情感语音、`HanziWriter` 笔顺 JSON、MediaPipe 离线模型与本地 `sherpa-onnx` ASR 桥接：

1. **大地图与养成闭环**：
   - `WorldMapScene.ts`：5 大主题岛（声音森林 / 魔法字谷 / 彩虹果园 / 奇趣图形湾 / 奇幻探索岛）× 6 关 S 形闯关路线，每 3 关设惊喜宝箱；常驻视线跟随小狐狸豆豆与安全退出确认弹层。
   - `PetHouseScene.ts`：参考 `FeedTheMonsterJS` 的 5 阶段宠物蛋孵化养成 + 20 格贴纸绘本。
   - `ParentGateModal.ts`：1.8s 长按防误触家长控制中心（三档分龄、手势灵敏度、一键解锁全 30 关、安全退出）。
2. **双循环双手体感引擎（`HandEngine.ts` + `HandSynthetic.ts`）**：
   - 借鉴 `open-source-hands`（MIT）与 `sadewadee/Fruit-ninja`：支持 MediaPipe 双手追踪、1€ 滤波、≤140ms 丢帧惯性外推、双手拍手 `clap`、双手方向盘 `steer`、掌心倾角 `tilt`、双刃挥砍 `slice`、320ms 伸手指稳态与 `map`/`play` 严格模式隔离（游玩场景内自动隐藏悬停光标防误触返回）。
3. **15 种“单动词”跨学科小游戏模板（`src/v3/scenes/minigames/`）**：
   - 覆盖语言/拼音（喂怪兽、声波泡泡、滑滑梯拼读、拍拍鼠）、汉字/古诗（象形剪影、HanziWriter 描红、拍手读古诗）、数理/空间（伸手指摘果、小兔天平加减、糖果规律火车、形状沙堡、掌心滚球迷宫、翻翻找朋友）、英语/律动（双刃切音果、双手方向盘驾驶、拍手英语音乐会）。
4. **视觉质感与手感层（`v3.css` + `JuiceFX.ts` + `Artwork.ts`）**：
   - 暖纸绘本粗描边视觉、82px+ 立体果冻按钮、60fps Canvas 星屑/彩屑/光刃粒子与 ±8% 变调 WebAudio 物理手感音效；支持运行 `scripts/sync-visual-assets.mjs` 可选拉取本地 Microsoft Fluent 3D 图标（MIT）。

---

## 二、本地验证重点与已知注意事项

1. **优先运行自动化契约脚本**：
   ```bash
   node tools/handoff/verify-remote-task.mjs run
   ```
2. **重点核验点**：
   - `src/v3/v3.test.ts` 会扫描全部 30 关引用的 `AUDIO_MANIFEST` 键名与 `public/data/hanzi/*.json`，若发现个别键名在 `audio-manifest.ts` 中命名不同，按 `fixPolicy` 允许范围直接对齐 `islands.ts` 即可。
   - 若本地 Vitest 配置使用的是 `happy-dom` 而非 `jsdom`，将 `src/v3/v3.test.ts` 第 1 行 `@vitest-environment` 调整为与 `src/quest/ui/ui.test.ts` 一致即可。
   - 如需兼容旧版 Playwright 脚本（`e2e/quest-verify.mjs`），访问 `/?v2` 即可切回 v2 入口，互不冲突。

---

## 三、回退方式

若需临时回退默认入口而不丢弃 v3 代码，只需修改 `games/pinyin-td/src/main.ts` 将默认分支改回 `./quest/main`，并将 v3 挂在 `?v3` 参数下。
