import asyncio
import base64
import os
import re
import subprocess
import uuid
import wave
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional
import httpx
import numpy as np
from db.database import TEMP_DIR
from services.subtitle_parser import find_binary, get_augmented_env, probe_video_metadata

_MODEL_CACHE: Dict[str, Any] = {}
SAMPLE_RATE = 16000
SENSEVOICE_TAG_RE = re.compile(r"<\|[^|>]+\|>")
SENTENCE_SPLIT_RE = re.compile(r"(?<=[。！？.!?；;])\s*")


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
    asr_mode: str = "local",
    profile: Optional[Dict[str, Any]] = None,
) -> tuple[List[Dict[str, Any]], str]:
    if (asr_mode or "local") == "cloud":
        return await _transcribe_cloud_asr(
            video_path=video_path,
            task_id=task_id,
            source_lang=source_lang,
            profile=profile or {},
            async_progress_cb=async_progress_cb,
        )

    loop = asyncio.get_running_loop()

    def sync_cb(pct: int, partial_cues: Optional[List[Dict[str, Any]]] = None) -> None:
        asyncio.run_coroutine_threadsafe(async_progress_cb(pct, partial_cues), loop)

    return await asyncio.to_thread(
        _transcribe_sync, video_path, task_id, model_size, source_lang, sync_cb
    )


def _encode_pcm_slice_to_mp3_bytes(audio_slice: np.ndarray) -> bytes:
    """Encode float32 16kHz mono numpy slice directly to compact 48kbps MP3 bytes in memory via FFmpeg."""
    ffmpeg_bin = find_binary("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("未检测到本机 FFmpeg，无法编码音频片段。")
    clipped = np.clip(audio_slice, -1.0, 1.0)
    pcm_bytes = (clipped * 32767.0).astype(np.int16).tobytes()
    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "s16le",
        "-ar",
        str(SAMPLE_RATE),
        "-ac",
        "1",
        "-i",
        "pipe:0",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "48k",
        "-f",
        "mp3",
        "pipe:1",
    ]
    res = subprocess.run(cmd, input=pcm_bytes, capture_output=True, env=get_augmented_env())
    if res.returncode != 0 or not res.stdout:
        raise RuntimeError(f"FFmpeg 编码云端上传音频失败：{(res.stderr or b'').decode('utf-8', 'ignore')[-240:]}")
    return res.stdout


def _clean_asr_text(raw: str) -> str:
    txt = SENSEVOICE_TAG_RE.sub("", raw or "")
    return re.sub(r"\s+", " ", txt).strip()


def _split_text_proportionally(
    text: str,
    start_ms: int,
    end_ms: int,
    max_chars_per_cue: int = 84,
) -> List[Dict[str, Any]]:
    cleaned = _clean_asr_text(text)
    if not cleaned:
        return []
    dur_ms = max(500, end_ms - start_ms)
    if len(cleaned) <= max_chars_per_cue and dur_ms <= 14000:
        return [{"start_ms": start_ms, "end_ms": start_ms + dur_ms, "source_text": cleaned}]

    parts = [p.strip() for p in SENTENCE_SPLIT_RE.split(cleaned) if p.strip()]
    if len(parts) <= 1:
        # Fallback comma split if a single long unpunctuated run exceeds max_chars_per_cue
        parts = [p.strip() for p in re.split(r"(?<=[，,])\s*", cleaned) if p.strip()]
    if len(parts) <= 1:
        return [{"start_ms": start_ms, "end_ms": start_ms + dur_ms, "source_text": cleaned}]

    # Group very short fragments together up to ~max_chars_per_cue
    grouped: List[str] = []
    buf = ""
    for p in parts:
        candidate = f"{buf} {p}".strip() if buf and p[0].isascii() else f"{buf}{p}"
        if buf and len(candidate) > max_chars_per_cue:
            grouped.append(buf)
            buf = p
        else:
            buf = candidate
    if buf:
        grouped.append(buf)

    total_weight = sum(max(1, len(g)) for g in grouped)
    out: List[Dict[str, Any]] = []
    cur_ms = start_ms
    for i, g in enumerate(grouped):
        if i == len(grouped) - 1:
            nxt_ms = max(cur_ms + 400, start_ms + dur_ms)
        else:
            share = int(round(dur_ms * (max(1, len(g)) / total_weight)))
            nxt_ms = max(cur_ms + 400, min(start_ms + dur_ms, cur_ms + share))
        out.append({"start_ms": cur_ms, "end_ms": nxt_ms, "source_text": g})
        cur_ms = nxt_ms
    return out


