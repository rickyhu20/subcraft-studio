import asyncio
import base64
import io
import shutil
import subprocess
import uuid
import wave
from pathlib import Path
from typing import Any, Dict, List, Optional
import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from db.database import DOWNLOADS_DIR, EXPORTS_DIR, TEMP_DIR, UPLOADS_DIR, get_db, utc_now_iso
from services.subtitle_parser import find_binary
from services.translator import build_llm_client

router = APIRouter(prefix="/api/system", tags=["system"])


def _mask_key(key: str) -> str:
    if not key:
        return ""
    if len(key) <= 8:
        return "••••••••"
    return f"{key[:3]}••••••{key[-4:]}"


def _dir_size_bytes(directory: Path) -> int:
    if not directory.exists():
        return 0
    total = 0
    for p in directory.rglob("*"):
        if p.is_file():
            try:
                total += p.stat().st_size
            except OSError:
                pass
    return total


@router.get("/ping")
async def ping_engine() -> Dict[str, bool]:
    """Zero-I/O heartbeat endpoint for desktop watchdog (< 1ms even during heavy Whisper ASR)."""
    return {"ok": True}


@router.get("/health")
async def get_system_health() -> Dict[str, Any]:
    ffmpeg_path = find_binary("ffmpeg")
    ffprobe_path = find_binary("ffprobe")

    try:
        import yt_dlp  # noqa: F401
        has_yt_dlp = True
    except Exception:
        has_yt_dlp = find_binary("yt-dlp") is not None

    try:
        import faster_whisper  # noqa: F401
        has_whisper = True
    except Exception:
        has_whisper = find_binary("whisper-cli") is not None

    conn = await get_db()
    try:
        cur = await conn.execute(
            "SELECT local_llm_base_url, custom_export_dir FROM workspace_profile WHERE id = 1"
        )
        row = await cur.fetchone()
        local_base = (row["local_llm_base_url"] if row else "http://127.0.0.1:11434/v1").rstrip("/")
        custom_exp = (row["custom_export_dir"] if row and row["custom_export_dir"] else "").strip()
    finally:
        await conn.close()

    ollama_reachable = False
    local_models: List[str] = []
    try:
        async with httpx.AsyncClient(timeout=1.8) as client:
            resp = await client.get(f"{local_base}/models")
            if resp.status_code == 200:
                ollama_reachable = True
                data = resp.json()
                embed_kw = ("embed", "bge-", "bge:", "nomic-embed", "mxbai-embed", "all-minilm")
                for item in data.get("data", []):
                    mid = item.get("id")
                    if mid and not any(ek in mid.lower() for ek in embed_kw):
                        local_models.append(mid)
    except Exception:
        ollama_reachable = False

    effective_export = (
        str(Path(custom_exp).expanduser().resolve()) if custom_exp else str(EXPORTS_DIR)
    )

    return {
        "ffmpeg": bool(ffmpeg_path),
        "ffmpeg_path": ffmpeg_path,
        "ffprobe": bool(ffprobe_path),
        "yt_dlp": has_yt_dlp,
        "whisper": has_whisper,
        "ollama_reachable": ollama_reachable,
        "local_models": local_models,
        "exports_dir": effective_export,
        "default_exports_dir": str(EXPORTS_DIR),
        "all_core_ready": bool(ffmpeg_path and ffprobe_path and has_yt_dlp and has_whisper),
    }


@router.get("/storage-info")
async def get_storage_info() -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT custom_export_dir FROM workspace_profile WHERE id = 1")
        row = await cur.fetchone()
        custom_exp = (row["custom_export_dir"] if row and row["custom_export_dir"] else "").strip()
    finally:
        await conn.close()

    eff_dir = Path(custom_exp).expanduser().resolve() if custom_exp else EXPORTS_DIR
    return {
        "custom_export_dir": custom_exp,
        "effective_export_dir": str(eff_dir),
        "default_export_dir": str(EXPORTS_DIR),
        "presets_paths": [
            {"label": "应用默认目录", "path": ""},
            {"label": "影片文件夹 (~/Movies/SubCraft)", "path": str(Path.home() / "Movies" / "SubCraft")},
            {"label": "下载文件夹 (~/Downloads/SubCraft)", "path": str(Path.home() / "Downloads" / "SubCraft")},
            {"label": "桌面文件夹 (~/Desktop/SubCraft)", "path": str(Path.home() / "Desktop" / "SubCraft")},
        ],
        "cache_bytes": _dir_size_bytes(TEMP_DIR) + _dir_size_bytes(DOWNLOADS_DIR) + _dir_size_bytes(UPLOADS_DIR),
        "exports_bytes": _dir_size_bytes(eff_dir),
    }


