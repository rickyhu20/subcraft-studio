import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List
import aiosqlite

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
WORKSPACE_DIR = BASE_DIR / "workspace"
UPLOADS_DIR = WORKSPACE_DIR / "uploads"
DOWNLOADS_DIR = WORKSPACE_DIR / "downloads"
TEMP_DIR = WORKSPACE_DIR / "temp"
EXPORTS_DIR = WORKSPACE_DIR / "exports"

DB_PATH = DATA_DIR / "subcraft.db"

for d in [DATA_DIR, WORKSPACE_DIR, UPLOADS_DIR, DOWNLOADS_DIR, TEMP_DIR, EXPORTS_DIR]:
    d.mkdir(parents=True, exist_ok=True)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


DEFAULT_STYLE_CINEMA: Dict[str, Any] = {
    "display_mode": "bilingual",
    "bilingual_order": "target_top",
    "font_family": "PingFang SC",
    "target_font_family": "PingFang SC",
    "source_font_family": "Helvetica Neue",
    "target_font_size": 24,
    "source_font_size": 15,
    "target_color": "#FFFFFF",
    "source_color": "#E7E0D6",
    "stroke_color": "#000000",
    "stroke_width": 1.5,
    "bg_opacity": 58,
    "bilingual_gap": 8,
    "line_spacing": 4,
    "bottom_margin": 34,
}

BUILTIN_PRESETS: List[Dict[str, Any]] = [
    {
        "id": "preset_cinema",
        "name": "影院双语",
        "is_builtin": 1,
        **DEFAULT_STYLE_CINEMA,
    },
    {
        "id": "preset_warm",
        "name": "暖黄胶片",
        "is_builtin": 1,
        "display_mode": "bilingual",
        "bilingual_order": "target_top",
        "font_family": "Songti SC",
        "target_font_family": "Songti SC",
        "source_font_family": "Georgia",
        "target_font_size": 24,
        "source_font_size": 15,
        "target_color": "#FDE047",
        "source_color": "#F5F0EB",
        "stroke_color": "#000000",
        "stroke_width": 1.5,
        "bg_opacity": 44,
        "bilingual_gap": 10,
        "line_spacing": 4,
        "bottom_margin": 38,
    },
    {
        "id": "preset_clean",
        "name": "无框极简",
        "is_builtin": 1,
        "display_mode": "bilingual",
        "bilingual_order": "target_top",
        "font_family": "PingFang SC",
        "target_font_family": "PingFang SC",
        "source_font_family": "Avenir Next",
        "target_font_size": 25,
        "source_font_size": 14,
        "target_color": "#FFFFFF",
        "source_color": "#CBD5E1",
        "stroke_color": "#000000",
        "stroke_width": 2.0,
        "bg_opacity": 0,
        "bilingual_gap": 6,
        "line_spacing": 4,
        "bottom_margin": 28,
    },
]

DEFAULT_EXPORT_OPTIONS: Dict[str, Any] = {
    "resolution": "original",
    "quality": "high",
    "export_srt": True,
    "export_ass": True,
}


async def get_db() -> aiosqlite.Connection:
    conn = await aiosqlite.connect(str(DB_PATH))
    conn.row_factory = aiosqlite.Row
    await conn.execute("PRAGMA journal_mode=WAL;")
    return conn


async def _safe_add_column(conn: aiosqlite.Connection, table: str, col_def: str) -> None:
    try:
        await conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_def}")
    except Exception:
        pass


