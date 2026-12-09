#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
IndexTTS 2.5 批量生成器（本地 CPU 版）。

读取 tools/tts/manifest-v3.csv（id,text,voice,rate,pitch,emotion），
用 IndexTTS 2.5 + 情感向量生成 mp3，输出到 games/pinyin-td/public/audio/tts-v3。

依赖外部环境：
  D:/Workspace/py/llm_work/tts-index/index-tts-main/.venv
  D:/Workspace/py/llm_work/tts-index/index-tts-main/checkpoints

用法：
  python tools/tts/index-tts-gen.py --limit 3
  python tools/tts/index-tts-gen.py --force
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "tools" / "tts" / "manifest-v3.csv"
OUTDIR = ROOT / "games" / "pinyin-td" / "public" / "audio" / "tts-v3"
REFDIR = ROOT / "tools" / "tts" / "refs"
MODEL = Path(
    os.environ.get("INDEXTTS_DIR")
    or r"D:\Workspace\py\llm_work\tts-index\index-tts-main"
)
DEFAULT_OUT = ROOT / "_drafts" / "tts-gen"

# 8 维：[happy, angry, sad, afraid, disgusted, melancholic, surprised, calm]
EMOTIONS = {
    "excited": [0.95, 0.0, 0.0, 0.0, 0.0, 0.0, 0.55, 0.0],
    "happy": [0.85, 0.0, 0.0, 0.0, 0.0, 0.0, 0.2, 0.15],
    "warm": [0.35, 0.0, 0.0, 0.0, 0.0, 0.0, 0.1, 0.8],
    "curious": [0.2, 0.0, 0.0, 0.0, 0.0, 0.0, 0.6, 0.35],
    "sorry": [0.05, 0.0, 0.35, 0.0, 0.0, 0.2, 0.05, 0.5],
    "soft": [0.2, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.85],
}

EMO_TEXT = {
    "excited": "特别开心，像小朋友收到礼物一样大声欢呼",
    "happy": "开心、轻快，像在唱歌",
    "warm": "温柔、亲切，像哄小朋友",
    "curious": "好奇、疑惑，尾音上扬",
    "sorry": "有点抱歉，轻声安慰",
    "soft": "很轻、很慢，像哄睡",
}

DEFAULT_EMOTION = {
    "excited": {"yay", "good", "sticker", "lets_go", "munch", "feed_yum", "feed_win", "forest", "beach", "story"},
    "curious": {"find", "feed_point"},
    "sorry": {"oops", "feed_wrong", "hungry"},
    "soft": {"parent", "sleepy"},
    "warm": {"hi", "pick", "again", "next", "feed_intro", "feed_demo", "listen"},
}


def emotion_of(row: dict) -> str:
    e = (row.get("emotion") or "").strip()
    if e in EMOTIONS:
        return e
    rid = row["id"]
    if rid.startswith("q_"):
        return "curious"
    for name, ids in DEFAULT_EMOTION.items():
        if rid in ids:
            return name
    return "happy"


def reference_of(voice: str) -> Path:
    if "Xiaoyi" in voice or "Xiaoxiao" in voice:
        return REFDIR / "narrator.wav"
    return REFDIR / "buddy.wav"


def rate_factor(rate: str) -> float:
    try:
        pct = float(rate.replace("%", "").replace("+", ""))
    except Exception:
        return 1.0
    return max(0.8, min(1.3, 1.0 / (1.0 + pct / 100.0)))


def postprocess(wav: Path, mp3: Path) -> None:
    """去首尾静音、-16 LUFS、真峰 -1.5dB、mp3 128k 24k mono。"""
    filters = (
        "silenceremove=start_periods=1:start_duration=0.04:start_threshold=-45dB,"
        "areverse,silenceremove=start_periods=1:start_duration=0.04:start_threshold=-45dB,areverse,"
        "loudnorm=I=-16:TP=-1.5:LRA=7"
    )
    proc = subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(wav),
            "-af", filters,
            "-ar", "24000", "-ac", "1", "-b:a", "128k",
            str(mp3),
        ],
        shell=False,
        check=False,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr[-1500:])


def probe_duration(path: Path) -> float:
    proc = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        shell=False,
        check=False,
        capture_output=True,
        text=True,
    )
    try:
        return float(proc.stdout.strip())
    except Exception:
        return 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", type=Path, default=MANIFEST)
    ap.add_argument("--outdir", type=Path, default=OUTDIR)
    ap.add_argument("--model-dir", type=Path, default=MODEL / "checkpoints")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--ids", default="")
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--emo-mode", choices=["vector", "text"], default="text")
    ap.add_argument("--speed", type=float, default=0.85, help="整体语速倍率（越小越快）")
    args = ap.parse_args()

    os.environ.setdefault("USE_MODELSCOPE", "true")
    os.environ.setdefault("HF_ENDPOINT", "https://hf-mirror.com")

    rows = list(csv.DictReader(args.manifest.read_text(encoding="utf-8-sig").splitlines()))
    if args.ids:
        want = set(args.ids.split(","))
        rows = [r for r in rows if r["id"] in want]
    if args.limit:
        rows = rows[: args.limit]

    todo = []
    for r in rows:
        mp3 = args.outdir / f"{r['id']}.mp3"
        if args.force or not mp3.exists() or mp3.stat().st_size < 1000:
            todo.append(r)
    if not todo:
        print("没有需要生成的条目")
        return 0

    args.outdir.mkdir(parents=True, exist_ok=True)
    wavdir = DEFAULT_OUT / "wav"
    wavdir.mkdir(parents=True, exist_ok=True)

    sys.path.insert(0, str(MODEL))
    from indextts.infer_v2_5 import IndexTTS2  # type: ignore

    t0 = time.time()
    tts = IndexTTS2(
        cfg_path=str(args.model_dir / "config.yaml"),
        model_dir=str(args.model_dir),
        use_bf16=False,
        device=args.device,
        use_deepspeed=False,
        use_cuda_kernel=False,
        use_qwen_emo=(args.emo_mode == "text"),
    )
    print(f"[load] {time.time() - t0:.1f}s", flush=True)

    report = []
    for i, r in enumerate(todo, 1):
        rid = r["id"]
        emo = emotion_of(r)
        ref = reference_of(r.get("voice", ""))
        if not ref.is_file():
            raise SystemExit(f"参考音不存在: {ref}")
        wav = wavdir / f"{rid}.wav"
        mp3 = args.outdir / f"{rid}.mp3"
        t = time.time()
        emo_kwargs = (
            {"use_emo_text": True, "emo_text": EMO_TEXT[emo], "emo_alpha": 0.8}
            if args.emo_mode == "text"
            else {"emo_vector": EMOTIONS[emo]}
        )
        tts.infer(
            spk_audio_prompt=str(ref),
            text=r["text"],
            lang="ZH",
            output_path=str(wav),
            duration_factor=max(0.6, min(1.15, rate_factor(r.get("rate", "")) * args.speed)),
            verbose=False,
            **emo_kwargs,
        )
        postprocess(wav, mp3)
        dur = probe_duration(mp3)
        cost = time.time() - t
        report.append({"id": rid, "emotion": emo, "dur": round(dur, 3), "cost": round(cost, 1), "text": r["text"]})
        print(f"[{i}/{len(todo)}] {rid:14s} {emo:8s} {dur:5.2f}s  cost={cost:5.1f}s", flush=True)

    (DEFAULT_OUT / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    total = sum(x["dur"] for x in report)
    print(f"完成 {len(report)} 条，总时长 {total:.1f}s，输出 {args.outdir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
