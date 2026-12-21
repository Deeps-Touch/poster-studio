/* Poster Studio — editor app (layers, smart layout, local recolor, exports). */
(function () {
  'use strict';
  const R = window.PosterRender, T = window.PosterTemplates;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const view = $('#view'), ctx = view.getContext('2d');
  const LS_KEY = 'poster-studio:last:v3';

  const state = {
    scene: null, sel: null, name: 'endfield_operator',
    undo: [], redo: [], editing: false, editSnapshot: null, drag: null,
  };
  let STATIC = false;
  let MANIFEST = [];

  // ------------------------------------------------------------ tiny utils
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function newId(p) { return p + '_' + Math.random().toString(36).slice(2, 7) + (Date.now() % 1296).toString(36); }
  function getSel() { return state.scene.layers.find(l => l.id === state.sel) || null; }
  function hex(c) { return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#F2E51C'; }
  function toast(msg, err) {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : '');
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.className = 'toast'; }, 3200);
  }
  function busy(on, text) { const b = $('#busy'); $('#busyText').textContent = text || '处理中…'; b.classList.toggle('on', !!on); }
  async function postJSON(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j; try { j = await r.json(); } catch (e) { throw new Error('server error ' + r.status); }
    if (!j.ok) throw new Error(j.error || 'request failed');
    return j;
  }
  function fileToDataURL(file) {
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(file); });
  }
  function download(href, name) {
    const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  function projectName() { return ($('#projName').value || state.name || 'poster').trim() || 'poster'; }
  function normalizeSceneAssets(scene) {
    const fix = (v) => (typeof v === 'string' && (v.startsWith('/assets/') || v.startsWith('/src/'))) ? v.slice(1) : v;
    if (scene.meta) { scene.meta.cutout = fix(scene.meta.cutout); scene.meta.source = fix(scene.meta.source); }
    for (const L of (scene.layers || [])) if (L.src) L.src = fix(L.src);
    return scene;
  }
  function isOperatorScene(s) {
    return !!(s && (s.meta && s.meta.template === 'operator' || (s.meta && String(s.meta.schemeId || '').startsWith('admin-'))));
  }
  function updateModeUI() {
    const oper = isOperatorScene(state.scene);
    $('#layoutSel').disabled = !oper; $('#btnLayout').disabled = !oper;
    $('#layoutSel').title = oper ? '智能排版方案（仅干员档案版式）' : '当前方案为固定主题版式；可切换方案或直接改字 / 改色 / 移动图层';
    if (STATIC) {
      $('#btnImport').classList.add('off');
      $('#btnPsd').disabled = true; $('#btnPsd').title = '静态预览版不支持导出分层 PSD（需本地 Python 服务）';
      $('#btnPsd').textContent = '导出分层 PSD ·静态不可用';
    }
  }

  // ------------------------------------------------------------ history
  function updateUndoButtons() { $('#btnUndo').disabled = !state.undo.length; $('#btnRedo').disabled = !state.redo.length; }
  function pushUndoSnapshot(snap) {
    state.undo.push(snap); if (state.undo.length > 80) state.undo.shift();
    state.redo = []; updateUndoButtons();
  }
  function beginEdit() {
    if (state.editing) return;
    state.editing = true; state.editSnapshot = JSON.stringify(state.scene);
  }
  function commitEdit() {
    if (!state.editing) return;
    state.editing = false;
    const snap = state.editSnapshot, now = JSON.stringify(state.scene);
    state.editSnapshot = null;
    if (snap && snap !== now) pushUndoSnapshot(snap);
  }
  function mutate(fn) {
    commitEdit();
    const snap = JSON.stringify(state.scene);
    fn();
    if (JSON.stringify(state.scene) !== snap) pushUndoSnapshot(snap);
    saveLocal();
  }
  function undo() {
    commitEdit(); if (!state.undo.length) return;
    state.redo.push(JSON.stringify(state.scene));
    state.scene = JSON.parse(state.undo.pop());
    if (!state.scene.layers.some(l => l.id === state.sel)) state.sel = null;
    updateUndoButtons(); refreshAll(); saveLocal();
  }
  function redo() {
    commitEdit(); if (!state.redo.length) return;
    state.undo.push(JSON.stringify(state.scene));
    state.scene = JSON.parse(state.redo.pop());
    if (!state.scene.layers.some(l => l.id === state.sel)) state.sel = null;
    updateUndoButtons(); refreshAll(); saveLocal();
  }

  // ------------------------------------------------------------ autosave
  let saveTimer = null;
  function saveLocal() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(LS_KEY, JSON.stringify({ name: state.name, scene: state.scene })); } catch (e) { /* quota */ }
    }, 350);
  }

  // ------------------------------------------------------------ rendering
  let rafPending = false;
  function scheduleRender() {
    if (rafPending) return; rafPending = true;
    requestAnimationFrame(() => { rafPending = false; render(); });
  }
  function render() {
    const s = state.scene; if (!s) return;
    if (view.width !== s.size.w || view.height !== s.size.h) { view.width = s.size.w; view.height = s.size.h; }
    R.drawScene(ctx, s);
    drawSelection();
    updateStatus();
  }
  function uiScale() { const r = view.getBoundingClientRect(); return r.width ? view.width / r.width : 1; }
  function drawSelection() {
    const L = getSel(); if (!L) return;
    const accent = state.scene.bg.colors.accent || '#F2E51C';
    ctx.save();
    ctx.translate(L.x + L.w / 2, L.y + L.h / 2);
    ctx.rotate((L.rotation || 0) * Math.PI / 180);
    const k = uiScale();
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = accent;
    ctx.setLineDash([9 * k, 6 * k]);
    ctx.strokeRect(-L.w / 2, -L.h / 2, L.w, L.h);
    ctx.setLineDash([]);
    // label
    const fs = 15 * k;
    ctx.font = `700 ${fs}px Consolas, "NotoSC", monospace`;
    const label = L.name + (L.locked ? '  [锁定]' : '');
    const tw = ctx.measureText(label).width + 14 * k;
    ctx.fillStyle = accent;
    ctx.fillRect(-L.w / 2, -L.h / 2 - fs - 12 * k, tw, fs + 10 * k);
    ctx.fillStyle = '#14160a';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(label, -L.w / 2 + 7 * k, -L.h / 2 - fs / 2 - 7 * k);
    // resize handle (images)
    if (L.type === 'image' && !L.locked) {
      const hs = 9 * k;
      ctx.fillStyle = accent; ctx.strokeStyle = '#0b0d0f'; ctx.lineWidth = 2 * k;
      ctx.beginPath(); ctx.rect(L.w / 2 - hs, L.h / 2 - hs, hs * 2, hs * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function updateStatus() {
    const L = getSel(), st = $('#statusText');
    if (L) st.textContent = `${L.name}  ·  X ${Math.round(L.x)}  Y ${Math.round(L.y)}  W ${Math.round(L.w)}  H ${Math.round(L.h)}`;
    else st.textContent = `就绪 · ${state.scene.layers.length} 个图层 · ${state.scene.size.w}×${state.scene.size.h}`;
    $('#statusSize').textContent = `${state.scene.size.w} × ${state.scene.size.h}`;
  }
  function refreshAll() {
    render();
    renderLayers();
    renderProps();
    renderBgControls();
    renderPalettes();
    $('#projName').value = state.name;
    updateModeUI();
    syncSchemeSel();
    updateUndoButtons();
  }
  function syncSchemeSel() {
    const sel = $('#schemeSel'); if (!sel) return;
    const cur = (state.scene && state.scene.meta && state.scene.meta.schemeFile) || (state.name || '');
    sel.value = MANIFEST.some(m => m.file === cur) ? cur : '';
  }
  async function loadSchemeFile(file) {
    if (!file) return;
    busy(true, '载入方案工程…');
    try {
      const r = await fetch('projects/' + encodeURIComponent(file) + '.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('工程文件不存在: ' + file);
      const scene = normalizeSceneAssets(await r.json());
      if (!scene.layers || !scene.size) throw new Error('工程文件格式不正确');
      await preloadSceneImages(scene);
      commitEdit();
      state.scene = scene; state.name = file; state.sel = scene.layers.find(l => l.id === 'name-cn') ? 'name-cn' : (scene.layers.find(l => l.id === 'hero') ? 'hero' : null);
      state.undo = []; state.redo = []; state.editing = false; state.editSnapshot = null;
      refreshAll(); saveLocal();
      toast('已载入方案：' + ((scene.scheme && scene.scheme.title) || file));
    } catch (e) { toast('载入方案失败：' + e.message, true); }
    busy(false);
  }
  function afterLayerChange() {
    scheduleRender(); renderLayers(); saveLocal(); updateStatus();
  }
  function select(id) {
    if (state.sel === id) return;
    commitEdit(); state.editing = false; state.editSnapshot = null;
    state.sel = id;
    render(); renderLayers(); renderProps();
  }

  // ------------------------------------------------------------ layer list
  function renderLayers() {
    const list = $('#layerList'), s = state.scene;
    $('#layerCount').textContent = s.layers.length;
    list.innerHTML = '';
    [...s.layers].reverse().forEach(L => {
      const li = document.createElement('li');
      li.className = 'layer-row' + (L.id === state.sel ? ' on' : '') + (L.visible === false ? ' hidden-layer' : '');
      li.dataset.id = L.id;
      const ico = L.type === 'text' ? 'T' : L.type === 'image' ? '▣' : '✦';
      li.innerHTML = `<span class="ico">${ico}</span><span class="nm" title="双击重命名">${esc(L.name)}</span>` +
        `<span class="tg eye ${L.visible === false ? 'off' : ''}" title="显示 / 隐藏">${L.visible === false ? '○' : '◉'}</span>` +
        `<span class="tg lock ${L.locked ? 'on' : ''}" title="锁定 / 解锁">${L.locked ? '▣' : '▢'}</span>`;
      li.addEventListener('click', e => { if (e.target.closest('.tg')) return; select(L.id); });
      li.querySelector('.eye').addEventListener('click', e => {
        e.stopPropagation();
        mutate(() => { L.visible = L.visible === false; });
        afterLayerChange(); renderProps();
      });
      li.querySelector('.lock').addEventListener('click', e => {
        e.stopPropagation();
        mutate(() => { L.locked = !L.locked; });
        afterLayerChange(); renderProps();
      });
      li.querySelector('.nm').addEventListener('dblclick', e => { e.stopPropagation(); startRename(li, L); });
      list.appendChild(li);
    });
  }
  function startRename(li, L) {
    const nm = li.querySelector('.nm');
    const inp = document.createElement('input');
    inp.value = L.name; nm.innerHTML = ''; nm.appendChild(inp); inp.focus(); inp.select();
    let done = false;
    const finish = (ok) => {
      if (done) return; done = true;
      if (ok && inp.value.trim()) { mutate(() => { L.name = inp.value.trim(); }); }
      renderLayers(); if (state.sel === L.id) renderProps();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); e.stopPropagation(); });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', e => e.stopPropagation());
  }

  // ------------------------------------------------------------ background / palettes (left panel)
  function bindBgRange(id, apply, fmt) {
    const el = document.getElementById(id), out = document.getElementById(id + 'V');
    if (!el) return;
    el.addEventListener('pointerdown', beginEdit);
    el.addEventListener('keydown', beginEdit);
    el.addEventListener('input', () => {
      const v = parseFloat(el.value); apply(v); if (out) out.textContent = fmt(v);
      scheduleRender(); saveLocal();
    });
    el.addEventListener('change', commitEdit);
  }
  function renderBgControls() {
    const bg = state.scene.bg, box = $('#bgControls');
    const glow = bg.glow === undefined ? 1 : bg.glow, gx = bg.glowX === undefined ? 0.56 : bg.glowX, gy = bg.glowY === undefined ? 0.48 : bg.glowY;
    const gr = bg.glowR === undefined ? 0.62 : bg.glowR, grid = bg.grid === undefined ? 108 : bg.grid;
    box.innerHTML = `
      <div class="row"><label>光晕亮度</label><input type="range" id="bgGlow" min="0" max="2" step="0.05" value="${glow}"><span class="val" id="bgGlowV">${(+glow).toFixed(2)}</span></div>
      <div class="row"><label>光晕 X</label><input type="range" id="bgGx" min="0" max="1" step="0.01" value="${gx}"><span class="val" id="bgGxV">${Math.round(gx * 100)}%</span></div>
      <div class="row"><label>光晕 Y</label><input type="range" id="bgGy" min="0" max="1" step="0.01" value="${gy}"><span class="val" id="bgGyV">${Math.round(gy * 100)}%</span></div>
      <div class="row"><label>光晕半径</label><input type="range" id="bgGr" min="0.25" max="1" step="0.01" value="${gr}"><span class="val" id="bgGrV">${Math.round(gr * 100)}%</span></div>
      <div class="row"><label>网格间距</label><input type="range" id="bgGrid" min="0" max="200" step="4" value="${grid}"><span class="val" id="bgGridV">${Math.round(grid)}</span></div>`;
    bindBgRange('bgGlow', v => { state.scene.bg.glow = v; }, v => v.toFixed(2));
    bindBgRange('bgGx', v => { state.scene.bg.glowX = v; }, v => Math.round(v * 100) + '%');
    bindBgRange('bgGy', v => { state.scene.bg.glowY = v; }, v => Math.round(v * 100) + '%');
    bindBgRange('bgGr', v => { state.scene.bg.glowR = v; }, v => Math.round(v * 100) + '%');
    bindBgRange('bgGrid', v => { state.scene.bg.grid = v; }, v => String(Math.round(v)));
  }
  function renderPalettes() {
    const box = $('#palettes'), cur = (state.scene.bg.colors.accent || '').toLowerCase();
    box.innerHTML = Object.entries(T.PALETTES).map(([k, p]) =>
      `<button class="pal ${p.accent.toLowerCase() === cur ? 'on' : ''}" data-pal="${k}" title="${p.name}">
        <span class="sw"><i style="background:${p.base2}"></i><i style="background:${p.accent}"></i><i style="background:${p.ink}"></i></span>${p.name}</button>`).join('');
    $$('.pal', box).forEach(b => b.addEventListener('click', () => applyPaletteKey(b.dataset.pal)));
    $('#accentPicker').value = hex(state.scene.bg.colors.accent);
    $('#accentHex').value = hex(state.scene.bg.colors.accent).toUpperCase();
  }
  function applyPaletteKey(k) {
    const p = T.PALETTES[k]; if (!p) return;
    mutate(() => {
      const c = state.scene.bg.colors, prev = c.accent;
      c.base = p.base; c.base2 = p.base2; c.ink = p.ink; c.dim = p.dim;
      T.setAccent(state.scene, p.accent, prev);
    });
    refreshAll(); toast('已切换主题 · ' + p.name);
  }
  function applyAccent(next) {
    const cur = state.scene.bg.colors.accent;
    if (!next || next.toLowerCase() === String(cur).toLowerCase()) return;
    mutate(() => T.setAccent(state.scene, next, cur));
    refreshAll();
  }

  // ------------------------------------------------------------ right panel (properties)
  const BLENDS = [['normal', '正常'], ['multiply', '正片叠底'], ['screen', '滤色'], ['overlay', '叠加'], ['soft-light', '柔光'], ['lighten', '变亮'], ['darken', '变暗']];
  const FONTS = [['cjk', '思源黑体（中文）'], ['black', 'Arial Black（重黑标题）'], ['din', 'Bahnschrift（科技 DIN）'], ['impact', 'Impact（窄黑）'], ['mono', 'Consolas（等宽标签）'], ['sans', 'Segoe UI（无衬线）']];
  const DECO_LABEL = { ribbons: '能量光带', shards: '飞散碎片', frame: '版心框 / 角标', overlay: '质感叠加', barcode: '条码', stars: '星级', slash: '斜线饰', rule: '细线', rect: '色块', gradient: '渐变', dots: '网点', plus: '十字网格' };

  function rangeRow(id, label, min, max, step, value, fmt) {
    return `<div class="field"><label>${label}</label><div class="range-line"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><span class="val" id="${id}V">${fmt(value)}</span></div></div>`;
  }
  function colorField(id, label, value) {
    return `<div class="field"><label>${label}</label><div class="inline" style="display:flex;gap:6px"><input type="color" id="${id}" value="${hex(value)}" style="width:40px;height:26px;padding:0;border:1px solid var(--line2);border-radius:4px;background:none"><input type="text" id="${id}T" class="hex" value="${hex(value).toUpperCase()}" spellcheck="false" style="flex:1;background:var(--bg2);border:1px solid var(--line);border-radius:5px;padding:4px 6px;font-family:Consolas,monospace;font-size:11px"></div></div>`;
  }
  function twoFields(a, b) { return `<div class="two">${a}${b}</div>`; }

  function renderProps() {
    const root = $('#props'), empty = $('#propsEmpty');
    const L = getSel();
    if (!L) { root.innerHTML = ''; empty.style.display = 'block'; return; }
    empty.style.display = 'none';
    const tag = L.type === 'text' ? 'TEXT' : L.type === 'image' ? 'IMAGE' : 'DECO · ' + (L.variant || '');
    const rot = Math.round(L.rotation || 0), opa = Math.round((L.opacity === undefined ? 1 : L.opacity) * 100);
    let h = `<div class="prop-head"><span class="tag">${esc(tag)}</span><input id="pName" value="${esc(L.name)}" spellcheck="false"></div>`;
    h += `<div class="prop-actions">
      <button class="mini" data-act="up">↑ 上移</button>
      <button class="mini" data-act="down">↓ 下移</button>
      <button class="mini" data-act="dup">⧉ 复制</button>
      <button class="mini" data-act="top">⤒ 置顶</button>
      <button class="mini" data-act="bottom">⤓ 置底</button>
      <button class="mini" data-act="lock">${L.locked ? '▣ 解锁' : '▢ 锁定'}</button>
      <button class="mini" data-act="vis">${L.visible === false ? '○ 显示' : '◉ 隐藏'}</button>
      <button class="mini danger" data-act="del">✕ 删除</button>
    </div>`;

    // ---- transform / compositing
    h += `<div class="prop-sec"><h4>变换 / 合成</h4>
      ${twoFields(
        `<div class="field"><label>X</label><input type="number" id="pX" value="${Math.round(L.x)}"></div>`,
        `<div class="field"><label>Y</label><input type="number" id="pY" value="${Math.round(L.y)}"></div>`)}
      <div style="height:6px"></div>
      ${twoFields(
        `<div class="field"><label>宽 W</label><input type="number" id="pW" value="${Math.round(L.w)}" ${L.type === 'text' ? 'disabled' : ''}></div>`,
        `<div class="field"><label>高 H</label><input type="number" id="pH" value="${Math.round(L.h)}" ${L.type === 'text' ? 'disabled' : ''}></div>`)}
      ${rangeRow('pRot', '旋转', -180, 180, 1, rot, v => v + '°')}
      ${rangeRow('pOpa', '不透明度', 0, 100, 1, opa, v => v + '%')}
      <div class="field"><label>混合模式</label><select id="pBlend">${BLENDS.map(([k, n]) => `<option value="${k}" ${(L.blend || 'normal') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    </div>`;

    // ---- type specific
    if (L.type === 'text') {
      const hasGrad = !!(L.gradient && L.gradient.length >= 2);
      const c1 = L.color || '#F4F3EE';
      const c2 = hasGrad ? L.gradient[1] : R.shade(c1, -0.25);
      h += `<div class="prop-sec"><h4>文字内容 / 字体</h4>
        <div class="field"><label>文案（回车换行）</label><textarea id="pText" spellcheck="false">${esc(L.text)}</textarea></div>
        <div class="field"><label>字体</label><select id="pFont">${FONTS.map(([k, n]) => `<option value="${k}" ${(L.font || 'cjk') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        ${twoFields(
          `<div class="field"><label>字号 px</label><input type="number" id="pSize" value="${L.size}" min="6" max="600"></div>`,
          `<div class="field"><label>字距 px</label><input type="number" id="pLs" value="${L.letterSpacing || 0}" step="0.5"></div>`)}
        ${rangeRow('pWeight', '字重', 100, 900, 10, L.weight || 400, v => v)}
        <div class="two" style="margin-bottom:6px">
          ${rangeRow('pLh', '行高', 0.7, 2.2, 0.02, L.lineHeight || 1.12, v => (+v).toFixed(2))}
          ${rangeRow('pSkew', '斜切', -30, 30, 1, L.skew || 0, v => v + '°')}
        </div>
        ${rangeRow('pStretch', '横向拉伸', 0.6, 1.6, 0.01, L.stretchX || 1, v => (+v).toFixed(2))}
        <div class="field"><label>对齐</label><div class="chips">
          ${['left', 'center', 'right'].map(a => `<button class="chipbtn ${(L.align || 'left') === a ? 'on' : ''}" data-align="${a}">${a === 'left' ? '左对齐' : a === 'center' ? '居中' : '右对齐'}</button>`).join('')}
          <button class="chipbtn ${L.vertical ? 'on' : ''}" data-toggle="vertical">竖排文字</button>
        </div></div>
      </div>
      <div class="prop-sec"><h4>填色 / 渐变 / 描边</h4>
        ${colorField('pColor', '填充色 A', c1)}
        ${colorField('pColorB', '填充色 B（渐变下端）', c2)}
        <div class="chips" style="margin:6px 0 8px">
          <button class="chipbtn ${hasGrad ? 'on' : ''}" data-toggle="gradient">${hasGrad ? '渐变填充 · 已启用' : '启用上下渐变'}</button>
          <button class="chipbtn ${L.fillMode === 'none' ? 'on' : ''}" data-toggle="fillnone">${L.fillMode === 'none' ? '仅描边' : '实心填充'}</button>
        </div>
        ${rangeRow('pStw', '描边粗细', 0, 5, 0.1, (L.stroke && L.stroke.width) || 0, v => (+v).toFixed(1))}
        ${colorField('pStc', '描边颜色', (L.stroke && L.stroke.color) || '#0B0D0F')}
        ${rangeRow('pShb', '投影模糊', 0, 60, 1, (L.shadow && L.shadow.blur) || 0, v => v)}
        ${rangeRow('pGlb', '彩色发光', 0, 60, 1, (L.glow && L.glow.blur) || 0, v => v)}
        ${colorField('pGlc', '发光颜色', (L.glow && L.glow.color) || state.scene.bg.colors.accent)}
      </div>`;
    }

    if (L.type === 'image') {
      const f = Object.assign({ hue: 0, sat: 1, bright: 1, contrast: 1, blur: 0 }, L.filter || {});
      const tint = L.tint || { color: state.scene.bg.colors.accent, amount: 0 };
      const gl = L.glow || { color: state.scene.bg.colors.accent, blur: 0 };
      const fb = L.fadeBottom || { height: 0, strength: 0 };
      h += `<div class="prop-sec"><h4>局部改色 · 仅作用于这一层</h4>
        <p class="note" style="margin:0 0 6px">人物层来自原片抠图，像素不做任何重绘；这里只调色 / 叠加色调。</p>
        ${rangeRow('pHue', '色相', -180, 180, 1, f.hue, v => v + '°')}
        ${rangeRow('pSat', '饱和度', 0, 2, 0.01, f.sat, v => (+v).toFixed(2))}
        ${rangeRow('pBright', '亮度', 0.4, 1.6, 0.01, f.bright, v => (+v).toFixed(2))}
        ${rangeRow('pContrast', '对比度', 0.5, 2, 0.01, f.contrast, v => (+v).toFixed(2))}
        ${colorField('pTintC', '叠加色调', tint.color)}
        ${rangeRow('pTintA', '色调强度', 0, 0.6, 0.01, tint.amount, v => (+v).toFixed(2))}
        <div class="chips" style="margin-top:6px">
          <button class="chipbtn" data-toggle="flipX">${L.flipX ? '已水平翻转' : '水平翻转'}</button>
          <button class="chipbtn" data-toggle="flipY">${L.flipY ? '已垂直翻转' : '垂直翻转'}</button>
          <button class="chipbtn" data-act2="resetaspect">恢复原比例</button>
          <button class="chipbtn" data-act2="replace">更换原片并重新抠图…</button>
          <button class="chipbtn" data-act2="resetgrade">重置调色</button>
        </div>
      </div>
      <div class="prop-sec"><h4>边缘融合</h4>
        ${colorField('pGlowC', '轮廓辉光颜色', gl.color)}
        ${rangeRow('pGlowB', '轮廓辉光强度', 0, 80, 1, gl.blur, v => v)}
        ${rangeRow('pFadeH', '底部渐隐高度', 0, 700, 5, fb.height, v => v + 'px')}
        ${rangeRow('pFadeS', '底部渐隐强度', 0, 1, 0.01, fb.strength, v => (+v).toFixed(2))}
      </div>`;
    }

    if (L.type === 'deco') {
      const v = L.variant;
      h += `<div class="prop-sec"><h4>装饰参数 · ${esc(DECO_LABEL[v] || v)}</h4>`;
      if (v !== 'overlay') h += colorField('pDecoColor', '颜色', L.color || state.scene.bg.colors.accent);
      if (v === 'shards') {
        h += rangeRow('pShN', '碎片数量', 1, 40, 1, L.count || 14, x => x) +
          rangeRow('pShS', '碎片大小', 6, 70, 1, L.size || 26, x => x) +
          `<div class="field"><label>随机种子</label><input type="number" id="pShSeed" value="${L.seed || 1}"></div>`;
      } else if (v === 'stars') {
        h += rangeRow('pStN', '星标数量', 1, 12, 1, L.count || 5, x => x) +
          rangeRow('pStS', '星标大小', 8, 60, 1, L.size || 24, x => x) +
          rangeRow('pStG', '间距', 0, 40, 1, L.gap === undefined ? 10 : L.gap, x => x);
      } else if (v === 'barcode') {
        h += `<div class="field"><label>条码内容（决定纹理）</label><input type="text" id="pBarCode" value="${esc(L.code || '')}" spellcheck="false"></div>`;
      } else if (v === 'gradient') {
        h += rangeRow('pGradFrom', '起点透明度', 0, 1, 0.01, L.from === undefined ? 0 : L.from, x => (+x).toFixed(2)) +
          rangeRow('pGradTo', '终点透明度', 0, 1, 0.01, L.to === undefined ? 0.9 : L.to, x => (+x).toFixed(2));
      } else if (v === 'overlay') {
        h += rangeRow('pOvGrain', '噪点颗粒', 0, 0.3, 0.01, L.grain || 0, x => (+x).toFixed(2)) +
          rangeRow('pOvScan', '扫描线', 0, 0.2, 0.005, L.scanline || 0, x => (+x).toFixed(3)) +
          rangeRow('pOvVig', '暗角', 0, 0.9, 0.01, L.vignette || 0, x => (+x).toFixed(2));
      } else if (v === 'slash') {
        h += rangeRow('pSlN', '斜线数量', 1, 14, 1, L.count || 7, x => x) +
          rangeRow('pSlS', '斜线粗细', 2, 24, 1, L.size || 9, x => x) +
          rangeRow('pSlH', '斜线高度', 8, 80, 1, L.height || 30, x => x);
      } else if (v === 'frame') {
        h += rangeRow('pFrL', '角标长度', 12, 90, 1, L.len || 44, x => x) +
          rangeRow('pFrT', '角标粗细', 1, 10, 1, L.thickness || 5, x => x);
      } else if (v === 'rect' || v === 'rule') {
        h += rangeRow('pRecR', '圆角', 0, 60, 1, L.radius || 0, x => x);
      }
      h += `<p class="note">拖动此层不会影响版式；需要整体重新构图请用顶部「② 智能排版」。</p></div>`;
    }

    root.innerHTML = h;
    bindProps(root, L);
  }

  function syncGeom() {
    const L = getSel(); if (!L) return;
    const set = (id, v) => { const e = document.getElementById(id); if (e && document.activeElement !== e) e.value = v; };
    set('pX', Math.round(L.x)); set('pY', Math.round(L.y));
    set('pW', Math.round(L.w)); set('pH', Math.round(L.h));
  }

  function bindProps(root, L) {
    const q = id => root.querySelector('#' + id);
    const on = (id, ev, fn) => { const e = q(id); if (e) e.addEventListener(ev, fn); };

    // name + actions
    const nameInp = q('pName');
    nameInp.addEventListener('focus', beginEdit);
    nameInp.addEventListener('input', () => { L.name = nameInp.value; renderLayers(); saveLocal(); });
    nameInp.addEventListener('blur', () => { commitEdit(); renderLayers(); });

    $$('[data-act]', root).forEach(b => b.addEventListener('click', () => doLayerAction(b.dataset.act, L)));

    // transform
    on('pX', 'change', () => { mutate(() => { L.x = parseFloat(q('pX').value) || 0; }); scheduleRender(); renderLayers(); });
    on('pY', 'change', () => { mutate(() => { L.y = parseFloat(q('pY').value) || 0; }); scheduleRender(); renderLayers(); });
    on('pW', 'change', () => {
      let nw = Math.max(20, parseFloat(q('pW').value) || L.w);
      mutate(() => { L.w = Math.round(nw); if (L.type === 'image') { const a = (L.srcW && L.srcH) ? L.srcW / L.srcH : L.w / L.h; L.h = Math.round(L.w / a); } });
      scheduleRender(); renderProps(); renderLayers();
    });
    on('pH', 'change', () => {
      let nh = Math.max(20, parseFloat(q('pH').value) || L.h);
      mutate(() => { if (L.type === 'image') { const a = (L.srcW && L.srcH) ? L.srcW / L.srcH : L.w / L.h; const cx = L.x + L.w / 2, by = L.y + L.h; L.h = Math.round(nh); L.w = Math.round(L.h * a); L.x = Math.round(cx - L.w / 2); L.y = Math.round(by - L.h); } else L.h = Math.round(nh); });
      scheduleRender(); renderProps(); renderLayers();
    });

    const bindRange = (id, apply, fmt) => {
      const e = q(id), o = q(id + 'V'); if (!e) return;
      e.addEventListener('pointerdown', beginEdit); e.addEventListener('keydown', beginEdit);
      e.addEventListener('input', () => { const v = parseFloat(e.value); apply(v); if (o) o.textContent = fmt(v); scheduleRender(); });
      e.addEventListener('change', () => { commitEdit(); saveLocal(); });
    };
    const bindColor = (id, apply) => {
      const e = q(id), t = q(id + 'T'); if (!e) return;
      e.addEventListener('input', () => { beginEdit(); apply(e.value); if (t) t.value = e.value.toUpperCase(); scheduleRender(); });
      e.addEventListener('change', () => { commitEdit(); saveLocal(); renderLayers(); });
      if (t) {
        t.addEventListener('focus', beginEdit);
        t.addEventListener('change', () => {
          let v = t.value.trim(); if (v && v[0] !== '#') v = '#' + v;
          if (!/^#[0-9a-fA-F]{6}$/.test(v)) { t.value = e.value.toUpperCase(); commitEdit(); return; }
          e.value = v; apply(v.toLowerCase()); commitEdit(); scheduleRender(); saveLocal();
        });
      }
    };

    bindRange('pRot', v => { L.rotation = v; }, v => v + '°');
    bindRange('pOpa', v => { L.opacity = v / 100; }, v => v + '%');
    on('pBlend', 'change', () => { mutate(() => { L.blend = q('pBlend').value; }); scheduleRender(); renderLayers(); });

    if (L.type === 'text') {
      const ta = q('pText');
      ta.addEventListener('focus', beginEdit);
      ta.addEventListener('input', () => { L.text = ta.value; T.remeasure(L); afterLayerChange(); });
      ta.addEventListener('blur', () => { commitEdit(); syncGeom(); });
      on('pFont', 'change', () => { mutate(() => { L.font = q('pFont').value; T.remeasure(L); }); scheduleRender(); syncGeom(); renderLayers(); });
      on('pSize', 'change', () => { mutate(() => { L.size = Math.max(6, parseFloat(q('pSize').value) || L.size); T.remeasure(L); }); scheduleRender(); syncGeom(); });
      on('pLs', 'change', () => { mutate(() => { L.letterSpacing = parseFloat(q('pLs').value) || 0; T.remeasure(L); }); scheduleRender(); syncGeom(); });
      bindRange('pWeight', v => { L.weight = v; T.remeasure(L); syncGeom(); }, v => String(v));
      bindRange('pLh', v => { L.lineHeight = v; T.remeasure(L); syncGeom(); }, v => (+v).toFixed(2));
      bindRange('pSkew', v => { L.skew = v; }, v => v + '°');
      bindRange('pStretch', v => { L.stretchX = v; T.remeasure(L); syncGeom(); }, v => (+v).toFixed(2));

      $$('[data-align]', root).forEach(b => b.addEventListener('click', () => {
        mutate(() => { L.align = b.dataset.align; }); renderProps(); scheduleRender();
      }));
      $$('[data-toggle]', root).forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.toggle;
        mutate(() => {
          if (k === 'vertical') L.vertical = !L.vertical;
          else if (k === 'gradient') { if (L.gradient) L.gradient = null; else { const c = L.color || '#F4F3EE'; L.gradient = [c, R.shade(c, -0.35)]; } }
          else if (k === 'fillnone') L.fillMode = L.fillMode === 'none' ? 'fill' : 'none';
          if (k === 'vertical' || k === 'gradient') T.remeasure(L);
        });
        renderProps(); scheduleRender(); renderLayers();
      }));

      bindColor('pColor', v => { L.color = v; if (L.gradient) L.gradient[0] = v; });
      bindColor('pColorB', v => { if (!L.gradient) L.gradient = [L.color || '#F4F3EE', v]; else L.gradient[1] = v; L.gradient[1] = v; });
      bindRange('pStw', v => { L.stroke = Object.assign({ color: '#0B0D0F' }, L.stroke, { width: v }); }, v => (+v).toFixed(1));
      bindColor('pStc', v => { L.stroke = Object.assign({ width: 1, color: '#0B0D0F' }, L.stroke, { color: v }); });
      bindRange('pShb', v => { L.shadow = Object.assign({ color: 'rgba(0,0,0,0.6)', x: 0, y: 8 }, L.shadow, { blur: v }); }, v => String(v));
      bindRange('pGlb', v => { L.glow = Object.assign({ color: state.scene.bg.colors.accent }, L.glow, { blur: v }); }, v => String(v));
      bindColor('pGlc', v => { L.glow = Object.assign({ blur: 16 }, L.glow, { color: v }); });
    }

    if (L.type === 'image') {
      L.filter = Object.assign({ hue: 0, sat: 1, bright: 1, contrast: 1, blur: 0 }, L.filter || {});
      L.tint = Object.assign({ color: state.scene.bg.colors.accent, amount: 0 }, L.tint || {});
      L.glow = Object.assign({ color: state.scene.bg.colors.accent, blur: 0 }, L.glow || {});
      L.fadeBottom = Object.assign({ height: 0, strength: 0 }, L.fadeBottom || {});
      bindRange('pHue', v => { L.filter.hue = v; }, v => v + '°');
      bindRange('pSat', v => { L.filter.sat = v; }, v => (+v).toFixed(2));
      bindRange('pBright', v => { L.filter.bright = v; }, v => (+v).toFixed(2));
      bindRange('pContrast', v => { L.filter.contrast = v; }, v => (+v).toFixed(2));
      bindColor('pTintC', v => { L.tint.color = v; });
      bindRange('pTintA', v => { L.tint.amount = v; }, v => (+v).toFixed(2));
      bindColor('pGlowC', v => { L.glow.color = v; });
      bindRange('pGlowB', v => { L.glow.blur = v; }, v => String(v));
      bindRange('pFadeH', v => { L.fadeBottom.height = v; }, v => v + 'px');
      bindRange('pFadeS', v => { L.fadeBottom.strength = v; }, v => (+v).toFixed(2));

      $$('[data-toggle]', root).forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.toggle; mutate(() => { L[k] = !L[k]; }); renderProps(); scheduleRender();
      }));
      $$('[data-act2]', root).forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.act2;
        if (k === 'resetaspect') {
          mutate(() => { const a = (L.srcW && L.srcH) ? L.srcW / L.srcH : L.w / L.h; const cx = L.x + L.w / 2, by = L.y + L.h; L.w = Math.round(L.h * a); L.x = Math.round(cx - L.w / 2); L.y = Math.round(by - L.h); });
          renderProps(); scheduleRender(); toast('已恢复原片比例');
        } else if (k === 'resetgrade') {
          mutate(() => { L.filter = { hue: 0, sat: 1, bright: 1, contrast: 1, blur: 0 }; L.tint = { color: state.scene.bg.colors.accent, amount: 0 }; L.fadeBottom = { height: 0, strength: 0 }; });
          renderProps(); scheduleRender(); toast('已重置本层调色');
        } else if (k === 'replace') { replaceInput.value = ''; replaceInput.click(); }
      }));
    }

    if (L.type === 'deco') {
      const v = L.variant;
      bindColor('pDecoColor', c => { L.color = c; });
      bindRange('pShN', x => { L.count = x; }, x => String(x));
      bindRange('pShS', x => { L.size = x; }, x => String(x));
      on('pShSeed', 'change', () => { mutate(() => { L.seed = parseInt(q('pShSeed').value) || 1; }); scheduleRender(); });
      bindRange('pStN', x => { L.count = x; }, x => String(x));
      bindRange('pStS', x => { L.size = x; }, x => String(x));
      bindRange('pStG', x => { L.gap = x; }, x => String(x));
      on('pBarCode', 'change', () => { mutate(() => { L.code = q('pBarCode').value; }); scheduleRender(); });
      bindRange('pGradFrom', x => { L.from = x; }, x => (+x).toFixed(2));
      bindRange('pGradTo', x => { L.to = x; }, x => (+x).toFixed(2));
      bindRange('pOvGrain', x => { L.grain = x; }, x => (+x).toFixed(2));
      bindRange('pOvScan', x => { L.scanline = x; }, x => (+x).toFixed(3));
      bindRange('pOvVig', x => { L.vignette = x; }, x => (+x).toFixed(2));
      bindRange('pSlN', x => { L.count = x; }, x => String(x));
      bindRange('pSlS', x => { L.size = x; }, x => String(x));
      bindRange('pSlH', x => { L.height = x; }, x => String(x));
      bindRange('pFrL', x => { L.len = x; }, x => String(x));
      bindRange('pFrT', x => { L.thickness = x; }, x => String(x));
      bindRange('pRecR', x => { L.radius = x; }, x => String(x));
    }
  }

  // ------------------------------------------------------------ layer actions
  function doLayerAction(act, L) {
    if (!L) return;
    const arr = state.scene.layers, i = arr.indexOf(L);
    if (act === 'del') { deleteLayer(L); return; }
    if (act === 'dup') {
      let copy;
      mutate(() => { copy = JSON.parse(JSON.stringify(L)); copy.id = newId(L.type); copy.name = L.name + ' 副本'; copy.x += 24; copy.y += 24; copy.locked = false; arr.splice(i + 1, 0, copy); });
      select(copy.id); refreshAll(); toast('已复制图层');
      return;
    }
    if (act === 'lock') { mutate(() => { L.locked = !L.locked; }); renderProps(); renderLayers(); return; }
    if (act === 'vis') { mutate(() => { L.visible = L.visible === false; }); afterLayerChange(); renderProps(); return; }
    const idx = { up: Math.min(arr.length - 1, i + 1), down: Math.max(0, i - 1), top: arr.length - 1, bottom: 0 }[act];
    if (idx === undefined || idx === i) return;
    mutate(() => { arr.splice(i, 1); arr.splice(idx, 0, L); });
    refreshAll();
  }
  function deleteLayer(L) {
    if (!L) return;
    mutate(() => { const i = state.scene.layers.indexOf(L); if (i >= 0) state.scene.layers.splice(i, 1); });
    state.sel = null; refreshAll(); toast('已删除图层 · 可 Ctrl+Z 撤销');
  }
  function insertBeforeOverlay(layer) {
    const arr = state.scene.layers;
    const oi = arr.findIndex(l => l.id === 'overlay');
    if (oi >= 0) arr.splice(oi, 0, layer); else arr.push(layer);
  }
  function addText() {
    const L = T.textLayer({ id: newId('txt'), name: '文字标题', text: 'NEW TITLE', font: 'cjk', size: 76, weight: 900, color: state.scene.bg.colors.ink, letterSpacing: 2, x: 96, y: 720 });
    mutate(() => insertBeforeOverlay(L));
    select(L.id); refreshAll();
  }
  function addRect() {
    const L = { id: newId('rect'), name: '色块', type: 'deco', variant: 'rect', visible: true, locked: false, opacity: 1, blend: 'normal', x: 100, y: 760, w: 240, h: 64, color: state.scene.bg.colors.accent };
    mutate(() => insertBeforeOverlay(L));
    select(L.id); refreshAll();
  }
  function addSlash() {
    const L = { id: newId('slash'), name: '斜线饰', type: 'deco', variant: 'slash', visible: true, locked: false, opacity: 1, blend: 'normal', x: 100, y: 780, w: 260, h: 34, count: 7, size: 9, gap: 14, height: 30, skew: 24, color: state.scene.bg.colors.accent };
    mutate(() => insertBeforeOverlay(L));
    select(L.id); refreshAll();
  }
  async function addImageFromFile(file) {
    if (STATIC) { toast('静态预览版不能上传新素材；请在本机运行 python server.py', true); return; }
    busy(true, '上传图片…');
    try {
      const dataUrl = await fileToDataURL(file);
      const res = await postJSON('api/upload', { image: dataUrl });
      const bw = Math.min(620, res.w), bh = Math.round(bw * res.h / res.w);
      const L = { id: newId('img'), name: '图片 · ' + file.name.replace(/\.[^.]+$/, '').slice(0, 16), type: 'image', src: res.src, visible: true, locked: false, opacity: 1, blend: 'normal', rotation: 0, x: Math.round(540 - bw / 2), y: Math.round(810 - bh / 2), w: bw, h: bh, srcW: res.w, srcH: res.h, filter: { hue: 0, sat: 1, bright: 1, contrast: 1, blur: 0 }, glow: null, fadeBottom: null };
      await R.loadImage(L.src);
      mutate(() => insertBeforeOverlay(L));
      select(L.id); refreshAll();
    } catch (e) { toast('添加图片失败：' + e.message, true); }
    busy(false);
  }

  // ------------------------------------------------------------ import / cutout
  async function importPhoto(file) {
    if (!file) return;
    if (STATIC) { toast('静态预览版不能抠图；本机运行 python server.py 后可用', true); return; }
    busy(true, '正在抠图（BRMG-1.4 本地推理）…');
    try {
      const dataUrl = await fileToDataURL(file);
      const res = await postJSON('api/cutout', { image: dataUrl, name: file.name });
      await R.loadImage(res.cutout.src);
      const c = state.scene.bg.colors;
      const scene = T.buildOperatorScene({
        cutout: { src: res.cutout.src, w: res.cutout.w, h: res.cutout.h },
        source: res.source.src,
        palette: { accent: c.accent, base: c.base, base2: c.base2, ink: c.ink, dim: c.dim },
        variant: $('#layoutSel').value || 'right',
      });
      scene.meta.sourceFile = file.name;
      scene.meta.sourceDim = [res.source.w, res.source.h];
      commitEdit();
      const snap = JSON.stringify(state.scene);
      state.scene = scene; pushUndoSnapshot(snap);
      state.sel = 'hero';
      await preloadSceneImages(scene);
      refreshAll(); saveLocal();
      toast(`抠图完成 ${res.seconds}s · 已自动排版（${res.source.w}×${res.source.h} 原片，人物未重绘）`);
    } catch (e) { toast('导入失败：' + e.message, true); }
    busy(false);
  }
  async function replaceHeroPhoto(file) {
    if (STATIC) { toast('静态预览版不能重新抠图；请在本机运行 python server.py', true); return; }
    const L = getSel(); if (!L || L.type !== 'image' || !file) return;
    busy(true, '正在抠图…');
    try {
      const dataUrl = await fileToDataURL(file);
      const res = await postJSON('api/cutout', { image: dataUrl, name: file.name });
      await R.loadImage(res.cutout.src);
      mutate(() => {
        const cx = L.x + L.w / 2, by = L.y + L.h;
        L.src = res.cutout.src; L.srcW = res.cutout.w; L.srcH = res.cutout.h;
        L.w = Math.round(L.h * res.cutout.w / res.cutout.h);
        L.x = Math.round(cx - L.w / 2); L.y = Math.round(by - L.h);
        L.name = '人物 · ' + file.name.replace(/\.[^.]+$/, '').slice(0, 14);
      });
      renderProps(); scheduleRender();
      toast('已替换为新的抠图');
    } catch (e) { toast('替换失败：' + e.message, true); }
    busy(false);
  }

  // ------------------------------------------------------------ canvas interactions
  function toScene(e) {
    const r = view.getBoundingClientRect();
    return { x: (e.clientX - r.left) * view.width / r.width, y: (e.clientY - r.top) * view.height / r.height };
  }
  function hitTest(p) {
    const arr = state.scene.layers;
    for (let i = arr.length - 1; i >= 0; i--) {
      const L = arr[i];
      if (L.visible === false || L.locked) continue;
      if (L.type === 'deco' && L.variant === 'overlay') continue;
      const cx = L.x + L.w / 2, cy = L.y + L.h / 2, a = -(L.rotation || 0) * Math.PI / 180;
      const dx = p.x - cx, dy = p.y - cy;
      const lx = dx * Math.cos(a) - dy * Math.sin(a) + L.w / 2;
      const ly = dx * Math.sin(a) + dy * Math.cos(a) + L.h / 2;
      if (lx >= -4 && ly >= -4 && lx <= L.w + 4 && ly <= L.h + 4) return L;
    }
    return null;
  }
  function onHandle(L, p) {
    const cx = L.x + L.w / 2, cy = L.y + L.h / 2, a = -(L.rotation || 0) * Math.PI / 180;
    const dx = p.x - cx, dy = p.y - cy;
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    const t = 20 * uiScale();
    return Math.abs(lx - L.w / 2) <= t && Math.abs(ly - L.h / 2) <= t;
  }

  view.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const p = toScene(e), sel = getSel();
    if (sel && sel.type === 'image' && !sel.locked && onHandle(sel, p)) {
      state.drag = { L: sel, mode: 'resize', aspect: (sel.srcW && sel.srcH) ? sel.srcW / sel.srcH : sel.w / sel.h, snapshot: JSON.stringify(state.scene), moved: false, anchorBottom: sel.id === 'hero' };
      view.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    const hit = hitTest(p);
    if (hit) {
      if (hit.id !== state.sel) select(hit.id);
      state.drag = { L: hit, mode: 'move', dx: p.x - hit.x, dy: p.y - hit.y, snapshot: JSON.stringify(state.scene), moved: false };
      view.setPointerCapture(e.pointerId); e.preventDefault();
    } else {
      select(null);
    }
  });
  view.addEventListener('pointermove', e => {
    const d = state.drag;
    if (!d) {
      const p = toScene(e), sel = getSel();
      view.style.cursor = (sel && sel.type === 'image' && !sel.locked && onHandle(sel, p)) ? 'nwse-resize' : (hitTest(p) ? 'move' : 'default');
      return;
    }
    const p = toScene(e), L = d.L;
    if (d.mode === 'move') {
      L.x = Math.round(p.x - d.dx); L.y = Math.round(p.y - d.dy);
    } else {
      let nw = Math.max(120, p.x - L.x);
      let nh = nw / d.aspect;
      if (d.anchorBottom) { const by = L.y + L.h; L.y = Math.round(by - nh); }
      L.w = Math.round(nw); L.h = Math.round(nh);
    }
    d.moved = true;
    syncGeom(); scheduleRender();
  });
  function endDrag(e) {
    const d = state.drag; if (!d) return;
    state.drag = null;
    if (d.moved && d.snapshot !== JSON.stringify(state.scene)) pushUndoSnapshot(d.snapshot);
    saveLocal(); renderProps(); renderLayers();
  }
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', endDrag);

  // ------------------------------------------------------------ exports
  function exportName(ext) {
    const base = projectName().replace(/[^\w\u4e00-\u9fff-]+/g, '_');
    return base + '.' + ext;
  }
  async function exportPng() {
    try {
      const s = state.scene;
      const c = document.createElement('canvas'); c.width = s.size.w; c.height = s.size.h;
      R.drawScene(c.getContext('2d'), s);
      const blob = await new Promise(res => c.toBlob(res, 'image/png'));
      const name = projectName().replace(/[^\w\u4e00-\u9fff-]+/g, '_');
      const dataUrl = c.toDataURL('image/png');
      download(URL.createObjectURL(blob), name + '.png');
      let saved = '';
      if (!STATIC) {
        try { const res = await postJSON('api/save-png', { name, dataUrl }); saved = ` → out/${name}.png`; } catch (e) { /* static */ }
      }
      toast(`PNG 已导出 · ${s.size.w}×${s.size.h} · ${(blob.size / 1024).toFixed(0)} KB${saved}`);
    } catch (e) { toast('导出 PNG 失败：' + e.message, true); }
  }
  function soloLayerDataUrl(s, L) {
    const c = document.createElement('canvas'); c.width = s.size.w; c.height = s.size.h;
    const x = c.getContext('2d');
    if (L.__bg) R.drawBackgroundOnly(x, s); else R.drawLayer(x, s, L);
    return c.toDataURL('image/png');
  }
  async function exportPsd() {
    if (STATIC) { toast('静态预览版不支持分层 PSD 导出；本机运行 python server.py 后可用', true); return; }
    const s = state.scene;
    busy(true, '正在逐层栅格化并打包分层 PSD…');
    try {
      const layers = [{ name: '00 背景 · ENDFIELD 着色器', dataUrl: soloLayerDataUrl(s, { __bg: true }), opacity: 1, blend: 'normal', hidden: false }];
      let i = 1;
      for (const L of s.layers) {
        layers.push({
          name: `${String(i).padStart(2, '0')} ${L.name}`, dataUrl: soloLayerDataUrl(s, L),
          opacity: L.opacity === undefined ? 1 : L.opacity, blend: L.blend || 'normal', hidden: L.visible === false,
        });
        i++;
      }
      const comp = document.createElement('canvas'); comp.width = s.size.w; comp.height = s.size.h;
      R.drawScene(comp.getContext('2d'), s);
      const name = projectName().replace(/[^\w\u4e00-\u9fff-]+/g, '_');
      const res = await postJSON('api/export-psd', { name, width: s.size.w, height: s.size.h, layers, composite: comp.toDataURL('image/png') });
      download(res.url + '?t=' + Date.now(), name + '.psd');
      toast(`分层 PSD 已导出 · ${res.layers.length} 层 · ${(res.bytes / 1048576).toFixed(1)} MB → out/${name}.psd`);
    } catch (e) { toast('导出 PSD 失败：' + e.message, true); }
    busy(false);
  }
  async function saveProject() {
    try {
      const name = projectName();
      if (STATIC) {
        const blob = new Blob([JSON.stringify(state.scene, null, 1)], { type: 'application/json' });
        download(URL.createObjectURL(blob), name + '.json');
        state.name = name; saveLocal(); toast('已下载工程 JSON（静态版无本地服务器）'); return;
      }
      state.name = name; state.scene.meta.schemeFile = name;
      const res = await postJSON('api/save-project', { name, scene: state.scene });
      saveLocal(); syncSchemeSel();
      toast('工程已保存 → ' + res.path);
    } catch (e) { toast('保存失败：' + e.message, true); }
  }
  function openProjectFile(file) {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const scene = normalizeSceneAssets(JSON.parse(fr.result));
        if (!scene || !scene.layers || !scene.size) throw new Error('不是 Poster Studio 工程文件');
        preloadSceneImages(scene).then(() => {
          commitEdit();
          state.scene = scene; state.name = file.name.replace(/\.json$/i, '');
          state.sel = scene.layers.find(l => l.id === 'hero') ? 'hero' : null;
          refreshAll(); saveLocal(); toast('已打开工程 · ' + file.name);
        });
      } catch (e) { toast('打开失败：' + e.message, true); }
    };
    fr.readAsText(file);
  }
  async function preloadSceneImages(scene) {
    const srcs = [...new Set(scene.layers.filter(l => l.type === 'image' && l.src).map(l => l.src))];
    await Promise.all(srcs.map(s => R.loadImage(s).catch(() => { })));
  }

  // ------------------------------------------------------------ hidden inputs + bindings
  const imgInput = document.createElement('input'); imgInput.type = 'file'; imgInput.accept = 'image/*'; imgInput.hidden = true; document.body.appendChild(imgInput);
  const replaceInput = document.createElement('input'); replaceInput.type = 'file'; replaceInput.accept = 'image/*'; replaceInput.hidden = true; document.body.appendChild(replaceInput);

  function bindUI() {
    $('#fileInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; importPhoto(f); });
    imgInput.addEventListener('change', e => { const f = e.target.files[0]; imgInput.value = ''; if (f) addImageFromFile(f); });
    replaceInput.addEventListener('change', e => { const f = e.target.files[0]; replaceInput.value = ''; if (f) replaceHeroPhoto(f); });
    $('#loadInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; openProjectFile(f); });

    const ss = $('#schemeSel'); if (ss) ss.addEventListener('change', () => { if (ss.value) loadSchemeFile(ss.value); else syncSchemeSel(); });
    $('#btnLayout').addEventListener('click', doSmartLayout);
    $('#layoutSel').addEventListener('change', doSmartLayout);
    $('#btnPng').addEventListener('click', exportPng);
    $('#btnPsd').addEventListener('click', exportPsd);
    $('#btnSave').addEventListener('click', saveProject);
    $('#btnUndo').addEventListener('click', undo);
    $('#btnRedo').addEventListener('click', redo);

    $('#addText').addEventListener('click', addText);
    $('#addImage').addEventListener('click', () => { imgInput.value = ''; imgInput.click(); });
    $('#addRect').addEventListener('click', addRect);
    $('#addSlash').addEventListener('click', addSlash);

    const ap = $('#accentPicker'), ah = $('#accentHex');
    ap.addEventListener('input', () => { ah.value = ap.value.toUpperCase(); applyAccentLive(ap.value); });
    ap.addEventListener('change', () => { refreshAll(); });
    ah.addEventListener('change', () => { let v = ah.value.trim(); if (v && v[0] !== '#') v = '#' + v; if (/^#[0-9a-fA-F]{6}$/.test(v)) applyAccent(v.toLowerCase()); else renderPalettes(); });

    $('#projName').addEventListener('change', () => { state.name = projectName(); saveLocal(); });

    window.addEventListener('keydown', e => {
      const t = e.target; const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
      if (typing) return;
      const L = getSel();
      if ((e.key === 'Delete' || e.key === 'Backspace') && L) { e.preventDefault(); deleteLayer(L); return; }
      if (e.key === 'Escape') { select(null); return; }
      if (L && e.key.startsWith('Arrow')) {
        e.preventDefault(); const s = e.shiftKey ? 10 : 1;
        mutate(() => { if (e.key === 'ArrowLeft') L.x -= s; if (e.key === 'ArrowRight') L.x += s; if (e.key === 'ArrowUp') L.y -= s; if (e.key === 'ArrowDown') L.y += s; });
        syncGeom(); afterLayerChange();
      }
    });
  }
  let accentTimer = null;
  function applyAccentLive(v) {
    const cur = state.scene.bg.colors.accent;
    if (v.toLowerCase() === String(cur).toLowerCase()) return;
    mutate(() => T.setAccent(state.scene, v, cur));
    clearTimeout(accentTimer); accentTimer = setTimeout(() => { render(); renderLayers(); renderProps(); }, 60);
  }
  function doSmartLayout() {
    const variant = $('#layoutSel').value || 'right';
    const hero = state.scene.layers.find(l => l.id === 'hero');
    if (!isOperatorScene(state.scene)) { toast('当前是固定主题方案：请用顶部「切换方案」换设计，或直接改字/改色/拖动图层', true); return; }
    if (!hero) { toast('当前工程没有人物层，智能排版仅支持干员档案模板', true); return; }
    mutate(() => T.applyOperatorLayout(state.scene, variant));
    refreshAll();
    toast('智能排版完成 · ' + ({ right: '人物靠右 / 标题左下', center: '人物居中 / 标题居中', left: '人物靠左 / 标题右下' }[variant]));
  }

  // ------------------------------------------------------------ default scene builder (for scripts)
  function defaultScene(opts) { return T.buildOperatorScene(opts || {}); }

  // ------------------------------------------------------------ boot
  async function detectMode() {
    try {
      const r = await fetch('api/health', { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); STATIC = !(j && j.ok); } else STATIC = true;
    } catch (e) { STATIC = true; }
    try {
      const r = await fetch('projects/manifest.json', { cache: 'no-store' });
      if (r.ok) { const m = await r.json(); MANIFEST = Array.isArray(m) ? m : (m.schemes || []); }
    } catch (e) { MANIFEST = []; }
    const sel = $('#schemeSel');
    if (sel) {
      if (MANIFEST.length) {
        const groups = {};
        for (const m of MANIFEST) { (groups[m.group] = groups[m.group] || []).push(m); }
        sel.innerHTML = '<option value="">切换方案（' + MANIFEST.length + ' 套）…</option>' +
          Object.keys(groups).map(g => '<optgroup label="' + esc(g) + '">' + groups[g].map(m => `<option value="${esc(m.file)}">${esc(m.title)}</option>`).join('') + '</optgroup>').join('');
      } else sel.style.display = 'none';
    }
  }
  async function boot() {
    const loads = [
      document.fonts.load('900 100px NotoSC'), document.fonts.load('700 40px NotoSC'), document.fonts.load('500 20px NotoSC'), document.fonts.load('400 20px NotoSC'),
      document.fonts.load('900 100px ArialBlack'), document.fonts.load('700 40px Bahn'), document.fonts.load('400 20px Consolas'), document.fonts.load('700 20px Consolas'),
      document.fonts.load('900 100px YaSong'), document.fonts.load('500 40px YaSong'), document.fonts.load('900 100px YanSong'), document.fonts.load('400 60px KaiBrush'),
      document.fonts.load('700 40px Palatino Linotype'), document.fonts.load('italic 700 40px Palatino Linotype'), document.fonts.load('400 40px Gabriola'),
    ];
    try { await Promise.all(loads.map(p => p.catch(() => null))); } catch (e) { }
    await document.fonts.ready;
    await detectMode();

    const params = new URLSearchParams(location.search);
    let scene = null, name = 'endfield_operator';
    const wantProject = params.get('project');
    if (wantProject) {
      try {
        const r = await fetch('projects/' + encodeURIComponent(wantProject) + '.json', { cache: 'no-store' });
        if (r.ok) { scene = normalizeSceneAssets(await r.json()); name = wantProject; }
      } catch (e) { }
    }
    if (!scene && !STATIC && !params.has('fresh') && !wantProject) {
      try {
        const saved = localStorage.getItem(LS_KEY);
        if (saved) { const o = JSON.parse(saved); if (o && o.scene && o.scene.layers && o.scene.layers.some(l => l.id === 'hero' || l.id === 'title-main' || l.id === 'name-cn')) { scene = normalizeSceneAssets(o.scene); name = o.name || name; } }
      } catch (e) { }
    }
    if (!scene && !STATIC) {
      try {
        const r = await fetch('api/project?name=endfield_operator', { cache: 'no-store' });
        const j = await r.json();
        if (j.ok && j.scene) { scene = normalizeSceneAssets(j.scene); name = j.name; }
      } catch (e) { }
    }
    if (!scene && MANIFEST.length) {
      try {
        const r = await fetch('projects/' + encodeURIComponent(MANIFEST[0].file) + '.json', { cache: 'no-store' });
        if (r.ok) { scene = normalizeSceneAssets(await r.json()); name = MANIFEST[0].file; }
      } catch (e) { }
    }
    if (!scene) scene = T.buildOperatorScene({});
    await preloadSceneImages(scene);

    state.scene = scene; state.name = name;
    state.sel = scene.layers.find(l => l.id === 'title-main') ? 'title-main' : (scene.layers.find(l => l.id === 'name-cn') ? 'name-cn' : (scene.layers.find(l => l.id === 'hero') ? 'hero' : null));
    const ls = $('#layoutSel');
    if (ls && ls.options.length) ls.value = params.get('layout') || 'right';
    bindUI();
    refreshAll();
    window.__posterReady = true;
  }

  window.__poster = {
    get scene() { return state.scene; }, state,
    get isStatic() { return STATIC; }, get manifest() { return MANIFEST; },
    render, refreshAll, select, defaultScene, loadSchemeFile,
    exportPng, exportPsd, saveProject,
    setLayout(v) { $('#layoutSel').value = v; doSmartLayout(); },
    loadScene(scene, name) { scene = normalizeSceneAssets(scene); return preloadSceneImages(scene).then(() => { state.scene = scene; state.name = name || state.name; state.sel = scene.layers.find(l => l.id === 'hero') ? 'hero' : null; refreshAll(); return true; }); },
  };

  boot().catch(err => { console.error(err); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;left:10px;bottom:10px;color:#f88;z-index:99">${esc(err && err.stack || err)}</pre>`); });
})();
