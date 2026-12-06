# Kid-Quest（宝贝闯关）重塑设计规格：轻 3D 糖果卡通多场景与原生手势语音学习系统

- 日期：2026-12-06
- 状态：设计已确认，待审阅后进入实施计划
- 适用端：Windows 桌面版（Electron + 本地 ASR sidecar）与 Android 智能电视（Capacitor WebView + 遥控器 / 可选摄像头），全离线运行
- 源码主工程：`games/pinyin-td/`（核心新架构位于 `games/pinyin-td/src/quest/`）

---

## 1. 背景、定位与核心目标

### 1.1 现状问题
对照项目前期文档（`docs/2026-11-29-综合方案设计.md`）与当前 `src/kid/` 实现，主要存在三点断层：
1. **视觉质感不足**：当前 `src/kid/` 采用平涂细描边几何 SVG，缺乏立体光影、材质层次与玩具感，未达到参考图中阳光立体 3D 花园、奶油斜边卡片与果冻高光按钮的卡通质感。
2. **学习内容单薄且割裂**：后续改版砍掉了拼音与汉字体系，导致缺乏围绕**拼音拼读、汉字偏旁/笔顺、英语拼词**的系统化闯关内容。
3. **手势交互停留在“模拟鼠标”**：底层已有 `HandTracker.ts`（MediaPipe 21 点 + 1€ 滤波），但游戏内仍以“悬停 0.6s 点击”为主，缺少挥砍、掌心平移、食指描红、静态比数与声调轨迹等适合 4–6 岁儿童的原生手势玩法。

### 1.2 重塑目标
打造一款**「轻 3D 糖果卡通主世界 + 5 个原生手势学习场景 + 三通道情感语音与跟读闭环」**的幼儿启蒙游戏：
- **年龄全阶覆盖（4–6 岁）**：同一套游戏按家长设定的年龄档自动调整选项数、提示容差、手势门槛与题库深度——**中班（4–5 岁）**侧重听音辨识、象形大字与高频图词；**大班/幼小衔接（5–6 岁）**进阶两拼/三拼、声调辨析、偏旁合体组字与英语 CVC 拼读。
- **零挫败、无字也可玩**：大目标触控/手势容差、悬停/焦点自动语音播报、无红叉扣分与倒计时惩罚；无摄像头或电视端下自动平滑降级为鼠标/触屏或遥控方向键。

---

## 2. 互联网开源项目调研与吸收清单

本方案直接吸收以下已调研验证的开源方案与工具生态：

| 吸收来源 | 许可/性质 | 在本项目中的具体落地方式 |
|---|---|---|
| **Three.js + Toon 着色 (`buggzeth/three-js-toon-shader` / `cortiz2894/stylized-components` / `A Little Step` 思路)** | MIT | 构建 3D 阳光卡通花园主舞台：多阶渐变 `MeshToonMaterial`、球体蓬松树、微风摇摆草地、红顶小屋与 Q 版 3D 植物/小怪兽角色 |
| **`chanind/hanzi-writer`** | MIT | 引入作为汉字笔顺引擎，驱动《汉字偏旁魔法描红屋》的矢量笔顺演示与宽松指尖描红判定 |
| **`linmaobang/joye-preschool` / `lyonsymonds/pinyin_learn4kid` / `itsVicOC/hanzi-study`** | 开源参考 | 吸收拼音声韵调闯关阶梯、偏旁合体象形识字与 48+ 英语高频词卡结构、阳光露珠/贴纸激励体系 |
| **`davinfifield/mp3-chinese-pinyin-sound` / `hugolpz/audio-cmn`** | 开源音库参考 | 采用“声母 / 韵母 / 带调音节 / 汉字 / 英语单词”独立音素切分结构，彻底根治此前靠汉字谐音拼接导致拼读声调错乱的问题 |
| **`curiouslearning/FeedTheMonsterJS`** | 开源参考 | 吸收“怪兽吞食正确卡片 + 爱心吐泡泡情绪反馈”机制，改造为横向体感接物场景 |
| **`devkev2k6/Fruit-Slice-Game` & `andypotato/fingerpose`** | 开源参考 | 吸收高速移动线段防穿透碰撞与平滑轨迹算法（切音果），以及基于 21 关键点几何角度的 1–5 静态比数/手势姿态判定 |

