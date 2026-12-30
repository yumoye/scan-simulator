/* Console UI shared by all MRI regions. Region content is in regions.js, parameter names in data.js and vendors.js, imaging model in sim.js.
   Teaching steps are in guide.js, sign-in, records and trainee pages in records.js, storage in store.js, English text in en.js. */
(function () {
'use strict';
const { N, BASE, add, dot, scale } = Sim, { PREP, VENDORS, FLAWS } = DATA, { REGIONS } = REG;
I18N.bind(DATA); I18N.bind(REG); I18N.set(I18N.initial());
const CASES = [...DATA.HEAD, ...REG.CASES], VKEYS = ['ge', 'siemens', 'philips', 'uih'];
let vk = 'ge', V = VENDORS.ge;
try { const k = localStorage.getItem('mri-vendor'); if (VENDORS[k]) { vk = k; V = VENDORS[k]; } } catch (e) { /* Use the default vendor if storage is unavailable */ }
function setVendor(k) { vk = k; V = VENDORS[k]; try { localStorage.setItem('mri-vendor', k); } catch (e) { /* Same as above */ } }
/* Shared text uses GE names; replace them with the current vendor's names for display */
const L = t => (V.terms || []).reduce((a, [x, y, word]) => word ? a.replace(new RegExp('(^|[^A-Za-z])' + x + '(?![A-Za-z])', 'g'), '$1' + y) : a.split(x).join(y), t);
const sname = (k, r = S.region) => (V.seq && V.seq[r][k]) || REGIONS[r].seq[k].name, tab0 = () => Object.keys(V.tabs)[0];
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app'), VIEWS = ['sag', 'cor', 'tra'], VN = { get sag() { return tr('矢状'); }, get cor() { return tr('冠状'); }, get tra() { return tr('横轴'); } };
const MODES = { teach: ['教学', '每一步都有提示，说明做什么和为什么。做对了才进入下一步。'], practice: ['练习', '自己操作，可以看提示，可以重做。结束后给出评分和改法。'], exam: ['考核', '没有提示，限时完成，随机抽一个病例。成绩计入学习记录。'] };
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mmss = s => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  home: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  intake: '<path d="M12 3l7 3v5.5c0 4.300-2.900 7.700-7 9.500-4.100-1.800-7-5.200-7-9.500V6z"/><path d="M9 12l2.200 2.200L15.200 10"/>',
  prep: '<path d="M3 18h18M5 18v-4h14v4"/><circle cx="7.500" cy="9.500" r="1.800"/><path d="M11 11h8"/>',
  scan: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500v17M3.500 12h17"/>',
  report: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  arrow: '<path d="M7 17L17 7M9 7h8v8"/>'
};
let H = null, S = null, busy = null, uid = 1, loading = null;
const phantoms = {}, cache = new Map(), locCache = {};

/* ---------- State ---------- */
const kase = () => CASES.find(c => c.id === S.id), reg = () => REGIONS[S.region], cur = () => S.queue.find(q => q.id === S.sel);
const seqOf = q => reg().seq[q.key], asks = () => [...DATA.ASK, ...(reg().ask || [])], prepText = x => x.k === 'pad' ? { k: 'pad', t: reg().pad[0], why: reg().pad[1] } : x;
const fname = k => k === 'cover' ? reg().cover : FLAWS.find(x => x[0] === k)[1], fix = k => L(({ ...DATA.FIX, ...reg().fix })[k]);
function baseEnv(R) { return { b0: 3, coilBad: false, motion: 0, metal: null, lesions: [], resp: !!R.resp, hold: 22, r: R.r }; }
let mode = 'practice'; try { const m = localStorage.getItem('mri-mode'); if (MODES[m]) mode = m; } catch (e) { /* Use the default mode */ }
function setMode(m) { mode = m; try { localStorage.setItem('mri-mode', m); } catch (e) { /* Same as above */ } }
/* Vendor and mode are shared by all modalities; read the latest choice when returning home */
function sync() { try { const k = localStorage.getItem('mri-vendor'), m = localStorage.getItem('mri-mode'); if (VENDORS[k]) { vk = k; V = VENDORS[k]; } if (MODES[m]) mode = m; } catch (e) { /* Keep the current choice */ } }
function newCase(id) {
  const c = CASES.find(x => x.id === id), R = REGIONS[c.region], free = !!c.free;
  S = { id, region: c.region, step: free ? 'scan' : 'intake', asked: [], decision: null, prep: free ? PREP.map(x => x.k) : [], coil: free ? R.coil[0][0] : '', mark: free ? R.mark[0][0] : '',
    queue: [], sel: null, loc: free, pos: { sag: 0, cor: 0, tra: R.start }, vp: 'sag', side: 'par', tab: tab0(), time: 0, log: [], show: null, hint: mode !== 'exam', done: false, mode: free ? 'practice' : mode, taught: !free && mode === 'teach', began: Date.now() };
  S.queue = c.need.map(k => mk(k, c.preset && c.preset[k])); S.sel = S.queue[0] ? S.queue[0].id : null;
  cache.clear(); for (const k in locCache) delete locCache[k];
}
function mk(k, patch) { const s = reg().seq[k]; return { id: 'q' + uid++, key: k, p: { ...s.p, ...(patch || {}) }, g: { c: [0, 0, 0], ...structuredClone(BASE[s.view]) }, scans: [] }; }
function env() {
  const c = kase(), pad = S.prep.includes('pad'), R = reg();
  return { ...baseEnv(R), coilBad: S.coil !== R.coil[0][0], motion: c.motion * (pad ? .4 : 1), metal: c.metal && !S.prep.includes('metal') ? c.metal : null, lesions: c.lesions, hold: (c.hold || 22) * (pad ? 1 : .6) };
}
function pose() { const o = kase().pose, t = (o.t || [0, 0, 0]).slice(), m = reg().mark.find(x => x[0] === S.mark); t[2] += m ? m[2] : 0; return Sim.makePose({ ...o, t }); }
function limitOf(c) { if (c.limit) return c.limit; const R = REGIONS[c.region]; return Math.round((c.need.reduce((a, k) => a + Sim.calc(R.seq[k].p, baseEnv(R)).time, 0) * 1.2 * (c.limitK || 1) + 15) / 10) * 10; }
function best(id, v) { if (vk !== 'ge') id = vk + ':' + id; try { const o = JSON.parse(localStorage.getItem('mri-best') || '{}'); if (v !== undefined && !(o[id] >= v)) { o[id] = v; localStorage.setItem('mri-best', JSON.stringify(o)); } return o[id]; } catch (e) { return undefined; } }

/* ---------- Load phantoms on demand ---------- */
async function load(id) {
  if (!phantoms[id]) {
    const R = REGIONS[id], [m, r] = await Promise.all([fetch(`ph/${id}.json`).then(r => r.json()), fetch(`ph/${id}.png`)]);
    if (!r.ok) throw new Error(id + ' ' + r.status);
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; const e = $('#load'); if (e) e.textContent = tr`正在载入${R.name}体模，${Math.min(99, Math.round(got / R.size * 100))}%`; }
    const p = await Sim.loadPhantom(await new Blob(parts).arrayBuffer(), m); p.lfov = R.lfov;
    for (const k in phantoms) if (Object.keys(phantoms).length > 2) delete phantoms[k];   // Phones have little memory, so keep only the most recent ones
    phantoms[id] = p;
  }
  return phantoms[id];
}
async function enter(region, state, then) {
  const R = REGIONS[region], tok = loading = {};
  app.innerHTML = `<div class="load"><p id="load" role="status">${tr`正在载入${R.name}体模`}</p><button id="back">${tr('返回部位列表')}</button></div>`; $('#back').onclick = () => home();
  try { const p = await load(region); if (loading !== tok) return; H = p; } catch (e) {
    console.error(e); if (loading !== tok) return;
    $('#load').textContent = tr`${R.name}体模没有载入成功。请检查网络后重试。`; const b = document.createElement('button'); b.className = 'go'; b.textContent = tr('重试'); b.onclick = () => enter(region, state, then); $('.load').append(b); return;
  }
  if (then) { then(); return; } if (state) S = state; else newCase(CASES.find(c => c.region === region).id); scrollTo(0, 0); draw();
}

