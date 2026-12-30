/* X-ray imaging model: cone-beam projection through the CT phantom, then scatter, noise and digital processing. Units: mm, kV, mAs. All formulas are teaching approximations.
   g: box target range [x0,x1,y0,y1,z0,z1], dir projection ap/pa/lat; p: cz central ray height, cx offset, rot patient rotation, ang tube tilt towards the head, sid, fw and fh field size at the detector. */
(function (root) {
'use strict';
const DIR = { ap: [[0, 1, 0], [1, 0, 0]], pa: [[0, -1, 0], [1, 0, 0]], lat: [[1, 0, 0], [0, 1, 0]] }, DET = 430;
const turn = (v, t) => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t), v[2]];
/* The diaphragm rises on expiration: convert projection height to phantom height */
function warp(H, ex) { const t = new Float32Array(H.nz + 2); for (let k = 0; k < t.length; k++) { const z = k * H.vox, s = (a, b) => { const x = Math.max(0, Math.min(1, (z - a) / (b - a))); return x * x * (3 - 2 * x); }; t[k] = (z - (ex ? 34 * s(210, 330) * (1 - s(470, 640)) : 0)) / H.vox; } return t; }
/* Geometry of tube, detector and body */
function geom(H, g, p) {
  const [d0, u0] = DIR[g.dir], t = (p.rot || 0) * Math.PI / 180, d = turn(d0, t), u = turn(u0, t), b = g.box, m = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2], a = (p.ang || 0) * Math.PI / 180, c = [m[0] + u[0] * p.cx, m[1] + u[1] * p.cx, p.cz], L = g.back, dd = [d[0] * Math.cos(a), d[1] * Math.cos(a), Math.sin(a)], sid = p.sid * 10;
  return { d, u, c, L, S: c.map((v, i) => v - dd[i] * (sid - L)), D: c.map((v, i) => v + dd[i] * L / Math.cos(a)), mag: sid / (sid - L), sid };
}
/* Projection: soft tissue thickness and extra bone along each pixel's ray (cm water equivalent) */
function project(H, g, p, w, h, fw = p.fw, fh = p.fh) {
  const G = geom(H, g, p), { nx, ny, nz, vox, raw } = H, nxy = nx * ny, soft = new Float32Array(w * h), bone = new Float32Array(w * h), W = warp(H, p.resp !== 'in' && H.name === 'trunk'), xd = Math.abs(G.d[0]) > Math.abs(G.d[1]), nm = xd ? nx : ny, no = xd ? ny : nx, sm = xd ? 1 : nx, so = xd ? nx : 1, iv = 1 / vox;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = ((i + .5) / w - .5) * fw, b = (.5 - (j + .5) / h) * fh, P = [G.D[0] + G.u[0] * a, G.D[1] + G.u[1] * a, G.D[2] + b], r = [P[0] - G.S[0], P[1] - G.S[1], P[2] - G.S[2]], len = Math.hypot(...r), rm = xd ? r[0] : r[1], ro = xd ? r[1] : r[0], k = ro / rm, kz = r[2] / rm, step = vox * len / Math.abs(rm) / 10;
    let O = ((xd ? G.S[1] : G.S[0]) + k * (0 - (xd ? G.S[0] : G.S[1]))) * iv, Z = (G.S[2] + kz * (0 - (xd ? G.S[0] : G.S[1]))) * iv, s = 0, q = 0;
    for (let m = 0; m < nm; m++, O += k, Z += kz) {
      if (O < 0 || O >= no - 1 || Z < 0 || Z >= nz - 1) continue; const zi = Z | 0, z = W[zi] + (W[zi + 1] - W[zi]) * (Z - zi), z0 = z | 0, o0 = O | 0; if (z0 < 0 || z0 >= nz - 1) continue;
      const fo = O - o0, fz = z - z0, e = z0 * nxy + m * sm + o0 * so, v = (raw[e] * (1 - fo) + raw[e + so] * fo) * (1 - fz) + (raw[e + nxy] * (1 - fo) + raw[e + nxy + so] * fo) * fz;
      if (v > -960) { s += v > 100 ? 1100 : v + 1000; if (v > 130) q += v - 130; }
    }
    soft[j * w + i] = s * step / 1000 * (g.fat || 1); bone[j * w + i] = q * step / 1000;
  }
  return { soft, bone, w, h, G, fw, fh };
}
const muS = kv => .205 * Math.pow(80 / kv, .33), muB = kv => .4 * Math.pow(65 / kv, 1.45), OUT = kv => Math.pow(kv / 80, 2.3);
/* Detector signal per mAs: primary plus scatter */
function signal(pr, p) {
  const n = pr.soft.length, T = new Float32Array(n), a = muS(p.kv), b = muB(p.kv); let th = 0, c = 0; for (let i = 0; i < n; i++) { T[i] = Math.exp(-(a * pr.soft[i] + b * pr.bone[i])); if (pr.soft[i] > 1) { th += pr.soft[i]; c++; } }
  th = c ? th / c : 0; const spr = Math.min(6, .0046 * th * Math.sqrt(pr.fw * pr.fh / 100)), f = Math.max(1, Math.round(pr.w / 60)), lw = Math.ceil(pr.w / f), lh = Math.ceil(pr.h / f), lo = new Float32Array(lw * lh), q = p.grid ? [.7, .13] : [1, 1], x0 = 50 * OUT(p.kv) * (100 / p.sid) ** 2;
  for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) { const y = Math.min(pr.h - 1, j * f), x = Math.min(pr.w - 1, i * f), o = y * pr.w + x; lo[j * lw + i] = pr.soft[o] > .5 ? T[o] : Math.min(T[o], .25); }
  const bl = root.CTSim.blur(lo, lw, lh, lw * .13), out = new Float32Array(n), sc = new Float32Array(n);
  for (let j = 0; j < pr.h; j++) for (let i = 0; i < pr.w; i++) { const o = j * pr.w + i, y = Math.min(lh - 1.001, j / f), x = Math.min(lw - 1.001, i / f), yy = y | 0, xx = x | 0, fy = y - yy, fx = x - xx, e = yy * lw + xx, s = (bl[e] * (1 - fx) + bl[e + 1] * fx) * (1 - fy) + (bl[Math.min(bl.length - 1, e + lw)] * (1 - fx) + bl[Math.min(bl.length - 1, e + lw + 1)] * fx) * fy; sc[o] = x0 * s * spr * q[1]; out[o] = x0 * T[o] * q[0] + sc[o]; }
  return { v: out, sc, spr: spr * q[1] / q[0], thick: th };
}
/* Chamber positions, with the detector center as the origin */
const CH = { side: [[-85, 60], [85, 60]], mid: [[0, -10]], all: [[-85, 60], [85, 60], [0, -10]] };
function chamber(pr, sg, k) { let s = 0, n = 0; for (const [cx, cy] of CH[k]) for (let y = -25; y <= 25; y += 5) for (let x = -20; x <= 20; x += 5) { const i = Math.floor(((cx + x) / pr.fw + .5) * pr.w), j = Math.floor((.5 - (cy + y) / pr.fh) * pr.h); if (i >= 0 && j >= 0 && i < pr.w && j < pr.h) s += sg.v[j * pr.w + i]; n++; } return Math.max(1e-4, s / n); }
/* Mean signal of the body inside the field, used for the exposure index */
function level(pr, sg) { const a = []; for (let i = 0; i < sg.v.length; i += 3) if (pr.soft[i] > 1.5) a.push(sg.v[i]); if (!a.length) return 1; a.sort((x, y) => x - y); return a[Math.floor(a.length * .5)]; }
/* Entrance dose at the skin in mGy (with backscatter) and dose-area product in µGy·m² */
function dose(H, g, p, mas) { const G = geom(H, g, p), ssd = (G.sid - G.L - g.front) / 10, air = .05 * OUT(p.kv) * mas * (100 / ssd) ** 2; return { esak: air * 1.35, dap: .05 * OUT(p.kv) * mas * (100 / p.sid) ** 2 * (p.fw / 100) * (p.fh / 100) * 10 }; }
/* Digital image: take the log, add grain according to the noise, enhance local contrast, then scale to 0-1 (bone bright, air dark) */
function image(pr, sg, mas, o = {}) {
  const { w, h } = pr, n = w * h, B = root.CTSim.blur; let a = new Float32Array(n); const px = pr.fw / w, nz = root.CTSim.noise('sharp', o.seed || 1);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, D = sg.v[q] * mas; let v = D * (1 + nz[(j % 512) * 512 + (i % 512)] * .062 / Math.sqrt(Math.max(.004, D) * px * px)); v = Math.min(Math.max(v, 1e-3), 900); a[q] = -Math.log(v); }
  if (o.blur) a = B(a, w, h, o.blur / px); if (o.move) { const b = a.slice(), k = Math.max(1, Math.round(o.move / px)); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0; for (let t = 0; t <= k; t++) s += b[Math.min(h - 1, j + t) * w + i]; a[j * w + i] = s / (k + 1); } }
  const l = B(a, w, h, 24 / px), m = B(a, w, h, 5 / px), r = new Float32Array(n), s = []; for (let i = 0; i < n; i++) { r[i] = l[i] * .32 + (m[i] - l[i]) * 1.05 + (a[i] - m[i]) * 1.45; if (!(i % 7) && pr.soft[i] > .8) s.push(r[i]); }
  s.sort((x, y) => x - y); const lo = s[Math.floor(s.length * .012)] ?? 0, hi = s[Math.floor(s.length * .994)] ?? 1; const md = Math.max(.05, Math.min(.95, ((s[s.length >> 1] ?? .5) - lo) / Math.max(1.15, hi - lo))), ex = Math.max(.65, Math.min(1.5, Math.log(.47) / Math.log(md)));   /* Bring the mid grey to a suitable brightness */
  for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, (r[i] - lo) / Math.max(1.15, hi - lo))); r[i] = Math.pow(t, ex); } return r;
}
/* Body surface seen from the tube, used for centring and collimation. F is the side of the view */
function skin(H, g, rot, F, w) {
  const [d0, u0] = DIR[g.dir], t = rot * Math.PI / 180, d = turn(d0, t), r = [d[1], -d[0], 0], { nx, ny, nz, vox, raw } = H, m = [(g.box[0] + g.box[1]) / 2, (g.box[2] + g.box[3]) / 2, (g.box[4] + g.box[5]) / 2], Z = new Float32Array(w * w).fill(1e3), out = new Float32Array(w * w), px = F / w, nxy = nx * ny, R = Math.hypot(nx, ny) * vox;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const a = (i + .5 - w / 2) * px, z = Math.round((m[2] - (j + .5 - w / 2) * px) / vox); if (z < 0 || z >= nz) continue; for (let s = -R; s < R; s += 1.5) { const x = Math.round((m[0] + r[0] * a + d[0] * s) / vox), y = Math.round((m[1] + r[1] * a + d[1] * s) / vox); if (x < 0 || y < 0 || x >= nx || y >= ny) continue; if (raw[z * nxy + y * nx + x] > -350) { Z[j * w + i] = s; break; } } }
  const S = root.CTSim.blur(Z.map(v => Math.min(v, 260)), w, w, 5 / px); for (let j = 1; j < w - 1; j++) for (let i = 1; i < w - 1; i++) { const q = j * w + i; if (Z[q] > 900) continue; const gx = (S[q + 1] - S[q - 1]) / 2 / px, gy = (S[q + w] - S[q - w]) / 2 / px, n = 1 / Math.sqrt(1 + gx * gx + gy * gy); out[q] = .2 + .72 * Math.max(0, (n + gx * n * .35 + gy * n * .25) / 1.09); }
  return { a: out, w, F, m, r, su: r[0] * turn(u0, t)[0] + r[1] * turn(u0, t)[1] > 0 ? 1 : -1 };
}
/* Case changes are written into the phantom; call the returned function to restore it when leaving the case. hu sets a value, min changes only voxels above it, n and t give the direction and width of a fracture line, soft is a patchy shadow with blurred edges */
function patch(H, list) {
  const { nx, ny, nz, vox, raw } = H, undo = [];
  for (const L of list) { const [cx, cy, cz] = L.c, r = L.r, n = L.n && (l => L.n.map(v => v / l))(Math.hypot(...L.n)), lim = (v, m) => Math.max(0, Math.min(m - 1, Math.round(v / vox)));
    for (let k = lim(cz - r[2], nz); k <= lim(cz + r[2], nz); k++) for (let j = lim(cy - r[1], ny); j <= lim(cy + r[1], ny); j++) for (let i = lim(cx - r[0], nx); i <= lim(cx + r[0], nx); i++) { const x = i * vox - cx, y = j * vox - cy, z = k * vox - cz; if ((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2 > 1) continue; if (n && Math.abs(x * n[0] + y * n[1] + z * n[2] + Math.sin(x * .35 + y * .2) * 1.2) > L.t) continue; const o = (k * ny + j) * nx + i; if ((L.min !== undefined && raw[o] < L.min) || (L.max !== undefined && raw[o] > L.max)) continue; undo.push(o, raw[o]); if (L.soft) { const e = 1 - Math.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2), g = Math.min(1, e * 1.8) * (.62 + .38 * Math.sin(x * .33 + z * .21) * Math.sin(y * .29 - z * .37)); raw[o] += (L.hu - raw[o]) * g; } else raw[o] = L.hu; } }
  return () => { for (let i = undo.length - 2; i >= 0; i -= 2) raw[undo[i]] = undo[i + 1]; };
}
root.XRSim = { project, signal, chamber, level, dose, image, skin, patch, geom, DET, CH };
})(typeof window !== 'undefined' ? window : globalThis);
