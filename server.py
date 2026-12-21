"""Poster Studio local server.

    python server.py            -> http://127.0.0.1:8787

Serves the editor (src/), project assets, and exposes small local APIs:
  POST /api/cutout        : original photo -> alpha cutout (BRIA RMBG-1.4 via onnxruntime)
  POST /api/upload        : plain image upload
  POST /api/save-png      : write out/<name>.png
  POST /api/save-project  : write projects/<name>.json
  GET  /api/project       : read projects/<name>.json
  POST /api/export-psd    : rasterized layers -> layered .psd (ag-psd, node)
"""
import base64
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
ASSETS = os.path.join(HERE, "assets")
OUT = os.path.join(HERE, "out")
PROJECTS = os.path.join(HERE, "projects")
TMP = os.path.join(HERE, ".tmp")
TOOLS = os.path.join(HERE, "tools")
for d in (ASSETS, OUT, PROJECTS, TMP,
          os.path.join(ASSETS, "cutouts"), os.path.join(ASSETS, "uploads")):
    os.makedirs(d, exist_ok=True)

sys.path.insert(0, TOOLS)
import cutout as cutout_mod  # noqa: E402

PORT = int(os.environ.get("POSTER_PORT", "8787"))
_lock = threading.Lock()
_cutout_lock = threading.Lock()


def safe_name(name, default="poster"):
    name = re.sub(r"[^A-Za-z0-9_\-\u4e00-\u9fff]+", "_", str(name or default)).strip("_")
    return name[:80] or default


def decode_data_url(data_url):
    m = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.*)$", data_url or "", re.S)
    if not m:
        raise ValueError("expected an image data URL")
    ext = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/bmp": ".bmp"}.get(m.group(1), ".png")
    return base64.b64decode(m.group(2)), ext