---

## 3. 视觉规范与大厅选关体验

### 3.1 轻 3D 糖果卡通世界（`world3d/`）
- **场景要素**：渐变晴空蓝天光、呼吸太阳、缓慢漂移的立体云朵、分层丘陵草坪、白色木栅栏、红顶小木屋、蓬松三层球冠大树（随时间微幅摆动）。
- **角色设计（`CharacterRig.ts`）**：
  - 所有 3D 角色均由基础几何体（胶囊/椭球/圆锥/圆环）+ `MeshToonMaterial`（3 阶明暗梯度贴图）+ 暖色边缘高光程序化拼装，零重型外部贴图依赖，包体极轻且色彩饱满。
  - **伴学主角**：小狐狸**豆豆**（眨眼、呼吸、歪头、鼓掌、看向交互点）及 Q 版**植物小卫士**（豌豆射手、向日葵、小猫草、水花芽）。
  - **糊涂小怪兽**：戴西瓜头盔或蓝小桶的圆滚滚软糖萌物，受击时只会冒卡通星星、打哈欠或笑眯眯退场，严禁恐怖/尖牙/暗黑元素。

### 3.2 糖果立体前景 UI（`CandyKit.ts`）
高度还原参考图 1、2、3 的界面质感：
- **色彩基调**：奶油卡底 `#FFFDF7`、卡片底边阴影 `#D8D1C2`、果冻主绿 `#65C954`（高光 `#8CE478`、底边 `#439B35`）、阳光橙黄 `#FFB938`、天空蓝 `#67C3F3`、可可描边 `#4A342A`。
- **关键组件**：
  1. **奶油斜边卡片**：圆角 `28px`、顶部内高光、底部 `6px` 3D 厚度倒角，悬停/焦点时整体微弹放大（`scale(1.04)`，弹簧曲线）。
  2. **知识胶囊标签**：浮于卡片上沿的微倾白底胶囊（如 `m + ā`、`氵 + 青`、`c + at`）。
  3. **果冻高光按钮**：半透明顶部高光弧线 + 立体底部阴影，按下 `90ms` 压缩下沉并触发清脆物理音效。
  4. **毛玻璃顶栏与胶囊 Tab**：`backdrop-filter: blur(12px)` 半透明白胶囊，切换四大模块。
  5. **标题字效**：复用内置 `站酷快乐体`（`ZCOOLKuaiLe`），采用双层可可描边 + 彩色填充 + 立体投影。

### 3.3 大厅与选关动线
- **主世界大厅（`LobbyScreen.ts`）**：
  - 3D 花园占满全屏作为动态舞台，豆豆站在草坪左侧待机互动（点击或挥手招呼触发开心动作与短语音）。
  - 顶部毛玻璃导航栏提供 4 个主题入口：**`拼音大冒险`**、**`汉字魔法屋`**、**`英语小森林`**、**`体感游乐场`**。
  - 中央展示 3 张大号推荐玩法卡片（带动态微缩图案 + 语音自动朗读名称）。
  - 右上角仅保留 3 个圆润按钮：`声音开关`、`手势开关（含实时识别状态光点）`、`贴纸收集册`；`家长设置` 隐藏在长按 2 秒的算术门禁按钮后。
- **二级渐进选关网格（`LevelGridScreen.ts`）**：
  - 对齐参考图 1 布局：每关一张奶油卡片，显示序号徽章、知识组合胶囊（`m + ā`）、双角色小图标、难度小标签（入门/基础/进阶）及绿色 `开始冒险 ▶` 按钮；未解锁关卡呈柔和灰白并可在家长页开启“自由全解锁”。

---

## 4. 五大游戏场景与「手势 + 语音 + 学习」原生设计

所有场景共用统一交互契约：摄像头手势、鼠标/触屏、TV 遥控器均可完整游玩；每次答错不扣分，第 1 次温柔弹回并鼓励，第 2 次自动高亮正确目标并语音示范。

