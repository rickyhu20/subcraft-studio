import asyncio
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse
from db.database import DOWNLOADS_DIR
from services.subtitle_parser import find_binary, parse_subtitle_file


def _detect_platform_name(url: str) -> str:
    host = (urlparse(url).netloc or "").lower()
    if "youtube.com" in host or "youtu.be" in host:
        return "YouTube"
    if "bilibili.com" in host or "b23.tv" in host:
        return "Bilibili (B站)"
    if "tiktok.com" in host:
        return "TikTok"
    if "douyin.com" in host:
        return "抖音"
    if "twitter.com" in host or "x.com" in host:
        return "X (Twitter)"
    if "vimeo.com" in host:
        return "Vimeo"
    if "xiaohongshu.com" in host or "xhslink.com" in host:
        return "小红书"
    if "instagram.com" in host:
        return "Instagram"
    if "ted.com" in host:
        return "TED"
    if "twitch.tv" in host:
        return "Twitch"
    return "在线视频平台"


def _normalize_online_video_url(url: str) -> str:
    """
    Clean private playlist query params on YouTube watch URLs while preserving
    multi-platform URLs (Bilibili, Vimeo, X/Twitter, TikTok, direct MP4/M3U8, etc.).
    """
    try:
        parsed = urlparse(url.strip())
        host = parsed.netloc.lower()
        if "youtube.com" in host and parsed.path == "/watch":
            qs = parse_qs(parsed.query)
            if "v" in qs and qs["v"]:
                clean_q = {"v": qs["v"][0]}
                if "t" in qs and qs["t"]:
                    clean_q["t"] = qs["t"][0]
                return urlunparse(parsed._replace(query=urlencode(clean_q)))
    except Exception:
        pass
    return url.strip()


def _subtitle_lang_patterns(source_lang: str) -> List[str]:
    if not source_lang or source_lang == "auto":
        # Do not force English when auto-detecting; let Whisper detect true spoken language if no exact match
        return []
    base = source_lang.split("-")[0].lower()
    if base == "zh":
        return ["zh-CN", "zh-Hans", "zh-TW", "zh-Hant", "zh", "zh.*"]
    return [source_lang, base, f"{base}-*", f"{base}.*"]


def _build_ydl_opts(
    out_dir: Path,
    ffmpeg_bin: Optional[str],
    node_bin: Optional[str],
    use_cookies_browser: str,
    source_lang: str,
    progress_hook: Callable[[Dict[str, Any]], None],
) -> Dict[str, Any]:
    sub_langs = _subtitle_lang_patterns(source_lang)
    opts: Dict[str, Any] = {
        "format": (
            "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/"
            "bestvideo[height<=1080]+bestaudio/"
            "best[height<=1080]/"
            "bestvideo+bestaudio/best"
        ),
        "merge_output_format": "mp4",
        "outtmpl": str(out_dir / "source.%(ext)s"),
        "writesubtitles": bool(sub_langs),
        "writeautomaticsub": False,
        "subtitleslangs": sub_langs,
        "subtitlesformat": "srt/vtt/best",
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "http_headers": {
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            )
        },
        "progress_hooks": [progress_hook],
    }
    if ffmpeg_bin:
        opts["ffmpeg_location"] = str(Path(ffmpeg_bin).parent)
    if node_bin:
        opts["js_runtimes"] = {"node": {"path": node_bin}}
    if use_cookies_browser:
        opts["cookiesfrombrowser"] = (use_cookies_browser,)
    return opts


