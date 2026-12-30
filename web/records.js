/* Sign-in, learning records, trainee and account pages, and the confirm dialog. */
(function () {
'use strict';
const M = () => window.MRI, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], app = $('#app');
const esc = t => M().esc(t);
const STEP = { decide: '停检决定', screen: '安全筛查', setup: '摆位准备', geo: '定位', image: '图像质量', judge: '图像判断', dose: '辐射剂量', time: '时间与顺序' };
const MOD = a => Platform.of(a.region);
const MODE = { exam: '考核', practice: '练习', teach: '教学' };
const ERRS = {
  unsafe: '让应先停下的患者继续检查', hold: '停下了可以检查的患者', 'ask:implant': '没有问手术史和植入物', 'ask:metal': '没有问金属碎屑和随身金属', 'ask:coop': '没有问能否平躺、保持不动', 'ask:other': '没有问怀孕、发热、贴片或纹身', 'ask:fast': '没有问空腹时间', 'ask:bladder': '没有问膀胱和节育环',
  'prep:metal': '没有再次取下金属物品', 'prep:ear': '没有听力保护', 'prep:pad': '没有做好固定或呼吸准备', 'prep:ball': '没有给报警球', 'prep:skin': '没有防止皮肤接触灼伤', 'prep:cable': '没有理好线圈和导线', coil: '选错线圈', mark: '定位灯没有对准',
  'ask:id': '没有核对姓名和检查部位', 'ask:preg': '没有问是否怀孕', 'ask:prior': '没有问最近是否做过同样的检查', 'ask:allergy': '没有问对比剂过敏史', 'ask:renal': '没有问肾功能和二甲双胍', 'ask:thyroid': '没有问甲亢和严重心脏病',
  'prep:id': '操作前没有再次核对', 'prep:fix': '没有固定好部位', 'prep:breath': '没有练习屏气', 'prep:knee': '没有垫好膝下软垫', 'prep:iv': '没有试推静脉通路', 'prep:out': '没有请无关人员离开',
  'set:arm': '手臂位置不对', 'set:tab': '检查床高度不对', 'set:iv': '静脉通路不合适', 'set:tilt': '头部姿势不对', 'geo:over': '照射范围过长', 'geo:fov': '重建视野不合适', 'dose:over': '剂量偏高', 'inj:again': '重复注射对比剂', 'inj:over': '对比剂用量偏大',
  'ask:inj': '没有问受伤、麻木和无力', 'prep:still': '没有固定好，没有提醒不动', 'prep:guard': '没有做好防护', 'set:pos': '身体姿势不对', 'set:mark': '左右标记放得不对', 'geo:colli': '照射野过大', 'geo:rot': '体位旋转', 'geo:center': '中心线或距离不对',
  missing: '漏做申请的检查', 'geo:tilt': '层面角度偏斜', 'geo:cover': '范围没扫全', 'qc:none': '扫描后没有提交图像判断', 'time:over': '扫描时间超出目标', 'time:order': '没有先做最关键的序列', timeout: '考核超时'
};
const errText = e => { if (ERRS[e]) return tr(ERRS[e]); const [a, b, c] = e.split(':'), n = k => { for (const m of Object.values(Platform.MODS)) { const t = m.FL ? m.FL(k) : null; if (t) return t; } return M().fname(k); }; return a === 'img' ? tr`最终图像有问题：${n(b)}` : b === 'miss' ? tr`没有看出：${n(c)}` : b === 'false' ? tr`误报：${n(c)}` : e; };
const MSG = { network: '没有连上服务器。请检查网络后重试。', server: '服务器出错了。请稍后再试。', rate: '尝试次数太多。请 15 分钟后再试。', login: '用户名或密码不对。', auth: '登录已过期，请重新登录。', forbidden: '你没有权限做这项操作。', taken: '这个用户名已经有人用了。', weak: '密码至少要 10 个字符，并且不能与用户名相同。', token: '这个链接已经用过或已过期。请向带教老师要一个新链接。', username: '用户名用 3 到 32 个小写字母、数字、点、短横线或下划线。', oldpw: '当前密码不对。', invalid: '填写的内容不完整或格式不对。', last: '至少要保留一位可用的管理员。', busy: '这个账号名下还有学员。请先把学员转给其他老师。' };
const say = e => tr(MSG[e && e.code] || MSG.server);
const page = (name, html, redraw) => { M().app.innerHTML = `${M().topBar(name)}<main class="home narrow">${html}</main>`; M().bindTop(redraw); };
const day = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString(I18N.lang === 'en' ? 'en-GB' : 'zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); };
const total = a => a.items.reduce((s, x) => s + x.got, 0);
const caseName = a => { const c = MOD(a).CASES.find(x => x.id === a.case_id); return c ? c.title : a.case_id; };

/* Dialog */
function dialog(html, bind) {
  const d = document.createElement('dialog'), back = document.activeElement; d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => { d.remove(); if (back && back.isConnected) back.focus(); }); bind(d); d.showModal(); return d;
}
function confirm(title, text, yes, go, no) {
  dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row end"><button class="go" data-no autofocus>${esc(no || tr('取消'))}</button><button data-yes>${esc(yes)}</button></div>`, d => { $('[data-no]', d).onclick = () => d.close(); $('[data-yes]', d).onclick = () => { d.close(); go(); }; });
}

/* Statistics: average share of points per step and frequent mistakes */
function stats(list) {
  const st = {}, er = {}; list.forEach(a => { a.items.forEach(x => { (st[x.k] = st[x.k] || [0, 0]); st[x.k][0] += x.got / x.max; st[x.k][1]++; }); a.errors.forEach(e => { er[e] = (er[e] || 0) + 1; }); });
  const steps = Object.keys(STEP).filter(k => st[k]).map(k => ({ k, pct: Math.round(st[k][0] / st[k][1] * 100), n: st[k][1] }));
  return { steps, errs: Object.entries(er).sort((a, b) => b[1] - a[1]), avg: list.length ? Math.round(list.reduce((s, a) => s + total(a), 0) / list.length) : null };
}
let filter = 'all';
async function records(person) {
  const again = () => records(person), title = person ? tr`${esc(person.name)}的记录` : tr('我的记录');
  page(person ? '' : 'records', `<h1>${title}</h1><p class="mut" role="status">${tr('正在载入…')}</p>`, again); let all;
  try { all = await Store.list(person && person.id); } catch (e) { page('', `<h1>${title}</h1><p class="msg bad" role="alert">${say(e)}</p><button class="go" id="re">${tr('重试')}</button>`, again); $('#re').onclick = again; return; }
  const pool = all.filter(a => filter === 'all' || a.mode === filter), done = pool.filter(a => a.done), st = stats(done.filter(a => filter === 'teach' || a.mode !== 'teach')), low = st.steps.length ? Math.min(...st.steps.map(x => x.pct)) : 100;
  const cnt = done.filter(a => filter === 'teach' || a.mode !== 'teach').length;
  page(person ? '' : 'records', `${person ? `<button id="up">${tr('返回学员')}</button>` : ''}<h1>${title}</h1><p class="lead">${person ? '' : Store.user ? Store.scope() : Store.remote ? tr('你还没有登录，这里只有这台设备上的记录。') : tr('记录只保存在这台设备的浏览器里，换设备或清除浏览器数据后就看不到了。')}</p>
  <div class="seg filt">${['all', 'exam', 'practice', 'teach'].map(k => `<button data-fl="${k}" aria-pressed="${k === filter}">${k === 'all' ? tr('全部') : tr(MODE[k])}</button>`).join('')}</div>
  ${!pool.length ? `<p class="empty">${tr('还没有记录。完成一个病例后，成绩会出现在这里。')}</p>` : `
  ${cnt ? `<h2>${tr('各步骤的得分')}</h2><p class="mut">${filter === 'all' ? tr`按 ${cnt} 次考核和练习计算，教学不计入。平均 ${st.avg} 分。` : tr`按 ${cnt} 次计算。平均 ${st.avg} 分。`}</p>${st.steps.map(x => `<div class="sc slim"><div class="sh"><h3>${tr(STEP[x.k])}${x.pct === low && low < 90 ? ` <span class="weak">${tr('最弱')}</span>` : ''}</h3><span class="num">${x.pct}%</span></div><div class="t"><i style="width:${x.pct}%"></i></div></div>`).join('')}
  <h2>${tr('常错项')}</h2>${st.errs.length ? `<ol class="errs">${st.errs.slice(0, 8).map(([e, n]) => `<li><span>${errText(e)}</span><span class="num">${tr`${cnt} 次中 ${n} 次`}</span></li>`).join('')}</ol>` : `<p class="mut">${tr('没有记录到错误。')}</p>`}` : ''}
  <h2>${tr('每次记录')}</h2><div class="tw" tabindex="0" role="region" aria-label="${tr('每次记录')}"><table><thead><tr>${['时间', '方式', '部位和病例', '厂商', '用时', '得分'].map((h, i) => `<th scope="col" ${i > 3 ? 'class="r"' : ''}>${tr(h)}</th>`).join('')}</tr></thead><tbody>${pool.map(a => `<tr><td class="num">${day(a.at)}</td><td>${tr(MODE[a.mode] || a.mode)}</td><td>${MOD(a).REGIONS[a.region] ? tr(MOD(a).name) + ' ' + MOD(a).REGIONS[a.region].name : esc(a.region)}<small>${esc(caseName(a))}</small></td><td>${M().VENDORS[a.vendor] ? M().VENDORS[a.vendor].name : esc(a.vendor)}</td><td class="num r">${a.done ? M().mmss(a.used_s || 0) : ''}</td><td class="num r">${a.done ? total(a) : tr('未完成')}${a.late ? `<small>${tr('超时提交')}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`}
  ${!Store.user && all.length ? `<p class="end"><button id="wipe">${tr('清除这台设备上的记录')}</button></p>` : ''}`, again);
  $$('[data-fl]').forEach(b => b.onclick = () => { filter = b.dataset.fl; records(person); }); if ($('#up')) $('#up').onclick = team;
  if ($('#wipe')) $('#wipe').onclick = () => confirm(tr('清除记录？'), tr('这台设备上的记录会全部删除，不能恢复。'), tr('清除'), () => { Store.clearLocal(); records(); });
}

/* ---------- Sign-in and accounts ---------- */
const field = (id, label, type, o = '') => `<label class="fld" for="${id}">${label}<input id="${id}" type="${type}" ${o}></label>`;
function form(sel, run) {
  const f = $(sel), m = $('.msg', f), b = $('button.go', f); f.onsubmit = async e => { e.preventDefault(); if (b.disabled) return; m.textContent = ''; b.disabled = true; try { await run(m); } catch (x) { m.textContent = x.text || say(x); } finally { b.disabled = false; } };
}
const fail = text => Object.assign(new Error('form'), { text });
function login(note) {
  const n = typeof note === 'string' ? note : '';
  page('login', `<h1>${tr('登录')}</h1><p class="lead">${n || tr('账号由带教老师开通。不登录也能教学和练习，记录只留在这台设备上。')}</p><form id="lf" class="form">${field('un', tr('用户名'), 'text', 'autocomplete="username" autocapitalize="none" required')}${field('pw', tr('密码'), 'password', 'autocomplete="current-password" required')}<p class="msg bad" role="alert"></p><button class="go">${tr('登录')}</button></form><p class="mut">${tr('忘记密码时，请带教老师重新发一个设置密码的链接。')}</p>`, () => login(note));
  form('#lf', async () => { await Store.login($('#un').value.trim().toLowerCase(), $('#pw').value); M().home(); });
}
const twice = () => { if ($('#p1').value !== $('#p2').value) throw fail(tr('两次输入的密码不一样。')); if ($('#p1').value.length < 10) throw { code: 'weak' }; };
const newpw = () => field('p1', tr('新密码（至少 10 个字符）'), 'password', 'autocomplete="new-password" minlength="10" required') + field('p2', tr('再输入一次'), 'password', 'autocomplete="new-password" required');
async function activate(token) {
  page('', `<h1>${tr('设置密码')}</h1><p class="mut">${tr('正在载入…')}</p>`, () => activate(token)); let who;
  try { who = await Store.api('activate/check', 'POST', { token }); } catch (e) { page('', `<h1>${tr('设置密码')}</h1><p class="msg bad" role="alert">${say(e)}</p>`, () => activate(token)); return; }
  page('', `<h1>${tr('设置密码')}</h1><p class="lead">${tr`${esc(who.name)}，你的用户名是 ${`<b>${esc(who.username)}</b>`}。`}</p><form id="af" class="form"><input type="text" autocomplete="username" value="${esc(who.username)}" hidden>${newpw()}<p class="msg bad" role="alert"></p><button class="go">${tr('保存并登录')}</button></form>`, () => activate(token));
  form('#af', async () => { twice(); await Store.api('activate', 'POST', { token, password: $('#p1').value }); history.replaceState(null, '', location.pathname); await Store.login(who.username, $('#p1').value); M().home(); });
}
function setup() {
  page('', `<h1>${tr('建立管理员账号')}</h1><p class="lead">${tr('只在第一次使用时出现。安装口令由部署的人提供。')}</p><form id="sf" class="form">${field('st', tr('安装口令'), 'password', 'autocomplete="off" required')}${field('nm', tr('姓名'), 'text', 'maxlength="40" required')}${field('un', tr('用户名'), 'text', 'autocomplete="username" autocapitalize="none" required')}${newpw()}<p class="msg bad" role="alert"></p><button class="go">${tr('建立账号')}</button></form>`, setup);
  form('#sf', async () => { twice(); const u = $('#un').value.trim().toLowerCase(); await Store.api('setup', 'POST', { token: $('#st').value, name: $('#nm').value.trim(), username: u, password: $('#p1').value }); history.replaceState(null, '', location.pathname); await Store.login(u, $('#p1').value); team(); });
}
function account() {
  const u = Store.user; if (!u) { login(); return; }
  page('login', `<h1>${esc(u.name)}</h1><p class="lead">${tr`用户名 ${esc(u.username)}`}</p><p>${Store.scope()}</p><div class="row"><button id="out">${tr('退出登录')}</button></div><h2>${tr('修改密码')}</h2><form id="pf" class="form">${field('p0', tr('当前密码'), 'password', 'autocomplete="current-password" required')}${newpw()}<p class="msg" role="alert"></p><button class="go">${tr('保存新密码')}</button></form>`, account);
  $('#out').onclick = async () => { try { await Store.logout(); } catch (e) { /* The session has already expired */ } await Store.refresh().catch(() => {}); M().home(); };
  form('#pf', async m => { twice(); await Store.api('password', 'POST', { old: $('#p0').value, password: $('#p1').value }); $('#pf').reset(); m.textContent = tr('密码已更新，其他设备上的登录已退出。'); });
}

/* ---------- Trainees ---------- */
const ROLE = { trainee: '技师学员', teacher: '带教老师', admin: '管理员' };
async function team() {
  const u = Store.user, boss = u && u.role !== 'trainee'; if (!u || (!boss && Store.visibility !== 'department')) { login(); return; }
  page('team', `<h1>${tr('学员')}</h1><p class="mut" role="status">${tr('正在载入…')}</p>`, team); let d, us;
  try { [d, us] = await Promise.all([Store.api('team'), boss ? Store.api('users') : { users: [] }]); } catch (e) { page('team', `<h1>${tr('学员')}</h1><p class="msg bad" role="alert">${say(e)}</p><button class="go" id="re">${tr('重试')}</button>`, team); $('#re').onclick = team; return; }
  const keys = Object.keys(STEP), rows = d.people.map(p => { const e = stats(p.attempts.filter(a => a.mode === 'exam' && a.done)), low = e.steps.length ? Math.min(...e.steps.map(x => x.pct)) : 0; return { p, e, low, n: p.attempts.filter(a => a.mode === 'exam' && a.done).length, open: p.attempts.filter(a => a.mode === 'exam' && !a.done).length, pr: p.attempts.filter(a => a.mode !== 'exam').length }; });
  page('team', `<h1>${tr('学员')}</h1><p class="lead">${Store.visibility === 'department' ? tr('现在全科登录的人都能看到所有学员的成绩。') : tr('这里只有你带教的学员。各步骤是考核的平均得分率，黄色是每个人最弱的一步。')}</p>
  ${rows.length ? `<div class="tw" tabindex="0" role="region" aria-label="${tr('学员成绩')}"><table><thead><tr><th scope="col">${tr('姓名')}</th><th scope="col" class="r">${tr('考核')}</th><th scope="col" class="r">${tr('平均分')}</th>${keys.map(k => `<th scope="col" class="r">${tr(STEP[k])}</th>`).join('')}<th scope="col" class="r">${tr('练习')}</th></tr></thead><tbody>${rows.map(({ p, e, low, n, open, pr }) => `<tr><td><button class="lk" data-p="${p.id}">${esc(p.name)}</button></td><td class="num r">${n}${open ? `<small>${tr`${open} 次未完成`}</small>` : ''}</td><td class="num r">${e.avg ?? '–'}</td>${keys.map(k => { const x = e.steps.find(y => y.k === k); return `<td class="num r ${x && x.pct === low && low < 90 ? 'weak' : ''}">${x ? x.pct + '%' : '–'}</td>`; }).join('')}<td class="num r">${pr}</td></tr>`).join('')}</tbody></table></div><p class="end"><button id="csv">${tr('下载考核成绩（CSV）')}</button></p>` : `<p class="empty">${tr('还没有学员。在下面添加后，把设置密码的链接发给对方。')}</p>`}
  ${boss ? `<h2>${tr('添加账号')}</h2><form id="uf" class="form">${field('nm', tr('姓名'), 'text', 'maxlength="40" autocomplete="off" required')}${field('un', tr('用户名（小写字母或数字）'), 'text', 'autocomplete="off" autocapitalize="none" required')}${u.role === 'admin' ? `<label class="fld" for="rl">${tr('身份')}<select id="rl">${Object.entries(ROLE).map(([k, n]) => `<option value="${k}">${tr(n)}</option>`).join('')}</select></label><label class="fld" for="tc" id="tcl">${tr('带教老师')}<select id="tc">${us.users.filter(x => x.role !== 'trainee' && x.active).map(x => `<option value="${x.id}" ${x.id === u.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}<p class="msg bad" role="alert"></p><button class="go">${tr('添加并生成链接')}</button></form>
  <h2>${tr('账号')}</h2><div class="acc">${us.users.map(x => `<div class="arow"><span><b>${esc(x.name)}</b><small>${esc(x.username)}${tr('，')}${tr(ROLE[x.role])}${x.teacher ? tr`，带教老师 ${esc(x.teacher)}` : ''}${!x.active ? tr('，已停用') : !x.ready ? tr('，还没有设置密码') : ''}</small></span>${x.id === u.id ? '' : `<button data-act="${x.id}" aria-label="${tr`管理 ${esc(x.name)}`}">${tr('管理')}</button>`}</div>`).join('')}</div>` : ''}
  ${u.role === 'admin' ? `<h2>${tr('谁能看到成绩')}</h2><div class="seg vis">${[['private', '带教老师和本人'], ['department', '全科']].map(([k, n]) => `<button data-vis="${k}" aria-pressed="${Store.visibility === k}">${tr(n)}</button>`).join('')}</div>` : ''}`, team);
  $$('[data-p]').forEach(b => b.onclick = () => { scrollTo(0, 0); records(d.people.find(p => p.id === +b.dataset.p)); });
  if ($('#csv')) $('#csv').onclick = () => csv(rows);
  if ($('#rl')) $('#rl').onchange = e => { $('#tcl').hidden = e.target.value !== 'trainee'; };
  if (!boss) return;
  form('#uf', async () => { const role = $('#rl') ? $('#rl').value : 'trainee', r = await Store.api('users', 'POST', { name: $('#nm').value.trim(), username: $('#un').value.trim().toLowerCase(), role, teacher_id: role === 'trainee' ? ($('#tc') ? +$('#tc').value : u.id) : null }); await team(); link(r); });
  $$('[data-act]').forEach(b => b.onclick = () => manage(us.users.find(x => x.id === +b.dataset.act), us.users));
  $$('[data-vis]').forEach(b => b.onclick = () => { const v = b.dataset.vis; if (v === Store.visibility) return; const go = async () => { try { await Store.api('settings', 'PUT', { visibility: v }); await Store.refresh(); team(); } catch (e) { alertBox(say(e)); } }; v === 'department' ? confirm(tr('让全科都能看到成绩？'), tr('所有登录的人都会看到每位学员的姓名、成绩和常错项。'), tr('让全科看到'), go) : go(); });
}
const alertBox = t => dialog(`<p>${t}</p><div class="row end"><button class="go" data-no>${tr('知道了')}</button></div>`, d => { $('[data-no]', d).onclick = () => d.close(); });
function link(r) {
  const url = location.origin + location.pathname + '#/activate/' + r.token;
  dialog(`<h2>${tr`${esc(r.name)}的设置密码链接`}</h2><p>${tr('把链接单独发给本人。7 天内有效，只能用一次。关闭后不会再显示。')}</p><input id="lnk" readonly value="${esc(url)}" aria-label="${tr('链接')}"><p class="msg" role="status"></p><div class="row end"><button data-no>${tr('关闭')}</button><button class="go" data-cp>${tr('复制链接')}</button></div>`, d => {
    $('[data-no]', d).onclick = () => d.close(); $('[data-cp]', d).onclick = async () => { const i = $('#lnk', d); i.select(); try { await navigator.clipboard.writeText(url); $('.msg', d).textContent = tr('已复制。'); } catch (e) { $('.msg', d).textContent = tr('请按 Ctrl+C 或长按复制已选中的链接。'); } };
  });
}
function manage(x, all) {
  const me = Store.user, ts = all.filter(y => y.role !== 'trainee' && y.active);
  dialog(`<h2>${esc(x.name)}</h2><p class="mut">${esc(x.username)}${tr('，')}${tr(ROLE[x.role])}</p>${me.role === 'admin' && x.role === 'trainee' ? `<label class="fld" for="mt">${tr('带教老师')}<select id="mt">${ts.map(y => `<option value="${y.id}" ${y.id === x.teacher_id ? 'selected' : ''}>${esc(y.name)}</option>`).join('')}</select></label>` : ''}<p class="msg bad" role="alert"></p><div class="stack"><button data-k="reset">${tr('重新生成设置密码的链接')}</button><button data-k="act">${x.active ? tr('停用账号') : tr('恢复账号')}</button><button data-k="del" class="bad">${tr('删除账号和全部记录')}</button><button data-no>${tr('关闭')}</button></div>`, d => {
    const run = async (f, keep) => { try { const r = await f(); d.close(); await team(); if (keep) link(r); } catch (e) { const m = $('.msg', d); if (m && d.open) m.textContent = say(e); else alertBox(say(e)); } };
    $('[data-no]', d).onclick = () => d.close(); if ($('#mt', d)) $('#mt', d).onchange = e => run(() => Store.api('users/' + x.id, 'PATCH', { teacher_id: +e.target.value }));
    $('[data-k=reset]', d).onclick = () => run(() => Store.api(`users/${x.id}/reset`, 'POST', {}), true); $('[data-k=act]', d).onclick = () => run(() => Store.api('users/' + x.id, 'PATCH', { active: !x.active }));
    $('[data-k=del]', d).onclick = () => { d.close(); confirm(tr`删除 ${x.name} 的账号？`, tr('账号和全部学习记录会永久删除，不能恢复。'), tr('永久删除'), () => run(() => Store.api('users/' + x.id, 'DELETE'))); };
  });
}
/* Prefix text starting with = + - @ with a quote, so that spreadsheet apps do not run it as a formula */
function csv(rows) {
  const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; }, keys = Object.keys(STEP);
  const head = ['姓名', '用户名', '时间', '厂商', '部位', '病例', '得分'].map(h => tr(h)).concat(keys.map(k => tr(STEP[k])), tr('用时（秒）'), tr('常错项'));
  const body = rows.flatMap(({ p }) => p.attempts.filter(a => a.mode === 'exam').map(a => [p.name, p.username, day(a.at), M().VENDORS[a.vendor]?.name, MOD(a).REGIONS[a.region]?.name, caseName(a), a.done ? total(a) : tr('未完成'), ...keys.map(k => { const x = a.items.find(y => y.k === k); return x ? `${x.got}/${x.max}` : ''; }), a.done ? a.used_s : '', a.errors.map(errText).join('; ')]));
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...body].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })), l = document.createElement('a'); l.href = url; l.download = 'mri-exams.csv'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/* Links with #: set a password, create the first administrator */
function route() {
  const m = location.hash.match(/^#\/activate\/([\w-]{20,})$/); if (m) { activate(m[1]); return true; }
  if (location.hash === '#/setup' && Store.remote && Store.setup) { setup(); return true; } return false;
}
window.Pages = { records: () => records(), team, login, account, confirm, route, stats, errText };
addEventListener('hashchange', () => { if (/^#\/activate\//.test(location.hash)) route(); });
})();
