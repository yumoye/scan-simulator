/* MRI simulation shared by all regions. Coordinates: RAS in mm (+x right, +y front, +z up). Runs in the browser and in Node. */
(function (root) {
'use strict';
const N = 256;

/* ---------- Tissue parameters ----------
   White matter, grey matter and muscle T1/T2: measured by Stanisz et al. (see Sensors 2014, table 3).
   CSF, fat, T2* and ADC are teaching approximations. */
const TISSUE = {
  3: {
    wm: { T1: 1084, T2: 69, T2s: 50, PD: .70, ADC: .72 }, gm: { T1: 1820, T2: 99, T2s: 58, PD: .82, ADC: .82 },
    csf: { T1: 4300, T2: 2000, T2s: 600, PD: 1, ADC: 3 }, mus: { T1: 1412, T2: 50, T2s: 32, PD: .75, ADC: 1.5 },
    fat: { T1: 380, T2: 120, T2s: 35, PD: .9, ADC: .05 },
    infarct: { T1: 1900, T2: 112, T2s: 60, PD: .84, ADC: .38 }, wmh: { T1: 1650, T2: 150, T2s: 80, PD: .85, ADC: 1.05 }
  },
  1.5: {
    wm: { T1: 884, T2: 72, T2s: 66, PD: .70, ADC: .72 }, gm: { T1: 1124, T2: 95, T2s: 78, PD: .82, ADC: .82 },
    csf: { T1: 4200, T2: 2000, T2s: 900, PD: 1, ADC: 3 }, mus: { T1: 1008, T2: 44, T2s: 35, PD: .75, ADC: 1.5 },
    fat: { T1: 290, T2: 120, T2s: 50, PD: .9, ADC: .05 },
    infarct: { T1: 1350, T2: 108, T2s: 80, PD: .84, ADC: .38 }, wmh: { T1: 1250, T2: 150, T2s: 100, PD: .85, ADC: 1.05 }
  }
};

/* Tissues of the other regions. Cartilage, liver, kidney, spleen, pancreas, disc, cord, blood and others use rounded literature values as teaching approximations. */
Object.assign(TISSUE[3], {
  fluid: { T1: 4000, T2: 1200, T2s: 400, PD: 1, ADC: 2.8 }, disc: { T1: 1350, T2: 95, T2s: 40, PD: .85, ADC: 1.6 }, cord: { T1: 1050, T2: 78, T2s: 42, PD: .75, ADC: .9 },
  cart: { T1: 1240, T2: 40, T2s: 25, PD: .8, ADC: 1.3 }, liver: { T1: 809, T2: 42, T2s: 22, PD: .75, ADC: 1.1 }, spleen: { T1: 1328, T2: 61, T2s: 25, PD: .8, ADC: .8 },
  kidney: { T1: 1400, T2: 85, T2s: 45, PD: .8, ADC: 2 }, blood: { T1: 1650, T2: 150, T2s: 50, PD: .85, ADC: 3 }, organ: { T1: 1500, T2: 80, T2s: 35, PD: .8, ADC: 1.4 },
  panc: { T1: 725, T2: 43, T2s: 30, PD: .75, ADC: 1.3 }, brain: { T1: 1400, T2: 85, T2s: 53, PD: .76, ADC: .78 },
  tumor: { T1: 1500, T2: 100, T2s: 50, PD: .85, ADC: .85 }, edema: { T1: 1700, T2: 160, T2s: 60, PD: .85, ADC: 1.6 }, fibroid: { T1: 1300, T2: 38, T2s: 25, PD: .75, ADC: 1 }, scar: { T1: 900, T2: 25, T2s: 12, PD: .4, ADC: .8 }
});
for (const k in TISSUE[3]) if (!TISSUE[1.5][k]) { const t = TISSUE[3][k]; TISSUE[1.5][k] = { ...t, T1: t.T1 * .78, T2: t.T2 * 1.05, T2s: t.T2s * 1.4 }; }

/* ---------- Vectors ---------- */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function rotAbout(ax, deg, v) {           // Rodrigues rotation
  const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), d = dot(ax, v) * (1 - c);
  const x = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]];
  return [v[0] * c + x[0] * s + ax[0] * d, v[1] * c + x[1] * s + ax[1] * d, v[2] * c + x[2] * s + ax[2] * d];
}
const BASE = {
  tra: { u: [-1, 0, 0], v: [0, -1, 0], n: [0, 0, 1] },
  sag: { u: [0, -1, 0], v: [0, 0, -1], n: [1, 0, 0] },
  cor: { u: [-1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] }
};
/* Head pose: pitch nods, yaw turns, roll tilts */
function makePose(o) {
  const r = v => rotAbout([0, 0, 1], o.yaw || 0, rotAbout([0, 1, 0], o.roll || 0, rotAbout([1, 0, 0], o.pitch || 0, v)));
  return { ex: r([1, 0, 0]), ey: r([0, 1, 0]), ez: r([0, 0, 1]), t: o.t || [0, 0, 0] };
}
const toScan = (P, p) => [0, 1, 2].map(i => P.ex[i] * p[0] + P.ey[i] * p[1] + P.ez[i] * p[2] + P.t[i]);
const toHead = (P, q) => { const d = add(q, P.t, -1); return [dot(P.ex, d), dot(P.ey, d), dot(P.ez, d)]; };

