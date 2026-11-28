# 素材与代码署名

## 代码基座
- 项目：evilgaoshu/PvZ（https://github.com/evilgaoshu/PvZ）
- 许可证：Apache License 2.0（见 games/pinyin-td/LICENSE）
- 使用 commit：`db730ab5b6de6656aa518c680677f82080629158`
- 用途：games/pinyin-td 塔防引擎基座，本项目在其上做教育化改造

## 语音与音频
- 游戏内 TTS：Windows SAPI「Microsoft Huihui Desktop」预生成（tools/tts/gen-tts.ps1），54 条 WAV
- 语音识别模型（开发/台架，不入游戏包）：sherpa-onnx-streaming-zipformer-zh-14M-2023-02-23（Apache-2.0）
- 关键词识别模型（未采用）：sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01（Apache-2.0）

## 体感
- @mediapipe/tasks-vision（Apache-2.0），手部 21 点关键点模型 hand_landmarker.task

## 说明
- 上游仓库内置的《植物大战僵尸》原版音效/BGM/美术归 PopCap/EA 所有，
  本项目**分发前将全部替换**为 CC0 素材/原创素材，不随包发布原版资源。
- 本项目新增的题库、场景代码、UI 与存档逻辑为原创。
