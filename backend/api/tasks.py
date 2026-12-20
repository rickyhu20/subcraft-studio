import json
import re
import shutil
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse
from pydantic import BaseModel
from db.database import (
    DEFAULT_EXPORT_OPTIONS,
    DEFAULT_STYLE_CINEMA,
    DOWNLOADS_DIR,
    EXPORTS_DIR,
    UPLOADS_DIR,
    get_db,
    row_to_task,
    utc_now_iso,
)
from services.queue_worker import queue_worker
from services.subtitle_parser import parse_subtitle_file, probe_video_metadata
from services.synthesizer import generate_ass_content, generate_srt_content
from services.translator import retranslate_single_cue

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

URL_REGEX = re.compile(r"^https?://[^\s]+$", re.IGNORECASE)


async def _load_preset_style(preset_id: Optional[str]) -> Dict[str, Any]:
    if not preset_id:
        return dict(DEFAULT_STYLE_CINEMA)
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM style_presets WHERE id = ?", (preset_id,))
        row = await cur.fetchone()
        if not row:
            return dict(DEFAULT_STYLE_CINEMA)
        d = dict(row)
        return {k: d[k] for k in DEFAULT_STYLE_CINEMA.keys() if k in d}
    finally:
        await conn.close()


async def _get_task_or_404(task_id: str) -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM video_tasks WHERE id = ?", (task_id,))
        row = await cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="视频任务不存在")
        return row_to_task(row)
    finally:
        await conn.close()


@router.get("")
async def list_tasks() -> List[Dict[str, Any]]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM video_tasks ORDER BY created_at DESC")
        rows = await cur.fetchall()
        return [row_to_task(r) for r in rows]
    finally:
        await conn.close()


@router.get("/{task_id}")
async def get_task(task_id: str) -> Dict[str, Any]:
    return await _get_task_or_404(task_id)


