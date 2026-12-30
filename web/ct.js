/* CT console: scouts, scan range, parameters, contrast, scan and reconstruction, image review, scoring, teaching steps. The workflow frame is in core.js. */
(function () {
'use strict';
const { $, $$ } = Core, Sm = CTSim, N = Sm.N, D0 = CTDATA, { VENDORS, REGIONS, CASES, WIN } = D0;
I18N.bind(D0); I18N.set(I18N.lang);   // app.js has already set the language, so switch right after registering
let H0 = null, H = null, C = null, busy = null, uid = 1; const vols = {}, cache = new Map(); let sco = {};
const S = () => C.S, V = () => C.V, reg = () => C.reg(), kase = () => C.kase(), cur = () => S().queue.find(q => q.id === S().sel), sd = q => reg().seq[q.key], sname = k => reg().seq[k].name;
const memo = (k, f) => { let a = cache.get(k); if (!a) { a = f(); cache.set(k, a); if (cache.size > 260) cache.delete(cache.keys().next().value); } return a; };
const f1 = v => v.toFixed(1), rng = p => [Math.min(p.z0, p.z1), Math.max(p.z0, p.z1)];

/* ---------- Case state ---------- */
function pose() {                                   // Rebuild the scout phantom and the target range after the setup changes
  const t = S().set.tilt, k = t || 'x'; H = !reg().head ? H0 : (vols.tilt ||= {})[k] || (vols.tilt[k] = Sm.tilted(H0, { tuck: 34, neutral: 8, up: -8 }[k] ?? 8)); sco = {};
}
function goal() {                                   // Target range and field-of-view box, in mm
  return memo('goal' + (S().set.tilt || '') + S().region, () => {
    const R = reg(); let z, lens = null;
    if (R.head) { const m = H.map; let top = 0; for (let i = H.lab.length - 1; i >= 0; i--) if (H.lab[i] === 14) { top = Math.floor(i / (H.nx * H.ny)) * H.vox; break; } z = [Math.min(m([89, 154, 10])[2], m([89, 46, 85])[2]), top]; lens = m([89, 44, 68])[2]; } else z = R.tgt.z;
    return { z, lens, box: R.box === 'body' ? Sm.bounds(H, z[0], z[1], o => H.raw[o] > -250) : R.box };
  });
}
const clone = p => ({ ...p });
function recP(k) {                                  // Parameters suited to this patient
  const c = kase(), s = reg().seq[k], g = goal(), w = { ...((c.want || {})[s.from || k] || {}), ...((c.want || {})[k] || {}) }; if (Object.keys(w).length) Object.assign(w, C.vk === 'ge' ? c.wantGE : {});
  const p = V().snap({ ...s.p, z0: g.z[1] + 8, z1: g.z[0] - (reg().head ? 1 : 8) }); return Object.keys(w).length ? V().snap({ ...p, ...w }) : p;
}
function init(s, c, R) {
  cache.clear(); uid = 1; Object.assign(s, { queue: [], sel: null, scout: !!c.free, vp: 'ap', side: 'par', tab: null, show: null, inj: { ...(R.inj || {}), ...(c.presetInj || {}) }, shot: null, shots: 0, dlp: 0, time: 0, wl: null, mpr: 'cor', mpos: { cor: 0, sag: 0 } });
  s.need = c.need; s.fresh = true;
}
function build() {                                  // Build the series for the vendor on first entry to the console
  const s = S(), c = kase(), g = goal(), [a, b] = g.z, L = b - a; s.fresh = false;
  s.queue = c.need.map(k => mk(k, (c.preset || {})[k])); s.queue.forEach(q => { const f = sd(q).from; if (!c.free) { q.p.z0 = b - L * .22; q.p.z1 = a + L * .3; if (reg().box !== 'body' || !f) { q.p.cx = q.p.cy = 0; } } }); s.sel = s.queue[0].id;
}
function mk(k, patch) { const s = reg().seq[k]; return { id: 'q' + uid++, key: k, p: { ...recP2(k), ...(patch || {}) }, scans: [] }; }
const recP2 = k => { const s = reg().seq[k], g = goal(); return V().snap({ ...s.p, z0: g.z[1] + 8, z1: g.z[0] - (reg().head ? 1 : 8) }); };
function env(q, p = q.p) {
  const s = S(), c = kase(), R = reg(), time = Sm.calc(H, p, R, { off: 0 }).time, trained = s.prep.includes('breath');
  return { off: { mid: 0, low: -60, high: 50 }[s.set.tab] || 0, breath: !!R.resp, hold: (c.hold || 20) * (trained ? 1 : .5), motion: c.motion ? c.motion * Math.min(1, time / 6) * (s.prep.includes('fix') || !R.head ? 1 : 1.6) : R.head && !s.prep.includes('fix') ? 1.6 : 0,
    metal: metals(), lesions: c.lesions.map(l => H.map ? { ...l, c: H.map(l.c) } : l) };
}
/* Arms left in the beam and metal objects both cause streaks */
function metals() { const c = kase(), s = S(), m = c.metal && !s.prep.includes('metal') ? c.metal : null; return m ? [H.map ? H.map(m) : m, ...(reg().head ? [] : [-12, -6, 6, 12].map(d => [m[0] + d * 1.5, m[1], m[2] + d]))] : []; }
const cz = q => [H.size[0] / 2, H.size[1] / 2];
const make = (q, x) => ({ H, R: reg(), c0: cz(q), ...x });
const live = q => make(q, { p: q.p, env: env(q), seed: 1, ...timingOf(q) });
/* Contrast. Phases of one injection run in order; repeating a phase or going back to an earlier one needs a new injection */
const flow = i => { const cap = S().set.iv === 'hand' ? 2.5 : 7; return { ...i, rate: Math.min(i.rate, cap), leak: i.rate > cap }; };
const curvesOf = i => memo('cv' + JSON.stringify(i) + (kase().slow || 1), () => Sm.curves(i, kase().slow || 1));
function plan(q) {                                  // Which injection this scan uses, and how many seconds after its start
  const s = S(), d = sd(q), sh = s.shot; if (!d.c) return sh ? { inj: sh, t: 240, old: true } : null;
  const p = q.p, spec = o => ({ mode: p.tm, roi: +p.roi, thr: p.thr, post: p.post, fix: p.fix });
  if (sh && !sh.done.includes(q.key)) { const cv = curvesOf(sh.i), a = Sm.startTime(spec(), cv, {}); if (a.t >= sh.end + 3) return { inj: sh, ...a }; }
  const i = flow(s.inj), a = Sm.startTime(spec(), curvesOf(i), {}); return { inj: { i, done: [], end: 0 }, fresh: true, ...a };
}
const timingOf = q => { const t = plan(q); return t ? { C: curvesOf(t.inj.i), t0: t.t, hit: t.hit } : { C: null, t0: 0 }; };

/* ---------- Image review ---------- */
function truth(sc) {
  if (sc.t) return sc.t; const p = sc.p, R = reg(), s = R.seq[sc.key], g = goal(), [lo, hi] = rng(p), f = [], ref = recP(sc.key), mid = [...g.z]; let nz = 0, nr = 0;
  const cover = Math.max(0, Math.min(hi, g.z[1]) - Math.max(lo, g.z[0])) / (g.z[1] - g.z[0]), over = Math.max(0, g.z[0] - lo) + Math.max(0, hi - g.z[1]);
  const pr = { ...ref, thk: ref.thk, z0: mid[0], z1: mid[1] }, e0 = { off: 0 }; for (let z = Math.max(lo, g.z[0]); z <= Math.min(hi, g.z[1]); z += 12) { nz = Math.max(nz, Sm.sigma(H, p, z, R, sc.env) / Sm.sigma(H, { ...pr, kern: p.kern }, z, R, e0)); nr++; }
  const [x0, x1, y0, y1] = g.box, cx = sc.c0[0] + p.cx, cy = sc.c0[1] + p.cy, h = p.fov / 2, circ = 8, need = Math.max(x1 - x0, y1 - y0), out = Math.max(x0 - (cx - h), 0) * 0 + Math.max(cx - h - x0, x1 - cx - h, cy - h - y0, y1 - cy - h);
  let mv = 0; for (let z = Math.max(lo, g.z[0]); z <= Math.min(hi, g.z[1]); z += 8) mv = Math.max(mv, Sm.moving(sc, z));
  const enh = (s.enh || []).map(([k, a, b, n]) => { let lo2 = 1e9, hi2 = -1e9; for (let i = 0; i <= 6; i++) { const z = g.z[0] + (g.z[1] - g.z[0]) * i / 6; if (z < lo || z > hi) continue; const v = sc.C ? Sm.enhanced(sc, k, z) : 0; lo2 = Math.min(lo2, v); hi2 = Math.max(hi2, v); } return { n, v: hi2 < -1e8 ? 0 : (lo2 + hi2) / 2, a, b, ok: hi2 < -1e8 ? true : lo2 >= a * .97 && (!b || hi2 <= b) }; });
  if (nz > 1.18) f.push('noise'); if (cover < .975) f.push('cover'); if (out > circ || p.fov > need * 1.5 + 40) f.push('fovcut'); if (mv > 1.2) f.push('motion'); if (sc.env.metal.some(m => m[2] > lo && m[2] < hi)) f.push('metal'); if (enh.some(x => !x.ok)) f.push('timing');
  if (g.lens !== null && lo < g.lens + 2) f.push('lens'); if (!s.kern.includes(p.kern)) f.push('kernel'); if (p.thk > s.tmax + .01 || p.inc > p.thk + .01) f.push('thick');
  return sc.t = { f, cover, over, nz, enh, mv };
}
const refDose = k => Sm.calc(H, recP(k), reg(), { off: 0 });

/* ---------- UI ---------- */
const PANES = () => [['ap', tr('正位定位像')], ['lat', tr('侧位定位像')], ['res', tr('横断面')], ['mpr', tr('重组')]];
function view(el) {
  const s = S(); if (!H || s.fresh) { pose(); build(); } if (!Object.keys(V().tabs).includes(s.tab)) s.tab = Object.keys(V().tabs)[0]; el.className = 'stage';
  el.innerHTML = `<div class="seg vpick">${PANES().map(([k, n]) => `<button data-vp="${k}">${n}</button>`).join('')}</div><div class="fit"><div class="views" id="views">
  ${['ap', 'lat'].map((v, i) => `<div class="vp" data-v="${v}"><canvas></canvas><canvas class="topc" role="img" aria-label="${tr`${PANES()[i][1]}，拖动黄线改变扫描范围和视野，也可以在下方输入数值`}"></canvas><div class="tag">${PANES()[i][1]}</div></div>`).join('')}
  <div class="vp" id="res" data-v="res"><canvas id="img"></canvas><div class="over" id="rmid"></div><div class="tag" id="rtag"></div><span class="or l" id="ol"></span><span class="or r" id="or"></span><div class="foot" id="rfoot"></div></div>
  <div class="vp" data-v="mpr"><canvas id="mimg"></canvas><div class="tag" id="mtag"></div><span class="or l" id="ml"></span><span class="or r" id="mr"></span><div class="foot" id="mfoot"></div></div></div></div>
  <div class="dock">${s.mode === 'practice' ? `<button id="hint" aria-pressed="${s.hint}">${tr('提示')}</button>` : ''}<button id="copy"><span class="x">${tr('复制范围')}</span><span class="o">${tr('复制')}</span></button><button id="def"><span class="x">${tr('恢复默认')}</span><span class="o">${tr('默认')}</span></button><span class="div"></span><button class="go" id="run"></button></div>`;
  $$('button[data-vp]', el).forEach(b => b.onclick = () => pick(b.dataset.vp)); pick(s.vp); ['ap', 'lat'].forEach(bindScout);
  $('#res').onwheel = e => { const i = $('#sl'); if (!i) return; e.preventDefault(); i.value = +i.value + Math.sign(e.deltaY); i.dispatchEvent(new Event('input')); };
  if ($('#hint')) $('#hint').onclick = e => { s.hint = !s.hint; e.currentTarget.setAttribute('aria-pressed', s.hint); side(); lines(); };
  $('#copy').onclick = () => { const q = cur(), to = s.queue.filter(o => o !== q); to.forEach(o => { for (const k of ['z0', 'z1', 'fov', 'cx', 'cy']) o.p[k] = q.p[k]; }); side(); note(to.length ? tr`已把范围和视野复制到 ${to.map(o => sname(o.key)).join(tr('、'))}。` : tr('没有其他序列可以复制。')); };
  $('#def').onclick = () => { const q = cur(), k = ['z0', 'z1', 'cx', 'cy'].map(x => [x, q.p[x]]); q.p = { ...recP2(q.key), ...Object.fromEntries(k) }; side(); lines(); note(tr('已恢复本序列的默认参数，范围不变。')); };
  $('#run').onclick = run; side(); scouts(); result();
  if (!s.scout) { const d = document.createElement('div'); d.className = 'cover'; d.innerHTML = `<p>${tr('先扫描正位和侧位定位像')}</p><button class="go" id="loc">${V().scout}</button>`; $('#views').append(d); $('#loc').onclick = () => { s.scout = true; s.time += 8; d.remove(); scouts(); readout(); C.guide(); }; }
}
function pick(k) { S().vp = k; const v = $('#views'); if (!v) return; v.dataset.vp = k; $$('.vpick [data-vp]').forEach(b => b.setAttribute('aria-pressed', b.dataset.vp === k)); if (k === 'ap' || k === 'lat') scouts(); }
const note = t => { const e = $('#rx'); if (e) e.textContent = t; };
const parent = q => { const f = sd(q).from; return f ? S().queue.find(x => x.key === f) : null; };
/* Changing only the reconstruction reuses the raw data without another exposure */
const SCAN = ['kv', 'q', 'mamax', 'rot', 'pitch', 'coll', 'dir'];
function rawOf(q) {
  const src = parent(q) || (sd(q).from ? null : q); if (!src || !src.scans.length) return null; const last = [...src.scans].reverse().find(x => !x.rec) || src.scans[src.scans.length - 1], [lo, hi] = rng(q.p);
  if (sd(q).from) return last; if (lo < last.raw[0] - .6 || hi > last.raw[1] + .6) return null;
  const keys = [...SCAN, ...(sd(q).c ? ['tm', ...(q.p.tm === 'trig' ? ['roi', 'thr', 'post'] : ['fix'])] : [])]; return keys.every(k => String(q.p[k]) === String(last.p[k])) && !(sd(q).c && last.inj && JSON.stringify(flow(S().inj)) !== JSON.stringify(last.inj)) && last.posed === posed() ? last : null;
}
const posed = () => JSON.stringify([S().set, [...S().prep].sort()]);
function effective(q) { const r = sd(q).from ? rawOf(q) : null; if (!r) return q.p; const [a, b] = r.raw, p = { ...q.p }; SCAN.forEach(k => { p[k] = r.p[k]; }); p.z0 = Math.max(a, Math.min(b, p.z0)); p.z1 = Math.max(a, Math.min(b, p.z1)); return p; }

function side() {
  const s = S(), c = kase(), R = reg(), q = cur(), el = $('#side'), top = el.scrollTop;
  el.innerHTML = `${s.mode === 'teach' ? '<div id="guide"></div>' : ''}<div class="list">${s.queue.map(x => `<button class="it" data-q="${x.id}" aria-pressed="${x.id === s.sel}"><span>${sname(x.key)}${sd(x).from ? `<small>${tr('用原始数据重建')}</small>` : ''}</span><span class="num">${x.scans.length ? tr`已完成 ${x.scans.length} 次` : ''}</span></button>`).join('')}</div>
  <div class="row two-up"><select id="addseq" aria-label="${tr('添加序列')}"><option value="">${tr('添加序列')}</option>${Object.keys(R.seq).map(k => `<option value="${k}">${sname(k)}</option>`).join('')}</select>${c.free ? `<button id="other">${tr('换病例')}</button>` : `<button id="finish">${tr('结束并评分')}</button>`}</div>${s.hint && s.mode === 'practice' ? `<p class="tip">${c.tip}</p>` : ''}
  <div class="seg main-seg"><button data-side="par" aria-pressed="${s.side === 'par'}">${tr('参数')}</button><button data-side="qc" aria-pressed="${s.side === 'qc'}">${tr('图像判断')}</button></div><div id="body"></div>`;
  $$('[data-q]', el).forEach(b => b.onclick = () => { if (!busy) select(b.dataset.q); }); $$('[data-side]', el).forEach(b => b.onclick = () => { s.side = b.dataset.side; side(); });
  $('#addseq').onchange = e => { if (!e.target.value || busy) return; const n = mk(e.target.value), o = s.queue[0]; if (o) for (const k of ['z0', 'z1']) n.p[k] = o.p[k]; s.queue.push(n); select(n.id); };
  if ($('#other')) $('#other').onclick = () => { if (!busy) C.caseList(); };
  if ($('#finish')) $('#finish').onclick = () => { if (busy) return; const m = c.need.filter(k => !s.queue.some(x => x.key === k && x.scans.length)); if (m.length && !s.sure) { s.sure = true; $('#finish').textContent = tr('仍要结束'); $('#body').insertAdjacentHTML('afterbegin', `<p class="msg bad" role="status">${tr`还没有完成：${m.map(sname).join(tr('、'))}。`}</p>`); return; } C.finish(); };
  if (s.side === 'par') panel(q); else { const r = shown(); C.qcView($('#body'), r && r.sc, side); if (r && (r.sc.qc && s.mode !== 'exam' || c.free)) measure(r.sc); } el.scrollTop = top; readout(); C.guide();
}
function measure(sc) { const t = truth(sc); if (t.enh.length && sc.C) $('#body').insertAdjacentHTML('beforeend', `<h3>${tr('强化测量')}</h3>${t.enh.map(x => `<p class="${x.ok ? 'mut' : 'bad'}">${tr`${x.n}：升高 ${Math.round(x.v)} HU，${x.b ? x.a > 0 ? tr`应在 ${x.a} 到 ${x.b} HU` : tr`应不超过 ${x.b} HU` : tr`应达到 ${x.a} HU`}`}</p>`).join('')}<p class="mut">${sc.hit ? tr`从开始注射算起，第 ${Math.round(sc.t0)} 秒开始扫描。` : tr('监测处没有到达阈值，80 秒后才手动开始扫描。')}</p>`); }
function select(id) { const s = S(); s.sel = id; const q = cur(); s.show = q.scans.length ? { q: q.id, n: q.scans.length - 1 } : null; s.side = s.show && !kase().free && !q.scans[s.show.n].qc ? 'qc' : 'par'; side(); lines(); result(); }

const fields = (q, t) => V().tabs[t].filter(x => (!(x.c || x.inj) || sd(q).c) && (!x.when || q.p.tm === x.when));
const holder = (x, q) => x.inj ? S().inj : q.p, tabsOf = q => Object.keys(V().tabs).filter((t, i) => i === 1 || (i === 0 && !sd(q).from) || (i === 2 && sd(q).c));
function panel(q) {
  const s = S(), el = $('#body'), T = tabsOf(q), g = recP2(q.key); if (!T.includes(s.tab)) s.tab = T[0]; const list = fields(q, s.tab), base = x => x.inj ? reg().inj : g, opt = (x, h) => { const v = x.get(h), o = x.opts.some(y => String(y[0]) === String(v)) ? x.opts : [[v, String(v)], ...x.opts]; return `<select id="p-${x.k}">${o.map(([a, n]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${tr(n)}</option>`).join('')}</select>`; };
  el.innerHTML = `<div class="read" id="read"></div><div id="msgs"></div><p class="mut msg" id="rx" role="status"></p><div class="seg tabs">${T.map(t => `<button data-tab="${t}" aria-pressed="${t === s.tab}">${tr(t)}</button>`).join('')}</div>
  ${s.tab !== Object.keys(V().tabs)[2] ? ['z0', 'z1'].map(k => `<div class="par"><label for="p-${k}">${k === 'z0' ? tr('上界') : tr('下界')} <span class="u">mm</span></label><input id="p-${k}" type="number" inputmode="decimal" step="1" value="${Math.round(q.p[k])}"></div>`).join('') : ''}
  ${list.map(x => { const h = holder(x, q); return `<div class="par ${x.get(h) !== x.get(base(x)) ? 'chg' : ''}"><label for="p-${x.k}">${tr(x.label)} <span class="u">${x.unit}</span></label>${x.opts ? opt(x, h) : `<input id="p-${x.k}" type="number" inputmode="decimal" min="${x.min}" max="${x.max}" step="${x.step}" value="${x.get(h)}">`}${s.hint ? `<small>${tr(x.tip)}</small>` : ''}</div>`; }).join('')}`;
  $$('[data-tab]', el).forEach(b => b.onclick = () => { s.tab = b.dataset.tab; panel(q); readout(); C.guide(); $(`[data-tab="${s.tab}"]`).focus({ preventScroll: true }); });
  const sync = () => list.forEach(o => { const e = $('#p-' + o.k), h = holder(o, q); if (e) { if (e !== document.activeElement) e.value = o.get(h); e.closest('.par').classList.toggle('chg', o.get(h) !== o.get(base(o))); } });
  ['z0', 'z1'].forEach(k => { const i = $('#p-' + k); if (i) i.onchange = () => { if (busy || !isFinite(+i.value) || i.value === '') { i.value = Math.round(q.p[k]); return; } q.p[k] = Math.max(0, Math.min(H.size[2], +i.value)); order(q.p); $('#p-z0').value = Math.round(q.p.z0); $('#p-z1').value = Math.round(q.p.z1); lines(); readout(); C.guide(); }; });
  list.forEach(x => { const i = $('#p-' + x.k), h = holder(x, q); i.onchange = i.oninput = e => {
    if (busy) return; let v = x.opts ? (x.num ? +i.value : i.value) : +i.value; if (!x.opts) { if (i.value === '' || !isFinite(v)) { if (e.type === 'change') i.value = x.get(h); return; } const w = Math.min(x.max, Math.max(x.min, v)); if (w !== v && e.type === 'input') return; v = x.int ? Math.round(w) : w; if (e.type === 'change') i.value = v; }
    if (String(x.get(h)) !== String(v)) x.set(h, v); if (x.k === 'tm') { panel(q); $('#p-tm').focus({ preventScroll: true }); } else sync(); readout(); if (['fov', 'cx', 'cy'].includes(x.k)) lines(); C.soon();
  }; });
}
function order(p) { if (p.z0 < p.z1) [p.z0, p.z1] = [p.z1, p.z0]; }
const drl = () => reg().drl;
function readout() {
  const s = S(), q = cur(), raw = rawOf(q), p = effective(q), c = Sm.calc(H, p, reg(), env(q, p)), rd = $('#read'), d = sd(q), pl = d.c && !raw ? plan(q) : null, orphan = d.from && !raw;
  if (rd) {
    const zero = !!raw || d.from; rd.innerHTML = `<div class="big">CTDIvol<b>${zero ? '0' : f1(c.ctdi)}</b>mGy</div><div class="big">DLP<b>${zero ? '0' : Math.round(c.dlp)}</b>mGy·cm</div>` + [[tr('扫描时间'), zero ? '–' : f1(c.time) + tr(' 秒')], [tr('扫描长度'), Math.round(c.len) + ' mm'], [tr('图像噪声'), f1(noiseMid(p, q)) + ' HU'], [tr('图像数'), c.n], ...(d.c && !zero ? [[tr('开始扫描'), pl.hit === false ? tr('不会触发') : s.hint ? tr`注射后约 ${Math.round(pl.t)} 秒` : p.tm === 'trig' ? tr('到达阈值后') : tr`注射后 ${Math.round(p.fix)} 秒`], [tr('碘流率'), f1(flow(s.inj).rate * s.inj.conc / 1000) + ' gI/s']] : [])].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('');
    const w = [...c.warn]; if (d.c && flow(s.inj).leak && !raw) w.push(tr('手背的细针承受不了这个注射速度，实际只能到 2.5 mL/s。请回到摆位更换静脉通路。')); if (pl && pl.fresh && s.shots) w.push(tr`这样扫描要再注射一次对比剂，已经注射过 ${s.shots} 次。`);
    if (s.hint && !zero && c.ctdi > drl()[1]) w.push(tr`CTDIvol 超过我国${drl()[0]}诊断参考水平 ${drl()[1]} mGy。`);
    $('#msgs').innerHTML = [...c.errors.map(t => `<p class="msg bad">${t}</p>`), ...(zero ? w.filter(t => t !== c.warn[0] || p.inc > p.thk) : w).map(t => `<p class="msg mut">${t}</p>`)].join('');
    note(!s.scout ? tr('先扫描定位像。') : orphan ? tr`先完成 ${sname(d.from)}，再用它的原始数据重建。` : raw ? tr('这组条件可以用已有的原始数据重建，不增加剂量。') : tr`设好范围和参数后，点“${V().run}”。`);
  }
  const r = $('#run'); if (r && !busy) { r.textContent = raw || d.from ? V().recon : V().run; r.disabled = !!c.errors.length || !s.scout || !!orphan; } C.clock();
}
const noiseMid = (p, q) => Sm.sigma(H, p, (p.z0 + p.z1) / 2, reg(), env(q, p));

/* Scouts and range lines */
function geo(v) { const [X, Y, Z] = H.size, W = v === 'ap' ? X : Y, F = Math.max(W, Z) * 1.03; return { F, ox: (F - W) / 2, oy: (F - Z) / 2, W, Z, x: m => (m + (F - W) / 2) / F, y: z => (Z - z + (F - Z) / 2) / F, ix: u => u * F - (F - W) / 2, iz: u => Z - (u * F - (F - Z) / 2) }; }
function scouts() {
  if (!S() || !S().scout) return; ['ap', 'lat'].forEach(v => { const c = $(`.vp[data-v=${v}] canvas`); if (!c) return; const s = sco[v] || (sco[v] = Sm.scout(H, v)), G = geo(v), t = document.createElement('canvas'); t.width = s.w; t.height = s.h; const x = t.getContext('2d'), d = x.createImageData(s.w, s.h); for (let i = 0; i < s.a.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = s.a[i] * 255; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); c.width = c.height = 640; const y = c.getContext('2d'); y.fillStyle = '#000'; y.fillRect(0, 0, 640, 640); y.imageSmoothingQuality = 'high'; const k = 640 / G.F; y.drawImage(t, G.ox * k, G.oy * k, G.W * k, G.Z * k); }); lines();
}
function lines() {
  const s = S(), q = cur(); if (!s || !s.scout || !q) return; const p = q.p, g = goal(), Y = '#ffd84a';
  ['ap', 'lat'].forEach(v => {
    const cv = $(`.vp[data-v=${v}] .topc`); if (!cv || !cv.clientWidth) return; const w = cv.clientWidth, dpr = Math.min(2, devicePixelRatio || 1); cv.width = cv.height = w * dpr; const x = cv.getContext('2d'), G = geo(v); x.scale(dpr, dpr);
    const ln = (a, b, c, e, col, l, ds = []) => { x.strokeStyle = col; x.lineWidth = l; x.setLineDash(ds); x.beginPath(); x.moveTo(a * w, b * w); x.lineTo(c * w, e * w); x.stroke(); x.setLineDash([]); };
    if (s.hint) g.z.forEach(z => ln(.03, G.y(z), .97, G.y(z), '#6fe0d8', 1.5, [6, 6]));
    if (s.hint && g.lens !== null && v === 'lat') { const e = H.map([89, 44, 68]); x.strokeStyle = '#ff958f'; x.lineWidth = 2; x.beginPath(); x.arc(G.x(e[1]) * w, G.y(e[2]) * w, 7, 0, 7); x.stroke(); }
    const c = v === 'ap' ? H.size[0] / 2 + p.cx : H.size[1] / 2 + p.cy, a = G.x(c - p.fov / 2), b = G.x(c + p.fov / 2), y0 = G.y(p.z0), y1 = G.y(p.z1); x.fillStyle = 'rgba(255,216,74,.08)'; x.fillRect(a * w, y0 * w, (b - a) * w, (y1 - y0) * w);
    ln(a, y0, b, y0, Y, 2.2); ln(a, y1, b, y1, Y, 2.2); ln(a, y0, a, y1, Y, 1.2); ln(b, y0, b, y1, Y, 1.2); const m = Math.max(.02, Math.min(.98, G.x(c))); x.fillStyle = Y; [y0, y1].forEach(y => { x.beginPath(); x.arc(m * w, y * w, 6, 0, 7); x.fill(); });
    const up = p.dir === 'up', ax = Math.min(.96, b + .03), t0 = up ? y1 : y0, t1 = up ? y0 : y1; ln(ax, t0, ax, t1, Y, 1.5); [-1, 1].forEach(k => ln(ax, t1, ax + k * .014, t1 + (up ? .02 : -.02), Y, 1.5));
  });
}
function bindScout(v) {
  const cv = $(`.vp[data-v=${v}] .topc`); let d = null; const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width]; };
  cv.onpointerdown = e => { if (!S().scout || busy) return; const [x, y, w] = at(e), G = geo(v), p = cur().p, dy = [Math.abs(G.y(p.z0) - y), Math.abs(G.y(p.z1) - y)].map(k => k * w); d = { x, y, k: Math.min(...dy) < 18 ? (dy[0] < dy[1] ? 'z0' : 'z1') : 'all' }; try { cv.setPointerCapture(e.pointerId); } catch (_) { /* Dragging still works where this is unsupported */ } };
  cv.onpointermove = e => { if (!d) return; const [x, y] = at(e), G = geo(v), p = cur().p, dz = -(y - d.y) * G.F, cl = z => Math.max(0, Math.min(H.size[2], z)); if (d.k === 'all') { const m = Math.max(-p.z1, Math.min(H.size[2] - p.z0, dz)); p.z0 += m; p.z1 += m; const k = v === 'ap' ? 'cx' : 'cy'; p[k] = Math.max(-150, Math.min(150, p[k] + (x - d.x) * G.F)); } else { p[d.k] = cl(p[d.k] + dz); if (p.z0 < p.z1 + 5) { if (d.k === 'z0') p.z0 = p.z1 + 5; else p.z1 = p.z0 - 5; } } d.x = x; d.y = y; lines(); for (const k of ['z0', 'z1', 'cx', 'cy']) { const i = $('#p-' + k); if (i) i.value = Math.round(p[k]); } readout(); C.soon(); };
  cv.onpointerup = cv.onpointercancel = () => { if (d) { const p = cur().p; p.cx = Math.round(p.cx); p.cy = Math.round(p.cy); } d = null; };
}
addEventListener('resize', () => { if (C.S && C.S.step === 'scan') lines(); });

/* Images */
function paint(cv, a, h, wl, fu = 1, fv = 1) {
  const t = document.createElement('canvas'); t.width = N; t.height = h; const x = t.getContext('2d'), d = x.createImageData(N, h), k = 255 / wl[0], b = wl[1] - wl[0] / 2; for (let i = 0; i < a.length; i++) { const v = (a[i] - b) * k; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); cv.width = cv.height = 640; const y = cv.getContext('2d'), m = Math.max(fu, fv), w = 640 * fu / m, hh = 640 * fv / m; y.fillStyle = '#000'; y.fillRect(0, 0, 640, 640); y.imageSmoothingQuality = 'high'; y.drawImage(t, (640 - w) / 2, (640 - hh) / 2, w, hh);
}
const count = p => { const [a, b] = rng(p); return Math.max(1, Math.round((b - a) / p.inc)); }, ax = (sc, i) => memo(`${sc.id}/a/${i}`, () => Sm.axial(sc, i)), wl = sc => WIN[S().wl || reg().seq[sc.key].win].slice(1);
function shown() { const s = S(); if (!s || !s.show) return null; const q = s.queue.find(x => x.id === s.show.q); return q && q.scans[s.show.n] ? { q, sc: q.scans[s.show.n] } : null; }
function result() {
  const r = shown(), mid = $('#rmid'), foot = $('#rfoot'); if (!mid || busy) return; const wipe = c => { c.width = c.height = 1; };
  if (!r) { mid.innerHTML = `<p>${tr('扫描后的图像显示在这里')}</p>`; foot.innerHTML = $('#mfoot').innerHTML = ''; $('#rtag').textContent = tr('横断面'); $('#mtag').textContent = tr('重组'); ['#ol', '#or', '#ml', '#mr'].forEach(k => { $(k).textContent = ''; }); wipe($('#img')); wipe($('#mimg')); return; }
  const { q, sc } = r, s = S(), n = count(sc.p); mid.innerHTML = ''; s.show.i = Math.min(n - 1, s.show.i ?? Math.floor(n / 2)); const [lo, hi] = rng(sc.p);
  foot.innerHTML = `<select id="wl" aria-label="${tr('窗宽窗位')}">${Object.entries(WIN).map(([k, [t]]) => `<option value="${k}" ${(s.wl || reg().seq[sc.key].win) === k ? 'selected' : ''}>${t}</option>`).join('')}</select><input type="range" id="sl" min="0" max="${n - 1}" value="${s.show.i}" aria-label="${tr('翻层')}">`;
  $('#mfoot').innerHTML = `<select id="mk" aria-label="${tr('重组方向')}"><option value="cor" ${s.mpr === 'cor' ? 'selected' : ''}>${tr('冠状')}</option><option value="sag" ${s.mpr === 'sag' ? 'selected' : ''}>${tr('矢状')}</option></select><input type="range" id="mp" min="${-Math.round(sc.p.fov * .4)}" max="${Math.round(sc.p.fov * .4)}" step="2" value="${s.mpos[s.mpr]}" aria-label="${tr('重组位置')}">`;
  const a = () => { paint($('#img'), ax(sc, s.show.i), N, wl(sc)); $('#rtag').innerHTML = `${sname(q.key)}${sc.rec && !reg().seq[q.key].from ? tr('（重建）') : ''}<br>${tr`${s.show.i + 1} / ${n} 层，层厚 ${+(+sc.p.thk).toFixed(2)} mm`}`; };
  const m = () => { const o = memo(`${sc.id}/${s.mpr}/${s.mpos[s.mpr]}`, () => Sm.mpr(sc, s.mpr, s.mpos[s.mpr])); paint($('#mimg'), o.a, o.h, wl(sc), Math.max(sc.p.fov, hi - lo), o.h * Math.max(sc.p.fov, hi - lo) / N); $('#mtag').textContent = s.mpr === 'cor' ? tr('冠状重组') : tr('矢状重组'); $('#ml').textContent = s.mpr === 'cor' ? tr('右') : tr('前'); $('#mr').textContent = s.mpr === 'cor' ? tr('左') : tr('后'); };
  $('#ol').textContent = tr('右'); $('#or').textContent = tr('左'); $('#sl').oninput = e => { s.show.i = +e.target.value; a(); }; $('#wl').onchange = e => { s.wl = e.target.value; a(); m(); }; $('#mk').onchange = e => { s.mpr = e.target.value; result(); }; $('#mp').onchange = e => { s.mpos[s.mpr] = +e.target.value; m(); }; a(); setTimeout(() => { if (shown() && shown().sc === sc && $('#mimg')) m(); }, 20);
}

/* ---------- Scan ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function run() {
  if (busy) { busy.stop = true; return; } const s = S(), q = cur(), raw = rawOf(q), rec = !!raw, p = clone(effective(q)); if (sd(q).from && !raw) return;
  const e = rec ? raw.env : env(q), pl = rec ? null : plan(q), c = Sm.calc(H, p, reg(), e), job = busy = { stop: false }, id = `${s.id}-${q.id}-${q.scans.length}-${Date.now()}`;
  if (rec) { p.z0 = Math.min(raw.raw[1], p.z0); p.z1 = Math.max(raw.raw[0], p.z1); }
  const sc = make(q, { id, key: q.key, p, env: e, seed: q.scans.length * 5 + uid, posed: rec ? raw.posed : posed(), raw: rec ? raw.raw : rng(p), rec, C: rec ? raw.C : pl ? curvesOf(pl.inj.i) : null, t0: rec ? raw.t0 : pl ? pl.t : 0, hit: rec ? raw.hit : pl ? pl.hit : true, inj: rec ? raw.inj : pl && !pl.old ? pl.inj.i : null, ctdi: rec ? 0 : c.ctdi, dlp: rec ? 0 : c.dlp });
  pick('res'); $('#run').textContent = tr('停止'); $('#rfoot').innerHTML = $('#mfoot').innerHTML = ''; $('#ol').textContent = $('#or').textContent = ''; $('#views').classList.add('live');
  if (!rec && sd(q).c && pl.fresh) await monitor(q, pl, job);
  if (!job.stop && $('#rmid')) {
    $('#rmid').innerHTML = '<div class="bar"><i id="bar"></i></div>'; const n = count(p), k = Math.min(n, 18);
    for (let j = 0; j < k && !job.stop; j++) { const i = Math.round(j * (n - 1) / Math.max(1, k - 1)), t = performance.now(), o = p.dir === 'up' ? n - 1 - i : i, a = ax(sc, o); if (!$('#bar')) { job.stop = true; break; } paint($('#img'), a, N, wl(sc)); $('#bar').style.width = (j + 1) / k * 100 + '%'; $('#rtag').textContent = rec ? tr`${sname(q.key)} 重建中` : tr`${sname(q.key)} 扫描中，${f1(c.time * (j + 1) / k)} 秒`; await wait(Math.max(4, (rec ? 60 : 120) - (performance.now() - t))); }
  }
  busy = null; if (C.S !== s) return;
  if (!job.stop) { if (!rec) { s.dlp += c.dlp; s.time += c.time + (pl ? pl.t : 0); if (pl && !pl.old) { if (pl.fresh) { s.shots++; s.shot = pl.inj; } s.shot.done.push(q.key); s.shot.end = pl.t + c.time; } } q.scans.push(sc); s.log.push(q.key); s.show = { q: q.id, n: q.scans.length - 1 }; s.side = kase().free ? 'par' : 'qc'; }
  else if (!rec && !job.idle) { s.dlp += c.dlp * .5; }
  if (s.step === 'scan' && $('#rmid')) { $('#views').classList.remove('live'); side(); result(); }
}
/* CT number curve at the monitored vessel after injection */
async function monitor(q, pl, job) {
  job.idle = true; const cv = $('#img'), g = curvesOf(pl.inj.i)[+q.p.roi], trig = q.p.tm === 'trig', end = pl.t, W = 640, x = () => cv.getContext('2d'); $('#rmid').innerHTML = '';
  for (let f = 1; f <= 40 && !job.stop; f++) {
    const t = end * f / 40; cv.width = cv.height = W; const c = x(); c.fillStyle = '#000'; c.fillRect(0, 0, W, W); const X = u => 60 + u / Math.max(20, end) * 540, Y = h => 520 - h * 1.05; c.strokeStyle = '#2f3b4b'; c.lineWidth = 2; c.beginPath(); c.moveTo(60, 130); c.lineTo(60, 520); c.lineTo(600, 520); c.stroke(); c.fillStyle = '#9aa8b8'; c.font = '22px system-ui,sans-serif'; c.fillText(tr('秒'), 580, 552); c.fillText('HU', 22, 120);
    if (trig) { c.setLineDash([8, 8]); c.strokeStyle = '#6fe0d8'; c.beginPath(); c.moveTo(60, Y(q.p.thr)); c.lineTo(600, Y(q.p.thr)); c.stroke(); c.setLineDash([]); c.strokeStyle = '#ffd84a'; c.lineWidth = 4; c.beginPath(); for (let u = 0; u <= t; u += .5) { const h = Sm.at(g, u) * Sm.KVI[100]; u ? c.lineTo(X(u), Y(Math.min(370, h))) : c.moveTo(X(u), Y(h)); } c.stroke(); } else { c.fillStyle = '#ffd84a'; c.fillRect(60, 500, X(t) - 60, 12); }
    if (!$('#rtag')) { job.stop = true; break; } const now = Math.round(Sm.at(g, t) * Sm.KVI[100]), done = pl.trig !== undefined && t >= pl.trig; $('#rtag').textContent = trig ? (done ? tr`已触发，${Math.max(0, Math.ceil(end - t))} 秒后开始扫描` : tr`正在监测，升高 ${now} HU，注射后 ${Math.round(t)} 秒`) : tr`等待固定延迟，注射后 ${Math.round(t)} 秒`; await wait(45);
  }
  job.idle = false;
}

/* ---------- Scoring ---------- */
const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - b) / (a - b)));
function grade(it, err) {
  const s = S(), c = kase(), R = reg(), gn = [], im = [], dn = []; let ge = 0, img = 0, lim = 0;
  if (!H || s.fresh) { pose(); build(); }
  c.need.forEach(k => {
    const all = s.queue.filter(q => q.key === k).flatMap(q => q.scans), sc = all[all.length - 1], nm = sname(k), n = c.need.length; if (!R.seq[k].from) lim += refDose(k).dlp;
    if (!sc) { err('missing'); gn.push(tr`${nm}：没有完成。`); im.push(tr`${nm}：没有完成。`); return; }
    const t = truth(sc), fv = t.f.includes('fovcut'), ov = R.seq[k].from ? 1 : ramp(t.over, 45, 110); ge += (ramp(t.cover, .975, .7) * .55 + ov * .2 + (fv ? 0 : .25)) / n; if (t.f.includes('cover')) err('geo:cover'); if (ov < .8) err('geo:over'); if (fv) err('geo:fov');
    gn.push(tr`${nm}：${R.body}覆盖 ${Math.round(t.cover * 100)}%，多扫 ${Math.round(t.over)} mm。${t.f.includes('cover') ? C.fix('cover') : ''}${fv ? C.fix('fovcut') : ''}${ov < .8 ? tr('范围过长，增加了不必要的剂量。') : ''}`);
    const fl = t.f.filter(x => !['cover', 'fovcut'].includes(x)); fl.forEach(x => err('img:' + x)); img += Math.max(0, 1 - fl.length * .4) / n; im.push(fl.length ? tr`${nm}：${fl.map(x => C.fname(x) + tr('。') + C.fix(x)).join(' ')}` : tr`${nm}：图像符合要求。`);
  });
  it('geo', 20, 20 * ge, gn); it('image', 20, 20 * img, im);
  const done = c.need.filter(k => s.queue.some(q => q.key === k && q.scans.length)).length / c.need.length; let d = 15 * done * ramp(s.dlp, lim * 1.3, lim * 2.4); dn.push(tr`累计 DLP ${Math.round(s.dlp)} mGy·cm，本病例参考 ${Math.round(lim)} mGy·cm。`);
  const top = Math.max(0, ...s.queue.flatMap(q => q.scans).map(x => x.ctdi)); if (top) dn.push(tr`最高 CTDIvol ${f1(top)} mGy。我国成人${R.drl[0]}诊断参考水平为 ${R.drl[1]} mGy（WS/T 637—2018，第 75 百分位数）。`); if (s.dlp > lim * 1.3) { err('dose:over'); dn.push(tr('剂量偏高。常见原因是范围过长、管电流目标太高或重复扫描。')); }
  if (R.inj) { if (s.shots > 1) { d -= 4; err('inj:again'); dn.push(tr`对比剂注射了 ${s.shots} 次。各期应在同一次注射里完成。`); } if (s.shots && s.shot.i.vol > R.weight * 2) { d -= 3; err('inj:over'); dn.push(tr`对比剂用了 ${s.shot.i.vol} mL，体重 ${R.weight} kg 的患者一般不超过 ${Math.round(R.weight * 2)} mL。`); } }
  it('dose', 15, d, dn);
}

/* ---------- Teaching steps ---------- */
function diff(q, want) {                            // Controls that differ from suitable parameters
  const out = []; for (const t of tabsOf(q)) for (const x of fields({ ...q, p: { ...q.p, tm: want.tm } }, t)) { if (['cx', 'cy', 'dir'].includes(x.k) || (x.k === 'fov' && reg().box !== 'body')) continue; const a = x.inj ? S().inj : q.p, b = x.inj ? reg().inj : want, u = x.get(a), v = x.get(b); if (String(u) === String(v) || (!x.opts && Math.abs(u - v) < Math.max(x.step, Math.abs(v) * .04))) continue; const o = x.opts && x.opts.find(y => String(y[0]) === String(v)); out.push({ t, x, v: o ? tr(o[1]) : v + (x.unit ? ' ' + x.unit : '') }); } return out;
}
function steps(P) {
  const s = S(), c = kase(); if (!H || s.fresh) return P(1, '扫描定位像', tr`点“${V().scout}”。`, tr('先得到正位和侧位两张低剂量投影像，扫描范围都在它上面定。'), '#loc'); if (!s.scout) return P(1, '扫描定位像', tr`点“${V().scout}”。`, tr('先得到正位和侧位两张低剂量投影像，扫描范围都在它上面定。'), '#loc');
  for (let i = 0; i < c.need.length; i++) {
    const k = c.need[i], q = s.queue.filter(x => x.key === k).pop(); if (!q) continue; const n = 2 + i * 4, last = q.scans[q.scans.length - 1], nm = sname(k), T = (m, t, how, why, sel) => P(m, t, how, why, sel, nm), d = sd(q), fl = last ? truth(last).f : null;
    if (last && last.qc && !fl.length) continue; if (s.sel !== q.id) return T(n, last && !last.qc ? '判断图像' : '选中序列', tr`在序列列表里点 ${nm}。`, d.from ? tr('这组图像用同一次扫描的原始数据重建，患者不再受照射。') : tr('按申请单的要求，一期一期完成。'), `[data-q="${q.id}"]`);
    if (last && !last.qc) return T(n + 3, '判断图像', tr('翻看横断面和重组图像，选出看到的问题，没有问题就选“没有问题”，再提交判断。'), tr('患者离开前发现问题，才来得及补救。'), s.side === 'qc' ? '#judge' : '[data-side=qc]');
    const redo = last ? tr`上一次图像的问题：${fl.map(C.fname).join(tr('、'))}。改好后再做一次。` : '', g = goal(), p = q.p, [lo, hi] = rng(p), probe = truth({ ...live(q), key: k, p: effective(q), raw: rng(effective(q)) });
    if (hi < g.z[1] || lo > g.z[0] || hi > g.z[1] + 30 || lo < g.z[0] - 30 || (reg().head && probe.f.includes('lens'))) return T(n + 1, '设定扫描范围', [redo, tr`拖动定位像上的两条黄线，让它们刚好包住青色虚线，两端各多留几毫米。也可以输入上界 ${Math.round(g.z[1] + (reg().head ? 5 : 8))}、下界 ${Math.round(g.z[0] - (reg().head ? 1 : 8))}。`], tr`范围不够会漏掉${reg().body}，太长会增加剂量。`, s.side !== 'par' ? '[data-side=par]' : tabsOf(q).indexOf(s.tab) < tabsOf(q).length - (d.c ? 1 : 0) ? '#p-z0' : `[data-tab="${tabsOf(q)[0]}"]`);
    if (probe.f.includes('fovcut')) { const [x0, x1, y0, y1] = g.box, f = Math.ceil(Math.max(x1 - x0, y1 - y0) / 10) * 10 + 10, t = Object.keys(V().tabs)[1], names = Object.fromEntries(V().tabs[t].map(x => [x.k, tr(x.label)])); return T(n + 1, '设定视野', [redo, tr`在 ${tr(t)} 页把 ${names.fov} 设为 ${Math.max(100, Math.min(f, d.p.fov > f ? d.p.fov : f))}，${names.cx} 设为 ${Math.round((x0 + x1) / 2 - H.size[0] / 2)}，${names.cy} 设为 ${Math.round((y0 + y1) / 2 - H.size[1] / 2)}。`], C.fix('fovcut'), s.side !== 'par' ? '[data-side=par]' : s.tab === t ? '#p-fov' : `[data-tab="${t}"]`); }
    const w = recP(k), df = diff(q, w); if (df.length && (probe.f.length || refRatio(q, w) > 1.15)) return T(n + 2, '检查参数', [redo, tr`建议这样改：${df.map(y => tr`${tr(y.t)} 页的 ${tr(y.x.label)} 改为 ${y.v}`).join(tr('；'))}${tr('。')}`], probe.f.length ? C.fix(probe.f[0]) : tr('现在的剂量比需要的高。'), s.side !== 'par' ? '[data-side=par]' : s.tab === df[0].t ? '#p-' + df[0].x.k : `[data-tab="${df[0].t}"]`);
    const rec = !!rawOf(q); return T(n + 3, rec || d.from ? '重建图像' : '开始扫描', [redo, tr`范围和参数都合适，点“${rec || d.from ? V().recon : V().run}”。`], d.c && !rec ? tr('注射时留意患者的手臂和呼叫，发现外渗马上停止。') : rec || d.from ? tr('重建不会增加剂量。') : reg().resp ? tr('开始前发出吸气、屏气的口令。') : tr('开始前提醒患者保持不动。'), '#run');
  }
  return null;
}
const refRatio = (q, w) => sd(q).from ? 1 : Sm.calc(H, q.p, reg(), { off: 0 }).ctdi / Sm.calc(H, { ...w, z0: q.p.z0, z1: q.p.z1 }, reg(), { off: 0 }).ctdi;

/* ---------- Register ---------- */
C = Core.make({
  id: 'ct', name: 'CT', about: '练习扫描范围、剂量、对比剂时机和重建。', VENDORS, REGIONS, CASES, ASK: D0.ASK, NONE: D0.NONE, PREP: D0.PREP, FLAWS: D0.FLAWS, FIX: D0.FIX,
  scanWord: '扫描', toScan: '进入操作台', prepTitle: '扫描前完成的事项', holdWord: '需要停下', askWhy: '申请单和问卷常有遗漏。怀孕、过敏和肾功能这几项，必须当面再问一遍。', qcAsk: '先翻看横断面和重组图像，再选出问题，可以多选。',
  src: () => `<p>${tr('本页仅用于教学，不能用于诊断，也不能指导真实患者的扫描。病例均为虚构，病灶是后加的模拟病灶。噪声、剂量和强化程度由简化公式估算，与真实设备不同。界面布局为自行设计。本页为独立制作，与 GE HealthCare、西门子医疗、飞利浦和联影医疗无关。')}</p><p>${tr('四家共用同一套默认扫描条件和成像计算，只换参数名称、单位和选项，因此不能用来比较各家设备的图像质量或剂量。默认条件参考公开方案并取整，没有经过厂商核对。使用前应由带教老师按本院方案校准。')}</p>
  <p>${tr('虚拟人体来自三位患者的公开影像，体型偏瘦，剂量会低于一般成人。增强前的状态由增强影像去除对比剂后得到，细小血管可能不会随对比剂变亮。')}</p>
  <details><summary>${tr('虚拟人体所用的公开影像')}</summary><p><a href="https://zenodo.org/records/10047292">${tr('TotalSegmentator CT 数据集 2.0.1')}</a>${tr('，CC BY 4.0，经过重采样、去除对比剂和组织分类。作者 Wasserthal J 等。')}</p></details>
  <details><summary>${tr('参数和剂量的依据')}</summary><p>${tr('扫描条件参考 AAPM 公开的方案：')}<a href="https://aapm.org/pubs/CTProtocols/documents/AdultRoutineHeadCT.pdf">${tr('头部')}</a>${tr('、')}<a href="https://aapm.org/pubs/CTProtocols/documents/AdultRoutineChestCT.pdf">${tr('胸部')}</a>${tr('、')}<a href="https://www.aapm.org/pubs/ctprotocols/documents/adultabdomenpelvisct.pdf">${tr('腹部')}</a>${tr('、')}<a href="https://www.aapm.org/pubs/CTProtocols/documents/Adult_Tri-phasic_Liver_HCC_AAPM_format_Clean.pdf">${tr('肝脏多期')}</a>${tr('，以及')}<a href="https://www.swmed.edu/departments/radiology/protocols/assets/Pulmonary%20Embolism.pdf">${tr('德州大学西南医学中心的 CTPA 方案')}</a>${tr('。')}</p><p>${tr('诊断参考水平取自')}<a href="https://nirp.chinacdc.cn/fgbz/bzgf/202403/W020240310340009118969.pdf">WS/T 637—2018</a>${tr('。它用来发现异常偏高的剂量，不是单个患者的限值。')}</p></details>
  <details><summary>${tr('各厂商机型和名称的依据')}</summary>${Object.values(VENDORS).map(v => `<p><b>${tr`${v.name} ${v.model}：`}</b>${v.why}${v.note}</p>`).join('')}<p>${tr('来源：')}<a href="https://www.cn-healthcare.com/articlewm/20260702/content-1674353.html">${tr('2026 年上半年 CT 中标统计')}</a>${tr('、')}<a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8743397/table/t2">${tr('公开论文中的联影重建算法名称')}</a>${tr('。')}</p></details>`,
  minutes: (R, cs) => 7 + 4 * Math.max(...cs.map(c => c.need.length)), stop() { if (busy) { busy.stop = true; busy = null; } }, busy: () => busy, vendor() { const s = S(); s.tab = null; if (!s.fresh) s.queue.forEach(q => V().snap(q.p)); }, moved() { const s = S(); s.scout = false; if (s.fresh) { H = null; return; } const old = goal(); pose(); const g = goal(); s.queue.forEach(q => { q.p.z0 += g.z[1] - old.z[1]; q.p.z1 += g.z[0] - old.z[0]; }); },
  async load(R, on) { if (!vols[R.vol]) { delete vols.tilt; const v = await Sm.loadVolume(R.vol, on); for (const k in vols) if (Object.keys(vols).length > 1) delete vols[k]; vols[R.vol] = v; } H0 = vols[R.vol]; H = null; },
  init, console: view, clock: () => S().fresh || !H ? '' : `<span class="x">${tr('累计')} </span>DLP <b>${Math.round(S().dlp)}</b><span class="x"> mGy·cm</span>`, truth, grade, steps, stepCount: c => 1 + c.need.length * 4 + 1, scans: () => S().queue.flatMap(q => q.scans), time: () => S().time
});
window.CT = { C, recP, goal, truth, live, get H() { return H; } };
})();
