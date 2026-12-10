"""视频链接约束和字幕降级的离线回归测试。"""

import unittest
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from transcribe import (SourceError, caption_segments, media_digest, normalize_video, parse_timed_text,
                        read_checkpoint, resume_audio, transcribe)


class VideoSourceTest(unittest.TestCase):
    def test_cached_audio_resumes_without_resolving_the_original_url(self):
        with TemporaryDirectory() as temporary:
            folder = Path(temporary)
            audio = folder / "cached.audio"
            audio.write_bytes(b"exact audio bytes")
            url = "https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2"
            media = {"requestUrl": url, "sourceUrl": url, "duration": 2367.5, "title": "分 P", "author": "", "description": ""}
            saved = {"fingerprint": media_digest(audio) + ":small", "media": media, "completed": 120, "total": 2368}
            (folder / "resume.json").write_text(json.dumps(saved), encoding="utf-8")
            with patch("transcribe.transcribe_audio", return_value=[{"second": 120, "text": "原始声音"}]) as engine:
                result = resume_audio(audio, url, folder, "small")
                self.assertEqual(result["segments"][0]["second"], 120)
                self.assertEqual(result["sourceUrl"], url)
                engine.assert_called_once()
            audio.write_bytes(b"changed media")
            self.assertIsNone(resume_audio(audio, url, folder, "small"))

    def test_only_resumes_matching_media_and_model(self):
        with TemporaryDirectory() as temporary:
            path = Path(temporary) / "checkpoint.json"
            valid = {"fingerprint": "media-A:small", "total": 2368, "completed": 120, "segments": []}
            path.write_text(json.dumps(valid), encoding="utf-8")
            self.assertEqual(read_checkpoint(path, "media-A:small", 2368), valid)
            self.assertEqual(read_checkpoint(path, "media-B:small", 2368)["completed"], 0)
            self.assertEqual(read_checkpoint(path, "media-A:medium", 2368)["completed"], 0)

    def test_preserves_part_and_removes_tracking_parameters(self):
        canonical, part = normalize_video("https://m.bilibili.com/video/BV1QUCCBDEAC/?p=2&share_id=ignored")
        self.assertEqual(canonical, "https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2")
        self.assertEqual(part, 2)

    def test_rejects_non_video_and_untrusted_host(self):
        for url in ("https://www.bilibili.com.evil.test/video/BV1QUCCBDEAC/",
                    "https://www.bilibili.com/opus/123", "https://www.bilibili.com:8443/video/BV1QUCCBDEAC/"):
            with self.subTest(url=url), self.assertRaises(SourceError):
                normalize_video(url)

    def test_parses_timed_text_without_markup(self):
        self.assertEqual(parse_timed_text("WEBVTT\n\n00:01.000 --> 00:03.250\n<b>第一句</b>"),
                         [(1.0, 3.25, "第一句")])

    def test_accepts_matching_subtitle_and_ignores_incomplete_track(self):
        caption = '{"body":[{"from":1,"to":7,"content":"开头"},{"from":8,"to":10,"content":"结尾"}]}'
        info = {"duration": 10, "subtitles": {"zh-CN": [{"ext": "json", "data": caption}]}}
        self.assertEqual(caption_segments(info), [(1.0, 7.0, "开头"), (8.0, 10.0, "结尾")])
        self.assertEqual(caption_segments({**info, "duration": 100}), [])

    def test_probe_prefers_subtitles_and_quotes_without_downloading_audio(self):
        with TemporaryDirectory() as path:
            folder = Path(path)
            url = "https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2"
            client = MagicMock()
            client.__enter__.return_value = client
            info = {"extractor_key": "BiliBili", "id": "BV1QUCCBDEAC", "duration": 10.1,
                    "url": "https://test.bilivideo.com/audio.m4a"}
            client.extract_info.return_value = info
            with patch.dict("sys.modules", {"yt_dlp": SimpleNamespace(YoutubeDL=lambda _: client)}):
                quote = transcribe(url, folder, "small", mode="probe")
                self.assertEqual((quote["source"], quote["duration"], quote["sourceUrl"]), ("video_choice", 11, url))
                info["subtitles"] = {"zh-CN": [{"ext": "json", "data":
                    '{"body":[{"from":0,"to":10,"content":"现有字幕"}]}'}]}
                self.assertEqual(transcribe(url, folder, "small", mode="probe")["source"], "video_subtitle")
            client.process_info.assert_not_called()


if __name__ == "__main__":
    unittest.main()