@router.post("/import")
async def import_tasks(
    urls_text: str = Form(""),
    source_lang: str = Form("auto"),
    target_lang: str = Form("zh-CN"),
    asr_mode: str = Form(""),
    llm_mode: str = Form("local"),
    llm_model: str = Form(""),
    preset_id: str = Form("preset_cinema"),
    auto_synthesize: bool = Form(False),
    video_files: List[UploadFile] = File(default=[]),
    subtitle_file: Optional[UploadFile] = File(default=None),
) -> Dict[str, Any]:
    """
    Unified import endpoint supporting:
    - Single or multi-line batch YouTube/online video URLs (+ optional uploaded .srt/.vtt)
    - Single or multiple local video files (+ optional uploaded .srt/.vtt)
    """
    raw_urls = [u.strip() for u in re.split(r"[\r\n]+", urls_text or "") if u.strip()]
    valid_urls: List[str] = []
    for u in raw_urls:
        if not URL_REGEX.match(u):
            raise HTTPException(status_code=400, detail=f"无效的视频链接格式：{u}")
        valid_urls.append(u)

    real_videos = [vf for vf in video_files if vf and vf.filename]
    if not valid_urls and not real_videos:
        raise HTTPException(status_code=400, detail="请粘贴至少一条在线视频链接，或上传本地视频文件。")

    style_cfg = await _load_preset_style(preset_id)
    now = utc_now_iso()

    # Optional pre-uploaded subtitle file (applied when importing 1 video or 1 URL)
    saved_sub_path: Optional[str] = None
    initial_cues: List[Dict[str, Any]] = []
    if subtitle_file and subtitle_file.filename:
        ext = Path(subtitle_file.filename).suffix.lower()
        if ext not in (".srt", ".vtt"):
            raise HTTPException(status_code=400, detail="字幕文件仅支持 .srt 或 .vtt 格式。")
        sub_dest = UPLOADS_DIR / f"sub_{uuid.uuid4().hex[:10]}{ext}"
        content = await subtitle_file.read()
        sub_dest.write_bytes(content)
        saved_sub_path = str(sub_dest)
        initial_cues = parse_subtitle_file(sub_dest)
        if not initial_cues:
            raise HTTPException(status_code=400, detail="上传的字幕文件未能解析出有效时间轴内容。")

    created_ids: List[str] = []
    conn = await get_db()
    try:
        # 1. Local video uploads
        for idx, vf in enumerate(real_videos):
            ext = Path(vf.filename or "video.mp4").suffix.lower()
            if ext not in (".mp4", ".mov", ".mkv", ".webm", ".m4v"):
                raise HTTPException(status_code=400, detail=f"不支持的视频格式：{ext}（请上传 MP4 / MOV / MKV / WebM）")
            task_id = f"task_{uuid.uuid4().hex[:10]}"
            task_upload_dir = UPLOADS_DIR / task_id
            task_upload_dir.mkdir(parents=True, exist_ok=True)
            dest_video = task_upload_dir / f"source{ext}"
            with dest_video.open("wb") as out_f:
                shutil.copyfileobj(vf.file, out_f)

            dur, w, h = probe_video_metadata(str(dest_video))
            use_cues = initial_cues if (idx == 0 and len(real_videos) == 1) else []
            use_sub = saved_sub_path if (idx == 0 and len(real_videos) == 1) else None
            title = Path(vf.filename or "本地视频").stem

            await conn.execute(
                """
                INSERT INTO video_tasks (
                    id, title, source_type, source_url, video_path, uploaded_sub_path,
                    duration_sec, width, height, status, progress,
                    source_lang, target_lang, asr_mode, llm_mode, llm_model,
                    cues_json, style_config_json, export_options_json,
                    auto_synthesize, created_at, updated_at
                ) VALUES (?, ?, 'local', NULL, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    task_id,
                    title,
                    str(dest_video),
                    use_sub,
                    dur,
                    w,
                    h,
                    source_lang,
                    target_lang,
                    asr_mode.strip(),
                    llm_mode,
                    llm_model,
                    json.dumps(use_cues, ensure_ascii=False),
                    json.dumps(style_cfg, ensure_ascii=False),
                    json.dumps(DEFAULT_EXPORT_OPTIONS, ensure_ascii=False),
                    1 if auto_synthesize else 0,
                    now,
                    now,
                ),
            )
            created_ids.append(task_id)

        # 2. Online / YouTube URLs
        for idx, u in enumerate(valid_urls):
            task_id = f"task_{uuid.uuid4().hex[:10]}"
            use_cues = initial_cues if (idx == 0 and len(valid_urls) == 1 and not real_videos) else []
            use_sub = saved_sub_path if (idx == 0 and len(valid_urls) == 1 and not real_videos) else None
            short_title = u.split("v=")[-1][:18] if "v=" in u else u.rstrip("/").split("/")[-1][:24]

            await conn.execute(
                """
                INSERT INTO video_tasks (
                    id, title, source_type, source_url, video_path, uploaded_sub_path,
                    duration_sec, width, height, status, progress,
                    source_lang, target_lang, asr_mode, llm_mode, llm_model,
                    cues_json, style_config_json, export_options_json,
                    auto_synthesize, created_at, updated_at
                ) VALUES (?, ?, 'youtube', ?, NULL, ?, 0, 1920, 1080, 'queued', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    task_id,
                    f"在线视频 · {short_title}",
                    u,
                    use_sub,
                    source_lang,
                    target_lang,
                    asr_mode.strip(),
                    llm_mode,
                    llm_model,
                    json.dumps(use_cues, ensure_ascii=False),
                    json.dumps(style_cfg, ensure_ascii=False),
                    json.dumps(DEFAULT_EXPORT_OPTIONS, ensure_ascii=False),
                    1 if auto_synthesize else 0,
                    now,
                    now,
                ),
            )
            created_ids.append(task_id)

        await conn.commit()
    finally:
        await conn.close()

    queue_worker.notify()
    tasks = [await _get_task_or_404(tid) for tid in created_ids]
    return {"created": tasks, "count": len(tasks)}


