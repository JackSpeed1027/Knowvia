"""仅处理规范 B 站视频链接，输出元信息、字幕或带时间戳的转写。"""

import json
import hashlib
import math
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, build_opener
from video_job import NoRedirect, SourceError, phase, publish_checkpoint

MAX_SECONDS = 3600
CHUNK_SECONDS = 120
MAX_CAPTION_BYTES = 2 * 1024 * 1024
VIDEO_PATH = re.compile(r"/video/(BV[A-Za-z0-9]{10}|av[0-9]{1,20})/?")
SHORT_PATH = re.compile(r"/[A-Za-z0-9]{1,24}/?")


def normalize_video(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.username or parts.password or parts.port not in (None, 443):
        raise SourceError("video_source_invalid")
    if parts.hostname == "b23.tv" and SHORT_PATH.fullmatch(parts.path):
        # 只展开一次平台短链，随后重新校验目标；禁止通用提取器跟随任意 URL。
        from urllib.error import HTTPError
        opener = build_opener(NoRedirect())
        try:
            with opener.open(Request("https://b23.tv" + parts.path), timeout=12):
                raise SourceError("video_short_unresolved")
        except HTTPError as error:
            location = error.headers.get("Location")
            if error.code not in (301, 302, 303, 307, 308) or not location:
                raise SourceError("video_short_unresolved") from error
            parts = urlsplit(location)
    match = VIDEO_PATH.fullmatch(parts.path)
    if (parts.scheme != "https" or parts.hostname not in ("www.bilibili.com", "m.bilibili.com", "bilibili.com")
            or parts.username or parts.password or parts.port not in (None, 443) or not match):
        raise SourceError("video_source_invalid")
    part = parse_qs(parts.query).get("p", ["1"])[0]
    if not re.fullmatch(r"[1-9][0-9]{0,3}", part):
        raise SourceError("video_source_invalid")
    return f"https://www.bilibili.com/video/{match[1]}/?p={part}", int(part)


def caption_segments(info):
    # B 站正文字幕可能走专用 CDN；弹幕及其他轨道不进入转录。
    allowed = ("bilibili.com", "bilivideo.com", "bilivideo.cn", "hdslb.com")
    for tracks in (info.get("subtitles") or {}, info.get("automatic_captions") or {}):
        for language, entries in sorted(tracks.items(), key=lambda item: not item[0].startswith(("zh", "ai-zh"))):
            if language == "danmaku":
                continue
            for entry in entries:
                if entry.get("ext") not in ("json", "json3", "srt", "vtt"):
                    continue
                data = entry.get("data")
                if data is None:
                    target = entry.get("url", "")
                    parsed = urlsplit(target)
                    host = parsed.hostname or ""
                    if (parsed.scheme != "https" or parsed.username or parsed.password
                            or parsed.port not in (None, 443)
                            or not any(host == suffix or host.endswith("." + suffix) for suffix in allowed)):
                        continue
                    try:
                        with build_opener(NoRedirect()).open(target, timeout=8) as response:
                            data = response.read(MAX_CAPTION_BYTES + 1).decode("utf-8-sig")
                    except (OSError, UnicodeError):
                        continue
                if not isinstance(data, str) or len(data) > MAX_CAPTION_BYTES:
                    continue
                try:
                    if entry["ext"] in ("json", "json3"):
                        rows = json.loads(data).get("body", [])
                        spans = [(float(row["from"]), float(row["to"]), str(row["content"])) for row in rows]
                    else:
                        spans = parse_timed_text(data)
                    # 极短或不完整的轨道交给音频回退，避免把局部字幕当作整片摘要。
                    duration = info.get("duration") or 0
                    spans = [(start, end, text) for start, end, text in spans
                             if 0 <= start < end <= duration + 2 and text.strip()]
                    if (spans and min(start for start, _, _ in spans) <= min(30, duration * 0.1)
                            and max(end for _, end, _ in spans) >= duration * 0.9):
                        return spans
                except (ValueError, TypeError, KeyError, AttributeError):
                    continue
    return []


def parse_timed_text(data):
    def seconds(value):
        result = 0
        for piece in value.replace(",", ".").split(":"):
            result = result * 60 + float(piece)
        return result

    spans = []
    for block in re.split(r"\n\s*\n", data.replace("\r", "")):
        match = re.search(r"(?m)^([\d:.,]+)\s+-->\s+([\d:.,]+)[^\n]*\n(.+)", block, re.S)
        if match:
            text = re.sub(r"</?[^>]+>", "", match[3])
            spans.append((seconds(match[1]), seconds(match[2]), text))
    return spans


def read_checkpoint(path, fingerprint, total):
    """只有同一音轨字节、同一模型和切分方式的检查点才能继续。"""
    empty = {"fingerprint": fingerprint, "completed": 0, "total": total, "segments": []}
    if not path.is_file():
        return empty
    try:
        old = json.loads(path.read_text(encoding="utf-8"))
        completed = old.get("completed")
        if (old.get("fingerprint") == fingerprint and old.get("total") == total
                and type(completed) is int and 0 <= completed <= total
                and (completed == total or completed % CHUNK_SECONDS == 0)
                and isinstance(old.get("segments"), list)):
            return old
    except (ValueError, AttributeError, OSError):
        pass
    return empty


def media_digest(audio):
    with audio.open("rb") as media:
        return hashlib.file_digest(media, "sha256").hexdigest()


def transcribe_audio(audio, folder, model_name, duration, metadata=None, digest=None):
    import numpy as np
    from faster_whisper import WhisperModel
    from faster_whisper.version import __version__

    digest = digest or media_digest(audio)
    # 指纹变化就重新转写。字节相同也需要相同模型版本与处理参数。
    fingerprint = f"{digest}:{model_name}:{__version__}:cpu-int8-vad:{CHUNK_SECONDS}:v1"
    total = math.ceil(duration)
    checkpoint = read_checkpoint(folder / "resume.json", fingerprint, total)
    if metadata is not None:
        checkpoint["media"] = metadata
    publish_checkpoint(folder, checkpoint)
    if checkpoint["completed"] == total:
        return checkpoint["segments"]
    try:
        model = WhisperModel(model_name, device="cpu", compute_type="int8", local_files_only=True)
    except (OSError, ValueError, RuntimeError) as error:
        raise SourceError("video_model_unavailable") from error
    for offset in range(checkpoint["completed"], total, CHUNK_SECONDS):
        length = min(CHUNK_SECONDS, duration - offset)
        # 对输入文件定位，每次最多解码两分钟，避免长视频导致内存随时长增长。
        pcm = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", str(offset), "-i", str(audio), "-t", str(length), "-vn",
             "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"],
            check=True, capture_output=True, timeout=90,
        ).stdout
        if len(pcm) / 64000 < length - 2 or not pcm:
            raise SourceError("video_audio_incomplete")
        segments, _ = model.transcribe(np.frombuffer(pcm, dtype="<f4"), vad_filter=True)
        checkpoint["segments"].extend(
            {"second": offset + int(item.start), "text": " ".join(item.text.split())}
            for item in segments if item.text.strip() and 0 <= item.start < length
        )
        checkpoint["completed"] = min(offset + CHUNK_SECONDS, total)
        publish_checkpoint(folder, checkpoint)
    return checkpoint["segments"]


