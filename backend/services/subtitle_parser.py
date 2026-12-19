import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Tuple


def get_augmented_env() -> Dict[str, str]:
    env = os.environ.copy()
    extra_paths = ["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin"]
    current = env.get("PATH", "")
    env["PATH"] = ":".join(extra_paths + [current])
    return env


def find_binary(name: str) -> str | None:
    env = get_augmented_env()
    return shutil.which(name, path=env["PATH"])


def probe_video_metadata(video_path: str) -> Tuple[float, int, int]:
    """Return (duration_sec, width, height) via ffprobe."""
    ffprobe_bin = find_binary("ffprobe")
    if not ffprobe_bin or not Path(video_path).exists():
        return (0.0, 1920, 1080)
    try:
        cmd = [
            ffprobe_bin,
            "-v",
            "quiet",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(video_path),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=20, env=get_augmented_env())
        if res.returncode != 0:
            return (0.0, 1920, 1080)
        info = json.loads(res.stdout)
        duration = float(info.get("format", {}).get("duration", 0.0) or 0.0)
        width, height = 1920, 1080
        for s in info.get("streams", []):
            if s.get("codec_type") == "video":
                width = int(s.get("width") or 1920)
                height = int(s.get("height") or 1080)
                if duration <= 0 and s.get("duration"):
                    duration = float(s["duration"])
                break
        return (round(duration, 2), width, height)
    except Exception:
        return (0.0, 1920, 1080)


def _ts_to_ms(ts: str) -> int:
    ts = ts.strip().replace(",", ".")
    parts = ts.split(":")
    if len(parts) == 3:
        h, m, s = int(parts[0]), int(parts[1]), float(parts[2])
    elif len(parts) == 2:
        h, m, s = 0, int(parts[0]), float(parts[1])
    else:
        return 0
    return int(round((h * 3600 + m * 60 + s) * 1000))


def clean_subtitle_line(text: str) -> str:
    # Strip VTT/HTML tags like <c>, <i>, <00:01:02.000>
    text = re.sub(r"<[^>]+>", "", text)
    # Strip ASS override tags {\an8}
    text = re.sub(r"\{\\[^}]+\}", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def parse_subtitle_content(content: str) -> List[Dict[str, Any]]:
    """Parse SRT or WebVTT text into normalized SubtitleCue dicts."""
    content = content.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    # Remove WEBVTT header if present
    content = re.sub(r"^WEBVTT[^\n]*\n+", "", content, flags=re.IGNORECASE)

    blocks = re.split(r"\n\s*\n", content.strip())
    cues: List[Dict[str, Any]] = []
    time_pattern = re.compile(
        r"((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{1,3})"
    )

    for block in blocks:
        lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
        if not lines:
            continue
        time_line_idx = -1
        match = None
        for idx, ln in enumerate(lines):
            m = time_pattern.search(ln)
            if m:
                time_line_idx = idx
                match = m
                break
        if match is None or time_line_idx == -1:
            continue

        start_ms = _ts_to_ms(match.group(1))
        end_ms = _ts_to_ms(match.group(2))
        if end_ms <= start_ms:
            end_ms = start_ms + 1200

        text_lines = [clean_subtitle_line(ln) for ln in lines[time_line_idx + 1 :]]
        text_lines = [ln for ln in text_lines if ln]
        if not text_lines:
            continue

        joined = " ".join(text_lines)
        # Deduplicate rolling YouTube VTT overlapping duplicate lines
        if cues and cues[-1]["source_text"] == joined and abs(cues[-1]["end_ms"] - start_ms) < 200:
            cues[-1]["end_ms"] = end_ms
            continue

        cues.append(
            {
                "index": len(cues) + 1,
                "start_ms": start_ms,
                "end_ms": end_ms,
                "source_text": joined,
                "target_text": "",
            }
        )

    return cues


def parse_subtitle_file(path: str | Path) -> List[Dict[str, Any]]:
    p = Path(path)
    raw = p.read_bytes()
    for enc in ("utf-8-sig", "utf-8", "gb18030", "latin-1"):
        try:
            text = raw.decode(enc)
            return parse_subtitle_content(text)
        except UnicodeDecodeError:
            continue
    return []
