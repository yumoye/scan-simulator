/* Parameter layers for Siemens, Philips and United Imaging. Phantoms, imaging model, cases and scoring are shared with GE; only names, units, options and order are defined here.
   terms: replaces GE names in shared text with the vendor's names, longer terms first. */
(function (root) {
'use strict';
const V = root.DATA.VENDORS;
const F = (k, label, unit, min, max, step, tip, o = {}) => ({ k, label, unit, min, max, step, tip, get: p => p[k], set: (p, v) => { p[k] = v; }, ...o });
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, lim = (v, a, b) => Math.min(b, Math.max(a, v));
const ax = v => [0, 1, 2].reduce((a, b) => Math.abs(v[b]) > Math.abs(v[a]) ? b : a);
const dir = names => ({ opts: (p, g) => [['u', names[ax(g.u)]], ['v', names[ax(g.v)]]] });
const S2D = ['TSE', 'FLAIR', 'DWI', 'GRE', 'SSFSE'], G3 = ['TOF', 'LAVA'], notDWI = ['TSE', 'FLAIR', 'GRE', 'SSFSE', 'LAVA', 'TOF'], ECHO = ['TSE', 'FLAIR'], FA = ['TSE', 'FLAIR', 'GRE', 'SSFSE', 'LAVA', 'TOF'], AVG = ['TSE', 'FLAIR', 'DWI', 'GRE'];
/* Notes that do not depend on the vendor */
const T = {
  nsl: '层数。越多覆盖越大；一个 TR 内放不下时，要分几次采集，时间成倍增加。', slabs: '层块数。多个较薄的层块能减轻血流饱和，时间也随之增加。', locs: '每个层块的层数。层块越厚，血液停留越久，远端血管越暗。',
  thk: '层厚。越薄细节越好，噪声越大。', dirp: '相位编码方向，一般选身体较窄、运动较少的方向。GE 设置的是频率方向，这里直接设相位方向。', tr: 'TR 短，T1 对比强。TR 长，信号更高，能放更多层，时间也更长。', te: 'TE 长，T2 对比强，整体信号下降。',
  ti: '反转时间。FLAIR 用约 2500 ms 压低脑脊液，STIR 用约 240 ms 压低脂肪（3 T，本模拟器取值）。', fa: '自旋回波中越大 SAR 越高。梯度回波中决定 T1 权重。TOF 中过大会让血液饱和。', b: 'b 值越高，弥散对比越强，噪声越大。',
  resp: '呼吸控制。屏气要看单次屏气时间；呼吸触发时间更长，但不用屏气。', nex: '平均次数。加倍后时间加倍，信噪比约为原来的 1.4 倍。', etl: '回波链越长越快，图像越模糊，SAR 越高。', pat: '并行采集加速。缩短时间，但噪声增加。DWI 中还能减轻变形。', bw: '每个像素的带宽。越高，脂肪错位和金属伪影越小，噪声越大。', fs: '压低脂肪信号。DWI 不压脂会出现明显的脂肪错位。'
};
const slabs = (a, b) => [F('slabs', a, '', 1, 6, 1, T.slabs, { int: 1, only: ['TOF'] }), F('locs', b, '', 16, 100, 2, T.locs, { int: 1, only: ['TOF'], get: p => p.nsl, set: (p, v) => { p.nsl = v; p.ovl = Math.min(p.ovl, v - 2); } })];
const thk = l => F('thk', l, 'mm', .6, 10, .1, T.thk, { set: (p, v) => { const s = p.thk * p.gap; p.thk = v; p.gap = s / v; } });

/* ------------------------------------------------ Siemens */
V.siemens = {
  name: '西门子', model: 'MAGNETOM Vida 3T', loc: 'Localizer', save: '', run: 'Go',
  read: { time: 'TA', snr: 'Rel. SNR', vox: 'Voxel size', sar: 'SAR', pass: 'Concatenations', rel: 1 },
  why: '2025 年中国公开中标统计中，它是占比最高的磁共振型号（17.34%）。',
  note: '参数名称和分页参照 Vida 的公开协议单，Go 按钮参照西门子培训资料。序列名按常见命名编写。',
  tabs: {
    Routine: [
      F('nsl', 'Slices', '', 1, 60, 1, T.nsl, { int: 1, only: [...S2D, 'LAVA'] }), ...slabs('Slabs', 'Slices per Slab'),
      F('df', 'Distance Factor', '%', 0, 200, 5, '层间距占层厚的百分比。层厚 4 mm、20% 表示间隔 0.8 mm。本版不模拟层间干扰。', { only: S2D, get: p => Math.round(p.gap), set: (p, v) => { p.gap = v; } }),
      F('dfs', 'Distance Factor', '%', -60, 0, 5, '层块之间用负值表示重叠。绝对值太小，层块交界处会出现明暗横带。一般取 −25% 左右。', { only: ['TOF'], get: p => -Math.round(p.ovl / p.nsl * 100), set: (p, v) => { p.ovl = Math.round(-v * p.nsl / 100); } }),
      F('fov', 'FoV Read', 'mm', 120, 480, 5, '读出方向视野。越小像素越小，噪声越大。'),
      F('pfov', 'FoV Phase', '%', 50, 100, 5, '相位方向视野占 FoV Read 的百分比。减小能省时间，但小于身体在该方向的宽度会卷褶。', { get: p => Math.round(p.pfov) }),
      thk('Slice Thickness'), F('pdir', 'Phase Encoding Dir.', '', 0, 0, 0, T.dirp, dir(['R >> L', 'A >> P', 'H >> F'])),
      F('tr', 'TR', 'ms', 3, 12000, 50, T.tr), F('te', 'TE', 'ms', 1, 200, .1, T.te), F('nex', 'Averages', '', 1, 6, 1, T.nex, { int: 1, only: AVG })
    ],
    Contrast: [
      F('ti', 'TI', 'ms', 100, 4000, 50, T.ti, { only: ['FLAIR'] }), F('fa', 'Flip Angle', 'deg', 5, 180, 5, T.fa, { only: FA }), F('b', 'b-value', 's/mm²', 100, 2000, 100, T.b, { only: ['DWI'] }),
      F('fs', 'Fat-Water Contrast', '', 0, 0, 0, T.fs, { num: 1, opts: () => [[1, 'Fat Sat.'], [0, 'Standard']] }),
      F('resp', 'Respiratory Control', '', 0, 0, 0, T.resp, { resp: 1, opts: () => [['bh', 'Breath-hold'], ['rtr', 'Trigger'], ['free', 'Off']] })
    ],
    Resolution: [
      F('nx', 'Base Resolution', '', 64, 512, 32, '读出方向矩阵。改变它时 Phase Resolution 的百分比不变，相位编码数会一起变。', { int: 1, set: (p, v) => { const k = p.ny / p.nx; p.nx = v; p.ny = Math.round(k * v); } }),
      F('pr', 'Phase Resolution', '%', 30, 100, 1, '相位方向分辨率占读出方向的百分比。越高细节越好，时间越长。', { get: p => Math.round(p.ny / p.nx * 100), set: (p, v) => { p.ny = Math.round(p.nx * v / 100); } }),
      F('pat', 'GRAPPA 加速', '倍', 1, 3, 1, T.pat, { int: 1 })
    ],
    Geometry: [F('os', 'Phase Oversampling', '%', 0, 140, 10, '在相位方向视野外多采一部分再裁掉，用来防止卷褶。数值越大，时间越长。')],
    Sequence: [
      F('bw', 'Bandwidth', 'Hz/Px', 60, 1500, 10, T.bw, { only: notDWI, get: p => Math.round(p.bw) }), F('etl', 'Turbo Factor', '', 1, 40, 1, T.etl, { int: 1, only: ECHO })
    ]
  },
  seq: {
    head: { t2: 't2_tse_tra', flair: 't2_tirm_tra_dark-fluid', dwi: 'ep2d_diff_tra_b1000', t1: 't1_tse_tra', gre: 't2_fl2d_tra_hemo' },
    lspine: { t2s: 't2_tse_sag', t1s: 't1_tse_sag', stir: 't2_tirm_sag', t2a: 't2_tse_tra' }, cspine: { t2s: 't2_tse_sag', t1s: 't1_tse_sag', t2a: 't2_tse_tra', gre: 't2_me2d_tra' },
    knee: { pds: 'pd_tse_fs_sag', pdc: 'pd_tse_fs_cor', pda: 'pd_tse_fs_tra', t1s: 't1_tse_sag' }, shoulder: { pda: 'pd_tse_fs_tra', t2c: 't2_tse_fs_cor_obl', t2s: 't2_tse_fs_sag_obl', t1c: 't1_tse_cor_obl' },
    abdomen: { ssc: 't2_haste_cor', ssa: 't2_haste_tra', t2f: 't2_tse_fs_tra_trig', dwi: 'ep2d_diff_tra_b800', lava: 't1_vibe_fs_tra' }, pelvis: { t2s: 't2_tse_sag', t2a: 't2_tse_tra', t2c: 't2_tse_cor', t1a: 't1_tse_tra', dwi: 'ep2d_diff_tra_b800' }, hvessel: { tof: 'tof_fl3d_tra', t2: 't2_tse_tra' }
  },
  terms: [['Phase FOV', 'FoV Phase'], ['No Phase Wrap', 'Phase Oversampling'], ['Receiver Bandwidth', 'Bandwidth'], ['Echo Train Length', 'Turbo Factor'], ['次采集（Acqs）', '次采集（Concatenations）'], ['NEX', 'Averages'], ['Fat SAT', 'Fat Sat.'], ['（BH）', '（Breath-hold）'], ['（RTr）', '（Trigger）'], ['SSFSE', 'HASTE'], ['LAVA', 'VIBE']]
};

/* ------------------------------------------------ Philips */
const PD = ['RL', 'AP', 'FH'], ro = (p, g) => PD[ax(p.pdir === 'v' ? g.u : g.v)], ph = (p, g) => PD[ax(p.pdir === 'v' ? g.v : g.u)];
V.philips = {
  name: '飞利浦', model: 'Ingenia Elition X 3.0T', loc: 'Survey', save: '', run: 'Start scan',
  read: { time: 'Total scan duration', snr: 'Rel. SNR', vox: 'ACQ voxel (mm)', sar: 'SAR', pass: 'Packages', rel: 1 },
  why: '没有找到飞利浦各型号的公开排名。选它是因为 2025 年的公开中标记录较多。',
  note: '参数名称和分页参照公开的飞利浦 ExamCard 协议单。Start scan、Packages 和 Chunks 的写法没有在公开资料中核实，属近似。', approx: 'Start scan、Packages 和 Chunks 的写法为近似，未经原厂资料核实。',
  tabs: {
    Geometry: [
      F('fov', 'FOV', 'mm', 120, 480, 5, '读出方向视野。飞利浦直接按人体方向显示。体素大小不变时，矩阵会随视野改变。', { lab: (p, g) => 'FOV ' + ro(p, g), set: (p, v) => { const a = p.fov / p.nx, b = p.fov / p.ny; p.fov = v; p.nx = lim(Math.round(v / a), 64, 512); p.ny = lim(Math.round(v / b), 64, 384); } }),
      F('pfm', 'FOV', 'mm', 60, 480, 5, '相位方向视野，直接用毫米表示。小于身体在该方向的宽度会卷褶。', { lab: (p, g) => 'FOV ' + ph(p, g), get: p => Math.round(p.fov * p.pfov / 100), set: (p, v) => { p.pfov = lim(v / p.fov * 100, 50, 100); } }),
      F('vx', 'Voxel size', 'mm', .3, 4, .05, '读出方向体素大小。飞利浦设置体素，不直接设置矩阵。越小细节越好，噪声越大。', { lab: (p, g) => 'Voxel size ' + ro(p, g), get: p => r2(p.fov / p.nx), set: (p, v) => { p.nx = lim(Math.round(p.fov / v), 64, 512); } }),
      F('vy', 'Voxel size', 'mm', .3, 4, .05, '相位方向体素大小。越小细节越好，时间越长。', { lab: (p, g) => 'Voxel size ' + ph(p, g), get: p => r2(p.fov / p.ny), set: (p, v) => { p.ny = lim(Math.round(p.fov / v), 64, 384); } }),
      thk('Slice thickness'), F('gapm', 'Slice gap', 'mm', 0, 5, .1, '层与层之间的空隙，用毫米表示。本版不模拟层间干扰。', { only: S2D, get: p => r2(p.thk * p.gap / 100), set: (p, v) => { p.gap = v / p.thk * 100; } }),
      F('nsl', 'Slices', '', 1, 60, 1, T.nsl, { int: 1, only: [...S2D, 'LAVA'] }), ...slabs('Chunks', 'Slices per chunk'),
      F('ovl', 'Chunk overlap', '层', 0, 24, 2, '相邻层块重叠的层数。太少会在交界处出现明暗横带。', { int: 1, only: ['TOF'] }),
      F('pdir', 'Fold-over direction', '', 0, 0, 0, T.dirp, dir(PD)),
      F('os', 'Fold-over suppression', '倍', 1, 2.4, .1, 'Oversampling 的倍数，1 为不使用。大于 1 时多采视野外的部分再裁掉，防止卷褶，时间随之增加。', { get: p => r2(1 + p.os / 100), set: (p, v) => { p.os = (v - 1) * 100; } }),
      F('pat', 'SENSE P reduction', '倍', 1, 3, 1, T.pat, { int: 1 })
    ],
    Contrast: [
      F('tr', 'TR', 'ms', 3, 12000, 50, T.tr), F('te', 'TE', 'ms', 1, 200, .1, T.te), F('ti', 'IR delay', 'ms', 100, 4000, 50, T.ti, { only: ['FLAIR'] }),
      F('fa', 'Flip angle', 'deg', 5, 180, 5, T.fa, { only: G3.concat('GRE') }), F('rfa', 'Refocusing angle', 'deg', 60, 180, 5, '重聚角。越大信号越高，SAR 也越高。', { only: ['TSE', 'FLAIR', 'SSFSE'], get: p => p.fa, set: (p, v) => { p.fa = v; } }),
      F('etl', 'TSE factor', '', 1, 40, 1, T.etl, { int: 1, only: ECHO }), F('b', 'Max b-factor', 's/mm²', 100, 2000, 100, T.b, { only: ['DWI'] }),
      F('fs', 'Fat suppression', '', 0, 0, 0, T.fs, { num: 1, opts: () => [[1, 'SPIR'], [0, 'no']] }),
      F('wfs', 'Water-fat shift', 'pixels', .2, 6, .05, '水脂位移的像素数，与带宽成反比。数值越小，带宽越高，脂肪错位越小，噪声越大。', { only: notDWI, get: p => r2(447.1 / p.bw), set: (p, v) => { p.bw = 447.1 / v; } })
    ],
    Motion: [F('nex', 'NSA', '', 1, 6, 1, T.nex, { int: 1, only: AVG }), F('resp', 'Respiratory compensation', '', 0, 0, 0, T.resp, { resp: 1, opts: () => [['bh', 'breath hold'], ['rtr', 'trigger'], ['free', 'no']] })]
  },
  seq: {
    head: { t2: 'T2W_TSE Ax', flair: 'T2W_FLAIR Ax', dwi: 'DWI Ax b1000', t1: 'T1W_TSE Ax', gre: 'T2W_FFE Ax' },
    lspine: { t2s: 'T2W_TSE Sag', t1s: 'T1W_TSE Sag', stir: 'STIR_TSE Sag', t2a: 'T2W_TSE Ax' }, cspine: { t2s: 'T2W_TSE Sag', t1s: 'T1W_TSE Sag', t2a: 'T2W_TSE Ax', gre: 'mFFE Ax' },
    knee: { pds: 'PDW_TSE_SPIR Sag', pdc: 'PDW_TSE_SPIR Cor', pda: 'PDW_TSE_SPIR Ax', t1s: 'T1W_TSE Sag' }, shoulder: { pda: 'PDW_TSE_SPIR Ax', t2c: 'T2W_TSE_SPIR Cor', t2s: 'T2W_TSE_SPIR Sag', t1c: 'T1W_TSE Cor' },
    abdomen: { ssc: 'T2W_SSh_TSE Cor', ssa: 'T2W_SSh_TSE Ax', t2f: 'T2W_TSE_SPIR Ax RT', dwi: 'DWI Ax b800', lava: 'THRIVE Ax' }, pelvis: { t2s: 'T2W_TSE Sag', t2a: 'T2W_TSE Ax', t2c: 'T2W_TSE Cor', t1a: 'T1W_TSE Ax', dwi: 'DWI Ax b800' }, hvessel: { tof: '3D TOF Ax', t2: 'T2W_TSE Ax' }
  },
  terms: [['可提高 Receiver Bandwidth', '可减小 Water-fat shift'], ['降低 Receiver Bandwidth', '增大 Water-fat shift'], ['增大矩阵或减小 FOV', '减小 Voxel size'], ['Phase FOV', '相位方向 FOV'], ['No Phase Wrap', 'Fold-over suppression'], ['Echo Train Length', 'TSE factor'], ['次采集（Acqs）', '次采集（Packages）'], ['NEX', 'NSA'], ['Flip Angle', 'Flip angle'], ['Fat SAT', 'SPIR'], ['TI', 'IR delay', 1], ['（BH）', '（breath hold）'], ['（RTr）', '（trigger）'], ['SSFSE', 'SSh TSE'], ['LAVA', 'THRIVE']]
};

/* ------------------------------------------------ United Imaging */
V.uih = {
  name: '联影', model: 'uMR 880 3.0T', loc: 'gre_scout 三平面定位', save: '', run: '开始扫描',
  read: { time: '扫描时间', snr: '相对信噪比', vox: '体素 mm', sar: 'SAR 估算', pass: '采集次数' },
  why: '2025 年中国公开中标统计中，它在所有磁共振型号里排第二（6.31%），也是联影占比最高的型号。',
  note: '近似版本。公开资料只能核实 gre_scout 和腰椎、胸椎的 FSE 序列名。其他序列名按同一规则推定，参数名、分页、单位和按钮没有核实，等有界面截图或手册后再替换。', approx: '联影的参数名、分页和按钮为近似，未经原厂资料核实。',
  tabs: {
    '基本': [
      F('nsl', '层数', '', 1, 60, 1, T.nsl, { int: 1, only: [...S2D, 'LAVA'] }), ...slabs('层块数', '每块层数'), F('ovl', '重叠层数', '', 0, 24, 2, '相邻层块重叠的层数。太少会在交界处出现明暗横带。', { int: 1, only: ['TOF'] }),
      thk('层厚'), F('gapm', '层间距', 'mm', 0, 5, .1, '层与层之间的空隙。本版不模拟层间干扰。', { only: S2D, get: p => r2(p.thk * p.gap / 100), set: (p, v) => { p.gap = v / p.thk * 100; } }),
      F('fov', '视野（读出）', 'mm', 120, 480, 5, '读出方向视野。越小像素越小，噪声越大。'), F('pfov', '视野（相位）', '%', 50, 100, 5, '相位方向视野占读出方向的百分比。小于身体在该方向的宽度会卷褶。', { get: p => Math.round(p.pfov) }),
      F('pdir', '相位编码方向', '', 0, 0, 0, T.dirp, dir(['左右', '前后', '上下'])), F('os', '相位过采样', '%', 0, 140, 10, '在相位方向视野外多采一部分再裁掉，用来防止卷褶。数值越大，时间越长。')
    ],
    '对比': [
      F('tr', 'TR', 'ms', 3, 12000, 50, T.tr), F('te', 'TE', 'ms', 1, 200, .1, T.te), F('ti', 'TI', 'ms', 100, 4000, 50, T.ti, { only: ['FLAIR'] }), F('fa', '翻转角', '°', 5, 180, 5, T.fa, { only: FA }), F('b', 'b 值', 's/mm²', 100, 2000, 100, T.b, { only: ['DWI'] }),
      F('fs', '压脂', '', 0, 0, 0, T.fs, { num: 1, opts: () => [[1, 'fs 压脂'], [0, '无']] }), F('resp', '呼吸控制', '', 0, 0, 0, T.resp, { resp: 1, opts: () => [['bh', '屏气'], ['rtr', '呼吸触发'], ['free', '无']] })
    ],
    '采集': [
      F('nx', '读出矩阵', '', 64, 512, 32, '读出方向矩阵。越大像素越小，基本不增加时间。', { int: 1 }), F('ny', '相位矩阵', '', 64, 384, 8, '相位方向矩阵。越大细节越好，时间成比例增加。', { int: 1 }), F('nex', '平均次数', '', 1, 6, 1, T.nex, { int: 1, only: AVG }),
      F('bw', '带宽', 'Hz/像素', 60, 1500, 10, T.bw, { only: notDWI, get: p => Math.round(p.bw) }), F('etl', '回波链长度', '', 1, 40, 1, T.etl, { int: 1, only: ECHO }), F('pat', '并行加速', '倍', 1, 3, 1, T.pat, { int: 1 })
    ]
  },
  seq: {
    head: { t2: 't2_fse_tra', flair: 't2_flair_tra', dwi: 'epi_dwi_tra_b1000', t1: 't1_fse_tra', gre: 't2s_gre_tra' },
    lspine: { t2s: 't2_fse_sag', t1s: 't1_fse_sag', stir: 'stir_fse_sag', t2a: 't2_fse_tra' }, cspine: { t2s: 't2_fse_sag', t1s: 't1_fse_sag', t2a: 't2_fse_tra', gre: 't2s_gre_tra' },
    knee: { pds: 'pd_fse_sag_fs', pdc: 'pd_fse_cor_fs', pda: 'pd_fse_tra_fs', t1s: 't1_fse_sag' }, shoulder: { pda: 'pd_fse_tra_fs', t2c: 't2_fse_cor_fs', t2s: 't2_fse_sag_fs', t1c: 't1_fse_cor' },
    abdomen: { ssc: 't2_ssfse_cor', ssa: 't2_ssfse_tra', t2f: 't2_fse_tra_fs', dwi: 'epi_dwi_tra_b800', lava: 't1_quick3d_tra_fs' }, pelvis: { t2s: 't2_fse_sag', t2a: 't2_fse_tra', t2c: 't2_fse_cor', t1a: 't1_fse_tra', dwi: 'epi_dwi_tra_b800' }, hvessel: { tof: 'tof3d_tra', t2: 't2_fse_tra' }
  },
  terms: [['Phase FOV', '视野（相位）'], ['No Phase Wrap', '相位过采样'], ['Receiver Bandwidth', '带宽'], ['Echo Train Length', '回波链长度'], ['（Acqs）', ''], ['NEX', '平均次数'], ['Flip Angle', '翻转角'], ['Fat SAT', '压脂'], ['（BH）', ''], ['（RTr）', ''], ['LAVA', 'quick3d'], ['SSFSE', 'ssfse']]
};
V.ge.read = { time: '扫描时间', snr: '相对信噪比', vox: '像素 mm', sar: 'SAR 估算', pass: '采集次数 Acqs' };
V.ge.why = 'GE 公布它上市约两年全球订单超过 500 台。没有找到各型号装机量的独立排名。';
V.ge.note = '参数名称和单位参照公开的 GE 扫描方案，按 Save Rx 再 Scan 的顺序操作。';
})(typeof window !== 'undefined' ? window : globalThis);