@router.post("/pick-folder")
async def pick_macos_folder() -> Dict[str, Any]:
    """Open native macOS Finder directory chooser dialog via osascript."""
    script = 'POSIX path of (choose folder with prompt "选择 SubCraft 合成视频与字幕保存目录：")'

    def _run_picker() -> str:
        res = subprocess.run(
            ["osascript", "-e", script],
            capture_output=True,
            text=True,
            timeout=120,
        )
        if res.returncode != 0:
            return ""
        return res.stdout.strip()

    chosen = await asyncio.to_thread(_run_picker)
    return {"cancelled": not bool(chosen), "path": chosen.rstrip("/") if chosen else ""}


@router.post("/clear-cache")
async def clear_temp_cache() -> Dict[str, Any]:
    freed = _dir_size_bytes(TEMP_DIR)
    for item in TEMP_DIR.iterdir():
        try:
            if item.is_dir():
                shutil.rmtree(item, ignore_errors=True)
            else:
                item.unlink()
        except OSError:
            pass
    return {"ok": True, "freed_bytes": freed}


@router.get("/profile")
async def get_profile() -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM workspace_profile WHERE id = 1")
        row = await cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Profile not initialized")
        d = dict(row)
        raw_key = d.get("cloud_api_key") or ""
        d["has_cloud_api_key"] = bool(raw_key.strip())
        d["cloud_api_key_masked"] = _mask_key(raw_key)
        raw_asr_key = d.get("cloud_asr_api_key") or ""
        d["asr_mode"] = d.get("asr_mode") or "local"
        d["cloud_asr_base_url"] = d.get("cloud_asr_base_url") or "https://api.groq.com/openai/v1"
        d["cloud_asr_model"] = d.get("cloud_asr_model") or "whisper-large-v3-turbo"
        d["has_cloud_asr_api_key"] = bool(raw_asr_key.strip()) or (
            bool(raw_key.strip())
            and d["cloud_asr_base_url"].rstrip("/") == (d.get("cloud_api_base_url") or "").rstrip("/")
        )
        d["cloud_asr_api_key_masked"] = _mask_key(raw_asr_key)
        d["is_logged_in"] = bool(d.get("is_logged_in"))
        d["auto_synthesize_default"] = bool(d.get("auto_synthesize_default"))
        d["ui_language"] = d.get("ui_language") or "zh-CN"
        d["theme_mode"] = d.get("theme_mode") or "warm"
        d["accent_color"] = d.get("accent_color") or "#F59E0B"
        d["custom_export_dir"] = d.get("custom_export_dir") or ""
        del d["cloud_api_key"]
        if "cloud_asr_api_key" in d:
            del d["cloud_asr_api_key"]
        return d
    finally:
        await conn.close()


class ProfileUpdatePayload(BaseModel):
    display_name: Optional[str] = None
    avatar_text: Optional[str] = None
    is_logged_in: Optional[bool] = None
    local_llm_base_url: Optional[str] = None
    local_llm_model: Optional[str] = None
    cloud_api_base_url: Optional[str] = None
    cloud_api_key: Optional[str] = None
    cloud_api_model: Optional[str] = None
    default_llm_mode: Optional[str] = None
    whisper_model: Optional[str] = None
    asr_mode: Optional[str] = None
    cloud_asr_base_url: Optional[str] = None
    cloud_asr_api_key: Optional[str] = None
    cloud_asr_model: Optional[str] = None
    cookies_browser: Optional[str] = None
    default_preset_id: Optional[str] = None
    auto_synthesize_default: Optional[bool] = None
    ui_language: Optional[str] = None
    theme_mode: Optional[str] = None
    accent_color: Optional[str] = None
    custom_export_dir: Optional[str] = None