class TaskPatchPayload(BaseModel):
    title: Optional[str] = None
    target_lang: Optional[str] = None
    llm_mode: Optional[str] = None
    llm_model: Optional[str] = None
    cues: Optional[List[Dict[str, Any]]] = None
    style_config: Optional[Dict[str, Any]] = None
    export_options: Optional[Dict[str, Any]] = None
    auto_synthesize: Optional[bool] = None


@router.patch("/{task_id}")
async def patch_task(task_id: str, payload: TaskPatchPayload) -> Dict[str, Any]:
    await _get_task_or_404(task_id)
    updates: Dict[str, Any] = {}
    if payload.title is not None:
        updates["title"] = payload.title.strip() or "未命名视频"
    if payload.target_lang is not None:
        updates["target_lang"] = payload.target_lang
    if payload.llm_mode is not None:
        updates["llm_mode"] = payload.llm_mode
    if payload.llm_model is not None:
        updates["llm_model"] = payload.llm_model
    if payload.cues is not None:
        updates["cues_json"] = json.dumps(payload.cues, ensure_ascii=False)
    if payload.style_config is not None:
        updates["style_config_json"] = json.dumps(payload.style_config, ensure_ascii=False)
    if payload.export_options is not None:
        updates["export_options_json"] = json.dumps(payload.export_options, ensure_ascii=False)
    if payload.auto_synthesize is not None:
        updates["auto_synthesize"] = 1 if payload.auto_synthesize else 0

    if updates:
        updates["updated_at"] = utc_now_iso()
        cols = ", ".join(f"{k} = ?" for k in updates.keys())
        vals = list(updates.values()) + [task_id]
        conn = await get_db()
        try:
            await conn.execute(f"UPDATE video_tasks SET {cols} WHERE id = ?", vals)
            await conn.commit()
        finally:
            await conn.close()

    return await _get_task_or_404(task_id)


@router.post("/{task_id}/upload-subtitle")
async def attach_subtitle_to_task(
    task_id: str,
    subtitle_file: UploadFile = File(...),
) -> Dict[str, Any]:
    await _get_task_or_404(task_id)
    ext = Path(subtitle_file.filename or "sub.srt").suffix.lower()
    if ext not in (".srt", ".vtt"):
        raise HTTPException(status_code=400, detail="仅支持 .srt 或 .vtt 字幕文件")
    dest = UPLOADS_DIR / f"sub_{task_id}{ext}"
    dest.write_bytes(await subtitle_file.read())
    cues = parse_subtitle_file(dest)
    if not cues:
        raise HTTPException(status_code=400, detail="字幕文件解析为空，请检查时间轴格式")

    conn = await get_db()
    try:
        await conn.execute(
            """
            UPDATE video_tasks
            SET uploaded_sub_path = ?, cues_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (str(dest), json.dumps(cues, ensure_ascii=False), utc_now_iso(), task_id),
        )
        await conn.commit()
    finally:
        await conn.close()
    return await _get_task_or_404(task_id)


@router.post("/{task_id}/cues/{cue_index}/retranslate")
async def retranslate_cue(task_id: str, cue_index: int) -> Dict[str, Any]:
    task = await _get_task_or_404(task_id)
    cues = task.get("cues") or []
    target_item = next((c for c in cues if int(c.get("index", -1)) == cue_index), None)
    if not target_item:
        raise HTTPException(status_code=404, detail="未找到指定句段")

    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM workspace_profile WHERE id = 1")
        profile = dict(await cur.fetchone())
    finally:
        await conn.close()

    try:
        new_text = await retranslate_single_cue(
            source_text=target_item["source_text"],
            target_lang=task["target_lang"],
            llm_mode=task["llm_mode"],
            llm_model=task["llm_model"],
            profile=profile,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    target_item["target_text"] = new_text
    conn = await get_db()
    try:
        await conn.execute(
            "UPDATE video_tasks SET cues_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(cues, ensure_ascii=False), utc_now_iso(), task_id),
        )
        await conn.commit()
    finally:
        await conn.close()
    return await _get_task_or_404(task_id)


class RetranslateAllPayload(BaseModel):
    target_lang: Optional[str] = None
    llm_mode: Optional[str] = None
    llm_model: Optional[str] = None


@router.post("/{task_id}/retranslate-all")
async def retranslate_all_cues(task_id: str, payload: RetranslateAllPayload) -> Dict[str, Any]:
    task = await _get_task_or_404(task_id)
    cues = task.get("cues") or []
    for c in cues:
        c["target_text"] = ""

    conn = await get_db()
    try:
        await conn.execute(
            """
            UPDATE video_tasks
            SET target_lang = ?, llm_mode = ?, llm_model = ?,
                cues_json = ?, status = 'queued', progress = 0,
                failed_stage = NULL, error_message = NULL, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.target_lang or task["target_lang"],
                payload.llm_mode or task["llm_mode"],
                payload.llm_model if payload.llm_model is not None else task["llm_model"],
                json.dumps(cues, ensure_ascii=False),
                utc_now_iso(),
                task_id,
            ),
        )
        await conn.commit()
    finally:
        await conn.close()

    queue_worker.notify()
    return await _get_task_or_404(task_id)


