"""Drive the Poster Studio UI end-to-end in headless Chrome and collect outputs."""
import os, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "out")
CHROME = r"C:/Program Files/Google/Chrome/Application/chrome.exe"

def save_canvas(page, path):
    import base64
    data = page.evaluate("""() => {
        const s = window.__poster.scene; const c = document.createElement('canvas');
        c.width = s.size.w; c.height = s.size.h;
        window.PosterRender.drawScene(c.getContext('2d'), s);
        return c.toDataURL('image/png');
    }""")
    open(path, "wb").write(base64.b64decode(data.split(",", 1)[1]))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, headless=True, args=["--force-color-profile=srgb", "--disable-lcd-text"])
    ctx = browser.new_context(viewport={"width": 1600, "height": 1000}, accept_downloads=True)
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"[{m.type}] {m.text}"))
    page.on("pageerror", lambda e: logs.append(f"[pageerror] {e}"))
    page.goto("http://127.0.0.1:8787/?fresh=1", wait_until="networkidle")
    page.wait_for_function("window.__posterReady === true", timeout=30000)
    page.wait_for_timeout(500)

    # 1. select hero layer via list and shot props
    page.click('.layer-row[data-id="hero"]')
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(OUT, "_ui_hero.png"))
    print("hero props visible:", page.locator("#pTintC").count(), "controls in right panel")

    # 2. recolor: switch palette to ice
    page.click('.pal[data-pal="ice"]')
    page.wait_for_timeout(400)
    save_canvas(page, os.path.join(OUT, "_canvas_ice.png"))
    print("accent now:", page.evaluate("window.__poster.scene.bg.colors.accent"))

    # back to endfield
    page.click('.pal[data-pal="endfield"]')
    page.wait_for_timeout(300)

    # 3. layout center
    page.select_option("#layoutSel", "center")
    page.wait_for_timeout(400)
    save_canvas(page, os.path.join(OUT, "_canvas_center.png"))
    print("hero box after center:", page.evaluate("(() => { const h = window.__poster.scene.layers.find(l=>l.id==='hero'); return [Math.round(h.x), Math.round(h.y), Math.round(h.w), Math.round(h.h)]; })()"))

    # back to right
    page.select_option("#layoutSel", "right")
    page.wait_for_timeout(300)

    # 4. edit hero saturation via range input (local recolor)
    page.evaluate("""() => { const e = document.querySelector('#pSat'); e.value = 0.55; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); }""")
    page.wait_for_timeout(250)
    print("hero sat:", page.evaluate("window.__poster.scene.layers.find(l=>l.id==='hero').filter.sat"))
    # revert
    page.evaluate("""() => { const e = document.querySelector('#pSat'); e.value = 0.84; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); }""")

    # 5. text layer edit: select title, change text via props
    page.click('.layer-row[data-id="name-cn"]')
    page.wait_for_timeout(200)
    page.fill("#pText", "管理员")
    page.wait_for_timeout(150)

    # 6. undo / redo sanity
    n_before = page.evaluate("window.__poster.state.undo.length")
    page.click("#btnUndo"); page.wait_for_timeout(150); page.click("#btnRedo"); page.wait_for_timeout(150)
    print("undo stack:", n_before, "->", page.evaluate("window.__poster.state.undo.length"))

    # 7. save project
    page.click("#btnSave")
    page.wait_for_timeout(700)
    print("toast:", page.locator("#toast").inner_text())

    # 8. export PNG
    page.click('.layer-row[data-id="hero"]')
    page.click("#btnPng")
    page.wait_for_timeout(1500)
    print("toast after png:", page.locator("#toast").inner_text())

    # 9. export PSD
    page.click("#btnPsd")
    try:
        with page.expect_download(timeout=120000) as dl:
            pass
        d = dl.value
        d.save_as(os.path.join(OUT, "_test_download.psd"))
        print("psd download:", d.suggested_filename, os.path.getsize(os.path.join(OUT, "_test_download.psd")))
    except Exception as e:
        print("psd download not captured:", e)
    page.wait_for_timeout(2500)
    print("toast after psd:", page.locator("#toast").inner_text())

    page.screenshot(path=os.path.join(OUT, "_ui_final.png"))
    errs = [l for l in logs if "error" in l.lower() or "pageerror" in l.lower()]
    print("console errors:", errs[:10])
    browser.close()
