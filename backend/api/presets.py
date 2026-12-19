import uuid
from typing import Any, Dict, List
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from db.database import get_db, utc_now_iso

router = APIRouter(prefix="/api/presets", tags=["presets"])


@router.get("")
async def list_presets() -> List[Dict[str, Any]]:
    conn = await get_db()
    try:
        cur = await conn.execute(
            "SELECT * FROM style_presets ORDER BY is_builtin DESC, updated_at ASC"
        )
        rows = await cur.fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["is_builtin"] = bool(d.get("is_builtin"))
            if not d.get("target_font_family"):
                d["target_font_family"] = d.get("font_family") or "PingFang SC"
            if not d.get("source_font_family"):
                d["source_font_family"] = d.get("font_family") or "Helvetica Neue"
            out.append(d)
        return out
    finally:
        await conn.close()


class PresetCreatePayload(BaseModel):
    name: str
    display_mode: str = "bilingual"
    bilingual_order: str = "target_top"
    font_family: str = "PingFang SC"
    target_font_family: str = "PingFang SC"
    source_font_family: str = "Helvetica Neue"
    target_font_size: float = 24
    source_font_size: float = 15
    target_color: str = "#FFFFFF"
    source_color: str = "#E7E0D6"
    stroke_color: str = "#000000"
    stroke_width: float = 1.5
    bg_opacity: float = 58
    bilingual_gap: float = 8
    line_spacing: float = 4
    bottom_margin: float = 34


@router.post("")
async def create_preset(payload: PresetCreatePayload) -> Dict[str, Any]:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="预设名称不能为空")
    preset_id = f"preset_{uuid.uuid4().hex[:8]}"
    now = utc_now_iso()
    conn = await get_db()
    try:
        await conn.execute(
            """
            INSERT INTO style_presets (
                id, name, is_builtin, display_mode, bilingual_order, font_family,
                target_font_family, source_font_family,
                target_font_size, source_font_size, target_color, source_color,
                stroke_color, stroke_width, bg_opacity, bilingual_gap, line_spacing,
                bottom_margin, updated_at
            ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                preset_id,
                name,
                payload.display_mode,
                payload.bilingual_order,
                payload.target_font_family or payload.font_family,
                payload.target_font_family,
                payload.source_font_family,
                payload.target_font_size,
                payload.source_font_size,
                payload.target_color,
                payload.source_color,
                payload.stroke_color,
                payload.stroke_width,
                payload.bg_opacity,
                payload.bilingual_gap,
                payload.line_spacing,
                payload.bottom_margin,
                now,
            ),
        )
        await conn.commit()
        cur = await conn.execute("SELECT * FROM style_presets WHERE id = ?", (preset_id,))
        row = await cur.fetchone()
        d = dict(row)
        d["is_builtin"] = bool(d.get("is_builtin"))
        return d
    finally:
        await conn.close()


@router.delete("/{preset_id}")
async def delete_preset(preset_id: str) -> Dict[str, Any]:
    conn = await get_db()
    try:
        cur = await conn.execute("SELECT is_builtin FROM style_presets WHERE id = ?", (preset_id,))
        row = await cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="预设不存在")
        if row["is_builtin"]:
            raise HTTPException(status_code=400, detail="系统内置预设不可删除")
        await conn.execute("DELETE FROM style_presets WHERE id = ?", (preset_id,))
        await conn.commit()
        return {"ok": True, "id": preset_id}
    finally:
        await conn.close()