def _detect_utterance_windows_for_json_asr(
    audio_array: np.ndarray,
    min_clip_sec: float = 4.0,
    max_clip_sec: float = 18.0,
) -> List[tuple[int, int]]:
    """
    Fast NumPy energy-based speech window detector (<50ms/hour, zero ML CPU load) for Cloud ASR models
    like SiliconFlow SenseVoiceSmall or gpt-4o-mini-transcribe that return {"text": "..."} without segments.
    """
    total = int(audio_array.size)
    if total == 0:
        return []
    frame_samples = SAMPLE_RATE // 20  # 50ms per frame
    n_frames = total // frame_samples
    if n_frames <= 1:
        return [(0, total)]

    frames = audio_array[: n_frames * frame_samples].reshape(n_frames, frame_samples)
    rms = np.sqrt(np.mean(frames * frames, axis=1))
    noise_floor = float(np.percentile(rms, 25))
    peak_level = float(np.percentile(rms, 92))
    if peak_level < 0.002:
        return []
    thresh = max(0.0045, min(0.025, noise_floor * 2.2 + peak_level * 0.06))
    is_speech = rms >= thresh

    # Find raw speech intervals separated by >= 350ms (7 frames) of silence
    min_silence_frames = 7
    pad_frames = 3  # 150ms padding around speech
    raw_runs: List[tuple[int, int]] = []
    in_run = False
    run_start = 0
    silent_count = 0

    for idx, sp in enumerate(is_speech):
        if sp:
            if not in_run:
                in_run = True
                run_start = max(0, idx - pad_frames)
            silent_count = 0
        elif in_run:
            silent_count += 1
            if silent_count >= min_silence_frames:
                run_end = min(n_frames, idx - silent_count + 1 + pad_frames)
                raw_runs.append((run_start, run_end))
                in_run = False
                silent_count = 0
    if in_run:
        raw_runs.append((run_start, n_frames))

    if not raw_runs:
        return _split_audio_at_quiet_boundaries(audio_array, target_chunk_sec=15.0, search_window_sec=3.0)

    min_frames = int(min_clip_sec * 20)
    max_frames = int(max_clip_sec * 20)

    # Merge short neighboring utterances (if gap < 1.2s and combined < max_clip_sec), and split > max_clip_sec runs
    merged_frames: List[tuple[int, int]] = []
    for st_f, en_f in raw_runs:
        if merged_frames:
            prev_st, prev_en = merged_frames[-1]
            gap_f = st_f - prev_en
            if (prev_en - prev_st < min_frames and en_f - prev_st <= max_frames) or (
                gap_f <= 16 and en_f - prev_st <= int(12.0 * 20)
            ):
                merged_frames[-1] = (prev_st, en_f)
                continue
        merged_frames.append((st_f, en_f))

    final_windows: List[tuple[int, int]] = []
    for st_f, en_f in merged_frames:
        cur_f = st_f
        while en_f - cur_f > max_frames + 20:
            search_lo = cur_f + int(max_frames * 0.65)
            search_hi = min(en_f - 10, cur_f + max_frames)
            if search_hi > search_lo:
                quiet_rel = int(np.argmin(rms[search_lo:search_hi]))
                cut_f = search_lo + quiet_rel
            else:
                cut_f = cur_f + max_frames
            final_windows.append((cur_f * frame_samples, cut_f * frame_samples))
            cur_f = cut_f
        if en_f > cur_f:
            final_windows.append((cur_f * frame_samples, min(total, en_f * frame_samples)))

    return final_windows


