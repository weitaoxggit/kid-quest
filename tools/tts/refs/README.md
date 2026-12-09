# 音色参考音（IndexTTS 2.5）

| 文件 | 用途 | 来源 |
|---|---|---|
| `buddy.wav` | 豆豆（小狐狸）音色 | Edge TTS `zh-CN-YunxiaNeural` 合成，7.1s，24kHz 单声道 |
| `narrator.wav` | 旁白音色 | Edge TTS `zh-CN-XiaoyiNeural` 合成，7.3s，24kHz 单声道 |

## 说明

- IndexTTS 2.5 用参考音决定**音色**，情绪由 `emo_vector` / `emo_text` 决定；参考音本身不需要有情绪。
- 这两段是**合成音色**，不是真人；正式发行前建议替换为有书面授权的真人录音（成年女声配男孩是动画行业常见做法），并保留授权链。
- 替换时保持 16kHz 以上、单声道、3–10 秒、干净无背景音；重新生成：
  ```bash
  python tools/tts/index-tts-gen.py --force
  ```
- AI 合成语音需按《人工智能生成合成内容标识办法》（2025-09-01 施行）在家长页/关于页注明"部分语音由 AI 合成"。
