import asyncio
import math
import re
import subprocess
from pathlib import Path
from typing import Any, Callable, Dict, List, Tuple
from db.database import EXPORTS_DIR, TEMP_DIR
from services.subtitle_parser import find_binary, get_augmented_env, probe_video_metadata


def _ms_to_srt_ts(ms: int) -> str:
    ms = max(0, int(ms))
    h = ms // 3_600_000
    ms %= 3_600_000
    m = ms // 60_000
    ms %= 60_000
    s = ms // 1000
    rem = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def _ms_to_ass_ts(ms: int) -> str:
    ms = max(0, int(ms))
    h = ms // 3_600_000
    ms %= 3_600_000
    m = ms // 60_000
    ms %= 60_000
    s = ms // 1000
    cs = (ms % 1000) // 10
    return f"{h:d}:{m:02d}:{s:02d}.{cs:02d}"


def hex_to_ass_color(hex_color: str, opacity_pct: float = 100.0) -> str:
    """Convert #RRGGBB and opacity (0..100, 100=opaque) to ASS &HAABBGGRR."""
    c = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        c = "FFFFFF"
    r, g, b = c[0:2].upper(), c[2:4].upper(), c[4:6].upper()
    clamped = max(0.0, min(100.0, float(opacity_pct)))
    alpha_byte = int(round((100.0 - clamped) * 255.0 / 100.0))
    return f"&H{alpha_byte:02X}{b}{g}{r}"


def _sanitize_filename(title: str) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|\r\n]+', "_", title).strip(" ._")
    return (cleaned[:80] or "subcraft_video")


def generate_srt_content(cues: List[Dict[str, Any]], style: Dict[str, Any]) -> str:
    mode = style.get("display_mode", "bilingual")
    order = style.get("bilingual_order", "target_top")
    blocks: List[str] = []

    for idx, c in enumerate(cues, start=1):
        start_s = _ms_to_srt_ts(c.get("start_ms", 0))
        end_s = _ms_to_srt_ts(c.get("end_ms", 1000))
        src = (c.get("source_text") or "").strip()
        tgt = (c.get("target_text") or "").strip()

        if mode == "target_only":
            lines = [tgt or src]
        elif mode == "source_only":
            lines = [src]
        else:
            pair = [tgt, src] if order == "target_top" else [src, tgt]
            lines = [ln for ln in pair if ln]

        if not lines:
            continue
        blocks.append(f"{idx}\n{start_s} --> {end_s}\n" + "\n".join(lines))

    return "\n\n".join(blocks) + "\n"


def _escape_ass_text(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace("{", "\\{")
        .replace("}", "\\}")
        .replace("\n", "\\N")
    )


def _estimate_line_count(text: str, font_size: float, play_res_x: int) -> int:
    if not text:
        return 1
    usable_width = max(300.0, play_res_x - 72.0)
    # CJK chars take ~1.0 em, ASCII chars ~0.55 em
    em_sum = sum(1.0 if ord(ch) > 127 else 0.56 for ch in text)
    est_px = em_sum * font_size
    return max(1, int(math.ceil(est_px / usable_width)))