def _is_doubao_speech_asr(model_name: str, base_url: str) -> bool:
    return "openspeech.bytedance.com" in (base_url or "").lower() or (model_name or "").lower().startswith("volc.")


async def _call_doubao_flash_asr_api(
    client: httpx.AsyncClient,
    base_url: str,
    api_key: str,
    model_name: str,
    mp3_bytes: bytes,
) -> Dict[str, Any]:
    """
    Call Volcengine Doubao Speech Large Model Flash ASR (`recognize/flash`) using single `X-Api-Key` header.
    Returns normalized {"segments": [{"start": float_sec, "end": float_sec, "text": str}], "text": str}.
    """
    doubao_url = (
        base_url
        if "/api/v3/" in base_url
        else "https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash"
    )
    resource_id = model_name if model_name.startswith("volc.") else "volc.bigasr.auc_turbo"
    audio_b64 = base64.b64encode(mp3_bytes).decode("ascii")

    for attempt in range(3):
        headers: Dict[str, str] = {
            "X-Api-Resource-Id": resource_id,
            "X-Api-Request-Id": str(uuid.uuid4()),
            "X-Api-Sequence": "-1",
            "Content-Type": "application/json",
        }
        if ":" in api_key or "|" in api_key:
            sep = ":" if ":" in api_key else "|"
            app_id, acc_tok = api_key.split(sep, 1)
            headers["X-Api-App-Key"] = app_id.strip()
            headers["X-Api-Access-Key"] = acc_tok.strip()
        else:
            headers["X-Api-Key"] = api_key

        payload = {
            "user": {"uid": "subcraft_studio"},
            "audio": {
                "format": "mp3",
                "data": audio_b64,
            },
            "request": {
                "model_name": "bigmodel",
                "enable_itn": True,
                "enable_punc": True,
                "show_utterances": True,
            },
        }
        try:
            resp = await client.post(doubao_url, headers=headers, json=payload)
            api_code = resp.headers.get("X-Api-Status-Code", "")
            api_msg = resp.headers.get("X-Api-Message", "")

            # 20000003 indicates silent audio clip with no speech
            if api_code == "20000003":
                return {"segments": [], "text": ""}

            if (resp.status_code in (429, 500, 502, 503, 504) or api_code.startswith("550")) and attempt < 2:
                await asyncio.sleep(1.8 * (attempt + 1))
                continue

            if resp.status_code >= 400 or (api_code and api_code != "20000000"):
                detail = api_msg or resp.text[:260]
                raise RuntimeError(f"豆包语音识别请求失败 ({api_code or resp.status_code})：{detail}")

            body = resp.json()
            result_obj = body.get("result") if isinstance(body.get("result"), dict) else body
            utterances = result_obj.get("utterances") if isinstance(result_obj, dict) else None
            segments: List[Dict[str, Any]] = []
            if isinstance(utterances, list):
                for utt in utterances:
                    txt = (utt.get("text") or "").strip()
                    if not txt:
                        continue
                    st_sec = float(utt.get("start_time", 0)) / 1000.0
                    en_sec = float(utt.get("end_time", 0)) / 1000.0
                    segments.append({"start": st_sec, "end": max(st_sec + 0.4, en_sec), "text": txt})
            full_text = (result_obj.get("text") or "") if isinstance(result_obj, dict) else ""
            return {"segments": segments, "text": full_text}
        except httpx.RequestError as exc:
            if attempt < 2:
                await asyncio.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f"连接豆包语音识别服务失败：{exc}") from exc

    raise RuntimeError("豆包语音识别重试超限，请检查网络或 API Key / 资源权限。")


def _model_prefers_json_only(model_name: str, base_url: str) -> bool:
    m = (model_name or "").lower()
    b = (base_url or "").lower()
    if "siliconflow" in b:
        return True
    json_only_markers = ("sensevoice", "telespeech", "gpt-4o-", "paraformer", "qwen", "fun-asr")
    return any(k in m for k in json_only_markers)