/* ---------- Phantom files (greyscale PNG decoded directly, so that a canvas cannot alter the values) ---------- */
async function decodePNG(buf) {
  const b = new Uint8Array(buf), dv = new DataView(buf); let p = 8, w = 0, h = 0; const parts = [];
  while (p < b.length) {
    const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (type === 'IHDR') { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); }
    if (type === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const out = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    const f = raw[i++], o = y * w;
    for (let x = 0; x < w; x++, i++) {
      const a = x ? out[o + x - 1] : 0, up = y ? out[o + x - w] : 0, c = x && y ? out[o + x - w - 1] : 0; let v = raw[i];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const q = a + up - c, pa = Math.abs(q - a), pb = Math.abs(q - up), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      out[o + x] = v;
    }
  }
  return out;
}
async function loadPhantom(png, meta) {
  const d = await decodePNG(png), [x, y, z] = meta.dim, n = x * y * z;
  const ctr = {}; for (const k in meta.cov) ctr[k] = [0, 1, 2].map(i => { const v = meta.cov[k].map(b => b[i]).sort((a, b) => a - b), n = v.length; return (v[Math.floor(n * .02)] + v[Math.floor(n * .98)]) / 2; });
  return { ...meta, A: d.subarray(0, n), B: d.subarray(n, 2 * n), org: meta.origin, ctr };
}

/* ---------- Signal equations ---------- */
function signal(p, t) {
  const E = Math.exp;
  if (p.type === 'GRE' || p.type === 'LAVA' || p.type === 'TOF') {
    const a = p.fa * Math.PI / 180, e = E(-p.tr / t.T1);
    return t.PD * Math.sin(a) * (1 - e) / (1 - Math.cos(a) * e) * E(-p.te / t.T2s);
  }
  if (p.type === 'FLAIR') return Math.abs(t.PD * (1 - 2 * E(-p.ti / t.T1) + E(-p.tr / t.T1))) * E(-p.te / t.T2);
  if (p.type === 'DWI') return t.PD * (1 - E(-p.tr / t.T1)) * E(-p.te / t.T2) * E(-(p.bNow || 0) * t.ADC / 1000);
  if (p.type === 'SSFSE') return t.PD * E(-p.te / t.T2);        // Each slice is excited once, so there is no T1 saturation
  return t.PD * (1 - E(-p.tr / t.T1)) * E(-p.te / t.T2);
}
/* 3D TOF: blood is excited repeatedly after entering the slab and saturates as it moves up */
function inflow(p, mm) {
  const t = TISSUE[3].blood, a = p.fa * Math.PI / 180, c = Math.cos(a), e = Math.exp(-p.tr / t.T1), ss = (1 - e) / (1 - c * e), n = Math.max(0, mm) / (180 * p.tr / 1000);
  return t.PD * Math.sin(a) * (ss + (1 - ss) * Math.pow(Math.max(0, c * e), n)) * Math.exp(-p.te / t.T2s);
}
/* Total slices: a TOF is built from several slabs */
const count = p => p.type === 'TOF' ? p.slabs * p.nsl - (p.slabs - 1) * Math.min(p.ovl, p.nsl - 2) : p.nsl;
/* Displacement caused by breathing (mm) */
function respAmp(p, env, c) {
  if (!env.resp) return 0; const m = p.resp || 'free';
  if (m === 'bh') { const over = c.hold - (env.hold || 20); return over <= 0 ? .3 : Math.min(8, 2.2 + over * .4); }
  return m === 'rtr' ? 1.1 : 8;
}

