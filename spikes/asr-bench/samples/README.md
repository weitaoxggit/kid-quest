# 语音样本说明

所有样本必须是 **16kHz / 16-bit / 单声道 WAV**。

## 当前样本（TTS，脚本生成）
| 文件 | 内容 | 来源 |
|---|---|---|
| tts_ba.wav | 八 | Windows SAPI（Microsoft Huihui） |
| tts_pa.wav | 怕 | 同上 |
| tts_ma.wav | 妈 | 同上 |

## 待补真实样本（重要）
请用 Windows 录音机 / 手机录音，读下面 3 个词，每个单独录一条：
- `real_ba.wav`：八
- `real_pa.wav`：怕
- `real_ma.wav`：妈

建议再补孩子版本（如 `kid_ba.wav`），这是判断儿童识别率的关键数据。

转换命令（手机 m4a/mp3 → 标准格式）：
```bash
ffmpeg -i 输入.m4a -ar 16000 -ac 1 -c:a pcm_s16le real_ba.wav
```
