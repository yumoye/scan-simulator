/* CT 成像计算：虚拟人体、定位像、剂量和噪声、对比剂到达时间、断层图像。单位：mm、HU、秒。
   坐标 x 向患者左侧，y 向背侧，z 向头侧，原点在体模一角。公式都是教学用近似。 */
(function (root) {
'use strict';
const N = 360;
/* 组织分组见 labels：1 体动脉 2 肺动脉 3 左心和肺静脉 4 上腔静脉和右心 5 下腔静脉 6 门静脉 7 肝 8 脾 9 肾皮质 10 肾髓质 11 胰腺 12 肠胃壁 13 心肌 14 脑 15 颅内动脉 17 甲状腺 18 膀胱 19 肺 */
async function pixels(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); if (onBytes) onBytes(value.length); }
  const b = await createImageBitmap(new Blob(parts, { type: r.headers.get('content-type') || '' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const W = b.width, out = new Uint8Array(W * b.height), band = 512, c = document.createElement('canvas'); c.width = W; c.height = band; const x = c.getContext('2d', { willReadFrequently: true });
  for (let y = 0; y < b.height; y += band) { x.clearRect(0, 0, W, band); x.drawImage(b, 0, -y); const h = Math.min(band, b.height - y), d = x.getImageData(0, 0, W, h).data; for (let i = 0, j = y * W; i < W * h; i++, j++) out[j] = d[i * 4]; }
  b.close(); return { a: out, W };
}
async function loadVolume(name, onBytes) {
  const m = await fetch(`ph/ct/${name}.json`).then(r => { if (!r.ok) throw new Error(name); return r.json(); });
  const [v, l] = await Promise.all([pixels(`ph/ct/${name}.webp`, onBytes), pixels(`ph/ct/${name}-l.png`, onBytes)]), [nx, ny, nz] = m.dim, raw = new Int16Array(nx * ny * nz), lab = new Uint8Array(nx * ny * nz), T = new Int16Array(256), [co, hu] = m.lut;
  for (let i = 0; i < 256; i++) { let k = 0; while (k < co.length - 2 && i > co[k + 1]) k++; T[i] = Math.round(hu[k] + (hu[k + 1] - hu[k]) * (i - co[k]) / (co[k + 1] - co[k])); }
  for (let k = 0; k < nz; k++) { const ox = (k % m.cols) * nx, oy = Math.floor(k / m.cols) * ny; for (let j = 0; j < ny; j++) { const s = (oy + j) * v.W + ox, d = (k * ny + j) * nx; for (let i = 0; i < nx; i++) { raw[d + i] = T[v.a[s + i]]; lab[d + i] = l.a[s + i]; } } }
  const H = { name, nx, ny, nz, vox: m.vox, raw, lab, size: [nx * m.vox, ny * m.vox, nz * m.vox] };
  return measure(H);
}
function measure(H) {                                          // 每层的水等效直径（cm）和体中心
  const { nx, ny, nz, raw } = H, m = H; H.dw = new Float32Array(nz); H.cen = [];
  for (let k = 0; k < nz; k++) { let s = 0, sx = 0, sy = 0, o = k * nx * ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) { const w = raw[o] + 1000; if (w > 60) { s += w; sx += w * i; sy += w * j; } } H.dw[k] = 2 * Math.sqrt(s / 1000 * m.vox * m.vox / Math.PI) / 10; H.cen.push(s ? [sx / s * m.vox, sy / s * m.vox] : [H.size[0] / 2, H.size[1] / 2]); }
  return H;
}
const dwAt = (H, z) => H.dw[Math.max(0, Math.min(H.nz - 1, Math.round(z / H.vox)))];

/* ---------- 剂量和噪声 ---------- */
const MU = kv => .205 * Math.pow(120 / kv, .25), OUT = kv => Math.pow(kv / 120, 2.6);
const KN = { sm: .75, st: 1, br: 1.05, lu: 2.6, bo: 3 };       // 各类重建算法的相对噪声
const SIG = 13.9;
/* 自动管电流：q 是标准体型的有效 mAs，随该层的水等效直径变化，再受最大 mA 限制 */
function mAs(H, p, z, R, e) { const want = p.q * Math.exp(MU(p.kv) * (dwAt(H, z) - R.dref) * .85) * (1 + .012 * Math.abs(e.off || 0) / 10 * (e.off > 0 ? 1 : -1)), cap = p.mamax * p.rot / p.pitch; return { v: Math.min(want, cap), cut: want > cap * 1.02 }; }
function sigma(H, p, z, R, e, kern = p.kern) {
  const off = 1 + Math.pow(Math.abs(e.off || 0) / 10, 1.3) * .055, D = dwAt(H, z);
  return SIG * KN[kern] * off * (1 - .09 * p.ir) * Math.sqrt(Math.exp(MU(p.kv) * D) / (mAs(H, p, z, R, e).v * OUT(p.kv) * p.thk));
}
function calc(H, p, R, e) {
  const lo = Math.min(p.z0, p.z1), hi = Math.max(p.z0, p.z1), len = hi - lo, speed = p.pitch * p.coll / p.rot, time = (len + p.coll) / speed; let s = 0, n = 0, cut = 0, sg = 0;
  for (let z = lo; z <= hi; z += 10) { const m = mAs(H, p, z, R, e); s += m.v; cut += m.cut; sg = Math.max(sg, sigma(H, p, z, R, e, 'st')); n++; }
  const eff = n ? s / n : 0, ctdi = eff * OUT(p.kv) * (R.head ? .17 : .068), errors = [], warn = [];
  if (len < 10) errors.push(tr('扫描范围太短。请拖动定位像上的起止线。'));
  if (cut / Math.max(1, n) > .15) warn.push(tr('部分层面需要的管电流超过上限，那里噪声会变大。可以提高最大 mA、降低螺距或延长旋转时间。'));
  if (p.inc > p.thk) warn.push(tr('层间隔大于层厚，层与层之间会漏掉组织。'));
  if (e.breath && time > e.hold) warn.push(tr`扫描要 ${time.toFixed(1)} 秒，患者最多能屏气 ${Math.round(e.hold)} 秒。`);
  return { len, speed, time, eff, ctdi, dlp: ctdi * (len + p.coll) / 10, noise: sg, n: Math.max(1, Math.round(len / p.inc)), errors, warn };
}

/* ---------- 对比剂 ---------- */
/* 用一串延迟和展宽近似各血管和器官的强化曲线，返回每 0.5 秒的 HU 增量（120 kV） */
const DT = .5, NT = 480;
const lag = (x, mean, sd) => { const k = Math.max(1, Math.round((mean / sd) ** 2)), a = Math.exp(-DT * k / mean); let y = x; for (let j = 0; j < k; j++) { const o = new Float32Array(NT); let s = 0; for (let i = 0; i < NT; i++) { s = s * a + y[i] * (1 - a); o[i] = s; } y = o; } return y; };
function curves(inj, slow = 1) {
  const g = inj.rate * inj.conc / 1000, T = inj.vol / inj.rate, x = new Float32Array(NT), pool = new Float32Array(NT); let tot = 0;
  for (let i = 0; i < NT; i++) { const t = i * DT; x[i] = t < T ? g : 0; if (t > 25 * slow && t - 25 * slow < T) tot += g * DT; pool[i] = tot * 4.1 * Math.exp(-Math.max(0, t - 25) / 260); }
  const F = 185, first = (m, s) => lag(x, m * slow, s * Math.sqrt(slow)).map(v => v * F), add = (a, b, k) => a.map((v, i) => v + b[i] * k), mul = (a, k) => a.map(v => v * k);
  const svc = add(lag(x, 4, 1.5).map(v => v * 520), pool, .9), stasis = inj.sal >= 20 ? 0 : 1;   // 没有盐水冲洗时，静脉里会残留浓的对比剂
  if (stasis) for (let i = 1; i < NT; i++) svc[i] = Math.max(svc[i], svc[i - 1] * .985);
  const pa = add(first(8, 2.6), pool, .85), lv = add(first(15, 4), pool, .92), ao = add(first(18, 5), pool, .95), por = lag(add(first(18, 5), pool, 1), 21 * slow, 9).map(v => v * .95), liv = lag(por, 16, 12).map((v, i) => v * .4 + ao[i] * .06);
  const cor = lag(ao, 5, 3).map(v => v * .75), med = lag(ao, 48, 20).map(v => v * .85), spl = lag(ao, 7, 4).map(v => v * .62), pan = lag(ao, 9, 5).map(v => v * .36), wall = lag(ao, 14, 8).map(v => v * .3), myo = lag(ao, 6, 4).map(v => v * .32), ivc = lag(ao, 45, 25).map(v => v * .75), z = new Float32Array(NT);
  return [z, ao, pa, lv, svc, ivc, por, liv, spl, cor, med, pan, wall, myo, mul(ao, .03), ao, z, mul(ao, .3), z, mul(pa, .02), mul(ao, .32), mul(ao, .12)];   // 20 富血供病灶 21 乏血供病灶
}
const KVI = { 70: 2, 80: 1.65, 100: 1.27, 120: 1, 140: .82 };    // 电压越低，碘越亮
const at = (c, t) => { const i = Math.max(0, Math.min(NT - 1.001, t / DT)), k = Math.floor(i); return c[k] + (c[k + 1] - c[k]) * (i - k); };
/* 从开始注射算起的扫描开始时间 */
function startTime(inj, C, p) {
  if (inj.mode === 'fix') return { t: inj.fix + (p.dl || 0), hit: true };
  const c = C[inj.roi]; for (let i = 20; i < 160; i++) if (c && c[i] * KVI[100] >= inj.thr) return { t: i * DT + inj.post + (p.dl || 0), trig: i * DT, hit: true };
  return { t: 80 + (p.dl || 0), hit: false };
}

/* ---------- 图像 ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function blur(a, w, h, s) { if (s < .15) return a; const r = Math.ceil(s * 2.5), k = []; let q = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * s * s)); k.push(v); q += v; } const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += a[y * w + Math.max(0, Math.min(w - 1, x + i))] * k[i + r]; t[y * w + x] = v / q; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += t[Math.max(0, Math.min(h - 1, y + i)) * w + x] * k[i + r]; o[y * w + x] = v / q; } return o; }
const noiseBank = {};
/* 预先算好的带通噪声，按重建算法取不同的纹理 */
function noise(kind, i) { const key = kind + (i % 6); if (noiseBank[key]) return noiseBank[key]; const r = rng(991 + i % 6 * 77 + kind.length * 13), M = 512, w = new Float32Array(M * M); for (let j = 0; j < w.length; j++) w[j] = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
  const [a, b] = { sharp: [.35, 1], std: [.8, 3], soft: [1.35, 4.5] }[kind], u = blur(w, M, M, a), v = blur(w, M, M, b); let s = 0; for (let j = 0; j < u.length; j++) { u[j] -= v[j]; s += u[j] * u[j]; } s = Math.sqrt(s / u.length); for (let j = 0; j < u.length; j++) u[j] /= s; return noiseBank[key] = u; }
/* 取样平面：o 为左上角，du、dv 为每像素的位移，n 为层面法向 */
function sample(H, o, du, dv, w, h, slabDir, slab, enh, les) {
  const { nx, ny, nz, vox, raw, lab } = H, out = new Float32Array(w * h), m = Math.max(1, Math.round(slab / 1.7)), nxy = nx * ny, iv = 1 / vox;
  for (let s = 0; s < m; s++) {
    const f = m > 1 ? ((s + .5) / m - .5) * slab : 0, bx = o[0] + slabDir[0] * f, by = o[1] + slabDir[1] * f, bz = o[2] + slabDir[2] * f;
    for (let j = 0; j < h; j++) {
      let X = (bx + dv[0] * j) * iv, Y = (by + dv[1] * j) * iv, Z = (bz + dv[2] * j) * iv; const ax = du[0] * iv, ay = du[1] * iv, az = du[2] * iv;
      for (let i = 0; i < w; i++, X += ax, Y += ay, Z += az) {
        const x0 = Math.floor(X), y0 = Math.floor(Y), z0 = Math.floor(Z); if (x0 < 0 || y0 < 0 || z0 < 0 || x0 >= nx - 1 || y0 >= ny - 1 || z0 >= nz - 1) { out[j * w + i] -= 1000; continue; }
        const fx = X - x0, fy = Y - y0, fz = Z - z0, p = z0 * nxy + y0 * nx + x0; let v = 0;
        for (let c = 0; c < 8; c++) { const q = p + (c & 1) + (c & 2 ? nx : 0) + (c & 4 ? nxy : 0), g = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? fz : 1 - fz); v += g * (raw[q] + (enh ? enh[lab[q]] : 0)); }
        if (les) for (const L of les) { const dx = X * vox - L.c[0], dy = Y * vox - L.c[1], dz = Z * vox - L.c[2], d = (dx / L.r[0]) ** 2 + (dy / L.r[1]) ** 2 + (dz / L.r[2]) ** 2; if (d < 1.25) { if (L.on && !L.on.includes(lab[p])) continue; const k = d < .8 ? 1 : (1.25 - d) / .45; v += ((L.hu + (enh && L.g ? enh[L.g] : 0)) - v) * k * (L.a ?? 1); } }
        out[j * w + i] += v;
      }
    }
  }
  if (m > 1) for (let i = 0; i < out.length; i++) out[i] /= m; return out;
}
const tiltBasis = (deg, yz) => { const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return { v: [0, c, -s], n: [0, s, c], yz }; };   // 正角度：前缘抬高
/* 第 i 层的中心位置（沿 z 的距离）和扫描到该层的时间 */
const zOf = (p, i) => { const lo = Math.min(p.z0, p.z1), hi = Math.max(p.z0, p.z1), n = Math.max(1, Math.round((hi - lo) / p.inc)); return hi - (i + .5) * (hi - lo) / n; };
/* 扫描开始后多久扫到位置 z。sc.raw 是原始数据的起止范围，只改重建范围时时间不变 */
function since(sc, z) { const p = sc.p, [lo, hi] = sc.raw || [Math.min(p.z0, p.z1), Math.max(p.z0, p.z1)]; return (p.dir === 'up' ? z - lo : hi - z) / (p.pitch * p.coll / p.rot); }
function enhAt(sc, z) {
  if (!sc.C) return null; const p = sc.p, t = sc.t0 + since(sc, z), k = KVI[p.kv]; return Float32Array.from({ length: 32 }, (_, i) => sc.C[i] ? at(sc.C[i], t) * k : 0);
}
function finish(sc, a, w, h, z, px, seed) {
  const p = sc.p, s = sigma(sc.H, p, z, sc.R, sc.env), sharp = p.kern === 'lu' || p.kern === 'bo';
  if (sharp) { const b = blur(a, w, h, 1.6 / px); for (let i = 0; i < a.length; i++) a[i] += (a[i] - b[i]) * 1.1; } else a = blur(a, w, h, (p.kern === 'sm' ? 1 : .45) / px);
  const nk = noise(sharp ? 'sharp' : p.ir >= 4 || p.kern === 'sm' ? 'soft' : 'std', seed), sh = (seed * 97) % 140, D = dwAt(sc.H, z), streak = Math.max(0, s / KN[p.kern] - 14) * .5, st = streak ? noise('std', seed + 3) : null;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, u = ((j + sh) % 512) * 512 + (i + sh) % 512; let v = s * nk[u]; if (st) v += streak * st[((j + sh) % 512) * 512 + ((i >> 4) + sh) % 512]; if (a[q] > -980) a[q] += v; else a[q] += v * .35; }
  return a;
}
/* 移动伪影：呼吸或头动造成的错位重影 */
function moving(sc, z) { const e = sc.env; if (e.breath) { const t = since(sc, z); if (e.nobreath) return 5; return t > e.hold ? Math.min(6, 2 + (t - e.hold) * .8) : 0; } return e.motion || 0; }
function axial(sc, i) {
  const { H, p } = sc, z = zOf(p, i), px = p.fov / N, B = tiltBasis(p.tilt || 0), c = [sc.c0[0] + p.cx, sc.c0[1] + p.cy, z], zc = [c[0], c[1], z];
  const o = [zc[0] - p.fov / 2, zc[1] - B.v[1] * p.fov / 2, zc[2] - B.v[2] * p.fov / 2], du = [px, 0, 0], dv = B.v.map(v => v * px), e = enhAt(sc, z), les = sc.env.lesions;
  let a = sample(H, o, du, dv, N, N, B.n, p.thk, e, les); const mv = moving(sc, z);
  if (mv) { const s = Math.sin(i * 1.7), b = sample(H, [o[0] + mv * .4 * s, o[1] + mv * .5, o[2] + mv * s], du, dv, N, N, B.n, p.thk, e, les); for (let k = 0; k < a.length; k++) a[k] = a[k] * .55 + b[k] * .45; }
  (sc.env.metal || []).forEach(m => { const d = Math.abs(z - m[2]); if (d > 9) return; const mx = (m[0] - o[0]) / px, my = (m[1] - o[1]) / (px * B.v[1]), g = 1 - d / 9; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x - mx, dy = y - my, r = Math.hypot(dx, dy), t = Math.atan2(dy, dx); if (r < 3) a[y * N + x] = 3000; else if (a[y * N + x] > -900 || r < 40) a[y * N + x] += g * 900 * Math.sin(t * 11 + 1) * Math.exp(-r / 70) * (1 + .5 * Math.sin(t * 29)); } });
  return finish(sc, a, N, N, z, px, i + sc.seed);
}
/* 冠状和矢状重组：层厚决定上下方向的清晰度 */
function mpr(sc, kind, pos) {
  const { H, p } = sc, lo = Math.min(p.z0, p.z1), hi = Math.max(p.z0, p.z1), px = Math.max(p.fov, hi - lo) / N, h = Math.max(8, Math.round((hi - lo) / px)), cor = kind === 'cor', c = [sc.c0[0] + p.cx, sc.c0[1] + p.cy], out = new Float32Array(N * h), step = Math.max(p.inc, px), rows = Math.ceil((hi - lo) / step), les = sc.env.lesions, strips = [];
  for (let r = 0; r <= rows; r++) { const z = hi - r * step, mv = moving(sc, z), s = Math.sin(r * 1.7) * mv; strips.push(sample(H, cor ? [c[0] - px * N / 2, c[1] + pos, z + s] : [c[0] + pos, c[1] - px * N / 2, z + s], cor ? [px, 0, 0] : [0, px, 0], [0, 0, 0], N, 1, [0, 0, 1], p.thk, enhAt(sc, z), les)); }
  for (let j = 0; j < h; j++) { const f = Math.min(rows - .001, j * px / step), k = Math.floor(f), t = f - k; for (let i = 0; i < N; i++) out[j * N + i] = Math.abs(i + .5 - N / 2) * px > p.fov / 2 ? -1000 : strips[k][i] * (1 - t) + strips[k + 1][i] * t; }
  return { a: finish(sc, out, N, h, (lo + hi) / 2, px, 7), h };
}
/* 定位像：沿前后或左右方向的投影 */
function scout(H, kind) {
  const { nx, ny, nz, raw } = H, w = kind === 'ap' ? nx : ny, out = new Float32Array(w * nz); let mx = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, o = (k * ny + j) * nx; i < nx; i++, o++) { const v = raw[o]; if (v > -950) out[(nz - 1 - k) * w + (kind === 'ap' ? i : j)] += (v + 1000) * (v > 200 ? 1.35 : 1); }
  for (let i = 0; i < out.length; i++) { out[i] = Math.log(1 + out[i] / 9000); if (out[i] > mx) mx = out[i]; } const lp = blur(out, w, nz, 14), in1 = Float32Array.from(lp).filter(v => v > mx * .45).sort(), md = in1[in1.length >> 1] || mx * .7; for (let i = 0; i < out.length; i++) out[i] = out[i] < .02 ? 0 : Math.max(0, .4 + (lp[i] - md) * .55 + (out[i] - lp[i]) * 2.1) * Math.min(1, out[i] / mx * 2.2); return { a: out, w, h: nz };
}
/* 绕左右轴转动体模，模拟收下颌。返回新体模，map 把原坐标换成新坐标 */
function tilted(H, deg) {
  const t = -deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), { nx, ny, nz, vox, raw, lab } = H, cy = (ny - 1) / 2, cz = (nz - 1) / 2, my = Math.ceil(ny * c + nz * Math.abs(s)), mz = Math.ceil(nz * c + ny * Math.abs(s)), R = new Int16Array(nx * my * mz).fill(-1000), L = new Uint8Array(nx * my * mz), nxy = nx * ny;
  for (let k = 0; k < mz; k++) for (let j = 0; j < my; j++) {
    const dy = j - (my - 1) / 2, dz = k - (mz - 1) / 2, y = cy + dy * c - dz * s, z = cz + dz * c + dy * s, y0 = Math.floor(y), z0 = Math.floor(z); if (y0 < 0 || z0 < 0 || y0 >= ny - 1 || z0 >= nz - 1) continue;
    const a = z0 * nxy + y0 * nx, fy = y - y0, fz = z - z0, o = (k * my + j) * nx, q = Math.round(z) * nxy + Math.round(y) * nx, w = [(1 - fy) * (1 - fz), fy * (1 - fz), (1 - fy) * fz, fy * fz];
    for (let i = 0; i < nx; i++) { R[o + i] = raw[a + i] * w[0] + raw[a + nx + i] * w[1] + raw[a + nxy + i] * w[2] + raw[a + nxy + nx + i] * w[3]; L[o + i] = lab[q + i]; }
  }
  return measure({ name: H.name, nx, ny: my, nz: mz, vox, raw: R, lab: L, size: [nx * vox, my * vox, mz * vox], map: p => { const y = p[1] / vox - cy, z = p[2] / vox - cz; return [p[0], ((y * c + z * s) + (my - 1) / 2) * vox, ((-y * s + z * c) + (mz - 1) / 2) * vox]; } });
}
/* 一段范围内组织的左右、前后边界；去掉边缘零星的像素 */
function bounds(H, lo, hi, test) {
  const { nx, ny, nz, vox } = H, X = new Float64Array(nx), Y = new Float64Array(ny); let n = 0;
  for (let k = Math.max(0, Math.ceil(lo / vox)); k <= Math.min(nz - 1, hi / vox); k += 3) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (test((k * ny + j) * nx + i)) { X[i]++; Y[j]++; n++; }
  const cut = a => { let l = 0, r = a.length - 1; const m = n / a.length * .04; while (l < r && a[l] < m) l++; while (r > l && a[r] < m) r--; return [l * vox, r * vox]; }; return [...cut(X), ...cut(Y)];
}
root.CTSim = { N, loadVolume, dwAt, calc, sigma, mAs, curves, startTime, at, axial, mpr, scout, zOf, enhAt, since, tilted, bounds, moving, KVI, KN, OUT, MU, SIG, blur, noise, rng, DT, tiltBasis, enhanced: (sc, g, z) => { const e = enhAt(sc, z); return e ? e[g] : 0; } };
})(typeof window !== 'undefined' ? window : globalThis);