def generate_ass_content(
    cues: List[Dict[str, Any]],
    style: Dict[str, Any],
    video_width: int = 1920,
    video_height: int = 1080,
) -> str:
    """
    Generate 1:1 matched ASS subtitle script using PlayResY=540 virtual canvas,
    matching the frontend PreviewStage reference coordinate system.
    """
    play_res_y = 540
    aspect = (video_width / video_height) if (video_width > 0 and video_height > 0) else (16.0 / 9.0)
    play_res_x = max(304, int(round(play_res_y * aspect)))

    mode = style.get("display_mode", "bilingual")
    order = style.get("bilingual_order", "target_top")
    fallback_font = style.get("font_family") or "PingFang SC"
    tgt_font = style.get("target_font_family") or fallback_font
    src_font = style.get("source_font_family") or style.get("font_family") or "Helvetica Neue"

    tgt_size = float(style.get("target_font_size", 24))
    src_size = float(style.get("source_font_size", 15))
    tgt_color = hex_to_ass_color(style.get("target_color", "#FFFFFF"), 100.0)
    src_color = hex_to_ass_color(style.get("source_color", "#E7E0D6"), 100.0)
    stroke_hex = style.get("stroke_color", "#000000")
    stroke_w = float(style.get("stroke_width", 1.5))
    bg_opacity = float(style.get("bg_opacity", 58))
    bilingual_gap = float(style.get("bilingual_gap", 8))
    bottom_margin = int(round(float(style.get("bottom_margin", 34))))

    if bg_opacity > 2:
        # BorderStyle=3 renders a translucent box behind text using OutlineColour
        border_style = 3
        outline_col = hex_to_ass_color("#0C0A09", bg_opacity)
        back_col = hex_to_ass_color("#000000", 0)
        outline_val = 5.0
        shadow_val = 0.0
    else:
        border_style = 1
        outline_col = hex_to_ass_color(stroke_hex, 100.0)
        back_col = hex_to_ass_color("#000000", 65.0)
        outline_val = max(0.5, stroke_w)
        shadow_val = 1.2

    header = f"""[Script Info]
Title: SubCraft Studio Bilingual Subtitles
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709
PlayResX: {play_res_x}
PlayResY: {play_res_y}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: TargetStyle,{tgt_font},{tgt_size:.1f},{tgt_color},&H000000FF,{outline_col},{back_col},-1,0,0,0,100,100,0.3,0,{border_style},{outline_val:.1f},{shadow_val:.1f},2,28,28,{bottom_margin},1
Style: SourceStyle,{src_font},{src_size:.1f},{src_color},&H000000FF,{outline_col},{back_col},0,0,0,0,100,100,0.1,0,{border_style},{max(outline_val - 0.5, 0.5):.1f},{shadow_val:.1f},2,28,28,{bottom_margin},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    events: List[str] = []
    for c in cues:
        start_s = _ms_to_ass_ts(c.get("start_ms", 0))
        end_s = _ms_to_ass_ts(c.get("end_ms", 1000))
        src_raw = (c.get("source_text") or "").strip()
        tgt_raw = (c.get("target_text") or "").strip()

        src_esc = _escape_ass_text(src_raw)
        tgt_esc = _escape_ass_text(tgt_raw)

        if mode == "target_only":
            txt = tgt_esc or src_esc
            if txt:
                events.append(f"Dialogue: 0,{start_s},{end_s},TargetStyle,,0,0,{bottom_margin},,{txt}")
        elif mode == "source_only":
            if src_esc:
                events.append(f"Dialogue: 0,{start_s},{end_s},SourceStyle,,0,0,{bottom_margin},,{src_esc}")
        else:
            # Bilingual mode: put bottom line on Layer 0 and top line on Layer 1
            # Different Layers do not collide in libass, giving exact bilingual_gap control!
            if order == "target_top":
                bottom_txt, bottom_style, bottom_size, bottom_raw = src_esc, "SourceStyle", src_size, src_raw
                top_txt, top_style = tgt_esc, "TargetStyle"
            else:
                bottom_txt, bottom_style, bottom_size, bottom_raw = tgt_esc, "TargetStyle", tgt_size, tgt_raw
                top_txt, top_style = src_esc, "SourceStyle"

            if bottom_txt and top_txt:
                n_lines = _estimate_line_count(bottom_raw, bottom_size, play_res_x)
                box_pad = 8.0 if border_style == 3 else 2.0
                bottom_height = n_lines * (bottom_size * 1.28) + box_pad
                top_margin_v = int(round(bottom_margin + bottom_height + bilingual_gap))
                events.append(f"Dialogue: 0,{start_s},{end_s},{bottom_style},,0,0,{bottom_margin},,{bottom_txt}")
                events.append(f"Dialogue: 1,{start_s},{end_s},{top_style},,0,0,{top_margin_v},,{top_txt}")
            elif top_txt:
                events.append(f"Dialogue: 0,{start_s},{end_s},{top_style},,0,0,{bottom_margin},,{top_txt}")
            elif bottom_txt:
                events.append(f"Dialogue: 0,{start_s},{end_s},{bottom_style},,0,0,{bottom_margin},,{bottom_txt}")

    return header + "\n".join(events) + "\n"


def _burn_video_sync(
    task_id: str,
    title: str,
    video_path: str,
    cues: List[Dict[str, Any]],
    style: Dict[str, Any],
    export_options: Dict[str, Any],
    custom_export_dir: str,
    on_progress: Callable[[int], None],
) -> Tuple[str, List[str]]:
    ffmpeg_bin = find_binary("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("未检测到本机 FFmpeg，无法合成压制视频。")
    if not Path(video_path).exists():
        raise RuntimeError(f"原视频文件不存在：{video_path}")

    duration_sec, width, height = probe_video_metadata(video_path)
    safe_name = _sanitize_filename(title)
    if custom_export_dir and custom_export_dir.strip():
        out_dir = Path(custom_export_dir.strip()).expanduser().resolve()
    else:
        out_dir = EXPORTS_DIR / task_id
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Always generate temporary ASS script in TEMP_DIR with simple safe ASCII filename
    ass_content = generate_ass_content(cues, style, width, height)
    temp_ass_name = f"burn_{task_id}.ass"
    temp_ass_path = TEMP_DIR / temp_ass_name
    temp_ass_path.write_text(ass_content, encoding="utf-8")

    # 2. Save requested independent subtitle files (.srt / .ass)
    exported_subs: List[str] = []
    if export_options.get("export_srt", True):
        srt_path = out_dir / f"{safe_name}_bilingual.srt"
        srt_path.write_text(generate_srt_content(cues, style), encoding="utf-8")
        exported_subs.append(str(srt_path))

    if export_options.get("export_ass", True):
        ass_export_path = out_dir / f"{safe_name}_styled.ass"
        ass_export_path.write_text(ass_content, encoding="utf-8")
        exported_subs.append(str(ass_export_path))

    # 3. Build FFmpeg filter chain for resolution + ASS hardburn
    res_opt = export_options.get("resolution", "original")
    qual_opt = export_options.get("quality", "high")
    crf = "19" if qual_opt == "high" else "23"

    vf_parts = [f"ass={temp_ass_name}"]
    if res_opt == "1080p" and height > 1080:
        vf_parts.append("scale=-2:1080")
    elif res_opt == "720p" and height > 720:
        vf_parts.append("scale=-2:720")

    out_mp4_path = out_dir / f"{safe_name}_subtitled.mp4"

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(Path(video_path).resolve()),
        "-vf",
        ",".join(vf_parts),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        crf,
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-progress",
        "pipe:1",
        "-nostats",
        str(out_mp4_path.resolve()),
    ]

    on_progress(3)
    proc = subprocess.Popen(
        cmd,
        cwd=str(TEMP_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        env=get_augmented_env(),
    )

    try:
        if proc.stdout:
            for line in proc.stdout:
                line = line.strip()
                if line.startswith("out_time_ms=") and duration_sec > 0:
                    try:
                        us = int(line.split("=", 1)[1])
                        cur_sec = us / 1_000_000.0
                        pct = int(min(98, max(4, round((cur_sec / duration_sec) * 100))))
                        on_progress(pct)
                    except ValueError:
                        pass
        stderr_out = proc.stderr.read() if proc.stderr else ""
        ret = proc.wait()
        if ret != 0 or not out_mp4_path.exists():
            raise RuntimeError(f"FFmpeg 视频合成失败：{stderr_out[-400:]}")
    finally:
        if temp_ass_path.exists():
            try:
                temp_ass_path.unlink()
            except OSError:
                pass

    on_progress(100)
    return (str(out_mp4_path), exported_subs)


async def synthesize_video_with_subtitles(
    task_id: str,
    title: str,
    video_path: str,
    cues: List[Dict[str, Any]],
    style: Dict[str, Any],
    export_options: Dict[str, Any],
    async_progress_cb: Callable[[int], Any],
    custom_export_dir: str = "",
) -> Tuple[str, List[str]]:
    loop = asyncio.get_running_loop()

    def sync_cb(pct: int) -> None:
        asyncio.run_coroutine_threadsafe(async_progress_cb(pct), loop)

    return await asyncio.to_thread(
        _burn_video_sync,
        task_id,
        title,
        video_path,
        cues,
        style,
        export_options,
        custom_export_dir,
        sync_cb,
    )
