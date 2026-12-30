/* X-ray console: centring and collimation, exposure settings, exposure, image review, scoring, teaching steps. The workflow frame is in core.js. */
(function () {
'use strict';
const { $, $$ } = Core, Sm = XRSim, D0 = XRDATA, { VENDORS, REGIONS, CASES, MAS, near } = D0;
I18N.bind(D0); I18N.set(I18N.lang);   // app.js has already set the language, so switch right after registering
let H = null, C = null, busy = null, uid = 1, undo = null; const vols = {}, cache = new Map();
const S = () => C.S, V = () => C.V, reg = () => C.reg(), kase = () => C.kase(), cur = () => S().queue.find(q => q.id === S().sel), vw = k => reg().views[k], vname = k => vw(k).name;
const memo = (k, f) => { let a = cache.get(k); if (a === undefined) { a = f(); cache.set(k, a); if (cache.size > 200) cache.delete(cache.keys().next().value); } return a; };
const f1 = v => v < 1 ? v.toFixed(2) : v.toFixed(1), r5 = v => Math.round(v / 5) * 5;

/* ---------- Geometry and suitable settings ---------- */
/* Distance from the center to the skin follows the body outline in this range; the detector sits 30 mm further */
const G = k => memo(`g${S().region}${k}`, () => { const { dir, box } = vw(k), b = CTSim.bounds(H, box[4], box[5], o => H.raw[o] > -300), m = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2]; return { dir, box, fat: kase().size || 1, back: (dir === 'ap' ? b[3] - m[1] : dir === 'pa' ? m[1] - b[2] : b[1] - m[0]) + 30, front: dir === 'ap' ? m[1] - b[2] : dir === 'pa' ? b[3] - m[1] : m[0] - b[0] }; });
const mag = (k, p) => p.sid * 10 / (p.sid * 10 - G(k).back);
const shot = (g, p, w = 84) => { const pr = Sm.project(H, g, p, w, Math.max(20, Math.round(w * p.fh / p.fw))), sg = Sm.signal(pr, p); return { pr, sg, lv: Sm.level(pr, sg) }; };
/* Target exposure comes from a standard body and the recommended settings. For another body size or voltage, recompute the mAs for the same detector signal */
const EI = k => memo(`ei${S().region}${k}`, () => { const p = vw(k).p; return shot({ ...G(k), fat: 1 }, p).lv * p.mas; });
function recP(k) { return memo(`rec${S().id}${k}`, () => { const p = { ...vw(k).p, ...((kase().want || {})[k] || {}) }; if (kase().want || kase().size) p.mas = near(MAS, EI(k) / shot(G(k), p).lv); return p; }); }
const recMas = k => memo(`rm${S().id}${k}`, () => { const p = recP(k); return EI(k) / shot(G(k), p).lv; });
/* Automatic exposure: stop when the selected chambers receive the set signal */
const CT0 = (k, a) => memo(`ct${S().id}${k}${a}`, () => { const p = { ...recP(k), aec: a }, r = recP(k).aec === 'off' ? 'mid' : recP(k).aec, s = shot(G(k), p); return Sm.chamber(s.pr, s.sg, r) * recMas(k); });
function calc(k, p) {                               // Actual exposure, exposure index, dose, time
  return memo(JSON.stringify([S().id, k, p]), () => { const g = G(k), s = shot(g, p), max = p.ma * 1; let mas = p.mas; if (p.aec !== 'off') mas = Math.max(.3, Math.min(max, CT0(k, p.aec) / Sm.chamber(s.pr, s.sg, p.aec))); return { mas, di: 10 * Math.log10(s.lv * mas / EI(k)), t: mas / p.ma, ...Sm.dose(H, g, p, mas) }; });
}
const refDose = k => calc(k, { ...recP(k), aec: 'off', mas: recMas(k) });

/* ---------- Case state ---------- */
const restore = () => { if (undo) undo(); undo = null; };
function init(s, c) { cache.clear(); uid = 1; Object.assign(s, { queue: [], sel: null, vp: 'pos', side: 'par', tab: null, show: null, time: 0, dap: 0, fresh: true }); restore(); if (H && c.lesions.length) undo = Sm.patch(H, c.lesions); }
function mk(k) {                                    // The unit is still where the previous patient left it, so the user has to centre it
  const w = vw(k).p, p = { ...w }; if (!kase().free) { const j = uid % 2 ? 1 : -1; Object.assign(p, { cz: Math.round(w.cz - 42 * j), cx: 24 * j, rot: 8 * j, ang: 0, sid: 110, fw: Math.min(430, r5(w.fw * 1.3)), fh: Math.min(430, r5(w.fh * 1.25)), resp: 'free' }); } else p.cz = Math.round(p.cz); return { id: 'q' + uid++, key: k, p, scans: [] };
}
function build() { const s = S(); s.fresh = false; s.queue = kase().need.map(mk); s.sel = s.queue[0].id; }
const speed = p => { const c = kase(), s = S(), R = reg(); return (c.motion || 0) * (s.prep.includes('still') || !R.prep.includes('still') ? 1 : 1.5) + (R.prep.includes('still') && !s.prep.includes('still') ? 5 : 1) + (R.prep.includes('breath') && p.resp === 'free' ? 5 : 0); };
const env = p => ({ move: speed(p) * 1, coached: !reg().prep.includes('breath') || S().prep.includes('breath'), metal: kase().metal && !S().prep.includes('metal') ? kase().metal : null, mark: S().set.mark || 'edge' });

/* ---------- Image review ---------- */
function truth(sc) {
  if (sc.t) return sc.t; const { key: k, p } = sc, w = recP(k), g = G(k), b = g.box, M = mag(k, p), hw = p.fw / M / 2, hh = p.fh / M / 2, W = (g.dir === 'lat' ? b[3] - b[2] : b[1] - b[0]) / 2, tilt = Math.abs(p.ang - w.ang), f = [];
  const out = Math.max(p.cz + hh < b[5] ? b[5] - p.cz - hh : 0, p.cz - hh > b[4] ? p.cz - hh - b[4] : 0, W + Math.abs(p.cx) - hw), area = p.fw * p.fh / (w.fw * w.fh) * (w.sid / p.sid) ** 0, dz = Math.abs(p.cz - w.cz), dx = Math.abs(p.cx), far = p.sid < w.sid * .85 || p.sid > w.sid * 1.2, d = sc.r.di, move = sc.env.move * sc.r.t, resp = w.resp !== 'free' && (p.resp !== w.resp || !sc.env.coached);
  if (d < -2.4) f.push('under'); if (d > 2.4) f.push('over'); if (out > 5) f.push('cut'); if (area > 1.5) f.push('wide'); if (Math.abs(p.rot) > 4) f.push('rot'); if (dz > 30 || dx > 22 || tilt > 6 || far) f.push('center'); if (resp) f.push('resp'); if (move > .9) f.push('motion'); if (Math.abs(p.kv / w.kv - 1) > .14) f.push('kv'); if (p.grid !== w.grid) f.push('grid'); if (sc.env.metal) f.push('metal'); if (sc.env.mark !== 'edge') f.push('mark');
  return sc.t = { f, out: Math.max(0, out), area, dz, dx, tilt, far, d, move };
}
const probe = q => truth({ key: q.key, p: q.p, env: env(q.p), r: calc(q.key, q.p) });

/* ---------- UI ---------- */
const PANES = () => [['pos', tr('摆位')], ['img', tr('图像')]], note = t => { const e = $('#rx'); if (e) e.textContent = t; };
function view(el) {
  const s = S(); if (s.fresh) build(); if (!Object.keys(V().tabs).includes(s.tab)) s.tab = Object.keys(V().tabs)[0]; el.className = 'stage';
  el.innerHTML = `<div class="seg vpick">${PANES().map(([k, n]) => `<button data-vp="${k}">${n}</button>`).join('')}</div><div class="fit duo"><div class="views" id="views">
  <div class="vp" data-v="pos"><canvas id="skin"></canvas><canvas class="topc" role="img" aria-label="${tr('从球管一侧看到的患者。拖动光野移动中心线，拖动四边改变照射野，也可以输入数值')}"></canvas><div class="tag" id="ptag"></div><span class="or l" id="pl"></span><span class="or r" id="pr"></span></div>
  <div class="vp" data-v="img"><canvas id="img"></canvas><div class="over" id="rmid"></div><div class="tag" id="rtag"></div><div class="foot" id="rfoot"></div></div></div></div>
  <div class="dock">${s.mode === 'practice' ? `<button id="hint" aria-pressed="${s.hint}">${tr('提示')}</button>` : ''}<button id="def"><span class="x">${tr('恢复默认条件')}</span><span class="o">${tr('默认')}</span></button><span class="div"></span><button class="go" id="run"></button></div>`;
  $$('button[data-vp]', el).forEach(b => b.onclick = () => pick(b.dataset.vp)); pick(s.vp); bindLight();
  if ($('#hint')) $('#hint').onclick = e => { s.hint = !s.hint; e.currentTarget.setAttribute('aria-pressed', s.hint); side(); light(); };
  $('#def').onclick = () => { const q = cur(), w = vw(q.key).p; for (const k of ['kv', 'mas', 'ma', 'aec', 'grid', 'foc']) q.p[k] = w[k]; side(); light(); note(tr('已恢复这个体位的默认曝光条件，位置和照射野不变。')); };
  $('#run').onclick = run; side(); skin(); result();
}
function pick(k) { S().vp = k; const v = $('#views'); if (!v) return; v.dataset.vp = k; $$('.vpick [data-vp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.vp === k)); if (k === 'pos') light(); }
const holdMA = p => p.foc === 's' && p.ma > 250;
function side() {
  const s = S(), c = kase(), q = cur(), el = $('#side'), top = el.scrollTop;
  el.innerHTML = `${s.mode === 'teach' ? '<div id="guide"></div>' : ''}<div class="list">${s.queue.map(x => `<button class="it" data-q="${x.id}" aria-pressed="${x.id === s.sel}"><span>${vname(x.key)}</span><span class="num">${x.scans.length ? tr`已曝光 ${x.scans.length} 次` : ''}</span></button>`).join('')}</div>
  <div class="row two-up"><select id="addseq" aria-label="${tr('添加体位')}"><option value="">${tr('添加体位')}</option>${Object.keys(reg().views).map(k => `<option value="${k}">${vname(k)}</option>`).join('')}</select>${c.free ? `<button id="other">${tr('换病例')}</button>` : `<button id="finish">${tr('结束并评分')}</button>`}</div>${s.hint && s.mode === 'practice' ? `<p class="tip">${c.tip}</p>` : ''}
  <div class="seg main-seg"><button data-side="par" aria-pressed="${s.side === 'par'}">${tr('参数')}</button><button data-side="qc" aria-pressed="${s.side === 'qc'}">${tr('图像判断')}</button></div><div id="body"></div>`;
  $$('[data-q]', el).forEach(b => b.onclick = () => { if (!busy) select(b.dataset.q); }); $$('[data-side]', el).forEach(b => b.onclick = () => { s.side = b.dataset.side; side(); });
  $('#addseq').onchange = e => { if (!e.target.value || busy) return; const n = mk(e.target.value); s.queue.push(n); select(n.id); };
  if ($('#other')) $('#other').onclick = () => { if (!busy) C.caseList(); };
  if ($('#finish')) $('#finish').onclick = () => { if (busy) return; const m = c.need.filter(k => !s.queue.some(x => x.key === k && x.scans.length)); if (m.length && !s.sure) { s.sure = true; $('#finish').textContent = tr('仍要结束'); $('#body').insertAdjacentHTML('afterbegin', `<p class="msg bad" role="status">${tr`还没有完成：${m.map(vname).join(tr('、'))}。`}</p>`); return; } C.finish(); };
  if (s.side === 'par') panel(q); else { const r = shown(); C.qcView($('#body'), r && r.sc, side); if (r && (r.sc.qc && s.mode !== 'exam' || c.free)) $('#body').insertAdjacentHTML('beforeend', `<p class="mut">${tr`偏离指数 ${(r.sc.r.di > 0 ? '+' : '') + r.sc.r.di.toFixed(1)}，在 −2 到 +2 之间较合适。实际 ${f1(r.sc.r.mas)} mAs，体表入射剂量约 ${f1(r.sc.r.esak)} mGy。`}</p>`); }
  el.scrollTop = top; readout(); C.guide();
}
function select(id) { const s = S(); s.sel = id; const q = cur(); s.show = q.scans.length ? { q: q.id, n: q.scans.length - 1 } : null; s.side = s.show && !kase().free && !q.scans[s.show.n].qc ? 'qc' : 'par'; side(); skin(); result(); }
function panel(q) {
  const s = S(), el = $('#body'), T = Object.keys(V().tabs), g = vw(q.key).p; if (!T.includes(s.tab)) s.tab = T[0]; const list = V().tabs[s.tab], first = s.tab === T[0], val = x => x.opts ? q.p[x.k] : Math.round(q.p[x.k]), chg = x => !first && String(q.p[x.k]) !== String(g[x.k]), off = x => x.k === 'mas' && q.p.aec !== 'off';
  el.innerHTML = `<div class="read" id="read"></div><div id="msgs"></div><p class="mut msg" id="rx" role="status"></p><div class="seg tabs">${T.map(t => `<button data-tab="${t}" aria-pressed="${t === s.tab}">${tr(t)}</button>`).join('')}</div>
  ${list.map(x => `<div class="par ${chg(x) ? 'chg' : ''}"><label for="p-${x.k}">${tr(x.label)} <span class="u">${x.unit}</span></label>${x.opts ? `<select id="p-${x.k}" ${off(x) ? 'disabled' : ''}>${off(x) ? `<option>${tr('自动')}</option>` : (x.opts.some(o => String(o[0]) === String(val(x))) ? x.opts : [[val(x), String(val(x))], ...x.opts]).map(([a, n]) => `<option value="${a}" ${String(a) === String(val(x)) ? 'selected' : ''}>${tr(n)}</option>`).join('')}</select>` : `<input id="p-${x.k}" type="number" inputmode="decimal" min="${x.min}" max="${x.max}" step="${x.step}" value="${val(x)}">`}${s.hint ? `<small>${tr(x.tip)}</small>` : ''}</div>`).join('')}`;
  $$('[data-tab]', el).forEach(b => b.onclick = () => { s.tab = b.dataset.tab; panel(q); readout(); C.guide(); $(`[data-tab="${s.tab}"]`).focus({ preventScroll: true }); });
  list.forEach(x => { const i = $('#p-' + x.k); i.onchange = i.oninput = e => {
    if (busy) return; let v = x.opts ? (x.num ? +i.value : i.value) : +i.value; if (!x.opts) { if (i.value === '' || !isFinite(v)) { if (e.type === 'change') i.value = val(x); return; } const w = Math.min(x.max, Math.max(x.min, v)); if (w !== v && e.type === 'input') return; v = w; if (e.type === 'change') i.value = v; }
    q.p[x.k] = v; i.closest('.par').classList.toggle('chg', chg(x)); if (x.k === 'aec') { panel(q); $('#p-aec').focus({ preventScroll: true }); } if (x.k === 'rot') soonSkin(); else light(); soonRead(); C.soon();
  }; });
}
let tr1 = null, tr2 = null; const soonRead = () => { clearTimeout(tr1); tr1 = setTimeout(readout, 90); }, soonSkin = () => { clearTimeout(tr2); tr2 = setTimeout(skin, 60); };
function readout() {
  const s = S(); if (!s || s.step !== 'scan' || !s.queue.length) return; const q = cur(), p = q.p, rd = $('#read'), auto = p.aec !== 'off', lim = vw(q.key).lim;
  if (rd) {
    const r = calc(q.key, p); rd.innerHTML = [[tr('曝光量'), auto ? tr('自动') : p.mas, 'mAs'], [tr('体表入射剂量'), auto && !s.hint ? '–' : f1(r.esak), 'mGy']].map(([a, b, u]) => `<div class="big">${a}<b>${b}</b>${u}</div>`).join('') + [[tr('曝光时间'), auto && !s.hint ? '–' : Math.max(1, Math.round(r.t * 1000)) + ' ms'], [tr('照射野'), `${p.fw}×${p.fh}`], ['SID', p.sid + ' cm'], [tr('剂量面积乘积'), auto && !s.hint ? '–' : Math.round(r.dap) + ' µGy·m²']].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('');
    const w = []; if (s.hint && lim && r.esak > lim) w.push(tr`体表入射剂量超过我国典型成人的参考水平 ${lim} mGy。`); $('#msgs').innerHTML = (holdMA(p) ? `<p class="msg bad">${tr('小焦点最多用 250 mA。请降低管电流，或换大焦点。')}</p>` : '') + w.map(t => `<p class="msg mut">${t}</p>`).join(''); note(tr`对准部位、设好条件后，点“${tr(V().run)}”。`);
  }
  const r = $('#run'); if (r && !busy) { r.textContent = tr(V().run); r.disabled = holdMA(p); } C.clock();
}

/* Positioning view: body surface, light field, chambers */
const FV = () => reg().F; let sk = null;
function skin() {
  const s = S(), q = cur(), cv = $('#skin'); if (!cv || !q) return; const w = 220, g = G(q.key); sk = memo(`sk${s.region}${q.key}${q.p.rot}`, () => Sm.skin(H, g, q.p.rot, FV(), w));
  const t = document.createElement('canvas'); t.width = t.height = w; const x = t.getContext('2d'), d = x.createImageData(w, w); for (let i = 0; i < w * w; i++) { const v = sk.a[i]; d.data[i * 4] = v * 196; d.data[i * 4 + 1] = v * 206; d.data[i * 4 + 2] = v * 222; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0);
  const b = cv.getBoundingClientRect(), W = 720, Hh = Math.round(W * (b.height || 9) / (b.width || 8)); cv.width = W; cv.height = Hh; const y = cv.getContext('2d'), k = Math.max(W, Hh); y.imageSmoothingQuality = 'high'; y.drawImage(t, (W - k) / 2, (Hh - k) / 2, k, k);
  $('#ptag').textContent = vname(q.key); const xd = Math.abs(sk.r[0]) > Math.abs(sk.r[1]), pos = xd ? sk.r[0] > 0 : sk.r[1] > 0, n = xd ? [tr('右'), tr('左')] : [tr('前'), tr('后')]; $('#pl').textContent = pos ? n[0] : n[1]; $('#pr').textContent = pos ? n[1] : n[0]; light();
}
/* View coordinates: origin at the target center, horizontal axis to the right of the view, vertical axis towards the head */
function frame() { const cv = $('.vp[data-v=pos] .topc'), w = cv.clientWidth, h = cv.clientHeight, k = Math.max(w, h) / FV(), m = sk.m[2]; return { cv, w, h, k, X: a => w / 2 + a * k, Y: z => h / 2 - (z - m) * k }; }
function light() {
  const s = S(), q = s && s.queue.length && cur(); if (!q || !sk || !$('.vp[data-v=pos] .topc') || !$('.vp[data-v=pos] .topc').clientWidth) return; const { cv, w, h, k, X, Y } = frame(), p = q.p, M = mag(q.key, p), hw = p.fw / M / 2, hh = p.fh / M / 2, dpr = Math.min(2, devicePixelRatio || 1), c = X(sk.su * p.cx), y = Y(p.cz), g = G(q.key), b = g.box, W = (g.dir === 'lat' ? b[3] - b[2] : b[1] - b[0]) / 2;
  cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr); const ln = (a, b1, a2, b2) => { x.beginPath(); x.moveTo(a, b1); x.lineTo(a2, b2); x.stroke(); };
  x.fillStyle = 'rgba(0,0,0,.42)'; x.beginPath(); x.rect(0, 0, w, h); x.rect(c - hw * k, y - hh * k, 2 * hw * k, 2 * hh * k); x.fill('evenodd'); x.fillStyle = 'rgba(255,240,190,.13)'; x.fillRect(c - hw * k, y - hh * k, 2 * hw * k, 2 * hh * k);
  x.strokeStyle = '#ffd84a'; x.lineWidth = 2; x.strokeRect(c - hw * k, y - hh * k, 2 * hw * k, 2 * hh * k); x.lineWidth = 1.2; ln(c, y - hh * k, c, y + hh * k); ln(c - hw * k, y, c + hw * k, y); x.fillStyle = '#ffd84a'; [[c, y - hh * k], [c, y + hh * k], [c - hw * k, y], [c + hw * k, y]].forEach(([a, e]) => { x.beginPath(); x.arc(a, e, 5.500, 0, 7); x.fill(); });
  if (s.hint) { x.strokeStyle = '#6fe0d8'; x.lineWidth = 1.5; x.setLineDash([6, 6]); x.strokeRect(X(-W), Y(b[5]), 2 * W * k, (b[5] - b[4]) * k); x.setLineDash([]); const r = recP(q.key); ln(X(0) - 8, Y(r.cz), X(0) + 8, Y(r.cz)); ln(X(0), Y(r.cz) - 8, X(0), Y(r.cz) + 8); }
  if (p.aec !== 'off') { x.strokeStyle = '#a9cbff'; x.lineWidth = 1.5; for (const [a, e] of Sm.CH[p.aec]) x.strokeRect(c + (sk.su * a / M - 22) * k, y - (e / M + 28) * k, 44 * k, 56 * k); }
  if (p.ang) { x.fillStyle = '#ffd84a'; x.font = '13px "Instrument Sans",system-ui,sans-serif'; x.fillText(tr`球管向${p.ang > 0 ? tr('头侧') : tr('足侧')}倾斜 ${Math.abs(p.ang)}°`, Math.max(8, c - hw * k + 8), Math.max(40, y - hh * k + 20)); }
}
function bindLight() {
  const cv = $('.vp[data-v=pos] .topc'); let d = null; const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, show = () => { const p = cur().p; for (const k of ['cz', 'cx', 'fw', 'fh']) { const i = $('#p-' + k); if (i) i.value = Math.round(p[k]); } };
  cv.onpointerdown = e => { if (busy) return; const [x, y] = at(e), f = frame(), p = cur().p, M = mag(cur().key, p), c = f.X(sk.su * p.cx), cy = f.Y(p.cz), hw = p.fw / M / 2 * f.k, hh = p.fh / M / 2 * f.k, dx = Math.abs(Math.abs(x - c) - hw), dy = Math.abs(Math.abs(y - cy) - hh); d = { x, y, k: dx < 16 && Math.abs(y - cy) < hh + 10 && dx <= dy ? 'fw' : dy < 16 && Math.abs(x - c) < hw + 10 ? 'fh' : 'move' }; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* Dragging still works where this is unsupported */ } };
  cv.onpointermove = e => { if (!d) return; const [x, y] = at(e), f = frame(), p = cur().p, M = mag(cur().key, p), cl = (v, a, b) => Math.max(a, Math.min(b, v)); if (d.k === 'move') { p.cx = cl(p.cx + (x - d.x) / f.k * sk.su, -150, 150); p.cz = cl(p.cz - (y - d.y) / f.k, 0, 680); } else if (d.k === 'fw') p.fw = cl(2 * M * Math.abs(x - f.X(sk.su * p.cx)) / f.k, 80, 430); else p.fh = cl(2 * M * Math.abs(y - f.Y(p.cz)) / f.k, 80, 430); d.x = x; d.y = y; light(); show(); };
  cv.onpointerup = cv.onpointercancel = () => { if (d) { const p = cur().p; p.cx = Math.round(p.cx); p.cz = Math.round(p.cz); p.fw = r5(p.fw); p.fh = r5(p.fh); d = null; light(); show(); readout(); C.soon(); } };
}
addEventListener('resize', () => { if (C.S && C.S.step === 'scan' && $('#skin')) { skin(); } });

/* Images */
const shown = () => { const s = S(); if (!s || !s.show) return null; const q = s.queue.find(x => x.id === s.show.q); return q && q.scans[s.show.n] ? { q, sc: q.scans[s.show.n] } : null; };
function picture(sc) {
  return memo('im' + sc.id, () => { const w = 460, p = sc.p, h = Math.round(w * p.fh / p.fw), g = G(sc.key), m = sc.env.metal && Sm.patch(H, sc.env.metal.map(c => ({ c, r: [4, 4, 5], hu: 9000 }))), pr = Sm.project(H, g, { ...p, resp: sc.env.coached ? p.resp : 'free' }, w, h); if (m) m(); const M = mag(sc.key, p), spot = (p.foc === 's' ? .6 : 1.2) * (M - 1); return { a: Sm.image(pr, Sm.signal(pr, p), sc.r.mas, { seed: sc.seed, blur: spot > .3 ? spot : 0, move: sc.env.move * sc.r.t > .3 ? sc.env.move * sc.r.t : 0 }), w, h }; });
}
function result() {
  const r = shown(), mid = $('#rmid'), cv = $('#img'); if (!mid || busy) return; if (!r) { mid.innerHTML = `<p>${tr('曝光后的图像显示在这里')}</p>`; $('#rtag').textContent = tr('图像'); $('#rfoot').innerHTML = ''; cv.width = cv.height = 1; return; }
  const { q, sc } = r, s = S(), im = picture(sc), t = document.createElement('canvas'); mid.innerHTML = ''; t.width = im.w; t.height = im.h; const x = t.getContext('2d'), d = x.createImageData(im.w, im.h), inv = s.inv, ga = s.dark || 1;
  for (let i = 0; i < im.a.length; i++) { const v = Math.pow(im.a[i], ga), u = (inv ? 1 - v : v) * 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = u; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0);
  const b = cv.getBoundingClientRect(), W = 900, Hh = Math.round(W * (b.height || 9) / (b.width || 8)), k = Math.min(W / im.w, Hh / im.h), w = im.w * k, h = im.h * k, x0 = (W - w) / 2, y0 = (Hh - h) / 2; cv.width = W; cv.height = Hh; const y = cv.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(t, x0, y0, w, h);
  const m = sc.env.mark, L = reg().side, lat = vw(sc.key).dir === 'lat', left = lat || L === 'R'; if (m) { y.font = `700 ${m === 'post' ? 40 : 54}px "Instrument Sans",system-ui,sans-serif`; y.fillStyle = m === 'post' ? '#ffd84a' : inv ? '#000' : '#fff'; y.textAlign = 'center'; const e = m === 'over' ? [.42, .5] : [left ? .08 : .92, .12]; y.fillText(m === 'post' ? `[${L}]` : L, x0 + w * e[0], y0 + h * e[1]); }
  $('#rtag').innerHTML = `${vname(q.key)}<br>${Math.round(sc.p.kv)} kV，${f1(sc.r.mas)} mAs`.replace('，', tr('，')); $('#rfoot').innerHTML = `${q.scans.length > 1 ? `<select id="nth" aria-label="${tr('第几次曝光')}">${q.scans.map((_, i) => `<option value="${i}" ${i === s.show.n ? 'selected' : ''}>${tr`第 ${i + 1} 次`}</option>`).join('')}</select>` : ''}<button id="inv" aria-pressed="${!!inv}">${tr('反相')}</button><input type="range" id="dark" min="0.5" max="2" step="0.05" value="${ga}" aria-label="${tr('亮度')}">`;
  $('#inv').onclick = () => { s.inv = !s.inv; result(); $('#inv').focus({ preventScroll: true }); }; $('#dark').onchange = e => { s.dark = +e.target.value; result(); $('#dark').focus({ preventScroll: true }); }; if ($('#nth')) $('#nth').onchange = e => { s.show.n = +e.target.value; side(); result(); };
}

/* ---------- Exposure ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function run() {
  if (busy) return; const s = S(), q = cur(); if (holdMA(q.p)) return; const job = busy = { stop: false }, p = { ...q.p }, e = env(p), r = calc(q.key, p), sc = { id: `${s.id}-${q.id}-${q.scans.length}-${Date.now()}`, key: q.key, p, env: e, r, seed: q.scans.length * 5 + uid };
  $('#run').disabled = true; $('#run').textContent = tr('曝光中'); pick('img'); $('#rfoot').innerHTML = ''; $('#rtag').textContent = vname(q.key); $('#img').width = $('#img').height = 1; $('#rmid').innerHTML = `<p>${p.resp === 'in' ? tr('吸气，屏住') : p.resp === 'ex' ? tr('呼气，屏住') : tr('保持不动')}</p>`; await wait(520); if (job.stop || C.S !== s || !$('#rmid')) { if (busy === job) busy = null; return; }
  $('#rmid').innerHTML = `<p>${tr('曝光中')}</p>`; await wait(60); picture(sc); busy = null; if (job.stop || C.S !== s) return; q.scans.push(sc); s.dap += r.dap; s.time += 25; s.show = { q: q.id, n: q.scans.length - 1 }; s.side = kase().free ? 'par' : 'qc'; if (s.step === 'scan' && $('#rmid')) { side(); result(); }
}

/* ---------- Scoring ---------- */
const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - b) / (a - b)));
function grade(it, err) {
  const s = S(), c = kase(), gn = [], im = [], dn = [], n = c.need.length; let ge = 0, img = 0, lim = 0; if (s.fresh) build(); const GEO = { cut: 'cover', wide: 'colli', rot: 'rot', center: 'center' };
  c.need.forEach(k => {
    const all = s.queue.filter(q => q.key === k).flatMap(q => q.scans), sc = all[all.length - 1], nm = vname(k); lim += refDose(k).dap; if (!sc) { err('missing'); gn.push(tr`${nm}：没有完成。`); im.push(tr`${nm}：没有完成。`); return; }
    const t = truth(sc), bad = t.f.filter(x => GEO[x]); bad.forEach(x => err('geo:' + GEO[x])); ge += (ramp(t.out, 5, 40) * .35 + ramp(t.area, 1.3, 2) * .2 + ramp(Math.abs(sc.p.rot), 4, 14) * .2 + (t.f.includes('center') ? 0 : .25)) / n;
    gn.push(bad.length ? tr`${nm}：${bad.map(x => C.fname(x) + tr('。') + C.fix(x)).join(' ')}` : tr`${nm}：中心线和照射野合适。`); const fl = t.f.filter(x => !GEO[x]); fl.forEach(x => err('img:' + x)); img += Math.max(0, 1 - fl.length * .4) / n; im.push(fl.length ? tr`${nm}：${fl.map(x => C.fname(x) + tr('。') + C.fix(x)).join(' ')}` : tr`${nm}：图像符合要求。`);
  });
  it('geo', 20, 20 * ge, gn); it('image', 20, 20 * img, im); const done = c.need.filter(k => s.queue.some(q => q.key === k && q.scans.length)).length / n;
  dn.push(tr`累计剂量面积乘积 ${Math.round(s.dap)} µGy·m²，本病例参考 ${Math.round(lim)} µGy·m²。`); c.need.forEach(k => { const l = vw(k).lim, a = s.queue.filter(q => q.key === k).flatMap(q => q.scans); if (l && a.length) dn.push(tr`${vname(k)}：体表入射剂量最高 ${f1(Math.max(...a.map(x => x.r.esak)))} mGy。我国典型成人的参考水平为 ${l} mGy（WS/T 908—2026，2027 年 1 月 1 日起实施）。`); });
  const more = s.queue.flatMap(q => q.scans).length - c.need.length; if (s.dap > lim * 1.6) { err('dose:over'); dn.push(tr('剂量偏高。常见原因是照射野过大、曝光量太高或重复曝光。')); } if (more > 0) dn.push(tr`比申请单多曝光 ${more} 次。`); it('dose', 15, 15 * done * ramp(s.dap, lim * 1.6, lim * 3.2), dn);
}

