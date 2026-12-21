"""Rebuild the demo project + PNG + layered PSD through the running app (headless)."""
import os, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = r"C:/Program Files/Google/Chrome/Application/chrome.exe"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, args=["--force-color-profile=srgb", "--disable-lcd-text"])
    ctx = b.new_context(viewport={"width": 1600, "height": 1000}, accept_downloads=True)
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto("http://127.0.0.1:8787/?fresh=1", wait_until="networkidle")
    page.wait_for_function("window.__posterReady === true", timeout=30000)
    page.evaluate("""async () => {
        const scene = window.PosterTemplates.buildOperatorScene({ source: '/assets/source.jpg' });
        await window.__poster.loadScene(scene, 'endfield_operator');
        window.__poster.select('title-main');
    }""")
    page.wait_for_timeout(500)
    page.evaluate("window.__poster.saveProject()")
    page.wait_for_timeout(900)
    print("save:", page.locator("#toast").inner_text())
    with page.expect_download(timeout=60000) as d:
        page.evaluate("window.__poster.exportPng()")
    d.value.save_as(os.path.join(ROOT, "out", "_demo_dl.png"))
    page.wait_for_timeout(800)
    print("png :", page.locator("#toast").inner_text())
    with page.expect_download(timeout=180000) as d2:
        page.evaluate("window.__poster.exportPsd()")
    d2.value.save_as(os.path.join(ROOT, "out", "_demo_dl.psd"))
    page.wait_for_timeout(800)
    print("psd :", page.locator("#toast").inner_text())
    page.screenshot(path=os.path.join(ROOT, "out", "poster_studio_screenshot.png"))
    print("errors:", errs)
    b.close()
