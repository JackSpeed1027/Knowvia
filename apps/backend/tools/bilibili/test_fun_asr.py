"""使用供应商协议夹具验证快转、时间戳与重试路径，无外部请求。"""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import fun_asr
from video_job import SourceError

TASK = "f86ec806-4d73-485f-a24f-1234567890ab"
SOURCE = "https://www.bilibili.com/video/BV1QUCCBDEAC/?p=2"
RESULT = "https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/result?Signature=fixture"
MEDIA = {"requestUrl": SOURCE, "sourceUrl": SOURCE, "duration": 123.2}
PAYLOAD = {"transcripts": [{"channel_id": 0, "content_duration_in_milliseconds": 2400,
                            "sentences": [{"begin_time": 75230, "end_time": 77000, "text": "原始  时间戳"}]}]}


@patch.dict("os.environ", {"KNOWVIA_FUN_ASR_KEY": "fixture", "KNOWVIA_FUN_ASR_WORKSPACE": "llm-test"})
class FunAsrTest(unittest.TestCase):
    def test_submits_private_url_and_returns_actual_seconds(self):
        with (TemporaryDirectory() as path, patch("fun_asr.upload_audio", return_value="oss://fixture/audio") as upload,
              patch("fun_asr.save_state") as persist, patch("fun_asr.time.sleep"),
              patch("fun_asr.request", side_effect=[
                  {"output": {"task_id": TASK}},
                  {"output": {"task_status": "PENDING"}},
                  {"output": {"task_status": "RUNNING"}},
                  {"output": {"task_status": "SUCCEEDED",
                              "results": [{"subtask_status": "SUCCEEDED", "transcription_url": RESULT}]}},
                  PAYLOAD,
              ]) as request):
            folder = Path(path)
            self.assertEqual(fun_asr.transcribe_cloud(folder, MEDIA, folder / "audio.m4a", "m4a"),
                             ([{"second": 75, "text": "原始 时间戳"}], 2400))
            upload.assert_called_once()
            self.assertEqual([call.args[2] for call in persist.call_args_list], ["submitting", "accepted"])
            _, headers, body = request.call_args_list[0].args
            self.assertEqual(headers["X-DashScope-OssResourceResolve"], "enable")
            self.assertEqual(json.loads(body)["input"]["file_urls"], ["oss://fixture/audio"])
            self.assertEqual(request.call_args_list[-1].args, (RESULT,))

    def test_resuming_a_task_does_not_upload_or_submit_again(self):
        with (TemporaryDirectory() as path, patch("fun_asr.upload_audio") as upload,
              patch("fun_asr.request", side_effect=[{"output": {"task_status": "SUCCEEDED",
                  "results": [{"subtask_status": "SUCCEEDED", "transcription_url": RESULT}]}}, PAYLOAD]) as request):
            folder = Path(path)
            (folder / "resume.json").write_text(json.dumps({"cloudState": "accepted", "task": TASK, "media": MEDIA}))
            saved = fun_asr.read_state(folder, SOURCE)
            fun_asr.transcribe_cloud(folder, MEDIA, task=saved["task"])
            upload.assert_not_called()
            self.assertTrue(request.call_args_list[0].args[0].endswith("/tasks/" + TASK))

    def test_lost_submit_response_requires_fallback(self):
        with (TemporaryDirectory() as path, patch("fun_asr.upload_audio", return_value="oss://fixture/audio"),
              patch("fun_asr.save_state") as persist, patch("fun_asr.request", side_effect=SourceError("video_cloud_network"))):
            folder = Path(path)
            with self.assertRaisesRegex(SourceError, "video_cloud_submission_unknown"):
                fun_asr.transcribe_cloud(folder, MEDIA, folder / "audio.m4a", "m4a")
            persist.assert_called_once_with(folder, MEDIA, "submitting")
            (folder / "resume.json").write_text(json.dumps({"cloudState": "submitting", "media": MEDIA}))
            with self.assertRaisesRegex(SourceError, "video_cloud_submission_unknown"):
                fun_asr.read_state(folder, SOURCE)

    def test_maps_provider_errors_and_refuses_untrusted_oss_urls(self):
        self.assertEqual(fun_asr.provider_error(400, "Arrearage"), "video_cloud_balance")
        self.assertEqual(fun_asr.provider_error(429, ""), "video_cloud_limited")
        self.assertEqual(fun_asr.provider_error(403, ""), "video_cloud_auth")
        with self.assertRaisesRegex(SourceError, "video_cloud_result_invalid"):
            fun_asr.oss_url("https://oss-cn-beijing.aliyuncs.com.example.test/result")
        with self.assertRaisesRegex(SourceError, "video_cloud_result_invalid"):
            fun_asr.normalize_result(PAYLOAD, 60)