@router.post("/{task_id}/synthesize")
async def trigger_task_synthesis(task_id: str) -> Dict[str, Any]:
    task = await _get_task_or_404(task_id)
    if not task.get("video_path") or not Path(task["video_path"]).exists():
        raise HTTPException(status_code=400, detail="原视频尚未就绪，无法启动合成。")
    if not task.get("cues"):
        raise HTTPException(status_code=400, detail="当前任务暂无字幕内容，无法合成。")

    conn = await get_db()
    try:
        await conn.execute(
            """
            UPDATE video_tasks
            SET status = 'queued_synthesize', progress = 0,
                failed_stage = NULL, error_message = NULL, updated_at = ?
            WHERE id = ?
            """,
            (utc_now_iso(), task_id),
        )
        await conn.commit()
    finally:
        await conn.close()

    queue_worker.notify()
    return await _get_task_or_404(task_id)


@router.post("/batch-synthesize")
async def trigger_batch_synthesis() -> Dict[str, Any]:
    conn = await get_db()
    try:
        now = utc_now_iso()
        cur = await conn.execute(
            "SELECT id FROM video_tasks WHERE status = 'ready_to_preview'"
        )
        rows = await cur.fetchall()
        ids = [r["id"] for r in rows]
        if ids:
            await conn.execute(
                """
                UPDATE video_tasks
                SET status = 'queued_synthesize', progress = 0, updated_at = ?
                WHERE status = 'ready_to_preview'
                """,
                (now,),
            )
            await conn.commit()
    finally:
        await conn.close()

    if ids:
        queue_worker.notify()
    return {"queued_count": len(ids), "task_ids": ids}


@router.post("/{task_id}/retry")
async def retry_failed_task(task_id: str) -> Dict[str, Any]:
    """
    Breakpoint retry: resumes from failed_stage without losing already downloaded
    video or already transcribed English cues.
    """
    task = await _get_task_or_404(task_id)
    next_status = "queued_synthesize" if task.get("failed_stage") == "synthesizing" else "queued"

    conn = await get_db()
    try:
        cur = await conn.execute(
            "SELECT asr_mode, default_llm_mode, local_llm_model, cloud_api_model FROM workspace_profile WHERE id = 1"
        )
        prof = await cur.fetchone()
        latest_asr = (prof["asr_mode"] if prof and prof["asr_mode"] else "")
        latest_llm_mode = (prof["default_llm_mode"] if prof and prof["default_llm_mode"] else task["llm_mode"])
        latest_llm_model = (
            (prof["cloud_api_model"] if latest_llm_mode == "cloud" else prof["local_llm_model"])
            if prof
            else task["llm_model"]
        )
        await conn.execute(
            """
            UPDATE video_tasks
            SET status = ?, progress = 0, asr_mode = ?, llm_mode = ?, llm_model = ?, error_message = NULL, updated_at = ?
            WHERE id = ?
            """,
            (next_status, latest_asr, latest_llm_mode, latest_llm_model, utc_now_iso(), task_id),
        )
        await conn.commit()
    finally:
        await conn.close()

    queue_worker.notify()
    return await _get_task_or_404(task_id)