@router.put("/profile")
async def update_profile(payload: ProfileUpdatePayload) -> Dict[str, Any]:
    updates: Dict[str, Any] = {}
    data = payload.model_dump(exclude_none=True)

    if "custom_export_dir" in data and data["custom_export_dir"].strip():
        target_p = Path(data["custom_export_dir"].strip()).expanduser()
        try:
            target_p.mkdir(parents=True, exist_ok=True)
            data["custom_export_dir"] = str(target_p.resolve())
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"无法创建或写入指定存储目录：{exc}")

    for k, v in data.items():
        if k in ("cloud_api_key", "cloud_asr_api_key"):
            if "•" not in v:
                updates[k] = v.strip()
        elif isinstance(v, bool):
            updates[k] = 1 if v else 0
        elif isinstance(v, str):
            updates[k] = v.strip()
        else:
            updates[k] = v

    if updates:
        updates["updated_at"] = utc_now_iso()
        cols = ", ".join(f"{k} = ?" for k in updates.keys())
        vals = list(updates.values())
        conn = await get_db()
        try:
            await conn.execute(f"UPDATE workspace_profile SET {cols} WHERE id = 1", vals)
            await conn.commit()
        finally:
            await conn.close()

    return await get_profile()


class TestLlmPayload(BaseModel):
    llm_mode: str = "local"
    base_url: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None


@router.post("/test-llm")
async def test_llm_connection(payload: TestLlmPayload) -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM workspace_profile WHERE id = 1")
        row = await cur.fetchone()
        profile = dict(row) if row else {}
    finally:
        await conn.close()

    if payload.llm_mode == "local":
        if payload.base_url:
            profile["local_llm_base_url"] = payload.base_url
        if payload.model:
            profile["local_llm_model"] = payload.model
    else:
        if payload.base_url:
            profile["cloud_api_base_url"] = payload.base_url
        if payload.api_key and "•" not in payload.api_key:
            profile["cloud_api_key"] = payload.api_key
        if payload.model:
            profile["cloud_api_model"] = payload.model

    try:
        client, model_name = build_llm_client(payload.llm_mode, profile)
        resp = await client.chat.completions.create(
            model=model_name,
            messages=[{"role": "user", "content": "Reply with OK only."}],
            max_tokens=10,
            temperature=0,
        )
        reply = (resp.choices[0].message.content or "").strip()
        return {
            "ok": True,
            "model": model_name,
            "message": f"连通正常（模型 {model_name} 响应：{reply[:20] or 'OK'}）",
        }
    except Exception as exc:
        return {"ok": False, "model": payload.model or "", "message": str(exc)}


class TestAsrPayload(BaseModel):
    base_url: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None


