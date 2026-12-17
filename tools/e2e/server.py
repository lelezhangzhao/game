"""同源静态文件 + /xiyou/api/v1 Mock API 测试服务器。"""
import json
import mimetypes
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from .mock_api import PREFIX, MockAPI

MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".ico": "image/x-icon",
    ".ttf": "font/ttf",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
}

BLANK_HTML = b"<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><link rel=\"icon\" href=\"data:,\"><title>blank</title></head><body></body></html>"


class _Handler(BaseHTTPRequestHandler):
    server_version = "XiyouE2E/1.0"

    def log_message(self, fmt, *args):
        pass

    def _send(self, status, body=b"", content_type="text/plain; charset=utf-8", extra=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self._send(status, body, "application/json; charset=utf-8")

    def do_GET(self):
        self._dispatch("GET")

    def do_HEAD(self):
        self._dispatch("HEAD")

    def do_POST(self):
        self._dispatch("POST")

    def do_PUT(self):
        self._dispatch("PUT")

    def _dispatch(self, method):
        parsed = urlparse(self.path)
        raw_path = self.path
        path = parsed.path
        if path.startswith(PREFIX):
            length = int(self.headers.get("Content-Length") or 0)
            raw_body = self.rfile.read(length) if length > 0 else b""
            headers = {k: v for k, v in self.headers.items()}
            headers["_raw_body"] = raw_body
            try:
                status, data = self.server.mock.handle(method, raw_path, headers)
            except Exception as exc:  # pragma: no cover - 防御性错误
                status, data = 500, {"detail": "mock error: %s" % exc}
            self._send_json(status, data)
            return
        if method not in ("GET", "HEAD"):
            self._send_json(404, {"detail": "Not Found"})
            return
        if path == "/xiyou/__blank":
            self._send(200, BLANK_HTML, "text/html; charset=utf-8")
            return
        if path == "/xiyou" or path == "/xiyou/":
            rel = "index.html"
        elif path.startswith("/xiyou/"):
            rel = unquote(path[len("/xiyou/"):])
        else:
            self._send(404, "Not Found")
            return
        root = self.server.root_dir
        try:
            target = (root / rel).resolve()
            target.relative_to(root)
        except Exception:
            self._send(403, "Forbidden")
            return
        if target.is_dir():
            target = target / "index.html"
        if not target.is_file():
            self._send(404, "Not Found")
            return
        suffix = target.suffix.lower()
        ctype = MIME.get(suffix)
        if not ctype:
            guessed = mimetypes.guess_type(str(target))[0]
            ctype = (guessed or "application/octet-stream") + ("; charset=utf-8" if (guessed or "").startswith("text/") else "")
        try:
            body = target.read_bytes()
        except OSError:
            self._send(500, "Read error")
            return
        self._send(200, body, ctype)


class E2EServer:
    def __init__(self, root, mock=None):
        self.root = Path(root).resolve()
        if not (self.root / "index.html").is_file():
            raise FileNotFoundError("index.html not found under %s" % self.root)
        self.mock = mock or MockAPI()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        self.httpd.root_dir = self.root
        self.httpd.mock = self.mock
        self.port = self.httpd.server_address[1]
        self.base_url = "http://127.0.0.1:%d/xiyou" % self.port
        self._thread = None

    def start(self):
        self._thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self._thread.start()
        return self

    def stop(self):
        try:
            self.httpd.shutdown()
            self.httpd.server_close()
        except Exception:
            pass
