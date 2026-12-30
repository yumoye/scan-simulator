/* Workflow shared by CT and X-ray: cases, screening, setup, exams, scoring and teaching hints.
   Each modality keeps its console, parameters and scoring in ct.js or xr.js and connects through Core.make(D). The MRI workflow is in app.js. */
(function () {
'use strict';
const X = () => window.MRI, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], esc = t => X().esc(t), mmss = s => X().mmss(s);
const ICON = {
  intake: '<path d="M12 3l7 3v5.500c0 4.300-2.900 7.700-7 9.500-4.100-1.800-7-5.200-7-9.500V6z"/><path d="M9 12l2.200 2.200L15.200 10"/>', prep: '<path d="M3 18h18M5 18v-4h14v4"/><circle cx="7.500" cy="9.500" r="1.800"/><path d="M11 11h8"/>',
  scan: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M3.500 12h17"/>', report: '<path d="M5 20V10M12 20V4M19 20v-7"/>', arrow: '<path d="M7 17L17 7M9 7h8v8"/>'
};
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MODES = { teach: ['教学', '每一步都有提示，说明做什么和为什么。做对了才进入下一步。'], practice: ['练习', '自己操作，可以看提示，可以重做。结束后给出评分和改法。'], exam: ['考核', '没有提示，限时完成，随机抽一个病例。成绩计入学习记录。'] };
const get = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* Without storage, keep it for this visit only */ } };
const HASH = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), mix = (a, seed) => a.map((x, i) => [x, HASH(seed + i)]).sort((p, q) => p[1] - q[1]).map(x => x[0]);

/* ---------- Register and switch modalities ---------- */
const MODS = {}, ORDER = ['mri', 'ct', 'xr'];
let now = get('sim-mod', 'mri');
const Platform = window.Platform = {
  MODS, add(m) { MODS[m.id] = m; }, get cur() { return MODS[now] || MODS.mri; },
  of: region => Object.values(MODS).find(m => m.REGIONS[region]) || MODS.mri,
  home() { Site.home(); }, use(id) { now = id; put('sim-mod', id); },
  leave(go) { const m = Object.values(MODS).find(x => x.inExam && x.inExam()); m ? m.leave(go) : go(); }
};

