import asyncio
import subprocess
import wave
from pathlib import Path
from typing import Any, Callable, Dict, List
import numpy as np
from db.database import TEMP_DIR
from services.subtitle_parser import find_binary, get_augmented_env, probe_video_metadata

_MODEL_CACHE: Dict[str, Any] = {}


def _extract_audio_wav(video_path: str, wav_path: Path) -> None:
    ffmpeg_bin = find_binary("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("未检测到本机 FFmpeg，无法提取视频音轨进行语音识别。")
    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(wav_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, env=get_augmented_env())
    if res.returncode != 0 or not wav_path.exists():
        raise RuntimeError(f"FFmpeg 提取音轨失败：{(res.stderr or '')[-300:]}")


def _load_16k_mono_wav_as_float32(wav_path: Path) -> np.ndarray:
    """
    Read 16kHz 16-bit mono PCM WAV directly into float32 numpy array [-1.0, 1.0].
    Bypasses faster_whisper.audio.decode_audio (PyAV), avoiding PyAV 19 metadata_errors incompatibility.
    """
    with wave.open(str(wav_path), "rb") as wf:
        num_frames = wf.getnframes()
        raw_bytes = wf.readframes(num_frames)
    pcm_i16 = np.frombuffer(raw_bytes, dtype=np.int16)
    return pcm_i16.astype(np.float32) / 32768.0


def _transcribe_sync(
    video_path: str,
    task_id: str,
    model_size: str,
    source_lang: str,
    on_progress: Callable[[int], None],
) -> tuple[List[Dict[str, Any]], str]:
    from faster_whisper import WhisperModel

    duration_sec, _, _ = probe_video_metadata(video_path)
    wav_path = TEMP_DIR / f"{task_id}_16k.wav"
    on_progress(5)
    _extract_audio_wav(video_path, wav_path)
    on_progress(12)

    try:
        audio_array = _load_16k_mono_wav_as_float32(wav_path)
        if audio_array.size == 0:
            return ([], "")

        model_key = model_size or "base"
        if model_key not in _MODEL_CACHE:
            _MODEL_CACHE[model_key] = WhisperModel(model_key, device="cpu", compute_type="int8")
        model = _MODEL_CACHE[model_key]

        raw_code = (source_lang or "").strip()
        if raw_code in ("auto", "", "yue"):
            lang_arg = None
        else:
            lang_arg = raw_code.split("-")[0].lower()
        segments, info = model.transcribe(
            audio_array,
            language=lang_arg,
            beam_size=4,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 400},
        )
        detected_lang = getattr(info, "language", "") or ""
        if detected_lang == "zh":
            detected_lang = "zh-CN"
        total_dur = duration_sec if duration_sec > 0 else (getattr(info, "duration", 0) or (audio_array.size / 16000.0))

        cues: List[Dict[str, Any]] = []
        for seg in segments:
            text = (seg.text or "").strip()
            if not text:
                continue
            start_ms = max(0, int(round(seg.start * 1000)))
            end_ms = max(start_ms + 500, int(round(seg.end * 1000)))
            cues.append(
                {
                    "index": len(cues) + 1,
                    "start_ms": start_ms,
                    "end_ms": end_ms,
                    "source_text": text,
                    "target_text": "",
                }
            )
            pct = 14 + int(min(84, round((seg.end / max(total_dur, 0.1)) * 84)))
            on_progress(pct)

        on_progress(100)
        return (cues, detected_lang)
    finally:
        if wav_path.exists():
            try:
                wav_path.unlink()
            except OSError:
                pass


async def transcribe_video_audio(
    video_path: str,
    task_id: str,
    model_size: str,
    source_lang: str,
    async_progress_cb: Callable[[int], Any],
) -> tuple[List[Dict[str, Any]], str]:
    loop = asyncio.get_running_loop()

    def sync_cb(pct: int) -> None:
        asyncio.run_coroutine_threadsafe(async_progress_cb(pct), loop)

    return await asyncio.to_thread(
        _transcribe_sync, video_path, task_id, model_size, source_lang, sync_cb
    )
