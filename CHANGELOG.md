# Kid-Quest（宝贝闯关）版本更新说明

本文档记录项目主线版本演进与核心变更，供研发、测试与本地打包验收参考。

---

## v5.2.0（2026-12-17） 场景音乐、角色对白与跟读

- 小火车的吸附点随列车进站同步移动，修复第二题右移。修正“桃”“小”的重复选项，并给六组词语列车补录整词。
- 喂咕噜等表扬和复读结束再换题，小火车播完整合读再发车，果园按顺序播放引导、目标、报数和反馈。离开关卡可即时取消待播音频。
- 增加八首独立配乐、四种角色音色和 43 条离线台词，加入采摘音阶、蒸汽、翻页等音效。连续触发同一个多句事件时轮换说法。
- 根据家长设置累计前台游戏时间。到点后等待当前语音和拖拽结束，暂停游戏并播放眨眼提示，点播放按钮继续。
- 声调练习给出平、升、降升、降四种走向提示。含模型的 Windows 版可离线匹配中文目标词。音量只控制声波显示，跟读结果不用于发音打分。

## v5.1.0（2026-12-17）—— 全模块三段式深化、拼音重构与贴纸沙盒版

围绕 **“部编版标准拼音进阶 + 洪恩式三段微冒险闭环 + Sago Mini/Pok Pok 贴纸互动沙盒”**，完成三大阶段、覆盖全部 6 大玩法关卡与外围系统的内容深化，并保持 **100% 纯离线、零识字门槛、零惩罚** 幼教体验。

### 1. 拼音课程体系与离线音频全面重构（Phase 1）
- **完整 63 音素 × 9 单元课程**（[`pinyinCurriculum.ts`](games/pinyin-td/src/v5/content/pinyinCurriculum.ts)、[`PinyinSession.ts`](games/pinyin-td/src/v5/learn/PinyinSession.ts)）：涵盖 23 个声母、24 个韵母（单韵母/复韵母/鼻韵母）及 16 个整体认读音节，纳入 `b/p/d/q`、`n/l`、`平翘舌 zh/ch/sh/r vs z/c/s` 与前后鼻音等易混音对比；支持基于年龄段解锁与家长手动切换单元。
- **零识字图像记忆辅助**（[`PinyinArtBadge.ts`](games/pinyin-td/src/v5/ui/PinyinArtBadge.ts)、[`UnitSelectorPill.ts`](games/pinyin-td/src/v5/ui/UnitSelectorPill.ts)）：使用程序化 Canvas2D 形象记忆徽章辅助形音联结，并新增零文字拼音单元选择胶囊。
- **标准普通话音库与 191 条离线教学配音**：升级 `scripts/prepare-phonics-audio.mjs` 统一生成 23 声母柔和包络发音与全音节标准普通话录音（共 326 个离线 `phonics/` MP3），并合入 [`manifest-v5-pinyin.csv`](tools/tts/manifest-v5-pinyin.csv)（120 条）、[`manifest-v5-phase2.csv`](tools/tts/manifest-v5-phase2.csv)（52 条）、[`manifest-v5-phase3.csv`](tools/tts/manifest-v5-phase3.csv)（19 条）顺口溜、拼读规则、生活词语与场景引导配音。

### 2. 全岛 6 大关卡升级「三段式游戏化闭环」（Phase 1 & Phase 2）
- **第 1 关 · 喂咕噜（`FeedGuluScene`）**：`intro -> contrast -> word`（音素/顺口溜导入 → 形近/易混音辨析 → 拼音关联词语喂食），新增易错音定向巩固与生活实物联结。
- **第 2 关 · 拼音小火车（`TrainBlendScene`）**：扩充为 **36 个两拼音节 + 12 个三拼音节 + 6 组双音节词列车（`木马/大山/西瓜/小马/萝卜/花朵`）**，推进 `two -> rule_or_three -> word_train` 玩法：支持按声调动态匹配韵母音高、`j/q/x + ü` 去点魔法演示与双字词语串联驾驶。
- **第 3 关 · 声调滑滑梯（`ToneSlideScene`）**：扩充为 **24 组声调**（完整纳入 `ü` 四声 `ǖ/ǘ/ǚ/ǜ`），升级 `warmup -> pick -> meaning`：单轨轮廓学调 → 多轨听音辨调（遮罩提示仅保留声调符号与声音）→ 同音变调变礼物魔法（如 `mā/mǎ`、`bā/bá`）；并修复多轨模式下斜向拖入上方滑道被邻轨吸附与中途松手未回弹树桩的交互缺陷。
- **第 4 关 · 汉字魔法画（`HanziMagicScene`）**：扩展至 **30 个汉字**（18 象形 + 4 方位时间 + 8 会意合体），升级 `trace -> combine -> word`：叠加象形底图辅助（[`HanziPictographArt.ts`](games/pinyin-td/src/v5/ui/HanziPictographArt.ts)）描红 → **8 组双字根合体成字**（`林/明/休/森/鲜/好/尖/看`）→ **6 组两字词语拼配**（`火山/小马/下雨/森林/明天/大鱼`）。
- **第 5 关 · 数果果（`CountOrchardScene`）**：升级 `pick -> fill -> equal share`（5 轮三阶段）：十格阵一眼识数摘果 → 已有果篮基础上接续数齐 → 豆豆与咕噜双碗公平平分果实。
- **第 6 关 · 形状拼拼乐（`ShapeCastleScene`）**：扩充至 **9 套立体黏土积木造物**（新增小火车、小蝴蝶、许愿树、魔法皇冠），升级 `build -> discriminate -> toybox`：多块建构 + 托盘干扰积木无错辨别 + 成品互动玩具箱结局。

