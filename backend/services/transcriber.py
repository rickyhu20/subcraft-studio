import asyncio
import os
import subprocess
import wave
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional
import numpy as np
from db.database import TEMP_DIR
from services.subtitle_parser import find_binary, get_augmented_env, probe_video_metadata

_MODEL_CACHE: Dict[str, Any] = {}
SAMPLE_RATE = 16000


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


def _split_audio_at_quiet_boundaries(
    audio_array: np.ndarray,
    target_chunk_sec: float = 600.0,
    search_window_sec: float = 20.0,
) -> List[tuple[int, int]]:
    """
    Split long audio (> 12 min) into ~10-minute chunks snapped to the quietest 0.25s silence window
    so Silero VAD + Faster-Whisper begin streaming segments immediately without blocking for 30s+ on 2h+ videos.
    """
    total_samples = int(audio_array.size)
    max_single_samples = int((target_chunk_sec + 120.0) * SAMPLE_RATE)
    if total_samples <= max_single_samples:
        return [(0, total_samples)]

    target_step = int(target_chunk_sec * SAMPLE_RATE)
    half_win = int(search_window_sec * SAMPLE_RATE)
    frame_len = SAMPLE_RATE // 4  # 0.25s energy frame

    chunks: List[tuple[int, int]] = []
    cursor = 0
    while cursor < total_samples:
        remaining = total_samples - cursor
        if remaining <= max_single_samples:
            chunks.append((cursor, total_samples))
            break

        nominal_cut = cursor + target_step
        win_start = max(cursor + frame_len, nominal_cut - half_win)
        win_end = min(total_samples - frame_len, nominal_cut + half_win)
        window = audio_array[win_start:win_end]
        n_frames = window.size // frame_len
        if n_frames > 1:
            trimmed = window[: n_frames * frame_len].reshape(n_frames, frame_len)
            energies = np.mean(trimmed * trimmed, axis=1)
            quiet_idx = int(np.argmin(energies))
            cut = win_start + quiet_idx * frame_len + (frame_len // 2)
        else:
            cut = nominal_cut

        chunks.append((cursor, cut))
        cursor = cut

    return chunks


def _transcribe_sync(
    video_path: str,
    task_id: str,
    model_size: str,
    source_lang: str,
    on_progress: Callable[[int, Optional[List[Dict[str, Any]]]], None],
) -> tuple[List[Dict[str, Any]], str]:
    from faster_whisper import WhisperModel

    duration_sec, _, _ = probe_video_metadata(video_path)
    wav_path = TEMP_DIR / f"{task_id}_16k.wav"
    on_progress(5, None)
    _extract_audio_wav(video_path, wav_path)
    on_progress(12, None)

    try:
        audio_array = _load_16k_mono_wav_as_float32(wav_path)
        if audio_array.size == 0:
            return ([], "")

        model_key = model_size or "base"
        if model_key not in _MODEL_CACHE:
            threads = min(8, max(4, os.cpu_count() or 4))
            _MODEL_CACHE[model_key] = WhisperModel(
                model_key,
                device="cpu",
                compute_type="int8",
                cpu_threads=threads,
            )
        model = _MODEL_CACHE[model_key]

        raw_code = (source_lang or "").strip()
        if raw_code in ("auto", "", "yue"):
            lang_arg: Optional[str] = None
        else:
            lang_arg = raw_code.split("-")[0].lower()

        total_dur = duration_sec if duration_sec > 0 else (audio_array.size / float(SAMPLE_RATE))
        chunks = _split_audio_at_quiet_boundaries(audio_array)

        cues: List[Dict[str, Any]] = []
        detected_lang = ""
        locked_lang = lang_arg
        last_reported_pct = 12
        unsaved_seg_count = 0

        for chunk_start, chunk_end in chunks:
            chunk_audio = audio_array[chunk_start:chunk_end]
            chunk_offset_sec = chunk_start / float(SAMPLE_RATE)

            segments, info = model.transcribe(
                chunk_audio,
                language=locked_lang,
                beam_size=2,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 400},
            )

            chunk_lang = getattr(info, "language", "") or ""
            if chunk_lang and not detected_lang:
                detected_lang = "zh-CN" if chunk_lang == "zh" else chunk_lang
                if locked_lang is None and getattr(info, "language_probability", 0.0) >= 0.55:
                    locked_lang = chunk_lang

            for seg in segments:
                text = (seg.text or "").strip()
                if not text:
                    continue
                abs_start_sec = chunk_offset_sec + seg.start
                abs_end_sec = chunk_offset_sec + seg.end
                start_ms = max(0, int(round(abs_start_sec * 1000)))
                end_ms = max(start_ms + 500, int(round(abs_end_sec * 1000)))
                cues.append(
                    {
                        "index": len(cues) + 1,
                        "start_ms": start_ms,
                        "end_ms": end_ms,
                        "source_text": text,
                        "target_text": "",
                    }
                )
                unsaved_seg_count += 1
                pct = 13 + int(min(85, round((abs_end_sec / max(total_dur, 0.1)) * 85)))
                if unsaved_seg_count >= 12 or pct >= last_reported_pct + 2:
                    last_reported_pct = max(last_reported_pct, pct)
                    unsaved_seg_count = 0
                    on_progress(last_reported_pct, list(cues))

            chunk_pct = 13 + int(min(85, round(((chunk_end / float(SAMPLE_RATE)) / max(total_dur, 0.1)) * 85)))
            if chunk_pct > last_reported_pct:
                last_reported_pct = chunk_pct
                unsaved_seg_count = 0
                on_progress(last_reported_pct, list(cues) if cues else None)

        on_progress(100, list(cues) if cues else None)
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
    async_progress_cb: Callable[[int, Optional[List[Dict[str, Any]]]], Any],
) -> tuple[List[Dict[str, Any]], str]:
    loop = asyncio.get_running_loop()

    def sync_cb(pct: int, partial_cues: Optional[List[Dict[str, Any]]] = None) -> None:
        asyncio.run_coroutine_threadsafe(async_progress_cb(pct, partial_cues), loop)

    return await asyncio.to_thread(
        _transcribe_sync, video_path, task_id, model_size, source_lang, sync_cb
    )