/* ---------- Time, SNR and limits from the parameters ---------- */
const FAT_PPM = 3.5, GAMMA = 42.577;
function calc(p, env) {
  const r = { errors: [], warn: [] }, ro = 1000 / p.bw;
  const fovP = p.fov * p.pfov / 100, ny = Math.round(p.ny * p.pfov / 100);
  r.fovP = fovP; r.ny = ny; r.dr = p.fov / p.nx; r.dp = fovP / ny; r.vox = r.dr * r.dp * p.thk;
  const lines = Math.ceil(ny * (1 + p.os / 100) / p.pat) + (p.pat > 1 && p.type !== 'DWI' ? 16 : 0);
  r.lines = lines; r.fovAcq = fovP * (1 + p.os / 100);
  const n3 = p.type === 'LAVA' || p.type === 'TOF', R = env.r || {}; r.n = count(p);
  if (n3) {
    r.teMin = Math.ceil((ro / 2 + (p.type === 'TOF' ? 1.2 : .3)) * 10) / 10; r.teMax = 40; r.maxSl = r.n; r.shots = lines * p.nsl * (p.slabs || 1); r.trMin = Math.ceil((p.te + ro / 2 + 1) * 10) / 10;
    if (p.te < r.teMin) r.errors.push(tr`TE 不能短于 ${r.teMin} ms：带宽越低，读出越长。`);
    if (p.tr < r.trMin) r.errors.push(tr`TR 不能短于 ${r.trMin} ms。`);
  } else if (p.type === 'SSFSE') {
    r.esp = ro + 1.8; r.train = lines * .58 * r.esp; r.teMin = Math.ceil(r.esp * 8); r.teMax = Math.floor(r.train); r.shots = 1; r.maxSl = p.nsl;
    if (p.te < r.teMin) r.errors.push(tr`TE 不能短于 ${r.teMin} ms。`); if (p.te > r.teMax) r.errors.push(tr`TE 不能长于 ${r.teMax} ms。`);
    if (p.tr < r.train + 60) r.errors.push(tr`TR 不能短于 ${Math.ceil(r.train + 60)} ms，否则一层采不完。`);
  } else if (p.type === 'GRE') {
    r.teMin = Math.ceil(ro / 2 + 2); r.teMax = 80; r.maxSl = Math.floor(p.tr / (p.te + ro / 2 + 6)); r.shots = lines;
    if (p.te < r.teMin) r.errors.push(tr`TE 不能短于 ${r.teMin} ms：带宽越低，读出越长。`);
  } else if (p.type === 'DWI') {
    r.esp = .35 + p.nx * .0026; r.train = lines * r.esp;
    r.teMin = Math.ceil(30 + p.b * .018 + r.train * .28); r.teMax = 200;
    r.maxSl = Math.floor(p.tr / (p.te + r.train / 2 + 22)); r.shots = 1;
    if (p.te < r.teMin) r.errors.push(tr`TE 不能短于 ${r.teMin} ms：b 值和回波链决定了最短 TE。`);
  } else {
    r.esp = ro + 3.5; r.train = p.etl * r.esp; r.teMin = Math.ceil(r.esp); r.teMax = Math.floor(r.train);
    r.shots = Math.ceil(lines / p.etl);
    r.maxSl = Math.floor((p.tr - (p.type === 'FLAIR' ? p.ti : 0)) / (Math.max(r.train, p.te) + 12));
    if (p.te < r.teMin) r.errors.push(tr`TE 不能短于回波间隔 ${r.teMin} ms。可提高 Receiver Bandwidth。`);
    if (p.te > r.teMax) r.errors.push(tr`当前回波链最长只到 ${r.teMax} ms，TE 放不下。可增加 Echo Train Length。`);
    if (p.type === 'FLAIR' && p.ti >= p.tr) r.errors.push(tr('TI 必须短于 TR。'));
  }
  if (r.maxSl < 1) { r.errors.push(tr('TR 太短，一层都放不下。')); r.maxSl = 1; }
  r.passes = n3 || p.type === 'SSFSE' ? 1 : Math.ceil(p.nsl / r.maxSl);
  const trE = env.resp && p.resp === 'rtr' && !n3 && p.type !== 'SSFSE' ? Math.max(p.tr, Math.ceil(p.tr / 4000) * 4000) : p.tr;
  r.time = p.type === 'DWI' ? trE * (1 + 3 * p.nex + 1) * r.passes / 1000 : p.type === 'SSFSE' ? p.tr * p.nsl * p.nex / 1000 * (p.resp === 'rtr' ? 1.6 : 1) : trE * r.shots * p.nex * r.passes / 1000;
  r.hold = r.time / r.passes;
  if (env.resp && p.resp === 'bh') r.warn.push(tr`每次采集屏气约 ${Math.round(r.hold)} 秒${r.passes > 1 ? tr`，共 ${r.passes} 次屏气` : ''}。`);
  if (r.passes > 1) r.warn.push(tr`一次采集最多放 ${r.maxSl} 层，${p.nsl} 层需要 ${r.passes} 次采集（Acqs），时间随之成倍增加。`);
  r.fatHz = FAT_PPM * GAMMA * env.b0;
  r.shiftPx = p.type === 'DWI' ? r.fatHz * lines * r.esp / 1000 : r.fatHz / p.bw;
  const g = p.pat === 3 ? 1.35 : p.pat === 2 ? 1.1 : 1, avg = p.type === 'DWI' ? p.nex * 3 : p.nex;
  const bw = p.type === 'DWI' ? 1000 / (r.esp * .75) : p.bw;
  r.sigma = .0105 * (4.05 / r.vox) * Math.sqrt(bw / 200) / Math.sqrt(lines * avg * (n3 ? p.nsl : 1) / 256) * g * (3 / env.b0) * (R.noise || 1) * (env.coilBad ? 4 : 1);
  const T = TISSUE[env.b0], q = { ...p, bNow: p.type === 'DWI' ? p.b : 0 };
  r.S = {}; for (const k in T) r.S[k] = signal(q, T[k]);
  const ref = R.ref || ['gm', 'wm']; r.snr = (p.type === 'TOF' ? inflow(p, 10) : ref.reduce((a, k) => a + r.S[k], 0) / ref.length) / r.sigma;
  if (p.type === 'GRE' || p.type === 'DWI' || n3) r.sar = (R.sarK || 1) * .35 * (env.b0 / 3) ** 2;
  else if (p.type === 'SSFSE') r.sar = (R.sarK || 1) * 1.6 * (p.fa / 150) ** 2 * (r.train / r.esp / 90) * (1000 / p.tr);
  else r.sar = (R.sarK || 1) * 1.75 * (env.b0 / 3) ** 2 * (p.fa / 150) ** 2 * (p.etl * Math.min(p.nsl, r.maxSl) / (p.tr / 1000)) / 90;
  const lim = R.sarMax || 3.2; if (r.sar > lim) r.errors.push(tr`预计${R.sarName || tr('头部')} SAR ${r.sar.toFixed(1)} W/kg，超过 ${lim} W/kg。可延长 TR、减小 Flip Angle 或减少层数。`);
  return r;
}

