"""Build the static GitHub Pages site (docs/) + gallery from generated outputs."""
import html, json, os, re, shutil, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, PROJ, SRC, ASSETS = [os.path.join(ROOT, d) for d in ("out", "projects", "src", "assets")]
DOCS = os.path.join(ROOT, "docs")
REPO_PAGES = "https://deeps-touch.github.io/poster-studio/"

def build_gallery(manifest):
    groups = {}
    for m in manifest:
        groups.setdefault(m["group"], []).append(m)
    order = [g for g in groups if g.startswith("丰川祥子")] + [g for g in groups if not g.startswith("丰川祥子")]
    cards_html = []
    for g in order:
        items = groups[g]
        cards_html.append(f'''<section class="group" id="g-{len(cards_html)}">
  <div class="group-head"><h2>{html.escape(g)}</h2><span class="cnt">{len(items)} 套方案</span></div>
  <div class="grid">''')
        for m in items:
            f = m["file"]
            cards_html.append(f'''    <article class="card">
      <a class="shot" href="previews/{f}.jpg" target="_blank" rel="noopener"><img loading="lazy" src="previews/{f}_thumb.jpg" alt="{html.escape(m['title'])}" width="{m['w']}" height="{m['h']}"></a>
      <div class="card-body">
        <div class="card-top"><span class="tag">{html.escape(m['theme'])}</span><span class="size">{m['w']}×{m['h']}</span></div>
        <h3>{html.escape(m['title'])}</h3>
        <p class="en">{html.escape(m['en'])}</p>
        <p class="desc">{html.escape(m['desc'])}</p>
        <p class="meta">原片：{html.escape(m['photo'])} · {m['layers']} 层工程</p>
        <div class="links">
          <a class="b b-main" href="studio/index.html?project={f}" target="_blank" rel="noopener">打开工作台 →</a>
          <a class="b" href="previews/{f}.jpg" target="_blank" rel="noopener">预览大图</a>
          <a class="b" href="studio/projects/{f}.json" target="_blank" rel="noopener">工程 JSON</a>
        </div>
      </div>
    </article>''')
        cards_html.append('  </div>\n</section>')
    total_layers = sum(m["layers"] for m in manifest)
    page = f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Poster Studio · 丰川祥子专题 — 一张原片到分层海报</title>
