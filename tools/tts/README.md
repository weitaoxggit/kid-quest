# 语音生成（IndexTTS 2.5 为主，Edge 仅作音色参考）

> **2026-11-30 更新**：豆豆岛正式配音已换成本地 **IndexTTS 2.5**（CPU），
> 用文本情感描述控制演技，49 条，avg 1.20s。
> 生成脚本：[`index-tts-gen.py`](index-tts-gen.py)；台词表：`manifest-v3.csv`；
> 音色参考音：`refs/buddy.wav`、`refs/narrator.wav`。
> 安装环境在仓库外：`D:\Workspace\py\llm_work\tts-index\index-tts-main`（Python 3.11 + torch CPU）。
>
> ```bash
> # 全量重生成（CPU，约 1.5 小时）
> python tools/tts/index-tts-gen.py --emo-mode text --speed 0.8 --force
> # 只补几条
> python tools/tts/index-tts-gen.py --emo-mode text --ids oops,yay --force
> ```
>
> Edge 仍保留为**音色参考音**生成器与兜底；Edge 免费端点不支持情感 SSML，
> 不要再拿它做正式配音。

## 为什么不用 Windows 自带语音

| 方案 | 结果 |
|---|---|
| SAPI `Microsoft Huihui Desktop`（旧方案） | 2006 年拼接式语音，念童谣像报站，孩子听两句就走神 |
| Windows 11 OneCore 本机语音 | 本机只有 Huihui / Kangkang / Yaoyao，仍是老语音；Natural 语音需要用户手动下载，不可控 |
| **Edge 在线神经网络语音（当前）** | `Xiaoyi`（活泼女声）、`Yunxia`（可爱童声）等，接近真人；构建期生成静态文件，**运行时零网络、零模型开销** |
| Piper 本地模型 | 中文模型质量一般，且多几 MB 模型与推理开销 |

结论：用 Edge TTS 在**构建期**批量生成 mp3，游戏只播静态音频。低配电视/老电脑也不会因为语音卡顿。

## 文件

| 文件 | 作用 |
|---|---|
| `edge-tts.mjs` | 零依赖生成器（Node 内置 tls/crypto，手写 WebSocket + Sec-MS-GEC v2） |
| `manifest-v2.csv` | 全部台词：`id,text,voice,rate,pitch` |
| `gen-lines.mjs` | 从 manifest 生成前端回退表 `src/app/lines.ts` |
| `manifest.csv` / `gen-tts.ps1` | 旧 SAPI 方案，仅保留作离线回退，不再使用 |

## 用法

```bash
# 单条试听
node tools/tts/edge-tts.mjs \
  --text "嗨，我是小狐狸豆豆！" \
  --voice zh-CN-YunxiaNeural \
  --out /tmp/test.mp3

# 批量（默认跳过已存在；--force 全量重生成）
node tools/tts/edge-tts.mjs \
  --manifest tools/tts/manifest-v2.csv \
  --outdir games/pinyin-td/public/audio/tts-v2 \
  --concurrency 4

# 同步回退台词表
node tools/tts/gen-lines.mjs
```

在 `games/pinyin-td` 下有快捷命令：`npm run tts:gen`、`npm run tts:lines`。

## 音色与参数

| 角色 | 音色 | 语速 | 音高 | 用途 |
|---|---|---|---|---|
| 旁白 | `zh-CN-XiaoyiNeural` | -4% ~ -8% | +6Hz | 讲规则、读题、单词/数字 |
| 玩伴「豆豆」 | `zh-CN-YunxiaNeural` | -2% ~ -4% | +18Hz | 欢迎、鼓励、陪玩 |

其他可用中文音色（`--voice` 直接填）：

- `zh-CN-XiaoxiaoNeural`（温柔女声）
- `zh-CN-YunxiNeural`（阳光男声）
- `zh-CN-liaoning-XiaobeiNeural` / `zh-CN-shaanxi-XiaoniNeural`（方言趣味）

## 台词写作规范（给以后加内容）

1. **一句一个动作**，不超过 20 个字；4-6 岁工作记忆只有 2-3 步。
2. **不用书面语**：不说「请选择」，说「点这个」；不说「操作成功」，说「好啦」。
3. **具体表扬**：不说「真棒」，说「你把 b 找到啦」。
4. **错误不否定**：不说「错了」，说「差一点点，再试试」。
5. **旁白讲规则，豆豆给情绪**；同一段不要两个角色抢话。
6. 标点就是节奏：用「，」停顿、「！」提气、「……」拖长。

## 故障排查

- **403 Forbidden**：微软会随 Edge 版本调整校验。把 `edge-tts.mjs` 顶部的 `CHROMIUM_VERSION` 更新为
  [edge-tts 项目](https://github.com/rany2/edge-tts/blob/master/src/edge_tts/constants.py) 里的最新值即可
  （同时更新 `Sec-MS-GEC-Version` 使用处，当前格式 `2-<版本>`）。
- **某一条失败**：脚本会跳过并继续；重跑同一命令会只补缺失的条目。
- **无网络构建**：跳过生成，游戏自动回退到 `public/audio/tts/*.wav`，再失败则用系统语音。
- **想换音色**：改 manifest 的 `voice` 列，`--force` 重生成对应条目。

## 版权

音频由微软 Edge 在线语音合成，仅用于本项目内的游戏配音；`Sec-MS-GEC` 算法移植自
[rany2/edge-tts](https://github.com/rany2/edge-tts)（GPL-3.0）与
[msedge-tts](https://github.com/Migushthe2nd/MsEdgeTTS)（MIT）的公开分析，仅用于构建期生成。