### 3. 有声贴纸互动舞台、地图彩蛋与家长报告升级（Phase 3）
- **贴纸册与野餐互动舞台**（[`stickers.ts`](games/pinyin-td/src/v5/content/stickers.ts)、[`StickerBookScene.ts`](games/pinyin-td/src/v5/scenes/StickerBookScene.ts)、[`Save.ts`](games/pinyin-td/src/v5/core/Save.ts)）：扩充至 **18 张有声贴纸**，支持「图鉴点读（`album` 6×3 网格）」与「草地野餐互动舞台（`stage`）」双模式切换；拖拽贴纸至草地可跨会话持久化保存，点击可触发语音和动画，拖动食物贴纸还可直接投喂舞台咕噜；修复拖拽落位重绘视图时的已销毁节点空引用报错。
- **地图互动彩蛋**（[`MapScene.ts`](games/pinyin-td/src/v5/scenes/MapScene.ts)）：新增地图可点击咕噜互动动画，每偶数次彩蛋点击随机掉落拼音惊喜语音泡泡。
- **家长设置与 9 维报告**（[`ParentScene.ts`](games/pinyin-td/src/v5/scenes/ParentScene.ts)）：新增 **声母/韵母/整读/拼读/声调/汉字/数数/形状/贴纸** 9 项分栏掌握统计、近期需巩固音素提示，以及 `护眼 10 / 15 / 20 / 30 分` 时长循环切换（优化双行统计排版避免与按钮重叠）。
- **桌面/TV 安全退出与两步手势交互升级**：
  - 统一桌面壳（`kidDesktop.quitApp`）、TV 返回键、顶部退出门按钮与 Esc 确认弹层退出流程（[`AppExit.ts`](games/pinyin-td/src/v5/core/AppExit.ts)、[`ExitConfirmOverlay.ts`](games/pinyin-td/src/v5/ui/ExitConfirmOverlay.ts)、[`Hud.ts`](games/pinyin-td/src/v5/ui/Hud.ts)、[`AppContext.ts`](games/pinyin-td/src/v5/scenes/AppContext.ts)）。
  - 新增首次开启摄像头的两步互动手势引导（挥手/轻拍 → 抓星星入篮）、多态 3D 黏土小手光环，以及带物理惯性与悬停/抓握态感知的丝滑拖拽（[`GestureGuideOverlay.ts`](games/pinyin-td/src/v5/ui/GestureGuideOverlay.ts)、[`ClayHandArt.ts`](games/pinyin-td/src/v5/ui/ClayHandArt.ts)、[`DragController.ts`](games/pinyin-td/src/v5/ui/DragController.ts)、[`HandBridge.ts`](games/pinyin-td/src/v5/input/HandBridge.ts)、[`HandHint.ts`](games/pinyin-td/src/v5/ui/HandHint.ts)、[`MultimodalOverlay.ts`](games/pinyin-td/src/v5/ui/MultimodalOverlay.ts)）。

### 4. 修改记录与提交索引