/* ---------- Teaching steps ---------- */
function steps(P) {
  const s = S(), c = kase(), T = Object.keys(V().tabs); if (s.fresh) return P(1, '对准中心线和照射野', tr('进入操作台。'), tr('先看摆位画面里的光野在哪里。'), '[data-go=scan]');
  const lab = (i, k) => tr(V().tabs[T[i]].find(x => x.k === k).label), name = (i, k, v) => { const o = V().tabs[T[i]].find(x => x.k === k), y = o.opts && o.opts.find(z => String(z[0]) === String(v)); return y && !o.num ? tr(y[1]) : v + (o.unit ? ' ' + o.unit : ''); };
  for (let i = 0; i < c.need.length; i++) {
    const k = c.need[i], q = s.queue.filter(x => x.key === k).pop(); if (!q) continue; const n = 1 + i * 4, last = q.scans[q.scans.length - 1], nm = vname(k), Q = (m, t, how, why, sel) => P(m, t, how, why, sel, nm); if (last && last.qc && !truth(last).f.length) continue;
    if (s.sel !== q.id) return Q(n, '选中体位', tr`在体位列表里点 ${nm}。`, tr('按申请单的要求，一个体位一个体位完成。'), `[data-q="${q.id}"]`);
    if (last && !last.qc) return Q(n + 3, '判断图像', tr('看清整张图像，选出看到的问题，没有问题就选“没有问题”，再提交判断。'), tr('患者离开前发现问题，才来得及补拍。'), s.side === 'qc' ? '#judge' : '[data-side=qc]');
    const redo = last ? tr`上一张图像的问题：${truth(last).f.map(C.fname).join(tr('、'))}。改好后再拍一次。` : '', p = q.p, w = recP(k), go = (t, sel) => s.side !== 'par' ? '[data-side=par]' : s.tab === T[t] ? sel : `[data-tab="${T[t]}"]`, list = (t, d) => d.map(x => tr`${lab(t, x)} 改为 ${name(t, x, x === 'cz' ? Math.round(w.cz) : w[x])}`).join(tr('；')) + tr('。');
    const a = ['rot', 'ang', 'sid', 'cz', 'cx', 'fw', 'fh'].filter(x => { const d = Math.abs(p[x] - w[x]); return x === 'rot' || x === 'ang' ? d > 2 : x === 'sid' ? d > 10 : x === 'cz' ? d > 12 : x === 'cx' ? d > 10 : p[x] > w[x] * 1.12 || p[x] < w[x] * .97; });
    if (a.length) return Q(n, '对准中心线和照射野', [redo, tr`在 ${tr(T[0])} 页：${list(0, a)}`, tr('也可以拖动摆位画面里的光野，让它刚好包住青色虚线。')], a[0] === 'rot' ? C.fix('rot') : tr('中心线对准，部位才不会变形。照射野只比部位大一点，剂量最低。'), go(0, '#p-' + a[0]));
    const b = ['resp', 'kv', 'aec', 'mas', 'grid', 'foc', 'ma'].filter(x => x === 'mas' ? p.aec === 'off' && w.aec === 'off' && Math.abs(Math.log(p.mas / w.mas)) > .12 : x === 'kv' ? Math.abs(p.kv - w.kv) > 3 : x === 'ma' ? p.ma < w.ma || holdMA(p) : String(p[x]) !== String(w[x]));
    if (b.length) return Q(n + 1, '设定曝光条件', [redo, tr`在 ${tr(T[1])} 页：${list(1, b)}`], tr(V().tabs[T[1]].find(x => x.k === b[0]).tip), go(1, '#p-' + b[0]));
    return Q(n + 2, '曝光', [redo, tr`位置和条件都合适，点“${tr(V().run)}”。`], w.resp === 'in' ? tr('看到患者吸足气并屏住后再曝光。') : w.resp === 'ex' ? tr('看到患者呼气并屏住后再曝光。') : tr('曝光前提醒患者保持不动。'), '#run');
  }
  return null;
}

