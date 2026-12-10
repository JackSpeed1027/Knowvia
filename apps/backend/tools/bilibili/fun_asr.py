"""阿里云百炼 Fun-ASR 北京地域适配器，仅用于用户明确开启的云端内测。"""

import json
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, build_opener
from uuid import uuid4

from video_job import NoRedirect, SourceError, phase, publish_checkpoint

MODEL = "fun-asr"
MAX_AUDIO_BYTES = 100 * 1024 * 1024
MAX_JSON_BYTES = 8 * 1024 * 1024
TASK_ID = re.compile(r"[a-fA-F0-9-]{36}")


def provider_error(status, code):
    """优先识别供应商明确错误，只向上层传递稳定的产品错误码。"""
    if code in ("Arrearage", "AccountOverdue", "InsufficientBalance") or status == 402:
        return "video_cloud_balance"
    if code in ("Throttling", "Throttling.RateQuota", "Throttling.RateLimit") or status == 429:
        return "video_cloud_limited"
    if code in ("InvalidApiKey", "AccessDenied") or status in (401, 403):
        return "video_cloud_auth"
    if status == 408:
        return "video_cloud_timeout"
    return "video_cloud_failed"


class ProviderError(SourceError):
    """区分提交已被拒绝和结果不确定，避免盲目重复提交。"""

    def __init__(self, status, code=None):
        super().__init__(provider_error(status, code))
        self.rejected = 400 <= status < 500 and status != 408


def request(url, headers=None, data=None, expect_json=True):
    # 有签名的结果地址和上传凭证都禁止跟随重定向，也不记录原始响应。
    try:
        with build_opener(NoRedirect()).open(Request(url, data=data, headers=headers or {}), timeout=45) as response:
            if not expect_json:
                return None
            data = response.read(MAX_JSON_BYTES + 1)
            if len(data) > MAX_JSON_BYTES:
                raise SourceError("video_cloud_result_invalid")
            payload = json.loads(data.decode("utf-8"))
            if not isinstance(payload, dict):
                raise SourceError("video_cloud_result_invalid")
            return payload
    except HTTPError as error:
        try:
            code = json.loads(error.read(16 * 1024)).get("code")
        except (ValueError, AttributeError):
            code = None
        finally:
            error.close()
        raise ProviderError(error.code, code) from error
    except TimeoutError as error:
        raise SourceError("video_cloud_timeout") from error
    except URLError as error:
        code = "video_cloud_timeout" if isinstance(error.reason, TimeoutError) else "video_cloud_network"
        raise SourceError(code) from error
    except OSError as error:
        raise SourceError("video_cloud_network") from error
    except (ValueError, UnicodeError) as error:
        raise SourceError("video_cloud_result_invalid") from error


def oss_url(url):
    parts = urlsplit(url)
    # 只接受北京地域的供应商 OSS 域，签名及路径完全留在适配器内。
    if (parts.scheme != "https" or parts.username or parts.password or parts.port not in (None, 443)
            or not re.fullmatch(r"(?:[a-z0-9-]+\.)?oss-cn-beijing\.aliyuncs\.com", parts.hostname or "")):
        raise SourceError("video_cloud_result_invalid")
    return url


def upload_audio(audio, auth, extension):
    if not 0 < audio.stat().st_size <= MAX_AUDIO_BYTES:
        raise SourceError("video_audio_incomplete")
    url = "https://dashscope.aliyuncs.com/api/v1/uploads?" + urlencode({"action": "getPolicy", "model": MODEL})
    policy = request(url, auth).get("data", {})
    try:
        host = oss_url(policy["upload_host"])
        name = uuid4().hex + "." + extension
        key = f"{policy['upload_dir']}/{name}"
        fields = {
            "OSSAccessKeyId": policy["oss_access_key_id"], "Signature": policy["signature"],
            "policy": policy["policy"], "x-oss-object-acl": policy["x_oss_object_acl"],
            "x-oss-forbid-overwrite": policy["x_oss_forbid_overwrite"], "key": key, "success_action_status": "200",
        }
    except (KeyError, TypeError, ValueError) as error:
        raise SourceError("video_cloud_result_invalid") from error
    if fields["x-oss-object-acl"] != "private":
        raise SourceError("video_cloud_upload_policy")

    boundary = uuid4().hex
    prefix = "".join(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'
                     for k, v in fields.items())
    prefix += f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\n'
    header = (prefix + "Content-Type: application/octet-stream\r\n\r\n").encode()
    footer = f"\r\n--{boundary}--\r\n".encode()

    def chunks():
        yield header
        with audio.open("rb") as stream:
            while block := stream.read(64 * 1024):
                yield block
        yield footer

    # 流式上传，避免为长音轨构造整份内存副本；OSS 不接收百炼 API 密钥。
    request(host, {"Content-Type": f"multipart/form-data; boundary={boundary}",
                   "Content-Length": str(len(header) + audio.stat().st_size + len(footer))},
            chunks(), expect_json=False)
    return "oss://" + key