class Handler(BaseHTTPRequestHandler):
    server_version = "PosterStudio/1.0"

    def log_message(self, fmt, *args):
        sys.stderr.write("[poster-studio] " + (fmt % args) + "\n")

    # ------------------------------------------------------------ helpers
    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 120 * 1024 * 1024:
            raise ValueError("payload too large")
        raw = self.rfile.read(n) if n else b"{}"
        return json.loads(raw.decode("utf-8"))

    def serve_file(self, path, cache=False):
        if not os.path.isfile(path):
            self.send_error(404, "not found")
            return
        ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript",):
            ctype += "; charset=utf-8"
        size = os.path.getsize(path)
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", "public, max-age=3600" if cache else "no-store")
        self.end_headers()
        with open(path, "rb") as f:
            while True:
                chunk = f.read(256 * 1024)
                if not chunk:
                    break
                self.wfile.write(chunk)

    # ------------------------------------------------------------ GET
    def do_GET(self):
        u = urlparse(self.path)
        p = u.path
        try:
            if p in ("/", "/index.html"):
                return self.serve_file(os.path.join(SRC, "index.html"))
            if p.startswith("/src/"):
                return self.serve_file(os.path.join(SRC, p[5:]))
            if p.startswith("/assets/"):
                return self.serve_file(os.path.join(ASSETS, p[8:]), cache=True)
            if p.startswith("/out/"):
                return self.serve_file(os.path.join(OUT, p[5:]), cache=False)
            if p.startswith("/projects/"):
                return self.serve_file(os.path.join(PROJECTS, p[10:]), cache=False)
            if p == "/api/project":
                q = parse_qs(u.query)
                name = safe_name(q.get("name", ["default"])[0], "default")
                fp = os.path.join(PROJECTS, name + ".json")
                if not os.path.isfile(fp):
                    return self.send_json({"ok": False, "error": "project not found"}, 404)
                with open(fp, "r", encoding="utf-8") as f:
                    return self.send_json({"ok": True, "name": name, "scene": json.load(f)})
            if p == "/api/health":
                return self.send_json({"ok": True, "model": os.path.isfile(cutout_mod.DEFAULT_MODEL)})
            self.send_error(404)
        except Exception as e:  # noqa: BLE001
            self.send_json({"ok": False, "error": str(e)}, 500)

    # ------------------------------------------------------------ POST
    def do_POST(self):
        u = urlparse(self.path)
        p = u.path
        try:
            if p == "/api/cutout":
                return self.api_cutout()
            if p == "/api/upload":
                return self.api_upload()
            if p == "/api/save-png":
                return self.api_save_png()
            if p == "/api/save-project":
                return self.api_save_project()
            if p == "/api/export-psd":
                return self.api_export_psd()
            self.send_error(404)
        except Exception as e:  # noqa: BLE001
            import traceback
            traceback.print_exc()
            self.send_json({"ok": False, "error": str(e)}, 500)

    def api_cutout(self):
        body = self.read_json()
        raw, ext = decode_data_url(body.get("image"))
        ts = time.strftime("%Y%m%d_%H%M%S") + "_" + str(int(time.time() * 1000) % 1000)
        src_rel = f"/assets/uploads/src_{ts}{ext}"
        src_abs = os.path.join(ASSETS, "uploads", f"src_{ts}{ext}")
        with open(src_abs, "wb") as f:
            f.write(raw)
        out_rel = f"/assets/cutouts/cut_{ts}.png"
        out_abs = os.path.join(ASSETS, "cutouts", f"cut_{ts}.png")
        t0 = time.time()
        with _cutout_lock:
            im = cutout_mod.cutout(src_abs, out_abs, cutout_mod.DEFAULT_MODEL, feather=0.5, crop=False)
            size, bbox = cutout_mod.subject_bbox(out_abs)
        self.send_json({"ok": True, "cutout": {"src": out_rel, "w": size[0], "h": size[1], "bbox": bbox},
                        "source": {"src": src_rel, "w": im.width, "h": im.height}, "seconds": round(time.time() - t0, 2)})

    def api_upload(self):
        body = self.read_json()
        raw, ext = decode_data_url(body.get("image"))
        ts = time.strftime("%Y%m%d_%H%M%S") + "_" + str(int(time.time() * 1000) % 1000)
        name = f"img_{ts}{ext}"
        with open(os.path.join(ASSETS, "uploads", name), "wb") as f:
            f.write(raw)
        from PIL import Image
        im = Image.open(os.path.join(ASSETS, "uploads", name))
        self.send_json({"ok": True, "src": f"/assets/uploads/{name}", "w": im.width, "h": im.height})

    def api_save_png(self):
        body = self.read_json()
        name = safe_name(body.get("name"), "poster") + ".png"
        raw, _ = decode_data_url(body.get("dataUrl"))
        fp = os.path.join(OUT, name)
        with open(fp, "wb") as f:
            f.write(raw)
        self.send_json({"ok": True, "path": fp, "url": f"/out/{name}", "bytes": len(raw)})

    def api_save_project(self):
        body = self.read_json()
        name = safe_name(body.get("name"), "poster")
        scene = body.get("scene")
        fp = os.path.join(PROJECTS, name + ".json")
        with open(fp, "w", encoding="utf-8") as f:
            json.dump(scene, f, ensure_ascii=False, indent=1)
        self.send_json({"ok": True, "path": fp, "name": name})

    def api_export_psd(self):
        body = self.read_json()
        name = safe_name(body.get("name"), "poster")
        W, H = int(body["width"]), int(body["height"])
        job_dir = os.path.join(TMP, "psd_" + str(int(time.time() * 1000)))
        os.makedirs(job_dir, exist_ok=True)
        layers = []
        for i, l in enumerate(body["layers"]):
            raw, _ = decode_data_url(l["dataUrl"])
            fn = os.path.join(job_dir, f"{i:02d}.png")
            with open(fn, "wb") as f:
                f.write(raw)
            layers.append({"name": l.get("name") or f"Layer {i}", "png": fn,
                           "opacity": l.get("opacity", 1), "blend": l.get("blend", "normal"), "hidden": bool(l.get("hidden"))})
        comp = None
        if body.get("composite"):
            raw, _ = decode_data_url(body["composite"])
            comp = os.path.join(job_dir, "composite.png")
            with open(comp, "wb") as f:
                f.write(raw)
        job = {"width": W, "height": H, "out": os.path.join(OUT, name + ".psd"), "layers": layers}
        if comp:
            job["compositePng"] = comp
        job_path = os.path.join(job_dir, "job.json")
        with open(job_path, "w", encoding="utf-8") as f:
            json.dump(job, f, ensure_ascii=False)
        node = os.environ.get("NODE_EXE", "node")
        res = subprocess.run([node, os.path.join(TOOLS, "psd_writer.mjs"), job_path],
                             cwd=TOOLS, capture_output=True, text=True, timeout=180)
        if res.returncode != 0:
            raise RuntimeError("psd writer failed: " + (res.stderr or res.stdout)[-800:])
        info = json.loads(res.stdout.strip().splitlines()[-1])
        self.send_json({"ok": True, "out": job["out"], "url": f"/out/{name}.psd", "bytes": info["bytes"], "layers": info["layers"]})


def main():
    if "--no-browser" not in sys.argv:
        threading.Timer(0.9, lambda: webbrowser.open(f"http://127.0.0.1:{PORT}/")).start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"Poster Studio running at http://127.0.0.1:{PORT}/  (Ctrl+C to stop)", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
