/* Poster Studio — scene templates + smart layout.
 * Scene = { title, size:{w,h}, bg:{...}, layers:[...] }
 * Coordinates are in canvas px; layer.x/y = top-left of the (unrotated) box,
 * rotation happens around the box centre.
 */
(function (global) {
  'use strict';
  const R = global.PosterRender;

  const PALETTES = {
    endfield: { name: '终末地黄', accent: '#F2E51C', base: '#101517', base2: '#182024', ink: '#F4F3EE', dim: '#93A0A2' },
    ice: { name: '冰蓝', accent: '#4FD8FF', base: '#0C1318', base2: '#13212B', ink: '#F1F7FA', dim: '#8FA6B2' },
    magenta: { name: '品红', accent: '#FF3D9A', base: '#150C12', base2: '#22121C', ink: '#FAF1F5', dim: '#B195A4' },
    amber: { name: '琥珀橙', accent: '#FF8A2B', base: '#141009', base2: '#221A10', ink: '#FBF5EC', dim: '#B3A18B' },
    mint: { name: '薄荷', accent: '#5CF2B6', base: '#0B1412', base2: '#112220', ink: '#F0FBF6', dim: '#8FB3A6' },
    crimson: { name: '猩红', accent: '#FF4B3E', base: '#140D0D', base2: '#211313', ink: '#FBF2F0', dim: '#B39793' },
  };

  // ---------------------------------------------------------------- helpers
  function textLayer(o) {
    const L = Object.assign({
      type: 'text', name: '文字', visible: true, locked: false, opacity: 1, blend: 'normal',
      x: 0, y: 0, rotation: 0, text: '文字', font: 'cjk', size: 32, weight: 600, color: '#F4F3EE',
      letterSpacing: 0, lineHeight: 1.12, align: 'left', italic: false, skew: 0, stretchX: 1,
    }, o);
    const m = R.measureTextLayer(L);
    L.w = m.w; L.h = m.h;
    return L;
  }
  function rightAlign(L, rightX) { L.x = rightX - L.w; return L; }
  function centerX(L, cx) { L.x = cx - L.w / 2; return L; }
  function remeasure(L) { const m = R.measureTextLayer(L); L.w = m.w; L.h = m.h; return L; }

  // ---------------------------------------------------------------- arcs / shards per layout
  function makeArcs(hx, top, Hh, W) {
    const cx = hx, cy = top + Hh * 0.46;
    const back = [
      // long swoosh: left flank -> over the top -> upper right
      { cx: cx - W * 0.03, cy: cy - Hh * 0.08, rx: W * 0.470, ry: Hh * 0.400, rot: -30, a0: 160, a1: 241, w: 38, alpha: 0.80, glow: 34 },
      // right flank counter-swoosh
      { cx: cx + W * 0.05, cy: cy - Hh * 0.03, rx: W * 0.420, ry: Hh * 0.360, rot: 38, a0: -26, a1: 52, w: 22, alpha: 0.72, glow: 26 },
      // thin crest sweeping across the top
      { cx: cx - W * 0.02, cy: cy - Hh * 0.20, rx: W * 0.540, ry: Hh * 0.210, rot: -13, a0: 196, a1: 304, w: 9, alpha: 0.60, glow: 20 },
      // lower right accent arc
      { cx: cx + W * 0.08, cy: cy + Hh * 0.15, rx: W * 0.350, ry: Hh * 0.180, rot: 24, a0: 2, a1: 88, w: 7, alpha: 0.62, glow: 16 },
      // faint lower-left echo
      { cx: cx - W * 0.06, cy: cy + Hh * 0.20, rx: W * 0.460, ry: Hh * 0.150, rot: -18, a0: 148, a1: 196, w: 5, alpha: 0.5, glow: 14 },
    ];
    const front = [
      // thin energy wisp crossing the torso (front of the cutout)
      { cx: cx + W * 0.05, cy: cy + Hh * 0.07, rx: W * 0.400, ry: Hh * 0.105, rot: -27, a0: 12, a1: 66, w: 8, alpha: 0.9, glow: 16 },
      { cx: cx - W * 0.03, cy: cy + Hh * 0.13, rx: W * 0.460, ry: Hh * 0.080, rot: -22, a0: 198, a1: 236, w: 4.5, alpha: 0.7, glow: 12 },
    ];
    return { back, front };
  }

  // ---------------------------------------------------------------- main template
  function buildOperatorScene(opts) {
    opts = opts || {};
    const cutout = opts.cutout || { src: 'assets/cutouts/cutout_clean.webp', w: 1080, h: 1620 };
    const W = 1080, H = 1620;
    const pal = Object.assign({}, PALETTES.endfield, opts.palette || {});
    const title = opts.title || '管理员';
    const titleEn = opts.titleEn || 'ENDMINISTRATOR';
    const brandEn = opts.brandEn || 'ENDFIELD INDUSTRIES';
    const serial = opts.serial || '01-0928';

    const bg = {
      style: 'endfield', colors: { base: pal.base, base2: pal.base2, accent: pal.accent, ink: pal.ink, dim: pal.dim },
      glowX: 0.565, glowY: 0.47, glowR: 0.62, glow: 1, grid: 108,
    };

    const scene = {
      title: `${title} · 干员档案`,
      size: { w: W, h: H },
      bg,
      meta: { template: 'endfield-operator', source: opts.source || '', cutout: cutout.src, createdAt: Date.now() },
      layers: [],
    };

    // 1. ghost word behind hero
    let ghost = textLayer({ id: 'ghost', name: '背景水印 OPERATOR', locked: true, text: 'OPERATOR', font: 'black', size: 236, weight: 900, color: pal.ink, letterSpacing: 8, opacity: 0.11 });
    ghost.fillMode = 'none'; ghost.stroke = { width: 1.2, color: pal.ink }; ghost.blend = 'normal';
    centerX(ghost, W / 2 + 6); ghost.y = 640;
    scene.layers.push(ghost);

    const arcs = makeArcs(610, 372, 1248, W);
    scene.layers.push({ id: 'ribbons-back', name: '能量光带 · 后', type: 'deco', variant: 'ribbons', visible: true, locked: true, opacity: 1, blend: 'normal', x: 0, y: 0, w: W, h: H, arcs: arcs.back });
    scene.layers.push({ id: 'shards-back', name: '飞散碎片 · 后', type: 'deco', variant: 'shards', visible: true, locked: true, opacity: 0.95, blend: 'normal', x: 0, y: 0, w: W, h: H, area: { x: 70, y: 480, w: 1000, h: 860 }, count: 16, size: 27, seed: 9208 });

    // 2. hero cutout (the only "person" layer — never regenerated, only matted / graded / framed)
    let heroLayer;
    if (opts.fullPhoto) {
      heroLayer = {
        id: 'hero', name: '人物 · 原片全幅（未重绘）', type: 'image', src: opts.fullPhoto.src,
        visible: true, locked: false, opacity: 1, blend: 'normal', rotation: 0,
        x: 0, y: 0, w: W, h: H, srcW: opts.fullPhoto.w, srcH: opts.fullPhoto.h, fit: 'cover', focusY: opts.focusY === undefined ? 0.42 : opts.focusY,
        filter: { hue: -5, sat: 0.42, bright: 0.64, contrast: 1.2, blur: 0, grayscale: 0 },
        tint: { color: '#08141C', amount: 0.4 }, glow: null,
        fadeBottom: { height: 700, strength: 0.86 }, flipX: false, flipY: false, radius: 0,
      };
    } else {
      const Hh = opts.heroH || 1248;
      const aspect = cutout.w / cutout.h;
      const Ww = Hh * aspect;
      heroLayer = {
        id: 'hero', name: '人物 · 原片抠图', type: 'image', src: cutout.src,
        visible: true, locked: false, opacity: 1, blend: 'normal', rotation: 0,
        x: 610 - Ww / 2, y: H - Hh, w: Ww, h: Hh,
        srcW: cutout.w, srcH: cutout.h,
        filter: { hue: -6, sat: 0.84, bright: 0.97, contrast: 1.07, blur: 0, grayscale: 0 },
        tint: { color: pal.accent, amount: 0.05 },
        glow: { color: pal.accent, blur: 20, alpha: 0.5 },
        fadeBottom: { height: 430, strength: 0.86 },
        flipX: false, flipY: false, radius: 0,
      };
    }
    scene.layers.push(heroLayer);

    // 3. bottom legibility shade
    scene.layers.push({ id: 'shade-bottom', name: '底部暗场渐变', type: 'deco', variant: 'gradient', visible: true, locked: true, opacity: 1, blend: 'normal', x: 0, y: 1080, w: W, h: 540, color: '#050708', dir: 'down', stops: [[0, 0], [0.42, 0.42], [0.72, 0.86], [1, 0.94]] });
    // 4. front energy streaks + shards
    scene.layers.push({ id: 'ribbons-front', name: '能量光带 · 前', type: 'deco', variant: 'ribbons', visible: true, locked: true, opacity: 1, blend: 'normal', x: 0, y: 0, w: W, h: H, arcs: arcs.front });
    scene.layers.push({ id: 'shards-front', name: '飞散碎片 · 前', type: 'deco', variant: 'shards', visible: true, locked: true, opacity: 0.9, blend: 'normal', x: 0, y: 0, w: W, h: H, area: { x: 110, y: 1040, w: 900, h: 420 }, count: 5, size: 21, seed: 4417 });

    // 5. frame + corner brackets
    scene.layers.push({ id: 'frame', name: '版心框 / 角标', type: 'deco', variant: 'frame', visible: true, locked: true, opacity: 1, blend: 'normal', x: 40, y: 40, w: W - 80, h: H - 80, len: 44, thickness: 5, outset: 14 });

    // 6. right-edge vertical slug
    let edge = textLayer({ id: 'edge-text', name: '右侧竖排小字', locked: true, text: '终末地工业  ·  ENDFIELD INDUSTRIES  ·  TALOS-II', font: 'mono', size: 16, weight: 700, color: pal.dim, letterSpacing: 5, opacity: 0.55 });
    centerX(edge, 0); // temp
    edge.x = (W - 58) - edge.w / 2; edge.y = 760 - edge.h / 2; edge.rotation = 90;
    scene.layers.push(edge);

    // 7. top header
    scene.layers.push({ id: 'brand-mark', name: '品牌色块', type: 'deco', variant: 'rect', visible: true, locked: true, opacity: 1, blend: 'normal', x: 86, y: 62, w: 10, h: 28, color: pal.accent });
    scene.layers.push(textLayer({ id: 'brand-cn', name: '页眉 · 终末地工业', locked: true, text: '终末地工业', font: 'cjk', size: 28, weight: 900, color: pal.ink, letterSpacing: 5, x: 108, y: 54 }));
    scene.layers.push(textLayer({ id: 'brand-en', name: '页眉 · ENDFIELD INDUSTRIES', locked: true, text: brandEn, font: 'mono', size: 14, weight: 700, color: pal.dim, letterSpacing: 4, x: 110, y: 94 }));
    let metaR = textLayer({ id: 'top-meta', name: '页眉右 · 档案', locked: true, text: 'TALOS-II  //  OPERATOR FILE', font: 'mono', size: 18, weight: 700, color: pal.ink, letterSpacing: 2, opacity: 0.86 });
    rightAlign(metaR, 968); metaR.y = 58;
    scene.layers.push(metaR);

    // 8. big title
    const titleSpec = { font: 'black', weight: 900, letterSpacing: 0, text: 'ENDFIELD' };
    const tsize = R.fitFontSize(Object.assign({}, titleSpec, { size: 100 }), 956);
    scene.layers.push(textLayer(Object.assign({ id: 'title-main', name: '主标题 ENDFIELD', locked: false, x: 62, y: 92, size: tsize, color: pal.ink, gradient: ['#FCFCF7', '#D9DDD8'], shadow: { color: 'rgba(0,0,0,0.55)', blur: 22, x: 0, y: 8 } }, titleSpec)));

    // 9. kicker block under the title
    scene.layers.push(textLayer({ id: 'kicker', name: '副标 · WELCOME BACK,', text: 'WELCOME BACK,', font: 'mono', size: 21, weight: 700, color: pal.accent, letterSpacing: 3, x: 68, y: 282 }));
    scene.layers.push(textLayer({ id: 'welcome', name: '欢迎回来，管理员', text: '欢迎回来，管理员', font: 'cjk', size: 30, weight: 800, color: pal.ink, letterSpacing: 2, x: 68, y: 311 }));
    scene.layers.push(textLayer({ id: 'auth', name: '认证小字', text: 'OPERATOR AUTHENTICATION  ·  权限等级 Ω', font: 'mono', size: 15, weight: 700, color: pal.dim, letterSpacing: 2, x: 68, y: 352 }));

    // 10. bottom-left hero typography
    scene.layers.push({ id: 'stars', name: '★★★★★ 星级', type: 'deco', variant: 'stars', visible: true, locked: true, opacity: 1, blend: 'normal', x: 70, y: 1192, w: 260, h: 28, count: 5, size: 26, gap: 12, color: pal.accent });
    const nameCn = textLayer({ id: 'name-cn', name: '主标题 · 管理员', locked: false, text: title, font: 'cjk', size: 162, weight: 900, color: pal.ink, letterSpacing: 8, gradient: ['#FFFFFF', '#E4E7E2'], shadow: { color: 'rgba(0,0,0,0.6)', blur: 26, x: 0, y: 10 }, x: 62, y: 1232 });
    scene.layers.push(nameCn);
    const nameEn = textLayer({ id: 'name-en', name: '英文名 ENDMINISTRATOR', locked: false, text: titleEn, font: 'black', size: 58, weight: 900, color: pal.accent, letterSpacing: 3, glow: { color: pal.accent, blur: 16 }, x: 68, y: 1418 });
    scene.layers.push(nameEn);
    scene.layers.push(textLayer({ id: 'corp', name: '落款 · 终末地工业', locked: false, text: '终末地工业   ENDFIELD INDUSTRIES', font: 'cjk', size: 27, weight: 700, color: pal.ink, letterSpacing: 3, opacity: 0.93, x: 72, y: 1494 }));

    // 11. barcode block (right)
    scene.layers.push({ id: 'barcode', name: '条码', type: 'deco', variant: 'barcode', visible: true, locked: true, opacity: 0.92, blend: 'normal', x: 896, y: 1412, w: 118, h: 56, color: pal.ink, code: 'ENDF-' + serial });
    let bcLabel = textLayer({ id: 'barcode-label', name: '条码编号', locked: true, text: 'ENDF ' + serial + ' A', font: 'mono', size: 13, weight: 700, color: pal.ink, letterSpacing: 1.5, opacity: 0.8 });
    centerX(bcLabel, 896 + 59); bcLabel.y = 1474;
    scene.layers.push(bcLabel);

    // 12. footer rule + slugs
    scene.layers.push({ id: 'rule-foot', name: '页脚细线', type: 'deco', variant: 'rule', visible: true, locked: true, opacity: 1, blend: 'normal', x: 64, y: 1562, w: 952, h: 1.4, thickness: 1.4, color: pal.ink });
    scene.layers[scene.layers.length - 1].opacity = 0.3;
    scene.layers.push(textLayer({ id: 'foot-left', name: '页脚左', locked: true, text: `//  TALOS-II  ·  PROFILE ${serial}`, font: 'mono', size: 16, weight: 700, color: pal.ink, letterSpacing: 2, opacity: 0.72, x: 76, y: 1578 }));
    let fr = textLayer({ id: 'foot-right', name: '页脚右', locked: true, text: 'OPERATOR PROFILE', font: 'mono', size: 16, weight: 700, color: pal.ink, letterSpacing: 2, opacity: 0.72 });
    rightAlign(fr, 972); fr.y = 1578;
    scene.layers.push(fr);

    // 13. grain / scanline / vignette overlay
    scene.layers.push({ id: 'overlay', name: '质感叠加（噪点/扫描线/暗角）', type: 'deco', variant: 'overlay', visible: true, locked: true, opacity: 1, blend: 'normal', x: 0, y: 0, w: W, h: H, grain: 0.07, scanline: 0.035, vignette: 0.42 });

    applyOperatorLayout(scene, opts.variant || 'right');
    return scene;
  }

  /** Re-flow everything that depends on the hero position. */
  function applyOperatorLayout(scene, variant) {
    const W = scene.size.w, H = scene.size.h;
    const get = id => scene.layers.find(l => l.id === id);
    const hero = get('hero');
    if (!hero) return scene;
    const accent = scene.bg.colors.accent;

    const asc = (hero.srcW && hero.srcH) ? hero.srcW / hero.srcH : hero.w / hero.h;
    let Hh, hx, top, wide = false, cover = false;
    if (hero.fit === 'cover') {
      cover = true;
      hero.x = 0; hero.y = 0; hero.w = W; hero.h = H;
      hx = W * 0.5; top = H * 0.34; Hh = H * 0.55;
      scene.bg.glowX = 0.5; scene.bg.glowY = 0.56;
    } else if (asc > 1.05) {
      // wide cutout (duo): fit by width and lift above the bottom type block
      wide = true;
      const Ww = Math.min(W * 0.86, 920);
      Hh = Ww / asc;
      hx = (variant === 'left' ? 0.42 : 0.5) * W;
      hero.w = Math.round(Ww); hero.h = Math.round(Hh);
      hero.x = Math.round(hx - Ww / 2);
      hero.y = Math.round(H - 340 - Hh);
      top = hero.y;
      scene.bg.glowX = hx / W; scene.bg.glowY = (hero.y + Hh * 0.46) / H;
      const sh = get('shade-bottom'); if (sh) { sh.y = 1180; sh.h = 460; }
    } else {
      // tall / portrait cutout
      Hh = Math.min(1248, (W * 0.94) / asc);
      const Ww = Hh * asc;
      const heroCenter = variant === 'left' ? 0.425 : variant === 'center' ? 0.5 : 0.565;
      hx = heroCenter * W;
      hero.w = Math.round(Ww); hero.h = Math.round(Hh);
      hero.x = Math.round(hx - Ww / 2);
      hero.y = Math.round(H - Hh);
      top = hero.y;
      scene.bg.glowX = heroCenter; scene.bg.glowY = 0.47;
    }

    const arcs = makeArcs(hx, top, Hh, W);
    const rb = get('ribbons-back'), rf = get('ribbons-front');
    if (rb) rb.arcs = arcs.back;
    if (rf) rf.arcs = arcs.front;

    const sb = get('shards-back'), sf = get('shards-front');
    if (sb) sb.area = { x: hx - W * 0.52, y: top + Hh * 0.06, w: W * 1.0, h: Hh * 0.80 };
    if (sf) sf.area = { x: hx - W * 0.47, y: top + Hh * 0.56, w: W * 0.94, h: Hh * 0.40 };

    const ghost = get('ghost');
    if (ghost) {
      centerX(ghost, hx + 6);
      ghost.y = wide ? 396 : (cover ? 640 : top + Hh * 0.43);
    }

    // when the hero stands on the left, move the bottom typography to the right side
    if (variant === 'left') {
      const rx = W - 64;
      const alignRight = (id, right, y) => { const L = get(id); if (L) { if (y !== undefined) L.y = y; L.x = right - L.w; } };
      const stars = get('stars'); if (stars) stars.x = rx - (stars.count * (stars.size + stars.gap) - stars.gap);
      alignRight('name-cn', rx - 6); alignRight('name-en', rx - 2); alignRight('corp', rx - 8);
      const bc = get('barcode'); if (bc) bc.x = 66; const bl = get('barcode-label'); if (bl) centerX(bl, 66 + 59);
    }
    return scene;
  }

  /** Cycle an existing layer's pack — used for smart layout of arbitrary projects. */
  function applyPalette(scene, key) {
    const pal = PALETTES[key];
    if (!pal) return;
    const c = scene.bg.colors;
    c.base = pal.base; c.base2 = pal.base2; c.ink = pal.ink; c.dim = pal.dim;
    setAccent(scene, pal.accent, c.accent);
    c.accent = pal.accent;
  }

  /** Change the accent colour and carry every layer that used the old accent along. */
  function setAccent(scene, next, prev) {
    prev = (prev || scene.bg.colors.accent);
    const old = R.hexToRgb(prev).join(','), nxt = R.hexToRgb(next).join(',');
    scene.bg.colors.accent = next;
    const walk = (o) => {
      if (!o || typeof o !== 'object') return o;
      if (Array.isArray(o)) return o.map(walk);
      const out = {};
      for (const k in o) out[k] = walk(o[k]);
      return out;
    };
    // replace hex accent occurrences inside layer colours / glows / arcs (not on the hero image itself)
    const replaceStr = (v) => (typeof v === 'string' && v.toLowerCase() === prev.toLowerCase()) ? next : v;
    const visit = (obj) => {
      for (const k in obj) {
        const v = obj[k];
        if (typeof v === 'string') {
          if (v.toLowerCase() === prev.toLowerCase()) obj[k] = next;
          else if (v.includes('rgba(' + old + ',')) obj[k] = v.split('rgba(' + old + ',').join('rgba(' + nxt + ',');
        } else if (v && typeof v === 'object') visit(v);
      }
    };
    for (const L of scene.layers) {
      if (L.id === 'hero') {
        if (L.glow) { L.glow.color = next; }
        if (L.tint) { L.tint.color = next; }
        continue;
      }
      visit(L);
    }
  }

  global.PosterTemplates = { PALETTES, buildOperatorScene, applyOperatorLayout, applyPalette, setAccent, textLayer, remeasure, rightAlign, centerX };
})(typeof window !== 'undefined' ? window : globalThis);