def _download_sync(
    url: str,
    task_id: str,
    cookies_browser: str,
    source_lang: str,
    on_progress: Callable[[int], None],
) -> Tuple[str, str, Optional[List[Dict[str, Any]]]]:
    """
    Download video from 1,800+ platforms supported by yt-dlp (YouTube, Bilibili, X/Twitter,
    TikTok, Vimeo, TED, Twitch, Instagram, direct MP4/M3U8 links, etc.).
    """
    import yt_dlp

    clean_url = _normalize_online_video_url(url)
    platform_name = _detect_platform_name(clean_url)
    out_dir = DOWNLOADS_DIR / task_id
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = find_binary("ffmpeg")
    node_bin = find_binary("node")

    def progress_hook(d: Dict[str, Any]) -> None:
        if d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            downloaded = d.get("downloaded_bytes") or 0
            if total > 0:
                pct = int(min(98, max(2, round(downloaded * 100 / total))))
                on_progress(pct)
        elif d.get("status") == "finished":
            on_progress(99)

    browser_choice = (cookies_browser or "").strip()
    attempts = [""]
    if browser_choice:
        attempts.append(browser_choice)

    last_exc: Optional[Exception] = None
    title = f"Online_Video_{task_id[:6]}"
    extracted_info: Optional[Dict[str, Any]] = None
    winning_cookie_src = ""

    for idx, cookie_src in enumerate(attempts):
        try:
            ydl_opts = _build_ydl_opts(
                out_dir, ffmpeg_bin, node_bin, cookie_src, source_lang, progress_hook
            )
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(clean_url, download=True)
                extracted_info = info if isinstance(info, dict) else None
                winning_cookie_src = cookie_src
                if info and info.get("title"):
                    title = info["title"]
            last_exc = None
            break
        except Exception as exc:
            msg = str(exc)
            if "subtitles" in msg.lower() or "timedtext" in msg.lower():
                try:
                    ydl_opts_nosub = _build_ydl_opts(
                        out_dir, ffmpeg_bin, node_bin, cookie_src, source_lang, progress_hook
                    )
                    ydl_opts_nosub["writesubtitles"] = False
                    with yt_dlp.YoutubeDL(ydl_opts_nosub) as ydl:
                        info = ydl.extract_info(clean_url, download=True)
                        extracted_info = info if isinstance(info, dict) else None
                        winning_cookie_src = cookie_src
                        if info and info.get("title"):
                            title = info["title"]
                    last_exc = None
                    break
                except Exception as exc2:
                    last_exc = exc2
            else:
                last_exc = exc

            if idx + 1 < len(attempts):
                continue

    if last_exc is not None:
        msg = str(last_exc)
        if "Sign in" in msg or "login" in msg.lower() or "HTTP Error 403" in msg or "cookies" in msg.lower():
            raise RuntimeError(
                f"该 {platform_name} 视频需要登录验证或受访问限制。请在左下角「系统设置 → 模型与引擎」中选择已登录该平台的浏览器 Cookies（如 Chrome / Safari），或将视频下载到本地后直接拖入上传。"
            ) from last_exc
        raise RuntimeError(f"{platform_name} 视频拉取失败：{msg}") from last_exc

    # When source_lang is auto, automatically pull official human subtitles if the video's
    # original language metadata matches or if the creator uploaded a single official subtitle track.
    if (not source_lang or source_lang == "auto") and extracted_info:
        sub_dict = extracted_info.get("subtitles") or {}
        human_keys = [
            k for k in sub_dict.keys()
            if k.lower() not in ("live_chat", "danmaku") and not k.lower().startswith("live")
        ]
        chosen_key: Optional[str] = None
        vid_lang = (extracted_info.get("language") or "").strip().lower()
        if vid_lang and human_keys:
            vid_base = vid_lang.split("-")[0].split("_")[0]
            chosen_key = next(
                (k for k in human_keys if k.lower() == vid_lang or k.lower().split("-")[0].split("_")[0] == vid_base),
                None,
            )
        elif len(human_keys) == 1:
            chosen_key = human_keys[0]

        if chosen_key:
            try:
                sub_only_opts = _build_ydl_opts(
                    out_dir, ffmpeg_bin, node_bin, winning_cookie_src, chosen_key, lambda _: None
                )
                sub_only_opts["skip_download"] = True
                sub_only_opts["writesubtitles"] = True
                sub_only_opts["subtitleslangs"] = [chosen_key]
                with yt_dlp.YoutubeDL(sub_only_opts) as ydl_sub:
                    ydl_sub.download([clean_url])
            except Exception:
                pass

    video_candidates = [
        p
        for p in out_dir.iterdir()
        if p.is_file() and p.suffix.lower() in (".mp4", ".mkv", ".webm", ".mov", ".flv", ".m4v")
    ]
    if not video_candidates:
        raise RuntimeError("视频下载后未找到有效媒体文件，请检查该在线链接是否包含可公开播放的视频。")
    video_file = sorted(video_candidates, key=lambda x: x.stat().st_size, reverse=True)[0]

    sub_candidates = [
        p for p in out_dir.iterdir() if p.is_file() and p.suffix.lower() in (".srt", ".vtt")
    ]
    parsed_cues = None
    if sub_candidates:
        cues = parse_subtitle_file(sub_candidates[0])
        if len(cues) >= 2:
            parsed_cues = cues

    on_progress(100)
    return (title, str(video_file), parsed_cues)


async def download_online_video(
    url: str,
    task_id: str,
    cookies_browser: str,
    source_lang: str,
    async_progress_cb: Callable[[int], Any],
) -> Tuple[str, str, Optional[List[Dict[str, Any]]]]:
    loop = asyncio.get_running_loop()

    def sync_cb(pct: int) -> None:
        asyncio.run_coroutine_threadsafe(async_progress_cb(pct), loop)

    return await asyncio.to_thread(
        _download_sync, url, task_id, cookies_browser, source_lang, sync_cb
    )