async def _call_cloud_transcription_api(
    client: httpx.AsyncClient,
    endpoint: str,
    api_key: str,
    model_name: str,
    mp3_bytes: bytes,
    lang_hint: Optional[str],
    want_verbose_json: bool,
) -> Dict[str, Any]:
    headers = {"Authorization": f"Bearer {api_key}"}
    fmt = "verbose_json" if want_verbose_json else "json"

    for attempt in range(3):
        form_data: List[tuple[str, str]] = [
            ("model", model_name),
            ("response_format", fmt),
        ]
        if want_verbose_json:
            form_data.append(("timestamp_granularities[]", "segment"))
        if lang_hint:
            form_data.append(("language", lang_hint))

        try:
            resp = await client.post(
                endpoint,
                headers=headers,
                data=form_data,
                files={"file": ("chunk.mp3", mp3_bytes, "audio/mpeg")},
            )
            # Automatic fallback if provider rejects verbose_json / timestamp_granularities
            if resp.status_code == 400 and fmt == "verbose_json":
                fmt = "json"
                want_verbose_json = False
                continue
            if resp.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                await asyncio.sleep(1.8 * (attempt + 1))
                continue
            if resp.status_code >= 400:
                detail = resp.text[:260]
                try:
                    j = resp.json()
                    detail = j.get("error", {}).get("message") or j.get("message") or j.get("detail") or detail
                except Exception:
                    pass
                raise RuntimeError(f"云端语音识别请求失败 (HTTP {resp.status_code})：{detail}")
            return resp.json()
        except httpx.RequestError as exc:
            if attempt < 2:
                await asyncio.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f"连接云端语音识别服务失败：{exc}") from exc

    raise RuntimeError("云端语音识别重试超限，请检查网络或 API Key 配额。")