| 阶段 / 提交 | 主要变更内容 | 涉及核心文件 |
| :--- | :--- | :--- |
| `5a5fba1` / `ab10132`（Phase 1） | 63 音素 / 9 单元拼音课程、120 条拼音 TTS、音素徽章/单元胶囊，及 `FeedGulu` / `TrainBlend` / `ToneSlide` 三段式重构 | `pinyinCurriculum.ts`、`PinyinSession.ts`、`PinyinArtBadge.ts`、`UnitSelectorPill.ts`、`FeedGuluScene.ts`、`TrainBlendScene.ts`、`ToneSlideScene.ts`、`toneItems.ts`、`trainItems.ts`、`prepare-phonics-audio.mjs`、`tools/tts/manifest-v5-pinyin.csv`、`docs/superpowers/specs/2026-12-16-v5-pinyin-deepening-design.md` |
| `c1b1c00`（Phase 2） | `HanziMagic`（30 字 + 合体 + 组词 + 象形底图）、`CountOrchard`（十格阵 + 接续计数 + 平分）、`ShapeCastle`（9 造物 + 干扰积木 + 玩具箱）与 52 条 TTS | `HanziPictographArt.ts`、`hanziItems.ts`、`countItems.ts`、`shapeItems.ts`、`HanziMagicScene.ts`、`CountOrchardScene.ts`、`ShapeCastleScene.ts`、`phase2-curriculum.test.ts`、`tools/tts/manifest-v5-phase2.csv`、`docs/superpowers/specs/2026-12-16-v5-hanzi-count-shape-deepening-design.md` |
| `40768d7`（Phase 3 & 修复） | 18 张有声贴纸、双模式舞台与 `stickerStage` 存档、地图咕噜彩蛋、家长 9 维报告与护眼开关、19 条 TTS、`ToneSlide` 斜拖轨道与 `StickerBook` 空引用修复、E2E 补充校验 | `stickers.ts`、`Save.ts`、`core.test.ts`、`StickerBookScene.ts`、`MapScene.ts`、`ParentScene.ts`、`ToneSlideScene.ts`、`main.ts`、`v5-usability-audit.mjs`、`tools/tts/manifest-v5-phase3.csv`、`docs/superpowers/specs/2026-12-16-v5-sticker-sandbox-and-meta-design.md` |
| `1c814a1`（文档） | 升级根包版本号至 `5.1.0`，补充 `v5.1.0` 版本说明与修改记录 | `package.json`、`CHANGELOG.md`、`README.md` |
| 本次提交 | 补全桌面/TV 安全退出链路、两步手势引导、3D 黏土手势表现与物理拖拽体验升级 | `AppExit.ts`、`AppContext.ts`、`Hud.ts`、`ExitConfirmOverlay.ts`、`GestureGuideOverlay.ts`、`ClayHandArt.ts`、`DragController.ts`、`HandBridge.ts`、`HandHint.ts`、`MultimodalOverlay.ts`、`CHANGELOG.md` |

### 5. 质量验证基线（已实测全通过）
- `npm run type-check --prefix games/pinyin-td` & `npm run lint --prefix games/pinyin-td`：0 错误、0 告警。
- `npm test --prefix games/pinyin-td`：**8 个测试文件 / 50 项 Vitest 单元测试** 全通过。
- `npm run build:desktop --prefix games/pinyin-td`：`--base=./` 离线生产构建通过（808 modules）。
- Playwright 全流程离线审计（`games/pinyin-td/e2e/v5-usability-audit.mjs`）：**31 项检查全通过**，`Errors: 0, HTTP>=400: 0, External blocked: 0`（覆盖真实离线 MediaPipe/WebAudio 硬件管线、1–6 号站点全三段流程、贴纸舞台拖拽持久化与家长设置 9 维报告）。

---

## v5.0.0（2026-12-16）——「豆豆黏土岛」全架构重塑版

以 **3–6 岁幼教体验、100% 纯离线运行、工作室级 3D 黏土绘本美学** 为目标，将前代多套重叠框架收口归档至 `_archive/pinyin-td-src/`，基于 **PixiJS v8 + TypeScript** 完整重建主工程（桌面生产包主 JS 仅 ~150 KB / gzip ~44 KB）。

### 1. 视觉与交互全面重塑
- **工作室 3D 黏土画风 + Fluent Emoji 3D 融合**：重绘全套地图岛屿、野餐草坪、铁道牧场、阳光果园、木框积木台、游乐场滑梯、书法画室与全套木框 HUD 按钮。
- **极简零文字幼儿 UI**：界面彻底去除非学习文字与按钮标题；采用圆润手写风格数字与幼儿标准单层 `a` / 开尾 `g` 拼音字体；全游戏零红叉、零倒计时、零惩罚。
- **全比例无黑边适配**：通过 `setBackdropEdge` 边缘纹理无缝延展，兼容 16:9（1920×1080 / 1280×720）、16:10 平板（1280×800）及 4:3 iPad（1024×768）。

