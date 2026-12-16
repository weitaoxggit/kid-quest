# Kid-Quest v5 第 1 期：完整拼音课纲、离线音频与拼音三关深化设计

- 日期：2026-12-16
- 基线分支：`master`（在 v5.0.0 黏土岛基础上深化）
- 状态：已获用户确认（方案 A 第 1 期：完整部编版课纲 + 构建期离线音频全量补全 + 3 阶段微冒险闭环）

## 1. 目标与问题收敛

针对当前 v5 拼音部分存在的三大核心缺陷：
1. **课纲残缺**：缺 9 个声母（`zh ch sh r z c s y w`）、缺复韵母 `ui iu ie üe er` 与全部 9 个鼻韵母、缺全部 16 个整体认读音节、缺三拼音节及 `j/q/x/y` 遇 `ü` 去点规则。
2. **发音与音形义割裂**：
   - `prepare-phonics-audio.mjs` 通过硬截 `bo1/de1` 前 `0.23s` 生成声母呼读音，短促生硬，且缺少口诀联想与嘴型记忆锚点；
   - `TrainBlendScene` 下方车厢点按播放 1 声不带调韵母，拖入车头却播目标声调，导致孩子听觉错位；
   - 字母饼干光秃秃无象形联想，缺乏 `b/p/d/q`、平翘舌、鼻边音专项抗混淆训练。
3. **游戏环节单薄、缺少听辨**：
   - `FeedGuluScene` / `TrainBlendScene` 只是单一拖拽动作重复 5 轮；
   - `ToneSlideScene` 每轮仅显示 1 条滑梯，无需听音辨调，拖过去即可过关，且缺少 `ü` 四声与“一音四调变词义”展示。

## 2. 完整部编版拼音课纲（63 知识点 + 9 单元）

统一定义于 `games/pinyin-td/src/v5/content/pinyinCurriculum.ts`：

| 单元 | 主题 | 涵盖知识点 | 核心难点 / 口诀焦点 |
| :--- | :--- | :--- | :--- |
| Unit 1 | 单韵母乐园 | `a o e i u ü`（含全部四声 `ā..ǜ`） | 开口嘴型、声调轨道感 |
| Unit 2 | 唇舌声母与镜像防混 | `b p m f`, `d t n l` | `b/p/d/q` 方向口诀、鼻边音 `n/l` |
| Unit 3 | 舌根与舌面声母 | `g k h`, `j q x` | `g/q` 辨析、为 `j q x + ü` 铺路 |
| Unit 4 | 平翘舌与半元音 | `zh ch sh r`, `z c s`, `y w` | 平舌 vs 翘舌听辨对比 |
| Unit 5 | 复韵母滑梯家族 | `ai ei ui`, `ao ou iu`, `ie üe er` | 两音滑动连读、标调歌“有 a 找 a…” |
| Unit 6 | 前后鼻韵母 | `an en in un ün` vs `ang eng ing ong` | 前鼻 `n` vs 后鼻 `ng` 听辨 |
| Unit 7 | 整体认读 16 音节 | `zhi chi shi ri`, `zi ci si`, `yi wu yu`, `ye yue yuan`, `yin yun ying` | 整体直呼，不拆拼 |
| Unit 8 | 两拼与 `j/q/x/y+ü` 魔法 | 36+ 高频生活词汇两拼音节（含 `jū qū xū lǘ nǚ`） | “前音轻短后音重”、“小 ü 见 j q x 擦眼泪” |
| Unit 9 | 三拼音节火箭 | 14 组三拼音节（`guā huā kuā duō tuō luó jiā qiā xiā xiǎo` 等） | “声轻介快韵母响”，挂接介母+韵母双车厢 |

### 2.1 单元推进、分龄与零文字切换
- **Leitner 推进**：沿用 `Mastery.ts` 盒号 `0..4`。当前单元 ≥ 70% 项盒号 `>= 2` 自动解锁下一单元；同时在 `Save.ts` 中新增可选 `pinyinUnitOverride?: number`（向后兼容 `version: 1` 存档，不破坏现有存档字段）。
- **零识字门槛单元切换**：在拼音三关顶部进度条右侧增设“单元图标胶囊”（纯字母+图标徽章，无说明文字），点击可展开已解锁单元气泡直接重练某一类主题；家长区（`ParentScene`）同步开放一键解锁/指定单元。
- **年龄分层（`AGE_PROFILES`）**：
  - `3–4 岁`：聚焦 Unit 1–3 与两拼基础，2 选项、保留视觉口诀小图标、语速 `0.90`、三拼自动降级为复韵母滑合体验；
  - `4–5 岁`：开放 Unit 1–7 及两拼/基础规则，3 选项、保留部分锚点、语速 `0.96`；
  - `5–6 岁`：全 9 单元开放（含前后鼻音、整体认读与三拼），3 选项、辨音期隐藏图像/锚点提示实现纯听音挑战，语速 `1.00`。

