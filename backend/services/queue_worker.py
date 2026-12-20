import asyncio
import json
import traceback
from pathlib import Path
from typing import Any, Dict, Optional
from db.database import get_db, row_to_task, utc_now_iso
from services.downloader import download_online_video
from services.subtitle_parser import parse_subtitle_file, probe_video_metadata
from services.synthesizer import synthesize_video_with_subtitles
from services.transcriber import transcribe_video_audio
from services.translator import translate_cues_batch


class SerialQueueWorker:
    """
    Single-concurrency background worker ensuring sequential processing of heavy
    video downloading, Whisper ASR, LLM translation, and FFmpeg hard-burning.
    """

    def __init__(self) -> None:
        self._running = False
        self._wake_event = asyncio.Event()
        self._task: Optional[asyncio.Task[None]] = None

    def start(self) -> None:
        if not self._running:
            self._running = True
            self._task = asyncio.create_task(self._run_loop())

    def stop(self) -> None:
        self._running = False
        self._wake_event.set()
        if self._task:
            self._task.cancel()

    def notify(self) -> None:
        self._wake_event.set()

    async def _get_profile(self) -> Dict[str, Any]:
        conn = await get_db()
        try:
            cur = await conn.execute("SELECT * FROM workspace_profile WHERE id = 1")
            row = await cur.fetchone()
            return dict(row) if row else {}
        finally:
            await conn.close()

    async def _update_task(self, task_id: str, **fields: Any) -> None:
        if not fields:
            return
        fields["updated_at"] = utc_now_iso()
        cols = ", ".join(f"{k} = ?" for k in fields.keys())
        vals = list(fields.values()) + [task_id]
        conn = await get_db()
        try:
            await conn.execute(f"UPDATE video_tasks SET {cols} WHERE id = ?", vals)
            await conn.commit()
        finally:
            await conn.close()

    async def _fetch_next_queued_task(self) -> Optional[Dict[str, Any]]:
        conn = await get_db()
        try:
            cur = await conn.execute(
                """
                SELECT * FROM video_tasks
                WHERE status IN ('queued', 'queued_synthesize')
                ORDER BY created_at ASC
                LIMIT 1
                """
            )
            row = await cur.fetchone()
            return row_to_task(row) if row else None
        finally:
            await conn.close()

    async def _run_loop(self) -> None:
        while self._running:
            try:
                next_task = await self._fetch_next_queued_task()
                if not next_task:
                    self._wake_event.clear()
                    try:
                        await asyncio.wait_for(self._wake_event.wait(), timeout=2.5)
                    except asyncio.TimeoutError:
                        pass
                    continue

                await self._process_task(next_task)
            except asyncio.CancelledError:
                break
            except Exception:
                traceback.print_exc()
                await asyncio.sleep(2.0)

    async def _process_task(self, task: Dict[str, Any]) -> None:
        task_id = task["id"]
        profile = await self._get_profile()
        initial_status = task["status"]

        # Branch A: User explicitly confirmed preview and requested synthesis only
        if initial_status == "queued_synthesize":
            await self._run_synthesis_stage(task_id, task)
            return

        # Branch B: Full extraction -> transcription -> translation (-> optional auto-synthesis)
        current_stage = "downloading"
        try:
            video_path = task.get("video_path")
            cues = task.get("cues") or []
            title = task.get("title") or "Untitled Video"

            # STEP 1: Acquire video (if YouTube URL and not already downloaded)
            if task["source_type"] == "youtube" and (not video_path or not Path(video_path).exists()):
                current_stage = "downloading"
                await self._update_task(
                    task_id, status="downloading", progress=2, failed_stage=None, error_message=None
                )

                async def dl_prog(pct: int) -> None:
                    await self._update_task(task_id, status="downloading", progress=pct)

                dl_title, dl_video_path, dl_cues = await download_online_video(
                    task["source_url"],
                    task_id,
                    profile.get("cookies_browser") or "",
                    task.get("source_lang") or "auto",
                    dl_prog,
                )
                video_path = dl_video_path
                title = dl_title or title
                dur, w, h = probe_video_metadata(video_path)
                update_payload: Dict[str, Any] = {
                    "title": title,
                    "video_path": video_path,
                    "duration_sec": dur,
                    "width": w,
                    "height": h,
                }
                if not cues and dl_cues:
                    cues = dl_cues
                    update_payload["cues_json"] = json.dumps(cues, ensure_ascii=False)
                await self._update_task(task_id, **update_payload)
            elif video_path and Path(video_path).exists():
                dur, w, h = probe_video_metadata(video_path)
                await self._update_task(task_id, duration_sec=dur, width=w, height=h)

            # STEP 2: Acquire source English subtitles (uploaded SRT/VTT -> YT captions -> Faster-Whisper ASR)
            if not cues:
                uploaded_sub = task.get("uploaded_sub_path")
                if uploaded_sub and Path(uploaded_sub).exists():
                    cues = parse_subtitle_file(uploaded_sub)
                    await self._update_task(task_id, cues_json=json.dumps(cues, ensure_ascii=False))

            if not cues:
                current_stage = "transcribing"
                if not video_path or not Path(video_path).exists():
                    raise RuntimeError("未找到可用的本地视频文件，无法进行语音识别。")
                await self._update_task(
                    task_id, status="transcribing", progress=4, failed_stage=None, error_message=None
                )

                async def asr_prog(
                    pct: int, partial_cues: Optional[list[dict[str, Any]]] = None
                ) -> None:
                    if partial_cues is not None:
                        await self._update_task(
                            task_id,
                            status="transcribing",
                            progress=pct,
                            cues_json=json.dumps(partial_cues, ensure_ascii=False),
                        )
                    else:
                        await self._update_task(task_id, status="transcribing", progress=pct)

                effective_asr_mode = (task.get("asr_mode") or profile.get("asr_mode") or "local").strip() or "local"
                cues, detected_lang = await transcribe_video_audio(
                    video_path,
                    task_id,
                    profile.get("whisper_model") or "base",
                    task.get("source_lang") or "auto",
                    asr_prog,
                    asr_mode=effective_asr_mode,
                    profile=profile,
                )
                if not cues:
                    raise RuntimeError("未在视频音轨中识别到有效人声对白，请确认视频包含语音或手动上传字幕文件。")
                asr_updates: Dict[str, Any] = {"cues_json": json.dumps(cues, ensure_ascii=False)}
                if (task.get("source_lang") or "auto") == "auto" and detected_lang:
                    task["source_lang"] = detected_lang
                    asr_updates["source_lang"] = detected_lang
                await self._update_task(task_id, **asr_updates)

            # STEP 3: Translate subtitles via selected Local LLM or Cloud API (skip if already translated on retry)
            needs_translation = any(not (c.get("target_text") or "").strip() for c in cues)
            if needs_translation and task.get("target_lang") != task.get("source_lang"):
                current_stage = "translating"
                await self._update_task(
                    task_id, status="translating", progress=3, failed_stage=None, error_message=None
                )

                async def tr_prog(pct: int, partial_cues: list[dict[str, Any]]) -> None:
                    await self._update_task(
                        task_id,
                        status="translating",
                        progress=pct,
                        cues_json=json.dumps(partial_cues, ensure_ascii=False),
                    )

                cues = await translate_cues_batch(
                    cues=cues,
                    target_lang=task.get("target_lang") or "zh-CN",
                    llm_mode=task.get("llm_mode") or "local",
                    llm_model=task.get("llm_model") or "",
                    profile=profile,
                    on_progress=tr_prog,
                )
                await self._update_task(task_id, cues_json=json.dumps(cues, ensure_ascii=False))

            # STEP 4: Two-stage pause at ready_to_preview OR auto-synthesize
            if task.get("auto_synthesize"):
                refreshed = dict(task)
                refreshed["title"] = title
                refreshed["video_path"] = video_path
                refreshed["cues"] = cues
                await self._run_synthesis_stage(task_id, refreshed)
            else:
                await self._update_task(
                    task_id,
                    status="ready_to_preview",
                    progress=100,
                    failed_stage=None,
                    error_message=None,
                )

        except Exception as exc:
            await self._update_task(
                task_id,
                status="failed",
                failed_stage=current_stage,
                error_message=str(exc),
            )

    async def _run_synthesis_stage(self, task_id: str, task: Dict[str, Any]) -> None:
        try:
            profile = await self._get_profile()
            custom_export_dir = (profile.get("custom_export_dir") or "").strip()
            # Reload freshest style_config, cues, export_options from DB before burning
            conn = await get_db()
            try:
                cur = await conn.execute("SELECT * FROM video_tasks WHERE id = ?", (task_id,))
                row = await cur.fetchone()
                fresh = row_to_task(row) if row else task
            finally:
                await conn.close()

            await self._update_task(
                task_id, status="synthesizing", progress=2, failed_stage=None, error_message=None
            )

            async def syn_prog(pct: int) -> None:
                await self._update_task(task_id, status="synthesizing", progress=pct)

            out_mp4, out_subs = await synthesize_video_with_subtitles(
                task_id=task_id,
                title=fresh["title"],
                video_path=fresh["video_path"],
                cues=fresh["cues"],
                style=fresh["style_config"],
                export_options=fresh["export_options"],
                async_progress_cb=syn_prog,
                custom_export_dir=custom_export_dir,
            )
            await self._update_task(
                task_id,
                status="completed",
                progress=100,
                output_video_path=out_mp4,
                output_sub_paths_json=json.dumps(out_subs, ensure_ascii=False),
                failed_stage=None,
                error_message=None,
            )
        except Exception as exc:
            await self._update_task(
                task_id,
                status="failed",
                failed_stage="synthesizing",
                error_message=str(exc),
            )


queue_worker = SerialQueueWorker()
