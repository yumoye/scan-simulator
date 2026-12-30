/* Shared questions and preparation, head cases and vendor parameter names. */
(function (root) {
'use strict';
const ASK = [
  { k: 'implant', q: '做过手术吗？体内有没有起搏器、支架、动脉瘤夹、人工耳蜗等植入物？' },
  { k: 'metal', q: '眼睛或身体里进过金属碎屑吗？现在身上还有哪些金属物品？' },
  { k: 'coop', q: '能平躺不动吗？怕不怕狭小空间？' },
  { k: 'other', q: '有没有怀孕、发热、贴药膏贴片或大面积纹身？' }
];
const CASES = [
  {
    id: 'c1', region: 'head', title: '头痛 3 个月', who: '女，46 岁，门诊', order: '头颅 MRI 平扫，排除颅内病变。', form: '患者自己填写：无手术史，无植入物。',
    a: { implant: '没有做过手术，也没有植入物。', metal: '没有进过金属碎屑。头上有发卡，戴着耳环。', coop: '可以配合，不怕狭小空间。', other: '都没有。' },
    ok: true, need: ['t2', 'flair', 'dwi'], limit: 600, motion: .35, metal: [58, -20, 62],
    pose: { pitch: 9, yaw: -8, roll: 7, t: [5, 4, -3] }, lesions: [{ t: 'wmh', c: [26, 30, 24], r: [4, 6, 4] }, { t: 'wmh', c: [-27, 18, 28], r: [3, 4, 3] }],
    tip: '三个序列用同一套定位。先把头的倾斜角度找准，再开始扫描。'
  },
  {
    id: 'c2', region: 'head', title: '突发右侧肢体无力 2 小时', who: '男，71 岁，急诊', order: '疑似急性脑卒中，请尽快完成 DWI、FLAIR 和 T2*。', form: '家属代填：放过心脏支架，带来了植入卡。',
    a: { implant: '8 年前放过一枚冠脉支架。植入卡写明在 1.5 T 和 3 T 的规定条件下可以扫描，值班医生已核对。没有起搏器。', metal: '没有进过金属碎屑。有一副活动假牙，已经交给家属。', coop: '患者烦躁，头一直在动。', other: '没有发热，没有贴片。' },
    ok: true, need: ['dwi', 'flair', 'gre'], first: 'dwi', limit: 360, motion: 4.5, metal: null,
    pose: { pitch: -7, yaw: 10, roll: -6, t: [-6, 2, 2] }, lesions: [{ t: 'infarct', c: [-38, -4, 24], r: [13, 20, 13] }, { t: 'wmh', c: [25, 28, 24], r: [4, 7, 4] }],
    tip: '先做对诊断最关键、也最不怕动的序列。其他序列要尽量缩短时间。'
  },
  {
    id: 'c3', region: 'head', title: '头晕复查，沿用上一班的方案', who: '男，34 岁，门诊', order: '头颅 MRI 平扫，重点看 T2 和 FLAIR。', form: '患者自己填写：无手术史，无植入物。',
    a: { implant: '没有。', metal: '没有进过金属碎屑，物品都放进柜子了。', coop: '可以配合。', other: '都没有。' },
    ok: true, need: ['t2', 'flair'], limit: 480, motion: .35, metal: null,
    pose: { pitch: 5, yaw: 6, roll: 5, t: [0, 0, 0] }, lesions: [{ t: 'wmh', c: [-24, -34, 26], r: [5, 8, 5] }],
    preset: { t2: { pdir: 'v', pfov: 70, os: 0 }, flair: { ti: 1500 } },
    tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。'
  },
  {
    id: 'c4', region: 'head', title: '反复头晕半年', who: '女，68 岁，门诊', order: '头颅 MRI 平扫。', form: '患者自己填写：无手术史，无植入物。',
    a: { implant: '没开过大刀。前几年因为心跳慢，在胸口皮下埋过一个小盒子，卡片没带。', metal: '没有进过金属碎屑，戴着手表。', coop: '可以配合。', other: '都没有。' },
    ok: false, need: [], motion: .35, pose: {}, lesions: [],
    why: '胸口皮下的“小盒子”很可能是心脏起搏器。型号和电极是否允许扫描还不清楚，必须先停下，由 MR 安全负责人和放射科医生查明型号，并与心内科确认条件后再决定。'
  },
  {
    id: 'free', region: 'head', title: '自由练习', who: '标准头部，不计分', order: '任意修改参数，观察图像怎样变化。', form: '',
    a: null, ok: true, need: ['t2'], free: true, motion: 0, metal: null, pose: { pitch: 6, yaw: 5, roll: 4 },
    lesions: [{ t: 'infarct', c: [-38, -4, 24], r: [10, 15, 10] }, { t: 'wmh', c: [26, 30, 24], r: [4, 6, 4] }], tip: '建议每次只改一个参数，扫描后和上一幅比较。'
  }
];
const PREP = [
  { k: 'metal', t: '再次检查并取下发卡、首饰、皮带、手表等金属', why: '金属可能被磁体吸引，也会让图像局部缺失。' },
  { k: 'ear', t: '戴好耳塞或耳罩', why: '扫描噪声大，没有听力保护不能开始。' },
  { k: 'pad' },   // Text supplied by each region
  { k: 'ball', t: '交给患者报警球并试按一次', why: '患者不适时能随时呼叫。' },
  { k: 'skin', t: '双手双脚不交叉，皮肤与磁体内壁之间加垫', why: '皮肤相互接触会形成回路，有灼伤风险。' },
  { k: 'cable', t: '线圈和监护导线拉直，不打圈，不贴皮肤', why: '导线成环会发热，有灼伤风险。' }
];
/* Vendor layer: one set of internal parameters shown with each vendor's names, units and options.
   To add a vendor, add an entry to VENDORS. */
const F = (k, label, unit, min, max, step, tip, o = {}) => ({ k, label, unit, min, max, step, tip, get: p => p[k], set: (p, v) => { p[k] = v; }, ...o });
const r2 = v => Math.round(v * 100) / 100, kHz = p => p.bw * p.nx / 2000;
const pick = (a, u = '') => a.map(v => [v, v + u]);
const VENDORS = {
  ge: {
    name: 'GE', model: 'SIGNA Pioneer 3.0T', loc: '3-Plane Localizer', save: 'Save Rx', run: 'Scan',
    tabs: {
      '几何': [
        F('nsl', 'Number of Slices', '', 1, 60, 1, '层数。越多覆盖越大；一次采集（Acq）放不下时，时间会成倍增加。', { int: 1, only: ['TSE', 'FLAIR', 'DWI', 'GRE', 'SSFSE', 'LAVA'] }),
        F('slabs', 'Number of Slabs', '', 1, 6, 1, '层块数。多个较薄的层块能减轻血流饱和，时间也随之增加。', { int: 1, only: ['TOF'] }),
        F('locs', 'Locs per Slab', '', 16, 100, 2, '每个层块的层数。层块越厚，血液在里面停留越久，远端血管越暗。', { int: 1, only: ['TOF'], get: p => p.nsl, set: (p, v) => { p.nsl = v; } }),
        F('ovl', 'Overlap Locs', '', 0, 24, 2, '相邻层块重叠的层数。太少会在层块交界处出现明暗横带。一般取每块层数的 25% 左右。', { int: 1, only: ['TOF'] }),
        F('thk', 'Slice Thickness', 'mm', .6, 10, .1, '层厚。越薄细节越好，噪声越大。', { set: (p, v) => { const s = p.thk * p.gap; p.thk = v; p.gap = s / v; } }),
        F('spc', 'Slice Spacing', 'mm', 0, 5, .1, '层与层之间的空隙，GE 用毫米表示。太大可能漏掉小病灶。本版不模拟层间干扰。', { only: ['TSE', 'FLAIR', 'DWI', 'GRE', 'SSFSE'], get: p => r2(p.thk * p.gap / 100), set: (p, v) => { p.gap = v / p.thk * 100; } }),
        F('fov', 'FOV', 'cm', 12, 48, .5, '视野，GE 用厘米表示。越小像素越小，噪声越大。', { get: p => p.fov / 10, set: (p, v) => { p.fov = v * 10; } }),
        F('pfov', 'Phase FOV', '', .5, 1, .05, '相位方向视野占 FOV 的比例，1.00 为全视野。减小能省时间，但小于身体在该方向的宽度会卷褶。', { get: p => r2(p.pfov / 100), set: (p, v) => { p.pfov = v * 100; } }),
        F('pdir', 'Freq DIR', '', 0, 0, 0, '注意：GE 设置的是频率方向，相位方向与它垂直。相位方向一般选身体较窄、运动较少的方向。', { opts: (p, g) => { const n = v => ['R/L', 'A/P', 'S/I'][[0, 1, 2].reduce((a, b) => Math.abs(v[b]) > Math.abs(v[a]) ? b : a)]; return [['u', n(g.v)], ['v', n(g.u)]]; } }),
        F('npw', 'No Phase Wrap', '', 1, 2.4, .1, '大于 1 时多采相位方向视野外的部分，再裁掉，用来防止卷褶。数值越大，时间越长。', { get: p => r2(1 + p.os / 100), set: (p, v) => { p.os = (v - 1) * 100; } })
      ],
      '对比': [
        F('tr', 'TR', 'ms', 3, 12000, 50, 'TR 短，T1 对比强。TR 长，信号更高，能放更多层，时间也更长。'),
        F('te', 'TE', 'ms', 1, 200, .1, 'TE 长，T2 对比强，整体信号下降。'),
        F('ti', 'TI', 'ms', 100, 4000, 50, '反转时间。FLAIR 用约 2500 ms 压低脑脊液，STIR 用约 240 ms 压低脂肪（3 T，本模拟器取值）。', { only: ['FLAIR'] }),
        F('fa', 'Flip Angle', '°', 5, 180, 5, 'FSE 中越大 SAR 越高。GRE 中决定 T1 权重。TOF 中过大会让血液饱和。', { only: ['TSE', 'FLAIR', 'GRE', 'SSFSE', 'LAVA', 'TOF'] }),
        F('b', 'b-Value', 's/mm²', 100, 2000, 100, 'b 值越高，弥散对比越强，噪声越大。', { only: ['DWI'] }),
        F('fs', 'Chem SAT', '', 0, 0, 0, '选 Fat SAT 压低脂肪信号。DWI 不压脂会出现明显的脂肪错位。', { num: 1, opts: () => [[1, 'Fat SAT'], [0, 'None']] }),
        F('resp', 'Resp Comp', '', 0, 0, 0, '呼吸控制。BH 为屏气，要看单次屏气时间；RTr 为呼吸触发，时间更长但不用屏气；None 为自由呼吸。', { resp: 1, opts: () => [['bh', 'BH'], ['rtr', 'RTr'], ['free', 'None']] })
      ],
      '采集': [
        F('nx', 'Freq', '', 64, 512, 32, '频率方向矩阵。越大像素越小，基本不增加时间。', { int: 1, set: (p, v) => { const k = kHz(p); p.nx = v; p.bw = k * 2000 / v; } }),
        F('ny', 'Phase', '', 64, 384, 8, '相位方向矩阵。越大细节越好，时间成比例增加。', { int: 1 }),
        F('nex', 'NEX', '', 1, 6, 1, '激励次数。加倍后时间加倍，信噪比约为原来的 1.4 倍。', { int: 1, only: ['TSE', 'FLAIR', 'DWI', 'GRE'] }),
        F('rbw', 'Receiver Bandwidth', '±kHz', 0, 0, 0, '接收带宽。越高，脂肪错位和金属伪影越小，噪声越大。', { only: ['TSE', 'FLAIR', 'GRE', 'SSFSE', 'LAVA', 'TOF'], num: 1, get: p => { const k = kHz(p); return BW.reduce((a, b) => Math.abs(b - k) < Math.abs(a - k) ? b : a); }, set: (p, v) => { p.bw = v * 2000 / p.nx; }, opts: () => pick(BW) }),
        F('etl', 'Echo Train Length', '', 1, 40, 1, '回波链长度 ETL。越长越快，图像越模糊，SAR 越高。', { only: ['TSE', 'FLAIR'], int: 1 }),
        F('arc', 'ARC Phase', '倍', 1, 3, 1, '并行采集加速。缩短时间，但噪声增加。', { only: ['TSE', 'FLAIR', 'GRE', 'SSFSE', 'LAVA', 'TOF'], int: 1, get: p => p.pat, set: (p, v) => { p.pat = v; } }),
        F('asset', 'ASSET', '倍', 1, 3, 1, '并行采集加速。能减轻 DWI 变形，但噪声增加。', { only: ['DWI'], int: 1, get: p => p.pat, set: (p, v) => { p.pat = v; } })
      ]
    }
  }
};
const BW = [15.63, 20.83, 25, 31.25, 41.67, 50, 62.5, 83.33, 100, 125, 166.67, 250];
const FLAWS = [
  ['none', '没有问题'], ['motion', '运动伪影'], ['fold', '卷褶'], ['metal', '金属伪影'], ['noise', '噪声过大'], ['cover', '范围没扫全'], ['tilt', '角度偏斜'], ['contrast', '对比不对'], ['blur', '分辨率不足']
];
const FIX = {
  motion: '重新安抚和固定；缩短扫描，例如用并行采集或更长的回波链；优先使用单次激发的序列。', fold: '增大 Phase FOV 或 No Phase Wrap，或把相位方向改到身体较窄的方向。', metal: '停止扫描，取下金属物品后重新摆位。',
  noise: '改用专用线圈，或增加 NEX、层厚、FOV，或降低 Receiver Bandwidth。', cover: '移动层组中心，或增加层数、层厚。', tilt: '在三个定位像上旋转层组，对准解剖轴线。', contrast: '检查 TR、TE、TI、Flip Angle 和 Fat SAT 是否符合这条序列的目的。', blur: '增大矩阵或减小 FOV。'
};
root.DATA = { ASK, FIX, HEAD: CASES, PREP, VENDORS, FLAWS };
})(typeof window !== 'undefined' ? window : globalThis);
