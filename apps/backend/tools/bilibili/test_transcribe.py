"""视频链接约束和字幕降级的离线回归测试。"""

import unittest

from transcribe import SourceError, caption_segments, normalize_video, parse_timed_text


class VideoSourceTest(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