### 4.1 场景一：【花园拼合守护战】（`GardenDefenseScene.ts`，旗舰 3D 场景）
- **学习覆盖**：拼音两拼/三拼（`m+ā`、`g+u+ā`）、汉字偏旁组字（`氵+青=清`、`木+子=李`）、英语 CVC 拼词（`c+at=cat`、`d+og=dog`）。
- **核心机制（融合代替阻断）**：
  - 3D 5 行草坪右侧缓缓走来戴西瓜帽/小水桶的糊涂小怪兽，头顶气泡展示目标读音与配图线索，不再弹出全屏试卷打断视野。
  - 草坪前方设**魔法融合台**：展示当前关卡的声母/韵母、偏旁/部件或字母组合能量卡。
  - **交互方式**：
    - **手势**：隔空捏合或悬停磁吸抓取两张关联能量卡（如 `m` 与 `ā`）拖向融合点，触发合体闪光并在对应行种出 3D 植物发射阳光泡泡，哄走小怪兽。
    - **语音（Desktop ASR）**：直接大声读出合体音节/汉字/单词，识别命中后自动完成融合并额外发射一轮彩虹泡泡。
  - **节奏**：每关 4–6 波小怪兽，单局约 90–150 秒；开局自带护卫豆芽，确保低龄孩子只管开心拼合就能稳稳通关。

### 4.2 场景二：【果园挥手切音果】（`FruitSliceScene.ts`，高速挥砍体感）
- **学习覆盖**：拼音声母/韵母/四声调辨音、26 英文字母及高频英语单词。
- **核心机制**：
  - 屏幕底部向上抛起立体高光水果泡泡（苹果、西瓜、草莓、金橘），印有超大高清字母/音节/词卡。
  - 豆豆先播报目标音（如“切出 bā！”或“切开 apple 苹果！”）。
  - **手势（防穿透线段算法）**：手掌快速挥动在画面绘出彩虹星尘光剑；计算相邻两帧手部中心/食指连线与水果圆盘的线段-圆交点，避免高速甩手漏判。切中目标水果立刻爆裂出果汁粒子并弹出对应实物插画触发跟读；误切干扰果仅变软弹开并响起“唔？”提示音。

### 4.3 场景三：【汉字偏旁魔法描红屋】（`HanziMagicScene.ts`，精细手指交互）
- **学习覆盖**：中班象形字（日、月、水、火、山、木、口、人等）、大班偏旁构字（氵、木、日、口、女、亻等组合）及基础笔顺。
- **核心机制（两步闭环）**：
  1. **偏旁变变变**：左右两侧漂浮两个汉字部件（如 `日` 与 `月`），孩子用**双手合拢**或**捏合拖拽**把部件聚到魔法锅上方合成 `明`，播放 1.5 秒象形演化动效。
  2. **食指隔空魔法描红**：基于 `hanzi-writer` + 本地随包的 `hanzi-writer-data` JSON（通过自定义 `charDataLoader` 从本地 `public/data/hanzi/` 读取，绝不访问外网 CDN）渲染超大田字格与虚线笔顺指引，孩子伸出**食指指尖（`landmark 8`）**在空中按方向划动（同时支持鼠标/触摸划写）。判定采用**宽容吸附曲线**（路径贴近当前笔画起止向量且覆盖 ≥55% 即自动顺滑补全整笔并绽放星星），降低幼儿手部抖动挫败感；全字写完进入大声跟读。

### 4.4 场景四：【云朵接接乐 / 萌宠喂食站】（`CloudCatchScene.ts`，横向移动体感）
- **学习覆盖**：中英双语听音辨物、生活高频词（动物/水果/颜色/身体/交通工具）。
- **核心机制**：
  - 天空飘下系着小降落伞的云朵糖果，带清晰卡通图与大字词卡；地面 3D 萌宠“咕噜”推着小车待命。
  - 语音播报目标（如 `"Where is the banana?"` 或 `“想吃小鱼啦！”`）。
  - **手势**：孩子**左右平移手掌**，地面小车跟随平滑映射（带 1€ 滤波与边界缓冲）接住正确云朵；接住立刻张嘴咀嚼、眼睛变爱心并吐泡泡；接错云朵会变成轻飘小羽毛弹开。