## 3. 构建期全量离线音频管线

1. **标准音节真人录音（[prepare-phonics-audio.mjs](file:///d:/Workspace/py/llm_work/kid-quest/games/pinyin-td/scripts/prepare-phonics-audio.mjs)）**
   - 从 `audio-cmn` / `mp3-chinese-pinyin-sound` 在构建期拉取并缓存至 `tools/tts/.cache-cmn/`，输出规范化（-16 LUFS，24kHz 单声道）静态 MP3 至 `games/pinyin-td/public/audio/phonics/`：
     - 补全 `ü` 四声（`py_v1..v4`）及全部单韵母四声；
     - 补全 23 声母轻短呼读音：取消 `0.23s` 生硬截断，改为 `atrim=0:0.34,afade=t=out:st=0.22:d=0.12` 的温和自然呼读（补充 `zh ch sh r z c s y w`）；
     - 补全复/鼻韵母标准音、16 整体认读音节、36+ 两拼与 14 三拼例词音节，以及声调对照词音节（如 `ma1..ma4`, `ba1..ba4`, `yi1..yi4`, `tu1..tu4`）。
2. **趣味口诀、词义与互动引导配音（`tools/tts/manifest-v5-pinyin.csv` + `edge-tts.mjs`）**
   - 使用 `zh-CN-YunxiaNeural`（童声豆豆）与 `zh-CN-XiaoyiNeural`（旁白）在构建期批量生成静态 MP3 至 `games/pinyin-td/public/audio/tts-v5/`：
     - 63 个字母的短口诀与词义提示（每条 ≤ 18 字，如“b，右下半圆 b b b，广播的 b！”）；
     - 规则语音（“小 ü 见到 j q x，擦掉眼泪笑嘻嘻，还念 ü！”、“声轻介快韵母响！”）；
     - 新游戏阶段引导与反馈（听音选滑梯、双胞胎辨音、三拼合体欢呼）。
   - 生成 `games/pinyin-td/public/audio/phonics/manifest.json` 供构建验证与音频资源审计，确保游戏运行时**零外部网络请求、零 404**。

## 4. 三大拼音关卡「3 阶段微冒险」深化设计

### 4.1 关卡一「喂咕噜」：拼音感知与辨音食谱（[FeedGuluScene.ts](file:///d:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/v5/scenes/FeedGuluScene.ts)）
- **视觉升级（Canvas2D 纹理生成器 `PinyinArtBadge.ts`）**：饼干与提示卡自动绘制软萌矢量象形简画（如 `b` 配小收音机/右半圆弧高亮、`d` 配马蹄/左半圆弧、`m` 配双门洞、`ü` 配小鱼吹泡泡、`zh` 配卷舌波浪）。
- **每局 6 步 · 3 阶段**：
  - **Phase 1（第 1–2 步 · 认识新音）**：无干扰或双卡初识，托盘摆出当前单元新字母饼干（含象形记忆徽章）。点按饼干即播「轻短呼读 + 趣味口诀」，拖进咕噜嘴里触发嚼食与星光，强化第一印象。
  - **Phase 2（第 3–4 步 · 双胞胎防混淆辨音）**：围绕当前单元的易混组（`b/p/d/q`、`n/l`、`zh/z`、`ch/c`、`sh/s`、`an/ang`、`ei/ie`、`ui/iu`）出对比干扰项。`3–5 岁` 保留记忆锚点角标，`5–6 岁` 隐藏角标纯听音；拖错后触发咕噜温和摇头 + 弹回 + 错误阶梯提示（高亮并重读口诀区别）。
  - **Phase 3（第 5–6 步 · 听词抓音/音义落地）**：咕噜想吃真实事物（食物或常用物图片，如“苹果 / 小马 / 西瓜 / 兔子 / 梨子”），语音引导“找找小马 `mǎ` 的声母 `m`！”（或整体认读音节 `yú`），喂对后食物与字母一起冒星星庆祝。
- **保留与兼容**：保留 `Tier 1` 基础食物启蒙兼容（对于 `3–4 岁` 首次进入或 `tierOverride === 1` 可选切回食物词库），`FeedDebugState` 保留原有字段并新增 `phase` 与 `unitId`。

### 4.2 关卡二「拼音小火车」：两拼 / 三拼 / 规则魔法列车（[TrainBlendScene.ts](file:///d:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/v5/scenes/TrainBlendScene.ts)）
- **核心修复**：每节备选韵母车厢上**直接显示带调韵母**（如 `ǎ`、`ō`、`uā`），点按车厢播放与目标声调完全一致的真人音节，彻底解决点按音与拼合音不一致问题。
- **每局 5 步 · 3 阶段**：
  - **Phase 1（第 1–2 步 · 两拼碰碰车）**：拖动正确韵母车厢挂接声母车头后，车头与车厢执行“蓄力→相碰弹开再紧扣”碰撞动画（具象“两音相连猛一碰”），随后目标 3D 实物贴图跃入车厢内欢呼开走。
  - **Phase 2（第 3–4 步 · 规则魔法 / 三拼双节挂接）**：
    - 当抽到 `j / q / x + ü` 组（如 `jū / qū / xū`）时，备选车厢呈现带两点眼泪水滴的 `ǖ`，拖上挂钩瞬间触发**两点化作星星飞走变为 `jū` 的动画特效**并播“小 ü 见到 j q x 擦掉眼泪笑嘻嘻”；
    - 当单元已解锁 Unit 9（或 `4–6 岁` 进阶轮）抽到三拼音节（如 `g + u + ā → guā 西瓜`），火车提供**连续两格挂钩（介母位 + 韵母位）**：先挂介母 `u` 播放 `g-u`，再挂韵母 `ā` 合成 `guā`，同时展示西瓜实物。
  - **Phase 3（第 5 步 · 双词满载专列）**：在同一列长火车上连续拼完两节同词音节（如 `xī` + `guā` 或 `xiǎo` + `mǎ`），凑齐整词后满载水果/小动物的大火车鸣笛驶向终点站！
- **`TrainDebugState` 兼容扩展**：保留 `round / totalRounds / syllable / hitch / slots / locked / finished`，新增 `phase / stepInRound / pendingFinal` 供 E2E 精确断言。

### 4.3 关卡三「声调滑滑梯」：听音辨调 + 音义变魔术游乐场（[ToneSlideScene.ts](file:///d:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/v5/scenes/ToneSlideScene.ts)）
- **核心升级**：补全 `ü`（`ǖ ǘ ǚ ǜ`）与真实词音节，告别单轨道无脑滑动，正式启用 `v5_slide_pick`。
- **每局 5 步 · 3 阶段**：
  - **Phase 1（第 1–2 步 · 滑梯调感热身）**：单条带地形装饰（云朵平路、小山坡、山谷U弯、大滑坡）的声调滑梯，带 `ü` 在内随机练习，沿轨迹实时音高音效跟随手指高低变化。
  - **Phase 2（第 3–4 步 · 听音选滑梯对比挑战）**：
    - 屏幕同屏垂直错落呈现 **2 条（3–4 岁）或 3 条（4–6 岁）不同调型的小型彩色滑梯**，每条滑梯旁只标调号形状图标（`ˉ ˊ ˇ ˋ`），豆豆站在左侧共享起点等待；
    - 系统播报目标带调读音（如 `á` 或 `bá`），孩子听音后将豆豆拖到正确那条滑梯并沿轨滑完；
    - **无错纠偏**：若试图滑向错误滑梯，滑梯轻晃弹回起点，先播放该错误滑梯对应的调型对比声（提示差异），再由三级脚手架高亮正确滑梯入口并重播目标音。
  - **Phase 3（第 5 步 · 同音四调变魔术）**：选一个高辨识度真实汉字声调对（如 `mā 妈妈` vs `mǎ 小马`、`bā 八` vs `bá 拔萝卜`、`yī 衣服` vs `yǐ 椅子`），同一屏对比两条滑梯，滑完对应声调滑梯立刻在终点弹出该声调对应的 3D 实物画面并朗读词句，让孩子直观理解“声调变、意思变”。
- **`SlideDebugState` 兼容扩展**：保留 `round / totalRounds / tone / marked / progress / curve / locked / finished`，新增 `phase` 与 `tracks?: Array<{ tone: ToneNumber; curve: Point2D[] }>`。

## 5. 多模态、异常保护与测试策略

- **手势与语音**：三关均保留并适配 `getVoiceCandidates()`、`onVoiceCommand()` 与 [DragController.ts](file:///d:/Workspace/py/llm_work/kid-quest/games/pinyin-td/src/v5/ui/DragController.ts) 隔空拖拽手势。多滑梯模式下支持隔空手指沿目标滑梯曲线推进或直接语音喊“一声/二声/三声/四声/音节”。
- **容错与零报错**：任何音频缺失先优雅降级到 `SpeechSynthesis`；动态 Canvas2D 纹理在 Scene `exit()` 时统一清理释放，避免 GPU 纹理泄漏；旧存档无 `pinyinUnitOverride` 时安全回退到自动推进。
- **自动化验证**：
  1. Vitest 单测：课纲 63 项完整性检验、单元推进与防混淆配对纯函数、`j/q/x+ü` 变换规则、三拼双挂状态机、多滑梯投影选择算法；
  2. `npm run type-check` & `npm run lint` & `npm run build:desktop` 全过；
  3. Playwright E2E（[v5-usability-audit.mjs](file:///d:/Workspace/py/llm_work/kid-quest/games/pinyin-td/e2e/v5-usability-audit.mjs) 扩展）：在严格拦截外网条件下，完整跑通 喂咕噜 3 阶段、小火车两拼+三拼/`ü` 变身、声调滑滑梯单轨+多轨听辨与语义变魔术，断言零控制台错误与零 404。