/* ---------- Register ---------- */
C = Core.make({
  id: 'xr', name: 'X 线', about: '练习体位、中心线、照射野和曝光条件。', VENDORS, REGIONS, CASES, ASK: D0.ASK, NONE: D0.NONE, PREP: D0.PREP, FLAWS: D0.FLAWS, FIX: D0.FIX, ITEM: { geo: '中心线和照射野' },
  scanWord: '曝光', toScan: '进入操作台', prepTitle: '曝光前完成的事项', holdWord: '需要停下', askWhy: '拍错部位、拍错侧，或者没有问到怀孕，都要靠当面核对才能避免。', qcAsk: '先看清整张图像，再选出问题，可以多选。',
  src: () => `<p>${tr('本页仅用于教学，不能用于诊断，也不能指导真实患者的检查。病例均为虚构，病灶是后加的模拟病灶。图像、散射线和剂量由简化公式估算，与真实设备不同。界面布局为自行设计。本页为独立制作，与 GE HealthCare、西门子医疗、飞利浦和联影医疗无关。')}</p><p>${tr('图像由 CT 虚拟人体投影得到，细节比真实 X 线片少。这些患者当时是平躺扫描的，所以站立位看不到气液平面。胸部上缘受原始影像范围限制，颈椎侧位的下段会被肩部遮住。')}</p>
  <details><summary>${tr('虚拟人体所用的公开影像')}</summary><p><a href="https://zenodo.org/records/10047292">${tr('TotalSegmentator CT 数据集 2.0.1')}</a>${tr('，CC BY 4.0，经过重采样、去除对比剂和组织分类。作者 Wasserthal J 等。')}</p></details>
  <details><summary>${tr('曝光条件和剂量的依据')}</summary><p>${tr('曝光条件参考')}<a href="https://umsystem.pressbooks.pub/proceduresrev/back-matter/appendix-a-exp-factors-img-acq/">${tr('密苏里大学公开的摄影条件表')}</a>${tr('并取整，使用前应由带教老师按本院设备校准。')}</p><p>${tr('剂量参考水平取自')}<a href="https://www.nhc.gov.cn/fzs/c100048/202607/985c9a82b46349d38816cdaf1189ba35/files/WST%20908%E2%80%942026.pdf">WS/T 908—2026</a>${tr('附录 C，2027 年 1 月 1 日起实施。它用来发现异常偏高的剂量，不是单个患者的限值。')}</p></details>
  <details><summary>${tr('各厂商机型和名称的依据')}</summary>${Object.values(VENDORS).map(v => `<p><b>${tr`${v.name} ${v.model}：`}</b>${v.why}${v.note}</p>`).join('')}</details>`,
  minutes: (R, cs) => 6 + 3 * Math.max(...cs.map(c => c.need.length)), stop() { if (busy) busy.stop = true; busy = null; restore(); }, busy: () => busy, vendor() { S().tab = null; }, moved() { /* Setup changes affect only later exposures */ },
  async load(R, on) { restore(); if (!vols[R.vol]) { const v = await CTSim.loadVolume(R.vol, on); for (const k in vols) delete vols[k]; vols[R.vol] = v; } H = vols[R.vol]; },
  init, console: view, clock: () => S().fresh ? '' : `<span class="x">${tr('累计')} </span>DAP <b>${Math.round(S().dap)}</b><span class="x"> µGy·m²</span>`, truth, grade, steps, stepCount: c => c.need.length * 4, scans: () => S().queue.flatMap(q => q.scans), time: () => S().time
});
window.XR = { C, recP, truth, calc, probe, picture, refDose, get H() { return H; } };
})();