/* ---------- Home ---------- */
/* Header shared by all pages */
const topBar = p => Site.topBar(p), bindTop = f => Site.bindTop(f);
const home = () => Site.home('mri');                         // The home page is in site.js; leaving the console returns to its MRI section
function reset() { stopExamClock(); if (busy) busy.stop = true; loading = null; S = null; sync(); }
const openRegion = id => { sync(); mode === 'exam' ? examIntro(id) : enter(id); };
/* MRI part of the data sources page */
const srcText = () => `
  <p>${tr('本页仅用于教学，不能用于诊断，也不能指导真实患者的扫描。病例均为虚构，病灶是后加的模拟病灶。扫描时间、信噪比、SAR 和图像对比由简化公式估算，与真实设备不同。界面布局为自行设计。本页为独立制作，与 GE HealthCare、西门子医疗、飞利浦和联影医疗无关。')}</p>
  <p>${tr('四家共用同一套默认扫描条件和成像计算，只换参数名称、单位、选项和操作顺序，因此不能用来比较各家设备的图像质量。默认条件参考公开的 GE 3.0T 扫描方案并取整，属教学用近似值，不是任何一家的出厂方案，也没有经过厂商核对。使用前应由带教老师按本院方案校准。')}</p>
  <p>${tr('除头部外，各部位的体模中，原始影像没有拍到的外侧和上下部分是人工补出来的，那里没有真实解剖结构。')}</p>
  <details><summary>${tr('体模所用的公开影像')}</summary><ul>
  <li>${tr('头部：ICBM 152 Nonlinear Asymmetrical template 2009c（Fonov V, Evans AC, Botteron K, Almli CR, McKinstry RC, Collins DL）。')}</li>
  <li>${tr('腰椎：')}<a href="https://zenodo.org/records/10159290">${tr('SPIDER 腰椎 MRI 数据集')}</a>${tr('，CC BY 4.0，经过重采样和组织分类。')}</li>
  <li>${tr('颈椎、膝、肩、上腹部、盆腔：')}<a href="https://zenodo.org/records/22688334">${tr('TotalSegmentator MRI 数据集')}</a>${tr('，CC BY 4.0，经过重采样、组织分类和外形补全。')}</li>
  <li>${tr('头部血管：')}<a href="https://zenodo.org/records/17100418">${tr('IXI TOF-MRA 影像及血管标注')}</a>${tr('，源自 IXI 数据集，CC BY-SA 3.0，经过重采样和组织分类。')}</li></ul>
  <p lang="en">Copyright (C) 1993-2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University. Permission to use, copy, modify, and distribute this software and its documentation for any purpose and without fee is hereby granted, provided that the above copyright notice appear in all copies. The authors and McGill University make no representations about the suitability of this software for any purpose. It is provided "as is" without express or implied warranty. The authors are not responsible for any data loss, equipment damage, property loss, or injury to subjects or patients resulting from the use or misuse of this software package.</p></details>
  <details><summary>${tr('参数和组织数值的依据')}</summary><p>${tr('扫描参数参考威斯康星大学公开的 GE 方案：')}<a href="https://radiology.wisc.edu/wp-content/uploads/2024/01/MR_Spine.pdf">${tr('脊柱')}</a>${tr('、')}<a href="https://radiology.wisc.edu/wp-content/uploads/2025/06/MR-Cervical-Spine-Adult-SIGNA-Architect.pdf">${tr('颈椎')}</a>${tr('、')}<a href="https://radiology.wisc.edu/wp-content/uploads/2017/12/knee_3T.pdf">${tr('膝关节')}</a>${tr('、')}<a href="https://radiology.wisc.edu/wp-content/uploads/2018/11/3T_Shoulder.pdf">${tr('肩关节')}</a>${tr('。腹部和盆腔参考')} <a href="https://graphics.radnet.com/sites/corporate/files/assets/msk-mri-protocols/3TBODY%2012-01-16-3T.pdf">${tr('RadNet 3T 体部方案')}</a>${tr('，该方案没有写明厂商。')}</p><p>${tr('白质、灰质和肌肉的 T1、T2 取自')} <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3958261/table/t3-sensors-14-02182">${tr('Sensors 2014 表 3')}</a>${tr('。其他组织的数值取文献常见值并取整。')}</p></details>
  <details><summary>${tr('各厂商机型和名称的依据')}</summary>${VKEYS.map(k => `<p><b>${tr`${VENDORS[k].name} ${VENDORS[k].model}：`}</b>${VENDORS[k].why}${VENDORS[k].note}</p>`).join('')}<p>${tr('来源：')}<a href="https://caifuhao.eastmoney.com/news/20260103073524232157900">${tr('2025 年中标统计')}</a>${tr('、')}<a href="https://static.uni-graz.at/fileadmin/_files/_project_sites/_mri-lab/Documents/Siemens_VIDA_default.pdf">${tr('Vida 协议单')}</a>${tr('、')}<a href="https://academy.siemens-healthineers.com/_/en-us/smartsimulator-workbook-basics-scan-ui">${tr('西门子扫描界面培训资料')}</a>${tr('、')}<a href="https://adni-lde.loni.usc.edu/wp-content/uploads/2017/09/ADNI-3-Basic-Philips-R5.pdf">${tr('飞利浦协议单')}</a>${tr('、')}<a href="https://www.120shop.cn/e853601098">${tr('飞利浦中标记录')}</a>${tr('、')}<a href="https://eshare.shanghaitech.edu.cn/sbme/yxyx/!upload/file/20220325141708_33720.pdf">${tr('联影腰椎规范化扫描')}</a>${tr('。')}</p></details>`;

/* ---------- Exam ---------- */
let examTimer = null;
const examLimit = region => (8 + 4 * Math.max(...CASES.filter(c => c.region === region && !c.free).map(c => c.need.length))) * 60;   // Count the longest protocol of the region, so the kind of case drawn is not revealed
const inExam = () => !!S && S.mode === 'exam' && !S.done;
function examIntro(region) {
  const R = REGIONS[region], n = CASES.filter(c => c.region === region && !c.free).length, min = examLimit(region) / 60;
  app.innerHTML = `${topBar('')}<main class="home narrow"><h1>${tr`${R.name}考核`}</h1><p class="lead">${V.name} ${V.model}</p><ul class="rules"><li>${tr`从 ${n} 个病例中随机抽一个，其中有不能扫描的患者。`}</li><li>${tr`限时 ${min} 分钟，按实际时间计算。时间到自动交卷。`}</li><li>${tr('没有目标线、参数说明和操作建议。提交图像判断后不显示对错。')}</li><li>${tr('中途退出会记为未完成。厂商和部位开始后不能更换。')}</li><li>${Store.user ? Store.scope() : Store.remote ? tr('你还没有登录。现在考核，成绩只保存在这台设备上，带教老师看不到。') : tr('成绩只保存在这台设备的浏览器里。')}</li></ul><p class="msg bad" id="emsg" role="status"></p><div class="row"><button class="go" id="begin">${tr('开始考核')}</button>${Store.remote && !Store.user ? `<button data-nav="login">${tr('登录')}</button>` : ''}<button data-nav="home">${tr('返回')}</button></div></main>`;
  bindTop(() => examIntro(region));
  $('#begin').onclick = () => {
    enter(region, null, async () => {
      const cs = CASES.filter(c => c.region === region && !c.free), c = cs[Math.floor(Math.random() * cs.length)]; let id;
      try { id = await Store.begin({ vendor: vk, region, case_id: c.id, limit_s: examLimit(region) }); } catch (e) { examIntro(region); $('#emsg').textContent = tr('没有连上服务器，考核没有开始。请检查网络后重试。'); return; }
      newCase(c.id); S.mode = 'exam'; S.taught = false; S.hint = false; S.limit = examLimit(region); S.attempt = id; S.began = Date.now(); startExamClock(); scrollTo(0, 0); draw();
    });
  };
}
const examLeft = () => Math.max(0, S.limit - (Date.now() - S.began) / 1000);
function startExamClock() { stopExamClock(); examTimer = setInterval(() => { if (!inExam()) { stopExamClock(); return; } clock(); if (examLeft() <= 0) { if (busy) busy.stop = true; busy = null; S.timeout = true; S.done = true; S.step = 'report'; $$('dialog').forEach(d => d.remove()); scrollTo(0, 0); draw(); } }, 1000); }
function stopExamClock() { clearInterval(examTimer); examTimer = null; }
addEventListener('beforeunload', e => { if (inExam()) e.preventDefault(); });
/* Confirm before leaving; run at once if not in an exam */
function leave(go) {
  if (!inExam()) { go(); return; }
  Pages.confirm(tr('退出考核？'), tr('这次考核会记为未完成，不能继续。'), tr('退出考核'), () => { Store.abandon(S.attempt); S.done = true; go(); }, tr('继续考核'));
}