### 4.5 场景五：【手势数字与声调魔法阵】（`TonePoseScene.ts`，静态姿态 & 轨迹分类）
- **学习覆盖**：中班数字 1–5 & 英语 `one–five`、拼音最难的**四声调（`ā á ǎ à`）肌肉记忆**。
- **核心机制**：
  - **比手指认数**：画面展示数量动物或英文数字卡片，基于 MediaPipe 21 点关节伸展角判定伸出 **1–5 根手指**（左下角同步显示实时半透明卡通手势轮廓镜，让孩子边看边比对），维持 `0.35s` 即点亮对应魔法宝石。
  - **四声调魔法过山车**：画面画出 1–4 声调对应的山坡轨道，听音后孩子**用手掌高度在空中划出声调曲线**（平划一声 `—`、上扬二声 `/`、先降后扬三声 `∨`、快速下劈四声 `\`），轨迹分类器宽容匹配后，发光星球沿轨道冲过终点音门。

---

## 5. 分龄课程数据与三通道语音设计

### 5.1 课程数据结构（`CurriculumRegistry.ts`）
```ts
export type AgeBand = 'middle' | 'senior';
export type SubjectKey = 'pinyin' | 'hanzi' | 'english' | 'arcade';
export type SceneKey = 'defense' | 'slice' | 'hanzi' | 'catch' | 'tone';

export interface FusionPair {
  left: string;       // 如 'm' / '氵' / 'c'
  right: string;      // 如 'ā' / '青' / 'at'
  result: string;     // 如 'mā' / '清' / 'cat'
  meaning?: string;   // 如 '妈妈' / '清水' / '小猫'
  illustrationId: string;
}

export interface CurriculumItem {
  id: string;
  kind: 'fusion' | 'choice' | 'hanzi' | 'catch' | 'tone' | 'count';
  promptText: string;       // 屏幕上方短提示（配套语音，不依赖识字）
  promptAudioId: string;    // 引导语音 ID
  targetAudioId: string;    // 标准目标字音/单词音 ID
  targetValue: string;      // 如 'mā' / '清' / 'cat' / '3' / 'tone2'
  distractors?: string[];   // 干扰项（中班 1-2 个，大班 2-3 个）
  fusion?: FusionPair;      // 合体玩法数据
  hanzi?: {
    char: string;
    pinyin: string;
    radicals?: [string, string];
    mnemonic: string;       // 象形/记忆口诀，如 '日和月在一起，变成明亮的明'
  };
  tone?: 1 | 2 | 3 | 4;
  count?: number;
  illustrationId: string;
}