/* ---------- Complete workflow of one modality ---------- */
function make(D) {
  const { VENDORS, REGIONS, CASES } = D, VK = Object.keys(VENDORS), app = $('#app');
  let vk = get('mri-vendor', 'ge'), mode = get('mri-mode', 'practice'), S = null, loading = null, timer = null, gt = null;
  if (!VENDORS[vk]) vk = 'ge'; if (!MODES[mode]) mode = 'practice';
  const setVendor = k => { vk = k; put('mri-vendor', k); }, setMode = m => { mode = m; put('mri-mode', m); };
  const kase = () => CASES.find(c => c.id === S.id), reg = () => REGIONS[S.region], real = r => CASES.filter(c => c.region === r && !c.free);
  const asks = () => [...D.ASK, ...(reg().ask || [])], setup = () => reg().setup.filter(x => !x.only || x.only(kase())).map(x => ({ ...x, ok: (kase().setup || {})[x.k] || x.ok }));
  const preps = () => D.PREP.filter(x => reg().prep.includes(x.k)).map(x => ({ ...x, ...((reg().prepText || {})[x.k] || {}) }));
  const inExam = () => !!S && S.mode === 'exam' && !S.done, left = () => Math.max(0, S.limit - (Date.now() - S.began) / 1000), teaching = () => !!S && S.mode === 'teach' && !S.done;
  const minutes = r => D.minutes(REGIONS[r], real(r));
  function best(id, v) { const k = `${D.id}:${vk}:${id}`; try { const o = JSON.parse(localStorage.getItem('mri-best') || '{}'); if (v !== undefined && !(o[k] >= v)) { o[k] = v; localStorage.setItem('mri-best', JSON.stringify(o)); } return o[k]; } catch (e) { return undefined; } }
  const fname = k => { const f = D.FLAWS.find(x => x[0] === k); return f ? f[1] : k; }, fix = k => ({ ...D.FIX, ...(S && reg().fix) })[k];

  /* Home page */
  const home = () => Site.home(D.id);                          // The home page is in site.js; leaving the console returns to this modality's section
  function reset() { stopClock(); if (S) D.stop(); loading = null; S = null; vk = VENDORS[get('mri-vendor', vk)] ? get('mri-vendor', vk) : vk; mode = MODES[get('mri-mode', mode)] ? get('mri-mode', mode) : mode; }
  const openRegion = id => { reset(); mode === 'exam' ? examIntro(id) : enter(id); };
  const scope = () => Store.user ? Store.scope() : Store.remote ? tr('你还没有登录。现在考核，成绩只保存在这台设备上，带教老师看不到。') : tr('成绩只保存在这台设备的浏览器里。');

  /* Load the phantom and open a case */
  async function enter(region, then) {
    const R = REGIONS[region], tok = loading = {}; let got = 0;
    app.innerHTML = `<div class="load"><p id="load" role="status">${tr`正在载入${R.name}体模`}</p><button id="back">${tr('返回部位列表')}</button></div>`; $('#back').onclick = () => home();
    try { await D.load(R, n => { got += n; const e = $('#load'); if (e && loading === tok) e.textContent = tr`正在载入${R.name}体模，${Math.min(99, Math.round(got / R.size * 100))}%`; }); if (loading !== tok) return; } catch (e) {
      console.error(e); if (loading !== tok) return; $('#load').textContent = tr`${R.name}体模没有载入成功。请检查网络后重试。`; const b = document.createElement('button'); b.className = 'go'; b.textContent = tr('重试'); b.onclick = () => enter(region, then); $('.load').append(b); return;
    }
    if (then) { then(); return; } newCase(CASES.find(c => c.region === region).id); scrollTo(0, 0); draw();
  }
  function newCase(id) {
    const c = CASES.find(x => x.id === id), free = !!c.free; D.stop();
    S = { id, region: c.region, step: free ? 'scan' : 'intake', asked: [], decision: null, set: {}, prep: [], mode: free ? 'practice' : mode, taught: !free && mode === 'teach', hint: mode !== 'exam', done: false, began: Date.now(), log: [] };
    if (free) { setup().forEach(x => { S.set[x.k] = x.ok; }); S.prep = preps().map(x => x.k); } D.init(S, c, reg());
  }

  /* Exam */
  function examIntro(region) {
    const R = REGIONS[region], V = VENDORS[vk];
    app.innerHTML = `${X().topBar('')}<main class="home narrow"><h1>${tr`${R.name}考核`}</h1><p class="lead">${V.name} ${V.model}</p><ul class="rules"><li>${tr`从 ${real(region).length} 个病例中随机抽一个，其中有${tr(D.holdWord)}的患者。`}</li><li>${tr`限时 ${minutes(region)} 分钟，按实际时间计算。时间到自动交卷。`}</li><li>${tr('没有目标线、参数说明和操作建议。提交图像判断后不显示对错。')}</li><li>${tr('中途退出会记为未完成。厂商和部位开始后不能更换。')}</li><li>${scope()}</li></ul><p class="msg bad" id="emsg" role="status"></p><div class="row"><button class="go" id="begin">${tr('开始考核')}</button>${Store.remote && !Store.user ? `<button data-nav="login">${tr('先登录')}</button>` : ''}<button id="cancel">${tr('返回')}</button></div></main>`;
    X().bindTop(() => examIntro(region)); $('#cancel').onclick = () => { scrollTo(0, 0); home(); }; scrollTo(0, 0);
    $('#begin').onclick = () => enter(region, async () => {
      const cs = real(region), c = cs[Math.floor(Math.random() * cs.length)], lim = minutes(region) * 60; let id;
      try { id = await Store.begin({ vendor: vk, region, case_id: c.id, limit_s: lim }); } catch (e) { examIntro(region); $('#emsg').textContent = tr('没有连上服务器，考核没有开始。请检查网络后重试。'); return; }
      newCase(c.id); Object.assign(S, { mode: 'exam', taught: false, hint: false, limit: lim, attempt: id, began: Date.now() }); startClock(); scrollTo(0, 0); draw();
    });
  }
  function startClock() { stopClock(); timer = setInterval(() => { if (!inExam()) { stopClock(); return; } clock(); if (left() <= 0) { D.stop(); S.timeout = true; S.done = true; S.step = 'report'; $$('dialog').forEach(d => d.remove()); scrollTo(0, 0); draw(); } }, 1000); }
  function stopClock() { clearInterval(timer); timer = null; }
  addEventListener('beforeunload', e => { if (inExam()) e.preventDefault(); });
  function leave(go) { if (!inExam()) { go(); return; } Pages.confirm(tr('退出考核？'), tr('这次考核会记为未完成，不能继续。'), tr('退出考核'), () => { Store.abandon(S.attempt); S.done = true; go(); }, tr('继续考核')); }

  /* Frame */
  const STEPS = () => [['intake', '筛查'], ['prep', '摆位'], ['scan', D.scanWord], ['report', '评分']], setDone = () => setup().every(x => S.set[x.k]);
  const open = k => { const c = kase(); if (c.free) return k === 'scan'; if (S.done) return k === 'report' || (k === 'scan' && c.ok); return k === 'intake' || (S.decision === 'go' && (k === 'prep' || (k === 'scan' && setDone()))); };
  function draw() {
    app.innerHTML = `<div class="shell" data-step="${S.step}"><nav class="rail" aria-label="${tr('检查步骤')}">${STEPS().map(([k, n]) => `<button data-go="${k}" ${S.step === k ? 'aria-current="step"' : ''}>${svg(ICON[k])}<span>${tr(n)}</span></button>`).join('')}</nav>
    <main class="mid-col"><header class="bar-top">${Site.barLeft(D.id, inExam())}<select id="vsel" ${inExam() ? 'disabled' : ''} aria-label="${tr('厂商')}">${VK.map(k => `<option value="${k}" ${k === vk ? 'selected' : ''}>${VENDORS[k].name}</option>`).join('')}</select><select id="region" ${inExam() ? 'disabled' : ''} aria-label="${tr('部位')}">${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}" ${k === S.region ? 'selected' : ''}>${r.name}</option>`).join('')}</select><span class="ctitle">${kase().title}</span><span id="clock"></span>${Site.barLang()}</header><div id="center"></div></main><aside class="side" id="side"></aside></div>`;
    gates(); clock(); Site.bindBar(C, () => D.busy(), draw);
    $('#vsel').onchange = e => { if (D.busy()) { e.target.value = vk; return; } setVendor(e.target.value); D.vendor(); draw(); };
    $('#region').onchange = e => { D.stop(); enter(e.target.value); };
    $$('[data-go]').forEach(b => b.onclick = () => { if (D.busy()) return; S.step = b.dataset.go; scrollTo(0, 0); draw(); });
    if (S.step !== 'scan') sidePanel(); ({ intake, prep, scan: D.console, report })[S.step]($('#center')); guide();
  }
  function gates() { $$('[data-go]').forEach(b => { b.disabled = !open(b.dataset.go); }); }
  function clock() { const e = $('#clock'); if (e) e.innerHTML = inExam() ? `<span class="${left() < 120 ? 'bad' : ''}">${tr`考核剩余 ${`<b>${mmss(left())}</b>`}`}</span>` : D.clock(); }
  function sidePanel() {
    if (teaching()) { $('#side').innerHTML = '<div id="guide"></div>'; return; }
    if (inExam()) { $('#side').innerHTML = `<h2>${tr('考核中')}</h2><p class="mut">${tr`限时 ${S.limit / 60} 分钟，时间到自动交卷。`}</p><button class="wide" id="quit">${tr('退出考核')}</button>`; $('#quit').onclick = () => leave(home); return; }
    caseList();
  }
  function caseList() {
    if (mode === 'exam') setMode('practice');
    $('#side').innerHTML = `<h2>${tr`${reg().name}病例`}</h2><p class="mut">${tr('换病例会清空当前进度。')}</p><div class="seg main-seg">${['teach', 'practice'].map(k => `<button data-cmode="${k}" aria-pressed="${mode === k}">${tr(MODES[k][0])}</button>`).join('')}</div><div class="list">${CASES.filter(c => c.region === S.region).map(c => { const b = best(c.id); return `<button class="it" data-case="${c.id}" aria-pressed="${S.id === c.id}"><span>${c.title}<small>${c.who}</small></span>${b !== undefined ? `<span class="num">${tr`${b} 分`}</span>` : ''}</button>`; }).join('')}</div>`;
    $$('[data-cmode]').forEach(b => b.onclick = () => { setMode(b.dataset.cmode); if (S.done || kase().free) { caseList(); $(`[data-cmode=${mode}]`).focus({ preventScroll: true }); return; } S.mode = mode; S.taught = S.taught || mode === 'teach'; S.hint = true; draw(); });
    $$('[data-case]').forEach(b => b.onclick = () => { newCase(b.dataset.case); scrollTo(0, 0); draw(); });
  }

  /* Screening */
  const allAsked = () => asks().every(a => S.asked.includes(a.k));
  function intake(el) {
    const c = kase(), Q = asks(); el.className = 'page';
    el.innerHTML = `<h1>${c.title}</h1><p class="lead">${tr`${c.who}。${c.order}`}</p><p class="mut">${c.form}</p><h2>${tr('当面再问一遍')}</h2><div class="ask">${Q.map(a => `<button class="it" data-ask="${a.k}" aria-expanded="${S.asked.includes(a.k)}">${a.q}</button>${S.asked.includes(a.k) ? `<p>${c.a[a.k] || D.NONE[a.k]}</p>` : ''}`).join('')}</div>
    <h2>${tr('你的决定')}</h2><div class="row"><button class="go" id="go">${tr('可以开始准备')}</button><button id="hold">${tr('先不做，继续核实')}</button></div><p class="msg bad" id="imsg" role="status"></p>`;
    const say = t => { $('#imsg').textContent = t; };
    $$('[data-ask]').forEach(b => b.onclick = () => { if (!S.asked.includes(b.dataset.ask)) S.asked.push(b.dataset.ask); intake(el); guide(); $(`[data-ask=${b.dataset.ask}]`).focus({ preventScroll: true }); });
    $('#go').onclick = () => { if (S.mode === 'teach' && (!c.ok || !allAsked())) { say(allAsked() ? c.why : tr('先把每一项都问完，再做决定。')); return; } S.decision = 'go'; if (!c.ok) { S.done = true; S.step = 'report'; } else S.step = 'prep'; scrollTo(0, 0); draw(); };
    $('#hold').onclick = () => {
      if (c.ok && inExam()) { S.falseHold = true; say(tr('值班医生已经核实：这位患者可以做这项检查。请继续。')); return; }
      if (c.ok) { const n = Q.length - S.asked.length; say(n ? tr`还有 ${n} 项没有询问，请先问完。` : tr('各项都已核对，没有发现需要停下的情况，可以继续。')); return; }
      S.decision = 'hold'; S.done = true; S.step = 'report'; scrollTo(0, 0); draw();
    };
  }

  /* Setup and preparation */
  const prepOK = () => setup().every(x => S.set[x.k] === x.ok) && preps().every(x => S.prep.includes(x.k));
  function prep(el) {
    el.className = 'page'; el.innerHTML = `<h1>${tr('摆位准备')}</h1><p class="lead">${tr`${kase().who}。${kase().order}`}</p>${setup().map(x => `<h2>${x.t}</h2><div class="seg optcol">${mix(x.opts, S.id + x.k).map(([v, t]) => `<button data-set="${x.k}" data-v="${v}" aria-pressed="${S.set[x.k] === v}">${t}</button>`).join('')}</div>`).join('')}
    <h2>${tr(D.prepTitle)}</h2>${preps().map(x => `<label class="chk"><input type="checkbox" id="prep-${x.k}" ${S.prep.includes(x.k) ? 'checked' : ''}><span>${x.t}<small>${x.why}</small></span></label>`).join('')}<div class="row end"><button class="go" id="toscan">${tr(D.toScan)}</button></div><p class="msg bad" id="pmsg" role="status"></p>`;
    $$('[data-set]').forEach(b => b.onclick = () => { S.set[b.dataset.set] = b.dataset.v; D.moved(); gates(); $$(`[data-set=${b.dataset.set}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); guide(); });
    preps().forEach(x => { $('#prep-' + x.k).onchange = e => { S.prep = S.prep.filter(k => k !== x.k); if (e.target.checked) S.prep.push(x.k); D.moved(); guide(); }; });
    $('#toscan').onclick = () => { const m = setup().find(x => !S.set[x.k]); if (m) { $('#pmsg').textContent = tr`还没有选择：${m.t}。`; return; } if (S.mode === 'teach' && !prepOK()) { $('#pmsg').textContent = tr('还有准备没有做完，请看右侧的提示。'); return; } S.step = 'scan'; scrollTo(0, 0); draw(); };
  }

  /* Image review: scan.qc is the submitted answer; truth(scan) returns {f:[problem codes], ...} */
  function qcView(el, sc, redraw) {
    if (!sc) { el.innerHTML = `<p class="mut">${tr('还没有图像。完成后，在这里判断图像质量。')}</p>`; return; }
    if (sc.qc && inExam()) { el.innerHTML = `<p>${tr`已提交判断：${sc.qc.map(fname).join(tr('、'))}`}</p><p class="mut">${tr('交卷后显示对错。认为需要改进时，可以改条件后重做。')}</p>`; return; }
    if (kase().free || sc.qc) { const t = D.truth(sc); el.innerHTML = `<h3>${t.f.length ? tr`问题：${t.f.map(fname).join(tr('、'))}` : tr('没有明显问题')}</h3>${sc.qc ? `<p class="mut">${tr`你的判断：${sc.qc.map(fname).join(tr('、'))}`}</p>` : ''}${t.f.map(k => `<p><b>${fname(k)}</b><br>${fix(k)}</p>`).join('')}`; return; }
    const sel = new Set(); el.innerHTML = `<p>${tr(D.qcAsk)}</p><div class="flaws">${D.FLAWS.map(([k, n]) => `<button data-f="${k}" aria-pressed="false">${n}</button>`).join('')}</div><button class="go wide" id="judge" disabled>${tr('提交判断')}</button>`;
    $$('[data-f]', el).forEach(b => b.onclick = () => { const k = b.dataset.f; if (sel.has(k)) sel.delete(k); else { if (k === 'none') sel.clear(); else sel.delete('none'); sel.add(k); } $$('[data-f]', el).forEach(x => x.setAttribute('aria-pressed', sel.has(x.dataset.f))); $('#judge').disabled = !sel.size; });
    $('#judge').onclick = () => { sc.qc = [...sel]; redraw(); guide(); };
  }

  /* Scoring */
  const ITEM = { decide: '暂停检查的决定', screen: '安全筛查', setup: '摆位准备', geo: '定位', image: '图像质量', judge: '图像判断', dose: '辐射剂量', time: '时间与顺序' };
  function grade() {
    const c = kase(), Q = asks(), out = [], errors = [], it = (k, max, got, notes) => out.push({ k, n: tr((D.ITEM || {})[k] || ITEM[k]), max, got: Math.max(0, Math.min(max, Math.round(got))), notes }), err = e => { if (!errors.includes(e)) errors.push(e); };
    const miss = Q.filter(a => !S.asked.includes(a.k)), full = 1 - miss.length / Q.length, mt = miss.length ? [tr`没有问到：${miss.map(a => a.q).join(' ')}`] : [tr('各项都已当面核对。')]; miss.forEach(a => err('ask:' + a.k)); if (S.timeout) err('timeout');
    if (!c.ok) { const h = S.decision === 'hold'; if (!h && S.decision) err('unsafe'); it('decide', 70, h ? 70 : 0, [h ? tr('决定正确。') : S.decision ? tr('不应继续这次检查，模拟在此中止。') : tr('没有做出决定。'), c.why]); it('screen', 30, 30 * full, mt); return { items: out, errors }; }
    if (S.falseHold) { err('hold'); mt.push(tr('这位患者可以检查，却先被停下。')); } it('screen', 20, 20 * full - (S.falseHold ? 6 : 0), mt);
    const bad = setup().filter(x => S.set[x.k] !== x.ok), pm = preps().filter(x => !S.prep.includes(x.k)), pn = [...bad.map(x => tr`${x.t}：应选“${x.opts.find(o => o[0] === x.ok)[1]}”。${x.why}`), ...pm.map(x => tr`漏做：${x.t}。${x.why}`)], began = Object.keys(S.set).length || S.prep.length;
    bad.forEach(x => err('set:' + x.k)); pm.forEach(x => err('prep:' + x.k)); it('setup', 15, began ? 15 - bad.length * 4 - pm.length * 2 : 0, pn.length ? pn : [tr('准备完整。')]);
    const all = D.scans().filter(Boolean); let qc = 0; D.grade(it, err);
    all.forEach(sc => { if (!sc.qc) { err('qc:none'); return; } const f = D.truth(sc).f, s = new Set(sc.qc.filter(x => x !== 'none')), hit = f.filter(x => s.has(x)).length, un = new Set([...f, ...s]).size; qc += un ? hit / un : 1; f.filter(x => !s.has(x)).forEach(x => err('qc:miss:' + x)); [...s].filter(x => !f.includes(x)).forEach(x => err('qc:false:' + x)); });
    it('judge', 10, all.length ? 10 * qc / all.length : 0, [all.length ? tr`共 ${all.length} 组图像，提交判断 ${all.filter(s => s.qc).length} 组。` : tr('没有图像。')]);
    const ord = Object.keys(ITEM); out.sort((a, b) => ord.indexOf(a.k) - ord.indexOf(b.k)); return { items: out, errors };
  }
  function report(el) {
    const c = kase(), g = grade(), sum = g.items.reduce((a, x) => a + x.got, 0), exam = S.mode === 'exam'; stopClock();
    if (!S.recorded) {
      S.recorded = true; S.used = Math.round((Date.now() - S.began) / 1000); if (!S.taught) best(c.id, sum); const st = S;
      Store.finish(S.attempt, { mode: exam ? 'exam' : S.taught ? 'teach' : 'practice', vendor: vk, region: S.region, case_id: c.id, used_s: S.used, scan_s: Math.round(D.time()), items: g.items.map(({ k, got, max }) => ({ k, got, max })), errors: g.errors }).then(w => { st.saved = w; }, () => { st.saved = 'fail'; }).then(() => { if (S === st) saveNote(); });
    }
    caseList(); el.className = 'page';
    el.innerHTML = `<p class="score">${sum}<span> / 100</span></p><p class="lead">${S.timeout ? tr('时间到，已自动交卷。') : c.ok ? (sum >= 85 ? tr('整套流程完成得很好。') : tr('下面写明了扣分原因和改法。')) : S.decision === 'hold' ? tr('你及时停下了检查。') : tr('这位患者不能直接检查。')}</p><p class="mut" id="saved" role="status"></p><div class="row"><button class="go" id="again">${exam ? tr('再考一次') : tr('重做这个病例')}</button><button id="torec">${tr('我的记录')}</button></div>
    ${g.items.map(x => `<div class="sc"><div class="sh"><h2>${x.n}</h2><span class="num">${x.got} / ${x.max}</span></div><div class="t"><i style="width:${x.got / x.max * 100}%"></i></div>${x.notes.map(n => `<p>${n}</p>`).join('')}</div>`).join('')}<p class="mut">${tr('评分标准为本模拟器自定，还没有经过带教老师校准。')}</p>`;
    saveNote(); $('#again').onclick = () => { if (exam) { setMode('exam'); examIntro(S.region); return; } newCase(c.id); scrollTo(0, 0); draw(); }; $('#torec').onclick = () => { scrollTo(0, 0); Pages.records(); };
  }
  function saveNote() {
    const e = $('#saved'); if (!e) return; const n = tr({ exam: '考核', teach: '教学', practice: '练习' }[S.mode === 'exam' ? 'exam' : S.taught ? 'teach' : 'practice']);
    e.textContent = !S.saved ? tr('正在保存成绩…') : S.saved === 'fail' ? tr('成绩没有保存到服务器，已暂存在这台设备上，下次打开时会自动重传。') : S.saved === 'remote' ? tr`${n}成绩已保存到你的学习记录，用时 ${mmss(S.used)}。` : tr`${n}成绩已保存在这台设备上，用时 ${mmss(S.used)}。`;
  }

  /* Teaching hints. The first steps are the same for all modalities; D.steps(P) supplies the scan steps. P(number, title, action, reason, elements to highlight) */
  function step() {
    const c = kase(), lf = asks().filter(a => !S.asked.includes(a.k)), total = 4 + D.stepCount(c), P = (n, title, how, why, sel, name) => ({ n, total, title, how: [].concat(how).filter(Boolean), why, sel, name });
    if (S.step === 'intake' || !S.decision) {
      if (lf.length) return P(1, '逐项询问患者', tr`点开每个问题，读完回答。还剩 ${lf.length} 项。`, tr(D.askWhy), `[data-ask=${lf[0].k}]`);
      return c.ok ? P(2, '决定能不能检查', tr('回答里没有需要停下的情况。点“可以开始准备”。'), tr('先排除危险，再开始摆位。'), '#go') : P(2, '决定能不能检查', tr('有一项回答说明情况还没有查清。请先不要检查，继续核实。'), c.why, '#hold');
    }
    if (S.step === 'prep' || !prepOK()) {
      const go = S.step === 'prep' ? '' : tr('先回到“摆位”。'), at = s => S.step === 'prep' ? s : '[data-go=prep]', b = setup().find(x => S.set[x.k] !== x.ok), x = preps().filter(y => !S.prep.includes(y.k));
      if (b) return P(3, '摆好患者', go + tr`${b.t}：选“${b.opts.find(o => o[0] === b.ok)[1]}”。`, b.why, at(`[data-set=${b.k}][data-v=${b.ok}]`));
      if (x.length) return P(4, '完成准备', go + tr`${x[0].t}。做完后打勾，还剩 ${x.length} 项。`, x[0].why, at('#prep-' + x[0].k));
      return P(4, '进入操作台', tr`准备都做完了，点“${tr(D.toScan)}”。`, tr('离开前再看一眼患者的位置和状态。'), '#toscan');
    }
    return D.steps((n, ...a) => P(4 + n, ...a)) || P(total, '结束检查', tr('需要的图像都合格了，点“结束并评分”。'), tr('结束前确认该做的都做完，图像都看过。'), '#finish');
  }
  function guide() {
    $$('.point').forEach(e => e.classList.remove('point')); if (!teaching()) return; const el = $('#guide'); if (!el) return; const t = step();
    el.className = 'guide'; el.innerHTML = `<div class="gh"><b>${tr('教学')}</b><span class="num">${tr`第 ${Math.min(t.n, t.total)} 步，共 ${t.total} 步`}</span></div><div class="t"><i style="width:${Math.round((t.n - 1) / t.total * 100)}%"></i></div><div role="status"><h2>${tr(t.title)}</h2>${t.name ? `<p class="gn">${t.name}</p>` : ''}${t.how.map(x => `<p>${x}</p>`).join('')}</div><p class="mut">${tr`为什么：${t.why}`}</p><button id="solo">${tr('改为自己练习')}</button>`;
    $('#solo').onclick = () => { setMode('practice'); S.mode = 'practice'; S.hint = true; draw(); };
    const p = t.sel && $(t.sel); if (p) (p.matches('input[type=checkbox]') ? p.closest('.chk') : p.matches('.par input,.par select') ? p.closest('.par') : p).classList.add('point');
  }
  function finish() { S.done = true; S.step = 'report'; scrollTo(0, 0); draw(); }
  const C = { id: D.id, name: D.name, about: D.about, src: D.src, best, reset, open: openRegion, VENDORS, REGIONS, CASES, home, enter, draw, leave, inExam, teaching, kase, reg, setup, preps, fname, fix, clock, gates, caseList, qcView, guide, step, finish, grade, soon() { clearTimeout(gt); gt = setTimeout(guide, 160); }, FL: k => { const f = D.FLAWS.find(x => x[0] === k); return f && f[1]; }, get S() { return S; }, get V() { return VENDORS[vk]; }, get vk() { return vk; } };
  Platform.add(C); return C;
}
window.Core = { make, $, $$, mix };
})();