async def init_db(reset_stale_tasks: bool = True) -> None:
    conn = await get_db()
    try:
        await conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS video_tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                source_type TEXT NOT NULL,
                source_url TEXT,
                video_path TEXT,
                uploaded_sub_path TEXT,
                duration_sec REAL DEFAULT 0,
                width INTEGER DEFAULT 1920,
                height INTEGER DEFAULT 1080,
                status TEXT NOT NULL,
                progress INTEGER DEFAULT 0,
                failed_stage TEXT,
                error_message TEXT,
                source_lang TEXT DEFAULT 'en',
                target_lang TEXT DEFAULT 'zh-CN',
                llm_mode TEXT DEFAULT 'local',
                llm_model TEXT DEFAULT '',
                cues_json TEXT DEFAULT '[]',
                style_config_json TEXT NOT NULL,
                export_options_json TEXT NOT NULL,
                auto_synthesize INTEGER DEFAULT 0,
                output_video_path TEXT,
                output_sub_paths_json TEXT DEFAULT '[]',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS style_presets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                is_builtin INTEGER DEFAULT 0,
                display_mode TEXT NOT NULL,
                bilingual_order TEXT NOT NULL,
                font_family TEXT NOT NULL,
                target_font_family TEXT DEFAULT 'PingFang SC',
                source_font_family TEXT DEFAULT 'Helvetica Neue',
                target_font_size REAL NOT NULL,
                source_font_size REAL NOT NULL,
                target_color TEXT NOT NULL,
                source_color TEXT NOT NULL,
                stroke_color TEXT NOT NULL,
                stroke_width REAL NOT NULL,
                bg_opacity REAL NOT NULL,
                bilingual_gap REAL NOT NULL,
                line_spacing REAL NOT NULL,
                bottom_margin REAL NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS workspace_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                display_name TEXT NOT NULL,
                avatar_text TEXT NOT NULL,
                is_logged_in INTEGER DEFAULT 1,
                local_llm_base_url TEXT NOT NULL,
                local_llm_model TEXT NOT NULL,
                cloud_api_base_url TEXT NOT NULL,
                cloud_api_key TEXT DEFAULT '',
                cloud_api_model TEXT NOT NULL,
                default_llm_mode TEXT DEFAULT 'local',
                whisper_model TEXT DEFAULT 'base',
                asr_mode TEXT DEFAULT 'local',
                cloud_asr_base_url TEXT DEFAULT 'https://api.groq.com/openai/v1',
                cloud_asr_api_key TEXT DEFAULT '',
                cloud_asr_model TEXT DEFAULT 'whisper-large-v3-turbo',
                cookies_browser TEXT DEFAULT '',
                default_preset_id TEXT DEFAULT 'preset_cinema',
                auto_synthesize_default INTEGER DEFAULT 0,
                ui_language TEXT DEFAULT 'zh-CN',
                theme_mode TEXT DEFAULT 'warm',
                accent_color TEXT DEFAULT '#F59E0B',
                custom_export_dir TEXT DEFAULT '',
                updated_at TEXT NOT NULL
            );
            """
        )

        # Safe non-destructive schema migrations for existing databases
        await _safe_add_column(conn, "style_presets", "target_font_family TEXT DEFAULT 'PingFang SC'")
        await _safe_add_column(conn, "style_presets", "source_font_family TEXT DEFAULT 'Helvetica Neue'")
        await _safe_add_column(conn, "workspace_profile", "ui_language TEXT DEFAULT 'zh-CN'")
        await _safe_add_column(conn, "workspace_profile", "theme_mode TEXT DEFAULT 'warm'")
        await _safe_add_column(conn, "workspace_profile", "accent_color TEXT DEFAULT '#F59E0B'")
        await _safe_add_column(conn, "workspace_profile", "custom_export_dir TEXT DEFAULT ''")
        await _safe_add_column(conn, "workspace_profile", "asr_mode TEXT DEFAULT 'local'")
        await _safe_add_column(
            conn,
            "workspace_profile",
            "cloud_asr_base_url TEXT DEFAULT 'https://api.groq.com/openai/v1'",
        )
        await _safe_add_column(conn, "workspace_profile", "cloud_asr_api_key TEXT DEFAULT ''")
        await _safe_add_column(
            conn,
            "workspace_profile",
            "cloud_asr_model TEXT DEFAULT 'whisper-large-v3-turbo'",
        )
        await _safe_add_column(conn, "video_tasks", "asr_mode TEXT DEFAULT ''")

        now = utc_now_iso()
        for preset in BUILTIN_PRESETS:
            await conn.execute(
                """
                INSERT OR IGNORE INTO style_presets (
                    id, name, is_builtin, display_mode, bilingual_order, font_family,
                    target_font_family, source_font_family,
                    target_font_size, source_font_size, target_color, source_color,
                    stroke_color, stroke_width, bg_opacity, bilingual_gap, line_spacing,
                    bottom_margin, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    preset["id"],
                    preset["name"],
                    preset["is_builtin"],
                    preset["display_mode"],
                    preset["bilingual_order"],
                    preset["font_family"],
                    preset["target_font_family"],
                    preset["source_font_family"],
                    preset["target_font_size"],
                    preset["source_font_size"],
                    preset["target_color"],
                    preset["source_color"],
                    preset["stroke_color"],
                    preset["stroke_width"],
                    preset["bg_opacity"],
                    preset["bilingual_gap"],
                    preset["line_spacing"],
                    preset["bottom_margin"],
                    now,
                ),
            )
            await conn.execute(
                """
                UPDATE style_presets
                SET target_font_family = COALESCE(NULLIF(target_font_family, ''), ?),
                    source_font_family = COALESCE(NULLIF(source_font_family, ''), ?)
                WHERE id = ?
                """,
                (preset["target_font_family"], preset["source_font_family"], preset["id"]),
            )

        await conn.execute(
            """
            INSERT OR IGNORE INTO workspace_profile (
                id, display_name, avatar_text, is_logged_in,
                local_llm_base_url, local_llm_model,
                cloud_api_base_url, cloud_api_key, cloud_api_model,
                default_llm_mode, whisper_model, cookies_browser,
                default_preset_id, auto_synthesize_default,
                ui_language, theme_mode, accent_color, custom_export_dir, updated_at
            ) VALUES (
                1, 'Local Workspace', 'SC', 1,
                'http://127.0.0.1:11434/v1', 'qwen2:7b',
                'https://api.deepseek.com/v1', '', 'deepseek-chat',
                'local', 'base', '',
                'preset_cinema', 0,
                'zh-CN', 'warm', '#F59E0B', '', ?
            )
            """,
            (now,),
        )

        if reset_stale_tasks:
            await conn.execute(
                """
                UPDATE video_tasks
                SET status = 'queued', progress = 0, updated_at = ?
                WHERE status IN ('downloading', 'transcribing', 'translating', 'synthesizing')
                """,
                (now,),
            )
        await conn.commit()
    finally:
        await conn.close()