export interface CurriculumLevel {
  id: string;
  subject: SubjectKey;
  scene: SceneKey;
  order: number;
  minAge: AgeBand;
  title: string;        // 如 '单韵母 a' / '偏旁组字'
  badgeText: string;    // 胶囊标，如 'm + ā' / 'c + at'
  tagText: string;      // 如 '入门练习'
  items: CurriculumItem[];
}
```
内容总量规划：
- **拼音**：声母 23 个、单/复/鼻韵母 24 个、经典两拼/三拼组 36+ 组、四声调组合 24+ 组；
- **汉字**：中班象形基础字 24 字 + 大班偏旁合体组字 24 组（覆盖 `hanzi-writer` 离线字形数据）；
- **英语**：26 字母 + 48 个分级核心词（动物/水果/颜色/数字/日常）+ 16 组 CVC 拼读。

### 5.2 三通道声音导演（`AudioDirector.ts`）
1. **标准教学字音通道**：独立加载随包打包的 `public/audio/phonics/` 标准清晰音节/汉字/英语词音频（构建期可从开源普通话音库 `mp3-chinese-pinyin-sound` / `audio-cmn` 抽取校音并补齐英语单词发音；缺失条目回退预生成音库或 WebSpeech），确保拼读声调 100% 准确，彻底不再使用同音字拼接凑音。
2. **情感伴学引导通道**：基于仓库已验证的 **IndexTTS 2.5**（`tools/tts/index-tts-gen.py` + `buddy.wav`）生成豆豆短句引导音至 `public/audio/tts-quest/`（每句 ≤ 12 字、≤ 2.0 秒，带丰富拟声词与惊喜/好奇情绪，Edge TTS 作生成兜底）；人声单通道播放且可被下一次交互自然打断，绝不阻塞视觉动画。
3. **即时反馈音效与开口 ASR 通道**：
   - WebAudio 合成按压、挥砍光刃、果汁溅射、描红星尘、合体“叮铃”音（首帧响应 < 80ms），有人声时 BGM 自动平缓压低（Ducking 至 -10dB）。
   - Windows 桌面端继续集成 `tools/asr/sidecar.mjs`（sherpa-onnx 流式识别），支持在《花园拼合守护战》口语充能及各场景胜利后“跟豆豆读一遍”；无设备或 TV 端自动平滑切换为“亲子跟读拍手确认”。

---

## 6. 技术架构、输入融合与性能/容错策略

### 6.1 模块目录结构（`games/pinyin-td/src/quest/`）
```text
games/pinyin-td/src/quest/
├── main.ts                    # 新版启动入口（挂载 WebGL 舞台 + CandyUI 层 + InputRouter）
├── core/
│   ├── SceneManager.ts        # 场景路由、资源预取、转场动画与严格销毁
│   ├── CurriculumRegistry.ts  # 课程包索引、分龄过滤、错题复习权重
│   └── SaveStore.ts           # v3 存档（露珠/贴纸/星级/开口次数），自动迁移 v2 存档
├── world3d/
│   ├── GardenStage.ts         # Three.js 3D 卡通花园主舞台与动态摄影机
│   ├── CharacterRig.ts        # 3D Toon 植物卫士、豆豆、糊涂小怪兽与弹性动画
│   └── QualityProfile.ts      # PC 高清档 / TV 流畅档自动侦测与降级策略
├── input/
│   ├── HandTracker.ts         # 封装升级 @mediapipe/tasks-vision + 1€ 滤波，输出完整 21 点
│   ├── GesturePrimitives.ts   # 原语解算：Slice / Steer / Trace / Pose(1-5 & 声调) / Pinch
│   ├── VoiceAsrBridge.ts      # 连接 127.0.0.1:17801 sherpa-onnx sidecar
│   └── InputRouter.ts         # 统一语义事件总线（摄像头 / 鼠触 / 键盘 / 遥控同源分发）
├── audio/
│   └── AudioDirector.ts       # 三通道混音、Ducking、三级音频兜底
├── ui/
│   ├── CandyKit.ts            # 奶油卡片 / 胶囊标 / 果冻按钮 / 毛玻璃顶栏 / 语音字幕气泡
│   ├── candy.css              # 糖果立体样式系统与弹簧动效
│   ├── LobbyScreen.ts         # 主大厅 + 贴纸收集册 + 家长算术锁设置面板
│   └── LevelGridScreen.ts     # 二级渐进选关网格
└── scenes/
    ├── GardenDefenseScene.ts
    ├── FruitSliceScene.ts
    ├── HanziMagicScene.ts
    ├── CloudCatchScene.ts
    └── TonePoseScene.ts
