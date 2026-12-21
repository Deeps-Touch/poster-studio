/* Poster Studio — layered renderer (Canvas 2D).
 * Draws a scene { size, bg, layers } deterministically; used by the editor,
 * preview, PNG export and layered PSD export.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- utils
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function rad(d) { return d * Math.PI / 180; }

  function hexToRgb(hex) {
    let h = String(hex || '#000').trim().replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const f = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + f(r) + f(g) + f(b);
  }
  function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
  function mix(hexA, hexB, t) {
    const a = hexToRgb(hexA), b = hexToRgb(hexB);
    return rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  }
  function shade(hex, amt) { return amt >= 0 ? mix(hex, '#ffffff', amt) : mix(hex, '#000000', -amt); }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- fonts
  const FONT_STACKS = {
    cjk: '"NotoSC", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif',
    black: '"ArialBlack", "Arial Black", "Impact", sans-serif',
    din: '"Bahn", "Bahnschrift", "Segoe UI", "Arial", sans-serif',
    mono: '"Consolas", "Courier New", monospace',
    impact: '"Impact", "ArialBlack", "Arial Narrow", sans-serif',
    sans: '"Segoe UI", "Arial", "Helvetica Neue", sans-serif',
    yserif: '"YaSong", "Noto Serif SC", "Songti SC", "SimSun", serif',
    yansong: '"YanSong", "YaSong", "Noto Serif SC", "Songti SC", "SimSun", serif',
    kai: '"KaiBrush", "KaiTi", "STKaiti", "Kaiti SC", cursive, serif',
    palat: '"Palatino Linotype", "Book Antiqua", "Constantia", Georgia, serif',
    gabri: '"Gabriola", "Palatino Linotype", Georgia, serif',
  };
  function fontString(L) {
    const f = L.font || 'cjk';
    const stack = FONT_STACKS[f] || FONT_STACKS.cjk;
    let wt = L.weight || 400;
    if (f === 'black') wt = 900;      // Arial Black ships a single (heavy) weight
    if (f === 'impact') wt = 400;     // Impact is heavy by design
    if (f === 'gabri') wt = 400;
    return `${L.italic ? 'italic ' : ''}${wt} ${Math.max(1, L.size || 24)}px ${stack}`;
  }

  let _mctx = null;
  function measureCtx() {
    if (!_mctx) {
      const c = document.createElement('canvas');
      c.width = 8; c.height = 8;
      _mctx = c.getContext('2d');
    }
    return _mctx;
  }
  function setLetterSpacing(ctx, px) {
    if ('letterSpacing' in ctx) { try { ctx.letterSpacing = (px || 0) + 'px'; } catch (e) { /* ignore */ } }
  }
  function measureTextLayer(L) {
    const ctx = measureCtx();
    ctx.save();
    ctx.font = fontString(L);
    setLetterSpacing(ctx, L.letterSpacing || 0);
    const size = L.size || 24;
    const lh = size * (L.lineHeight || 1.12);
    const sx = L.stretchX || 1;
    let w = 1, h = 1;
    if (L.vertical) {
      const chars = Array.from(String(L.text || ''));
      w = size * sx;
      h = chars.length * lh;
    } else {
      const lines = String(L.text || '').split('\n');
      let mw = 0;
      for (const ln of lines) {
        let tw = ctx.measureText(ln).width;
        if (L.letterSpacing && ln.length > 0) tw = Math.max(0, tw - L.letterSpacing); // trailing spacing
        mw = Math.max(mw, tw);
      }
      w = mw * sx;
      h = lines.length * lh;
    }
    ctx.restore();
    return { w: Math.ceil(w) + 2, h: Math.ceil(h) };
  }
  function fitFontSize(L, targetWidth) {
    const base = Object.assign({}, L, { size: 100 });
    const m = measureTextLayer(base);
    return Math.floor(100 * targetWidth / Math.max(1, m.w) * 100) / 100;
  }

  // ---------------------------------------------------------------- text
  function drawTextLayer(ctx, L) {
    const { w, h } = measureTextLayer(L);
    const size = L.size || 24;
    const lh = size * (L.lineHeight || 1.12);
    const sx = L.stretchX || 1;
    ctx.save();
    ctx.translate(L.x + w / 2, L.y + h / 2);
    if (L.rotation) ctx.rotate(rad(L.rotation));
    if (L.skew) ctx.transform(1, 0, Math.tan(rad(L.skew)), 1, 0, 0);
    ctx.translate(-w / 2, -h / 2);
    ctx.font = fontString(L);
    setLetterSpacing(ctx, L.letterSpacing || 0);
    ctx.textBaseline = 'middle';

    const fillStyle = () => {
      if (L.gradient && L.gradient.length >= 2) {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, L.gradient[0]); g.addColorStop(1, L.gradient[1]);
        return g;
      }
      return L.color || '#ffffff';
    };

    const paint = (pass) => {
      // pass 0 = glow (blurred colour halo), 1 = main
      if (pass === 0) {
        if (!L.glow || !L.glow.blur) return;
        ctx.save();
        try { ctx.filter = `blur(${Math.max(2, L.glow.blur * 0.42)}px)`; } catch (e) { }
        ctx.globalAlpha = ctx.globalAlpha * 0.9;
        ctx.shadowColor = L.glow.color || 'rgba(255,230,0,0.9)';
        ctx.shadowBlur = L.glow.blur;
        ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
        ctx.fillStyle = L.glow.color || '#ffe600';
        ctx.strokeStyle = L.glow.color || '#ffe600';
      } else {
        if (L.shadow && L.shadow.blur !== 0) {
          ctx.shadowColor = L.shadow.color || 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = L.shadow.blur || 0;
          ctx.shadowOffsetX = L.shadow.x || 0;
          ctx.shadowOffsetY = L.shadow.y || 0;
        } else { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
        if (L.fillMode !== 'none') ctx.fillStyle = fillStyle();
      }
      const drawRun = (text, px, py) => {
        ctx.save();
        // horizontal anchor inside the box
        let ax = 0;
        if (L.align === 'center') ax = (w - px2w(text)) / 2;
        else if (L.align === 'right') ax = w - px2w(text);
        ctx.translate(ax, py);
        ctx.scale(sx, 1);
        if (L.fillMode !== 'none' || pass === 0) {
          ctx.fillText(text, 0, 0);
        }
        if (L.stroke && L.stroke.width > 0) {
          const sw = L.stroke.width;
          ctx.lineWidth = sw * 2; // stroke straddles the edge: keep glyph weight
          ctx.lineJoin = 'round'; ctx.miterLimit = 2;
          ctx.strokeStyle = pass === 0 ? ctx.strokeStyle : L.stroke.color;
          ctx.strokeText(text, 0, 0);
        }
        ctx.restore();
      };
      const px2w = (t) => { const m = ctx.measureText(t).width; const ls = L.letterSpacing || 0; return (ls && t.length ? m - ls : m) * sx; };

      if (L.vertical) {
        const chars = Array.from(String(L.text || ''));
        chars.forEach((ch, i) => {
          ctx.save();
          const cw = ctx.measureText(ch).width * sx;
          ctx.translate((w - cw) / 2, i * lh + lh / 2);
          ctx.scale(sx, 1);
          if (L.fillMode !== 'none' || pass === 0) ctx.fillText(ch, 0, 0);
          if (L.stroke && L.stroke.width > 0) {
            ctx.lineWidth = L.stroke.width * 2; ctx.lineJoin = 'round';
            if (pass !== 0) ctx.strokeStyle = L.stroke.color;
            ctx.strokeText(ch, 0, 0);
          }
          ctx.restore();
        });
      } else {
        String(L.text || '').split('\n').forEach((ln, i) => {
          drawRun(ln, 0, i * lh + lh / 2);
        });
      }
    };

    if (L.glow && L.glow.blur) { paint(0); ctx.restore(); }
    paint(1);
    ctx.restore();
  }

  // ---------------------------------------------------------------- images
  const imgCache = new Map();
  let _imgToken = 0;
  function clearImageCache() { imgCache.clear(); _imgToken++; }
  const _images = new Map();
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      let rec = _images.get(src);
      if (rec && rec.loaded) return resolve(rec.img);
      if (!rec) {
        const img = new Image();
        rec = { img, loaded: false, waiters: [] };
        _images.set(src, rec);
        img.onload = () => { rec.loaded = true; rec.waiters.forEach(fn => fn()); rec.waiters = []; };
        img.onerror = () => { rec.error = true; rec.waiters.forEach(fn => fn(new Error('image load failed: ' + src))); };
        img.src = src;
      }
      if (rec.error) return reject(new Error('image load failed: ' + src));
      if (rec.loaded) return resolve(rec.img);
      rec.waiters.push((err) => err ? reject(err) : resolve(rec.img));
    });
  }
  function imageReady(src) {
    const rec = _images.get(src);
    return !!(rec && rec.loaded);
  }

  function buildProcessedImage(L) {
    const W = Math.max(1, Math.round(L.w)), H = Math.max(1, Math.round(L.h));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = _images.get(L.src).img;
    const f = L.filter || {};
    const filters = [];
    if (f.hue) filters.push(`hue-rotate(${f.hue}deg)`);
    if (f.sat !== undefined && f.sat !== 1) filters.push(`saturate(${f.sat})`);
    if (f.bright !== undefined && f.bright !== 1) filters.push(`brightness(${f.bright})`);
    if (f.contrast !== undefined && f.contrast !== 1) filters.push(`contrast(${f.contrast})`);
    if (f.grayscale) filters.push(`grayscale(${f.grayscale})`);
    if (f.blur) filters.push(`blur(${f.blur}px)`);
    g.save();
    if (filters.length) g.filter = filters.join(' ');
    if (L.flipX || L.flipY) {
      g.translate(L.flipX ? W : 0, L.flipY ? H : 0);
      g.scale(L.flipX ? -1 : 1, L.flipY ? -1 : 1);
    }
    if (L.radius) {
      g.beginPath();
      roundRect(g, 0, 0, W, H, L.radius);
      g.clip();
    }
    if (L.fit === 'cover' || L.fit === 'contain') {
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const sc = L.fit === 'cover' ? Math.max(W / iw, H / ih) : Math.min(W / iw, H / ih);
      const dw = iw * sc, dh = ih * sc;
      const ox = (W - dw) / 2, oy = (H - dh) * (L.focusY === undefined ? 0.5 : L.focusY);
      g.drawImage(img, ox, oy, dw, dh);
    } else {
      g.drawImage(img, 0, 0, W, H);
    }
    g.restore();

    // local tint — only on opaque pixels of this layer
    if (L.tint && L.tint.color && L.tint.amount > 0) {
      g.save();
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = clamp(L.tint.amount, 0, 1);
      g.fillStyle = L.tint.color;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
    // fade the bottom of the cutout into the canvas
    if (L.fadeBottom && L.fadeBottom.height > 0) {
      const fh = Math.min(H, L.fadeBottom.height);
      g.save();
      g.globalCompositeOperation = 'destination-out';
      const grad = g.createLinearGradient(0, H - fh, 0, H);
      const s = clamp(L.fadeBottom.strength === undefined ? 0.9 : L.fadeBottom.strength, 0, 1);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${s})`);
      g.fillStyle = grad;
      g.fillRect(0, H - fh, W, fh);
      g.restore();
    }
    return c;
  }

  function drawImageLayer(ctx, scene, L) {
    if (!imageReady(L.src)) { loadImage(L.src).catch(() => { }); return; }
    const key = JSON.stringify([L.src, L.w, L.h, L.filter, L.tint, L.fadeBottom, L.flipX, L.flipY, L.radius, L.fit, L.focusY]);
    let proc = imgCache.get(key);
    if (!proc) { proc = buildProcessedImage(L); imgCache.set(key, proc); }
    ctx.save();
    ctx.translate(L.x + L.w / 2, L.y + L.h / 2);
    if (L.rotation) ctx.rotate(rad(L.rotation));
    if (L.glow && L.glow.blur > 0) {
      const gc = L.glow.color || '#F2E51C';
      ctx.shadowColor = gc[0] === '#' ? rgba(gc, L.glow.alpha === undefined ? 0.55 : L.glow.alpha) : gc;
      ctx.shadowBlur = L.glow.blur;
      ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    }
    ctx.drawImage(proc, -L.w / 2, -L.h / 2, L.w, L.h);
    if (L.border && L.border.width > 0) {
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
      ctx.strokeStyle = L.border.color || '#ffffff'; ctx.lineWidth = L.border.width;
      ctx.beginPath(); roundRect(ctx, -L.w / 2 + L.border.width / 2, -L.h / 2 + L.border.width / 2, L.w - L.border.width, L.h - L.border.width, L.radius || 0); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- deco
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function taperedRibbon(ctx, a, accent) {
    const N = 72, pts = [], widths = [];
    const cr = Math.cos(rad(a.rot || 0)), sr = Math.sin(rad(a.rot || 0));
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const ang = rad(a.a0 + (a.a1 - a.a0) * t);
      const dx = a.rx * Math.cos(ang), dy = a.ry * Math.sin(ang);
      pts.push([a.cx + dx * cr - dy * sr, a.cy + dx * sr + dy * cr]);
      widths.push((a.w || 20) * (Math.pow(Math.sin(Math.PI * t), a.taper === undefined ? 0.75 : a.taper) * 0.94 + 0.06));
    }
    const left = [], right = [];
    for (let i = 0; i <= N; i++) {
      const p = pts[i];
      const pn = pts[Math.max(0, i - 1)], pp = pts[Math.min(N, i + 1)];
      let tx = pp[0] - pn[0], ty = pp[1] - pn[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len; ty /= len;
      const nx = -ty, ny = tx, hw = widths[i] / 2;
      left.push([p[0] + nx * hw, p[1] + ny * hw]);
      right.push([p[0] - nx * hw, p[1] - ny * hw]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i <= N; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = N; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    const p0 = pts[0], p1 = pts[N];
    const grad = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
    const alpha = a.alpha === undefined ? 0.9 : a.alpha;
    const cLight = mix(accent, '#ffffff', 0.55);
    grad.addColorStop(0.00, rgba(accent, 0));
    grad.addColorStop(0.10, rgba(accent, alpha * 0.55));
    grad.addColorStop(0.32, rgba(cLight, alpha));
    grad.addColorStop(0.52, rgba(accent, alpha));
    grad.addColorStop(0.78, rgba(accent, alpha * 0.7));
    grad.addColorStop(1.00, rgba(accent, 0));
    ctx.save();
    ctx.shadowColor = rgba(accent, 0.75 * alpha);
    ctx.shadowBlur = a.glow === undefined ? 26 : a.glow;
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  function drawShards(ctx, L, accent, ink) {
    const rng = mulberry32((L.seed || 1) * 2654435761 >>> 0);
    const A = L.area || { x: 0, y: 0, w: 1080, h: 1620 };
    const n = L.count || 14;
    for (let i = 0; i < n; i++) {
      const px = A.x + rng() * A.w;
      const py = A.y + rng() * A.h;
      const s = (L.size || 26) * (0.45 + rng() * 1.15);
      const rot = rng() * Math.PI * 2;
      const kind = rng();
      const tail = s * (1.4 + rng() * 2.2);
      const flip = rng() > 0.5 ? 1 : -1;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      // motion tail
      if (tail > 0) {
        const tg = ctx.createLinearGradient(-tail, 0, 0, 0);
        tg.addColorStop(0, rgba(kind < 0.55 ? accent : ink, 0));
        tg.addColorStop(1, rgba(kind < 0.55 ? accent : ink, 0.75));
        ctx.strokeStyle = tg; ctx.lineWidth = Math.max(1, s * 0.07); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-flip * tail, 0); ctx.lineTo(0, 0); ctx.stroke();
      }
      // kite shard
      ctx.beginPath();
      ctx.moveTo(s * 1.35 * flip, 0);
      ctx.lineTo(s * 0.15 * flip, -s * 0.42);
      ctx.lineTo(-s * 1.1 * flip, 0);
      ctx.lineTo(s * 0.25 * flip, s * 0.34);
      ctx.closePath();
      if (kind < 0.5) {
        // solid accent
        ctx.shadowColor = rgba(accent, 0.8); ctx.shadowBlur = 18;
        const g = ctx.createLinearGradient(-s, 0, s * 1.3, 0);
        g.addColorStop(0, mix(accent, '#000000', 0.25)); g.addColorStop(0.45, mix(accent, '#ffffff', 0.35)); g.addColorStop(1, accent);
        ctx.fillStyle = g; ctx.fill();
      } else if (kind < 0.82) {
        // dark shard with bright edge
        ctx.fillStyle = '#0a0d0e'; ctx.fill();
        ctx.shadowColor = rgba(accent, 0.9); ctx.shadowBlur = 10;
        ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1.2, s * 0.09); ctx.lineJoin = 'miter';
        ctx.stroke();
      } else {
        // light sliver
        ctx.fillStyle = rgba(mix(accent, '#ffffff', 0.75), 0.92); ctx.fill();
      }
      ctx.restore();
    }
  }

  let _grain = null;
  function grainTile() {
    if (_grain) return _grain;
    const s = 220, c = document.createElement('canvas');
    c.width = s; c.height = s;
    const g = c.getContext('2d');
    const id = g.createImageData(s, s);
    const rng = mulberry32(0xC0FFEE);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = Math.floor(rng() * 255);
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    _grain = c;
    return c;
  }

  function drawDecoLayer(ctx, scene, L) {
    const { w, h } = scene.size;
    const colors = scene.bg.colors || {};
    const accent = (L.color && L.variant !== 'frame' && L.colorOverride !== false) ? L.color : (colors.accent || '#F2E51C');
    // ---------------------------------------------------------- full-canvas variants (ignore box transform)
    if (L.variant === 'ribbons') {
      for (const a of (L.arcs || [])) taperedRibbon(ctx, a, L.color || accent);
      return;
    }
    if (L.variant === 'shards') {
      drawShards(ctx, L, L.color || accent, colors.ink || '#F4F3EC');
      return;
    }
    if (L.variant === 'overlay') {
      if (L.scanline) {
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${L.scanline})`;
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.2);
        ctx.restore();
      }
      if (L.grain) {
        ctx.save();
        ctx.globalAlpha = L.grain;
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat');
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      if (L.vignette) {
        ctx.save();
        const g = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.62, `rgba(0,0,0,${L.vignette * 0.35})`);
        g.addColorStop(1, `rgba(0,0,0,${L.vignette})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      return;
    }

    if (L.variant === 'film') {
      // 35mm film strip bands with sprocket holes (full-canvas layer, x=y=0,w=W,h=H)
      const sc = scene.size, W2 = sc.w, H2 = sc.h, band = L.band || 62;
      ctx.save();
      ctx.fillStyle = L.color || '#08090B';
      ctx.fillRect(0, 0, W2, band); ctx.fillRect(0, H2 - band, W2, band);
      ctx.fillStyle = L.edge || 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, band - 1, W2, 1); ctx.fillRect(0, H2 - band, W2, 1);
      const hw = L.holeW || 30, hh = L.holeH || 34, gap = L.gap || 24, rr = L.radius === undefined ? 6 : L.radius;
      ctx.fillStyle = L.hole || '#EDE6D6';
      const step = hw * 2 + gap;
      for (let x = L.offset === undefined ? 16 : L.offset; x + 2 * hw <= W2 - 4; x += step) {
        ctx.beginPath(); roundRect(ctx, x, (band - hh) / 2, hw, hh, rr); ctx.fill();
        ctx.beginPath(); roundRect(ctx, x, H2 - band + (band - hh) / 2, hw, hh, rr); ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (L.variant === 'disc') {
      // vinyl / moon / badge disc, centred on the box
      const cx = L.x + (L.w || 0) / 2, cy = L.y + (L.h || 0) / 2, r = L.r || 200;
      ctx.save(); ctx.translate(cx, cy); if (L.rotation) ctx.rotate(rad(L.rotation));
      const base = L.color || '#141414';
      if (L.fill !== false) {
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
        g.addColorStop(0, shade(base, 0.18)); g.addColorStop(0.6, base); g.addColorStop(1, shade(base, -0.25));
        ctx.fillStyle = g; ctx.fill();
      }
      const gc = L.grooveColor || 'rgba(255,255,255,0.16)';
      const rings = L.grooves || 0;
      for (let i = 1; i <= rings; i++) {
        const rr = r * (0.42 + 0.55 * i / rings);
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.strokeStyle = gc; ctx.lineWidth = Math.max(1, r * 0.006); ctx.stroke();
      }
      if (L.label) {
        const lr = r * (L.labelR || 0.34);
        ctx.beginPath(); ctx.arc(0, 0, lr, 0, Math.PI * 2); ctx.fillStyle = L.labelColor || '#e9e2d2'; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, lr * 0.16, 0, Math.PI * 2); ctx.fillStyle = L.holeColor || '#0b0c10'; ctx.fill();
      }
      if (L.outline) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.strokeStyle = L.outlineColor || L.color || '#fff'; ctx.lineWidth = L.outlineWidth || 2; ctx.stroke(); }
      ctx.restore();
      if (L.shadow) { /* soft halo via shadow handled by caller layers */ }
      return;
    }
    if (L.variant === 'ring') {
      const cx = L.x + (L.w || 0) / 2, cy = L.y + (L.h || 0) / 2;
      ctx.save(); ctx.translate(cx, cy); if (L.rotation) ctx.rotate(rad(L.rotation));
      const a0 = rad(L.a0 === undefined ? 0 : L.a0), a1 = rad(L.a1 === undefined ? 360 : L.a1);
      for (let i = 0; i < (L.count || 1); i++) {
        const rr = (L.r || 200) - i * (L.gap === undefined ? 14 : L.gap);
        if (rr <= 0) break;
        ctx.beginPath(); ctx.arc(0, 0, rr, a0, a1); ctx.strokeStyle = L.color || '#F2E51C'; ctx.lineWidth = L.thickness || 2;
        if (L.alpha !== undefined) ctx.globalAlpha = L.alpha; ctx.stroke();
      }
      ctx.restore(); return;
    }

    // ---------------------------------------------------------- box-local variants
    ctx.save();
    ctx.translate(L.x + (L.w || 0) / 2, L.y + (L.h || 0) / 2);
    if (L.rotation) ctx.rotate(rad(L.rotation));
    ctx.translate(-(L.w || 0) / 2, -(L.h || 0) / 2);
    const lw = L.w || 0, lh = L.h || 0;

    if (L.variant === 'spotlight') {
      const cw = scene.size.w, ch = scene.size.h;
      for (const c of (L.cones || [])) {
        const [ax, ay] = c.apex, [bx0, bx1] = c.base;
        const col = c.color || '#ffffff', a = c.alpha === undefined ? 0.14 : c.alpha;
        const g = ctx.createLinearGradient(ax, ay, (bx0 + bx1) / 2, ch);
        g.addColorStop(0, rgba(col, a)); g.addColorStop(0.55, rgba(col, a * 0.55)); g.addColorStop(1, rgba(col, a * 0.12));
        ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g;
        const t = c.soft === undefined ? 0.16 : c.soft;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx0, ch); ctx.lineTo(bx1, ch); ctx.closePath(); ctx.fill();
        // bright core
        const cx0 = bx0 + (bx1 - bx0) * t, cx1 = bx1 - (bx1 - bx0) * t;
        const g2 = ctx.createLinearGradient(ax, ay, (cx0 + cx1) / 2, ch);
        g2.addColorStop(0, rgba('#ffffff', a * 0.55)); g2.addColorStop(1, rgba('#ffffff', 0));
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(cx0, ch); ctx.lineTo(cx1, ch); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      return;
    }
    if (L.variant === 'flourish') {
      const col = L.color || accent, cy = lh / 2, ds = L.diamond || 7;
      ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = L.thickness || 1.4;
      const cx = lw / 2;
      ctx.beginPath();
      ctx.moveTo(0, cy); ctx.lineTo(cx - ds * 2.2, cy); ctx.moveTo(cx + ds * 2.2, cy); ctx.lineTo(lw, cy);
      ctx.moveTo(cx - ds * 2.2, cy); ctx.lineTo(cx - ds * 1.2, cy - ds * 0.8); ctx.lineTo(cx - ds * 0.4, cy); ctx.lineTo(cx - ds * 1.2, cy + ds * 0.8); ctx.closePath();
      ctx.moveTo(cx + ds * 2.2, cy); ctx.lineTo(cx + ds * 1.2, cy - ds * 0.8); ctx.lineTo(cx + ds * 0.4, cy); ctx.lineTo(cx + ds * 1.2, cy + ds * 0.8); ctx.closePath();
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - ds); ctx.lineTo(cx + ds, cy); ctx.lineTo(cx, cy + ds); ctx.lineTo(cx - ds, cy); ctx.closePath(); ctx.fill();
      ctx.restore(); return;
    }
    if (L.variant === 'keys') {
      const n = L.keys || 14, kw = lw / n;
      ctx.fillStyle = L.white || '#EFEADF'; ctx.fillRect(0, 0, lw, lh);
      ctx.strokeStyle = L.line || 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, lh * 0.012);
      for (let i = 1; i < n; i++) { ctx.beginPath(); ctx.moveTo(i * kw, 0); ctx.lineTo(i * kw, lh); ctx.stroke(); }
      const pat = [0, 1, 3, 4, 5];
      for (let i = 0; i < n; i++) {
        if (pat.includes(i % 7) && i < n - 1) {
          const bx = (i + 0.68) * kw, bw = kw * 0.62, bh = lh * 0.62;
          ctx.fillStyle = L.black || '#101216'; ctx.fillRect(bx, 0, bw, bh);
        }
      }
      if (L.highlight !== undefined && L.highlight >= 0 && L.highlight < n) {
        ctx.save(); ctx.globalAlpha = L.highlightAlpha === undefined ? 0.85 : L.highlightAlpha;
        ctx.fillStyle = L.highlightColor || accent; ctx.fillRect(L.highlight * kw + kw * 0.04, 0, kw * 0.92, lh); ctx.restore();
      }
      ctx.strokeStyle = L.line || 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, lh * 0.02); ctx.strokeRect(0, 0, lw, lh);
      return;
    }
    if (L.variant === 'frame') {
      const ink = colors.ink || '#F4F3EC';
      ctx.strokeStyle = rgba(ink, 0.24); ctx.lineWidth = 1.2;
      ctx.strokeRect(0.5, 0.5, lw - 1, lh - 1);
      const len = L.len || 44, th = L.thickness || 5, out = L.outset === undefined ? 12 : L.outset;
      // outer corner brackets (outside the frame line)
      const corners = [
        [out, out, 1, 1, accent], [lw - out, out, -1, 1, ink], [out, lh - out, 1, -1, ink], [lw - out, lh - out, -1, -1, accent],
      ];
      for (const [cx, cy, dx, dy, col] of corners) {
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = th; ctx.lineCap = 'square';
        ctx.shadowColor = rgba(col, 0.45); ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(cx + dx * len, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * len);
        ctx.stroke();
        ctx.restore();
      }
      // mid ticks
      ctx.strokeStyle = rgba(ink, 0.5); ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lw / 2, -6); ctx.lineTo(lw / 2, 8);
      ctx.moveTo(lw / 2, lh - 8); ctx.lineTo(lw / 2, lh + 6);
      ctx.moveTo(-6, lh / 2); ctx.lineTo(8, lh / 2);
      ctx.moveTo(lw - 8, lh / 2); ctx.lineTo(lw + 6, lh / 2);
      ctx.stroke();
    } else if (L.variant === 'barcode') {
      const col = L.color || colors.ink || '#F4F3EC';
      const rng = mulberry32(hashStr(L.code || 'ENDF-0928'));
      let x = 0; ctx.fillStyle = col;
      while (x < lw - 1) {
        const bw = 1 + Math.floor(rng() * 3) * 1.2;
        if (rng() > 0.42) ctx.fillRect(x, 0, bw, lh);
        x += bw + 1 + Math.floor(rng() * 2) * 1.1;
      }
      ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, lw - 1, lh - 1);
    } else if (L.variant === 'stars') {
      const n = L.count || 5, s = L.size || 24, gap = L.gap || 10;
      ctx.fillStyle = L.color || accent;
      ctx.shadowColor = rgba(L.color || accent, 0.7); ctx.shadowBlur = 10;
      for (let i = 0; i < n; i++) {
        const cx = i * (s + gap) + s / 2, cy = s / 2;
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const rr = k % 2 === 0 ? s / 2 : s * 0.21;
          const a = -Math.PI / 2 + k * Math.PI / 5;
          const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
          k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
      }
    } else if (L.variant === 'slash') {
      const n = L.count || 7, sw = L.size || 9, gap = L.gap || 16, sh = L.height || 30, sk = L.skew || 24;
      ctx.fillStyle = L.color || accent;
      for (let i = 0; i < n; i++) {
        const x = i * (sw + gap);
        ctx.beginPath();
        ctx.moveTo(x + sh * Math.tan(rad(sk)), 0); ctx.lineTo(x + sw + sh * Math.tan(rad(sk)), 0);
        ctx.lineTo(x + sw, sh); ctx.lineTo(x, sh); ctx.closePath(); ctx.fill();
      }
    } else if (L.variant === 'rule') {
      ctx.fillStyle = L.color || colors.ink || '#F4F3EC';
      ctx.fillRect(0, 0, lw, Math.max(1, L.thickness || 1.2));
    } else if (L.variant === 'rect') {
      ctx.fillStyle = L.color || accent;
      if (L.radius) { ctx.beginPath(); roundRect(ctx, 0, 0, lw, lh, L.radius); ctx.fill(); }
      else ctx.fillRect(0, 0, lw, lh);
    } else if (L.variant === 'gradient') {
      const c = L.color || '#000000';
      const dir = L.dir || 'down'; // down | up | right | left
      let g;
      if (dir === 'down') g = ctx.createLinearGradient(0, 0, 0, lh);
      else if (dir === 'up') g = ctx.createLinearGradient(0, lh, 0, 0);
      else if (dir === 'right') g = ctx.createLinearGradient(0, 0, lw, 0);
      else g = ctx.createLinearGradient(lw, 0, 0, 0);
      const a0 = L.from === undefined ? 0 : L.from, a1 = L.to === undefined ? 0.9 : L.to;
      const stops = L.stops || [[0, a0], [0.55, a1 * 0.5], [1, a1]];
      for (const [p, a] of stops) g.addColorStop(p, rgba(c, a));
      ctx.fillStyle = g; ctx.fillRect(0, 0, lw, lh);
    } else if (L.variant === 'dots') {
      // halftone dot field: dir flat|left|right|up|down|radial
      const col = L.color || accent, step = L.step || 12, r = L.size || 2.4, dir = L.dir || 'flat';
      const rng = mulberry32((L.seed || 3) * 7919);
      ctx.save(); ctx.fillStyle = col;
      const rows = Math.ceil(lh / step) + 1, cols = Math.ceil(lw / step) + 1;
      ctx.globalAlpha = L.alpha === undefined ? 0.8 : L.alpha;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const px = i * step + (j % 2 ? step / 2 : 0), py = j * step;
        const tx = px / lw, ty = py / lh;
        let f = 1;
        if (dir === 'left') f = 1 - tx; else if (dir === 'right') f = tx; else if (dir === 'up') f = 1 - ty; else if (dir === 'down') f = ty;
        else if (dir === 'radial') { const dx = tx - 0.5, dy = ty - 0.5; f = 1 - Math.min(1, Math.hypot(dx * 1.5, dy) * 1.6); }
        if (f <= 0.04) continue;
        const jit = L.jitter ? (0.65 + 0.7 * rng()) : 1;
        const rr = Math.min(r * Math.sqrt(f) * jit, step * 0.48);
        if (rr < 0.25) continue;
        ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    } else if (L.variant === 'plus') {
      // small cross marks grid (technical sheet feel)
      const col = L.color || colors.ink || '#F4F3EC';
      ctx.strokeStyle = rgba(col, 0.5); ctx.lineWidth = 1.2;
      const stepX = L.stepX || 180, stepY = L.stepY || 180, s = L.size || 6;
      for (let y = 0; y <= lh; y += stepY) for (let x = 0; x <= lw; x += stepX) {
        ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- background
  function drawBackground(ctx, scene) {
    const { w, h } = scene.size;
    const bg = scene.bg || {};
    const c = Object.assign({ base: '#0e1214', base2: '#171d20', accent: '#F2E51C', ink: '#F4F3EC', dim: '#8C9698' }, bg.colors || {});
    const style = bg.style || 'endfield';
    ctx.save();

    if (style === 'paper') {
      const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
      g.addColorStop(0, c.base || '#ECE7DA'); g.addColorStop(0.55, c.base || '#ECE7DA'); g.addColorStop(1, c.base2 || '#DED7C6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // soft corner wash + faint paper tooth
      let rg = ctx.createRadialGradient(w * 0.16, h * 0.08, 0, w * 0.16, h * 0.08, w * 1.05);
      rg.addColorStop(0, 'rgba(255,255,255,0.42)'); rg.addColorStop(0.55, 'rgba(255,255,255,0.06)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
      rg = ctx.createRadialGradient(w * 0.92, h * 0.96, 0, w * 0.92, h * 0.96, w * 0.8);
      rg.addColorStop(0, rgba(c.accent, 0.10)); rg.addColorStop(1, rgba(c.accent, 0));
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
      if (bg.grain) {
        ctx.save(); ctx.globalAlpha = bg.grain * 0.5; ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat'); ctx.fillRect(0, 0, w, h); ctx.restore();
      }
      ctx.restore(); return;
    }
    if (style === 'solid') {
      ctx.fillStyle = c.base; ctx.fillRect(0, 0, w, h);
      ctx.restore(); return;
    }
    if (style === 'studio') {
      // dark stage: vertical gradient + coloured backlight + optional diagonal beams
      const g = ctx.createLinearGradient(0, 0, w * 0.25, h);
      g.addColorStop(0, shade(c.base, 0.05)); g.addColorStop(0.5, c.base2); g.addColorStop(1, shade(c.base2, -0.42));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const gx = (bg.glowX === undefined ? 0.5 : bg.glowX) * w, gy = (bg.glowY === undefined ? 0.45 : bg.glowY) * h;
      const gr = (bg.glowR || 0.62) * w, gc = bg.glowColor || c.accent;
      const gi = bg.glow === undefined ? 1 : bg.glow;
      let rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      rg.addColorStop(0, rgba(gc, 0.34 * gi)); rg.addColorStop(0.4, rgba(gc, 0.14 * gi)); rg.addColorStop(0.75, rgba(gc, 0.035 * gi)); rg.addColorStop(1, rgba(gc, 0));
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h); ctx.restore();
      if (bg.rays) {
        ctx.save(); ctx.translate(w / 2, -h * 0.12); ctx.rotate(rad(bg.rayAngle === undefined ? 24 : bg.rayAngle));
        for (let i = 0; i < 7; i++) {
          const x = -w * 0.9 + i * w * 0.3;
          const lg = ctx.createLinearGradient(0, 0, 0, h * 1.5);
          lg.addColorStop(0, rgba(bg.rayColor || '#ffffff', 0)); lg.addColorStop(0.25, rgba(bg.rayColor || '#ffffff', 0.06 * bg.rays)); lg.addColorStop(1, rgba(bg.rayColor || '#ffffff', 0));
          ctx.fillStyle = lg; ctx.fillRect(x, 0, w * 0.07, h * 1.6);
        }
        ctx.restore();
      }
      const fg = ctx.createLinearGradient(0, h * 0.6, 0, h);
      fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
      ctx.restore(); return;
    }

    // ------- 'endfield' : dark graphite + accent backlight + kinetic diagonals
    let g = ctx.createLinearGradient(w * 0.15, 0, w * 0.85, h);
    g.addColorStop(0, shade(c.base, 0.06));
    g.addColorStop(0.45, c.base2);
    g.addColorStop(1, shade(c.base, -0.35));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    // cool top-left wash
    let rg = ctx.createRadialGradient(w * 0.12, h * 0.06, 0, w * 0.12, h * 0.06, w * 1.0);
    rg.addColorStop(0, 'rgba(150,190,200,0.13)'); rg.addColorStop(0.5, 'rgba(120,160,170,0.04)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);

    // accent backlight behind hero
    const gx = (bg.glowX === undefined ? 0.56 : bg.glowX) * w;
    const gy = (bg.glowY === undefined ? 0.48 : bg.glowY) * h;
    const glowR = (bg.glowR || 0.62) * w;
    rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, glowR);
    const gi = bg.glow === undefined ? 1 : bg.glow;
    rg.addColorStop(0, rgba(c.accent, 0.20 * gi));
    rg.addColorStop(0.35, rgba(c.accent, 0.09 * gi));
    rg.addColorStop(0.7, rgba(c.accent, 0.025 * gi));
    rg.addColorStop(1, rgba(c.accent, 0));
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h); ctx.restore();

    // kinetic diagonal bands
    ctx.save();
    ctx.translate(w / 2, h / 2); ctx.rotate(rad(-31));
    const span = Math.max(w, h) * 2.4;
    const bands = 15;
    for (let i = 0; i < bands; i++) {
      const x = -span / 2 + i * span / bands * 0.62;
      ctx.fillStyle = i % 5 === 2 ? rgba(c.accent, 0.05) : 'rgba(255,255,255,0.032)';
      ctx.fillRect(x, -span, (i % 5 === 2 ? 26 : 52), span * 2);
    }
    // one wide soft shaft of light
    let sg = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.055)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(-w * 0.15, -span, w * 0.3, span * 2);
    ctx.restore();

    // technical grid
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.04)'; ctx.lineWidth = 1;
    const step = (bg.grid || 108);
    for (let x = 0; x <= w; x += step) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += step) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }
    ctx.restore();

    // foreground-to-bottom falloff
    g = ctx.createLinearGradient(0, h * 0.55, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // ---------------------------------------------------------------- layer + scene
  function drawLayer(ctx, scene, L) {
    if (!L || L.hidden) return;
    ctx.save();
    ctx.globalAlpha = ctx.globalAlpha * clamp(L.opacity === undefined ? 1 : L.opacity, 0, 1);
    if (L.blend && L.blend !== 'normal') ctx.globalCompositeOperation = L.blend;
    if (L.type === 'text') drawTextLayer(ctx, L);
    else if (L.type === 'image') drawImageLayer(ctx, scene, L);
    else if (L.type === 'deco') drawDecoLayer(ctx, scene, L);
    ctx.restore();
  }

  /** Draw the whole scene. opts.layerIds = draw only these layers (transparent bg). */
  function drawScene(ctx, scene, opts) {
    opts = opts || {};
    const { w, h } = scene.size;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (opts.layerIds) {
      // transparent canvas; draw requested layers only (for PSD export the bg is its own layer)
      const set = new Set(opts.layerIds);
      for (const L of scene.layers) if (set.has(L.id)) drawLayer(ctx, scene, L);
    } else {
      drawBackground(ctx, scene);
      for (const L of scene.layers) { if (L.visible !== false) drawLayer(ctx, scene, L); }
    }
    ctx.restore();
  }

  /** Draw only the procedural background into ctx (used as its own PSD layer). */
  function drawBackgroundOnly(ctx, scene) {
    const { w, h } = scene.size;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    drawBackground(ctx, scene); ctx.restore();
  }

  global.PosterRender = {
    drawScene, drawLayer, drawBackground, drawBackgroundOnly,
    measureTextLayer, fitFontSize, fontString,
    loadImage, imageReady, clearImageCache,
    hexToRgb, rgba, mix, shade, mulberry32, hashStr,
    FONT_STACKS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