/* ---------- Frame ---------- */
const STEPS = [['intake', '筛查'], ['prep', '摆位'], ['scan', '扫描'], ['report', '评分']];
function open(step) {
  const c = kase(); if (c.free) return step === 'scan'; if (S.done) return step === 'report' || (step === 'scan' && c.ok);
  if (step === 'intake') return true; if (step === 'prep') return S.decision === 'go'; if (step === 'scan') return S.decision === 'go' && !!S.coil && !!S.mark && S.prep.includes('ear'); return false;
}
function draw() {
  const R = reg();
  app.innerHTML = `<div class="shell" data-step="${S.step}"><nav class="rail" aria-label="${tr('检查步骤')}">${STEPS.map(([k, n]) => `<button data-go="${k}" ${S.step === k ? 'aria-current="step"' : ''}>${svg(ICON[k])}<span>${tr(n)}</span></button>`).join('')}</nav>
  <main class="mid-col"><header class="bar-top">${Site.barLeft('mri', inExam())}<select id="vsel" ${inExam() ? 'disabled' : ''} aria-label="${tr('厂商')}">${VKEYS.map(k => `<option value="${k}" ${k === vk ? 'selected' : ''}>${VENDORS[k].name}</option>`).join('')}</select><select id="region" ${inExam() ? 'disabled' : ''} aria-label="${tr('部位')}">${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}" ${k === S.region ? 'selected' : ''}>${r.name}</option>`).join('')}</select><span class="ctitle">${kase().title}</span><span id="clock"></span>${Site.barLang()}</header><div id="center"></div></main>
  <aside class="side" id="side"></aside></div>`;
  gates(); clock();
  Site.bindBar(Platform.MODS.mri, () => busy, draw);
  $('#vsel').onchange = e => { if (busy) { e.target.value = vk; return; } setVendor(e.target.value); S.tab = tab0(); S.queue.forEach(q => { q.saved = false; }); draw(); };   // Parameters keep their meaning; only the display changes with the vendor
  $('#region').onchange = e => { if (busy) busy.stop = true; enter(e.target.value); };
  $$('[data-go]').forEach(b => b.onclick = () => { if (busy) return; S.step = b.dataset.go; scrollTo(0, 0); draw(); });
  if (S.step !== 'scan') sidePanel();
  ({ intake, prep, scan: consoleView, report })[S.step](); Guide.draw();
}
function gates() { $$('[data-go]').forEach(b => b.disabled = !open(b.dataset.go)); }
function clock() { const c = kase(), e = $('#clock'); if (e) e.innerHTML = inExam() ? `<span class="${examLeft() < 120 ? 'bad' : ''}">${tr`考核剩余 ${`<b>${mmss(examLeft())}</b>`}`}</span>` : c.free ? `${tr('累计扫描')} <b>${mmss(S.time)}</b>` : c.ok || !S.done ? `<b>${mmss(S.time)}</b> / ${c.need.length ? mmss(limitOf(c)) : '10:00'}` : ''; }
/* Right side of the screening, setup and score pages: steps when teaching, rules in an exam, otherwise the case list */
function sidePanel() {
  if (S.mode === 'teach' && !S.done) { $('#side').innerHTML = '<div id="guide"></div>'; Guide.draw(); return; }
  if (inExam()) { $('#side').innerHTML = `<h2>${tr('考核中')}</h2><p class="mut">${tr`限时 ${S.limit / 60} 分钟，时间到自动交卷。`}</p><button class="wide" id="quit">${tr('退出考核')}</button>`; $('#quit').onclick = () => leave(home); return; }
  caseList();
}
function modeSeg() { return `<div class="seg main-seg">${['teach', 'practice'].map(k => `<button data-cmode="${k}" aria-pressed="${mode === k}">${tr(MODES[k][0])}</button>`).join('')}</div>`; }
function caseList() {
  if (mode === 'exam') setMode('practice');
  const e = $('#side'); e.innerHTML = `<h2>${tr`${reg().name}病例`}</h2><p class="mut">${tr('换病例会清空当前进度。')}</p>${modeSeg()}<div class="list">${CASES.filter(c => c.region === S.region).map(c => { const b = best(c.id); return `<button class="it" data-case="${c.id}" aria-pressed="${S.id === c.id}"><span>${c.title}<small>${c.who}</small></span>${b !== undefined ? `<span class="num">${tr`${b} 分`}</span>` : ''}</button>`; }).join('')}</div>`;
  $$('[data-cmode]').forEach(b => b.onclick = () => { setMode(b.dataset.cmode); if (S.done || kase().free) { caseList(); $(`[data-cmode=${mode}]`).focus({ preventScroll: true }); return; } S.mode = mode; S.taught = S.taught || mode === 'teach'; S.hint = true; draw(); });
  $$('[data-case]').forEach(b => b.onclick = () => { newCase(b.dataset.case); scrollTo(0, 0); draw(); });
}

/* ---------- Safety screening ---------- */
function intake() {
  const c = kase(), Q = asks(), el = $('#center');
  el.className = 'page'; el.innerHTML = `<h1>${c.title}</h1><p class="lead">${tr`${c.who}。${c.order}`}</p><p class="mut">${c.form}</p><h2>${tr('当面再问一遍')}</h2>
  <div class="ask">${Q.map(a => `<button class="it" data-ask="${a.k}" aria-expanded="${S.asked.includes(a.k)}">${a.q}</button>${S.asked.includes(a.k) ? `<p>${c.a[a.k]}</p>` : ''}`).join('')}</div>
  <h2>${tr('你的决定')}</h2><div class="row"><button class="go" id="go">${tr('可以进入扫描间')}</button><button id="hold">${tr('先不进入，继续核实')}</button></div><p class="msg bad" id="imsg" role="status"></p>`;
  $$('[data-ask]').forEach(b => b.onclick = () => { if (!S.asked.includes(b.dataset.ask)) S.asked.push(b.dataset.ask); intake(); Guide.draw(); $(`[data-ask=${b.dataset.ask}]`).focus({ preventScroll: true }); });
  $('#go').onclick = () => { if (S.mode === 'teach' && !c.ok) { $('#imsg').textContent = Guide.allAsked() ? c.why : tr('先把每一项都问完，再做决定。'); return; } if (S.mode === 'teach' && !Guide.allAsked()) { $('#imsg').textContent = tr('先把每一项都问完，再做决定。'); return; }
    S.decision = 'go'; if (!c.ok) { S.done = true; S.step = 'report'; } else S.step = 'prep'; scrollTo(0, 0); draw(); };
  $('#hold').onclick = () => {
    if (c.ok && inExam()) { S.falseHold = true; $('#imsg').textContent = tr('MR 安全负责人已经核实：这位患者可以扫描。请继续。'); return; }
    if (c.ok) { const n = Q.filter(a => !S.asked.includes(a.k)).length; $('#imsg').textContent = n ? tr`还有 ${n} 项没有询问，请先问完。` : tr('各项都已核对，没有发现禁止扫描的情况，可以继续。'); return; }
    S.decision = 'hold'; S.done = true; S.step = 'report'; scrollTo(0, 0); draw();
  };
}

/* ---------- Patient setup ---------- */
const HASH = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const mix = (a, seed) => a.map((x, i) => [x, HASH(seed + i)]).sort((p, q) => p[1] - q[1]).map(x => x[0]);
function prep() {
  const R = reg(), pick = (k, arr) => `<div class="seg">${mix(arr, S.id + k).map(([v, t]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join('')}</div>`, el = $('#center');
  el.className = 'page'; el.innerHTML = `<h1>${tr('摆位准备')}</h1><p class="lead">${tr`${kase().who}。${R.pos}。`}</p><h2>${tr('接收线圈')}</h2>${pick('coil', R.coil)}<h2>${tr('定位灯中心')}</h2>${pick('mark', R.mark)}
  <h2>${tr('进磁体前完成的事项')}</h2>${PREP.map(prepText).map(x => `<label class="chk"><input type="checkbox" id="prep-${x.k}" ${S.prep.includes(x.k) ? 'checked' : ''}><span>${x.t}<small>${x.why}</small></span></label>`).join('')}
  <div class="row end"><button class="go" id="toscan">${tr('送入磁体')}</button></div><p class="msg bad" id="pmsg" role="status"></p>`;
  const reset = () => { S.loc = false; for (const k in locCache) delete locCache[k]; gates(); };
  $$('[data-set]').forEach(b => b.onclick = () => { S[b.dataset.set] = b.dataset.v; reset(); $$(`[data-set=${b.dataset.set}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); Guide.draw(); });
  PREP.forEach(x => $('#prep-' + x.k).onchange = e => { S.prep = S.prep.filter(k => k !== x.k); if (e.target.checked) S.prep.push(x.k); reset(); Guide.draw(); });
  $('#toscan').onclick = () => {
    const m = !S.coil ? tr('请选择接收线圈。') : !S.mark ? tr('请选择定位灯中心。') : !S.prep.includes('ear') ? tr('患者还没有听力保护，不能开始扫描。') : '';
    if (m) { $('#pmsg').textContent = m; return; } if (S.mode === 'teach' && !Guide.prepDone()) { $('#pmsg').textContent = tr('还有准备没有做完，请看右侧的提示。'); return; } S.step = 'scan'; scrollTo(0, 0); draw();
  };
}

