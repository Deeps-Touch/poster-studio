"""Render every PosterThemes scheme headlessly to out/_s/<id>.png (+ jpg preview)."""
import base64, json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "out", "_s")
os.makedirs(OUT, exist_ok=True)
CHROME = r"C:/Program Files/Google/Chrome/Application/chrome.exe"

JS = """async (id) => {
  const s = window.PosterThemes.build(id);
  const srcs = [...new Set(s.layers.filter(l => l.type === 'image').map(l => l.src))];
  await Promise.all(srcs.map(src => window.PosterRender.loadImage(src)));
  const c = document.createElement('canvas'); c.width = s.size.w; c.height = s.size.h;
  window.PosterRender.drawScene(c.getContext('2d'), s);
  return { ok: true, w: s.size.w, h: s.size.h, title: s.title, data: c.toDataURL('image/png') };
}"""

def main(ids=None):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=["--force-color-profile=srgb", "--disable-lcd-text"])
        page = b.new_context(viewport={"width": 1600, "height": 1000}).new_page()
        logs = []
        page.on("pageerror", lambda e: logs.append("[pageerror] " + str(e)))
        page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.goto("http://127.0.0.1:8787/?fresh=1", wait_until="networkidle")
        page.wait_for_function("window.__posterReady === true", timeout=30000)
        page.wait_for_timeout(500)
        all_ids = page.evaluate("window.PosterThemes.SCHEMES.map(s => s.id)")
        if ids is None:
            ids = all_ids
        from PIL import Image
        for sid in ids:
            try:
                r = page.evaluate(JS, sid)
                raw = base64.b64decode(r["data"].split(",", 1)[1])
                fn = os.path.join(OUT, f"{sid}.png")
                open(fn, "wb").write(raw)
                im = Image.open(fn).convert("RGB")
                im.thumbnail((700, 1000), Image.LANCZOS)
                im.save(os.path.join(OUT, f"{sid}_v.jpg"), quality=88)
                print("OK ", sid, r["w"], r["h"], r["title"])
            except Exception as e:
                print("ERR", sid, e)
        errs = [l for l in logs if "error" in l.lower() and "404" not in l]
        if errs:
            print("LOGS:", errs[:12])
        b.close()

if __name__ == "__main__":
    main(sys.argv[1:] or None)
