/* Teaching mode: work out the next step from the current state, say what to do and why, and highlight the control. */
(function () {
'use strict';
const { add, dot, rotAbout } = Sim, M = () => window.MRI, S = () => window.MRI.S;
const teaching = () => window.MRI && S() && S().mode === 'teach' && !S().done;
const allAsked = () => M().asks().every(a => S().asked.includes(a.k));
const setupOK = () => S().coil === M().reg().coil[0][0] && S().mark === M().reg().mark[0][0];
const prepDone = () => setupOK() && DATA.PREP.every(x => S().prep.includes(x.k));
const VN = () => ({ sag: tr('矢状'), cor: tr('冠状'), tra: tr('横轴') });

/* Deviation of the current slice group from the target; find the localizer where rotating helps most */
function errOf(g, t) {
  const deg = x => Math.acos(Math.min(1, Math.abs(x))) * 180 / Math.PI, un = add(t.u, g.n, -dot(t.u, g.n)), l = Math.hypot(...un) || 1;
  return [deg(dot(g.n, t.n)), Math.min(deg(dot(g.u, un) / l), deg(dot(g.v, un) / l))];
}
function turn(q) {
  const t = M().target(q), sum = g => { const [a, b] = errOf(g, t); return a * a + b * b; }, now = sum(q.g); let best = null;
  for (const v of ['tra', 'sag', 'cor']) {
    const n = Sim.BASE[v].n, ax = v === 'cor' ? n.map(x => -x) : n;
    for (let d = -40; d <= 40; d++) { if (!d) continue; const g = {}; for (const k of ['u', 'v', 'n']) g[k] = rotAbout(ax, d, q.g[k]); const e = sum(g); if (e < now && (!best || e < best.e - 1e-6)) best = { v, d, e }; }
  }
  return best;
}
const caps = s => s.replace(/^./, c => c.toUpperCase());
/* Controls to change to get from the current parameters to those in `to` */
function diffs(q, to) {
  const V = M().V, val = (x, p) => { const v = x.get(p); if (!x.opts) return v + (x.unit ? ' ' + x.unit : ''); const o = x.opts(p, q.g).find(y => String(y[0]) === String(v)); return o ? tr(o[1]) : v; };
  const d = Object.entries(V.tabs).flatMap(([t, l]) => l.filter(x => (!x.only || x.only.includes(q.p.type)) && (!x.resp || M().reg().resp) && x.get(q.p) !== x.get(to)).map(x => ({ t, x, v: val(x, to), name: x.lab ? x.lab(q.p, q.g) : x.label })));
  return { list: d, sel: !d.length ? null : S().side !== 'par' ? '[data-side=par]' : S().tab === d[0].t ? '#p-' + d[0].x.k : `[data-tab="${d[0].t}"]` };
}
/* Parameters that differ from the default protocol: text and position of the first one */
function changed(q) {
  const d = diffs(q, M().seqOf(q).p); if (!d.list.length) return {};
  return { text: tr`与默认方案不同的参数：${d.list.map(y => tr`${tr(y.t)} 页的 ${y.name}，默认 ${y.v}`).join(tr('；'))}${tr('。')}`, sel: d.sel };
}
/* When the defaults do not suit this patient, find the smallest change that leaves no problem */
function suggest(q) {
  const p = q.p, one = [{ resp: 'rtr' }, ...[10, 20, 30, 40, 60, 80, 100].map(k => ({ os: Math.min(140, p.os + k) })), { pat: 2 }, { pat: 3 }, ...[1, 2, 3].map(k => ({ nex: p.nex + k })), ...[.85, .7, .55].map(k => ({ ny: Math.max(64, Math.round(p.ny * k / 8) * 8) })), ...[.85, .7].map(k => ({ nsl: Math.round(p.nsl * k), thk: Math.round(p.thk / k * 10) / 10 }))];
  const ok = c => { const r = { ...p, ...c }, e = M().env(), t = M().truth({ p: r, g: q.g, pose: M().pose(), env: e }); return !Sim.calc(r, e).errors.length && !t.f.some(x => x !== 'tilt' && !(x === 'motion' && M().kase().motion > 1)); };
  let hit = one.find(ok); for (let i = 0; !hit && i < one.length; i++) hit = one.slice(i + 1).map(y => ({ ...one[i], ...y })).find(ok);
  if (!hit) return {}; const d = diffs(q, { ...p, ...hit });
  return { text: tr`可以这样改：${d.list.map(y => tr`${tr(y.t)} 页的 ${y.name} 改为 ${y.v}`).join(tr('；'))}${tr('。')}`, sel: d.sel };
}
/* Parameters to change in the current sequence */
function paramAdvice(q, now) {
  const E = M().env(), c = Sim.calc(q.p, E), out = c.errors.map(M().L), f = now.f.filter(x => ['contrast', 'fold', 'noise', 'blur', 'motion'].includes(x) && !(x === 'motion' && M().kase().motion > 1));
  if (!c.errors.length) f.forEach(k => out.push(M().fname(k) + tr('。') + M().fix(k)));
  if (!out.length) return null;
  const d0 = changed(q), d = d0.text ? d0 : suggest(q); if (d.text) out.push(d.text);
  return { text: out, sel: d.sel || '#body .par' };
}
function step() {
  const m = M(), s = S(), c = m.kase(), R = m.reg(), Q = m.asks(), left = Q.filter(a => !s.asked.includes(a.k));
  const order = c.first ? [c.first, ...c.need.filter(k => k !== c.first)] : c.need, total = 5 + order.length * 4, P = (n, title, how, why, sel) => ({ n, total, title, how: [].concat(how), why, sel });
  if (s.step === 'intake' || !s.decision) {
    if (left.length) return P(1, '逐项询问患者', tr`点开每个问题，读完回答。还剩 ${left.length} 项。`, tr('书面问卷常有遗漏。植入物、体内金属和怀孕这几项，必须当面再问一遍。'), `[data-ask=${left[0].k}]`);
    return c.ok ? P(2, '决定能不能进扫描间', tr('回答里没有禁止扫描的情况。身上的金属物品会在下一步取下。点“可以进入扫描间”。'), tr('先排除危险，再开始摆位。'), '#go') : P(2, '决定能不能进扫描间', tr('有一项回答说明情况还没有查清。请先不要让患者进入，继续核实。'), c.why, '#hold');
  }
  if (s.step === 'prep' || !prepDone()) {
    const go = s.step === 'prep' ? '' : tr('先回到“摆位”。');
    if (s.coil !== R.coil[0][0]) return P(3, '选择接收线圈', go + tr`选${R.coil[0][1]}。`, tr('专用线圈离扫描部位近，噪声小得多。'), s.step === 'prep' ? `[data-set=coil][data-v=${R.coil[0][0]}]` : '[data-go=prep]');
    if (s.mark !== R.mark[0][0]) return P(3, '对准定位灯', go + tr`把定位灯对准${R.mark[0][1]}。`, tr('扫描部位要在磁体中心，那里磁场最均匀，线圈信号也最强。'), s.step === 'prep' ? `[data-set=mark][data-v=${R.mark[0][0]}]` : '[data-go=prep]');
    const x = DATA.PREP.filter(y => !s.prep.includes(y.k)).map(m.prepText);
    if (x.length) return P(4, '完成进磁体前的准备', go + tr`${x[0].t}。做完后打勾，还剩 ${x.length} 项。`, x[0].why, s.step === 'prep' ? '#prep-' + x[0].k : '[data-go=prep]');
    return P(4, '送入磁体', tr('准备都做完了，点“送入磁体”。'), tr('送入前再看一眼患者的手、脚和导线。'), '#toscan');
  }
  if (!s.loc) return P(5, '扫描定位像', tr`点“${m.V.loc}”。`, tr('先得到三个方向的低分辨率图像，后面的层面都在它上面定。'), '#loc');
  for (let i = 0; i < order.length; i++) {
    const k = order[i], q = s.queue.filter(x => x.key === k).pop(); if (!q) continue;
    const n = 6 + i * 4, name = m.sname(k), last = q.scans[q.scans.length - 1], T = (a, b, c2, d) => ({ ...P(a, b, c2, d[0], d[1]), name });
    const flaws = last ? m.truth(last).f.filter(x => !(x === 'motion' && c.motion > 1)) : null;
    if (last && last.qc && !flaws.length) continue;
    if (s.sel !== q.id) return T(n, last && !last.qc ? '判断图像' : '选中序列', tr`在序列列表里点 ${name}。`, [c.first === k && !last ? tr('这条序列最能回答这次检查的问题，所以先做。') : tr('一次只调整一条序列。'), `[data-q="${q.id}"]`]);
    if (last && !last.qc) return T(n + 3, '判断图像', tr('用滑块翻完全部层面，选出看到的问题，没有问题就选“没有问题”，再提交判断。'), [tr('患者离开前发现问题，才来得及重扫。'), s.side === 'qc' ? '#judge' : '[data-side=qc]']);
    const now = m.truth({ p: q.p, g: q.g, pose: m.pose(), env: m.env() }), redo = last ? [tr`上一次图像的问题：${flaws.map(m.fname).join(tr('、'))}。改好后重新扫描。`] : [];
    if (now.a.tilt > 4 || now.a.spin > 4) {
      const t = turn(q), others = s.queue.filter(o => o !== q && m.seqOf(o).view === m.seqOf(q).view && o.scans.length && errOf(o.g, m.target(q)).every(x => x <= 4));
      return T(n, '转动层组', [...redo, t ? tr`在${VN()[t.v]}定位像上，让黄线与青色虚线平行：${t.d > 0 ? tr('顺时针 ↻') : tr('逆时针 ↺')} 约 ${Math.abs(t.d)} 度。可以拖动两端圆点，也可以点转动按钮。` : tr('让黄线与青色虚线平行。'), tr`现在偏差 ${Math.max(now.a.tilt, now.a.spin).toFixed(0)}°，要在 4° 以内。`, ...(others.length ? [tr`也可以选中 ${m.sname(others[0].key)}，点“复制定位”，再回到这条序列。`] : [])], [m.fix('tilt'), t ? `.vp[data-v=${t.v}] [data-rot="${Math.sign(t.d)}"]` : '#views']);
    }
    if (now.a.cover < .95) {        // If the position is right and the defaults would do, the problem is in the parameters, not the position
      const d = changed(q), ref = m.truth({ p: m.seqOf(q).p, g: q.g, pose: m.pose(), env: m.env() });
      if (d.text && ref.a.cover >= .95) return T(n + 2, '检查参数', [...redo, tr`现在${m.reg().body}覆盖 ${Math.round(now.a.cover * 100)}%，要达到 95%。`, d.text], [m.fix('cover'), d.sel]);
    }
    if (now.a.cover < .95) return T(n + 1, '放好范围', [...redo, tr('把黄线中心拖到青色虚线中间。位置对了仍然不够时，增加层数、层厚或视野。'), tr`现在${m.reg().body}覆盖 ${Math.round(now.a.cover * 100)}%，要达到 95%。`], [m.fix('cover'), '#views']);
    const adv = paramAdvice(q, now); if (adv) return T(n + 2, '检查参数', [...redo, ...adv.text], [tr('扫描前先看时间、信噪比、SAR 和红色提示。'), S().side === 'par' ? adv.sel : '[data-side=par]']);
    if (m.V.save && !q.saved) return T(n + 3, '保存处方', [...redo, tr`位置和参数都合适，点 ${m.V.save}。`], [tr('在 GE 的操作台上，保存处方后才能扫描。'), '#saverx']);
    return T(n + 3, '开始扫描', [...redo, tr`位置和参数都合适，点 ${m.V.run}。扫描时间在这里会加快播放。`], [c.motion > 1 ? tr('患者容易动，扫描前再提醒一次保持不动。') : tr('扫描时留意患者的呼叫。'), '#run']);
  }
  return P(total, '结束检查', tr('需要的序列都合格了，点“结束并评分”。'), tr('结束前确认该做的序列都做完，图像都看过。'), '#finish');
}
let timer = null;
function draw() {
  document.querySelectorAll('.point').forEach(e => e.classList.remove('point')); if (!teaching()) return;
  const el = document.querySelector('#guide'), t = step(); if (!el) return;
  const pct = Math.round((t.n - 1) / t.total * 100);
  el.className = 'guide'; el.innerHTML = `<div class="gh"><b>${tr('教学')}</b><span class="num">${tr`第 ${Math.min(t.n, t.total)} 步，共 ${t.total} 步`}</span></div><div class="t"><i style="width:${pct}%"></i></div><div role="status"><h2>${tr(t.title)}</h2>${t.name ? `<p class="gn">${t.name}</p>` : ''}${t.how.map(x => `<p>${x}</p>`).join('')}</div><p class="mut">${tr`为什么：${t.why}`}</p><button id="solo">${tr('改为自己练习')}</button>`;
  document.querySelector('#solo').onclick = () => { M().setMode('practice'); S().mode = 'practice'; S().hint = true; M().draw(); };
  const p = t.sel && document.querySelector(t.sel); if (p) (p.matches('input[type=checkbox]') ? p.closest('.chk') : p.matches('.par input,.par select') ? p.closest('.par') : p).classList.add('point');
}
window.Guide = { draw, step, allAsked, prepDone, turn, soon() { clearTimeout(timer); timer = setTimeout(draw, 160); } };
})();