/* ---------- Scan console ---------- */
function consoleView() {
  const R = reg(), el = $('#center'); el.className = 'stage';
  el.innerHTML = `<div class="seg vpick">${[...VIEWS.map(v => [v, VN[v]]), ['res', tr('图像')]].map(([k, n]) => `<button data-vp="${k}">${n}</button>`).join('')}</div>
  <div class="fit"><div class="views" id="views">${VIEWS.map(v => `<div class="vp" data-v="${v}"><canvas width="${N}" height="${N}"></canvas><canvas class="topc" role="img" aria-label="${tr`${VN[v]}定位像，拖动黄线移动，拖动两端圆点旋转`}"></canvas><div class="tag">${tr`${VN[v]}定位像`}</div><div class="foot"><button data-rot="-1" aria-label="${tr`${VN[v]}像上逆时针转 1 度`}">↺</button><button data-rot="1" aria-label="${tr`${VN[v]}像上顺时针转 1 度`}">↻</button><input type="range" id="pos-${v}" min="${-R.slider}" max="${R.slider}" value="${S.pos[v]}" aria-label="${tr`${VN[v]}定位像位置`}"></div></div>`).join('')}
  <div class="vp" id="res" data-v="res"><canvas id="img" width="${N}" height="${N}"></canvas><div class="over" id="rmid"></div><div class="tag" id="rtag"></div><span class="or l" id="ol"></span><span class="or r" id="or"></span><div class="foot" id="rfoot"></div></div></div></div>
  <div class="dock">${S.mode === 'practice' ? `<button id="hint" aria-pressed="${S.hint}">${tr('提示')}</button>` : ''}<button id="copy"><span class="x">${tr('复制定位')}</span><span class="o">${tr('复制')}</span></button><button id="def"><span class="x">${tr('恢复默认')}</span><span class="o">${tr('默认')}</span></button><span class="div"></span>${V.save ? `<button id="saverx">${V.save}</button>` : ''}<button class="go" id="run"></button></div>`;
  const vp = k => { S.vp = k; $('#views').dataset.vp = k; $$('[data-vp]', el).forEach(b => b.tagName === 'BUTTON' && b.setAttribute('aria-pressed', b.dataset.vp === k)); if (k !== 'res') drawViews(true); };
  $$('button[data-vp]', el).forEach(b => b.onclick = () => vp(b.dataset.vp)); consoleView.vp = vp; vp(S.vp);
  VIEWS.forEach(bindView); $('#res').onwheel = e => { const i = $('#sl'); if (!i || !S.show) return; e.preventDefault(); i.value = +i.value + Math.sign(e.deltaY); i.dispatchEvent(new Event('input')); };
  if ($('#hint')) $('#hint').onclick = e => { S.hint = !S.hint; e.currentTarget.setAttribute('aria-pressed', S.hint); side(); drawViews(true); };
  $('#copy').onclick = e => {
    const q = cur(), v = seqOf(q).view, to = S.queue.filter(o => o !== q && seqOf(o).view === v && o.p.type !== 'TOF' && q.p.type !== 'TOF');
    to.forEach(o => { o.saved = false; o.g = structuredClone(q.g); if (o.p.type !== 'LAVA' && q.p.type !== 'LAVA') for (const k of ['nsl', 'thk', 'gap']) o.p[k] = q.p[k]; });
    note(to.length ? tr`已把位置和层数复制到 ${to.map(o => sname(o.key)).join(tr('、'))}。` : tr`没有其他${VN[v]}序列可以复制。`); times();
  };
  $('#def').onclick = () => { const q = cur(); q.p = { ...seqOf(q).p }; q.saved = false; side(); drawViews(true); note(tr('已恢复本序列的默认参数，定位不变。')); };
  if (V.save) $('#saverx').onclick = () => { cur().saved = true; readout(); Guide.draw(); }; $('#run').onclick = runScan;
  side(); drawViews(); result();
  if (!S.loc) { const v = $('#views'), d = document.createElement('div'); d.className = 'cover'; d.innerHTML = `<p>${tr('先扫描三平面定位像')}</p><button class="go" id="loc">${tr`${V.loc}（15 秒）`}</button>`; v.append(d); $('#loc').onclick = () => { S.loc = true; S.time += 15; clock(); d.remove(); drawViews(); readout(); Guide.draw(); }; }
}
const note = t => { const e = $('#rx'); if (e) e.textContent = t; };
const meta = q => q.scans.length ? tr`已扫描 ${q.scans.length} 次` : mmss(Sim.calc(q.p, env()).time);
function times() { S.queue.forEach(q => { const s = $(`[data-q="${q.id}"] .num`); if (s) s.textContent = meta(q); }); }
function select(id) { S.sel = id; const q = cur(); S.show = q.scans.length ? { q: q.id, n: q.scans.length - 1 } : null; S.side = S.show && !kase().free && !q.scans[S.show.n].qc ? 'qc' : 'par'; side(); drawViews(); result(); }

