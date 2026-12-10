"""离线验证画面筛选、时间戳及抽帧失败的回归路径。"""

import shutil
import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from visual_report import allowed_media, capture, distinct_thumbnail, frame_at


class VideoVisualReportTest(unittest.TestCase):
    def test_only_platform_https_cdn_is_allowed(self):
        self.assertTrue(allowed_media("https://cdn.bilivideo.com/video.mp4"))
        for url in ("http://cdn.bilivideo.com/video.mp4", "https://cdn.bilivideo.com.evil.test/a",
                    "https://cdn.bilivideo.com:8443/a", "https://name@cdn.bilivideo.com/a"):
            self.assertFalse(allowed_media(url))

    def test_blank_and_duplicate_frames_are_filtered(self):
        thumbnail = bytes([20] * 288 + [220] * 288)
        self.assertFalse(distinct_thumbnail(bytes(576), []))
        self.assertTrue(distinct_thumbnail(thumbnail, []))
        self.assertFalse(distinct_thumbnail(thumbnail, [thumbnail]))
        self.assertTrue(distinct_thumbnail(thumbnail[::-1], [thumbnail]))

    def test_replacement_frame_exposes_its_actual_time(self):
        first = bytes([20] * 288 + [220] * 288)
        with (TemporaryDirectory() as temporary, patch("visual_report.download_video", return_value=30),
              patch("visual_report.frame_at", side_effect=[(2000, first), (10000, first), (12040, first[::-1])])):
            result = capture(Path(temporary), "unused", [{"second": 2}, {"second": 10}])
        self.assertEqual(result, {"frames": [{"candidate": 0, "millis": 2000}, {"candidate": 1, "millis": 12040}]})

    def test_four_frame_limit_keeps_the_end_of_a_long_report(self):
        with (TemporaryDirectory() as temporary, patch("visual_report.download_video", return_value=80),
              patch("visual_report.distinct_thumbnail", return_value=True),
              patch("visual_report.frame_at", side_effect=lambda _video, second, _image: (second * 1000, b"fixture"))):
            report = capture(Path(temporary), "unused", [{"second": second} for second in range(0, 80, 10)])
        self.assertEqual([frame["millis"] for frame in report["frames"]], [0, 20000, 40000, 70000])

    @unittest.skipUnless(shutil.which("ffmpeg"), "本机尚未提供 FFmpeg")
    def test_ffmpeg_preserves_source_pts_after_seek(self):
        with TemporaryDirectory() as temporary:
            folder = Path(temporary)
            source = folder / "sample.mp4"
            subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
                            "testsrc2=duration=5:size=320x180:rate=25", "-c:v", "mpeg4",
                            "-threads", "1", str(source)], check=True, timeout=15)
            observed, thumbnail = frame_at(source, 3, folder / "source.jpg")
            self.assertEqual(observed, 3000)
            self.assertEqual(len(thumbnail), 576)