<meta name="description" content="Poster Studio 本地海报工作台：原片抠图、不重绘人物、逐层编辑、局部改色、导出 PNG 与分层 PSD。丰川祥子主题 7 套 + 管理员版式 3 套。">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Crect width=%2732%27 height=%2732%27 rx=%276%27 fill=%27%23F2E51C%27/%3E%3Ctext x=%2716%27 y=%2724%27 text-anchor=%27middle%27 font-family=%27Arial Black%27 font-size=%2722%27 font-weight=%27900%27 fill=%27%2314160a%27%3EP%3C/text%3E%3C/svg%3E">
<style>
:root{{--bg:#090b0d;--bg1:#101317;--bg2:#151a1f;--line:rgba(255,255,255,.09);--txt:#eceee9;--mut:#8c979b;--dim:#5d686b;--acc:#F2E51C;--accink:#14160a;--gold:#d9b36c;--red:#C8102E}}
*{{box-sizing:border-box}}html{{scroll-behavior:smooth}}
body{{margin:0;background:var(--bg);color:var(--txt);font:15px/1.7 "Noto Sans SC","Microsoft YaHei","PingFang SC",system-ui,sans-serif;-webkit-font-smoothing:antialiased}}
a{{color:inherit}}
.wrap{{max-width:1280px;margin:0 auto;padding:0 28px}}
.top{{position:sticky;top:0;z-index:9;background:rgba(9,11,13,.86);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}}
.top .wrap{{height:58px;display:flex;align-items:center;gap:12px}}
.logo{{width:30px;height:30px;border-radius:7px;background:var(--acc);color:var(--accink);display:grid;place-items:center;font:900 19px/1 "Arial Black",Impact,sans-serif}}
.top b{{font-size:15px;letter-spacing:.3px}}
.top small{{color:var(--mut);font-size:12px}}
.top nav{{margin-left:auto;display:flex;gap:16px;font-size:13px;color:var(--mut)}} .top nav a{{text-decoration:none}} .top nav a:hover{{color:var(--acc)}}
.hero{{position:relative;overflow:hidden;border-bottom:1px solid var(--line);background:
 radial-gradient(900px 420px at 82% 10%,rgba(217,179,108,.13),transparent 62%),
 radial-gradient(700px 500px at 8% 90%,rgba(28,63,174,.22),transparent 62%),var(--bg1)}}
.hero .wrap{{padding:74px 28px 62px}}
.kicker{{font:700 12px/1 "Consolas",monospace;letter-spacing:5px;color:var(--acc);margin:0 0 18px}}
h1{{margin:0;font-weight:900;font-size:clamp(38px,5.4vw,72px);line-height:1.12;letter-spacing:2px;font-family:"Songti SC","Noto Serif SC","SimSun",Georgia,serif}}
h1 em{{font-style:normal;color:var(--gold)}}
.hero p.lead{{max-width:780px;color:#c3cac7;font-size:17px;margin:20px 0 0}}
.stats{{display:flex;flex-wrap:wrap;gap:26px;margin-top:34px}}
.stat b{{display:block;font:900 30px/1 "Arial Black",Impact,sans-serif;color:var(--acc);letter-spacing:1px}}
.stat span{{font-size:12px;color:var(--mut);letter-spacing:1px}}
.note{{margin-top:30px;border:1px solid var(--line);border-left:3px solid var(--acc);background:rgba(16,19,23,.75);padding:14px 18px;border-radius:6px;max-width:900px;color:#c8cfcc;font-size:13.5px}}
.note b{{color:var(--acc)}} .note code{{font-family:Consolas,monospace;color:#f3f0c8;background:rgba(255,255,255,.06);padding:1px 5px;border-radius:3px}}
main{{padding:46px 0 30px}}
.group{{margin:0 0 56px}}
.group-head{{display:flex;align-items:baseline;gap:14px;margin:0 0 22px;padding-bottom:12px;border-bottom:1px solid var(--line)}}
.group-head h2{{margin:0;font-weight:900;font-size:clamp(24px,2.6vw,34px);letter-spacing:2px;font-family:"Songti SC","Noto Serif SC","SimSun",Georgia,serif}}
.group-head .cnt{{color:var(--mut);font:700 12px/1 Consolas,monospace;letter-spacing:2px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:22px;align-items:start}}
.card{{background:var(--bg1);border:1px solid var(--line);border-radius:10px;overflow:hidden;transition:.18s transform,.18s border-color,.18s box-shadow}}
.card:hover{{transform:translateY(-3px);border-color:rgba(242,229,28,.38);box-shadow:0 22px 50px rgba(0,0,0,.45)}}
.shot{{display:block;background:#0c0e10;line-height:0}}
.shot img{{width:100%;height:auto;display:block;transition:.35s transform}} .card:hover .shot img{{transform:scale(1.015)}}
.card-body{{padding:15px 16px 16px}}
.card-top{{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}}
.tag{{font:700 11px/1 "Consolas",monospace;letter-spacing:1px;color:var(--gold);border:1px solid rgba(217,179,108,.35);border-radius:3px;padding:5px 7px}}
.size{{font:700 11px/1 Consolas,monospace;color:var(--dim);letter-spacing:1px}}
.card h3{{margin:0 0 2px;font-weight:900;font-size:21px;letter-spacing:1px}}
.card .en{{margin:0 0 8px;font:700 11px/1.5 Consolas,monospace;letter-spacing:2px;color:var(--mut)}}
.card .desc{{margin:0 0 8px;color:#bcc4c1;font-size:13.5px;line-height:1.7}}
.card .meta{{margin:0 0 12px;color:var(--dim);font-size:12px}}
.links{{display:flex;flex-wrap:wrap;gap:6px}}
.b{{display:inline-flex;align-items:center;height:29px;padding:0 10px;border-radius:5px;border:1px solid var(--line);background:var(--bg2);color:var(--txt);font-size:12px;font-weight:700;text-decoration:none;white-space:nowrap}}
.b:hover{{border-color:var(--acc);color:var(--acc)}}
.b-main{{background:var(--acc);color:var(--accink);border-color:transparent}} .b-main:hover{{background:#fff44a;color:var(--accink)}}
footer{{border-top:1px solid var(--line);color:var(--mut);font-size:12.5px;padding:26px 0 40px}}
footer .wrap{{display:flex;flex-wrap:wrap;gap:10px 26px;justify-content:space-between}}
footer a{{color:var(--gold);text-decoration:none}}
@media (max-width:640px){{.hero .wrap{{padding:46px 20px 40px}} .wrap{{padding:0 18px}} .top nav{{display:none}}}}
</style></head>
<body>
<header class="top"><div class="wrap"><span class="logo">P</span><div><b>Poster Studio</b><br><small>原片 → 分层海报 · 丰川祥子专题</small></div>
<nav><a href="#top">总览</a><a href="studio/index.html">交互工作台</a><a href="https://github.com/Deeps-Touch/poster-studio" target="_blank" rel="noopener">GitHub 源码</a></nav></div></header>
<section class="hero" id="top"><div class="wrap">
  <p class="kicker">POSTER STUDIO · CODEX × MCP STYLE WORKBENCH · SAKIKO TOGAWA</p>
  <h1>从一张原片<br>到<em>分层海报</em></h1>
  <p class="lead">拿三张丰川祥子 kigurumi 原片放进本地 Poster Studio：先按「管理员 / 干员档案」版式各出一张，再发散成 7 套丰川祥子主题设计——假面歌剧、蓝调杂志、夜之舞台、黑胶蓝调、双色孔版、红与黑、白昼向阳处。<b>所有人物均来自原片抠图或原片全幅，全程不二次生图。</b></p>
  <div class="stats">
    <div class="stat"><b>{len(manifest)}</b><span>套设计方案</span></div>
    <div class="stat"><b>3</b><span>张原片全部用上</span></div>
    <div class="stat"><b>{total_layers}</b><span>个可编辑图层（合计）</span></div>
    <div class="stat"><b>0</b><span>次人物二次生图</span></div>
    <div class="stat"><b>28</b><span>层分层 PSD（管理员版）</span></div>
  </div>
  <div class="note"><b>关于站点：</b>本页是 GitHub Pages 静态图集。<a href="studio/index.html" style="color:var(--gold)">studio/</a> 内是纯前端版工作台：可切方案、改文字/字体/颜色、局部改色、移动图层、把人物层重新排版、导出 PNG、下载工程 JSON；<b>抠图（导入新原片）与导出分层 PSD 需要本地 Python 服务</b>（<code>python server.py</code> → http://127.0.0.1:8787），本地版与这里同一套源码。</div>
</div></section>
<main><div class="wrap">{''.join(cards_html)}</div></main>
<footer><div class="wrap"><span>Poster Studio · 本地工作台 · 原片/抠图/调色/排版/PNG/分层 PSD</span><span><a href="https://github.com/Deeps-Touch/poster-studio" target="_blank" rel="noopener">源码仓库 Deeps-Touch/poster-studio</a> · 静态站点由 GitHub Pages 托管</span></div></footer>
</body></html>'''
    return page


def main():
    manifest = json.load(open(os.path.join(PROJ, "manifest.json"), encoding="utf-8"))["schemes"]
    prev = os.path.join(DOCS, "previews"); os.makedirs(prev, exist_ok=True)
    studio = os.path.join(DOCS, "studio"); os.makedirs(os.path.join(studio, "src"), exist_ok=True); os.makedirs(os.path.join(studio, "projects"), exist_ok=True)
    os.makedirs(os.path.join(studio, "assets", "cutouts"), exist_ok=True); os.makedirs(os.path.join(studio, "assets", "sources"), exist_ok=True)
    stale = os.path.join(studio, "src", "index.html")
    if os.path.isfile(stale): os.remove(stale)
    # 1) previews
    for m in manifest:
        f = m["file"]
        im = Image.open(os.path.join(OUT, f + ".png")).convert("RGB")
        im.save(os.path.join(prev, f + ".jpg"), quality=90, subsampling=1, optimize=True)
        t = im.copy(); t.thumbnail((560, 560), Image.LANCZOS)
        t.save(os.path.join(prev, f + "_thumb.jpg"), quality=85, optimize=True)
    # 2) studio static copy
    shutil.copy(os.path.join(SRC, "index.html"), os.path.join(studio, "index.html"))
    for fn in ("renderer.js", "templates.js", "themes.js", "app.js"):
        shutil.copy(os.path.join(SRC, fn), os.path.join(studio, "src", fn))
    css = open(os.path.join(SRC, "style.css"), encoding="utf-8").read()
    css = re.sub(r"@font-face\s*\{[^}]*\}\s*", "", css)          # 静态版不带字体文件，走系统字体回退
    open(os.path.join(studio, "src", "style.css"), "w", encoding="utf-8").write(css)
    # templates default asset path -> webp
    tp = os.path.join(studio, "src", "templates.js")
    t = open(tp, encoding="utf-8").read().replace("assets/cutout_clean.png", "assets/cutouts/cutout_clean.webp")
    open(tp, "w", encoding="utf-8").write(t)
    # asset conversions (small web friendly copies)
    conv = {
        os.path.join(ASSETS, "cutouts", "sakiko_solo.png"): ("cutouts", "sakiko_solo.webp", 88),
        os.path.join(ASSETS, "cutouts", "sakiko_ave.png"): ("cutouts", "sakiko_ave.webp", 84),
        os.path.join(ASSETS, "cutout_clean.png"): ("cutouts", "cutout_clean.webp", 88),
        os.path.join(ASSETS, "cutouts", "sakiko_bench_scene.png"): ("cutouts", "sakiko_bench_scene.webp", 84),
    }
    for src, (sub, dst, q) in conv.items():
        Image.open(src).convert("RGBA").save(os.path.join(studio, "assets", sub, dst), "WEBP", quality=q, method=5)
    b = Image.open(os.path.join(ASSETS, "sources", "sakiko_bench.jpg")).convert("RGB")
    b.thumbnail((1300, 1300), Image.LANCZOS)
    b.save(os.path.join(studio, "assets", "sources", "sakiko_bench.jpg"), quality=86, optimize=True)
    # 3) studio projects (rewrite asset paths to static webp copies)
    def rewrite(obj):
        if isinstance(obj, dict):
            return {k: rewrite(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [rewrite(v) for v in obj]
        if isinstance(obj, str):
            s = obj
            if s.startswith("/assets/"):
                s = s[1:]
            s = s.replace("assets/cutouts/sakiko_solo.png", "assets/cutouts/sakiko_solo.webp")
            s = s.replace("assets/cutouts/sakiko_ave.png", "assets/cutouts/sakiko_ave.webp")
            s = s.replace("assets/cutouts/sakiko_bench_scene.png", "assets/cutouts/sakiko_bench_scene.webp")
            s = s.replace("assets/cutout_clean.png", "assets/cutouts/cutout_clean.webp")
            s = s.replace("assets/cutouts/cutout_clean.png", "assets/cutouts/cutout_clean.webp")
            return s
        return obj
    for m in manifest:
        j = json.load(open(os.path.join(PROJ, m["file"] + ".json"), encoding="utf-8"))
        j = rewrite(j)
        json.dump(j, open(os.path.join(studio, "projects", m["file"] + ".json"), "w", encoding="utf-8"), ensure_ascii=False)
    json.dump({"schemes": manifest}, open(os.path.join(studio, "projects", "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # 4) gallery
    open(os.path.join(DOCS, "index.html"), "w", encoding="utf-8").write(build_gallery(manifest))
    # report
    tot = 0
    for dp, _, fs in os.walk(DOCS):
        for f in fs:
            tot += os.path.getsize(os.path.join(dp, f))
    print("docs built:", round(tot / 1048576, 1), "MB")
    for m in manifest:
        print(" ", m["file"], os.path.getsize(os.path.join(prev, m["file"] + ".jpg")) // 1024, "KB jpg,", os.path.getsize(os.path.join(prev, m["file"] + "_thumb.jpg")) // 1024, "KB thumb")

if __name__ == "__main__":
    main()