/* Right panel: sequence list, parameters or image review */
function side() {
  const c = kase(), R = reg(), q = cur(), el = $('#side'), top = el.scrollTop;
  el.innerHTML = `${S.mode === 'teach' ? '<div id="guide"></div>' : ''}<div class="list">${S.queue.map(x => `<button class="it" data-q="${x.id}" aria-pressed="${x.id === S.sel}"><span>${sname(x.key)}</span><span class="num">${meta(x)}</span></button>`).join('')}</div>
  <div class="row two-up"><select id="addseq" aria-label="${tr('添加序列')}"><option value="">${tr('添加序列')}</option>${Object.keys(R.seq).map(k => `<option value="${k}">${sname(k)}</option>`).join('')}</select>${c.free ? `<button id="other">${tr('换病例')}</button>` : `<button id="finish">${tr('结束并评分')}</button>`}</div>
  ${S.hint && S.mode === 'practice' ? `<p class="tip">${L(c.tip)}</p>` : ''}
  <div class="seg main-seg"><button data-side="par" aria-pressed="${S.side === 'par'}">${tr('参数')}</button><button data-side="qc" aria-pressed="${S.side === 'qc'}">${tr('图像判断')}</button></div><div id="body"></div>`;
  $$('[data-q]', el).forEach(b => b.onclick = () => { if (!busy) select(b.dataset.q); });
  $$('[data-side]', el).forEach(b => b.onclick = () => { S.side = b.dataset.side; side(); });
  $('#addseq').onchange = ev => { if (!ev.target.value || busy) return; const n = mk(ev.target.value), o = S.queue.find(x => seqOf(x).view === seqOf(n).view); if (o) n.g = structuredClone(o.g); S.queue.push(n); select(n.id); };
  if ($('#other')) $('#other').onclick = () => { if (busy) return; caseList(); };
  if ($('#finish')) $('#finish').onclick = () => {
    if (busy) return; const miss = c.need.filter(k => !S.queue.some(x => x.key === k && x.scans.length));
    if (miss.length && !S.sureEnd) { S.sureEnd = true; $('#finish').textContent = tr('仍要结束'); $('#body').insertAdjacentHTML('afterbegin', `<p class="msg bad" role="status">${tr`还没有扫描：${miss.map(k => sname(k)).join(tr('、'))}。`}</p>`); return; }
    S.done = true; S.step = 'report'; scrollTo(0, 0); draw();
  };
  if (S.side === 'par') panel(q); else qcView(); el.scrollTop = top; readout(); Guide.draw();
}
function panel(q) {
  const el = $('#body'), R = reg(), p = q.p, def = seqOf(q).p, sel = (x, o) => `<select id="p-${x.k}">${o.map(([v, n]) => `<option value="${v}" ${String(x.get(p)) === String(v) ? 'selected' : ''}>${tr(n)}</option>`).join('')}</select>`;
  const list = V.tabs[S.tab].filter(x => (!x.only || x.only.includes(p.type)) && (!x.resp || R.resp));
  el.innerHTML = `<div class="read" id="read"></div><div id="msgs"></div><p class="mut msg" id="rx" role="status"></p>${V.approx ? `<p class="msg approx">${V.approx}</p>` : ''}
  <div class="seg tabs">${Object.keys(V.tabs).map(t => `<button data-tab="${t}" aria-pressed="${t === S.tab}">${tr(t)}</button>`).join('')}</div>
  ${S.tab === tab0() ? `<div class="par"><label for="ori">${tr('扫描方位')}</label><select id="ori"><option value="">${tr('保持当前')}</option>${['tra', 'sag', 'cor'].map(v => `<option value="${v}">${tr`重设为${VN[v]}`}</option>`).join('')}</select></div>` : ''}
  ${list.map(x => `<div class="par ${x.get(p) !== x.get(def) ? 'chg' : ''}"><label for="p-${x.k}">${x.lab ? x.lab(p, q.g) : x.label} <span class="u">${x.unit}</span></label>${x.opts ? sel(x, x.opts(p, q.g)) : `<input id="p-${x.k}" type="number" inputmode="decimal" min="${x.min}" max="${x.max}" step="${x.step}" value="${x.get(p)}">`}${S.hint ? `<small>${x.tip}</small>` : ''}</div>`).join('')}`;
  $$('[data-tab]', el).forEach(b => b.onclick = () => { S.tab = b.dataset.tab; panel(q); readout(); Guide.draw(); $(`[data-tab="${S.tab}"]`).focus({ preventScroll: true }); });
  list.forEach(x => {
    const i = $('#p-' + x.k);
    i.oninput = i.onchange = ev => {
      if (busy) return; let v = x.opts && !x.num ? i.value : +i.value;
      if (x.step && (i.value === '' || !isFinite(v))) { if (ev.type === 'change') i.value = x.get(p); return; }
      if (x.step) { const w = Math.min(x.max, Math.max(x.min, v)); if (w !== v && ev.type === 'input') return; v = x.int ? Math.round(w) : w; if (ev.type === 'change') i.value = v; }
      if (x.get(p) !== v) { x.set(p, v); q.saved = false; } if (ev.type === 'change') {
        if (x.k === 'pdir') { panel(q); $('#p-pdir').focus({ preventScroll: true }); }
        else list.forEach(o => { const e = $('#p-' + o.k); if (e) { e.value = o.get(p); e.closest('.par').classList.toggle('chg', o.get(p) !== o.get(def)); } });   // After one parameter changes, refresh the parameters it affects
      } else i.closest('.par').classList.toggle('chg', x.get(p) !== x.get(def));
      readout(); drawViews(true); times(); Guide.draw();
    };
  });
  if ($('#ori')) $('#ori').onchange = e => { if (!e.target.value || busy) return; q.g = { c: q.g.c, ...structuredClone(BASE[e.target.value]) }; q.saved = false; panel(q); readout(); drawViews(true); Guide.draw(); };
}
function readout() {
  const q = cur(), c = Sim.calc(q.p, env()), d = Sim.calc(seqOf(q).p, env()), rd = $('#read');
  if (rd) {
    const last = q.p.resp === 'bh' && reg().resp ? [tr('单次屏气'), Math.round(c.hold) + tr(' 秒')] : q.p.type === 'TOF' ? [tr('总层数'), c.n] : [V.read.pass, c.passes];
    rd.innerHTML = `<div class="big">${V.read.time}<b>${mmss(c.time)}</b></div><div class="big">${V.read.snr}<b>${V.read.rel ? (c.snr / d.snr).toFixed(2) : Math.round(c.snr / d.snr * 100) + '%'}</b></div>` + [[V.read.vox, `${c.dr.toFixed(2)}×${c.dp.toFixed(2)}`], [`${reg().r.sarName || tr('头部')} ${V.read.sar}`, c.sar.toFixed(1) + ' W/kg'], [tr('脂肪错位'), c.shiftPx.toFixed(1) + tr(' 像素')], last].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join('');
    $('#msgs').innerHTML = [...c.errors.map(t => `<p class="msg bad">${L(t)}</p>`), ...c.warn.map(t => `<p class="msg mut">${L(t)}</p>`)].join('');
    note(!S.loc ? tr('先扫描定位像。') : !V.save ? tr`放好层面、设好参数后，点“${V.run}”。` : q.saved ? tr`处方已保存，可以点 ${V.run}。` : tr`放好层面、设好参数后，先点 ${V.save}，再点 ${V.run}。`);
  }
  const r = $('#run'); if (r && !busy) { r.textContent = `${V.run} ${mmss(c.time)}`; r.disabled = !!c.errors.length || !S.loc || (!!V.save && !q.saved); if (V.save) $('#saverx').disabled = !!c.errors.length || !S.loc || !!q.saved; }
}

/* Localizers and slice boxes */
function loc(v) { const k = v + S.pos[v]; return locCache[k] || (locCache[k] = Sim.localizer(H, v, S.pos[v], pose(), env())); }
function drawViews(only) {
  if (!S || !S.loc) return;
  VIEWS.forEach(v => { const [bg, top] = $$(`.vp[data-v=${v}] canvas`); if (!bg) return; if (!only) paint(bg, loc(v), 0, 1.02); overlay(v, top); });
}
function geo(v) { const F = reg().lfov, b = BASE[v], pos = S.pos[v], ax = v === 'cor' ? scale(b.n, -1) : b.n; return { b, pos, ax, F, to: p => [dot(p, b.u) / F + .5, dot(p, b.v) / F + .5] }; }
function cut(cn, g, hu, hv, G) {            // Line where a slice rectangle crosses the localizer plane
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add(add(cn, g.u, a * hu), g.v, b * hv)), out = [];
  for (let i = 0; i < 4; i++) { const a = cs[i], b = cs[(i + 1) % 4], da = dot(a, G.b.n) - G.pos, db = dot(b, G.b.n) - G.pos; if (da * db < 0) out.push(G.to(add(a, add(b, a, -1), da / (da - db)))); }
  return out.length === 2 ? out : null;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function target(q) { const P = pose(), t = seqOf(q).tgt, T = v => add(Sim.toScan(P, v), P.t, -1); return { c: Sim.toScan(P, H.ctr[seqOf(q).cov]), n: T(t.n), u: T(t.u) }; }