### 2. 全岛 6 大「单动词」核心关卡
- **第 1 关 · 喂咕噜（`FeedGuluScene`）**：拖食物与声母/韵母黄油曲奇喂食小怪兽；3 档 Leitner 记忆调度 + 3 阶无错脚手架（轻声重播 → 发光晕 → 白手套牵引）；2/3 档短促声母韵母双遍清晰播读防漏听。
- **第 2 关 · 拼音小火车（`TrainBlendScene`）**：拖动韵母车厢挂接声母蒸汽火车头；覆盖 15 组声调、音节与 3D 实物图 100% 严丝合缝的规范组合（`bō / pō / pá / mǎ / mó / mù / fā / dà / tù / nǐ / lí / gǔ / jī / qī / xī`），挂接后显示标调音节横幅并鸣笛驶出。
- **第 3 关 · 声调滑滑梯（`ToneSlideScene`）**：沿 `a / o / e / i / u` 四声轮廓滑梯拖动豆豆，实时根据轨道高度变化播放音高反馈与真人标准四声，起滑瞬间自动巩固发音。
- **第 4 关 · 汉字魔法画（`HanziMagicScene`）**：12 个 2–4 画经典象形字（日/月/山/水/火/木/口/人/大/小/马/土）离线笔顺描红，最后一笔落成即变身为发光 3D 物体。
- **第 5 关 · 数果果（`CountOrchardScene`）**：根据 `3–4 岁 (1–5)`、`4–5 岁 (2–7)`、`5–6 岁 (3–10)` 自动调配水果数量，树上多挂 2 颗防盲拖；支持拖拽计数、伸手指 1–5 魔法飞果与语音报数。
- **第 6 关 · 形状拼拼乐（`ShapeCastleScene`）**：5 套立体黏土积木作品（小房子、小火箭、太阳城堡、小帆船、小机器人），支持自由配色与拼完「活起来」欢呼动画，并优化底板不遮挡内部槽位及误放高光纠错。
- **收集、彩蛋与家长区**：12 张立体白边贴纸的《贴纸册》、6 关全 3 星（18 星）解锁地图豆豆宝石皇冠彩蛋；家长区需长按齿轮 **3 秒** 进入，提供分龄切换、练习档位手动指定、音效/音乐/手势/语音开关与全 6 关进度总览。

### 3. 全离线「听说读 + 手势」多模态引擎
- **真人普通话读音升级**：
  - 通过 `scripts/prepare-phonics-audio.mjs` 引入并归一化 `a / o / e / i / u / ü` 全部四声真人录音（彻底替换存在偏调/误读的合成单韵母音频），并将全部 12 个象形字（含此前易发偏的三声字）升级为真人普通话录音。
  - 数果果提示语规范为汉字量词（“摘一个 / 摘两个…”）；全 6 关通关遮罩接入各自专属庆贺语音。
- **手势交互（`HandBridge`）**：懒加载本地 `public/mediapipe/` WASM 与 `hand_landmarker.task`；去除遮挡画面的调试绿框，替换为画布内悬浮 3D 魔法小手、金色捏合光环与星尘拖尾；加入 2 帧抓握/3 帧松手防抖及 140ms 短暂丢手续传；支持 3 岁全拳抓握与 5 岁双指捏合，合成原生 `PointerEvent` 通用于全部 6 关，并支持地图 1.05s 悬停进关（屏蔽顶部 HUD 误触发）。
- **语音互动（`VoiceBridge`）**：A 层采用纯离线 WebAudio `AnalyserNode` 驱动底栏彩虹声波与大声跟读离线夸奖；B 层支持可选 `SpeechRecognition (zh-CN)`，涵盖幼儿单字简称与拼音同音词并直通全 6 关作答。

### 4. 构建与自动化质量验证升级
- 更新 `build/build.ps1` 的 `test` 目标，切换至 v5 全套 Playwright E2E 验证脚本。
- **质量验证基线（已实测全通过）**：
  - `npm run type-check` & `npm run lint`：0 错误、0 告警
  - `npm test`：**28/28** Vitest 单元测试（含全课程 MP3 磁盘存在性与小火车同调校验）
  - `npm run build:desktop`：`--base=./` 生产构建通过
  - Playwright 端到端：`v5-verify.mjs`（13 项）+ `v5-m2-verify.mjs`（13 项）+ `v5-m3-verify.mjs`（12 项）+ `v5-usability-audit.mjs`（20 项，含强制阻断外网状态下真实虚拟摄像头加载离线 MediaPipe 与麦克风激活），全部 **0 报错、0 404、0 外网请求**。

---

## 历史版本概要

- **v4.0（`feat/v4-pixi-matter-overhaul`）**：PixiJS + Matter.js 绘本重构及 Electron ASR / 长按退出与多比例适配加固（PR #2）。
- **v3.0（`feat/v3-pixi-overhaul`）**：5 大主题岛 × 30 关 S 形大地图、15 种单动词模板与双人/双手体感引擎初版（现归档于 `_archive/pinyin-td-src/`）。
- **v1.x–v2.x**：早期 Phaser 3 塔防原型、DOM 记忆/拼图与纸艺闯关模式（现归档于 `_archive/pinyin-td-src/`）。
