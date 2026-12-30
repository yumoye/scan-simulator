/* CT vendor parameter names, regions, scan settings and cases. The internal parameters p are:
   kv tube voltage, q effective mAs for a standard body, mamax maximum tube current, rot rotation time, pitch, coll collimation in mm, dir scan direction,
   thk slice thickness, inc increment, kern kernel (sm brain, st standard, lu lung, bo bone), ir iterative strength 0-5, fov, cx, cy reconstruction field,
   tm start method, roi monitored vessel (tissue label), thr threshold, post delay after trigger, fix fixed delay. */
(function (root) {
'use strict';
const r1 = v => Math.round(v * 10) / 10, near = (a, v) => a.reduce((x, y) => Math.abs(y - v) < Math.abs(x - v) ? y : x);
const F = (k, label, unit, min, max, step, tip, o = {}) => ({ k, label, unit, min, max, step, tip, get: p => p[k], set: (p, v) => { p[k] = v; }, ...o });
const O = (k, label, unit, opts, tip, o = {}) => ({ k, label, unit, opts: opts.map(x => Array.isArray(x) ? x : [x, String(x)]), num: typeof (Array.isArray(opts[0]) ? opts[0][0] : opts[0]) === 'number', tip, get: p => p[k], set: (p, v) => { p[k] = v; }, ...o });
const T = {
  kv: '管电压。低一些，碘更亮、剂量更低，但噪声变大。骨和体型大的患者用高一些。', q: '自动管电流的目标。它决定图像噪声和剂量，机器再按每一层的粗细调节管电流。', ni: '噪声指数是希望得到的噪声，数值越小，图像越细腻，剂量越高。按本序列的默认层厚计。',
  ma: '自动管电流能用到的上限。上限太低时，厚的部位达不到要求的噪声。', rot: '机架转一圈的时间。短一些能减少运动模糊，但同样的管电流给出的 mAs 也少。', pitch: '床在一圈里走过的距离与准直宽度之比。大一些扫得快，需要更高的管电流。', coll: '一圈覆盖的宽度。宽一些扫得快，两端多照射的部分也多。', dir: '扫描方向。血管检查常让扫描方向与血流一致，或避开高浓度对比剂。',
  thk: '重建层厚。薄层细节好，噪声大；厚层相反。', inc: '相邻两层中心的距离。小于或等于层厚才不会漏掉组织。', kern: '重建算法。软组织用平滑的，肺和骨用锐利的。换算法不需要重新扫描。', ir: '迭代重建强度。高一些噪声低，太高时图像像蜡一样，细节会丢。', fov: '重建视野。包住要看的结构就够，太大时每个像素变大，细节变差。', cx: '视野中心向患者左侧移动。', cy: '视野中心向患者背侧移动。',
  tm: '跟踪触发会监测血管里的对比剂，到达阈值后开始扫描，适合循环快慢不同的患者。固定延迟从开始注射算起。', roi: '在哪条血管里监测对比剂。应选目标血管或它的上游。', thr: '监测处的 CT 值升高到多少时触发。', post: '触发后再等多少秒开始扫描，要留出移床和屏气的时间。', fix: '从开始注射到开始扫描的秒数。', vol: '对比剂用量。按体重计算，够用即可。', rate: '注射速度。快一些血管更亮，但要有合适的静脉通路。', conc: '每毫升所含的碘。', sal: '随后注射的盐水，把手臂静脉里的对比剂推进去，也减少上腔静脉的伪影。'
};
/* Conversion: how each vendor expresses the automatic exposure target */
const S = () => root.CTSim, nz = (p, q) => S().SIG * Math.sqrt(Math.exp(S().MU(p.kv) * p.dref) / (q * S().OUT(p.kv) * p.tn));
const niGet = p => r1(nz(p, p.q)), niSet = (p, v) => { p.q = Math.round(p.q * (nz(p, p.q) / v) ** 2 * 10) / 10; };
const dri = p => Math.round(18 + Math.log(p.q / 90) / Math.log(1.12)), driSet = (p, v) => { p.q = Math.round(90 * Math.pow(1.12, v - 18) * 10) / 10; };
const kvSet = (p, v) => { const n = niGet(p); p.kv = v; niSet(p, n); };
const DIR = [['down', '头向足'], ['up', '足向头']], ROI = [[1, '主动脉'], [2, '肺动脉'], [6, '门静脉']], C = { c: 1 };
const inject = (n) => [F('vol', n[0], 'mL', 20, 150, 5, T.vol, { inj: 1 }), F('rate', n[1], 'mL/s', 1, 7, .5, T.rate, { inj: 1 }), O('conc', n[2], 'mgI/mL', [300, 320, 350, 370, 400], T.conc, { inj: 1 }), F('sal', n[3], 'mL', 0, 60, 5, T.sal, { inj: 1 })];
const timing = n => [O('tm', n[0], '', [['trig', n[1]], ['fix', n[2]]], T.tm, C), O('roi', n[3], '', ROI, T.roi, { ...C, when: 'trig' }), F('thr', n[4], 'HU', 30, 300, 10, T.thr, { ...C, when: 'trig' }), F('post', n[5], 's', 2, 60, 1, T.post, { ...C, when: 'trig' }), F('fix', n[6], 's', 5, 180, 1, T.fix, { ...C, when: 'fix' })];
const INJ = ['对比剂用量', '注射速度', '对比剂浓度', '盐水用量'];
const V = {
  ge: { name: 'GE', model: 'Revolution Apex', scout: 'Scout', run: 'Start Scan', recon: 'Recon', iter: 'ASiR-V', auto: 'Smart mA',
    why: '2026 年上半年中国公开中标统计中，它的中标金额排在 CT 型号前列。', note: '参数名称参照公开的 GE 方案表和说明书常用写法，选项为近似，没有经过厂商核对。', pitches: [.516, .984, 1.375], rots: [.28, .35, .4, .5, .6, .8, 1], ma: 1300, colls: [40, 80],
    kern: { sm: 'Soft', st: 'Stnd', lu: 'Lung', bo: 'Bone Plus' },
    tabs: V => ({ Scan: [O('kv', 'kV', '', [70, 80, 100, 120, 140], T.kv, { set: kvSet }), F('ni', 'Noise Index', '', 2, 60, .1, T.ni, { get: niGet, set: niSet }), F('mamax', 'Max mA', 'mA', 50, 1300, 10, T.ma), O('rot', 'Rotation Time', 's', V.rots, T.rot), O('pitch', 'Pitch', '', V.pitches, T.pitch), O('coll', 'Detector Coverage', 'mm', V.colls, T.coll), O('dir', '扫描方向', '', DIR, T.dir)],
      Recon: [F('thk', 'Slice Thickness', 'mm', .625, 10, .125, T.thk), F('inc', 'Interval', 'mm', .3, 10, .1, T.inc), O('kern', 'Recon Type', '', Object.entries(V.kern), T.kern), O('ir', 'ASiR-V', '%', [0, 1, 2, 3, 4, 5].map(k => [k, `${k * 20}%`]), T.ir), F('fov', 'DFOV', 'mm', 100, 500, 10, T.fov), F('cx', 'R/L Center', 'mm', -150, 150, 1, T.cx), F('cy', 'A/P Center', 'mm', -150, 150, 1, T.cy)],
      SmartPrep: [...timing(['启动方式', 'SmartPrep', 'Prep Delay', '监测位置', 'Enhancement Threshold', 'Diagnostic Delay', 'Prep Delay']), ...inject(INJ)] }) },
  siemens: { name: '西门子', model: 'SOMATOM Force', scout: 'Topogram', run: 'Start', recon: 'Recon', iter: 'ADMIRE', auto: 'CARE Dose4D',
    why: '2026 年上半年中国公开中标统计中，它的中标金额排在 CT 型号前列。', note: '参数名称参照公开的 Force 方案，选项为近似，没有经过厂商核对。双源大螺距模式没有模拟。', pitches: null, rots: [.25, .28, .5, 1], ma: 1300, colls: [28.8, 57.6], wide: 57.6,
    kern: { sm: 'Hr40', st: 'Br40', lu: 'Bl57', bo: 'Br64' },
    tabs: V => ({ Routine: [O('kv', 'kV', '', [70, 80, 90, 100, 110, 120, 140, 150].filter(k => k !== 90 && k !== 110 && k !== 150), T.kv), F('q', 'Quality ref. mAs', 'mAs', 10, 500, 5, T.q), F('mamax', 'Max mA', 'mA', 50, 1300, 10, T.ma), O('rot', 'Rotation time', 's', V.rots, T.rot), F('pitch', 'Pitch', '', .3, 1.5, .05, T.pitch), O('coll', 'Acquisition', '', [[28.8, '48×0.6 mm'], [57.6, '192×0.6 mm']], T.coll), O('dir', 'Direction', '', DIR, T.dir)],
      Recon: [F('thk', 'Slice', 'mm', .6, 10, .1, T.thk), F('inc', 'Increment', 'mm', .3, 10, .1, T.inc), O('kern', 'Kernel', '', Object.entries(V.kern), T.kern), O('ir', 'ADMIRE', '', [[0, 'Off'], 1, 2, 3, 4, 5].map(x => Array.isArray(x) ? x : [x, String(x)]), T.ir), F('fov', 'FoV', 'mm', 100, 500, 10, T.fov), F('cx', 'Center X', 'mm', -150, 150, 1, T.cx), F('cy', 'Center Y', 'mm', -150, 150, 1, T.cy)],
      Trigger: [...timing(['启动方式', 'Bolus Tracking', 'Delay', '监测位置', 'Trigger level', 'Delay after trigger', 'Delay']), ...inject(INJ)] }) },
  philips: { name: '飞利浦', model: 'Incisive CT', scout: 'Surview', run: 'Go', recon: 'Recon', iter: 'iDose4', auto: 'DoseRight',
    why: '没有找到公开的飞利浦 CT 分型号中标排名，这里选的是它在中国常见的一款。', note: '参数名称参照公开的飞利浦方案，DoseRight Index 与剂量的对应关系为近似，没有经过厂商核对。', pitches: null, rots: [.35, .4, .5, .75, 1], ma: 670, colls: [20, 40],
    kern: { sm: 'Brain Standard (UB)', st: 'Standard (B)', lu: 'Lung (YA)', bo: 'Detail (D)' },
    tabs: V => ({ Scan: [O('kv', 'kV', '', [70, 80, 100, 120, 140], T.kv), F('dri', 'DoseRight Index', '', 1, 40, 1, T.q, { int: 1, get: dri, set: driSet }), F('mamax', 'Max mA', 'mA', 50, 670, 10, T.ma), O('rot', 'Rotation Time', 's', V.rots, T.rot), F('pitch', 'Pitch', '', .3, 1.5, .05, T.pitch), O('coll', 'Collimation', '', [[20, '32×0.625 mm'], [40, '64×0.625 mm']], T.coll), O('dir', 'Direction', '', DIR, T.dir)],
      Recon: [F('thk', 'Thickness', 'mm', .67, 10, .01, T.thk), F('inc', 'Increment', 'mm', .3, 10, .1, T.inc), O('kern', 'Filter', '', Object.entries(V.kern), T.kern), O('ir', 'iDose4', 'Level', [0, 1, 2, 3, 4, 5].map(k => [k, String(k)]), T.ir), F('fov', 'FOV', 'mm', 100, 500, 10, T.fov), F('cx', 'Center X', 'mm', -150, 150, 1, T.cx), F('cy', 'Center Y', 'mm', -150, 150, 1, T.cy)],
      Bolus: [...timing(['启动方式', 'Bolus Tracking', 'Fixed Delay', '监测位置', 'Threshold', 'Post Threshold Delay', 'Fixed Delay']), ...inject(INJ)] }) },
  uih: { name: '联影', model: 'uCT Atlas', scout: '定位像', run: '开始扫描', recon: '重建', iter: 'KARL 3D', auto: '自动管电流',
    why: '2026 年上半年中国公开中标统计中，同系列的 uCT Atlas Pro 是中标金额最高的联影 CT。', note: '没有找到这款机器公开的界面资料，参数名称按中文操作台的常见写法编写，选项为近似，没有经过厂商核对。', pitches: null, rots: [.25, .3, .4, .5, 1], ma: 1000, colls: [40, 80],
    kern: { sm: '头部软组织', st: '体部标准', lu: '肺锐利', bo: '骨锐利' },
    tabs: V => ({ 扫描: [O('kv', '管电压', 'kV', [70, 80, 100, 120, 140], T.kv), F('q', '参考 mAs', 'mAs', 10, 500, 5, T.q), F('mamax', '最大管电流', 'mA', 50, 1000, 10, T.ma), O('rot', '旋转时间', 's', V.rots, T.rot), F('pitch', '螺距', '', .3, 1.5, .05, T.pitch), O('coll', '准直宽度', 'mm', V.colls, T.coll), O('dir', '扫描方向', '', DIR, T.dir)],
      重建: [F('thk', '层厚', 'mm', .5, 10, .1, T.thk), F('inc', '层间隔', 'mm', .3, 10, .1, T.inc), O('kern', '重建算法', '', Object.entries(V.kern), T.kern), O('ir', 'KARL 3D', '级', [0, 1, 2, 3, 4, 5].map(k => [k, String(k)]), T.ir), F('fov', '重建视野', 'mm', 100, 500, 10, T.fov), F('cx', '左右中心', 'mm', -150, 150, 1, T.cx), F('cy', '前后中心', 'mm', -150, 150, 1, T.cy)],
      对比剂: [...timing(['启动方式', '跟踪触发', '固定延迟', '监测位置', '触发阈值', '触发后延迟', '固定延迟']), ...inject(INJ)] }) }
};
for (const v of Object.values(V)) { v.tabs = v.tabs(v); v.snap = p => { p.rot = near(v.rots, p.rot); p.mamax = Math.min(p.mamax, v.ma); if (!v.colls.includes(p.coll)) p.coll = v.wide || near(v.colls, p.coll); if (v.pitches) p.pitch = near(v.pitches, p.pitch); return p; }; }

/* ---------- Regions ---------- */
const B = { kv: 120, rot: .5, coll: 40, mamax: 700, ir: 2, cx: 0, cy: 0, dir: 'down', tm: 'trig', roi: 1, thr: 120, post: 5, fix: 30 };
const arms = { k: 'arm', t: '手臂位置', opts: [['up', '双臂上举过头'], ['down', '双臂放在身体两侧']], ok: 'up', why: '手臂留在扫描范围内会挡住射线，图像出现条状伪影，剂量也升高。' };
const table = { k: 'tab', t: '检查床高度', opts: [['mid', '身体中心在机架中心'], ['low', '比机架中心低 6 cm'], ['high', '比机架中心高 5 cm']], ok: 'mid', why: '偏离中心时，自动管电流会算错，噪声变大。' };
const iv = { k: 'iv', t: '静脉通路', opts: [['arm', '右肘前静脉，18 到 20G'], ['hand', '手背静脉，22 到 24G']], ok: 'arm', why: '每秒 4 到 5 mL 的高速注射要用粗的留置针和较大的静脉，否则容易外渗，也达不到需要的亮度。' };
const R = {
  'ct-head': { name: '头部', blurb: '平扫。脑组织和骨窗，避开晶状体。', vol: 'head', size: 640000, dref: 18, head: 1, tgt: { head: 1 }, box: 'body', body: '脑组织', drl: ['头颅', 60, 860], prep: ['id', 'metal', 'fix', 'out'],
    setup: [{ k: 'tilt', t: '头部姿势', opts: [['tuck', '下颌内收，眶上缘到枕骨大孔后缘的连线与床面垂直'], ['neutral', '自然仰卧，不调整'], ['up', '下颌上抬']], ok: 'tuck', why: '下颌内收后，从枕骨大孔扫到颅顶就能避开晶状体。' }, table],
    seq: { brain: { name: '脑组织', p: { q: 300, rot: .75, pitch: .55, thk: 5, inc: 5, kern: 'sm', fov: 240, mamax: 500 }, kern: ['sm'], tmax: 5, win: 'brain' }, bone: { name: '骨窗重建', from: 'brain', p: { thk: 1.25, inc: 1.2, kern: 'bo', fov: 240 }, kern: ['bo'], tmax: 2, win: 'bone' } } },
  'ct-neck': { name: '头颈血管 CTA', blurb: '从主动脉弓到颅顶，看颈动脉和颅内动脉。', vol: 'neck', size: 1900000, dref: 19, tgt: { z: [22, 372] }, box: [92, 206, 85, 195], body: '主动脉弓到颅顶', drl: ['颈部 CTA', 30, 1130], prep: ['id', 'metal', 'fix', 'iv', 'out'], ask: 1, resp: 0, weight: 62,
    setup: [{ ...arms, opts: [['down', '双臂放在身体两侧，肩部下沉'], ['up', '双臂上举过头']], ok: 'down', why: '双肩下沉能减少下颈部的条状伪影。' }, table, iv],
    seq: { cta: { name: '动脉期', c: 1, p: { kv: 100, q: 150, pitch: 1, thk: .75, inc: .7, kern: 'st', ir: 3, fov: 200, dir: 'up', roi: 1, thr: 100, post: 4, fix: 18 }, kern: ['st'], tmax: 1.25, win: 'cta', enh: [[1, 230, 0, '颈动脉']] } }, inj: { vol: 65, rate: 5, conc: 350, sal: 40 } },
  'ct-chest': { name: '胸部', blurb: '常规平扫和低剂量肺癌筛查。', vol: 'trunk', size: 2300000, dref: 28, tgt: { z: [398, 656] }, box: [58, 360, 48, 256], body: '肺尖到肺底', drl: ['胸部', 15, 470], prep: ['id', 'metal', 'breath', 'out'], resp: 1, setup: [arms, table],
    seq: { lung: { name: '肺窗薄层', p: { q: 100, pitch: 1.2, thk: 1.25, inc: 1.2, kern: 'lu', fov: 360 }, kern: ['lu'], tmax: 1.5, win: 'lung' }, med: { name: '纵隔窗重建', from: 'lung', p: { thk: 5, inc: 5, kern: 'st', fov: 360 }, kern: ['st'], tmax: 5, win: 'med' }, ld: { name: '低剂量筛查', p: { q: 25, pitch: 1.2, thk: 1.25, inc: 1.2, kern: 'lu', ir: 3, fov: 360, mamax: 200 }, kern: ['lu'], tmax: 1.5, win: 'lung', low: 1 } } },
  'ct-pe': { name: '肺动脉 CTPA', blurb: '排查肺栓塞。对比剂时机是关键。', vol: 'trunk', size: 2300000, dref: 28, tgt: { z: [410, 640] }, box: [58, 360, 48, 256], body: '肺动脉及分支', drl: ['胸部', 15, 470], prep: ['id', 'metal', 'breath', 'iv', 'out'], ask: 1, resp: 1, setup: [arms, table, iv], weight: 62,
    seq: { pa: { name: '肺动脉期', c: 1, p: { kv: 100, q: 120, pitch: 1.2, thk: 1.25, inc: 1, kern: 'st', ir: 3, fov: 360, dir: 'up', roi: 2, thr: 120, post: 5, fix: 14 }, kern: ['st'], tmax: 1.5, win: 'cta', enh: [[2, 230, 0, '肺动脉']] } }, inj: { vol: 70, rate: 5, conc: 350, sal: 40 } },
  'ct-abd': { name: '上腹部增强', blurb: '平扫、动脉晚期和门静脉期，看肝脏病灶。', vol: 'trunk', size: 2300000, dref: 32, tgt: { z: [278, 456] }, box: 'body', body: '膈顶到肾下极', drl: ['腹部', 20, 790], prep: ['id', 'metal', 'breath', 'iv', 'out'], ask: 1, resp: 1, setup: [arms, table, iv], weight: 62,
    seq: { nc: { name: '平扫', p: { q: 180, pitch: 1, thk: 5, inc: 5, kern: 'st', fov: 380 }, kern: ['st'], tmax: 5, win: 'abd', enh: [[7, -99, 12, '肝脏']] },
      art: { name: '动脉晚期', c: 1, p: { q: 180, pitch: 1, thk: 2.5, inc: 2.5, kern: 'st', ir: 3, fov: 380, roi: 1, thr: 150, post: 16, fix: 35 }, kern: ['st'], tmax: 3, win: 'abd', enh: [[1, 170, 0, '主动脉'], [6, 45, 170, '门静脉'], [7, 0, 42, '肝脏']] },
      pv: { name: '门静脉期', c: 1, p: { q: 180, pitch: 1, thk: 5, inc: 5, kern: 'st', fov: 380, tm: 'fix', fix: 70, post: 50, thr: 150 }, kern: ['st'], tmax: 5, win: 'abd', enh: [[7, 50, 0, '肝脏'], [6, 100, 0, '门静脉']] } }, inj: { vol: 95, rate: 4, conc: 350, sal: 30 } },
  'ct-lsp': { name: '腰椎', blurb: '薄层骨算法和软组织重建，小视野。', vol: 'trunk', size: 2300000, dref: 32, tgt: { z: [180, 374] }, box: [160, 258, 108, 246], body: '第 1 腰椎到第 1 骶椎', drl: ['腰椎（螺旋）', 25, 580], prep: ['id', 'metal', 'knee', 'out'], setup: [arms, table],
    seq: { bone: { name: '骨算法薄层', p: { q: 220, pitch: .9, thk: 1.25, inc: 1.2, kern: 'bo', fov: 180, cy: 31, cx: -5 }, kern: ['bo'], tmax: 1.5, win: 'bone' }, soft: { name: '软组织重建', from: 'bone', p: { thk: 3, inc: 3, kern: 'st', fov: 180, cy: 31, cx: -5 }, kern: ['st'], tmax: 3, win: 'med' } } }
};
for (const r of Object.values(R)) for (const s of Object.values(r.seq)) { s.p = { ...B, ...(s.from ? r.seq[s.from].p : {}), ...s.p, dref: r.dref }; s.p.tn = s.p.thk; }
const ASK = [
  { k: 'id', q: '请说出你的姓名、出生日期和这次要检查的部位。' }, { k: 'preg', q: '有没有怀孕，或者可能怀孕？' }, { k: 'metal', q: '检查部位有没有金属物品，或者体内植入物？' },
  { k: 'coop', q: '能平躺不动吗？需要时能屏住气吗？' }, { k: 'prior', q: '最近做过同样的检查吗？' }];
const ASKC = [{ k: 'allergy', q: '以前打过造影剂吗？有没有过敏、哮喘？' }, { k: 'renal', q: '肾功能怎么样？有没有吃二甲双胍？' }, { k: 'thyroid', q: '有没有甲亢，或者严重的心脏病？' }];
for (const r of Object.values(R)) if (r.ask) r.ask = ASKC;
const NONE = { id: '姓名、出生日期和检查部位都与申请单一致。', preg: '没有怀孕的可能。', metal: '没有金属物品，也没有植入物。', coop: '可以平躺，也能按要求屏气。', prior: '最近没有做过。', allergy: '两年前打过，没有不舒服。没有哮喘。', renal: '上周查过，eGFR 92。没有吃二甲双胍。', thyroid: '都没有。' };
const PREP = [
  { k: 'id', t: '在操作台上再次核对姓名、部位和方案', why: '选错患者或方案会造成不必要的照射。' }, { k: 'metal', t: '取下检查部位的金属物品', why: '金属会产生放射状伪影，遮住旁边的组织。' }, { k: 'fix', t: '用头架和固定带固定头部', why: '头部移动会让图像模糊，甚至要重新照射。' },
  { k: 'breath', t: '练习吸气后屏气', why: '扫描时呼吸，会让肺底和肝脏错位。练习过的患者屏气更久。' }, { k: 'knee', t: '膝下垫软垫，让腰部贴近床面', why: '腰部放松，患者更容易保持不动。' }, { k: 'iv', t: '先推盐水试通路，并交代发热感和外渗时怎样呼叫', why: '高速注射前确认针在血管里。患者知道会发热，就不容易动。' }, { k: 'out', t: '请无关人员离开扫描间，关好防护门', why: '扫描时其他人不应受到照射。必须陪同的人要穿防护用品。' }];

/* ---------- Cases. want: parameters to change when the defaults do not suit the patient; preset: settings left by the previous shift ---------- */
const CASES = [
  { id: 't1', region: 'ct-head', title: '头部外伤 2 小时', who: '男，38 岁，急诊', order: '头颅 CT 平扫，排除颅内出血和骨折。', form: '分诊记录：神志清楚，左侧头皮肿胀。', a: { metal: '左耳戴着耳钉。没有植入物。', coop: '可以躺着不动。' }, ok: true, need: ['brain', 'bone'], metal: [160, 128, 45], lesions: [{ c: [141, 105, 95], r: [9, 30, 24], hu: 68, on: [14, 0] }], tip: '骨窗用同一次扫描的数据重建，不需要再照射一次。' },
  { id: 't2', region: 'ct-head', title: '突然说话不清 1.5 小时', who: '女，74 岁，急诊', order: '疑似急性脑卒中，请马上做头颅 CT 平扫，排除出血。', form: '家属代述：有高血压。', a: { coop: '患者烦躁，头不停地转。', metal: '没有。活动假牙已经取下。' }, ok: true, need: ['brain'], motion: 3.1, want: { brain: { pitch: 1, rot: .5, mamax: 800 } }, wantGE: { pitch: .984 }, lesions: [{ c: [44, 100, 92], r: [20, 26, 16], hu: 24, on: [14], a: .75 }], tip: '患者停不下来，就让扫描更快。注意管电流上限够不够。' },
  { id: 't3', region: 'ct-head', title: '脑出血后第 3 天复查', who: '男，61 岁，住院', order: '头颅 CT 平扫，和前片比较血肿大小。', form: '病房带来前片光盘。', a: { prior: '3 天前做过，医生要求今天复查，申请单上写明了原因。' }, ok: true, need: ['brain'], preset: { brain: { q: 90, kern: 'bo' } }, lesions: [{ c: [114, 108, 88], r: [13, 17, 12], hu: 62, on: [14] }], tip: '参数被人改过。先看噪声和重建算法，再决定要不要重新扫描。' },
  { id: 't4', region: 'ct-head', title: '反复头晕 1 个月', who: '申请单：王某，男，56 岁，门诊', order: '头颅 CT 平扫。', form: '患者由外勤人员送来。', a: { id: '我姓黄，今年 65 岁，医生让我来拍腰。' }, ok: false, need: [], lesions: [], why: '患者说的姓名、年龄和部位都与申请单不符，可能送错了人。应先停下，与病房和开单医生核对清楚。' },
  { id: 't5', region: 'ct-neck', title: '一过性左手无力', who: '男，66 岁，门诊', order: '头颈 CTA，看颈动脉和颅内动脉有没有狭窄。', form: '患者自己填写：有高血压，戴项链。', a: { metal: '戴着项链。没有植入物。' }, ok: true, need: ['cta'], metal: [139, 90, 45], lesions: [{ c: [161, 114, 180], r: [6, 6, 9], hu: 45, on: [1], a: .72 }], tip: '监测主动脉弓，到阈值后很快开始，抢在颈静脉变亮之前扫完。' },
  { id: 't6', region: 'ct-neck', title: '头晕，心功能差', who: '女，79 岁，住院', order: '头颈 CTA。', form: '病房：心力衰竭病史，目前稳定，心内科同意检查。', a: { thyroid: '没有甲亢。有心力衰竭，目前平稳，心内科医生已同意。', allergy: '去年打过，没有不舒服。' }, ok: true, need: ['cta'], slow: 1.6, preset: { cta: { tm: 'fix', fix: 18 } }, want: { cta: { post: 9 } }, lesions: [], tip: '心功能差的患者，对比剂到得晚。固定延迟很容易扫早。' },
  { id: 't7', region: 'ct-neck', title: '颈动脉支架术前', who: '男，70 岁，住院', order: '头颈 CTA，测量颈动脉狭窄程度。', form: '病房带来既往超声报告。', a: { renal: '昨天查过，eGFR 78。没有吃二甲双胍。' }, ok: true, need: ['cta'], preset: { cta: { thk: 3, inc: 3, kern: 'bo' } }, lesions: [{ c: [162, 114, 186], r: [6, 6, 10], hu: 40, on: [1], a: .8 }], tip: '血管要做多平面重建，层厚和算法都很重要。' },
  { id: 't8', region: 'ct-neck', title: '头痛，要求做血管检查', who: '女，47 岁，门诊', order: '头颈 CTA。', form: '患者自己填写：近来心慌、手抖、消瘦。', a: { thyroid: '上周刚查出甲亢，还没开始吃药，心跳很快。' }, ok: false, need: [], lesions: [], why: '甲亢还没有控制，碘对比剂可能加重病情。应先停下，与开单医生和内分泌科商量，考虑换成不用碘对比剂的检查。' },
  { id: 't9', region: 'ct-chest', title: '咳嗽 3 周', who: '女，52 岁，门诊', order: '胸部 CT 平扫。', form: '患者自己填写：无手术史。', a: { metal: '穿着带钢圈的内衣，戴着项链。' }, ok: true, need: ['lung', 'med'], metal: [205, 58, 540], lesions: [{ c: [105, 150, 555], r: [8, 8, 8], hu: 30, on: [19, 0, 2, 3] }], tip: '一次扫描可以重建出肺窗和纵隔窗两组图像。' },
  { id: 't10', region: 'ct-chest', title: '肺癌筛查', who: '男，60 岁，体检', order: '低剂量胸部 CT，肺癌筛查。', form: '吸烟 35 年，没有症状。', a: { prior: '去年做过一次低剂量筛查，今年是年度复查。' }, ok: true, need: ['ld'], lesions: [{ c: [300, 165, 575], r: [4, 4, 4], hu: 20, on: [19, 0] }], tip: '没有症状的人做筛查，剂量要尽量低，能看清肺结节就够。' },
  { id: 't11', region: 'ct-chest', title: '慢阻肺，气促加重', who: '男，77 岁，住院', order: '胸部 CT 平扫。', form: '病房：鼻导管吸氧。', a: { coop: '可以平躺一会儿，但气促，只能憋两三秒。' }, ok: true, need: ['lung', 'med'], hold: 2.4, want: { lung: { pitch: 1.5, rot: .35 } }, wantGE: { pitch: 1.375 }, lesions: [], tip: '憋气时间短，就要扫得快。可以提高螺距，也可以缩短旋转时间。' },
  { id: 't12', region: 'ct-chest', title: '咳嗽 1 周', who: '女，29 岁，门诊', order: '胸部 CT 平扫。', form: '患者自己填写：怀孕一栏没有填。', a: { preg: '月经推迟了快 3 周，还没有检查。' }, ok: false, need: [], lesions: [], why: '有怀孕的可能，而且病情不急。应先停下，查清是否怀孕，再由医生判断有没有必要做，或者换一种检查。' },
  { id: 't13', region: 'ct-pe', title: '突发胸痛、气促', who: '女，58 岁，急诊', order: 'CTPA，排除肺栓塞。', form: '急诊：D-二聚体升高，术后第 6 天。', a: { coop: '可以平躺，能憋 10 秒左右。' }, ok: true, need: ['pa'], hold: 10, lesions: [{ c: [178, 161, 523], r: [20, 5, 7], hu: 48, on: [2] }, { c: [262, 178, 530], r: [12, 6, 9], hu: 48, on: [2] }], tip: '监测肺动脉。阈值到了以后，只留出屏气的时间。' },
  { id: 't14', region: 'ct-pe', title: '气促，心力衰竭', who: '男，72 岁，住院', order: 'CTPA，排除肺栓塞。', form: '病房：射血分数 28%，心内科同意检查。', a: { thyroid: '没有甲亢。心力衰竭多年，心内科医生同意检查。', coop: '能平躺，能憋 8 秒左右。' }, ok: true, need: ['pa'], hold: 8, slow: 1.9, preset: { pa: { tm: 'fix', fix: 10 } }, lesions: [{ c: [262, 176, 526], r: [13, 7, 9], hu: 48, on: [2] }, { c: [155, 165, 520], r: [12, 6, 8], hu: 48, on: [2] }], tip: '上一班用的是固定延迟。想一想，这位患者的对比剂什么时候到。' },
  { id: 't15', region: 'ct-pe', title: '产后 2 周胸闷', who: '女，33 岁，急诊', order: 'CTPA，排除肺栓塞。', form: '急诊：下肢静脉超声发现血栓。', a: { preg: '两周前刚分娩，没有再次怀孕。', coop: '能平躺，能憋 10 秒左右。' }, ok: true, need: ['pa'], hold: 10, presetInj: { vol: 40, rate: 2 }, preset: { pa: { kv: 120, q: 260 } }, lesions: [], tip: '看一看注射速度、管电压和剂量，这几项被人改过。' },
  { id: 't16', region: 'ct-pe', title: '下肢肿胀、气促', who: '男，49 岁，急诊', order: 'CTPA，排除肺栓塞。', form: '急诊：生命体征平稳。', a: { allergy: '5 年前打造影剂后全身起疹、血压掉下来，抢救过。' }, ok: false, need: [], lesions: [], why: '以前对碘对比剂有过严重过敏反应。应先停下，与急诊和放射科医生商量，改用其他检查，或在有充分准备时再决定。' },
  { id: 't17', region: 'ct-abd', title: '超声发现肝脏结节', who: '男，55 岁，门诊', order: '上腹部 CT 平扫加增强，看肝脏结节性质。', form: '患者自己填写：乙肝 20 年。', a: { metal: '系着皮带。没有植入物。' }, ok: true, need: ['nc', 'art', 'pv'], metal: [215, 60, 300], lesions: [{ c: [112, 125, 400], r: [13, 13, 13], hu: 52, g: 20 }], tip: '三期在同一次注射里完成。平扫要在注射之前做。' },
  { id: 't18', region: 'ct-abd', title: '结肠癌术后复查', who: '女，63 岁，门诊', order: '上腹部 CT 增强，看有没有肝转移，只做门静脉期。', form: '患者自己填写：半年前手术。', a: { prior: '半年前做过，这次是医生安排的复查。', renal: '上周查过，eGFR 85。没有吃二甲双胍。' }, ok: true, need: ['pv'], preset: { pv: { fix: 40 } }, lesions: [{ c: [105, 150, 385], r: [11, 11, 11], hu: 38, g: 21 }, { c: [150, 105, 415], r: [8, 8, 8], hu: 38, g: 21 }], tip: '转移灶血供少，肝脏最亮时最容易看到。申请单只要一期，不要多扫。' },
  { id: 't19', region: 'ct-abd', title: '上腹痛，黄疸', who: '男，68 岁，住院', order: '上腹部增强 CT，动脉晚期和门静脉期，看胰腺。', form: '病房：昨天胃镜未见异常。', a: { coop: '能平躺，但只能憋 6 秒左右。' }, ok: true, need: ['art', 'pv'], hold: 6, preset: { art: { post: 4, mamax: 120 } }, lesions: [{ c: [185, 118, 345], r: [10, 9, 10], hu: 38, g: 21 }], tip: '动脉晚期要比动脉早期多等十几秒，胰腺和富血供病灶这时最清楚。' },
  { id: 't20', region: 'ct-abd', title: '右上腹胀痛', who: '女，71 岁，门诊', order: '上腹部 CT 平扫加增强。', form: '患者自己填写：糖尿病 15 年。', a: { renal: '医生说我肾不好，上周查的 eGFR 是 22。每天吃二甲双胍。' }, ok: false, need: [], lesions: [], why: 'eGFR 只有 22，还在吃二甲双胍。应先停下，与开单医生和肾内科商量，决定是否改做平扫、超声或 MRI，以及二甲双胍怎样停用。' },
  { id: 't21', region: 'ct-lsp', title: '高处跌落后腰痛', who: '男，44 岁，急诊', order: '腰椎 CT，排除骨折。', form: '急诊：双下肢活动正常。', a: { metal: '皮带和钥匙还在身上。没有植入物。' }, ok: true, need: ['bone', 'soft'], metal: [213, 60, 250], lesions: [{ c: [209, 165, 320], r: [19, 15, 1.6], hu: 90, on: [0] }], tip: '视野缩小到脊柱，骨小梁才看得清。视野中心要移到脊柱上。' },
  { id: 't22', region: 'ct-lsp', title: '腰痛伴右腿麻', who: '女，50 岁，门诊', order: '腰椎 CT，看椎间盘和椎管。', form: '患者自己填写：无外伤。', a: {}, ok: true, need: ['bone', 'soft'], preset: { bone: { fov: 400, thk: 5, inc: 8 } }, lesions: [], tip: '看看上一班留下的视野、层厚和层间隔。' },
  { id: 't23', region: 'ct-lsp', title: '剧烈腰痛，躺不住', who: '男，59 岁，急诊', order: '腰椎 CT，排除骨质破坏。', form: '急诊：已用止痛药。', a: { coop: '疼得厉害，最多能躺着不动几秒钟。' }, ok: true, need: ['bone', 'soft'], motion: 4.2, want: { bone: { pitch: 1.35, rot: .35, mamax: 1000 } }, wantGE: { pitch: 1.375 }, lesions: [{ c: [212, 172, 285], r: [12, 11, 9], hu: 45, on: [0] }], tip: '缩短扫描时间，同时保证有足够的管电流。' },
  { id: 't24', region: 'ct-lsp', title: '搬重物后腰痛', who: '女，31 岁，门诊', order: '腰椎 CT。', form: '患者自己填写：怀孕一栏写“不确定”。', a: { preg: '正在备孕，这个月的月经还没来。' }, ok: false, need: [], lesions: [], why: '有怀孕的可能，腰椎扫描时子宫就在照射范围里，病情也不急。应先停下，查清是否怀孕，再考虑推迟或换成 MRI。' }
];
Object.keys(R).forEach((r, i) => CASES.push({ id: 't' + (31 + i), region: r, title: '自由练习', who: '标准体型，不计分', order: '任意修改参数，观察图像和剂量怎样变化。', form: '', a: {}, ok: true, need: Object.keys(R[r].seq), free: true, lesions: [], tip: '建议每次只改一个参数，扫描后和上一幅比较。' }));
const FLAWS = [['noise', '噪声太大'], ['cover', '范围没扫全'], ['fovcut', '视野不合适'], ['motion', '运动伪影'], ['metal', '金属伪影'], ['timing', '对比剂时机不对'], ['lens', '照到晶状体'], ['kernel', '重建算法不对'], ['thick', '层厚或间隔太大'], ['none', '没有问题']];
const FIX = { noise: '提高自动管电流的目标或最大管电流，也可以增加层厚或迭代强度。检查身体中心是否对准机架中心。', cover: '在定位像上拖动起止线，把目标全部包进去，两端各多留约 1 cm。', fovcut: '调整视野大小和中心，包住要看的结构，周围留少许空间。改视野可以用原始数据重建，不需要再扫描。', motion: '提高螺距或缩短旋转时间，让扫描更快。扫描前练习屏气，并固定好扫描部位。', metal: '取下金属物品后再扫描。', timing: '用跟踪触发，把监测位置放在目标血管上，并检查阈值、触发后延迟和注射速度。', lens: '回到摆位，让下颌内收，再从枕骨大孔开始扫描。', kernel: '改用适合的重建算法，用原始数据重建即可，不需要再扫描。', thick: '减小层厚，并让层间隔不大于层厚。用原始数据重建即可。' };
const WIN = { brain: ['脑窗', 80, 40], bone: ['骨窗', 2000, 400], lung: ['肺窗', 1500, -600], med: ['纵隔窗', 400, 40], abd: ['腹窗', 350, 60], cta: ['血管窗', 750, 220] };
root.CTDATA = { VENDORS: V, REGIONS: R, ASK, NONE, PREP, CASES, FLAWS, FIX, WIN };
})(typeof window !== 'undefined' ? window : globalThis);