def _build_tiny_test_wav_bytes() -> bytes:
    """Generate a valid 0.6-second 16kHz 16-bit mono WAV in memory for instant Cloud ASR health verification."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(b"\x00\x00" * 9600)
    return buf.getvalue()


@router.post("/test-asr")
async def test_cloud_asr_connection(payload: TestAsrPayload) -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT * FROM workspace_profile WHERE id = 1")
        row = await cur.fetchone()
        profile = dict(row) if row else {}
    finally:
        await conn.close()

    base_url = (payload.base_url or profile.get("cloud_asr_base_url") or "https://api.groq.com/openai/v1").strip().rstrip("/")
    model_name = (payload.model or profile.get("cloud_asr_model") or "whisper-large-v3-turbo").strip()

    raw_key = (payload.api_key or "").strip()
    if not raw_key or "•" in raw_key:
        raw_key = (profile.get("cloud_asr_api_key") or "").strip()
    if not raw_key and base_url == (profile.get("cloud_api_base_url") or "").strip().rstrip("/"):
        raw_key = (profile.get("cloud_api_key") or "").strip()

    if not raw_key:
        return {"ok": False, "model": model_name, "message": "请先填写云端语音识别服务商的 API Key"}

    wav_bytes = _build_tiny_test_wav_bytes()

    # Native Volcengine Doubao Speech Flash ASR (single X-Api-Key auth)
    is_doubao = "openspeech.bytedance.com" in base_url.lower() or model_name.lower().startswith("volc.")
    if is_doubao:
        doubao_url = (
            base_url
            if "/api/v3/" in base_url
            else "https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash"
        )
        resource_id = model_name if model_name.startswith("volc.") else "volc.bigasr.auc_turbo"
        headers: Dict[str, str] = {
            "X-Api-Resource-Id": resource_id,
            "X-Api-Request-Id": str(uuid.uuid4()),
            "X-Api-Sequence": "-1",
            "Content-Type": "application/json",
        }
        if ":" in raw_key or "|" in raw_key:
            sep = ":" if ":" in raw_key else "|"
            app_id, acc_tok = raw_key.split(sep, 1)
            headers["X-Api-App-Key"] = app_id.strip()
            headers["X-Api-Access-Key"] = acc_tok.strip()
        else:
            headers["X-Api-Key"] = raw_key

        payload_json = {
            "user": {"uid": "subcraft_studio"},
            "audio": {
                "format": "wav",
                "rate": 16000,
                "bits": 16,
                "channel": 1,
                "data": base64.b64encode(wav_bytes).decode("ascii"),
            },
            "request": {
                "model_name": "bigmodel",
                "enable_itn": True,
                "enable_punc": True,
                "show_utterances": True,
            },
        }
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(doubao_url, headers=headers, json=payload_json)
                api_code = resp.headers.get("X-Api-Status-Code", "")
                api_msg = resp.headers.get("X-Api-Message", "")
                if resp.status_code >= 400 or (api_code and api_code not in ("20000000", "20000003")):
                    detail = api_msg or resp.text[:240]
                    return {
                        "ok": False,
                        "model": resource_id,
                        "message": f"豆包语音鉴权或资源检查未通过 ({api_code or resp.status_code})：{detail}",
                    }
                return {
                    "ok": True,
                    "model": resource_id,
                    "message": f"豆包语音识别大模型连通正常（资源：{resource_id}）",
                }
        except Exception as exc:
            return {"ok": False, "model": resource_id, "message": str(exc)}

    endpoint = base_url if base_url.endswith("/audio/transcriptions") else f"{base_url}/audio/transcriptions"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                endpoint,
                headers={"Authorization": f"Bearer {raw_key}"},
                data={"model": model_name, "response_format": "json"},
                files={"file": ("ping.wav", wav_bytes, "audio/wav")},
            )
            if resp.status_code >= 400:
                err_txt = resp.text[:240]
                try:
                    err_json = resp.json()
                    err_txt = (
                        err_json.get("error", {}).get("message")
                        or err_json.get("message")
                        or err_json.get("detail")
                        or err_txt
                    )
                except Exception:
                    pass
                return {"ok": False, "model": model_name, "message": f"HTTP {resp.status_code}: {err_txt}"}
            return {
                "ok": True,
                "model": model_name,
                "message": f"云端语音识别接口连通正常（模型：{model_name}）",
            }
    except Exception as exc:
        return {"ok": False, "model": model_name, "message": str(exc)}


class RevealPayload(BaseModel):
    path: Optional[str] = None


@router.post("/reveal")
async def reveal_in_finder(payload: RevealPayload) -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT custom_export_dir FROM workspace_profile WHERE id = 1")
        row = await cur.fetchone()
        custom_exp = (row["custom_export_dir"] if row and row["custom_export_dir"] else "").strip()
    finally:
        await conn.close()

    fallback_dir = Path(custom_exp).expanduser().resolve() if custom_exp else EXPORTS_DIR
    target = Path(payload.path) if payload.path else fallback_dir
    if not target.exists():
        target = fallback_dir
        target.mkdir(parents=True, exist_ok=True)
    try:
        if target.is_file():
            subprocess.Popen(["open", "-R", str(target)])
        else:
            subprocess.Popen(["open", str(target)])
        return {"ok": True, "path": str(target)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"无法打开本地目录：{exc}")
