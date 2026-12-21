/* Poster Studio — Sakiko Togawa (丰川祥子) scheme builders + scheme registry.
 * Every scheme keeps the subject as matted pixels from the original photo:
 * no generative re-drawing of the person — only cutout, grading, tint, fade, frames.
 */
(function (global) {
  'use strict';
  const R = window.PosterRender, T = window.PosterTemplates;

  const INK = '#F3EEE2';
  function Txt(o) { return T.textLayer(o); }
  function Deco(o) { return Object.assign({ type: 'deco', visible: true, locked: true, opacity: 1, blend: 'normal', x: 0, y: 0 }, o); }
  function Img(o) { return Object.assign({ type: 'image', visible: true, locked: false, opacity: 1, blend: 'normal', rotation: 0 }, o); }
  function centerX(L, cx) { L.x = Math.round(cx - L.w / 2); return L; }
  function rightTo(L, rx) { L.x = Math.round(rx - L.w); return L; }
  function fitSize(spec, targetW) { return R.fitFontSize(Object.assign({ size: 100 }, spec), targetW); }
  function overlay(grain, scanline, vignette) {
    return Deco({ id: 'overlay', name: '质感叠加（噪点/扫描线/暗角）', variant: 'overlay', x: 0, y: 0, w: 0, h: 0, grain, scanline, vignette });
  }

  const ASSETS = {
    solo: { src: 'assets/cutouts/sakiko_solo.png', w: 1086, h: 2005, label: '蓝裙立绘 · 原片抠图' },
    ave: { src: 'assets/cutouts/sakiko_ave.png', w: 2284, h: 1468, label: '红黑双人 · 原片抠图' },
    bench: { src: 'assets/sources/sakiko_bench.jpg', w: 1734, h: 2600, label: '长椅双人 · 原片全幅' },
  };

  function baseScene(o) {
    return {
      title: o.title, size: o.size, bg: o.bg, meta: o.meta || {},
      layers: [],
    };
  }

  // ====================================================================== 1. 假面歌剧
  function buildOpera() {
    const W = 1080, H = 1620, cu = ASSETS.solo;
    const gold = '#D9B36C', ink = '#F3EEE2', dim = '#8C93AE';
    const s = baseScene({
      title: '丰川祥子 · 假面歌剧',
      size: { w: W, h: H },
      bg: { style: 'studio', colors: { base: '#0A1030', base2: '#05070F', accent: gold, ink, dim }, glowX: 0.556, glowY: 0.43, glowR: 0.66, glow: 1.05, glowColor: '#38509E' },
      meta: { schemeId: 'opera', template: 'opera' },
    });
    const L = s.layers;
    L.push(Deco({ id: 'frame', name: '版心框 / 角标', variant: 'frame', x: 36, y: 36, w: W - 72, h: H - 72, len: 34, thickness: 3, outset: 10 }));
    L.push(Deco({ id: 'halo', name: '月轮底盘', variant: 'disc', x: 270, y: 350, w: 660, h: 660, r: 330, color: '#0E1838', grooves: 0, label: false, fill: true, outline: true, outlineColor: 'rgba(217,179,108,0.4)', outlineWidth: 2 }));
    L.push(Deco({ id: 'halo-ring', name: '外环', variant: 'ring', x: 166, y: 246, w: 868, h: 868, r: 424, count: 1, gap: 0, thickness: 1.2, color: gold, opacity: 0.55 }));
    L.push(Deco({ id: 'flourish-top', name: '顶部分隔饰', variant: 'flourish', x: 270, y: 250, w: 540, h: 26, color: gold, opacity: 0.9 }));
    {
      const g = Txt({ id: 'ghost', name: '背景水印 OBLIVIONIS', locked: true, text: 'OBLIVIONIS', font: 'yansong', weight: 900, color: ink, letterSpacing: 10, opacity: 0.16 });
      g.size = fitSize({ font: 'yansong', weight: 900, text: 'OBLIVIONIS', letterSpacing: 10 }, 780);
      T.remeasure(g); g.fillMode = 'none'; g.stroke = { width: 1.3, color: ink };
      centerX(g, 690); g.y = 690; L.push(g);
    }
    const hh = 1210, hw = Math.round(hh * cu.w / cu.h);
    L.push(Img({ id: 'hero', name: '人物 · 原片抠图', src: cu.src, srcW: cu.w, srcH: cu.h, x: 610 - hw / 2, y: H - hh, w: hw, h: hh,
      filter: { hue: -8, sat: 0.66, bright: 0.88, contrast: 1.12, blur: 0, grayscale: 0 },
      tint: { color: '#1A2860', amount: 0.16 }, glow: { color: '#E8C780', blur: 18, alpha: 0.42 },
      fadeBottom: { height: 300, strength: 0.78 }, flipX: false, flipY: false, radius: 0 }));
    L.push(Deco({ id: 'shade-bottom', name: '底部暗场渐变', variant: 'gradient', x: 0, y: 1300, w: W, h: 320, color: '#04060D', dir: 'down', stops: [[0, 0], [0.45, 0.58], [1, 0.93]] }));
    // masthead
    L.push(Txt({ id: 'top-left', name: '页眉 · AVE MUJICA', locked: true, text: 'AVE MUJICA', font: 'mono', size: 20, weight: 700, color: gold, letterSpacing: 6, x: 68, y: 64 }));
    {
      const r = Txt({ id: 'top-right', name: '页眉右 · ACT II', locked: true, text: 'ACT II  ·  MASQUERADE', font: 'mono', size: 14, weight: 700, color: dim, letterSpacing: 4 });
      rightTo(r, 1012); r.y = 68; L.push(r);
    }
    {
      const m = Txt({ id: 'masthead', name: '衬线标题 Ave Mujica', locked: false, text: 'Ave Mujica', font: 'yansong', weight: 900, color: ink, gradient: ['#FDF7E8', '#D8C39B'], letterSpacing: 4, shadow: { color: 'rgba(0,0,0,0.55)', blur: 18, x: 0, y: 6 } });
      m.size = fitSize({ font: 'yansong', weight: 900, text: 'Ave Mujica', letterSpacing: 4 }, 690);
      T.remeasure(m); centerX(m, 540); m.y = 86; L.push(m);
    }
    // vertical big name (left)
    L.push(Txt({ id: 'name-vert', name: '竖排主标 · 丰川祥子', locked: false, text: '丰川祥子', font: 'yserif', weight: 900, size: 130, color: gold, gradient: ['#FCF3DC', '#C99B52'], letterSpacing: 24, vertical: true, x: 86, y: 428, shadow: { color: 'rgba(0,0,0,0.6)', blur: 20, x: 0, y: 4 } }));
    {
      const e = Txt({ id: 'edge-text', name: '右侧竖排小字', locked: true, text: 'SAKIKO TOGAWA   ·   OBLIVIONIS   ·   AVE MUJICA', font: 'mono', size: 15, weight: 700, color: dim, letterSpacing: 5, opacity: 0.72 });
      e.rotation = 90; e.x = Math.round(1020 - e.w / 2); e.y = Math.round(700 - e.h / 2); L.push(e);
    }
    // bottom block
    L.push(Deco({ id: 'stars', name: '★★★★★', variant: 'stars', x: 88, y: 1294, w: 220, h: 22, count: 5, size: 19, gap: 8, color: gold }));
    {
      const o = Txt({ id: 'name-en', name: 'OBLIVIONIS', locked: false, text: 'OBLIVIONIS', font: 'yansong', weight: 900, color: gold, gradient: ['#F9E9C4', '#C4934A'], letterSpacing: 6, shadow: { color: 'rgba(0,0,0,0.55)', blur: 16, x: 0, y: 6 } });
      o.size = fitSize({ font: 'yansong', weight: 900, text: 'OBLIVIONIS', letterSpacing: 6 }, 530);
      T.remeasure(o); o.x = 84; o.y = 1330; L.push(o);
    }
    L.push(Txt({ id: 'sub-cn', name: '副标 · 遗忘的女神', locked: false, text: '遗忘的女神 · 假面之下，无声的独奏。', font: 'yserif', weight: 600, size: 30, color: ink, letterSpacing: 2, opacity: 0.92, x: 88, y: 1452 }));
    L.push(Deco({ id: 'rule-b', name: '金线', variant: 'rule', x: 88, y: 1502, w: 360, h: 1.2, thickness: 1.2, color: gold, opacity: 0.55 }));
    L.push(Txt({ id: 'credit-mono', name: '小字 · 职能', locked: true, text: 'PIANO  /  VOCAL  /  COMPOSER  —  TOGAWA SAKIKO', font: 'mono', size: 14, weight: 700, color: dim, letterSpacing: 2, x: 88, y: 1516 }));
    L.push(Txt({ id: 'foot-l', name: '页脚左', locked: true, text: 'AVE MUJICA  ·  EP.02  ·  MMXXVI', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2, opacity: 0.8, x: 66, y: 1548 }));
    {
      const r = Txt({ id: 'foot-r', name: '页脚右', locked: true, text: 'TOGAWA SAKIKO — 丰川祥子', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2, opacity: 0.8 });
      rightTo(r, 1014); r.y = 1548; L.push(r);
    }
    // crimson seal
    L.push(Deco({ id: 'seal-disc', name: '朱印底', variant: 'disc', x: 906, y: 1392, w: 88, h: 88, r: 44, color: '#A5162C', fill: true, label: false, outline: true, outlineColor: gold, outlineWidth: 1.8 }));
    L.push(Deco({ id: 'seal-ring', name: '朱印外环', variant: 'ring', x: 898, y: 1384, w: 104, h: 104, r: 50, count: 1, gap: 0, thickness: 1, color: gold, opacity: 0.7 }));
    {
      const ch = Txt({ id: 'seal-char', name: '印文 忘', locked: true, text: '忘', font: 'kai', weight: 400, size: 46, color: '#F0E3C8' });
      centerX(ch, 950); ch.y = Math.round(1436 - ch.h / 2); L.push(ch);
    }
    // piano keys strip
    L.push(Deco({ id: 'keys', name: '琴键饰条', variant: 'keys', x: 0, y: 1572, w: W, h: 42, keys: 27, white: '#13204A', black: '#04060C', line: 'rgba(217,179,108,0.42)', highlight: 9, highlightColor: gold, highlightAlpha: 0.95 }));
    L.push(overlay(0.09, 0, 0.5));
    return s;
  }

  // ====================================================================== 2. 蓝调杂志（封面）
  function buildEditorial() {
    const W = 1080, H = 1350, cu = ASSETS.solo;
    const ink = '#0E1622', blue = '#1E4FD8', dim = '#5C6C7A', paper = '#E9EEF2';
    const s = baseScene({
      title: '丰川祥子 · 蓝调杂志',
      size: { w: W, h: H },
      bg: { style: 'paper', colors: { base: '#E9EEF2', base2: '#C7D5DF', accent: blue, ink, dim }, grain: 0.5 },
      meta: { schemeId: 'editorial', template: 'editorial' },
    });
    const L = s.layers;
    L.push(Deco({ id: 'dots-tr', name: '半调网点 · 蓝', variant: 'dots', x: 730, y: 30, w: 330, h: 330, step: 9, size: 2.5, dir: 'down', color: blue, alpha: 0.42 }));
    // masthead
    {
      const m = Txt({ id: 'masthead', name: '刊名 SAKIKO', locked: false, text: 'SAKIKO', font: 'black', weight: 900, color: ink, letterSpacing: -2, shadow: { color: 'rgba(14,22,34,0.18)', blur: 6, x: 0, y: 3 } });
      m.size = fitSize({ font: 'black', weight: 900, text: 'SAKIKO', letterSpacing: -2 }, 820);
      T.remeasure(m); m.x = 40; m.y = 44; L.push(m);
    }
    L.push(Txt({ id: 'strip-l', name: '刊头左', locked: true, text: 'VOL. 12 — WINTER 2026', font: 'mono', size: 15, weight: 700, color: ink, letterSpacing: 2, x: 46, y: 14 }));
    {
      const r = Txt({ id: 'strip-r', name: '刊头右', locked: true, text: 'COVER STORY · 封面人物', font: 'cjk', size: 15, weight: 700, color: ink, letterSpacing: 2 });
      rightTo(r, 1036); r.y = 14; L.push(r);
    }
    // hero
    const hh = 1150, hw = Math.round(hh * cu.w / cu.h);
    L.push(Img({ id: 'hero', name: '人物 · 原片抠图', src: cu.src, srcW: cu.w, srcH: cu.h, x: 560 - hw / 2, y: H - hh, w: hw, h: hh,
      filter: { hue: -4, sat: 0.92, bright: 1.0, contrast: 1.04, blur: 0, grayscale: 0 },
      tint: { color: blue, amount: 0.06 }, glow: null, fadeBottom: { height: 70, strength: 0.22 } }));
    // blue badge
    L.push(Deco({ id: 'badge', name: '期号蓝章', variant: 'disc', x: 912, y: 142, w: 112, h: 112, r: 56, color: blue, fill: true, label: false, outline: true, outlineColor: 'rgba(255,255,255,0.75)', outlineWidth: 2.4 }));
    {
      const n = Txt({ id: 'badge-num', name: '12', locked: true, text: '12', font: 'black', weight: 900, size: 50, color: '#F4F7FA' });
      centerX(n, 968); n.y = 158; L.push(n);
      const d = Txt({ id: 'badge-dec', name: 'DEC', locked: true, text: 'DEC', font: 'mono', size: 13, weight: 700, color: '#F4F7FA', letterSpacing: 3 });
      centerX(d, 968); d.y = 216; L.push(d);
    }
    // cover lines
    L.push(Deco({ id: 'chip', name: '封面人物色条', variant: 'rect', x: 60, y: 330, w: 132, h: 32, color: blue }));
    {
      const c = Txt({ id: 'chip-txt', name: '封面人物', locked: true, text: '封面人物', font: 'cjk', size: 17, weight: 800, color: '#F4F7FA', letterSpacing: 2 });
      centerX(c, 126); c.y = 333; L.push(c);
    }
    L.push(Txt({ id: 'name-cn', name: '主标 · 丰川祥子', locked: false, text: '丰川\n祥子', font: 'yserif', weight: 900, size: 102, color: ink, letterSpacing: 3, lineHeight: 1.0, x: 58, y: 378 }));
    L.push(Deco({ id: 'rule-blue', name: '蓝色短线', variant: 'rule', x: 60, y: 604, w: 72, h: 5, thickness: 5, color: blue }));
    L.push(Txt({ id: 'sub1', name: '副标 · 钢琴手', locked: false, text: '钢琴手 · 作曲 · 假面少女', font: 'cjk', size: 24, weight: 800, color: ink, letterSpacing: 2, x: 60, y: 624 }));
    L.push(Txt({ id: 'sub2', name: '英文副标', locked: true, text: 'THE BLUE-HAIRED COMPOSER', font: 'mono', size: 14, weight: 700, color: dim, letterSpacing: 2, x: 61, y: 664 }));
    L.push(Txt({ id: 'body', name: '导语', locked: false, text: '从月之森的音乐教室，到 Ave Mujica 的假面舞台。\n把告别写成前奏，把沉默留给灯光。\n一次关于「遗忘」的封面专访。', font: 'cjk', size: 20, weight: 500, color: ink, lineHeight: 1.75, opacity: 0.88, x: 60, y: 704 }));
    L.push(Deco({ id: 'chip2', name: '特辑色条', variant: 'rect', x: 60, y: 1012, w: 150, h: 28, color: blue }));
    L.push(Txt({ id: 'chip2-txt', name: '特辑', locked: true, text: 'CONTENTS', font: 'mono', size: 14, weight: 700, color: '#F4F7FA', letterSpacing: 3, x: 72, y: 1016 }));
    L.push(Txt({ id: 'contents', name: '目录', locked: false, text: '01   面具之后的第二张脸\n02   夜曲手稿：未寄出的第五封\n03   舞台服装图鉴：蓝与黑', font: 'cjk', size: 20, weight: 500, color: ink, lineHeight: 1.72, x: 60, y: 1054 }));
    // barcode + price
    L.push(Deco({ id: 'barcode', name: '条码', variant: 'barcode', x: 60, y: 1250, w: 126, h: 42, color: ink, opacity: 0.9, code: 'SAKIKO-12' }));
    L.push(Txt({ id: 'barcode-lb', name: '条码编号', locked: true, text: '0 1221 2026', font: 'mono', size: 11, weight: 700, color: dim, letterSpacing: 2, x: 60, y: 1296 }));
    L.push(Txt({ id: 'price', name: '定价', locked: true, text: '¥68  /  $12.00', font: 'mono', size: 14, weight: 700, color: ink, letterSpacing: 1, x: 204, y: 1254 }));
    L.push(Txt({ id: 'issue', name: '期号小字', locked: true, text: 'DEC 2026 · ISSUE 12', font: 'mono', size: 11, weight: 700, color: dim, letterSpacing: 2, x: 204, y: 1278 }));
    {
      const v = Txt({ id: 'edge-text', name: '右侧竖排小字', locked: true, text: 'SAKIKO TOGAWA — 丰川祥子', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 4, opacity: 0.8 });
      v.rotation = 90; v.x = Math.round(1004 - v.w / 2); v.y = Math.round(920 - v.h / 2); L.push(v);
    }
    L.push(Deco({ id: 'rule-foot', name: '页脚细线', variant: 'rule', x: 60, y: 1314, w: 956, h: 1.2, thickness: 1.2, color: ink, opacity: 0.32 }));
    L.push(Txt({ id: 'foot-l', name: '页脚左', locked: true, text: 'POSTER STUDIO · COVER SERIES 02', font: 'mono', size: 11, weight: 700, color: dim, letterSpacing: 2, x: 60, y: 1322 }));
    {
      const r = Txt({ id: 'foot-r', name: '页脚右', locked: true, text: 'TOGAWA SAKIKO', font: 'mono', size: 11, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1016); r.y = 1322; L.push(r);
    }
    L.push(overlay(0.06, 0, 0.14));
    return s;
  }

  // ====================================================================== 3. 夜之舞台（追光）
  function buildSpotlight() {
    const W = 1080, H = 1620, cu = ASSETS.solo;
    const ink = '#EEF2F8', ice = '#7FA8FF', dim = '#7C87A0', gold = '#E8C37A';
    const s = baseScene({
      title: '丰川祥子 · 夜之舞台',
      size: { w: W, h: H },
      bg: { style: 'studio', colors: { base: '#070A13', base2: '#0C1428', accent: ice, ink, dim }, glowX: 0.5, glowY: 0.58, glowR: 0.72, glow: 0.95, glowColor: '#1C3FA8' },
      meta: { schemeId: 'spotlight', template: 'spotlight' },
    });
    const L = s.layers;
    L.push(Deco({ id: 'spots', name: '舞台追光（双束）', variant: 'spotlight', x: 0, y: 0, w: W, h: H,
      cones: [{ apex: [150, -140], base: [-90, 780], color: '#9FC0FF', alpha: 0.22 }, { apex: [940, -160], base: [540, 1150], color: '#FFD89A', alpha: 0.13 }] }));
    L.push(Deco({ id: 'halo-arc', name: '头后光环', variant: 'ring', x: 140, y: 380, w: 800, h: 800, r: 396, count: 3, gap: 26, thickness: 1.3, color: 'rgba(127,168,255,0.4)', a0: 196, a1: 344 }));
    {
      const g = Txt({ id: 'ghost', name: '背景字 OBLIVIONIS', locked: true, text: 'OBLIVIONIS', font: 'impact', weight: 400, color: ink, letterSpacing: 2, opacity: 0.24 });
      g.size = fitSize({ font: 'impact', weight: 400, text: 'OBLIVIONIS', letterSpacing: 2 }, 1010);
      T.remeasure(g); g.fillMode = 'none'; g.stroke = { width: 1.8, color: ink };
      centerX(g, 540); g.y = 300; L.push(g);
    }
    // top header + title
    L.push(Txt({ id: 'top-left', name: '页眉 · AVE MUJICA PRESENTS', locked: true, text: 'AVE MUJICA PRESENTS', font: 'mono', size: 18, weight: 700, color: ice, letterSpacing: 4, x: 66, y: 52 }));
    {
      const r = Txt({ id: 'top-right', name: '页眉右 · LIVE STAGE', locked: true, text: 'LIVE STAGE · ACT II', font: 'mono', size: 14, weight: 700, color: dim, letterSpacing: 4 });
      rightTo(r, 1014); r.y = 55; L.push(r);
    }
    {
      const t = Txt({ id: 'name-cn', name: '主标 · 丰川祥子', locked: false, text: '丰川祥子', font: 'cjk', weight: 900, size: 148, color: ink, gradient: ['#FFFFFF', '#BBD0FF'], letterSpacing: 16, glow: { color: '#6FA0FF', blur: 26 } });
      centerX(t, 540); t.y = 78; L.push(t);
      const st = Txt({ id: 'name-en', name: 'SAKIKO TOGAWA', locked: true, text: 'S A K I K O   T O G A W A', font: 'mono', size: 20, weight: 700, color: ice, letterSpacing: 6 });
      centerX(st, 540); st.y = 258; L.push(st);
    }
    // hero
    const hh = 1210, hw = Math.round(hh * cu.w / cu.h);
    L.push(Img({ id: 'hero', name: '人物 · 原片抠图', src: cu.src, srcW: cu.w, srcH: cu.h, x: 540 - hw / 2, y: H - hh, w: hw, h: hh,
      filter: { hue: -12, sat: 0.55, bright: 0.92, contrast: 1.14, blur: 0, grayscale: 0 },
      tint: { color: '#1A3FA8', amount: 0.16 }, glow: { color: '#86AEFF', blur: 34, alpha: 0.55 },
      fadeBottom: { height: 300, strength: 0.86 } }));
    L.push(Deco({ id: 'shade-bottom', name: '底部暗场渐变', variant: 'gradient', x: 0, y: 1190, w: W, h: 430, color: '#04060D', dir: 'down', stops: [[0, 0], [0.4, 0.5], [1, 0.95]] }));
    // bottom type
    L.push(Deco({ id: 'stars', name: '★★★★★', variant: 'stars', x: 74, y: 1254, w: 200, h: 20, count: 5, size: 18, gap: 8, color: ice }));
    L.push(Txt({ id: 'name-serif', name: 'Oblivionis', locked: false, text: 'Oblivionis', font: 'palat', italic: true, weight: 700, size: 88, color: gold, gradient: ['#F6DFAD', '#C99A52'], letterSpacing: 1, shadow: { color: 'rgba(0,0,0,0.5)', blur: 14, x: 0, y: 5 }, x: 70, y: 1284 }));
    L.push(Txt({ id: 'sub-cn', name: '副标 · 遗忘的女神', locked: false, text: '遗忘的女神 · 假面舞会 第二幕', font: 'cjk', size: 30, weight: 700, color: ink, letterSpacing: 3, x: 74, y: 1392 }));
    L.push(Deco({ id: 'rule-b', name: '冰蓝细线', variant: 'rule', x: 74, y: 1442, w: 360, h: 1.4, thickness: 1.4, color: ice, opacity: 0.6 }));
    L.push(Txt({ id: 'line1', name: '小字 · 职能', locked: true, text: 'PIANO · VOCAL · COMPOSITION — TOGAWA SAKIKO', font: 'mono', size: 15, weight: 700, color: dim, letterSpacing: 2, x: 74, y: 1458 }));
    L.push(Txt({ id: 'line2', name: '小字 · 场次', locked: true, text: '2026.12.21 · DOORS 19:00 · THE MASQUERADE HALL', font: 'mono', size: 15, weight: 700, color: ink, letterSpacing: 2, opacity: 0.82, x: 74, y: 1484 }));
    L.push(Deco({ id: 'barcode', name: '票根条码', variant: 'barcode', x: 886, y: 1458, w: 126, h: 48, color: ink, opacity: 0.85, code: 'STAGE-0212-ACT2' }));
    {
      const t = Txt({ id: 'barcode-lb', name: '条码编号', locked: true, text: 'STAGE-0212-ACT2', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2 });
      centerX(t, 949); t.y = 1512; L.push(t);
    }
    L.push(Deco({ id: 'rule-foot', name: '页脚细线', variant: 'rule', x: 66, y: 1548, w: 948, h: 1, thickness: 1, color: ink, opacity: 0.25 }));
    L.push(Txt({ id: 'foot-l', name: '页脚左', locked: true, text: "AVE MUJICA LIVE TOUR ‘FORGOTTEN’ // 丰川祥子", font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2, x: 66, y: 1558 }));
    {
      const r = Txt({ id: 'foot-r', name: '页脚右', locked: true, text: 'NO. 0212', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1014); r.y = 1560; L.push(r);
    }
    L.push(overlay(0.1, 0.045, 0.55));
    return s;
  }

  // ====================================================================== 4. 黑胶唱片（极简蓝白）
  function buildVinyl() {
    const W = 1080, H = 1350, cu = ASSETS.solo;
    const ink = '#111B36', blue = '#1C3FAE', dim = '#5A6580', paper = '#EFEDE6', red = '#D2452F';
    const s = baseScene({
      title: '丰川祥子 · 黑胶蓝调',
      size: { w: W, h: H },
      bg: { style: 'paper', colors: { base: paper, base2: '#E0DCD0', accent: blue, ink, dim }, grain: 0.35 },
      meta: { schemeId: 'vinyl', template: 'vinyl' },
    });
    const L = s.layers;
    // vinyl disc behind
    L.push(Deco({ id: 'vinyl', name: '黑胶唱片', variant: 'disc', x: 340, y: 180, w: 840, h: 840, r: 420, color: '#16255E', grooves: 28, grooveColor: 'rgba(255,255,255,0.11)', label: true, labelR: 0.32, labelColor: '#D9E1EE', holeColor: paper }));
    // masthead
    L.push(Txt({ id: 'top-l', name: '顶部小字', locked: true, text: 'BLUE HOUR — SIDE A', font: 'mono', size: 15, weight: 700, color: blue, letterSpacing: 3, x: 60, y: 24 }));
    {
      const r = Txt({ id: 'top-r', name: '顶部右', locked: true, text: '33⅓ RPM · STEREO', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1016); r.y = 26; L.push(r);
    }
    {
      const m = Txt({ id: 'masthead', name: 'SAKIKO TOGAWA', locked: false, text: 'SAKIKO TOGAWA', font: 'din', weight: 700, color: ink, letterSpacing: 3 });
      m.size = fitSize({ font: 'din', weight: 700, text: 'SAKIKO TOGAWA', letterSpacing: 3 }, 960);
      T.remeasure(m); m.x = 58; m.y = 50; L.push(m);
    }
    L.push(Txt({ id: 'name-cn', name: '丰川祥子', locked: false, text: '丰川祥子', font: 'yserif', weight: 900, size: 78, color: ink, letterSpacing: 8, x: 60, y: 196 }));
    L.push(Deco({ id: 'rule-blue', name: '蓝线', variant: 'rule', x: 62, y: 296, w: 54, h: 4, thickness: 4, color: blue }));
    L.push(Txt({ id: 'sub', name: '英文副标', locked: true, text: 'A STUDY IN BLUE · 2026', font: 'mono', size: 14, weight: 700, color: dim, letterSpacing: 2, x: 60, y: 310 }));
    // hero
    const hh = 1020, hw = Math.round(hh * cu.w / cu.h);
    L.push(Img({ id: 'hero', name: '人物 · 原片抠图', src: cu.src, srcW: cu.w, srcH: cu.h, x: 520 - hw / 2, y: 1300 - hh, w: hw, h: hh,
      filter: { hue: -8, sat: 0.72, bright: 0.97, contrast: 1.06, blur: 0, grayscale: 0 },
      tint: { color: blue, amount: 0.1 }, glow: { color: 'rgba(10,16,40,0.38)', blur: 32, alpha: 1 },
      fadeBottom: { height: 140, strength: 0.5 } }));
    // red sticker on disc
    L.push(Deco({ id: 'sticker', name: 'NEW 红贴', variant: 'disc', x: 968, y: 180, w: 68, h: 68, r: 34, color: red, fill: true, label: false }));
    {
      const t = Txt({ id: 'sticker-t', name: 'NEW', locked: true, text: 'NEW', font: 'din', weight: 700, size: 17, color: '#FBEFE9', letterSpacing: 2 });
      centerX(t, 1002); t.y = Math.round(214 - t.h / 2); L.push(t);
    }
    // tracklist right-bottom
    L.push(Txt({ id: 'tl-cap', name: 'SIDE A — TRACKLIST', locked: true, text: 'SIDE A — TRACKLIST', font: 'mono', size: 14, weight: 700, color: blue, letterSpacing: 3, x: 712, y: 1024 }));
    L.push(Txt({ id: 'tracklist', name: '曲目', locked: false, text: '01   Oblivionis（遗忘）\n02   Ave Mujica\n03   假面舞会\n04   蓝调时分\n05   夜曲 · 未寄出的信', font: 'cjk', size: 22, weight: 500, color: ink, lineHeight: 1.85, x: 712, y: 1054 }));
    // bottom-left block
    L.push(Txt({ id: 'blk-title', name: '黑胶蓝调', locked: false, text: '黑胶蓝调', font: 'yserif', weight: 900, size: 58, color: ink, letterSpacing: 4, x: 62, y: 1062, shadow: { color: 'rgba(239,237,230,0.55)', blur: 10, x: 0, y: 0 } }));
    L.push(Txt({ id: 'blk-sub', name: '小字', locked: true, text: '丰川祥子 · 2026 冬', font: 'cjk', size: 21, weight: 600, color: ink, letterSpacing: 2, x: 64, y: 1138 }));
    L.push(Txt({ id: 'blk-mono', name: '唱片信息', locked: true, text: 'CAT. ST-012 · 180G BLUE VINYL\n33⅓ RPM · STEREO · SIDE A', font: 'mono', size: 13, weight: 700, color: dim, lineHeight: 1.75, letterSpacing: 1, x: 64, y: 1174 }));
    // footer
    L.push(Deco({ id: 'rule-foot', name: '页脚细线', variant: 'rule', x: 60, y: 1290, w: 956, h: 1.2, thickness: 1.2, color: ink, opacity: 0.35 }));
    L.push(Txt({ id: 'foot-l', name: '页脚左', locked: true, text: 'POSTER STUDIO — RECORD SERIES 03', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2, x: 60, y: 1300 }));
    {
      const r = Txt({ id: 'foot-r', name: '页脚右', locked: true, text: 'TOGAWA SAKIKO — BLUE HOUR', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1016); r.y = 1300; L.push(r);
    }
    L.push(overlay(0.045, 0, 0.12));
    return s;
  }

  // ====================================================================== 5. 双色孔版（RISOGRAPH）
  function buildRiso() {
    const W = 1080, H = 1440, cu = ASSETS.solo;
    const paper = '#F3EBDD', ink = '#1C2C7A', coral = '#E2394A', dim = '#6D6A78';
    const s = baseScene({
      title: '丰川祥子 · 双色孔版',
      size: { w: W, h: H },
      bg: { style: 'paper', colors: { base: paper, base2: '#EFE4D2', accent: coral, ink, dim }, grain: 0.6 },
      meta: { schemeId: 'riso', template: 'riso' },
    });
    const L = s.layers;
    L.push(Deco({ id: 'block-cobalt', name: '钴蓝底块', variant: 'rect', x: 0, y: 0, w: W, h: 336, color: ink }));
    L.push(Deco({ id: 'block-dots', name: '底块网点', variant: 'dots', x: 0, y: 0, w: W, h: 336, step: 10, size: 2.6, dir: 'down', color: paper, alpha: 0.26 }));
    L.push(Txt({ id: 'top-l', name: '页眉 · RISOGRAPH EDITION', locked: true, text: 'RISOGRAPH EDITION — TWO INKS', font: 'mono', size: 17, weight: 700, color: paper, letterSpacing: 4, x: 60, y: 38 }));
    {
      const r = Txt({ id: 'top-r', name: '页眉右', locked: true, text: 'AVE MUJICA / 2026', font: 'mono', size: 14, weight: 700, color: paper, letterSpacing: 3, opacity: 0.85 });
      rightTo(r, 1020); r.y = 40; L.push(r);
    }
    {
      const m = Txt({ id: 'masthead', name: 'SAKIKO', locked: false, text: 'SAKIKO', font: 'yserif', weight: 900, color: paper, letterSpacing: 4, x: 54, y: 76 });
      m.size = 154; T.remeasure(m); L.push(m);
    }
    L.push(Txt({ id: 'mast2', name: 'TOGAWA', locked: false, text: 'TOGAWA', font: 'din', weight: 700, size: 58, color: coral, letterSpacing: 8, x: 60, y: 248 }));
    {
      const c = Txt({ id: 'mast-cn', name: '丰川祥子（页眉）', locked: false, text: '丰川祥子', font: 'cjk', weight: 900, size: 44, color: paper, letterSpacing: 4, x: 754, y: 256 });
      L.push(c);
    }
    // hero
    const hh = 1120, hw = Math.round(hh * cu.w / cu.h);
    L.push(Img({ id: 'hero', name: '人物 · 原片抠图', src: cu.src, srcW: cu.w, srcH: cu.h, x: 690 - hw / 2, y: 1400 - hh, w: hw, h: hh,
      filter: { hue: -6, sat: 0.55, bright: 1.02, contrast: 1.28, blur: 0, grayscale: 0 },
      tint: { color: ink, amount: 0.1 }, glow: null, fadeBottom: null }));
    // huge two-line misregistered name
    const big = { font: 'yserif', weight: 900, size: 316, letterSpacing: 2, lineHeight: 1.0, text: '丰川\n祥子' };
    L.push(Txt(Object.assign({ id: 'big-coral', name: '大字 · 珊瑚错版', locked: false, color: coral, x: 54, y: 566, opacity: 0.92 }, big)));
    L.push(Txt(Object.assign({ id: 'big-ink', name: '大字 · 丰川祥子', locked: false, color: ink, x: 42, y: 552 }, big)));
    {
      const v = Txt({ id: 'edge-text', name: '右侧竖排小字', locked: true, text: '遗忘的女神 · OBLIVIONIS · 假面之下的独白', font: 'mono', size: 15, weight: 700, color: ink, letterSpacing: 4, opacity: 0.8 });
      v.rotation = 90; v.x = Math.round(1014 - v.w / 2); v.y = Math.round(720 - v.h / 2); L.push(v);
    }
    // halftone veil
    L.push(Deco({ id: 'dots-veil', name: '孔版网点罩层', variant: 'dots', x: 0, y: 0, w: W, h: H, step: 9, size: 2.1, dir: 'flat', color: ink, alpha: 0.13 }));
    // stamp
    L.push(Deco({ id: 'stamp-rings', name: '朱环印', variant: 'ring', x: 858, y: 1158, w: 108, h: 108, r: 52, count: 2, gap: 9, thickness: 2.2, color: coral, rotation: -8 }));
    {
      const st = Txt({ id: 'stamp-txt', name: '印文 忘却', locked: true, text: '忘却', font: 'kai', weight: 400, size: 30, color: coral, vertical: true });
      centerX(st, 912); st.y = Math.round(1212 - st.h / 2); L.push(st);
    }
    // plus registration marks
    L.push(Deco({ id: 'reg-1', name: '套准十字 A', variant: 'plus', x: 28, y: 354, w: 44, h: 44, stepX: 44, stepY: 44, size: 7, color: ink, opacity: 0.55 }));
    L.push(Deco({ id: 'reg-2', name: '套准十字 B', variant: 'plus', x: 990, y: 1330, w: 44, h: 44, stepX: 44, stepY: 44, size: 7, color: ink, opacity: 0.55 }));
    L.push(Deco({ id: 'reg-3', name: '套准十字 C', variant: 'plus', x: 26, y: 28, w: 0, h: 0, stepX: 999, stepY: 999, size: 7, color: paper, opacity: 0.7 }));
    // bottom band
    L.push(Deco({ id: 'band', name: '底部钴蓝条', variant: 'rect', x: 0, y: 1380, w: W, h: 60, color: ink }));
    L.push(Txt({ id: 'band-l', name: '底条左', locked: true, text: 'AVE MUJICA · RISO EDITION · TOGAWA SAKIKO', font: 'mono', size: 15, weight: 700, color: paper, letterSpacing: 3, x: 60, y: 1401 }));
    {
      const r = Txt({ id: 'band-r', name: '底条右', locked: true, text: 'SHEET 05 / 2026', font: 'mono', size: 15, weight: 700, color: paper, letterSpacing: 3 });
      rightTo(r, 1020); r.y = 1401; L.push(r);
    }
    L.push(overlay(0.09, 0.025, 0.08));
    return s;
  }

  // ====================================================================== 6. 红与黑（NOIR 电影海报）
  function buildNoir() {
    const W = 1080, H = 1620, cu = ASSETS.ave;
    const ink = '#F2ECE3', red = '#C8102E', dim = '#9A8E88';
    const s = baseScene({
      title: '丰川祥子 · 红与黑',
      size: { w: W, h: H },
      bg: { style: 'studio', colors: { base: '#0A0A0C', base2: '#150A0C', accent: red, ink, dim }, glowX: 0.5, glowY: 0.42, glowR: 0.72, glow: 1.15, glowColor: '#8E1222', rays: 0.5, rayAngle: 22, rayColor: '#C8102E' },
      meta: { schemeId: 'noir', template: 'noir' },
    });
    const L = s.layers;
    L.push(Deco({ id: 'col-l', name: '暗红立柱 · 左', variant: 'rect', x: 66, y: 540, w: 22, h: 840, color: '#7E0C1C', opacity: 0.6 }));
    L.push(Deco({ id: 'col-r', name: '暗红立柱 · 右', variant: 'rect', x: 992, y: 540, w: 22, h: 840, color: '#7E0C1C', opacity: 0.6 }));
    L.push(Deco({ id: 'halo', name: '血月外环', variant: 'ring', x: 140, y: 370, w: 800, h: 800, r: 392, count: 2, gap: 26, thickness: 1.4, color: 'rgba(200,16,46,0.55)', a0: 190, a1: 350 }));
    {
      const g = Txt({ id: 'ghost', name: '背景字 OBLIVIONIS', locked: true, text: 'OBLIVIONIS', font: 'impact', weight: 400, color: ink, letterSpacing: 2, opacity: 0.2 });
      g.size = fitSize({ font: 'impact', weight: 400, text: 'OBLIVIONIS', letterSpacing: 2 }, 1020);
      T.remeasure(g); g.fillMode = 'none'; g.stroke = { width: 1.8, color: ink };
      centerX(g, 540); g.y = 742; L.push(g);
    }
    // top titles
    {
      const k = Txt({ id: 'kicker', name: '页眉 · A NOIR IN TWO ACTS', locked: true, text: 'AVE MUJICA  ·  A NOIR IN TWO ACTS', font: 'mono', size: 15, weight: 700, color: '#D9CFC4', letterSpacing: 5 });
      centerX(k, 540); k.y = 60; L.push(k);
      const t = Txt({ id: 'name-cn', name: '主标 · 丰川祥子', locked: false, text: '丰川祥子', font: 'yserif', weight: 900, size: 150, color: ink, gradient: ['#FBF5EC', '#D8C7B6'], letterSpacing: 22, shadow: { color: 'rgba(0,0,0,0.65)', blur: 22, x: 0, y: 8 } });
      centerX(t, 540); t.y = 92; L.push(t);
      const sub = Txt({ id: 'sub-cn', name: '副标 · 红与黑', locked: false, text: '红与黑 · 假面之夜', font: 'yserif', weight: 700, size: 36, color: red, letterSpacing: 10 });
      centerX(sub, 540); sub.y = 280; L.push(sub);
      const en = Txt({ id: 'sub-en', name: 'TOGAWA SAKIKO / OBLIVIONIS', locked: true, text: 'TOGAWA SAKIKO   /   OBLIVIONIS', font: 'palat', italic: true, weight: 700, size: 22, color: dim, letterSpacing: 4 });
      centerX(en, 540); en.y = 338; L.push(en);
    }
    L.push(Deco({ id: 'flourish-top', name: '顶部装饰线', variant: 'flourish', x: 290, y: 372, w: 500, h: 24, color: 'rgba(200,16,46,0.85)' }));
    // duo cutout
    const hh = 620, hw = Math.round(hh * cu.w / cu.h);
    L.push(Img({ id: 'hero', name: '人物 · 原片抠图（双人）', src: cu.src, srcW: cu.w, srcH: cu.h, x: 540 - hw / 2, y: 1292 - hh, w: hw, h: hh,
      filter: { hue: -2, sat: 1.02, bright: 0.88, contrast: 1.16, blur: 0, grayscale: 0 },
      tint: { color: '#7A0C18', amount: 0.12 }, glow: { color: red, blur: 26, alpha: 0.5 },
      fadeBottom: { height: 180, strength: 0.7 } }));
    L.push(Deco({ id: 'shade-bottom', name: '底部暗场渐变', variant: 'gradient', x: 0, y: 1210, w: W, h: 410, color: '#050405', dir: 'down', stops: [[0, 0], [0.4, 0.55], [1, 0.96]] }));
    // bottom block
    {
      const tag = Txt({ id: 'tagline', name: '宣传语', locked: false, text: '假面之下，谁在歌唱。', font: 'yserif', weight: 700, size: 34, color: ink, letterSpacing: 8 });
      centerX(tag, 540); tag.y = 1312; L.push(tag);
    }
    L.push(Deco({ id: 'flourish-b', name: '底部分隔饰', variant: 'flourish', x: 350, y: 1372, w: 380, h: 22, color: 'rgba(200,16,46,0.85)' }));
    L.push(Txt({ id: 'credits-1', name: '演职员表 1', locked: true, text: 'DIRECTED BY  AVE MUJICA   ·   MUSIC  TOGAWA SAKIKO   ·   PIANO  OBLIVIONIS', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2, align: 'center', x: 90, y: 1404 }));
    L.push(Txt({ id: 'credits-2', name: '演职员表 2', locked: true, text: 'COSTUME  MASQUERADE COLLECTION   ·   WITH  WAKABA MUTSUMI   ·   SOUND  BLUE HOUR', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2, align: 'center', x: 90, y: 1428 }));
    L.push(Txt({ id: 'credits-3', name: '主演', locked: true, text: '主演  丰川祥子 / 若叶睦   ·   2026.12.21   ·   MASQUERADE HALL', font: 'cjk', size: 16, weight: 600, color: ink, letterSpacing: 3, opacity: 0.75, align: 'center', x: 90, y: 1456 }));
    // seal
    L.push(Deco({ id: 'seal-disc', name: '红印', variant: 'disc', x: 906, y: 1310, w: 84, h: 84, r: 42, color: '#C8102E', fill: true, label: false, outline: true, outlineColor: 'rgba(242,236,227,0.5)', outlineWidth: 1.4 }));
    {
      const ch = Txt({ id: 'seal-char', name: '印文 夜', locked: true, text: '夜', font: 'kai', weight: 400, size: 42, color: '#F6EEDF' });
      centerX(ch, 948); ch.y = Math.round(1352 - ch.h / 2); L.push(ch);
    }
    L.push(Deco({ id: 'rule-foot', name: '页脚细线', variant: 'rule', x: 64, y: 1486, w: 952, h: 1.2, thickness: 1.2, color: ink, opacity: 0.26 }));
    L.push(Deco({ id: 'barcode', name: '条码', variant: 'barcode', x: 64, y: 1502, w: 120, h: 46, color: ink, opacity: 0.85, code: 'NOIR-0212-ACT2' }));
    L.push(Txt({ id: 'barcode-lb', name: '条码编号', locked: true, text: 'NOIR-0212-ACT2', font: 'mono', size: 11, weight: 700, color: dim, letterSpacing: 2, x: 64, y: 1554 }));
    {
      const r = Txt({ id: 'foot-r', name: '页脚右', locked: true, text: 'A FILM BY AVE MUJICA · 02', font: 'mono', size: 13, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1016); r.y = 1512; L.push(r);
    }
    L.push(Txt({ id: 'foot-l', name: '页脚左', locked: true, text: 'RED & BLACK  ·  POSTER STUDIO FILM SERIES 06', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2, x: 64, y: 1572 }));
    {
      const r = Txt({ id: 'foot-r2', name: '页脚右 2', locked: true, text: 'TOGAWA SAKIKO — 丰川祥子', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1016); r.y = 1572; L.push(r);
    }
    L.push(overlay(0.12, 0.02, 0.56));
    return s;
  }

  // ====================================================================== 7. 白昼 · 向阳处（原片全幅相片卡）
  function buildDaylight() {
    const W = 1080, H = 1620, ph = ASSETS.bench;
    const ink = '#24312C', sage = '#5F7F66', dim = '#7E867D', terra = '#C57855';
    const s = baseScene({
      title: '丰川祥子 · 白昼',
      size: { w: W, h: H },
      bg: { style: 'paper', colors: { base: '#EDE8DC', base2: '#DCD3C1', accent: sage, ink, dim }, grain: 0.55 },
      meta: { schemeId: 'daylight', template: 'daylight' },
    });
    const L = s.layers;
    // header
    L.push(Txt({ id: 'name-cn', name: '主标 · 丰川祥子', locked: false, text: '丰川祥子', font: 'yserif', weight: 900, size: 104, color: ink, letterSpacing: 6, x: 62, y: 48 }));
    {
      const w = Txt({ id: 'with', name: 'with 若叶睦', locked: true, text: 'with 若叶睦', font: 'yserif', weight: 600, size: 32, color: ink, letterSpacing: 3 });
      rightTo(w, 1018); w.y = 66; L.push(w);
      const d = Txt({ id: 'kicker', name: '白昼篇', locked: true, text: '白昼篇 · DAYLIGHT', font: 'mono', size: 15, weight: 700, color: dim, letterSpacing: 3 });
      rightTo(d, 1018); d.y = 116; L.push(d);
    }
    L.push(Deco({ id: 'rule-top', name: '顶部分隔线', variant: 'rule', x: 64, y: 178, w: 952, h: 1.3, thickness: 1.3, color: ink, opacity: 0.32 }));
    // photo card
    L.push(Deco({ id: 'paper-back', name: '相纸白边', variant: 'rect', x: 138, y: 204, w: 804, h: 1080, radius: 3, color: '#FBFAF4', rotation: -1.1 }));
    L.push(Img({ id: 'hero', name: '人物 · 原片全幅（未重绘）', src: ph.src, srcW: ph.w, srcH: ph.h, x: 150, y: 216, w: 780, h: 1056, rotation: -1.1, radius: 2, fit: 'cover', focusY: 0.52,
      filter: { hue: 0, sat: 0.9, bright: 1.02, contrast: 0.97, blur: 0, grayscale: 0 },
      tint: { color: '#F1E5D0', amount: 0.04 }, glow: { color: 'rgba(46,38,26,0.36)', blur: 30, alpha: 1 }, fadeBottom: null }));
    L.push(Deco({ id: 'tape-1', name: '纸胶带 · 左', variant: 'rect', x: 148, y: 190, w: 122, h: 32, radius: 1, rotation: -36, color: 'rgba(197,120,85,0.62)' }));
    L.push(Deco({ id: 'tape-2', name: '纸胶带 · 右', variant: 'rect', x: 860, y: 196, w: 122, h: 32, radius: 1, rotation: 34, color: 'rgba(197,120,85,0.62)' }));
    // right vertical
    {
      const v = Txt({ id: 'edge-text', name: '右侧竖排小字', locked: true, text: '白昼のひととき · A DAYLIGHT INTERLUDE', font: 'mono', size: 15, weight: 700, color: dim, letterSpacing: 5, opacity: 0.85 });
      v.rotation = 90; v.x = Math.round(990 - v.w / 2); v.y = Math.round(760 - v.h / 2); L.push(v);
    }
    // stamp
    L.push(Deco({ id: 'stamp-rings', name: '白昼印环', variant: 'ring', x: 846, y: 1308, w: 88, h: 88, r: 42, count: 2, gap: 7, thickness: 1.6, color: terra, rotation: 8 }));
    {
      const st = Txt({ id: 'stamp-txt', name: '印文 白昼', locked: true, text: '白昼', font: 'kai', weight: 400, size: 26, color: terra, vertical: true });
      centerX(st, 890); st.y = Math.round(1352 - st.h / 2); L.push(st);
    }
    // bottom block
    L.push(Txt({ id: 'title-big', name: '向阳处', locked: false, text: '向阳处', font: 'yserif', weight: 900, size: 96, color: ink, letterSpacing: 10, x: 62, y: 1300, shadow: { color: 'rgba(255,255,255,0.5)', blur: 12, x: 0, y: 0 } }));
    L.push(Txt({ id: 'sub-cn', name: '副标', locked: false, text: '午后三点，长椅、树影，与并肩的人。', font: 'cjk', size: 28, weight: 500, color: ink, letterSpacing: 1, opacity: 0.9, x: 64, y: 1428 }));
    L.push(Txt({ id: 'line-mono', name: '场景小字', locked: true, text: 'SCENE 03 — PLAZA BENCH · 04:12 PM · NATURAL LIGHT', font: 'mono', size: 14, weight: 700, color: dim, letterSpacing: 2, x: 64, y: 1480 }));
    L.push(Deco({ id: 'rule-foot', name: '页脚细线', variant: 'rule', x: 64, y: 1516, w: 952, h: 1.2, thickness: 1.2, color: ink, opacity: 0.35 }));
    L.push(Txt({ id: 'foot-l', name: '页脚左', locked: true, text: 'POSTER STUDIO · DAYLIGHT SERIES 07', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2, x: 64, y: 1528 }));
    {
      const r = Txt({ id: 'foot-r', name: '页脚右', locked: true, text: 'TOGAWA SAKIKO × WAKABA MUTSUMI', font: 'mono', size: 12, weight: 700, color: dim, letterSpacing: 2 });
      rightTo(r, 1016); r.y = 1528; L.push(r);
    }
    L.push(Deco({ id: 'flourish-b', name: '底部分隔饰', variant: 'flourish', x: 64, y: 1550, w: 300, h: 18, color: terra, opacity: 0.85 }));
    L.push(overlay(0.07, 0, 0.1));
    return s;
  }

  // ====================================================================== 管理员 trio (endfield operator template)
  function buildAdmin(kind) {
    let sc;
    if (kind === 'solo') {
      sc = T.buildOperatorScene({ cutout: { src: ASSETS.solo.src, w: ASSETS.solo.w, h: ASSETS.solo.h }, source: 'assets/sources/sakiko_solo.jpg', title: '管理员', titleEn: 'ENDMINISTRATOR', serial: '02-0928' });
    } else if (kind === 'ave') {
      sc = T.buildOperatorScene({ cutout: { src: ASSETS.ave.src, w: ASSETS.ave.w, h: ASSETS.ave.h }, source: 'assets/sources/sakiko_ave.jpg', title: '管理员', titleEn: 'ENDMINISTRATOR', serial: '02-0929' });
    } else {
      sc = T.buildOperatorScene({ fullPhoto: { src: ASSETS.bench.src, w: ASSETS.bench.w, h: ASSETS.bench.h }, source: 'assets/sources/sakiko_bench.jpg', title: '管理员', titleEn: 'ENDMINISTRATOR', serial: '02-0930' });
    }
    const id = 'admin-' + kind;
    sc.meta = Object.assign({}, sc.meta, { schemeId: id, template: 'operator' });
    return sc;
  }

  // ====================================================================== registry
  const SCHEMES = [
    { id: 'opera', group: '丰川祥子 · 主题海报', file: 'sakiko_01_opera', title: '假面歌剧 · Oblivionis', en: 'MASQUERADE OPERA', photo: '蓝裙立绘（抠图）', size: [1080, 1620],
      desc: '午夜深蓝 × 鎏金衬线：月轮、光带琴键、朱印与竖排「丰川祥子」。人物为原片抠图，冷调压暗；全幅 2:3 歌剧海报。', theme: '深蓝 / 金 / 哥特衬线', build: buildOpera },
    { id: 'editorial', group: '丰川祥子 · 主题海报', file: 'sakiko_02_editorial', title: '蓝调杂志 · COVER STORY', en: 'EDITORIAL COVER', photo: '蓝裙立绘（抠图）', size: [1080, 1350],
      desc: '冷灰纸感 × 钴蓝：超大刊名 SAKIKO 压顶、期号蓝章、封面人物栏、条码定价，4:5 杂志封面。', theme: '冷灰纸 / 钴蓝 / 瑞士杂志', build: buildEditorial },
    { id: 'spotlight', group: '丰川祥子 · 主题海报', file: 'sakiko_03_spotlight', title: '夜之舞台 · SPOTLIGHT', en: 'LIVE STAGE · ACT II', photo: '蓝裙立绘（抠图）', size: [1080, 1620],
      desc: '双束追光 × 冰蓝夜台：聚光锥、光环、描边巨字与票根条码；人物强冷蓝局部改色（高对比舞台感）。', theme: '夜蓝 / 冰光 / 演出', build: buildSpotlight },
    { id: 'vinyl', group: '丰川祥子 · 主题海报', file: 'sakiko_04_vinyl', title: '黑胶蓝调 · BLUE HOUR', en: '33⅓ RPM · SIDE A', photo: '蓝裙立绘（抠图）', size: [1080, 1350],
      desc: '米白纸 × 钴蓝黑胶：大唱片纹路托住人物，A 面曲目表、红贴纸与唱片编号，4:5 极简唱片封套。', theme: '米白 / 钴蓝 / 唱片', build: buildVinyl },
    { id: 'riso', group: '丰川祥子 · 主题海报', file: 'sakiko_05_riso', title: '双色孔版 · RISOGRAPH', en: 'TWO INKS · TWO INK PRESS', photo: '蓝裙立绘（抠图）', size: [1080, 1440],
      desc: '钴蓝 × 珊瑚红双色孔版：标题与巨字故意错版重影、整版网点罩层、套准十字与朱环印，3:4 印刷海报。', theme: '纸白 / 钴蓝 / 珊瑚红', build: buildRiso },
    { id: 'noir', group: '丰川祥子 · 主题海报', file: 'sakiko_06_noir', title: '红与黑 · NOIR', en: 'A NOIR IN TWO ACTS', photo: '红黑双人（抠图）', size: [1080, 1620],
      desc: '纯黑 × 猩红电影海报：双人抠图横幅居中、血月外环、暗红立柱、演职员表与红印；人物局部叠红。', theme: '黑 / 猩红 / 电影片头', build: buildNoir },
    { id: 'daylight', group: '丰川祥子 · 主题海报', file: 'sakiko_07_daylight', title: '白昼 · 向阳处', en: 'A DAYLIGHT INTERLUDE', photo: '长椅双人（原片全幅）', size: [1080, 1620],
      desc: '暖纸 × 鼠尾草绿：长椅原片做成贴胶带的相片卡（不抠图、不重绘），配「向阳处」衬线标题与白昼手章。', theme: '暖纸 / 鼠尾草 / 手帐', build: buildDaylight },
    { id: 'admin-solo', group: '管理员 · 原版式试做', file: 'admin_01_solo', title: '管理员 · 蓝裙立绘', en: 'ENDFIELD OPERATOR', photo: '蓝裙立绘（抠图）', size: [1080, 1620],
      desc: '沿用图 2 的终末地「干员档案」版式，人物换成图 3 之外的三张祥子原片，文字仍是「管理员 / ENDMINISTRATOR」。', theme: '石墨 / 警示黄 / 科技', build: () => buildAdmin('solo') },
    { id: 'admin-ave', group: '管理员 · 原版式试做', file: 'admin_02_ave', title: '管理员 · 红黑双人', en: 'ENDFIELD OPERATOR', photo: '红黑双人（抠图）', size: [1080, 1620],
      desc: '同一版式套入横幅双人抠图：自动适配宽幅构图（人物上移、下方留出标题区）。', theme: '石墨 / 警示黄 / 科技', build: () => buildAdmin('ave') },
    { id: 'admin-bench', group: '管理员 · 原版式试做', file: 'admin_03_bench', title: '管理员 · 长椅原片全幅', en: 'ENDFIELD OPERATOR', photo: '长椅双人（原片全幅）', size: [1080, 1620],
      desc: '长椅实景整幅压暗做底图（不抠图、不重绘人物），叠上干员档案标题与能量光带。', theme: '石墨 / 警示黄 / 科技', build: () => buildAdmin('bench') },
  ];

  function build(id) {
    const sc = SCHEMES.find(x => x.id === id);
    if (!sc) throw new Error('unknown scheme: ' + id);
    const s = sc.build();
    s.scheme = { id: sc.id, group: sc.group, file: sc.file, title: sc.title, en: sc.en, desc: sc.desc, theme: sc.theme, photo: sc.photo };
    s.meta.schemeId = sc.id;
    s.meta.schemeFile = sc.file;
    return s;
  }

  global.PosterThemes = { SCHEMES, build, ASSETS };
})(typeof window !== 'undefined' ? window : globalThis);