/* ---------- FFT ---------- */
const COS = new Float64Array(N / 2), SIN = new Float64Array(N / 2), REV = new Uint16Array(N);
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N); }
for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < 8; b++) if (i >> b & 1) r |= 128 >> b; REV[i] = r; }
function fft1(re, im, o, st, inv) {
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { const a = o + i * st, b = o + j * st; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
  for (let len = 2; len <= N; len <<= 1) {
    const h = len >> 1, step = N / len;
    for (let i = 0; i < N; i += len) for (let k = 0; k < h; k++) {
      const c = COS[k * step], s = inv ? SIN[k * step] : -SIN[k * step], a = o + (i + k) * st, b = a + h * st;
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
}
function fft2(re, im, inv) { for (let i = 0; i < N; i++) fft1(re, im, i * N, 1, inv); for (let i = 0; i < N; i++) fft1(re, im, i, N, inv); }
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- Phantom sampling ---------- */
function luts(S, H) {
  const a = new Float32Array(256), bw = new Float32Array(256), bf = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    if (H && H.tis) { const k = H.tis[(i >> 4) - 1]; a[i] = k ? (i & 15) / 15 * S[k] : 0; } else a[i] = (i >> 4) / 15 * S.wm + (i & 15) / 15 * S.gm;
    if (i < 16) bw[i] = i / 15 * S.csf;
    else { bw[i] = Math.floor((i - 16) / 15) / 15 * S.mus; bf[i] = (i - 16) % 15 / 14 * S.fat; }
  }
  return { a, bw, bf };
}
/* Field inhomogeneity at air-tissue boundaries (head coordinates, Hz at 3T) */
const FIELD = [[0, 42, -30, 150, 17], [44, -28, -36, 110, 13], [-44, -28, -36, 110, 13]];
function fieldAt(h, b0, F) { let f = 0; for (const [x, y, z, a, s] of F) { const d = ((h[0] - x) ** 2 + (h[1] - y) ** 2 + (h[2] - z) ** 2) / (2 * s * s); if (d < 8) f += a * Math.exp(-d); } return f * b0 / 3; }
function lesionFrac(L, x, y, z) {
  const a = (x - L.c[0]) / L.r[0], b = (y - L.c[1]) / L.r[1], c = (z - L.c[2]) / L.r[2];
  const d = Math.sqrt(a * a + b * b + c * c) + .12 * Math.sin(x * .21 + y * .13) * Math.cos(y * .19 - z * .17);
  return d < .8 ? 1 : d > 1.1 ? 0 : (1.1 - d) / .3;
}

/* Sample on a plane: c0 is the top left corner, du/dv the step per pixel; results are added to out */
function sample(H, P, c0, du, dv, la, lb, out, w, opt) {
  const { A, B, dim: [nx, ny, nz], org, vox: vx } = H, iv = 1 / vx, gen = !!H.tis, em = /z-/.test(H.ext), ep = /z\+/.test(H.ext), sn = H.sens, zt = nz - 1.001, zl = org[2] - 70, zh = org[2] + nz * vx + 70, nxy = nx * ny, o = toHead(P, c0), M = v => [dot(P.ex, v), dot(P.ey, v), dot(P.ez, v)];
  const a = M(du), b = M(dv), les = opt.les, disp = opt.disp;
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
    let hx = o[0] + a[0] * k + b[0] * j, hy = o[1] + a[1] * k + b[1] * j, hz = o[2] + a[2] * k + b[2] * j;
    if (gen ? hz < zl || hz > zh : hx < -130 || hx > 130 || hy < -160 || hy > 130 || hz > 120 || hz < -170) continue;
    if (disp) { const s = disp(hx, hy, hz); if (s) { hx += s * opt.pd[0]; hy += s * opt.pd[1]; hz += s * opt.pd[2]; } }
    const x = (hx - org[0]) * iv, y = (hy - org[1]) * iv; let z = (hz - org[2]) * iv;
    if (z < 1 && em) z = 1; if (z > zt && ep) z = zt;   // Outside the data, repeat the last slice
    if (x < 0 || y < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1 || z < 0) continue;
    const xi = x | 0, yi = y | 0, zi = z | 0, fx = x - xi, fy = y - yi, fz = z - zi, q = zi * nxy + yi * nx + xi;
    const e = (1 - fx) * (1 - fy), f = fx * (1 - fy), g = (1 - fx) * fy, h = fx * fy, gz = 1 - fz, q2 = q + nxy;
    let s = gz * (e * (la[A[q]] + lb[B[q]]) + f * (la[A[q + 1]] + lb[B[q + 1]]) + g * (la[A[q + nx]] + lb[B[q + nx]]) + h * (la[A[q + nx + 1]] + lb[B[q + nx + 1]]))
      + fz * (e * (la[A[q2]] + lb[B[q2]]) + f * (la[A[q2 + 1]] + lb[B[q2 + 1]]) + g * (la[A[q2 + nx]] + lb[B[q2 + nx]]) + h * (la[A[q2 + nx + 1]] + lb[B[q2 + nx + 1]]));
    if (les && les.length && (A[q] || A[q + 1] || A[q + nx] || gen && B[q])) for (const L of les) { const t = lesionFrac(L, hx, hy, hz); if (t) s = s * (1 - t) + L.S * t; }
    if (sn) { const d = Math.sqrt(((hx - sn[0][0]) / sn[1][0]) ** 2 + ((hy - sn[0][1]) / sn[1][1]) ** 2 + ((hz - sn[0][2]) / sn[1][2]) ** 2); if (d > 1) s *= Math.max(0, 1 - (d - 1) * 2); }
    else if (hz < -80) s *= Math.max(0, 1 + (hz + 80) / 60);  // Signal falls off at the edge of the coil
    if (opt.mod) s *= opt.mod(hx, hy, hz);
    out[i] += s * w;
  }
}

/* Localizer: fixed fast T1-weighted images */
function localizer(H, view, pos, pose, env) {
  const b = BASE[view], fov = H.lfov || 280, px = fov / N, out = new Float32Array(N * N), LS = { wm: .8, gm: .55, csf: .18, mus: .42, fat: .95 };
  if (H.tis) for (const k in TISSUE[3]) LS[k] = Math.min(1.05, signal({ type: 'TSE', tr: 1500, te: 70 }, TISSUE[3][k]) * 3); if (H.tis) { LS.fat = .8; LS.blood *= .15; }
  const l = luts(LS, H);
  for (let i = 0; i < 256; i++) l.bw[i] += l.bf[i];
  const c0 = add(add(scale(b.n, pos), b.u, -fov / 2), b.v, -fov / 2);
  sample(H, pose, c0, scale(b.u, px), scale(b.v, px), l.a, l.bw, out, 1, { mod: metalMod(env, 'GRE', 200, 3) });
  const r = rng(pos * 31 + 7); for (let i = 0; i < out.length; i++) out[i] = Math.abs(out[i] + (r() + r() + r() - 1.5) * (env.coilBad ? .22 : .05));
  return out;
}
function metalMod(env, type, bw, b0) {
  if (!env.metal) return null; const m = env.metal;
  const R = (type === 'GRE' ? 24 : type === 'DWI' ? 38 : 13 * Math.sqrt(200 / bw)) * Math.sqrt(b0 / 3);
  return (x, y, z) => { const d = Math.sqrt((x - m[0]) ** 2 + (y - m[1]) ** 2 + (z - m[2]) ** 2) / R; return d < .85 ? .02 : d < 1 ? .02 + (d - .85) * 11 : d < 1.12 ? 1.7 : 1; };
}

/* Center of slice i in a slice group */
function sliceCenter(p, g, i) { return add(g.c, g.n, (i - (count(p) - 1) / 2) * p.thk * (1 + p.gap / 100)); }
function frame(p, g) {                    // Read-out and phase directions and their FOV
  const c = calc(p, { b0: 3 });
  return p.pdir === 'v' ? { rd: g.u, pd: g.v, fr: p.fov, fp: c.fovP, fu: p.fov, fv: c.fovP } : { rd: g.v, pd: g.u, fr: p.fov, fp: c.fovP, fu: c.fovP, fv: p.fov };
}

/* Image one slice. Returns an N x N image, rows along v, columns along u */
function scan(H, p, g, i, pose, env, seed, map) {
  if (p.type === 'DWI' && map === 'adc') {
    const s0 = scan(H, p, g, i, pose, env, seed, 'b0'), s1 = scan(H, p, g, i, pose, env, seed, 'dwi'), out = new Float32Array(N * N);
    for (let k = 0; k < out.length; k++) out[k] = s0[k] > .045 ? Math.max(0, Math.min(3.5, Math.log(s0[k] / Math.max(s1[k], 1e-4)) / p.b * 1000)) : 0;
    return out;
  }
  const c = calc(p, env), F = frame(p, g), T = TISSUE[env.b0], q = { ...p, bNow: p.type === 'DWI' && map !== 'b0' ? p.b : 0 };
  const S = {}; for (const k in T) S[k] = signal(q, T[k]);
  if (p.fs) S.fat *= p.type === 'TSE' ? .1 : .06;
  if (S.blood && !['GRE', 'LAVA', 'TOF'].includes(p.type)) S.blood *= .12;     // Flow voids in spin echo sequences
  if (p.type === 'TOF') {                       // Position of the slice in its slab sets blood saturation and the signal at slab edges
    const ov = Math.min(p.ovl, p.nsl - 2), st = p.nsl - ov, up = g.n[2] >= 0, k = up ? i : c.n - 1 - i; let sl = 0; while (sl < p.slabs - 1 && k >= sl * st + p.nsl - ov / 2) sl++;
    const u = k - sl * st, e = Math.min(u, p.nsl - 1 - u) / Math.max(1, p.nsl * .13), pf = e >= 1 ? 1 : .35 + .65 * e;
    S.blood = inflow(p, (u + .5) * p.thk); for (const t in S) S[t] *= pf;
  }
  const l = luts(S, H), zero = new Float32Array(256), les = (env.lesions || []).map(L => ({ ...L, S: S[L.t] }));
  const gen = !!H.tis, les0 = les.map(L => ({ ...L, S: 0 }));
  const re = new Float64Array(N * N), im = new Float64Array(N * N), buf = new Float32Array(N * N);
  const sr = F.fr / N, sp = F.fp / N, ctr = sliceCenter(p, g, i), ns = p.thk >= 4 ? 4 : p.thk > 2 ? 3 : p.thk > 1.4 ? 2 : 1;
  const ra = respAmp(p, env, c), r0 = rng(seed * 31 + i * 977), FD = env.field || (H.tis ? [] : FIELD);
  if (ra > 2 && (p.type === 'SSFSE' || p.type === 'DWI')) ctr[2] += (r0() - .5) * 2 * ra;
  const pdH = [dot(pose.ex, F.pd), dot(pose.ey, F.pd), dot(pose.ez, F.pd)];
  const shiftMM = p.type === 'DWI' ? c.shiftPx * c.dp / (1 + p.os / 100) : c.shiftPx * c.dr;
  const mm = metalMod(env, p.type, p.bw, env.b0), kD = p.type === 'GRE' ? 1 : p.type === 'LAVA' || p.type === 'TOF' ? .4 : p.type === 'DWI' ? .06 : .01;
  const mod = (x, y, z) => { const f = fieldAt([x, y, z], env.b0, FD); let m = f > 1 ? Math.exp(-p.te / 1000 * 6.283 * f * p.thk / 25 * kD) : 1; return mm ? m * mm(x, y, z) : m; };
  let disp = null;
  if (p.type === 'DWI') { const k = c.lines * c.esp / 1000 * c.dp / (1 + p.os / 100); disp = (x, y, z) => { const f = fieldAt([x, y, z], env.b0, FD); return f > 1 ? f * k * .6 : 0; }; }
  for (let s = 0; s < ns; s++) for (let w = -1; w <= 1; w++) {
    if (w && c.fovAcq > 330) continue;
    let o = add(ctr, g.n, ((s + .5) / ns - .5) * p.thk);
    o = add(add(o, F.rd, -F.fr / 2), F.pd, -F.fp / 2 + w * c.fovAcq);
    const opt = { mod, disp, pd: pdH };
    sample(H, pose, o, scale(F.rd, sr), scale(F.pd, sp), l.a, l.bw, buf, 1 / ns, { ...opt, les });
    if (S.fat > .002) sample(H, pose, p.type === 'DWI' ? add(o, F.pd, shiftMM) : add(o, F.rd, shiftMM), scale(F.rd, sr), scale(F.pd, sp), zero, l.bf, buf, 1 / ns, { ...opt, les: gen ? les0 : null });
  }
  for (let k = 0; k < buf.length; k++) re[k] = buf[k];
  fft2(re, im, false);
  /* k-space: matrix truncation, echo train decay, motion, noise. Rows are phase encoding */
  const r = rng(seed * 7919 + i * 104729 + (map === 'dwi' ? 13 : 0)), gs = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2831853 * r());
  const nx = Math.min(N, p.nx), ny = Math.min(N, c.ny), sk = c.sigma * N * N / Math.sqrt(nx * ny);
  const tse = p.type === 'TSE' || p.type === 'FLAIR', ss = p.type === 'SSFSE', nsh = ss ? 1 : tse ? Math.max(1, Math.round(c.ny / p.etl)) : p.type === 'GRE' || p.type === 'LAVA' || p.type === 'TOF' ? c.ny : 1;
  const mot = []; let a = 0, b = 0;
  for (let s = 0; s < nsh; s++) {
    if (r() < .16) { a = (r() - .5) * 2; b = (r() - .5) * 2; }
    const k = env.motion / Math.sqrt(p.nex); const br = nsh > 1 ? ra * Math.pow(Math.abs(Math.sin(s * (p.type === 'TSE' || p.type === 'FLAIR' ? 2.1 : .12) + 1)), 2) : 0, bv = [0, -br * .45, -br];
    mot.push([(a + .25 * Math.sin(s * .9)) * k + dot(bv, F.rd), (b + .25 * Math.sin(s * 1.3 + 1)) * k + dot(bv, F.pd)]);
  }
  const mid = Math.floor(ny / 2 / nsh);
  for (let j = 0; j < N; j++) {
    const ky = j < N / 2 ? j : j - N, ln = ky + Math.floor(ny / 2), keepY = ln >= 0 && ln < ny;
    let wt = 1; if (tse && keepY) { const t = Math.max(c.esp, Math.min(c.train, p.te + (Math.floor(ln / nsh) - mid) * c.esp)); wt = Math.exp(-(t - p.te) / 95); }
    if (ss && keepY) { const t = Math.max(c.esp, Math.min(c.train, p.te + (ln - ny / 2) * c.esp / (p.pat || 1))); wt = Math.exp(-(t - p.te) / 160); }
    const m = keepY ? mot[ln % nsh] : [0, 0];
    for (let k = 0; k < N; k++) {
      const kx = k < N / 2 ? k : k - N, q = j * N + k;
      if (!keepY || kx < -nx / 2 || kx >= nx / 2) { re[q] = im[q] = 0; continue; }
      const ph = -6.2831853 * (kx * m[0] / F.fr + ky * m[1] / F.fp), cs = Math.cos(ph) * wt, sn = Math.sin(ph) * wt, x = re[q], y = im[q];
      re[q] = x * cs - y * sn + gs() * sk; im[q] = x * sn + y * cs + gs() * sk;
    }
  }
  fft2(re, im, true);
  const out = new Float32Array(N * N), inv = 1 / (N * N);
  for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) out[p.pdir === 'v' ? j * N + k : k * N + j] = Math.hypot(re[j * N + k], im[j * N + k]) * inv;
  return out;
}

