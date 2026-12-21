"""Build all 10 schemes: save project JSON, export PNG + layered PSD through the live app."""
import json, os, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "out"); PROJ = os.path.join(ROOT, "projects")
CHROME = r"C:/Program Files/Google/Chrome/Application/chrome.exe"
os.makedirs(OUT, exist_ok=True); os.makedirs(PROJ, exist_ok=True)

BOOT = """async (id) => {
  const meta = window.PosterThemes.SCHEMES.find(s => s.id === id);
  const s = window.PosterThemes.build(id);
  await window.__poster.loadScene(s, meta.file);
  return { title: s.title, w: s.size.w, h: s.size.h, layers: s.layers.length };
}"""

def main(ids=None, skip_psd=False):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=["--force-color-profile=srgb", "--disable-lcd-text"])
        ctx = b.new_context(viewport={"width": 1600, "height": 1000}, accept_downloads=True)
        page = ctx.new_page()
        page.on("download", lambda d: None)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto("http://127.0.0.1:8787/?fresh=1", wait_until="networkidle")
        page.wait_for_function("window.__posterReady === true", timeout=30000)
        page.wait_for_timeout(400)
        manifest = []
        for sc in page.evaluate("window.PosterThemes.SCHEMES.map(s => ({id:s.id,file:s.file,group:s.group,title:s.title,en:s.en,photo:s.photo,desc:s.desc,theme:s.theme}))"):
            sid, file = sc["id"], sc["file"]
            if ids and sid not in ids:
                continue
            t0 = time.time()
            info = page.evaluate(BOOT, sid)
            page.wait_for_timeout(250)
            # save project
            page.evaluate("window.__poster.saveProject()")
            page.wait_for_timeout(350)
            # export PNG
            page.evaluate("window.__poster.exportPng()")
            page.wait_for_timeout(900)
            ok_png = os.path.isfile(os.path.join(OUT, file + ".png"))
            # export PSD
            ok_psd = os.path.isfile(os.path.join(OUT, file + ".psd"))
            if not skip_psd:
                page.evaluate("window.__poster.exportPsd()")
                page.wait_for_timeout(600)
                ok_psd = os.path.isfile(os.path.join(OUT, file + ".psd"))
            jpath = os.path.join(PROJ, file + ".json")
            ok_json = os.path.isfile(jpath)
            manifest.append(dict(sc, w=info["w"], h=info["h"], layers=info["layers"], preview="previews/" + file + ".jpg", png=file + ".png", psd=file + ".psd"))
            print(f"{sid:12s} {info['w']}x{info['h']} layers={info['layers']:2d} json={ok_json} png={ok_png} psd={ok_psd} {time.time()-t0:.1f}s", flush=True)
        with open(os.path.join(PROJ, "manifest.json"), "w", encoding="utf-8") as f:
            json.dump({"generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"), "schemes": manifest}, f, ensure_ascii=False, indent=1)
        if errs: print("PAGE ERRORS:", errs[:5])
        b.close()
    print("manifest:", len(manifest), "schemes")

if __name__ == "__main__":
    ids = [a for a in sys.argv[1:] if not a.startswith("--")] or None
    main(ids, skip_psd="--no-psd" in sys.argv)