def normalize_style_config(raw_style: Dict[str, Any]) -> Dict[str, Any]:
    merged = {**DEFAULT_STYLE_CINEMA, **(raw_style or {})}
    fallback_font = raw_style.get("font_family") if raw_style else None
    if not raw_style or not raw_style.get("target_font_family"):
        merged["target_font_family"] = fallback_font or "PingFang SC"
    if not raw_style or not raw_style.get("source_font_family"):
        merged["source_font_family"] = (
            "Helvetica Neue" if fallback_font in (None, "PingFang SC") else fallback_font
        )
    return merged


def row_to_task(row: aiosqlite.Row) -> Dict[str, Any]:
    d = dict(row)
    try:
        d["cues"] = json.loads(d.pop("cues_json") or "[]")
    except Exception:
        d["cues"] = []
    try:
        parsed_style = json.loads(d.pop("style_config_json") or "{}")
        d["style_config"] = normalize_style_config(parsed_style)
    except Exception:
        d["style_config"] = dict(DEFAULT_STYLE_CINEMA)
    try:
        d["export_options"] = json.loads(d.pop("export_options_json") or "{}")
    except Exception:
        d["export_options"] = dict(DEFAULT_EXPORT_OPTIONS)
    try:
        d["output_sub_paths"] = json.loads(d.pop("output_sub_paths_json") or "[]")
    except Exception:
        d["output_sub_paths"] = []
    d["auto_synthesize"] = bool(d.get("auto_synthesize"))

    if d.get("video_path") and Path(d["video_path"]).exists():
        rel = Path(d["video_path"])
        try:
            rel_to_ws = rel.relative_to(WORKSPACE_DIR)
            d["video_url"] = f"/media/{rel_to_ws.as_posix()}"
        except ValueError:
            d["video_url"] = f"/api/tasks/{d['id']}/source-video"
    else:
        d["video_url"] = None

    if d.get("output_video_path") and Path(d["output_video_path"]).exists():
        d["output_video_url"] = f"/api/tasks/{d['id']}/output-video"
    else:
        d["output_video_url"] = None

    sub_urls = []
    for idx, sp in enumerate(d["output_sub_paths"]):
        p = Path(sp)
        if p.exists():
            sub_urls.append(
                {
                    "name": p.name,
                    "path": sp,
                    "url": f"/api/tasks/{d['id']}/output-sub/{idx}",
                }
            )
    d["output_sub_files"] = sub_urls
    return d