function overlay(v, cv) {
  const q = cur(), w = cv.clientWidth, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !q) return; cv.width = cv.height = w * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); const G = geo(v), g = q.g, p = q.p, F = Sim.frame(p, g), Y = '#ffd84a'; cv._h = [];
  const line = (a, b, c, l) => { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); x.moveTo(a[0] * w, a[1] * w); x.lineTo(b[0] * w, b[1] * w); x.stroke(); };
  const knob = e => { x.fillStyle = Y; x.beginPath(); x.arc(e[0] * w, e[1] * w, 6, 0, 7); x.fill(); cv._h.push(e); };
  if (S.hint) {                              // Target direction, through the center of the target range
    const t = target(q); let d = cross(t.n, G.b.n), l = Math.hypot(...d); if (l < .5) { d = t.u; l = 1; }
    const k = G.F * .36 / l; x.setLineDash([6, 6]); line(G.to(add(t.c, d, -k)), G.to(add(t.c, d, k)), '#6fe0d8', 1.5); x.setLineDash([]);
  }
  if (Math.abs(dot(g.n, G.b.n)) < .87) {
    const n = Sim.count(p), sl = i => cut(add(Sim.sliceCenter(p, g, i), G.b.n, 1e-4), g, F.fu / 2, F.fv / 2, G), step = Math.ceil(n / 32);
    for (let i = 0; i < n; i++) { const e = i === 0 || i === n - 1; if (!e && i % step) continue; const l = sl(i); if (l) line(l[0], l[1], e ? Y : 'rgba(255,216,74,.42)', e ? 1.8 : 1); }
    const m = cut(add(g.c, g.n, .01), g, F.fu / 2, F.fv / 2, G); if (m) { line(m[0], m[1], Y, 2.2); m.forEach(knob); }
  } else {
    const box = (hu, hv, d) => { x.setLineDash(d); const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => G.to(add(add(g.c, g.u, a * hu), g.v, b * hv))); c.forEach((a, i) => line(a, c[(i + 1) % 4], Y, d.length ? 1 : 2)); x.setLineDash([]); return c; };
    const c = box(F.fu / 2, F.fv / 2, []); if (p.os) { const k = 1 + p.os / 100; box(F.fu / 2 * (p.pdir === 'u' ? k : 1), F.fv / 2 * (p.pdir === 'v' ? k : 1), [4, 4]); }
    c.forEach(knob);
    const a = G.to(add(g.c, F.pd, -G.F * .1)), b = G.to(add(g.c, F.pd, G.F * .1)), t = Math.atan2(b[1] - a[1], b[0] - a[0]); line(a, b, Y, 2);
    [[a, Math.PI], [b, 0]].forEach(([e, o]) => { for (const s of [2.6, -2.6]) line(e, [e[0] + Math.cos(t + o + s) * 9 / w, e[1] + Math.sin(t + o + s) * 9 / w], Y, 2); });
    x.fillStyle = Y; x.font = '600 14px system-ui,sans-serif'; x.strokeStyle = '#000'; x.lineWidth = 4; x.strokeText(tr('相位'), b[0] * w + 8, b[1] * w - 6); x.fillText(tr('相位'), b[0] * w + 8, b[1] * w - 6);
  }
}
function dirty() { const q = cur(); if (q.saved) { q.saved = false; readout(); } Guide.soon(); }
function rotate(q, G, deg) { for (const k of ['u', 'v', 'n']) q.g[k] = Sim.rotAbout(G.ax, deg, q.g[k]); }
function bindView(v) {
  const vp = $(`.vp[data-v=${v}]`), cv = $('.topc', vp); let d = null;
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width]; };
  cv.onpointerdown = e => { if (!S.loc || busy) return; const [x, y, w] = at(e), G = geo(v), c = G.to(cur().g.c), h = (cv._h || []).some(p => Math.hypot(p[0] - x, p[1] - y) * w < 20); d = { h, x, y, a: Math.atan2(y - c[1], x - c[0]) }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} };
  cv.onpointermove = e => {
    if (!d) return; const [x, y] = at(e), G = geo(v), q = cur();
    if (d.h) { const c = G.to(q.g.c), a = Math.atan2(y - c[1], x - c[0]); let t = (a - d.a) * 180 / Math.PI; t = ((t + 540) % 360) - 180; rotate(q, G, t); d.a = a; }
    else q.g.c = add(add(q.g.c, G.b.u, (x - d.x) * G.F), G.b.v, (y - d.y) * G.F);
    d.x = x; d.y = y; drawViews(true); dirty();
  };
  cv.onpointerup = cv.onpointercancel = () => { d = null; };
  $$('[data-rot]', vp).forEach(b => b.onclick = () => { if (busy || !S.loc) return; rotate(cur(), geo(v), +b.dataset.rot); drawViews(true); dirty(); });
  $('#pos-' + v).oninput = e => { S.pos[v] = +e.target.value; if (!S.loc) return; paint($('canvas', vp), loc(v), 0, 1.02); overlay(v, cv); };
}
addEventListener('resize', () => { if (S && S.step === 'scan') drawViews(true); });

/* Image display */
function paint(cv, a, lo, hi, fu = 1, fv = 1, h = N) {
  const t = document.createElement('canvas'); t.width = N; t.height = h; const x = t.getContext('2d'), d = x.createImageData(N, h), k = 255 / (hi - lo);
  for (let i = 0; i < a.length; i++) { const v = (a[i] - lo) * k; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); cv.width = cv.height = 640; const y = cv.getContext('2d'); y.fillStyle = '#000'; y.fillRect(0, 0, 640, 640); y.imageSmoothingQuality = 'high';
  const m = Math.max(fu, fv), w = 640 * fu / m, hh = 640 * fv / m; y.drawImage(t, (640 - w) / 2, (640 - hh) / 2, w, hh);
}
function memo(k, f) { let a = cache.get(k); if (!a) { a = f(); cache.set(k, a); if (cache.size > 420) cache.delete(cache.keys().next().value); } return a; }
const slice = (sc, i, map) => memo(`${sc.id}/${map}/${i}`, () => Sim.scan(H, sc.p, sc.g, i, sc.pose, sc.env, sc.seed, map));
/* Maximum intensity projection of the 3D TOF, scalp removed, intracranial range only */
function mip(sc, ax) {
  return memo(`${sc.id}/mip/${ax}`, () => {
    const n = Sim.count(sc.p), F = Sim.frame(sc.p, sc.g), h = ax === 'a' ? N : n, out = new Float32Array(N * h), up = sc.g.n[2] >= 0;
    for (let i = 0; i < n; i++) {
      const a = slice(sc, i, 'img'), o = Sim.toHead(sc.pose, add(add(Sim.sliceCenter(sc.p, sc.g, i), sc.g.u, -F.fu / 2), sc.g.v, -F.fv / 2)), du = Sim.toHead({ ...sc.pose, t: [0, 0, 0] }, scale(sc.g.u, F.fu / N)), dv = Sim.toHead({ ...sc.pose, t: [0, 0, 0] }, scale(sc.g.v, F.fv / N)), row = (up ? n - 1 - i : i) * N;
      for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
        const x = o[0] + du[0] * k + dv[0] * j, y = o[1] + du[1] * k + dv[1] * j; if ((x / 60) ** 2 + ((y + 4) / 72) ** 2 > 1) continue;
        const q = ax === 'a' ? j * N + k : row + (ax === 'c' ? k : j), v = a[j * N + k]; if (v > out[q]) out[q] = v;
      }
    }
    return out;
  });
}
function windowOf(sc, map) {
  const s = Sim.calc(sc.p, sc.env).S, p = sc.p; if (map === 'adc') return 3;
  if (sc.region !== 'head') return memo(`${sc.id}/win/${map}`, () => { const a = map[0] === 'm' ? mip(sc, 'a') : slice(sc, Math.floor(Sim.count(p) / 2), map), b = Float32Array.from(a).sort(); return Math.max(1e-4, b[Math.floor(b.length * (map[0] === 'm' ? .995 : p.type === 'DWI' ? .997 : .992))] * 1.12); });
  if (map === 'b0') return .75; if (p.type === 'DWI') return s.gm * 2.6; if (p.type === 'FLAIR') return Math.max(s.gm * 1.8, Math.min(s.csf, s.gm * 3)); if (p.type === 'GRE') return Math.max(s.gm, s.csf) * 1.25; return p.key === 't1' ? Math.max(s.wm, s.gm, s.csf) * 1.6 : Math.max(s.csf * .85, s.gm * 1.6);
}
const MAPS = { DWI: { dwi: 'DWI', b0: 'b=0', adc: 'ADC' }, TOF: { img: '原始', ma: 'MIP 轴', mc: 'MIP 冠', ms: 'MIP 矢' } };
function shown() { if (!S.show) return null; const q = S.queue.find(x => x.id === S.show.q); return q && q.scans[S.show.n] ? { q, sc: q.scans[S.show.n] } : null; }
function result() {
  const r = shown(), mid = $('#rmid'), foot = $('#rfoot'); if (!mid || busy) return;
  if (!r) { mid.innerHTML = `<p>${tr('扫描后的图像显示在这里')}</p>`; foot.innerHTML = ''; $('#rtag').textContent = tr('图像'); $('#ol').textContent = $('#or').textContent = ''; const c = $('#img'); c.width = c.height = 1; return; }
  const { q, sc } = r, n = Sim.count(sc.p), maps = MAPS[sc.p.type]; mid.innerHTML = '';
  S.show.map = S.show.map || (sc.p.type === 'DWI' ? 'dwi' : 'img'); S.show.i = S.show.i ?? Math.floor(n / 2); S.show.w = S.show.w || 1;
  foot.innerHTML = `${maps ? `<select id="map" aria-label="${tr('图像类型')}">${Object.entries(maps).map(([k, n]) => `<option value="${k}" ${S.show.map === k ? 'selected' : ''}>${tr(n)}</option>`).join('')}</select>` : ''}<button id="dim" aria-label="${tr('调暗')}">−</button><button id="lit" aria-label="${tr('调亮')}">+</button><input type="range" id="sl" min="0" max="${n - 1}" value="${S.show.i}" aria-label="${tr('翻层')}">`;
  const show = () => {
    const i = S.show.i, m = S.show.map, F = Sim.frame(sc.p, sc.g), hi = windowOf(sc, m) / S.show.w, isM = m[0] === 'm';
    const lo = isM ? hi * .3 : 0;               // Darken the MIP background so that vessels stand out
    if (isM && m !== 'ma') paint($('#img'), mip(sc, m[1]), lo, hi, m === 'mc' ? F.fu : F.fv, n * sc.p.thk, n); else paint($('#img'), isM ? mip(sc, 'a') : slice(sc, i, m), lo, hi, F.fu, F.fv);
    $('#sl').style.visibility = isM ? 'hidden' : '';
    $('#rtag').innerHTML = `${sname(q.key)}${m !== 'img' && m !== 'dwi' ? tr('，') + tr(maps[m]) : ''}<br>${tr`第 ${S.show.n + 1} 次${isM ? '' : tr`，${i + 1} / ${n} 层`}`}`;
    const u = m === 'ms' ? sc.g.v : sc.g.u, k = [0, 1, 2].reduce((a, b) => Math.abs(u[b]) > Math.abs(u[a]) ? b : a), L = [[tr('左'), tr('右')], [tr('后'), tr('前')], [tr('下'), tr('上')]][k]; $('#ol').textContent = L[u[k] < 0 ? 1 : 0]; $('#or').textContent = L[u[k] < 0 ? 0 : 1];
  };
  $('#sl').oninput = e => { S.show.i = +e.target.value; show(); };
  $('#lit').onclick = () => { S.show.w = Math.min(4, S.show.w * 1.2); show(); }; $('#dim').onclick = () => { S.show.w = Math.max(.3, S.show.w / 1.2); show(); };
  if ($('#map')) $('#map').onchange = e => { S.show.map = e.target.value; show(); };
  show();
}