def resume_audio(cache, request_url, folder, model_name):
    """同一资料的本机临时缓存可直接继续，平台短暂不可用时也不必再下载。"""
    if cache is None or not cache.is_file() or cache.stat().st_mtime < time.time() - 86400:
        return None
    try:
        saved = json.loads((folder / "resume.json").read_text(encoding="utf-8"))
        media = saved["media"]
        fingerprint = saved["fingerprint"]
        if media["requestUrl"] != request_url or not 0 < media["duration"] <= MAX_SECONDS:
            return None
        digest = media_digest(cache)
        if not fingerprint.startswith(digest + ":"):
            return None
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None
    phase(folder, "video_transcribing")
    rows = transcribe_audio(cache, folder, model_name, media["duration"], media, digest)
    return video_result(media, rows, "video_asr")


def video_result(media, rows, source):
    if not rows:
        raise SourceError("video_no_speech")
    return {key: media[key] for key in ("title", "author", "description", "sourceUrl")} | {
        "source": source, "segments": rows,
    }


def transcribe(url, folder, model_name, cache=None, mode="local", quoted_seconds=0):
    import yt_dlp

    if mode == "cloud":
        from fun_asr import read_state, transcribe_cloud
        # 云端任务已经受理时只查原任务，不再次下载或提交。
        if saved := read_state(folder, url):
            rows, usage = transcribe_cloud(folder, saved["media"], task=saved["task"])
            return video_result(saved["media"], rows, "video_cloud_asr") | {"usageMs": usage}
    if mode == "local":
        if reused := resume_audio(cache, url, folder, model_name):
            return reused
    request_url = url
    url, part = normalize_video(url)
    options = {
        "noplaylist": True, "quiet": True, "no_warnings": True, "noprogress": True, "cachedir": False,
        "socket_timeout": 12, "retries": 0, "extractor_retries": 0, "allowed_extractors": ["BiliBili"],
        "format": "bestaudio[protocol=https]",
        "outtmpl": str(folder / "audio.%(ext)s"), "max_filesize": 100 * 1024 * 1024,
    }
    with yt_dlp.YoutubeDL(options) as client:
        try:
            info = client.extract_info(url, download=False)
        except yt_dlp.utils.DownloadError as error:
            message = str(error).lower()
            if "412" in message or "429" in message or "rate limit" in message:
                raise SourceError("video_source_limited") from error
            if "timed out" in message or "timeout" in message:
                raise SourceError("video_source_timeout") from error
            raise SourceError("video_audio_unavailable") from error
        if info.get("extractor_key") != "BiliBili" or not info.get("duration"):
            raise SourceError("video_audio_unavailable")
        source_id = str(info.get("id", "")).split("_", 1)[0]
        if re.fullmatch(r"BV[A-Za-z0-9]{10}", source_id) is None:
            raise SourceError("video_source_invalid")
        original = f"https://www.bilibili.com/video/{source_id}/?p={part}"
        if info["duration"] > MAX_SECONDS:
            raise SourceError("video_duration_limit")
        media = {"title": (info.get("title") or "")[:300], "author": (info.get("uploader") or "")[:300],
                 "description": (info.get("description") or "")[:600], "sourceUrl": original,
                 "duration": info["duration"], "requestUrl": request_url}
        spans = caption_segments(info)
        source = "video_subtitle"
        rows = [{"second": int(start), "text": " ".join(text.split())} for start, _, text in spans if text.strip()]
        if not spans:
            if info.get("availability") in ("premium_only", "subscriber_only", "needs_auth", "private"):
                raise SourceError("video_audio_unavailable")
            audio_url = urlsplit(info.get("url") or "")
            audio_host = audio_url.hostname or ""
            if (audio_url.scheme != "https" or audio_url.username or audio_url.password
                    or audio_url.port not in (None, 443)
                    or not audio_host.endswith((".bilivideo.com", ".bilivideo.cn"))):
                raise SourceError("video_audio_unavailable")
            duration = math.ceil(info["duration"])
            if mode == "probe" or (mode == "cloud" and duration != quoted_seconds):
                # 分 P 时长变更时重新报价，用户再次确认后才上传音轨。
                return {key: media[key] for key in ("title", "author", "description", "sourceUrl")} | {
                    "source": "video_choice", "duration": duration,
                }
            phase(folder, "video_audio")
            try:
                client.process_info(info)
            except yt_dlp.utils.DownloadError as error:
                raise SourceError("video_audio_unavailable") from error
            audio = Path(client.prepare_filename(info))
            if not audio.is_file():
                raise SourceError("video_audio_unavailable")
            if mode == "cloud":
                extension = audio.suffix.removeprefix(".").lower()
                if not re.fullmatch(r"[a-z0-9]{1,8}", extension):
                    raise SourceError("video_cloud_result_invalid")
                rows, usage = transcribe_cloud(folder, media, audio=audio, extension=extension)
                return video_result(media, rows, "video_cloud_asr") | {"usageMs": usage}
            if cache is not None:
                pending = cache.with_suffix(f".audio.{folder.name}.part")
                shutil.copyfile(audio, pending)
                pending.replace(cache)
            phase(folder, "video_transcribing")
            rows = transcribe_audio(audio, folder, model_name, info["duration"], media)
            source = "video_asr"
    return video_result(media, rows, source)


if __name__ == "__main__":
    output = Path(sys.argv[2])
    try:
        result = transcribe(sys.argv[1], output, sys.argv[3], Path(sys.argv[4]) if len(sys.argv) > 4 else None,
                            sys.argv[5] if len(sys.argv) > 5 else "local", int(sys.argv[6]) if len(sys.argv) > 6 else 0)
    except SourceError as failure:
        result = {"error": str(failure)}
    except (ImportError, FileNotFoundError):
        result = {"error": "video_tools_unavailable"}
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
        result = {"error": "video_processing_failed"}
    (output / "result.json").write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
