"""Headless screenshot / export driver for Poster Studio (Playwright + system Chrome)."""
import json
import sys
import time
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8787/?fresh=1"

def open_page(p, width=1600, height=1000):
    browser = p.chromium.launch(executable_path=r"C:/Program Files/Google/Chrome/Application/chrome.exe", headless=True,
                                args=["--force-color-profile=srgb", "--hide-scrollbars", "--disable-lcd-text"])
    page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
    logs = []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.goto(URL, wait_until="networkidle")
    page.wait_for_function("window.__posterReady === true", timeout=30000)
    page.wait_for_timeout(600)
    return browser, page, logs

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "shot"
    with sync_playwright() as p:
        browser, page, logs = open_page(p)
        if mode == "shot":
            out = sys.argv[2] if len(sys.argv) > 2 else "out/_ui.png"
            page.screenshot(path=out, full_page=False)
            print("saved", out)
        elif mode == "canvas":
            out = sys.argv[2] if len(sys.argv) > 2 else "out/_canvas.png"
            data = page.evaluate("""() => {
                const s = window.__poster.scene; const c = document.createElement('canvas');
                c.width = s.size.w; c.height = s.size.h;
                window.PosterRender.drawScene(c.getContext('2d'), s);
                return c.toDataURL('image/png');
            }""")
            import base64
            open(out, "wb").write(base64.b64decode(data.split(",", 1)[1]))
            print("saved", out)
        elif mode == "inspect":
            info = page.evaluate("""() => {
                const s = window.__poster.scene;
                return { title: s.title, n: s.layers.length, layers: s.layers.map(l => ({id:l.id, name:l.name, type:l.type, x:Math.round(l.x), y:Math.round(l.y), w:Math.round(l.w), h:Math.round(l.h), size:l.size})) };
            }""")
            print(json.dumps(info, ensure_ascii=False, indent=1))
        for l in logs:
            if "error" in l.lower() or "warn" in l.lower():
                print("LOG", l)
        browser.close()