```

### 6.1.1 统一输入与存档核心契约
- **统一语义事件流（`InputRouter`）**：场景只订阅统一语义事件，支持摄像头、鼠标/触屏与 TV 遥控器透明切换：
  - `pointerMove / pinchStart / pinchEnd`（融合卡牌拖拽与精准点击）
  - `slice(segment: { x1; y1; x2; y2; speed })`（高速防穿透挥砍）
  - `steer(normalizedX: number)`（0–1 平滑横向移动）
  - `trace(point: { x; y; active })`（食指/指针连续笔画轨迹）
  - `pose(kind: 'fingers_1'..'fingers_5' | 'tone_1'..'tone_4' | 'open_palm' | 'fist')`（静态手势与声调轨迹）
  - `speak(transcript: string, confidence: number)`（ASR 本地识别结果）
- **存档 v3 结构（`SaveStore`）**：存储键 `kidquest.save.v3`，包含 `ageBand: 'middle' | 'senior'`、`soundOn: boolean`、`musicOn: boolean`、`gestureOn: boolean`、`unlockAllLevels: boolean`、`qualityMode: 'auto' | 'high' | 'tv'`、`dewDrops: number`、`stickers: string[]`、`clearedLevels: Record<string, { stars: number; bestAt: number }>`、`speakCountToday: { date: string; count: number }`；首次读取若存在 v2（`kidquest.kid.v2`）或 v1 存档，自动迁移年龄档与声音/手势偏好。

### 6.2 入口迁移与旧代码处置
- `games/pinyin-td/src/main.ts` 默认启动新 `startQuest()`；过渡期保留 `?legacy=1`（原 PvZ + 旧控制台）与 `?kid=1`（原豆豆岛），待新架构通过全量测试与用户验收后可清理冗余旧文件，保留 `shells/desktop/`、`shells/tv/`、`build/`、`tools/` 完全兼容。

### 6.3 PC 与智能电视（S65）性能双档策略
| 参数项 | PC 高清档（默认桌面） | TV 流畅档（Capacitor / 低 FPS 自动切换） |
|---|---|---|
| Canvas DPR | `min(devicePixelRatio, 2)` | `0.85` |
| 阴影方案 | Toon 柔和方向光阴影 | 关闭实时 ShadowMap，改用极轻贴地圆影（Blob Shadow） |
| 场景几何与粒子 | 动态飘落花瓣、全密度草丛晃动 | 合并静态草木 Mesh、低密度粒子 |
| 手势采样 | `960×540 @ 30fps` | `640×480 @ 15fps`（无摄像头自动零负载关闭） |

### 6.4 错误处理与降级矩阵
- **摄像头授权拒绝 / 硬件缺失**：`HandTracker` 静默上报状态并关闭预览框，`InputRouter` 自动隐藏手势引导提示，确保鼠触/键盘/遥控器完整接管。
- **WebGL 上下文丢失或低配崩溃**：监听 `webglcontextlost`，自动降级为精简高对比度 2D 糖果背景底图，保障学习卡片与核心交互不中断。
- **语音 / 网络 / ASR 异常**：全部资产随包离线；ASR 连接超时直接切为点击打卡；单条语音加载失败按 `标准音库 → Edge/IndexTTS → WebSpeech` 顺序兜底，绝不抛未捕获异常阻塞关卡。

---

## 7. 实施里程碑与测试验收标准

### 7.1 四阶段垂直交付计划
1. **M1：3D 糖果世界底座与旗舰玩法打通**
   - 引入 `three`、`@types/three`、`hanzi-writer`；搭建 `GardenStage`、`CharacterRig`、`CandyKit`、`LobbyScreen`、`LevelGridScreen`、`SaveStore`、`AudioDirector`。
   - 上线《花园拼合守护战》（覆盖拼音/汉字偏旁/英语首批关卡），跑通 3D 草坪、种子拖拽合体与植物泡泡退怪。
2. **M2：原生手势原语层与两大体感场景**
   - 升级 `HandTracker` + 实现 `GesturePrimitives`（防穿透 Slice 挥砍、Steer 掌心平移、Pinch 捏合）。
   - 上线《果园挥手切音果》与《云朵接接乐 / 萌宠喂食站》，接入跟读 ASR 闭环。
3. **M3：汉字描红与声调数字阵 + 全量内容与情感语音**
   - 实现 `Trace`（食指隔空描红）与 `Pose`（1–5 伸指 + 四声调轨迹分类）。
   - 上线《汉字偏旁魔法描红屋》（集成 `hanzi-writer` 离线数据）与《手势数字与声调魔法阵》，补齐中班/大班完整 3 学科题库与标准音素/IndexTTS 语音包。
4. **M4：全端测试、视觉截图验收与双端打包**
   - 补全 Vitest 单元测试与 Playwright 端到端+视觉回归测试；验证 `build/build.ps1` Electron 桌面免安装版与 Capacitor TV APK。

### 7.2 验收标准
- **静态与单元测试（Vitest）**：`tsc --noEmit` 零错误；1€ 滤波、线段挥砍碰撞、偏旁/拼音拼合校验、1–5 手势角判定、四声调轨迹分类、v2→v3 存档迁移全部通过。
- **E2E 与视觉回归（Playwright）**：模拟指针与合成 `HandFrame` 跑通「大厅 → 学科切页 → 选关 → 5 大场景通关 → 贴纸图鉴 → 家长锁设档」，全程 **0 控制台错误、0 HTTP 404**；输出 `1920×1080`（PC）与 `1280×720`（TV）全套验收截图并与参考图质感对齐。
- **离线资源完整度**：桌面打包产物与 TV APK 内均不依赖外网，全语音、字体、`hanzi-writer` 笔画数据与 MediaPipe WASM 均随包离线可用。