/* Image review */
function truth(sc) {
  const s = reg().seq[sc.p.key], a = Sim.assess(H, sc.p, sc.g, sc.pose, sc.env, s.tgt, s.cov, s.ok), f = [], ep = sc.p.type === 'DWI';
  if (a.motion) f.push('motion'); if (a.fold > .02) f.push('fold'); if (sc.env.metal) f.push('metal'); if (a.snr < 5) f.push('noise'); if (a.cover < .95) f.push('cover');
  if (a.tilt > 5 || a.spin > 5) f.push('tilt'); if (!a.contrast) f.push('contrast'); if (Math.max(...a.vox) > (ep ? Math.max(2.6, reg().vox * 1.8) : reg().vox)) f.push('blur');
  return { a, f };
}
function qcView() {
  const el = $('#body'), r = shown();
  if (!r) { el.innerHTML = `<p class="mut">${tr('这条序列还没有图像。扫描完成后，在这里判断图像质量。')}</p>`; return; }
  const { sc } = r;
  if (sc.qc && inExam()) { el.innerHTML = `<p>${tr`已提交判断：${sc.qc.map(fname).join(tr('、'))}`}</p><p class="mut">${tr('交卷后显示对错。认为需要改进时，可以改参数重新扫描。')}</p>`; return; }
  if (kase().free || sc.qc) {
    const t = truth(sc);
    el.innerHTML = `<h3>${t.f.length ? tr`问题：${t.f.map(fname).join(tr('、'))}` : tr('没有明显问题')}</h3>${sc.qc ? `<p class="mut">${tr`你的判断：${sc.qc.map(fname).join(tr('、'))}`}</p>` : ''}${t.f.map(k => `<p><b>${fname(k)}</b><br>${fix(k)}</p>`).join('')}`; return;
  }
  const sel = new Set();
  el.innerHTML = `<p>${tr('先翻完全部层面，再选出这组图像的问题，可以多选。')}</p><div class="flaws">${FLAWS.map(([k]) => `<button data-f="${k}" aria-pressed="false">${fname(k)}</button>`).join('')}</div><button class="go wide" id="judge" disabled>${tr('提交判断')}</button>`;
  $$('[data-f]', el).forEach(b => b.onclick = () => { const k = b.dataset.f; if (sel.has(k)) sel.delete(k); else { if (k === 'none') sel.clear(); else sel.delete('none'); sel.add(k); } $$('[data-f]', el).forEach(x => x.setAttribute('aria-pressed', sel.has(x.dataset.f))); $('#judge').disabled = !sel.size; });
  $('#judge').onclick = () => { sc.qc = [...sel]; qcView(); Guide.draw(); };
}

/* Run a scan: playback is time-compressed and images are computed slice by slice */
async function runScan() {
  if (busy) { busy.stop = true; return; }
  const q = cur(), st = S, e = env(), c = Sim.calc(q.p, e); if (c.errors.length || (V.save && !q.saved)) return;
  const job = busy = { stop: false }, sc = { id: 's' + uid++, region: S.region, p: { ...q.p }, g: structuredClone(q.g), env: structuredClone(e), pose: pose(), seed: Math.floor(Math.random() * 1e6) + 1 };
  const maps = q.p.type === 'DWI' ? ['b0', 'dwi'] : ['img'], ns = Sim.count(q.p), n = ns * maps.length, t0 = performance.now(), F = Sim.frame(sc.p, sc.g), min = Math.min(6000, 1200 + c.time * 12);
  consoleView.vp('res'); $('#views').classList.add('live'); $('#run').textContent = tr('停止扫描'); if (V.save) $('#saverx').disabled = true; $('#rfoot').innerHTML = ''; $('#ol').textContent = $('#or').textContent = '';
  $('#rmid').innerHTML = '<div class="bar"><i id="bar"></i></div>'; $('#rtag').textContent = tr`${sname(q.key)} 扫描中`; await new Promise(r => setTimeout(r, 30));
  for (let i = 0; i < n && !job.stop; i++) {
    const map = maps[Math.floor(i / ns)], a = slice(sc, i % ns, map);
    if (!$('#bar')) { job.stop = true; break; }
    if (n < 60 || i % 3 === 0) paint($('#img'), a, 0, windowOf(sc, map), F.fu, F.fv); $('#bar').style.width = (i + 1) / n * 100 + '%'; $('#rtag').textContent = tr`${sname(q.key)} 扫描中，剩余 ${mmss(c.time * (1 - (i + 1) / n))}`;
    await new Promise(r => setTimeout(r, Math.max(0, min * (i + 1) / n - (performance.now() - t0))));
  }
  busy = null; if (S !== st) return;
  if (!job.stop) { S.time += c.time; q.scans.push(sc); S.log.push(q.key); S.show = { q: q.id, n: q.scans.length - 1 }; S.side = 'qc'; if (sc.p.type === 'TOF') S.show.map = 'mc'; }
  clock(); if (S.step === 'scan' && $('#rmid')) { $('#views').classList.remove('live'); side(); result(); }
}

