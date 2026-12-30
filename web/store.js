/* Storage of learning records. On the server when signed in; otherwise only in this browser. */
(function () {
'use strict';
const LOCAL = 'mri-records', QUEUE = 'mri-queue';
let remote = false, user = null, visibility = 'private', setup = false;
const read = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
/* Every request carries a custom header; the server uses it to reject requests sent from other sites */
async function api(path, method = 'GET', body) {
  let r; try { r = await fetch('api/' + path, { method, credentials: 'same-origin', headers: { 'X-MRI': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); } catch (e) { throw Object.assign(new Error('network'), { code: 'network' }); }
  const j = /json/.test(r.headers.get('content-type') || '') ? await r.json() : null;
  if (!r.ok || !j) { const code = (j && j.error) || (r.status === 429 ? 'rate' : r.ok ? 'network' : 'server'); if (r.status === 401 && path !== 'login') user = null; throw Object.assign(new Error(code), { code, status: r.status }); }
  return j;
}
async function init() {
  if (!/^https?:$/.test(location.protocol)) return;
  try { const j = await api('me'); if (!('visibility' in j)) return; remote = true; take(j); } catch (e) { remote = !!e.status && e.status !== 404 && e.code !== 'network'; }
  await flush();
}
function take(j) { user = j.user; visibility = j.visibility; setup = !!j.setup; }
/* Results held back during a network failure, sent again when the same person next signs in */
async function flush() {
  if (!user) return; const left = [];
  for (const x of read(QUEUE)) { if (x.user !== user.id) { left.push(x); continue; } try { await send(x.id, x.rec); } catch (e) { if (!e.status || e.status >= 500 || e.status === 401 || e.status === 429) left.push(x); } }
  write(QUEUE, left);
}
const send = (id, rec) => id ? api(`attempts/${id}/finish`, 'PUT', rec) : api('attempts', 'POST', rec);
async function begin(x) {
  if (user) return (await api('attempts/start', 'POST', x)).id;
  const id = 'l' + Date.now(); write(LOCAL, [{ id, mode: 'exam', ...x, at: new Date().toISOString(), done: false, items: [], errors: [] }, ...read(LOCAL)].slice(0, 300)); return id;
}
async function finish(id, rec) {
  if (user) {
    try { await send(id, rec); return 'remote'; } catch (e) { write(QUEUE, [...read(QUEUE), { user: user ? user.id : null, id, rec }]); throw e; }
  }
  const a = read(LOCAL), old = a.find(x => x.id === id), x = { ...(old || { id: 'l' + Date.now(), at: new Date().toISOString() }), ...rec, done: true };
  if (!write(LOCAL, [x, ...a.filter(y => y !== old)].slice(0, 300))) throw new Error('storage'); return 'local';
}
function abandon(id) { if (user && id) api(`attempts/${id}/abandon`, 'POST', {}).catch(() => {}); }
const list = async id => user ? (await api('attempts' + (id ? `?user=${id}` : ''))).attempts : read(LOCAL);
const scope = () => visibility === 'department' ? tr('考核成绩全科登录的人都能看到。') : user && user.role === 'trainee' ? (user.teacher ? tr`考核成绩只有你和带教老师${user.teacher}能看到。` : tr('考核成绩目前只有你自己能看到，你还没有带教老师。')) : tr('考核成绩只有你自己能看到。');
window.Store = {
  init, api, begin, finish, abandon, list, scope, get remote() { return remote; }, get user() { return user; }, get visibility() { return visibility; }, get setup() { return setup; },
  async login(username, password) { take(await api('login', 'POST', { username, password })); await flush(); }, async logout() { await api('logout', 'POST', {}); user = null; }, async refresh() { take(await api('me')); },
  clearLocal() { write(LOCAL, []); }
};
})();
