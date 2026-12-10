"""视频工具与 Java 后台共用的阶段和检查点文件约定。"""

import json
from urllib.request import HTTPRedirectHandler


class SourceError(Exception):
    """只有已定义的失败代码会进入资料状态。"""


class NoRedirect(HTTPRedirectHandler):
    """音轨及供应商地址按各自规则校验，禁止 HTTP 客户端自行跟随跳转。"""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def phase(folder, name):
    pending = folder / "phase.next"
    pending.write_text(name, encoding="ascii")
    try:
        pending.replace(folder / "phase")
    except PermissionError:
        # Windows 可能在后台读取阶段的瞬间拒绝替换，保留上一次显示。
        pass


def publish_checkpoint(folder, checkpoint):
    pending = folder / "checkpoint.next"
    pending.write_text(json.dumps(checkpoint, ensure_ascii=False), encoding="utf-8")
    pending.replace(folder / "checkpoint.json")