/* ---------- Scoring ---------- */
const ramp = (x, good, zero) => Math.max(0, Math.min(1, (x - zero) / (good - zero)));
/* Points per item and frequent mistakes. Mistakes are stored as codes; records.js shows them in the current language. */
const ITEM = { decide: '暂停检查的决定', screen: '安全筛查', setup: '摆位准备', geo: '定位', image: '图像质量', judge: '图像判断', time: '时间与顺序' };
function grade() {
  const c = kase(), R = reg(), Q = asks(), out = [], errors = [], it = (k, max, got, notes) => out.push({ k, n: tr(ITEM[k]), max, got: Math.round(got), notes }), err = e => { if (!errors.includes(e)) errors.push(e); };
  const miss = Q.filter(a => !S.asked.includes(a.k)), full = 1 - miss.length / Q.length, mt = miss.length ? [tr`没有问到：${miss.map(a => a.q).join(' ')}`] : [tr('各项都已当面核对。')];
  miss.forEach(a => err('ask:' + a.k)); if (S.timeout) err('timeout');
  if (!c.ok) {
    const h = S.decision === 'hold'; if (!h && S.decision) err('unsafe'); it('decide', 70, h ? 70 : 0, [h ? tr('决定正确。') : S.decision ? tr('不应让患者进入扫描间，模拟在此中止。') : tr('没有做出决定。'), c.why]);
    it('screen', 30, 30 * full, mt); return { items: out, errors };
  }
  if (S.falseHold) { err('hold'); mt.push(tr('这位患者可以扫描，却先被停下。')); }
  it('screen', 20, Math.max(0, 20 * full - (S.falseHold ? 6 : 0)), mt);
  const pm = PREP.filter(x => !S.prep.includes(x.k)).map(prepText), badC = S.coil !== R.coil[0][0], badM = S.mark !== R.mark[0][0], pn = pm.map(x => tr`漏做：${x.t}。${x.why}`), began = !!(S.coil || S.mark || S.prep.length);
  pm.forEach(x => err('prep:' + x.k)); if (badC) err('coil'); if (badM) err('mark');
  if (badC) pn.push(tr`应使用${R.coil[0][1]}，现在的线圈噪声大得多。`); if (badM) pn.push(tr`定位灯应对准${R.mark[0][1]}，让扫描部位位于磁体中心。`);
  it('setup', 15, began ? Math.max(0, 15 - pm.length * 1.5 - (badC ? 4 : 0) - (badM ? 2 : 0)) : 0, pn.length ? pn : [tr('准备完整。')]);
  let ge = 0, img = 0, qc = 0, nq = 0; const gn = [], im = [];
  c.need.forEach(k => {
    const all = S.queue.filter(q => q.key === k).flatMap(q => q.scans), sc = all[all.length - 1], nm = sname(k);
    if (!sc) { err('missing'); gn.push(tr`${nm}：没有扫描。`); im.push(tr`${nm}：没有扫描。`); return; }
    const { a, f } = truth(sc), ang = Math.max(a.tilt, a.spin); ge += (ramp(ang, 4, 14) * .5 + ramp(a.cover, .95, .7) * .5) / c.need.length;
    if (f.includes('tilt')) err('geo:tilt'); if (f.includes('cover')) err('geo:cover');
    gn.push(tr`${nm}：角度偏差 ${ang.toFixed(0)}°，${R.body}覆盖 ${Math.round(a.cover * 100)}%。${f.includes('cover') ? fix('cover') : ''}`);
    const fl = flawsOf(f); fl.forEach(x => err('img:' + x)); img += Math.max(0, 1 - fl.length * .4) / c.need.length;
    im.push(fl.length ? tr`${nm}：${fl.map(x => fname(x) + tr('。') + fix(x)).join(' ')}` : tr`${nm}：图像符合要求。`);
  });
  S.queue.flatMap(q => q.scans).forEach(sc => {
    nq++; if (!sc.qc) { err('qc:none'); return; }
    const f = truth(sc).f, s = new Set(sc.qc.filter(x => x !== 'none')), hit = f.filter(x => s.has(x)).length, un = new Set([...f, ...s]).size; qc += un ? hit / un : 1;
    f.filter(x => !s.has(x)).forEach(x => err('qc:miss:' + x)); [...s].filter(x => !f.includes(x)).forEach(x => err('qc:false:' + x));
  });
  it('geo', 25, 25 * ge, gn); it('image', 20, 20 * img, im);
  it('judge', 10, nq ? 10 * qc / nq : 0, [nq ? tr`共 ${nq} 组图像，提交判断 ${S.queue.flatMap(q => q.scans).filter(s => s.qc).length} 组。` : tr('没有图像。')]);
  const lim = limitOf(c), comp = c.need.filter(k => S.log.includes(k)).length / c.need.length, tn = [tr`用时 ${mmss(S.time)}，目标 ${mmss(lim)}。`]; let pt = 10 * comp * ramp(S.time, lim, lim * 1.8);
  if (S.time > lim) err('time:over');
  if (c.first && S.log.length && S.log[0] !== c.first) { pt *= .5; err('time:order'); tn.push(tr`应最先扫描 ${sname(c.first)}，它最能回答这次检查的问题。`); } it('time', 10, pt, tn);
  return { items: out, errors };
}
/* Image problems that count towards the score. Coverage and angle are scored separately; no motion penalty for a restless patient who was secured */
const flawsOf = f => f.filter(x => !['cover', 'tilt'].includes(x) && !(x === 'motion' && S.prep.includes('pad') && kase().motion > 1));
function report() {
  const c = kase(), g = grade(), sum = g.items.reduce((a, x) => a + x.got, 0), el = $('#center'), exam = S.mode === 'exam'; stopExamClock();
  if (!S.recorded) {
    S.recorded = true; S.used = Math.round((Date.now() - S.began) / 1000); if (!S.taught) best(c.id, sum);
    const st = S; Store.finish(S.attempt, { mode: exam ? 'exam' : S.taught ? 'teach' : 'practice', vendor: vk, region: S.region, case_id: c.id, used_s: S.used, scan_s: Math.round(S.time), items: g.items.map(({ k, got, max }) => ({ k, got, max })), errors: g.errors })
      .then(w => { st.saved = w; }, () => { st.saved = 'fail'; }).then(() => { if (S === st) saveNote(); });
  }
  caseList();
  el.className = 'page'; el.innerHTML = `<p class="score">${sum}<span> / 100</span></p><p class="lead">${S.timeout ? tr('时间到，已自动交卷。') : c.ok ? (sum >= 85 ? tr('整套流程完成得很好。') : tr('下面写明了扣分原因和改法。')) : S.decision === 'hold' ? tr('你及时停下了检查。') : tr('这位患者不能直接扫描。')}</p>
  <p class="mut" id="saved" role="status"></p><div class="row"><button class="go" id="again">${exam ? tr('再考一次') : tr('重做这个病例')}</button><button id="torec">${tr('我的记录')}</button></div>
  ${g.items.map(x => `<div class="sc"><div class="sh"><h2>${x.n}</h2><span class="num">${x.got} / ${x.max}</span></div><div class="t"><i style="width:${x.got / x.max * 100}%"></i></div>${x.notes.map(n => `<p>${n}</p>`).join('')}</div>`).join('')}<p class="mut">${tr('评分标准为本模拟器自定，还没有经过带教老师校准。')}</p>`;
  saveNote(); $('#again').onclick = () => { if (exam) { setMode('exam'); examIntro(S.region); return; } newCase(c.id); scrollTo(0, 0); draw(); }; $('#torec').onclick = () => { scrollTo(0, 0); Pages.records(); };
}
function saveNote() {
  const e = $('#saved'); if (!e) return; const n = tr({ exam: '考核', teach: '教学', practice: '练习' }[S.mode === 'exam' ? 'exam' : S.taught ? 'teach' : 'practice']);
  e.textContent = !S.saved ? tr('正在保存成绩…') : S.saved === 'fail' ? tr('成绩没有保存到服务器，已暂存在这台设备上，下次打开时会自动重传。') : S.saved === 'remote' ? tr`${n}成绩已保存到你的学习记录，用时 ${mmss(S.used)}。` : tr`${n}成绩已保存在这台设备上，用时 ${mmss(S.used)}。`;
}

/* ---------- Start ---------- */
function start() { Pages.route() || Site.home(); }
window.__mri = window.MRI = { $, $$, app, esc, mmss, topBar, bindTop, home, setMode, side, draw, VENDORS, REGIONS, VKEYS, sname, fname, fix, asks, prepText, cur, limitOf, best, L, inExam, leave, get V() { return V; }, get S() { return S; }, get H() { return H; }, grade, truth, env, pose, target, reg, seqOf, kase, CASES };
Platform.add(Object.assign(Object.create(window.MRI), { id: 'mri', name: 'MRI', about: '练习序列、线圈、三平面定位和图像对比。', home, reset, open: openRegion, src: srcText }));
/* Wait until the CT and X-ray scripts have registered, otherwise the home page may miss a modality */
const loaded = document.readyState === 'loading' ? new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
Promise.all([Store.init(), loaded]).then(() => start());
})();

