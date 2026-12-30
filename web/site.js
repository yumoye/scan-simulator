/* Header, home and data sources pages, shared by all modalities, in the same style as atlas.biomedcloud.org.
   Each modality registers its regions, cases, text and open method in Platform. */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], X = () => window.MRI, esc = t => X().esc(t);
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, behavior = () => calm() ? 'auto' : 'smooth';
const get = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* Without storage, keep it for this visit only */ } };
const line = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, DOWN = line('M6 9l6 6 6-6'), RIGHT = line('M5 12h14M13 6l6 6-6 6');
const MARK = '<svg class="mark" viewBox="0 0 40 32" aria-hidden="true"><rect x="1.500" y="1.500" width="37" height="29" rx="9" fill="none" stroke="#a9cbff" stroke-width="3"/><circle cx="20" cy="15" r="8.500" fill="#fff"/><circle cx="20" cy="15" r="4.600" fill="#0c1a2e"/><path d="M8 21.500h24" stroke="#a9cbff" stroke-width="3" stroke-linecap="round"/></svg>';
const mods = () => ['xr', 'ct', 'mri'].map(k => Platform.MODS[k]).filter(Boolean), cases = (m, r) => m.CASES.filter(c => !c.free && (!r || c.region === r));

/* ---------- Header ---------- */
function topBar(page) {
  const u = Store.user, on = k => page === k ? 'aria-current="page"' : '';
  return `<header class="top"><div class="hbar"><div class="glass"></div><div class="sheet"></div><button class="logo" data-nav="home" aria-label="${tr('影像扫描模拟器')}">${MARK}<span>${tr('影像扫描模拟器')}</span></button>
  <nav class="menu" id="menu" aria-label="${tr('页面')}"><ul>${mods().map(m => `<li><button class="item" data-drop="${m.id}" aria-expanded="false" aria-controls="menu-${m.id}">${tr(m.name)}${DOWN}</button><div class="drop" id="menu-${m.id}"><div class="thumbs">${Object.entries(m.REGIONS).map(([k, R]) => `<button data-open="${k}"><span><img src="img/${k}.webp" alt="" width="640" height="480" loading="lazy"></span>${R.name}</button>`).join('')}</div><button class="all" data-sec="${m.id}">${tr`查看全部 ${tr(m.name)} 部位`}</button></div></li>`).join('')}
  <li><button class="item" data-nav="records" ${on('records')}>${tr('我的记录')}</button></li>${u && (u.role !== 'trainee' || Store.visibility === 'department') ? `<li><button class="item" data-nav="team" ${on('team')}>${tr('学员')}</button></li>` : ''}<li><button class="item" data-nav="sources" ${on('sources')}>${tr('数据来源')}</button></li>${Store.remote ? `<li><button class="item who" data-nav="${u ? 'account' : 'login'}" ${on('login')}>${u ? esc(u.name) : tr('登录')}</button></li>` : ''}<li class="pill" aria-hidden="true"></li></ul>
  <button class="cta" data-sec="setup">${tr('开始练习')}${RIGHT}</button></nav>
  <button id="lang" lang="${I18N.lang === 'en' ? 'zh-CN' : 'en'}" aria-label="${I18N.lang === 'en' ? '切换到中文' : 'Switch to English'}">${I18N.lang === 'en' ? '中文' : 'EN'}</button><button class="burger" aria-label="${tr('菜单')}" aria-expanded="false" aria-controls="menu"><i></i><i></i></button></div></header><div class="veil"></div>`;
}
const wide = () => matchMedia('(min-width:861px)').matches;
function bindTop(redraw) {
  const top = $('.top'), pill = $('.pill', top), sheet = $('.sheet', top), burger = $('.burger', top); let wait = null, now = null;
  const shut = () => { clearTimeout(wait); now = null; top.classList.remove('is-open'); $$('.drop.on', top).forEach(d => d.classList.remove('on')); $$('[data-drop]', top).forEach(b => b.setAttribute('aria-expanded', 'false')); pill.classList.remove('on'); };
  const fold = v => { top.classList.toggle('unfold', v); burger.setAttribute('aria-expanded', v); if (!v) shut(); };
  const spot = b => { pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft}px)`; pill.classList.add('on'); };
  const show = b => { shut(); const d = $('#menu-' + b.dataset.drop); now = b; top.classList.add('is-open'); d.classList.add('on'); b.setAttribute('aria-expanded', 'true'); if (wide()) { sheet.style.height = d.offsetHeight + 'px'; spot(b); } };
  $$('[data-drop]', top).forEach(b => {
    b.onclick = () => now === b && !b.dataset.hot ? shut() : show(b);
    b.onpointerenter = e => { if (e.pointerType !== 'mouse' || !wide()) return; b.dataset.hot = 1; setTimeout(() => delete b.dataset.hot, 350); clearTimeout(wait); wait = setTimeout(() => show(b), now ? 60 : 130); };
  });
  $$('.item:not([data-drop])', top).forEach(b => { b.onpointerenter = e => { if (e.pointerType === 'mouse' && wide()) { shut(); spot(b); } }; });
  $('.hbar', top).onpointerleave = e => { if (e.pointerType === 'mouse' && wide()) { clearTimeout(wait); wait = setTimeout(shut, 220); } }; $('.hbar', top).onpointerenter = () => clearTimeout(wait);
  $('.hbar', top).onpointermove = e => { const g = $('.glass', top), r = g.getBoundingClientRect(); g.style.setProperty('--x', e.clientX - r.left + 'px'); g.style.setProperty('--y', e.clientY - r.top + 'px'); };
  top.onkeydown = e => { if (e.key === 'Escape') { const b = now; shut(); if (b) b.focus(); else if (top.classList.contains('unfold')) { fold(false); burger.focus(); } } };
  burger.onclick = () => fold(!top.classList.contains('unfold')); $('.veil').onclick = () => fold(false);
  $$('[data-nav]').forEach(b => b.onclick = () => { scrollTo(0, 0); const k = b.dataset.nav; k === 'home' ? home() : k === 'sources' ? sources() : Pages[k](); });
  $$('[data-open]').forEach(b => b.onclick = () => openRegion(b.dataset.open));
  $$('[data-sec]').forEach(b => b.onclick = () => { fold(false); if (!$('#' + b.dataset.sec)) home(); $('#' + b.dataset.sec).scrollIntoView({ behavior: behavior() }); });
  $('#lang').onclick = () => { I18N.set(I18N.lang === 'en' ? 'zh' : 'en'); const y = scrollY; redraw(); scrollTo(0, y); $('#lang').focus({ preventScroll: true }); };
  stuck();
}
const stuck = () => { const t = $('.top'); if (t) t.classList.toggle('stuck', scrollY > 24); };
addEventListener('scroll', stuck, { passive: true });

/* ---------- 3D model on the home page: a loop of 40 frames, drag to rotate ---------- */
const HERO = [['chest', '胸部', 'ct-chest'], ['abd', '腹部', 'ct-abd'], ['head', '头部', 'ct-head'], ['knee', '膝关节', 'knee']], FR = 40;
let hero = { k: 'chest', at: 10, off: false }, sheets = {};
function heroView() {
  const h = HERO.find(x => x[0] === hero.k), m = Platform.of(h[2]);
  return `<div class="model"><div class="stage"><img src="img/hero-${h[0]}-0.webp" width="560" height="520" alt="${tr`${tr(h[1])}的立体模型，一个断层平面在其中上下移动`}"><canvas width="560" height="520" aria-hidden="true"></canvas></div><div class="pick" role="group" aria-label="${tr('选择模型')}">${HERO.map(([k, n]) => `<button data-hero="${k}" aria-pressed="${k === hero.k}">${tr(n)}</button>`).join('')}<button class="open" data-open="${h[2]}">${tr`打开${tr(h[1])} ${tr(m.name)}`}</button><button class="pause" aria-pressed="${hero.off}" aria-label="${tr('暂停转动')}"><svg viewBox="0 0 24 24" aria-hidden="true">${hero.off ? '<path d="M8 5l11 7-11 7z"/>' : '<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/>'}</svg></button></div></div>`;
}
function bindHero() {
  const box = $('.model'), cv = $('canvas', box), x = cv.getContext('2d'); let held = null, last = 0, shown = -1;
  if (calm()) hero.off = true;
  const im = sheets[hero.k] || (sheets[hero.k] = Object.assign(new Image(), { src: `img/hero-${hero.k}.webp` }));
  const paint = () => { const f = ((Math.round(hero.at) % FR) + FR) % FR; if (f === shown || !im.complete || !im.naturalWidth) return; shown = f; x.drawImage(im, f % 8 * 560, Math.floor(f / 8) * 520, 560, 520, 0, 0, 560, 520); box.classList.add('live'); };
  const loop = t => { if (!cv.isConnected) return; if (!hero.off && !held && !document.hidden) hero.at += Math.min(60, t - last) / 170; last = t; paint(); requestAnimationFrame(loop); };
  requestAnimationFrame(t => { last = t; loop(t); });
  cv.onpointerdown = e => { held = [e.clientX, hero.at]; cv.setPointerCapture(e.pointerId); box.classList.add('held'); };
  cv.onpointermove = e => { if (held) { hero.at = held[1] + (e.clientX - held[0]) / 14; } }; cv.onpointerup = cv.onpointercancel = () => { held = null; box.classList.remove('held'); };
  const again = sel => { const o = document.createElement('div'); o.innerHTML = heroView(); box.replaceWith(o.firstElementChild); bindHero(); const e = $(sel); if (e) e.focus({ preventScroll: true }); };
  $$('[data-hero]', box).forEach(b => b.onclick = () => { hero.k = b.dataset.hero; hero.at = 10; again(`[data-hero=${hero.k}]`); }); $('.pause', box).onclick = () => { hero.off = !hero.off; again('.pause'); };
  $('.open', box).onclick = e => openRegion(e.currentTarget.dataset.open);
}

/* ---------- Home ---------- */
const MODES = { teach: ['教学', '每一步都有提示，说明做什么和为什么。做对了才进入下一步。'], practice: ['练习', '自己操作，可以看提示，可以重做。结束后给出评分和改法。'], exam: ['考核', '没有提示，限时完成，随机抽一个病例。成绩计入学习记录。'] };
const LEARN = [['先核对，再检查', '每位患者都先逐项询问。有的患者不能做，或者要先联系医生，判断错了会扣分。'], ['换一家厂商再做一次', '同一位患者可以换到 GE、西门子、飞利浦或联影的操作台，参数名称和选项会跟着变。'], ['改参数，看图像怎么变', '噪声、对比、伪影、扫描时间和剂量都随参数重新计算。'], ['跟着教学一步一步做', '每一步说明做什么和为什么，做对了才进入下一步。'], ['限时考核', '随机抽一个病例，没有提示，时间到自动交卷。'], ['查看学习记录', '记录每次得分和常错的项目，带教老师可以看到自己学员的成绩。']];
const vendor = () => { const k = get('mri-vendor', 'ge'); return X().VENDORS[k] ? k : 'ge'; }, mode = () => { const m = get('mri-mode', 'practice'); return MODES[m] ? m : 'practice'; };
const NOTE = () => mode() !== 'exam' ? '' : Store.user ? Store.scope() : Store.remote ? tr('你还没有登录。现在考核，成绩只保存在这台设备上，带教老师看不到。') : tr('成绩只保存在这台设备的浏览器里。');
let seen = false;
function home(at) {
  Object.values(Platform.MODS).forEach(m => m.reset()); const vk = vendor(), md = mode();
  const card = (m, [id, R]) => { const cs = cases(m, id), done = cs.filter(c => m.best(c.id) !== undefined).length;
    return `<li><button class="card" data-region="${id}"><span class="pic"><img src="img/${id}.webp" alt="" width="640" height="480" loading="lazy"></span><span class="txt"><span class="h3">${R.name}${RIGHT}</span><span class="p">${m.id === 'mri' ? m.L(R.blurb) : R.blurb}</span><span class="p">${tr`${cs.length} 个病例${done ? tr`，已完成 ${done} 个` : ''}`}</span></span></button></li>`; };
  X().app.innerHTML = `${topBar('home')}<main class="home"><section class="hero w"><div><h1>${tr(mods().length > 2 ? '练习 X 线、CT 和 MRI 检查操作' : '练习 CT 和 MRI 检查操作').replace('X-ray', '<span class="nb">X-ray</span>')}</h1><p>${tr('给影像技师用的免费模拟操作台。从核对患者、摆位和定位，到设置参数、扫描和判断图像，每一步都有评分。')}</p><button class="btn" id="first">${tr('选择部位')}</button></div>${heroView()}</section>
  <section id="setup"><div class="w"><h2>${tr('练习设置')}</h2><p class="sub">${tr('先选厂商和方式，再选下面的部位。随时可以更换。')}</p>
  <div class="vend" id="vendor" role="group" aria-label="${tr('选择厂商')}">${X().VKEYS.map(k => `<button data-vendor="${k}" aria-pressed="${k === vk}"><b>${X().VENDORS[k].name}</b>${mods().map(m => `<span>${tr(m.name)} ${m.VENDORS[k].model}</span>`).join('')}</button>`).join('')}</div>
  <div class="vend three" id="mode" role="group" aria-label="${tr('选择方式')}">${Object.entries(MODES).map(([k, [n, d]]) => `<button data-mode="${k}" aria-pressed="${k === md}"><b>${tr(n)}</b><span>${tr(d)}</span></button>`).join('')}</div><p class="vnote" role="status">${NOTE()}</p></div></section>
  <div id="regions">${mods().map(m => `<section id="${m.id}"><div class="w"><h2>${tr(m.name)}</h2><p class="sub">${tr`${`<b class="total">${Object.keys(m.REGIONS).length}</b>`} 个部位，共 ${`<b class="total">${cases(m).length}</b>`} 个病例。${tr(m.about)}`}</p><ul class="grid four">${Object.entries(m.REGIONS).map(r => card(m, r)).join('')}</ul></div></section>`).join('')}</div>
  <section id="how"><div class="w"><h2>${tr('可以练什么')}</h2><p class="sub">${tr('在浏览器里运行，不用安装。')}</p><dl>${LEARN.map(([h, p]) => `<div><dt>${tr(h)}</dt><dd>${tr(p)}</dd></div>`).join('')}</dl></div></section></main>${footer()}`;
  bindTop(home); bindHero(); $('#first').onclick = () => $('#regions').scrollIntoView({ behavior: behavior() });
  const again = (sel, k, v) => { const y = scrollY; put(k, v); home(); scrollTo(0, y); $(sel).focus({ preventScroll: true }); };
  $$('[data-vendor]').forEach(b => b.onclick = () => again(`[data-vendor=${b.dataset.vendor}]`, 'mri-vendor', b.dataset.vendor)); $$('[data-mode]').forEach(b => b.onclick = () => again(`[data-mode=${b.dataset.mode}]`, 'mri-mode', b.dataset.mode));
  $$('.card[data-region]').forEach(b => { b.onclick = () => openRegion(b.dataset.region); tilt(b); }); footLinks();
  if (!seen && !calm()) rise(); seen = true; if (typeof at === 'string' && $('#' + at)) $('#' + at).scrollIntoView();
}
function openRegion(id) { const m = Platform.of(id); Platform.use(m.id); scrollTo(0, 0); m.open(id); }
function tilt(b) { b.onpointermove = e => { if (e.pointerType !== 'mouse' || calm()) return; const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; b.style.cssText = `--rx:${(.5 - y) * 7}deg;--ry:${(x - .5) * 7}deg;--x:${x * 100}%;--y:${y * 100}%`; }; }
function rise() { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' }); $$('.grid>li,#how dl>div').forEach((e, i) => { e.classList.add('rise'); e.style.setProperty('--d', i % 4 * .07 + 's'); io.observe(e); }); }

/* ---------- Footer and data sources ---------- */
const footer = () => `<footer><div class="w"><p>${tr('仅用于教学，不能用于诊断，也不能指导真实患者的检查。病例均为虚构。')}</p><p><button class="lk" data-nav="sources">${tr('数据来源、许可和说明')}</button></p></div></footer>`;
const footLinks = () => $$('footer [data-nav]').forEach(b => b.onclick = () => { scrollTo(0, 0); sources(); });
function sources() {
  Object.values(Platform.MODS).forEach(m => m.reset());
  X().app.innerHTML = `${topBar('sources')}<main class="home narrow"><h1>${tr('数据来源')}</h1><p class="lead">${tr('虚拟患者的来源、参数的依据，以及使用时要注意的地方。')}</p>${mods().map(m => `<h2>${tr(m.name)}</h2><div class="prose">${m.src()}</div>`).join('')}</main>`; bindTop(sources);
}
/* Console header, left: home and modalities; right: language. Modality is locked during an exam */
const barLeft = (id, exam) => `<button class="homeb" data-home aria-label="${tr('首页')}">${MARK}<span>${tr('首页')}</span></button><div class="seg mods" role="group" aria-label="${tr('检查方式')}">${mods().map(m => `<button data-mod="${m.id}" aria-pressed="${m.id === id}" ${exam && m.id !== id ? 'disabled' : ''}>${tr(m.name)}</button>`).join('')}</div>`;
const barLang = () => `<button id="lang" lang="${I18N.lang === 'en' ? 'zh-CN' : 'en'}" aria-label="${I18N.lang === 'en' ? '切换到中文' : 'Switch to English'}">${I18N.lang === 'en' ? '中文' : 'EN'}</button>`;
function bindBar(m, busy, draw) {
  $('[data-home]').onclick = () => m.leave(() => home(m.id));
  $$('[data-mod]').forEach(b => b.onclick = () => { if (b.dataset.mod === m.id || busy()) return; const t = Platform.MODS[b.dataset.mod]; m.leave(() => { m.reset(); openRegion(Object.keys(t.REGIONS)[0]); }); });
  $('#lang').onclick = () => { if (busy()) return; I18N.set(I18N.lang === 'en' ? 'zh' : 'en'); const y = scrollY; draw(); scrollTo(0, y); $('#lang').focus({ preventScroll: true }); };
}
window.Site = { barLeft, barLang, bindBar, topBar, bindTop, home, sources, openRegion, MARK };
})();
