"""从已确认分 P 提取少量可辨识画面。临时视频和候选截图由调用进程回收。"""

import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import ProxyHandler, Request, build_opener

from transcribe import normalize_video
from video_job import NoRedirect, SourceError

MAX_VIDEO_BYTES = 192 * 1024 * 1024
MAX_FRAME_BYTES = 300 * 1024
CANONICAL = re.compile(r"https://www\.bilibili\.com/video/(BV[A-Za-z0-9]{10})/\?p=[1-9][0-9]{0,3}")


def allowed_media(url):
    """只接收平台的 HTTPS 视频 CDN，拒绝跳转和用户指定的取源地址。"""
    if not isinstance(url, str):
        return False
    target = urlsplit(url)
    return (target.scheme == "https" and not target.username and not target.password
            and target.port in (None, 443)
            and (target.hostname or "").endswith((".bilivideo.com", ".bilivideo.cn")))


def download_video(source, output):
    import yt_dlp

    expected = CANONICAL.fullmatch(source)
    if expected is None or normalize_video(source)[0] != source:
        raise SourceError("visual_source_unavailable")
    options = {"quiet": True, "cachedir": False, "noplaylist": True, "allowed_extractors": ["BiliBili"],
               "socket_timeout": 10, "retries": 0, "extractor_retries": 0}
    try:
        with yt_dlp.YoutubeDL(options) as client:
            info = client.extract_info(source, download=False)
    except yt_dlp.utils.DownloadError as error:
        raise SourceError("visual_source_unavailable") from error
    if (not info or info.get("extractor_key") != "BiliBili"
            or str(info.get("id", "")).split("_", 1)[0] != expected[1]
            or not 0 < (info.get("duration") or 0) <= 3600
            or info.get("availability") in ("premium_only", "subscriber_only", "needs_auth", "private")):
        raise SourceError("visual_source_unavailable")
    formats = [item for item in info.get("formats", []) if item.get("ext") == "mp4"
               and (item.get("vcodec") or "").startswith("avc")
               and item.get("acodec") == "none" and item.get("height") in range(240, 1081)
               and allowed_media(item.get("url"))]
    # 优先可读且适合本机暂存的轨道；大文件时尝试下一档清晰度。
    formats.sort(key=lambda item: (min(item["height"], 720), -(item.get("tbr") or 0)), reverse=True)
    opener = build_opener(ProxyHandler({}), NoRedirect())
    oversized = False
    for choice in formats[:6]:
        if (choice.get("filesize") or choice.get("filesize_approx") or 0) > MAX_VIDEO_BYTES:
            oversized = True
            continue
        try:
            request = Request(choice["url"], headers={"Referer": source, "User-Agent": "Mozilla/5.0"})
            with opener.open(request, timeout=12) as response:
                if response.status != 200:
                    continue
                if int(response.headers.get("Content-Length", "0")) > MAX_VIDEO_BYTES:
                    oversized = True
                    continue
                with output.open("wb") as stream:
                    remaining = MAX_VIDEO_BYTES
                    while block := response.read(min(remaining + 1, 256 * 1024)):
                        remaining -= len(block)
                        if remaining < 0:
                            raise SourceError("visual_media_limit")
                        stream.write(block)
                if output.stat().st_size > 0:
                    return info["duration"]
        except OSError:
            continue
    raise SourceError("visual_media_limit" if oversized else "visual_source_unavailable")


def frame_at(video, target, output):
    command = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "info", "-protocol_whitelist", "file,pipe",
               "-ss", str(target), "-copyts", "-i", str(video), "-map", "0:v:0",
               "-vf", "scale=960:540:force_original_aspect_ratio=decrease,showinfo",
               "-frames:v", "1", "-an", "-threads", "1", "-q:v", "3", "-y", str(output)]
    result = subprocess.run(command, capture_output=True, timeout=15)
    # showinfo 的第一帧是实际写出的截图，时间戳来自保留的源 PTS。
    match = re.search(rb"\bn:\s*0\s+pts:\s*\S+\s+pts_time:([\d.]+)", result.stderr)
    if result.returncode or not match or not output.is_file() or output.stat().st_size > MAX_FRAME_BYTES:
        return None
    observed = round(float(match[1]) * 1000)
    if not target * 1000 - 80 <= observed <= (target + 1) * 1000:
        return None
    luminance = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe",
                                "-i", str(output), "-vf", "scale=32:18,format=gray",
                                "-frames:v", "1", "-f", "rawvideo", "pipe:1"], capture_output=True, timeout=5)
    return (observed, luminance.stdout) if luminance.returncode == 0 and len(luminance.stdout) == 576 else None


def distinct_thumbnail(current, previous):
    # 灰度缩略图仅用于排除低对比画面和静态重复，不据此推断命令、图表或文字。
    if sorted(current)[-29] - sorted(current)[28] < 18:
        return False
    return all(sum(abs(a - b) for a, b in zip(current, older)) / len(current) >= 9 for older in previous)


def capture(folder, source, candidates):
    video = folder / "video.mp4"
    duration = download_video(source, video)
    previous = []
    frames = []
    for index, target in enumerate(candidates[:8]):
        for second in (target["second"], target["second"] + 2):
            if not 0 <= second < duration:
                continue
            image = folder / f"frame-{index}.jpg"
            result = frame_at(video, second, image)
            if result is None or not distinct_thumbnail(result[1], previous):
                continue
            previous.append(result[1])
            frames.append({"candidate": index, "millis": result[0]})
            break
    # 候选都有明显变化时仍覆盖首尾，避免四个名额全部用在长视频前半段。
    if len(frames) > 4:
        frames = [frames[index * (len(frames) - 1) // 3] for index in range(4)]
    return {"frames": frames}


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    config = json.loads((folder / "request.json").read_text(encoding="utf-8"))
    try:
        reply = capture(folder, config["source"], config["candidates"])
    except SourceError as failure:
        reply = {"error": str(failure)}
    except (FileNotFoundError, ImportError):
        reply = {"error": "visual_tools_unavailable"}
    except (OSError, ValueError, subprocess.SubprocessError):
        reply = {"error": "visual_capture_failed"}
    (folder / "result.json").write_text(json.dumps(reply), encoding="utf-8")