def save_state(folder, media, state, task=None):
    token = uuid4().hex
    publish_checkpoint(folder, {"token": token, "cloudState": state, "task": task, "media": media})
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        try:
            if (folder / "cloud-ack").read_text(encoding="utf-8") == token:
                return
        except OSError:
            pass
        time.sleep(0.2)
    raise SourceError("video_cloud_checkpoint")


def read_state(folder, source):
    path = folder / "resume.json"
    if not path.is_file():
        return None
    saved = json.loads(path.read_text(encoding="utf-8"))
    if saved.get("media", {}).get("requestUrl") != source:
        raise SourceError("video_cloud_result_invalid")
    if saved.get("cloudState") == "submitting":
        raise SourceError("video_cloud_submission_unknown")
    return saved if saved.get("cloudState") == "accepted" else None


def normalize_result(payload, duration):
    """只采用第一个音轨的句级时间戳，按原片秒数排序，不推测缺失时间。"""
    try:
        channel = next(item for item in payload["transcripts"] if item["channel_id"] == 0)
        usage = channel.get("content_duration_in_milliseconds", channel.get("content_duration"))
        if type(usage) is not int or not 0 <= usage <= (duration + 2) * 1000:
            usage = None
        by_second = {}
        for sentence in channel["sentences"]:
            start, end, raw = sentence["begin_time"], sentence["end_time"], sentence["text"]
            if (type(start) is not int or type(end) is not int or not isinstance(raw, str)
                    or not 0 <= start < duration * 1000 or not start < end <= (duration + 2) * 1000):
                raise SourceError("video_cloud_result_invalid")
            if text := " ".join(raw.split()):
                by_second.setdefault(start // 1000, []).append(text)
        rows = [{"second": second, "text": " ".join(by_second[second])} for second in sorted(by_second)]
        return rows, usage
    except (KeyError, TypeError, StopIteration) as error:
        raise SourceError("video_cloud_result_invalid") from error


def transcribe_cloud(folder, media, audio=None, extension=None, task=None):
    workspace = os.environ.get("KNOWVIA_FUN_ASR_WORKSPACE", "")
    secret = os.environ.get("KNOWVIA_FUN_ASR_KEY", "")
    if not secret or not re.fullmatch(r"[a-zA-Z0-9-]{1,64}", workspace):
        raise SourceError("video_cloud_unavailable")
    base = f"https://{workspace}.cn-beijing.maas.aliyuncs.com/api/v1/"
    auth = {"Authorization": f"Bearer {secret}"}
    if task is None:
        phase(folder, "video_cloud_upload")
        audio_url = upload_audio(audio, auth, extension)
        save_state(folder, media, "submitting")
        try:
            output = request(base + "services/audio/asr/transcription",
                             auth | {"Content-Type": "application/json", "X-DashScope-Async": "enable",
                                     "X-DashScope-OssResourceResolve": "enable"},
                             json.dumps({"model": MODEL, "input": {"file_urls": [audio_url]},
                                         "parameters": {"channel_id": [0]}}).encode()).get("output", {})
            task = output.get("task_id")
        except ProviderError as error:
            if error.rejected:
                save_state(folder, media, "rejected")
                raise
            raise SourceError("video_cloud_submission_unknown") from error
        except SourceError as error:
            raise SourceError("video_cloud_submission_unknown") from error
        if not isinstance(task, str) or not TASK_ID.fullmatch(task):
            raise SourceError("video_cloud_submission_unknown")
        save_state(folder, media, "accepted", task)
    if not isinstance(task, str) or not TASK_ID.fullmatch(task):
        raise SourceError("video_cloud_result_invalid")

    phase(folder, "video_cloud_queued")
    deadline = time.monotonic() + 20 * 60
    while time.monotonic() < deadline:
        output = request(base + "tasks/" + task, auth).get("output", {})
        status = output.get("task_status")
        if status in ("PENDING", "RUNNING"):
            if status == "RUNNING":
                phase(folder, "video_cloud_running")
            time.sleep(4)
            continue
        if status == "FAILED":
            save_state(folder, media, "rejected")
            raise SourceError(provider_error(0, output.get("code")))
        if status in ("CANCELED", "UNKNOWN"):
            # 无法判断过期任务是否已计费，保留原任务 ID，用户可切回本机。
            raise SourceError("video_cloud_task_unavailable")
        if status != "SUCCEEDED":
            raise SourceError("video_cloud_result_invalid")
        result = next((item for item in output.get("results", []) if item.get("subtask_status") == "SUCCEEDED"), None)
        if result is None or not isinstance(result.get("transcription_url"), str):
            raise SourceError("video_cloud_result_invalid")
        return normalize_result(request(oss_url(result["transcription_url"])), media["duration"])
    raise SourceError("video_cloud_timeout")
