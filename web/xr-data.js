/* X-ray vendor parameter names, regions, projections, exposure settings and cases. The internal parameters p are:
   cz central ray height, cx sideways or front-back offset, rot patient rotation, ang tube tilt towards the head, sid source to detector distance in cm, fw and fh field width and height in mm,
   kv tube voltage, mas manual exposure, ma tube current, aec chambers (off side mid all), grid, foc focal spot (s small, l large), resp breathing (in ex free). */
(function (root) {
'use strict';
const F = (k, label, unit, min, max, step, tip) => ({ k, label, unit, min, max, step, tip }), O = (k, label, unit, opts, tip) => ({ k, label, unit, tip, num: typeof (Array.isArray(opts[0]) ? opts[0][0] : opts[0]) === 'number', opts: opts.map(x => Array.isArray(x) ? x : [x, String(x)]) });
const MAS = [.5, .63, .8, 1, 1.25, 1.6, 2, 2.5, 3.2, 4, 5, 6.3, 8, 10, 12.5, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160], near = (a, v) => a.reduce((x, y) => Math.abs(Math.log(y / v)) < Math.abs(Math.log(x / v)) ? y : x);
const T = {
  cz: '中心线对准的高度，从虚拟人体底端算起。也可以在摆位画面里拖动。', cx: '中心线在画面里左右移动的距离。0 为要拍部位的中央。', rot: '患者身体转了多少度。0 为没有旋转。', ang: '球管向头侧倾斜的角度。颈椎正位要向头侧倾斜，才能看清椎间隙。', sid: '焦点到探测器的距离。远一些，心影和颈椎放大得少，但需要更多曝光量。',
  fw: '探测器上照射野的宽。包住要看的部位，边上留一点就够。', fh: '探测器上照射野的高。',
  kv: '管电压。厚的部位和胸部用高一些，穿透力强，剂量低，但对比度下降。', mas: '管电流乘以时间。太低颗粒多，太高患者多受照射。开自动曝光时由机器决定。', ma: '管电流越大，曝光时间越短，运动模糊越少。小焦点能承受的管电流低。', aec: '自动曝光控制。选中的电离室要被重点部位盖住，否则曝光会偏高或偏低。', grid: '滤线栅能挡住散射线。厚的部位要用，四肢薄，不用可以少受照射。', foc: '小焦点图像更锐利，适合四肢。大焦点能用更大的管电流，适合躯干。', resp: '曝光时患者的呼吸状态。胸片要深吸气后屏住，腹部和腰椎在呼气后屏住。'
};
const AEC = [['off', '手动曝光'], ['side', '两侧电离室'], ['mid', '中间电离室'], ['all', '三个都用']], GRID = [[1, '使用'], [0, '不使用']], FOC = [['s', '小焦点'], ['l', '大焦点']], RESP = [['in', '吸气后屏气'], ['ex', '呼气后屏气'], ['free', '平静呼吸']], SID = [100, 110, 115, 150, 180], MA = [100, 160, 200, 250, 320, 400, 500, 630];
const tabs = (a, b, n) => ({ [a]: [F('cz', n.cz, 'mm', 0, 680, 1, T.cz), F('cx', n.cx, 'mm', -150, 150, 1, T.cx), F('rot', '患者旋转', '°', -30, 30, 1, T.rot), F('ang', n.ang, '°', -30, 30, 1, T.ang), O('sid', n.sid, 'cm', SID, T.sid), F('fw', n.fw, 'mm', 80, 430, 5, T.fw), F('fh', n.fh, 'mm', 80, 430, 5, T.fh)],
  [b]: [F('kv', n.kv, 'kV', 40, 150, 1, T.kv), O('mas', n.mas, 'mAs', MAS, T.mas), O('ma', n.ma, 'mA', MA, T.ma), O('aec', n.aec, '', AEC, T.aec), O('grid', n.grid, '', GRID, T.grid), O('foc', n.foc, '', FOC, T.foc), O('resp', '呼吸配合', '', RESP, T.resp)] });
const rank = '没有找到公开的 X 线摄影设备分型号中标排名，这里选的是该厂商的一款固定式 DR。', near2 = '参数名称按公开资料的常见写法整理，属近似，没有经过厂商核对。';
const VENDORS = {
  ge: { name: 'GE', model: 'Definium 656 HD', run: 'Expose', why: rank, note: near2, tabs: tabs('Positioner', 'Technique', { cz: '中心线高度', cx: '中心线偏移', ang: 'Tube Angle', sid: 'SID', fw: 'Collimator Width', fh: 'Collimator Height', kv: 'kVp', mas: 'mAs', ma: 'mA', aec: 'AEC Ion Chambers', grid: 'Grid', foc: 'Focal Spot' }) },
  siemens: { name: '西门子', model: 'YSIO X.pree', run: 'Exposure', why: rank, note: near2, tabs: tabs('Position', 'Exposure', { cz: '中心线高度', cx: '中心线偏移', ang: 'Tube tilt', sid: 'SID', fw: 'Collimation width', fh: 'Collimation height', kv: 'kV', mas: 'mAs', ma: 'mA', aec: 'AEC fields', grid: 'Grid', foc: 'Focus' }) },
  philips: { name: '飞利浦', model: 'DigitalDiagnost C90', run: 'Expose', why: rank, note: near2, tabs: tabs('Geometry', 'Exposure', { cz: '中心线高度', cx: '中心线偏移', ang: 'Tube angulation', sid: 'SID', fw: 'Collimation W', fh: 'Collimation H', kv: 'kV', mas: 'mAs', ma: 'mA', aec: 'AEC chambers', grid: 'Grid', foc: 'Focus' }) },
  uih: { name: '联影', model: 'uDR 780i', run: '曝光', why: rank, note: near2, tabs: tabs('摆位', '曝光条件', { cz: '中心线高度', cx: '中心线偏移', ang: '球管角度', sid: 'SID', fw: '照射野宽', fh: '照射野高', kv: 'kV', mas: 'mAs', ma: 'mA', aec: 'AEC 电离室', grid: '滤线栅', foc: '焦点' }) }
};

/* ---------- Questions and preparation ---------- */
const ASK = [{ k: 'id', q: '姓名、出生日期和检查部位、左右侧对得上吗？' }, { k: 'inj', q: '受过伤吗？有没有麻木、无力或不能动？' }, { k: 'preg', q: '有没有怀孕的可能？' }, { k: 'metal', q: '要拍的部位有金属、膏药或首饰吗？' }, { k: 'coop', q: '能不能按要求站立、转身、屏气？' }, { k: 'prior', q: '最近拍过同一部位吗？' }];
const NONE = { id: '都对得上，和申请单一致。', inj: '没有受伤，没有麻木和无力。', preg: '没有怀孕的可能。', metal: '没有。', coop: '可以。', prior: '最近没有拍过。' };
const PREP = [{ k: 'metal', t: '取下照射野内的金属、膏药和厚衣物', why: '金属会挡住要看的结构，衣扣和膏药会被误认成病变。' }, { k: 'breath', t: '讲明呼吸口令，并练习一次', why: '呼吸不对会改变肺和膈肌的位置，也会让图像模糊。' }, { k: 'still', t: '用沙袋或海绵垫稳，提醒曝光时不动', why: '固定好可以减少模糊和重拍。' }, { k: 'guard', t: '遮挡照射野外的敏感器官，防护用品不进入照射野', why: '减少不必要的照射。防护用品进入照射野会挡住图像，还会让自动曝光偏高。' }, { k: 'out', t: '请陪同人员离开，关好防护门', why: '曝光时机房内只留患者。确实需要陪扶时，陪扶的人要穿防护用品。' }];
const MARK = { k: 'mark', t: '左右标记', opts: [['edge', '曝光前放好，在照射野边缘，标患者的正确一侧'], ['over', '曝光前放好，压在要看的部位上'], ['post', '先不放，曝光后在电脑上加字']], ok: 'edge', why: '标记要在曝光时一起拍进图像，才能可靠地分清左右。放在边缘不会挡住结构。' };
const pos = (ok, b, c, why) => ({ k: 'pos', t: '身体姿势', opts: [['a', ok], ['b', b], ['c', c]], ok: 'a', why });

/* ---------- Image problems ---------- */
const FLAWS = [['none', '没有问题'], ['under', '曝光不足'], ['over', '曝光过度'], ['cut', '部位没有包全'], ['wide', '照射野过大'], ['rot', '体位旋转'], ['center', '中心线或距离不对'], ['resp', '呼吸配合不对'], ['motion', '运动模糊'], ['kv', '管电压不合适'], ['grid', '滤线栅使用不当'], ['metal', '金属异物'], ['mark', '左右标记不合格']];
const FIX = { under: '图像颗粒多。增加 mAs，或检查电离室有没有选对。', over: '患者多受了照射。降低 mAs，或检查电离室有没有选对。', cut: '移动中心线，或适当放大照射野，把要看的部位包全。', wide: '缩小照射野。照射范围小，剂量和散射线都会减少。', rot: '把患者转正，让两侧对称，再曝光。', center: '把中心线对准要看的部位中央，并核对球管角度和 SID。', resp: '重新讲明口令，看到患者屏住气后再曝光。', motion: '增大管电流以缩短曝光时间，固定好患者后重拍。', kv: '按部位的厚薄改管电压。', grid: '躯干和颈椎要用滤线栅，四肢不用。', metal: '取下照射野内的金属后重拍。', mark: '重拍时先把标记放在照射野边缘、患者的正确一侧。' };

/* ---------- Regions. box is the range to include [x0,x1,y0,y1,z0,z1] ---------- */
const base = { cx: 0, rot: 0, ang: 0, sid: 110, ma: 320, aec: 'off', grid: 1, foc: 'l', resp: 'free' }, v = (name, dir, box, p, o = {}) => ({ name, dir, box, p: { ...base, cz: (box[4] + box[5]) / 2, ...p }, ...o });
const REGIONS = {
  'xr-chest': { name: '胸部', body: '两肺', vol: 'trunk', F: 520, size: 2215671, side: 'R', blurb: '站立后前位和侧位。', prep: ['metal', 'breath', 'guard', 'out'],
    setup: [pos('站直贴近探测器，下巴抬高，双肩向前转，让肩胛骨离开肺野', '站直贴近探测器，双手自然下垂', '坐在椅子上，背靠探测器', '双肩向前转，肩胛骨才不会盖住肺。坐位和前后位会让心影放大。'), MARK],
    views: { pa: v('胸部后前位', 'pa', [62, 356, 72, 255, 402, 654], { kv: 120, mas: 2, sid: 180, fw: 350, fh: 400, aec: 'side', resp: 'in' }, { lim: .4 }), lat: v('胸部侧位', 'lat', [62, 356, 78, 250, 402, 654], { kv: 125, mas: 5, sid: 180, fw: 300, fh: 400, aec: 'mid', resp: 'in' }, { lim: 1.5 }) } },
  'xr-abd': { name: '腹部', body: '膈肌到耻骨联合', vol: 'trunk', F: 520, size: 2215671, side: 'R', blurb: '仰卧位和站立位平片。', prep: ['metal', 'breath', 'guard', 'out'],
    setup: [pos('身体正中对准探测器中线，双臂离开身体两侧', '双臂放在腹部上', '身体向一侧倾斜，膝盖弯曲到胸前', '手臂不能进入照射野。身体放正，两侧的髂骨才对称。'), MARK],
    views: { sup: v('腹部仰卧前后位', 'ap', [62, 358, 50, 250, 88, 378], { kv: 75, mas: 25, fw: 350, fh: 430, sid: 100, aec: 'all', resp: 'ex' }, { lim: 10 }), ere: v('腹部站立前后位', 'ap', [62, 358, 50, 250, 262, 478], { kv: 80, mas: 25, fw: 390, fh: 300, aec: 'all', resp: 'ex' }, { lim: 10 }) } },
  'xr-pelvis': { name: '骨盆', body: '两侧髂骨到股骨上段', vol: 'trunk', F: 520, size: 2215671, side: 'R', blurb: '仰卧前后位，看两侧髋关节。', prep: ['metal', 'still', 'guard', 'out'],
    setup: [pos('仰卧，骨盆放平，双脚尖向内转约 15°', '仰卧，双脚自然向外倒', '仰卧，双膝弯曲立起', '脚尖向内转，股骨颈才能完整展开。怀疑骨折时不能强行转动，保持原来的姿势。'), MARK],
    views: { ap: v('骨盆前后位', 'ap', [48, 366, 60, 250, 34, 246], { kv: 75, mas: 25, fw: 400, fh: 280, sid: 100, aec: 'side', resp: 'free' }, { lim: 10 }) } },
  'xr-lsp': { name: '腰椎', body: '第 12 胸椎到骶骨', vol: 'trunk', F: 460, size: 2215671, side: 'R', blurb: '仰卧前后位和侧位。', prep: ['metal', 'breath', 'still', 'guard', 'out'],
    setup: [pos('髋和膝弯曲，让腰背贴近床面', '双腿伸直平放', '双手垫在腰下', '弯曲髋膝能减小腰椎前凸，椎间隙与中心线平行，看得更清楚。'), MARK],
    views: { ap: v('腰椎前后位', 'ap', [168, 252, 110, 246, 175, 400], { kv: 75, mas: 25, fw: 200, fh: 320, sid: 100, aec: 'mid', resp: 'ex' }, { lim: 10 }), lat: v('腰椎侧位', 'lat', [165, 255, 118, 242, 175, 400], { kv: 90, mas: 50, fw: 220, fh: 330, sid: 100, aec: 'mid', resp: 'ex' }, { lim: 30 }) } },
  'xr-csp': { name: '颈椎', body: '第 1 颈椎到第 1 胸椎', vol: 'neck', F: 340, size: 681612, side: 'R', blurb: '前后位和站立侧位。', prep: ['metal', 'breath', 'still', 'guard', 'out'],
    setup: [pos('下巴稍抬高，双肩放松下沉', '低头，下巴贴近胸口', '双肩耸起，双手抱头', '抬高下巴，下颌骨才不会盖住颈椎。双肩下沉，下段颈椎才露得出来。'), MARK],
    views: { ap: v('颈椎前后位', 'ap', [104, 174, 105, 180, 106, 212], { kv: 70, mas: 8, fw: 160, fh: 220, sid: 100, ang: 15 }), lat: v('颈椎侧位', 'lat', [100, 178, 100, 178, 112, 236], { kv: 75, mas: 12.5, fw: 180, fh: 220, sid: 180, resp: 'ex' }) } },
  'xr-knee': { name: '膝关节', body: '股骨下段到胫骨上段', vol: 'leg', F: 300, size: 1232994, side: 'L', blurb: '左膝前后位和侧位。', prep: ['metal', 'still', 'guard', 'out'],
    setup: [pos('腿伸直，髌骨朝正前方，膝关节放平', '腿伸直，脚尖自然向外倒', '膝下垫高，弯曲 60°', '髌骨朝前，股骨两侧髁才对称，关节间隙才清楚。'), MARK],
    views: { ap: v('膝关节前后位', 'ap', [58, 158, 95, 195, 440, 560], { kv: 65, mas: 5, fw: 160, fh: 210, sid: 100, ma: 200, grid: 0, foc: 's' }), lat: v('膝关节侧位', 'lat', [58, 158, 92, 192, 440, 562], { kv: 65, mas: 4, fw: 160, fh: 210, sid: 100, ma: 200, grid: 0, foc: 's' }) } },
  'xr-ankle': { name: '踝关节', body: '胫腓骨下段到跟骨', vol: 'leg', F: 300, size: 1232994, side: 'L', blurb: '左踝前后位和侧位。', prep: ['metal', 'still', 'guard', 'out'],
    setup: [pos('足尖向上，足背与小腿接近直角，稍向内转', '足尖自然向外倒', '足背用力绷直', '足稍向内转，踝关节两侧的间隙才能同时看清。'), MARK],
    views: { ap: v('踝关节前后位', 'ap', [70, 140, 100, 180, 100, 195], { kv: 58, mas: 3.2, fw: 130, fh: 170, sid: 100, ma: 200, grid: 0, foc: 's' }), lat: v('踝关节侧位', 'lat', [65, 145, 80, 192, 55, 185], { kv: 58, mas: 3.2, fw: 170, fh: 190, sid: 100, ma: 200, grid: 0, foc: 's' }) } }
};

/* ---------- Cases. size scales body thickness, want holds settings suited to the patient, lesions are written into the virtual body ---------- */
const C = (id, region, title, who, order, form, need, why, tip, o = {}) => ({ id, region: 'xr-' + region, title, who, order, form, need, why, tip, ok: true, a: {}, lesions: [], ...o }), no = (id, region, title, who, order, form, a, why) => C(id, region, title, who, order, form, [], why, '', { ok: false, a });
const CASES = [
  C('x1', 'chest', '咳嗽、发热 4 天', '男，45 岁，门诊', '胸部正侧位', '问卷：无特殊。', ['pa', 'lat'], '可以检查。', '正位选两侧电离室，侧位选中间电离室。两张都要深吸气后屏住。', { lesions: [{ c: [112, 170, 476], r: [46, 44, 42], hu: 30, max: -300, soft: 1 }] }),
  C('x2', 'chest', '入职体检', '女，26 岁，体检', '胸部正位', '问卷：无特殊。', ['pa'], '可以检查。', '只申请了正位，不要加拍侧位。项链要取下。', { a: { preg: '没有，刚来过月经。', metal: '戴着一条项链，内衣有金属扣。' }, metal: [[208, 90, 640], [198, 92, 646], [218, 92, 646], [208, 250, 520]] }),
  C('x3', 'chest', '体重较大，气促', '男，58 岁，门诊，体重 105 kg', '胸部正侧位', '问卷：无特殊。', ['pa', 'lat'], '可以检查。', '胸壁厚，管电压要高一些。自动曝光会相应增加曝光量。', { size: 1.28, want: { pa: { kv: 130 }, lat: { kv: 135 } }, lesions: [{ c: [310, 165, 540], r: [9, 9, 9], hu: 40, max: 0 }] }),
  no('x4', 'chest', '咳嗽 2 周', '女，37 岁，门诊', '胸部正侧位', '问卷：无特殊。', { prior: '今天上午在分院刚拍过胸片，片子已经传到系统里了。' }, '当天已经拍过同样的胸片，应先联系医生调阅，确认还有必要再拍。重复检查会增加不必要的照射。'),
  C('x5', 'abd', '突发上腹剧痛', '男，51 岁，急诊', '腹部仰卧位和站立位', '问卷：胃溃疡 5 年。', ['sup', 'ere'], '可以检查。', '站立位要包全两侧膈肌，才能看到膈下游离气体。', { lesions: [{ c: [125, 142, 453], r: [50, 46, 11], hu: -960, max: 100 }], a: { coop: '能站，站久了会疼，需要扶一下。' } }),
  C('x6', 'abd', '右侧腰腹痛', '男，39 岁，门诊', '腹部仰卧位', '问卷：无特殊。', ['sup'], '可以检查。', '看泌尿系结石要包全双肾到耻骨联合。皮带扣要取下。', { lesions: [{ c: [128, 170, 318], r: [5, 5, 7], hu: 1500 }], a: { metal: '系着皮带，裤子有拉链。' }, metal: [[210, 52, 205], [203, 52, 200], [217, 52, 200], [203, 52, 210], [217, 52, 210]] }),
  no('x7', 'abd', '下腹痛 3 天', '女，29 岁，门诊', '腹部仰卧位', '问卷“怀孕”一栏空白。', { preg: '月经推迟了十天，还没有查。' }, '可能已经怀孕，照射野包括盆腔。应先联系医生，确认是否怀孕，并考虑改用超声等检查。'),
  C('x8', 'abd', '停止排气 2 天', '男，67 岁，住院，体重 98 kg', '腹部仰卧位和站立位', '问卷：腹部手术史。', ['sup', 'ere'], '可以检查。', '腹部厚，适当提高管电压。', { size: 1.22, want: { sup: { kv: 84 }, ere: { kv: 88 } } }),
  C('x9', 'pelvis', '摔倒后右髋痛', '女，78 岁，急诊', '骨盆正位', '问卷：骨质疏松。', ['ap'], '可以检查。', '怀疑骨折，双脚保持原来的姿势，不要强行向内转。', { a: { inj: '昨天在家摔倒，右腿不敢动，没有麻木。', preg: '已经绝经。' }, setup: { pos: 'b' }, lesions: [{ c: [98, 152, 93], r: [30, 30, 30], hu: -20, min: 60, n: [-44, 8, -27], t: 2.4 }] }),
  C('x10', 'pelvis', '双髋隐痛半年', '男，46 岁，门诊', '骨盆正位', '问卷：无特殊。', ['ap'], '可以检查。', '两侧髋关节要对称，照射野包括股骨上段。'),
  no('x11', 'pelvis', '备孕期腰骶部酸痛', '女，31 岁，门诊', '骨盆正位', '问卷：无特殊。', { preg: '正在备孕，这个月月经还没来。' }, '可能已经怀孕，症状也不紧急。应先联系医生，排除怀孕或改期再做。'),
  C('x12', 'pelvis', '疼痛难忍，躺不稳', '男，70 岁，急诊', '骨盆正位', '问卷：无特殊。', ['ap'], '可以检查。', '患者会轻微移动。提高管电流，缩短曝光时间。', { motion: 13, want: { ap: { ma: 630 } }, a: { coop: '疼得厉害，身体会不自主地动，可以平躺。' } }),
  C('x13', 'lsp', '腰痛 2 个月', '男，42 岁，门诊', '腰椎正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '照射野收窄到脊柱两侧，图像更清楚，剂量也低。'),
  C('x14', 'lsp', '跌倒后腰痛', '女，69 岁，急诊', '腰椎正侧位', '问卷：骨质疏松。', ['ap', 'lat'], '可以检查。', '翻身时保持脊柱在一条直线上。侧位比正位厚，需要更多曝光量。', { a: { inj: '昨天坐倒在地上，腿没有麻木，能抬腿。', preg: '已经绝经。' }, lesions: [{ c: [209, 160, 322], r: [24, 17, 9], hu: 420, min: 80, n: [0, .15, 1], t: 3.4 }] }),
  C('x15', 'lsp', '腰痛，贴着膏药', '男，55 岁，门诊，体重 95 kg', '腰椎正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '膏药和皮带要去掉。体型厚，管电压提高一些。', { size: 1.2, want: { ap: { kv: 84 }, lat: { kv: 110 } }, a: { metal: '腰上贴着膏药，还有护腰，里面有金属条。' }, metal: [[180, 246, 290], [180, 246, 300], [180, 246, 310], [180, 246, 320], [236, 246, 290], [236, 246, 300], [236, 246, 310], [236, 246, 320]] }),
  no('x16', 'lsp', '颈肩痛 1 个月', '男，50 岁，门诊', '腰椎正侧位', '问卷：无特殊。', { id: '姓名和生日对得上。患者说医生让拍的是脖子，不是腰。' }, '患者说的部位和申请单不一致，应先联系医生更正申请单。不能凭患者的说法自己改部位，也不能照错的申请单拍。'),
  C('x17', 'csp', '颈部酸痛', '女，36 岁，门诊', '颈椎正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '正位球管向头侧倾斜约 15°。侧位用 180 cm 距离减少放大。耳环和项链要取下。', { a: { metal: '戴着耳环和一条项链。' }, metal: [[86, 130, 225], [192, 130, 225], [120, 96, 122], [139, 90, 114], [158, 96, 122]] }),
  C('x18', 'csp', '手指麻木半年', '男，57 岁，门诊', '颈椎正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '侧位时双肩放松下沉，下段颈椎才能露得多一些。', { a: { inj: '没有受过伤。右手手指发麻半年，力气正常，医生已经知道。' }, lesions: [{ c: [139, 119, 176], r: [9, 5, 4], hu: 850 }, { c: [139, 119, 160], r: [9, 5, 4], hu: 850 }] }),
  no('x19', 'csp', '车祸后颈部痛', '男，33 岁，急诊', '颈椎正侧位', '问卷：无特殊。', { inj: '一小时前追尾，脖子很痛，双手发麻，抬手没力气。没有戴颈托。' }, '外伤后有麻木和无力，可能伤到颈髓。应马上停止移动，固定颈部并联系急诊医生，通常改做 CT。站立和转头摆位可能加重损伤。'),
  C('x20', 'csp', '头颈不自主晃动', '女，66 岁，门诊', '颈椎正侧位', '问卷：帕金森病。', ['ap', 'lat'], '可以检查。', '头颈会轻微晃动。提高管电流，缩短曝光时间。', { motion: 22, want: { ap: { ma: 500 }, lat: { ma: 630 } }, a: { preg: '已经绝经。', coop: '能站，头会轻轻晃，自己停不住。' } }),
  C('x21', 'knee', '膝痛 1 年', '女，61 岁，门诊', '左膝正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '中心线对准关节间隙。膝关节薄，不用滤线栅。', { a: { preg: '已经绝经。' } }),
  C('x22', 'knee', '摔倒后左膝肿痛', '男，34 岁，急诊', '左膝正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '怀疑骨折，侧位不要强行弯曲膝关节。', { a: { inj: '骑车摔倒，膝盖肿，脚能动，没有麻木。' }, lesions: [{ c: [113, 108, 535], r: [28, 16, 14], hu: -20, min: 60, n: [.1, 0, 1], t: 1.7 }] }),
  no('x23', 'knee', '膝关节术前检查', '女，58 岁，住院', '右膝正侧位', '问卷：无特殊。', { id: '姓名和生日对得上。患者说要做手术的是左膝，右膝没有不舒服。' }, '左右侧不一致，应先联系医生核实并更正申请单。拍错一侧会影响手术。'),
  C('x24', 'knee', '膝外侧撞伤', '男，22 岁，急诊', '左膝正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '护膝里有金属条，要先取下。', { a: { inj: '打球时被撞到膝盖外侧，能走，没有麻木。', metal: '戴着护膝，两侧有金属条。' }, metal: [[56, 150, 470], [55, 150, 480], [55, 150, 490], [55, 150, 500], [55, 150, 510], [55, 150, 520]], lesions: [{ c: [136, 155, 484], r: [22, 24, 24], hu: -20, min: 60, n: [1, 0, -.55], t: 1.7 }] }),
  C('x25', 'ankle', '扭伤后左踝肿痛', '女，27 岁，急诊', '左踝正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '照射野要包括外踝下端和跟骨。', { a: { inj: '下楼时扭伤，外侧肿，脚趾能动，没有麻木。' }, lesions: [{ c: [128, 149, 136], r: [14, 16, 14], hu: -20, min: 60, n: [.45, .2, 1], t: 1.6 }] }),
  C('x26', 'ankle', '踝部慢性疼痛', '男，48 岁，门诊', '左踝正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '踝关节薄，管电压不要超过 65 kV。'),
  no('x27', 'ankle', '左踝砸伤', '男，40 岁，急诊', '左踝正侧位', '问卷：无特殊。', { inj: '被重物砸到，脚发凉，颜色发白，脚趾没有感觉。' }, '脚发凉、发白、没有感觉，说明血供可能受影响。应马上联系急诊医生先处理，不能为了拍片耽误。'),
  C('x28', 'ankle', '脚踝撞伤，坐不稳', '男，8 岁，家长陪同', '左踝正侧位', '问卷：无特殊。', ['ap', 'lat'], '可以检查。', '孩子会动。提高管电流，小焦点最多用 250 mA，要更高时换大焦点。', { motion: 60, size: .82, want: { ap: { ma: 400, foc: 'l' }, lat: { ma: 400, foc: 'l' } }, a: { inj: '踢球时撞到，能走几步，没有麻木。', preg: '不适用。', coop: '有点害怕，脚会动，家长可以在门外安抚。' } }),
  ...Object.keys(REGIONS).map((r, i) => ({ id: 'x' + (31 + i), region: r, title: '自由练习', who: '标准体型，不计分', order: '', form: '', need: Object.keys(REGIONS[r].views), a: {}, ok: true, why: '', tip: '随意改条件，看图像和剂量怎么变。', free: true, lesions: [] }))
];
root.XRDATA = { VENDORS, REGIONS, CASES, ASK, NONE, PREP, FLAWS, FIX, MAS, near };
})(typeof window !== 'undefined' ? window : globalThis);