@router.get("/{task_id}/export-subtitle/{fmt}")
async def export_standalone_subtitle(task_id: str, fmt: str) -> PlainTextResponse:
    task = await _get_task_or_404(task_id)
    cues = task.get("cues") or []
    style = task.get("style_config") or dict(DEFAULT_STYLE_CINEMA)
    if fmt.lower() == "srt":
        body = generate_srt_content(cues, style)
        filename = f"{task['id']}_bilingual.srt"
    elif fmt.lower() == "ass":
        body = generate_ass_content(cues, style, task.get("width") or 1920, task.get("height") or 1080)
        filename = f"{task['id']}_styled.ass"
    else:
        raise HTTPException(status_code=400, detail="仅支持 srt 或 ass 格式导出")

    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return PlainTextResponse(content=body, headers=headers, media_type="text/plain; charset=utf-8")


@router.get("/{task_id}/output-video")
async def stream_task_output_video(
    task_id: str,
    download: bool = Query(default=False),
) -> FileResponse:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT output_video_path FROM video_tasks WHERE id = ?", (task_id,))
        row = await cur.fetchone()
    finally:
        await conn.close()
    if not row or not row["output_video_path"] or not Path(row["output_video_path"]).exists():
        raise HTTPException(status_code=404, detail="合成视频文件不存在")
    p = Path(row["output_video_path"])
    if download:
        return FileResponse(path=str(p), filename=p.name, media_type="video/mp4")
    return FileResponse(path=str(p), media_type="video/mp4")


@router.get("/{task_id}/source-video")
async def stream_task_source_video(task_id: str) -> FileResponse:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT video_path FROM video_tasks WHERE id = ?", (task_id,))
        row = await cur.fetchone()
    finally:
        await conn.close()
    if not row or not row["video_path"] or not Path(row["video_path"]).exists():
        raise HTTPException(status_code=404, detail="原视频文件不存在")
    p = Path(row["video_path"])
    return FileResponse(path=str(p))


@router.get("/{task_id}/output-sub/{sub_idx}")
async def download_task_output_sub(task_id: str, sub_idx: int) -> FileResponse:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT output_sub_paths_json FROM video_tasks WHERE id = ?", (task_id,))
        row = await cur.fetchone()
    finally:
        await conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="任务不存在")
    paths = json.loads(row["output_sub_paths_json"] or "[]")
    if sub_idx < 0 or sub_idx >= len(paths) or not Path(paths[sub_idx]).exists():
        raise HTTPException(status_code=404, detail="字幕文件不存在")
    p = Path(paths[sub_idx])
    return FileResponse(path=str(p), filename=p.name, media_type="text/plain; charset=utf-8")


@router.delete("/{task_id}")
async def delete_task(
    task_id: str,
    delete_exports: bool = Query(default=False),
) -> Dict[str, Any]:
    task = await _get_task_or_404(task_id)
    conn = await get_db()
    try:
        await conn.execute("DELETE FROM video_tasks WHERE id = ?", (task_id,))
        await conn.commit()
    finally:
        await conn.close()

    # Clean up temporary upload/download directories, while preserving exported MP4/SRT/ASS by default
    for d in (UPLOADS_DIR / task_id, DOWNLOADS_DIR / task_id):
        if d.exists():
            shutil.rmtree(d, ignore_errors=True)
    if delete_exports:
        exp_d = EXPORTS_DIR / task_id
        if exp_d.exists():
            shutil.rmtree(exp_d, ignore_errors=True)

    return {"ok": True, "id": task_id, "deleted_exports": delete_exports}