/* ---------- Geometry and quality checks ---------- */
/* tgt: {n, u} are the target slice normal and row direction in phantom coordinates; cov lists the points to cover */
function assess(H, p, g, pose, env, tgt, cov, ok) {
  const c = calc(p, env), F = frame(p, g), half = (c.n * p.thk + (c.n - 1) * p.thk * p.gap / 100) / 2, V = v => add(toScan(pose, v), pose.t, -1);
  const deg = x => Math.acos(Math.min(1, Math.abs(x))) * 180 / Math.PI, pts = H.cov[cov];
  const tilt = deg(dot(g.n, V(tgt.n))), ux = V(tgt.u), un = add(ux, g.n, -dot(ux, g.n)), ul = Math.hypot(...un) || 1, spin = Math.min(deg(dot(g.u, un) / ul), deg(dot(g.v, un) / ul));
  let cv = 0, fold = 0, nb = 0;
  for (const b of pts) { const d = add(toScan(pose, b), g.c, -1); if (Math.abs(dot(d, g.n)) <= half && Math.abs(dot(d, F.rd)) <= F.fr / 2 && Math.abs(dot(d, F.pd)) <= F.fp / 2) cv++; }
  for (const b of H.skin) {
    const d = add(toScan(pose, b), g.c, -1); if (Math.abs(dot(d, g.n)) > half || Math.abs(dot(d, F.rd)) > F.fr / 2) continue; nb++;
    const y = Math.abs(dot(d, F.pd)); if (y > c.fovAcq / 2 && Math.abs(y - c.fovAcq) < F.fp / 2) fold++;
  }
  const single = p.type === 'DWI' || p.type === 'SSFSE', ra = respAmp(p, env, c);
  const motion = !single && (env.motion / Math.sqrt(p.nex) > .7 || ra > 2) || single && ra > 2;
  return { tilt, spin, cover: cv / pts.length, fold: nb ? fold / nb : 0, snr: c.snr, vox: [c.dr, c.dp], time: c.time, contrast: ok(c.S, p, inflow), motion, calc: c };
}

root.Sim = { N, TISSUE, BASE, add, dot, scale, rotAbout, makePose, toScan, toHead, loadPhantom, signal, inflow, count, calc, localizer, scan, sliceCenter, frame, assess };
})(typeof window !== 'undefined' ? window : globalThis);