async def _transcribe_cloud_asr(
    video_path: str,
    task_id: str,
    source_lang: str,
    profile: Dict[str, Any],
    async_progress_cb: Callable[[int, Optional[List[Dict[str, Any]]]], Any],
) -> tuple[List[Dict[str, Any]], str]:
    base_url = (profile.get("cloud_asr_base_url") or "https://api.groq.com/openai/v1").strip().rstrip("/")
    model_name = (profile.get("cloud_asr_model") or "whisper-large-v3-turbo").strip()
    api_key = (profile.get("cloud_asr_api_key") or "").strip()
    if not api_key and base_url == (profile.get("cloud_api_base_url") or "").strip().rstrip("/"):
        api_key = (profile.get("cloud_api_key") or "").strip()

    if not api_key:
        raise RuntimeError(
            "尚未配置云端语音识别 API Key。请点击左下角「系统设置 → 模型与引擎」，在「云端语音识别 API」中填入密钥（或切回本地离线 Whisper）。"
        )

    endpoint = base_url if base_url.endswith("/audio/transcriptions") else f"{base_url}/audio/transcriptions"

    raw_code = (source_lang or "").strip()
    lang_hint: Optional[str] = None if raw_code in ("auto", "", "yue") else raw_code.split("-")[0].lower()

    wav_path = TEMP_DIR / f"{task_id}_cloud_16k.wav"
    await async_progress_cb(5, None)
    await asyncio.to_thread(_extract_audio_wav, video_path, wav_path)
    await async_progress_cb(12, None)

    try:
        audio_array = await asyncio.to_thread(_load_16k_mono_wav_as_float32, wav_path)
        if audio_array.size == 0:
            return ([], "")

        is_doubao = _is_doubao_speech_asr(model_name, base_url)
        use_json_utterances = (not is_doubao) and _model_prefers_json_only(model_name, base_url)
        if use_json_utterances:
            windows = await asyncio.to_thread(_detect_utterance_windows_for_json_asr, audio_array)
            concurrency = 4
        else:
            windows = await asyncio.to_thread(
                _split_audio_at_quiet_boundaries, audio_array, 480.0, 20.0
            )
            concurrency = 3

        if not windows:
            return ([], "")

        sem = asyncio.Semaphore(concurrency)
        chunk_results: List[Optional[List[Dict[str, Any]]]] = [None] * len(windows)
        detected_langs: List[str] = []
        completed_chunks = 0
        lock = asyncio.Lock()

        async with httpx.AsyncClient(timeout=180.0) as client:

            async def process_window(idx: int, st_sample: int, en_sample: int) -> None:
                nonlocal completed_chunks
                async with sem:
                    mp3_bytes = await asyncio.to_thread(
                        _encode_pcm_slice_to_mp3_bytes, audio_array[st_sample:en_sample]
                    )
                    if is_doubao:
                        data = await _call_doubao_flash_asr_api(
                            client=client,
                            base_url=base_url,
                            api_key=api_key,
                            model_name=model_name,
                            mp3_bytes=mp3_bytes,
                        )
                    else:
                        data = await _call_cloud_transcription_api(
                            client=client,
                            endpoint=endpoint,
                            api_key=api_key,
                            model_name=model_name,
                            mp3_bytes=mp3_bytes,
                            lang_hint=lang_hint,
                            want_verbose_json=not use_json_utterances,
                        )

                    offset_sec = st_sample / float(SAMPLE_RATE)
                    clip_start_ms = max(0, int(round(offset_sec * 1000)))
                    clip_end_ms = max(clip_start_ms + 500, int(round((en_sample / float(SAMPLE_RATE)) * 1000)))

                    lang_str = (data.get("language") or "").strip().lower()
                    if lang_str:
                        detected_langs.append(lang_str)

                    local_items: List[Dict[str, Any]] = []
                    segs = data.get("segments")
                    if isinstance(segs, list) and len(segs) > 0:
                        for seg in segs:
                            txt = _clean_asr_text(seg.get("text") or "")
                            if not txt:
                                continue
                            s_ms = max(0, int(round((offset_sec + float(seg.get("start", 0.0))) * 1000)))
                            e_ms = max(s_ms + 450, int(round((offset_sec + float(seg.get("end", 0.0))) * 1000)))
                            local_items.extend(_split_text_proportionally(txt, s_ms, e_ms))
                    else:
                        full_txt = _clean_asr_text(data.get("text") or "")
                        if full_txt:
                            local_items.extend(
                                _split_text_proportionally(full_txt, clip_start_ms, clip_end_ms)
                            )

                    async with lock:
                        chunk_results[idx] = local_items
                        completed_chunks += 1
                        pct = 13 + int(min(85, round((completed_chunks / len(windows)) * 85)))
                        # Assemble ordered prefix/available cues for live preview streaming
                        assembled: List[Dict[str, Any]] = []
                        for cr in chunk_results:
                            if cr:
                                for item in cr:
                                    assembled.append(
                                        {
                                            "index": len(assembled) + 1,
                                            "start_ms": item["start_ms"],
                                            "end_ms": item["end_ms"],
                                            "source_text": item["source_text"],
                                            "target_text": "",
                                        }
                                    )
                        await async_progress_cb(pct, assembled if assembled else None)

            await asyncio.gather(
                *(process_window(i, st, en) for i, (st, en) in enumerate(windows))
            )

        final_cues: List[Dict[str, Any]] = []
        for cr in chunk_results:
            if cr:
                for item in cr:
                    final_cues.append(
                        {
                            "index": len(final_cues) + 1,
                            "start_ms": item["start_ms"],
                            "end_ms": item["end_ms"],
                            "source_text": item["source_text"],
                            "target_text": "",
                        }
                    )

        det = detected_langs[0] if detected_langs else ""
        if det in ("chinese", "zh"):
            det = "zh-CN"
        elif det == "english":
            det = "en"
        elif det == "japanese":
            det = "ja"
        elif det == "korean":
            det = "ko"
        elif det == "spanish":
            det = "es"
        elif det == "french":
            det = "fr"
        elif det == "german":
            det = "de"
        elif det == "russian":
            det = "ru"

        await async_progress_cb(100, final_cues if final_cues else None)
        return (final_cues, det)
    finally:
        if wav_path.exists():
            try:
                wav_path.unlink()
            except OSError:
                pass
