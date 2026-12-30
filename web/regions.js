/* Phantoms, sequences, preparation and cases of each region. To add or change a region, edit only this file.
   Sequence parameters are rounded from published GE protocols. They are teaching approximations, not SIGNA Pioneer factory protocols. */
(function (root) {
'use strict';
const base = { fov: 230, pfov: 100, nx: 256, ny: 256, thk: 5, gap: 20, nsl: 20, nex: 1, pdir: 'u', os: 0, pat: 1, fs: 0, ti: 2500, fa: 140, etl: 1, b: 1000 };
const kHz = (k, nx) => k * 2000 / nx;
/* One sequence: name, default orientation, required coverage, whether the contrast is right */
const Q = (name, view, cov, ok, p, tgt) => ({ name, view, cov, ok, tgt: tgt || { sag: { n: [1, 0, 0], u: [0, 1, 0] }, cor: { n: [0, 1, 0], u: [1, 0, 0] }, tra: { n: [0, 0, 1], u: [1, 0, 0] } }[view], p: { ...base, bw: kHz(p.k || 41.67, p.nx || 256), ...p } });
const T2 = S => S.fluid > 2 * S.mus && S.fluid > .3, T1 = S => S.fat > 1.4 * S.mus && S.fluid < S.mus, STIR = S => S.fat < .35 * S.mus && S.fluid > S.mus;
const PDFS = (S, p) => !!p.fs && S.fluid > 1.15 * S.mus && S.mus > .15, DWI = (a, b) => (S, p) => p.b >= 500 && S[a] > 1.2 * S[b];
const A = (implant, metal, coop, other, more) => ({ implant, metal, coop, other, ...more });
const NO = '没有做过手术，也没有植入物。', NM = '没有进过金属碎屑，随身物品都已放进柜子。', OK = '可以配合。', NN = '都没有。';
const FORM = '患者自己填写：无手术史，无植入物。';
const xz = { n: [.515, .857, 0], u: [.857, -.515, 0] }, xs = { n: [.857, -.515, 0], u: [.515, .857, 0] };

const REGIONS = {
  /* ------------------------------------------------ Head */
  head: {
    name: '头部', blurb: 'T2、FLAIR、DWI、T1、T2*', body: '脑组织', size: 2282181, lfov: 280, slider: 90, start: 20,
    coil: [['head', '头线圈'], ['body', '体线圈']], mark: [['brow', '眉间', 0], ['chin', '下颌', 55], ['crown', '头顶', -75]], pos: '仰卧，头先进',
    pad: ['用海绵垫固定头部两侧', '能减少头部移动，对躁动患者尤其重要。'], r: {}, vox: 1.4, cover: '脑组织没扫全',
    fix: { cover: '移动层组中心，或增加层数、层厚，直到覆盖头顶到小脑下缘。', tilt: '在三个定位像上旋转层组，让它与头部的水平面和中线一致。', fold: '增大 Phase FOV 或 No Phase Wrap，或把相位方向改到头部较窄的左右方向。' },
    seq: {
      t2: Q('Ax T2 FSE', 'tra', 'brain', S => S.csf > 2 * S.gm, { nsl: 24, type: 'TSE', pfov: 90, os: 20, fa: 150, tr: 4500, te: 100, etl: 16, k: 25 }),
      flair: Q('Ax T2 FLAIR', 'tra', 'brain', S => S.csf < .3 * S.gm, { nsl: 24, type: 'FLAIR', pfov: 90, os: 20, fa: 150, tr: 9000, te: 110, ti: 2500, etl: 18, k: 31.25, fs: 1 }),
      dwi: Q('Ax DWI b1000', 'tra', 'brain', S => S.infarct > 1.25 * S.gm, { nsl: 24, type: 'DWI', tr: 4500, te: 80, nx: 128, ny: 128, pat: 2, nex: 2, bw: 1500, fs: 1, pdir: 'v' }),
      t1: Q('Ax T1 FSE', 'tra', 'brain', S => S.wm > 1.12 * S.gm && S.csf < S.gm, { nsl: 24, type: 'TSE', pfov: 90, os: 20, fa: 150, tr: 600, te: 10, etl: 3, k: 25 }),
      gre: Q('Ax T2* GRE', 'tra', 'brain', (S, p) => p.te >= 12, { nsl: 24, type: 'GRE', pfov: 90, os: 20, tr: 700, te: 20, fa: 20, k: 15.63, pat: 2 })
    }
  },
  /* ------------------------------------------------ Lumbar spine */
  lspine: {
    name: '腰椎', blurb: '矢状 T2、T1、STIR，横轴 T2', body: '腰椎', size: 7270384, lfov: 380, slider: 130, start: -40,
    coil: [['spine', '脊柱线圈'], ['body', '体线圈']], mark: [['crest', '髂嵴上缘', 0], ['xiphoid', '剑突', -90], ['pubis', '耻骨联合', 110]], pos: '仰卧，足先进',
    pad: ['膝下垫枕，让腰背贴紧床面', '减轻腰痛，患者更容易保持不动，也能减小腰椎前凸。'], vox: 1.35, cover: '腰椎没扫全',
    r: { ref: ['mus', 'fat'], noise: 1, sarK: .75, sarMax: 2, sarName: '全身' },
    fix: { cover: '矢状位要包括 T12 到骶椎和两侧椎间孔；横轴位要包括 L3/4、L4/5 和 L5/S1 椎间盘。', tilt: '矢状位与椎管长轴平行；横轴位在矢状定位像上与 L4/5 椎间盘平行。', fold: '增大 No Phase Wrap。矢状位相位走上下方向时，视野外的上下腹部会卷进来。' },
    seq: {
      t2s: Q('Sag T2 FSE', 'sag', 'spine', T2, { type: 'TSE', tr: 3500, te: 110, etl: 20, fov: 300, nx: 384, ny: 256, thk: 4, gap: 10, nsl: 15, nex: 2, k: 62.5, pdir: 'v', os: 50 }),
      t1s: Q('Sag T1 FSE', 'sag', 'spine', T1, { type: 'TSE', tr: 650, te: 14, etl: 4, fov: 300, nx: 352, ny: 224, thk: 4, gap: 10, nsl: 15, nex: 1, k: 41.67, pdir: 'v', os: 50 }),
      stir: Q('Sag STIR', 'sag', 'spine', STIR, { type: 'FLAIR', tr: 4500, te: 50, ti: 240, etl: 12, fov: 300, nx: 288, ny: 224, thk: 4, gap: 10, nsl: 15, nex: 1, k: 41.67, pdir: 'v', os: 50 }),
      t2a: Q('Ax T2 FSE', 'tra', 'disc', T2, { type: 'TSE', tr: 4500, te: 110, etl: 19, fov: 180, nx: 320, ny: 224, thk: 4, gap: 10, nsl: 24, nex: 2, k: 50, os: 90 }, { n: [.012, .311, .95], u: [1, 0, 0] })
    }
  },
  /* ------------------------------------------------ Cervical spine */
  cspine: {
    name: '颈椎', blurb: '矢状 T2、T1，横轴 T2、T2*', body: '颈椎', size: 4308993, lfov: 300, slider: 90, start: 0,
    coil: [['hn', '头颈联合线圈'], ['body', '体线圈']], mark: [['thyroid', '甲状软骨', 0], ['brow', '眉间', -120], ['notch', '胸骨上窝', 65]], pos: '仰卧，头先进',
    pad: ['头颈两侧加垫固定，嘱患者扫描时不要吞咽', '吞咽和点头会造成重影，扫描间隙再咽口水。'], vox: 1.2, cover: '颈椎没扫全',
    r: { ref: ['mus', 'cord'], noise: .5, sarK: .75, sarMax: 2, sarName: '全身' },
    fix: { cover: '矢状位要包括枕骨大孔到 T1，横轴位要包括 C3/4 到 C6/7 椎间盘。', tilt: '矢状位与颈髓平行；横轴位在矢状定位像上与 C5/6 椎间盘平行。', fold: '增大 No Phase Wrap，横轴位要把两侧肩部考虑进去。' },
    seq: {
      t2s: Q('Sag T2 FSE', 'sag', 'spine', T2, { type: 'TSE', tr: 3000, te: 100, etl: 20, fov: 220, nx: 320, ny: 256, thk: 3, gap: 10, nsl: 15, nex: 2, k: 50, pdir: 'v', os: 60 }),
      t1s: Q('Sag T1 FSE', 'sag', 'spine', T1, { type: 'TSE', tr: 600, te: 14, etl: 3, fov: 220, nx: 320, ny: 224, thk: 3, gap: 10, nsl: 15, nex: 1, k: 41.67, pdir: 'v', os: 60 }),
      t2a: Q('Ax T2 FSE', 'tra', 'disc', T2, { type: 'TSE', tr: 4500, te: 110, etl: 19, fov: 160, nx: 256, ny: 200, thk: 3, gap: 10, nsl: 26, nex: 2, k: 41.67, os: 100 }, { n: [0, .235, .972], u: [1, 0, 0] }),
      gre: Q('Ax T2* GRE', 'tra', 'disc', (S, p) => p.te >= 10 && S.fluid > S.mus, { type: 'GRE', tr: 850, te: 14, fa: 20, fov: 160, nx: 256, ny: 192, thk: 3, gap: 10, nsl: 26, nex: 1, k: 20.83, os: 100, pat: 2 }, { n: [0, .235, .972], u: [1, 0, 0] })
    }
  },
  /* ------------------------------------------------ Knee */
  knee: {
    name: '膝关节', blurb: '矢状、冠状、横轴 PD 压脂，矢状 T1', body: '膝关节', size: 1534585, lfov: 220, slider: 60, start: 0,
    coil: [['knee', '膝关节线圈'], ['body', '体线圈']], mark: [['patella', '髌骨下缘', 0], ['thigh', '大腿中段', -90], ['shin', '小腿中段', 90]], pos: '仰卧，足先进，膝关节微屈',
    pad: ['膝关节微屈 10 到 15 度，两侧加垫固定', '减少移动，也让前交叉韧带更容易显示。'], vox: .85, cover: '膝关节没扫全',
    r: { ref: ['mus', 'cart'], noise: .5, sarK: .3, sarMax: 4, sarName: '局部' },
    fix: { cover: '范围要包括髌骨上缘到胫骨结节，以及内外侧副韧带。', tilt: '在横轴定位像上让矢状位与冠状位分别垂直和平行于股骨后髁连线。', fold: '增大 No Phase Wrap，防止大腿和小腿卷进视野。' },
    seq: {
      pds: Q('Sag PD Fat SAT', 'sag', 'joint', PDFS, { type: 'TSE', tr: 2800, te: 35, etl: 8, fov: 160, nx: 384, ny: 256, thk: 3, gap: 15, nsl: 28, nex: 1, k: 41.67, fs: 1, pdir: 'v', os: 70 }),
      pdc: Q('Cor PD Fat SAT', 'cor', 'joint', PDFS, { type: 'TSE', tr: 2800, te: 35, etl: 8, fov: 160, nx: 384, ny: 256, thk: 3, gap: 15, nsl: 31, nex: 1, k: 41.67, fs: 1, pdir: 'v', os: 70 }),
      pda: Q('Ax PD Fat SAT', 'tra', 'joint', PDFS, { type: 'TSE', tr: 3200, te: 35, etl: 8, fov: 160, nx: 320, ny: 256, thk: 3, gap: 20, nsl: 30, nex: 1, k: 41.67, fs: 1, pdir: 'u' }),
      t1s: Q('Sag T1 FSE', 'sag', 'joint', T1, { type: 'TSE', tr: 700, te: 14, etl: 3, fov: 160, nx: 384, ny: 224, thk: 3, gap: 15, nsl: 28, nex: 1, k: 41.67, pdir: 'v', os: 70 })
    }
  },
  /* ------------------------------------------------ Shoulder */
  shoulder: {
    name: '肩关节', blurb: '横轴 PD 压脂，斜冠状与斜矢状 T2 压脂', body: '肩关节', size: 1912078, lfov: 260, slider: 60, start: 0,
    coil: [['shoulder', '肩关节线圈'], ['body', '体线圈']], mark: [['humerus', '肱骨头', 0], ['chin', '下颌', -90], ['nipple', '乳头连线', 110]], pos: '仰卧，头先进，左肩靠近磁体中心',
    pad: ['手臂放体侧、掌心朝上，压沙袋固定，手不要放在肚子上', '手放在腹部会把呼吸运动传到肩部。'], vox: .95, cover: '肩关节没扫全',
    r: { ref: ['mus', 'cart'], noise: .5, sarK: .5, sarMax: 2, sarName: '全身' },
    fix: { cover: '范围要包括肩锁关节到肱骨外科颈，以及整个肱骨头和关节盂。', tilt: '斜冠状位在横轴定位像上与冈上肌走行平行，斜矢状位与它垂直。', fold: '增大 No Phase Wrap，或把相位方向改为不朝胸部的方向。' },
    seq: {
      pda: Q('Ax PD Fat SAT', 'tra', 'joint', PDFS, { type: 'TSE', tr: 2600, te: 35, etl: 8, fov: 160, nx: 320, ny: 256, thk: 3.5, gap: 10, nsl: 26, nex: 1, k: 50, fs: 1, pdir: 'v', os: 40 }),
      t2c: Q('Obl Cor T2 Fat SAT', 'cor', 'joint', (S, p) => !!p.fs && S.fluid > 1.6 * S.mus, { type: 'TSE', tr: 3500, te: 50, etl: 12, fov: 160, nx: 288, ny: 256, thk: 3.5, gap: 10, nsl: 24, nex: 1, k: 50, fs: 1, pdir: 'v', os: 70 }, xz),
      t2s: Q('Obl Sag T2 Fat SAT', 'sag', 'joint', (S, p) => !!p.fs && S.fluid > 1.6 * S.mus, { type: 'TSE', tr: 3500, te: 50, etl: 12, fov: 160, nx: 288, ny: 256, thk: 3.5, gap: 10, nsl: 26, nex: 1, k: 50, fs: 1, pdir: 'v', os: 70 }, xs),
      t1c: Q('Obl Cor T1 FSE', 'cor', 'joint', T1, { type: 'TSE', tr: 700, te: 14, etl: 3, fov: 160, nx: 288, ny: 224, thk: 3.5, gap: 10, nsl: 24, nex: 1, k: 50, pdir: 'v', os: 70 }, xz)
    }
  },
  /* ------------------------------------------------ Upper abdomen */
  abdomen: {
    name: '上腹部', blurb: '冠状与横轴 SSFSE，T2 压脂，DWI，LAVA', body: '肝、胆、胰、脾', size: 3483104, lfov: 460, slider: 110, start: 0, resp: true,
    coil: [['torso', '体部相控阵线圈'], ['body', '内置体线圈']], mark: [['xiphoid', '剑突下', 0], ['nipple', '乳头连线', 90], ['umbil', '脐', -100]], pos: '仰卧，足先进，双臂上举或离开身体',
    pad: ['绑好呼吸感应带，练习两三次呼气末屏气', '多数腹部序列靠屏气或呼吸触发来避免呼吸伪影。'], vox: 2.1, cover: '肝脏没扫全',
    ask: [{ k: 'fast', q: '空腹多久了？喝过水或吃过东西吗？' }],
    r: { ref: ['liver', 'spleen'], noise: 1, sarK: .8, sarMax: 2, sarName: '全身' },
    fix: { cover: '范围要包括膈顶到肝下缘，胆囊和胰腺也要在内。', tilt: '横轴位与身体长轴垂直。', fold: '相位方向选前后方向；冠状位要增大 No Phase Wrap，避免两臂卷进来。', motion: '改用屏气（BH）并把单次屏气缩短到患者做得到的时间，或改用呼吸触发（RTr）；仍不行就用 SSFSE。' },
    seq: {
      ssc: Q('Cor SSFSE', 'cor', 'liver', T2, { type: 'SSFSE', tr: 750, te: 85, fov: 420, nx: 256, ny: 224, thk: 6, gap: 15, nsl: 26, pat: 2, k: 83.33, pdir: 'u', os: 0, fa: 130, resp: 'bh' }),
      ssa: Q('Ax SSFSE', 'tra', 'liver', T2, { type: 'SSFSE', tr: 680, te: 85, fov: 380, pfov: 75, nx: 256, ny: 224, thk: 6, gap: 10, nsl: 28, pat: 2, k: 83.33, pdir: 'v', fa: 130, resp: 'bh' }),
      t2f: Q('Ax T2 FSE Fat SAT RTr', 'tra', 'liver', (S, p) => !!p.fs && S.fluid > 2 * S.liver, { type: 'TSE', tr: 4000, te: 85, etl: 16, fov: 380, pfov: 75, nx: 288, ny: 224, thk: 6, gap: 10, nsl: 28, nex: 2, k: 62.5, fs: 1, pdir: 'v', pat: 2, resp: 'rtr' }),
      dwi: Q('Ax DWI b800', 'tra', 'liver', DWI('tumor', 'liver'), { type: 'DWI', tr: 6000, te: 65, fov: 380, pfov: 80, nx: 128, ny: 128, thk: 6, gap: 10, nsl: 28, pat: 2, nex: 3, bw: 1700, fs: 1, b: 800, pdir: 'v', resp: 'rtr' }),
      lava: Q('Ax LAVA', 'tra', 'liver', (S, p) => !!p.fs && S.liver > 1.15 * S.spleen, { type: 'LAVA', tr: 4.2, te: 1.7, fa: 12, fov: 380, pfov: 75, nx: 256, ny: 192, thk: 4, gap: 0, nsl: 46, pat: 2, k: 125, fs: 1, pdir: 'v', resp: 'bh' })
    }
  },
  /* ------------------------------------------------ Pelvis */
  pelvis: {
    name: '女性盆腔', blurb: '矢状、横轴、冠状 T2，横轴 T1，DWI', body: '子宫、附件和膀胱', size: 4227019, lfov: 400, slider: 85, start: 20,
    coil: [['torso', '体部相控阵线圈'], ['body', '内置体线圈']], mark: [['pubis', '耻骨联合上缘', 0], ['umbil', '脐', -100], ['thigh', '大腿中段', 180]], pos: '仰卧，足先进',
    pad: ['线圈下缘包到耻骨联合以下，用绑带固定', '减少腹壁呼吸运动，也保证盆底信号。'], vox: 1.2, cover: '盆腔没扫全',
    ask: [{ k: 'bladder', q: '膀胱现在是空的、适中，还是很胀？有没有放节育环？' }],
    r: { ref: ['mus', 'organ'], noise: .85, sarK: .8, sarMax: 2, sarName: '全身' },
    fix: { cover: '范围要包括宫底到阴道下段，两侧附件也要在内。', tilt: '矢状位与身体正中面平行；横轴位和冠状位与身体轴线一致。', fold: '相位方向选前后方向，或增大 No Phase Wrap，防止臀部和腹壁卷进来。' },
    seq: {
      t2s: Q('Sag T2 FSE', 'sag', 'uterus', T2, { type: 'TSE', tr: 4500, te: 95, etl: 17, fov: 240, nx: 320, ny: 256, thk: 4, gap: 15, nsl: 24, nex: 2, k: 50, pdir: 'u' }),
      t2a: Q('Ax T2 FSE', 'tra', 'pelvis', T2, { type: 'TSE', tr: 5000, te: 95, etl: 17, fov: 240, nx: 320, ny: 256, thk: 4, gap: 15, nsl: 28, nex: 2, k: 50, pdir: 'v' }),
      t2c: Q('Cor T2 FSE', 'cor', 'uterus', T2, { type: 'TSE', tr: 4500, te: 95, etl: 17, fov: 260, nx: 320, ny: 256, thk: 4, gap: 15, nsl: 24, nex: 1, k: 50, pdir: 'v', os: 60 }),
      t1a: Q('Ax T1 FSE', 'tra', 'pelvis', T1, { type: 'TSE', tr: 700, te: 12, etl: 4, fov: 260, nx: 320, ny: 224, thk: 5, gap: 15, nsl: 22, nex: 1, k: 41.67, pdir: 'v' }),
      dwi: Q('Ax DWI b800', 'tra', 'pelvis', DWI('tumor', 'organ'), { type: 'DWI', tr: 5000, te: 70, fov: 280, nx: 128, ny: 128, thk: 5, gap: 15, nsl: 22, pat: 2, nex: 3, bw: 1700, fs: 1, b: 800, pdir: 'v' })
    }
  },
  /* ------------------------------------------------ Head vessels */
  hvessel: {
    name: '头部血管', blurb: '3D TOF MRA 与 MIP，横轴 T2', body: 'Willis 环和主要分支', size: 2581390, lfov: 280, slider: 70, start: 0,
    coil: [['head', '头线圈'], ['body', '体线圈']], mark: [['brow', '眉间', 0], ['chin', '下颌', 55], ['crown', '头顶', -75]], pos: '仰卧，头先进',
    pad: ['用海绵垫固定头部两侧', 'TOF 单次扫描要几分钟，轻微头动就会让血管错位。'], vox: 1.1, cover: '血管没扫全',
    r: { ref: ['brain'], noise: .9 },
    fix: { cover: '层块要从颅底颈内动脉开始，向上包括 Willis 环和大脑中动脉分支。', tilt: '层块与头部水平面一致，左右对称。', fold: '相位方向选左右方向，或增大 No Phase Wrap。', contrast: 'TOF 靠流入的新鲜血液发亮。层块太厚、翻转角太大或 TR 太短都会让远端血管变暗，应改为多个较薄的层块并留重叠。' },
    seq: {
      tof: Q('Ax 3D TOF MRA', 'tra', 'vessel', (S, p, f) => f(p, p.nsl * p.thk * .95) > 2.6 * S.brain, { type: 'TOF', tr: 23, te: 3.4, fa: 18, fov: 220, pfov: 80, nx: 320, ny: 224, thk: 1, gap: 0, nsl: 36, slabs: 4, ovl: 10, pat: 2, k: 41.67, pdir: 'u', os: 0 }),
      t2: Q('Ax T2 FSE', 'tra', 'vessel', S => S.fluid > 2 * S.brain, { type: 'TSE', tr: 4500, te: 100, etl: 16, fov: 220, pfov: 90, nx: 320, ny: 256, thk: 4, gap: 20, nsl: 20, nex: 1, k: 41.67, pdir: 'u', os: 10 })
    }
  }
};
for (const [id, R] of Object.entries(REGIONS)) { R.id = id; for (const [k, s] of Object.entries(R.seq)) { s.p.key = k; s.p.region = id; delete s.p.k; } }

const why = {
  device: '这类植入物是否允许扫描取决于具体型号和条件。型号没有查清以前必须先停下，由 MR 安全负责人和放射科医生确认后再决定。'
};
const free = (region, need, lesions, tip) => ({ id: region + '-free', region, title: '自由练习', who: '标准体模，不计分', order: '任意修改参数，观察图像怎样变化。', form: '', a: null, ok: true, need, free: true, motion: 0, metal: null, pose: { pitch: 5, yaw: 4, roll: 4 }, lesions, tip: tip || '建议每次只改一个参数，扫描后和上一幅比较。' });
const CASES = [
  /* Lumbar spine */
  { id: 'l1', region: 'lspine', title: '腰痛伴左腿麻木 2 个月', who: '男，43 岁，门诊', order: '腰椎 MRI 平扫，排除椎间盘突出。', form: FORM, a: A(NO, '没有进过金属碎屑。裤子有金属拉链和皮带扣。', OK, NN), ok: true, need: ['t2s', 't1s', 't2a'], motion: .3, metal: [10, -70, -20], pose: { pitch: 4, yaw: -6, roll: 7, t: [5, 3, 0] }, lesions: [{ t: 'disc', c: [-6, -12, -57], r: [7, 7, 5] }], tip: '先做矢状位。横轴位要在矢状定位像上与椎间盘平行。' },
  { id: 'l2', region: 'lspine', title: '腰部剧痛，平躺困难', who: '女，74 岁，急诊', order: '腰椎 MRI，排除新鲜压缩骨折，重点看 STIR。', form: '家属代填：有骨质疏松，左髋关节置换 6 年。', a: A('左侧人工髋关节，带来了手术资料，标明为钛合金，值班医生已核对可以扫描。', NM, '疼得厉害，躺不住，总在挪动。', NN), ok: true, need: ['stir', 't1s', 't2s'], first: 'stir', limitK: .95, motion: 3.4, metal: null, pose: { pitch: -5, yaw: 7, roll: -6, t: [-4, 0, 4] }, lesions: [{ t: 'edema', c: [0, 8, 69], r: [19, 15, 10] }], tip: '先做对新鲜骨折最敏感的序列，尽量缩短时间，并垫好膝下。' },
  { id: 'l3', region: 'lspine', title: '腰痛复查，沿用上一班的方案', who: '女，51 岁，门诊', order: '腰椎 MRI 平扫，重点看矢状 T2 和横轴 T2。', form: FORM, a: A(NO, NM, OK, NN), ok: true, need: ['t2s', 't2a'], motion: .3, metal: null, pose: { pitch: 3, yaw: 5, roll: -4 }, lesions: [{ t: 'disc', c: [3, -8, -18], r: [9, 5, 4] }], preset: { t2s: { os: 0 }, t2a: { os: 0, te: 30 } }, tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。' },
  { id: 'l4', region: 'lspine', title: '慢性腰腿痛 5 年', who: '男，58 岁，门诊', order: '腰椎 MRI 平扫。', form: FORM, a: A('腰没开过大刀。两年前为了止痛，在屁股上方皮下埋了一个小机器，有电线通到后背，遥控器在家里。', '没有进过金属碎屑。', OK, NN), ok: false, need: [], motion: .3, pose: {}, lesions: [], why: '臀部皮下的“小机器”很可能是脊髓刺激器。' + why.device },
  free('lspine', ['t2s'], [{ t: 'disc', c: [-6, -12, -57], r: [7, 7, 5] }, { t: 'edema', c: [0, 8, 69], r: [15, 12, 8] }]),
  /* Cervical spine */
  { id: 'n1', region: 'cspine', title: '颈痛伴右手麻木', who: '女，49 岁，门诊', order: '颈椎 MRI 平扫。', form: FORM, a: A(NO, '没有进过金属碎屑。戴着项链和耳环。', OK, NN), ok: true, need: ['t2s', 't1s', 't2a'], motion: .3, metal: [0, 38, -20], pose: { pitch: 6, yaw: -7, roll: 6, t: [4, 0, 2] }, lesions: [{ t: 'disc', c: [3, -3, -13], r: [6, 4, 4] }], tip: '矢状位要同时与颈髓平行。横轴位与椎间盘平行。' },
  { id: 'n2', region: 'cspine', title: '车祸后双手无力', who: '男，36 岁，急诊', order: '颈椎 MRI，排除脊髓损伤，重点看 T2。', form: '急诊护士代填：无手术史。', a: A('没有植入物，CT 也没有看到金属。', NM, '脖子疼，不停吞咽和轻微点头。戴着颈托，医生同意在颈托保护下扫描。', NN), ok: true, need: ['t2s', 't2a', 'gre'], first: 't2s', limitK: .95, motion: 3.4, metal: null, pose: { pitch: -5, yaw: 6, roll: -6 }, lesions: [{ t: 'edema', c: [0, -11, 6], r: [4, 4, 11] }], tip: '先做矢状 T2。不要为了摆正角度去搬动颈部，用旋转层面来补偿。' },
  { id: 'n3', region: 'cspine', title: '颈椎复查，沿用上一班的方案', who: '男，62 岁，门诊', order: '颈椎 MRI 平扫，重点看矢状和横轴 T2。', form: FORM, a: A(NO, NM, OK, NN), ok: true, need: ['t2s', 't2a'], motion: .3, metal: null, pose: { pitch: 4, yaw: 4, roll: 5 }, lesions: [{ t: 'disc', c: [0, -3, -31], r: [7, 4, 4] }], preset: { t2s: { te: 25 }, t2a: { os: 0 } }, tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。' },
  { id: 'n4', region: 'cspine', title: '颈肩痛 1 年', who: '女，45 岁，门诊', order: '颈椎 MRI 平扫。', form: FORM, a: A('小时候听不见，右耳后面做过手术，里面有个东西，外面这个小圆盘可以取下来。', '没有进过金属碎屑。', OK, NN), ok: false, need: [], motion: .3, pose: {}, lesions: [], why: '这很可能是人工耳蜗。只取下体外部分并不够，体内的磁铁可能移位或发热。' + why.device },
  free('cspine', ['t2s'], [{ t: 'disc', c: [3, -3, -13], r: [6, 4, 4] }]),
  /* Knee */
  { id: 'k1', region: 'knee', title: '打球扭伤后膝痛', who: '男，27 岁，门诊', order: '左膝 MRI 平扫，排除半月板和韧带损伤。', form: FORM, a: A(NO, '没有进过金属碎屑。裤子有金属扣。', OK, NN), ok: true, need: ['pds', 'pdc', 'pda'], motion: .2, metal: [20, 45, 45], pose: { pitch: 4, yaw: 9, roll: -5, t: [3, 0, 2] }, lesions: [{ t: 'fluid', c: [20, -20, -4], r: [7, 7, 1.8] }, { t: 'edema', c: [20, -10, -18], r: [11, 10, 7] }], tip: '患者的腿常有外旋。先在横轴定位像上找准股骨后髁连线。' },
  { id: 'k2', region: 'knee', title: '膝关节肿痛', who: '男，9 岁，家长陪同', order: '左膝 MRI 平扫。', form: '家长填写：无手术史。', a: A(NO, '没有进过金属碎屑。', '孩子坐不住，腿一直在动。家长可以进扫描间陪同，家长也完成了筛查。', NN), ok: true, need: ['pds', 'pdc', 't1s'], first: 'pds', limitK: .9, motion: 2.6, metal: null, pose: { pitch: -4, yaw: -8, roll: 5 }, lesions: [{ t: 'fluid', c: [0, 26, 34], r: [16, 6, 12] }], tip: '固定好膝关节，缩短每个序列。家长也要完成筛查和听力保护。' },
  { id: 'k3', region: 'knee', title: '膝关节复查，沿用上一班的方案', who: '女，38 岁，门诊', order: '左膝 MRI 平扫。', form: FORM, a: A(NO, NM, OK, NN), ok: true, need: ['pds', 'pdc'], motion: .2, metal: null, pose: { pitch: 3, yaw: 6, roll: 4 }, lesions: [{ t: 'fluid', c: [-20, -18, -4], r: [7, 6, 1.6] }], preset: { pds: { ny: 128 }, pdc: { fs: 0 } }, tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。' },
  { id: 'k4', region: 'knee', title: '膝痛半年', who: '男，52 岁，电焊工', order: '左膝 MRI 平扫。', form: FORM, a: A('没有。', '干了 20 年电焊和打磨，前几年有铁屑崩进右眼，当时自己揉出来了，没拍过片子。', OK, NN), ok: false, need: [], motion: .2, pose: {}, lesions: [], why: '眼内可能残留金属碎屑，进入磁场后会移动，可能伤及视网膜。必须先停下，按本院流程做眼眶 X 线或 CT 排除金属异物，再决定是否扫描。' },
  free('knee', ['pds'], [{ t: 'fluid', c: [20, -20, -4], r: [7, 7, 1.8] }, { t: 'edema', c: [20, -10, -18], r: [11, 10, 7] }]),
  /* Shoulder */
  { id: 's1', region: 'shoulder', title: '左肩抬举疼痛 3 个月', who: '女，55 岁，门诊', order: '左肩 MRI 平扫，排除肩袖损伤。', form: FORM, a: A(NO, '没有进过金属碎屑。内衣肩带有金属扣。', OK, NN), ok: true, need: ['pda', 't2c', 't2s'], motion: .2, metal: [10, 40, 0], pose: { pitch: 3, yaw: -5, roll: 5, t: [4, 0, 0] }, lesions: [{ t: 'fluid', c: [-26, 6, 13], r: [6, 7, 4] }], tip: '先扫横轴位。斜冠状位要在横轴定位像上与冈上肌走行平行。' },
  { id: 's2', region: 'shoulder', title: '摔倒后肩痛，不能久躺', who: '男，66 岁，急诊', order: '左肩 MRI 平扫。', form: FORM, a: A(NO, NM, '肩膀很疼，呼吸也重，手习惯放在肚子上。', NN), ok: true, need: ['t2c', 'pda', 't1c'], first: 't2c', limitK: .9, motion: 2.8, metal: null, pose: { pitch: -4, yaw: 6, roll: -5 }, lesions: [{ t: 'edema', c: [-20, 0, 2], r: [13, 13, 10] }], tip: '把手从肚子上移开并固定。先做最能回答问题的斜冠状位。' },
  { id: 's3', region: 'shoulder', title: '肩关节复查，沿用上一班的方案', who: '男，41 岁，门诊', order: '左肩 MRI 平扫。', form: FORM, a: A(NO, NM, OK, NN), ok: true, need: ['pda', 't2c'], motion: .2, metal: null, pose: { pitch: 3, yaw: 4, roll: 4 }, lesions: [{ t: 'fluid', c: [-26, 6, 13], r: [4, 5, 3] }], preset: { pda: { pdir: 'u', os: 0 }, t2c: { te: 14, etl: 4 } }, tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。' },
  { id: 's4', region: 'shoulder', title: '左肩痛 2 个月', who: '女，60 岁，门诊', order: '左肩 MRI 平扫。', form: '患者自己填写：有糖尿病，无手术史。', a: A('没有做过手术。肚子上贴着一个打胰岛素的小机器，一直开着，我觉得不碍事。', '没有进过金属碎屑。', OK, '胳膊上还贴着测血糖的小圆片。'), ok: false, need: [], motion: .2, pose: {}, lesions: [], why: '胰岛素泵和血糖传感器一般不能带进扫描间，磁场可能让泵失灵、给药出错。必须先停下，由患者的医生决定怎样暂停和替代给药，取下设备后再安排检查。' },
  free('shoulder', ['t2c'], [{ t: 'fluid', c: [-26, 6, 13], r: [6, 7, 4] }]),
  /* Upper abdomen */
  { id: 'a1', region: 'abdomen', title: '体检发现肝内占位', who: '女，47 岁，门诊', order: '上腹部 MRI 平扫，明确肝内病灶性质。', form: FORM, a: A(NO, '没有进过金属碎屑。裤子有金属扣。', '可以配合，能屏气 20 秒左右。', NN, { fast: '空腹 6 小时，没有喝水。' }), ok: true, need: ['ssc', 'ssa', 't2f', 'dwi', 'lava'], motion: .1, hold: 22, metal: [30, 85, -90], pose: { pitch: 2, yaw: -4, roll: 6, t: [6, 0, 0] }, lesions: [{ t: 'fluid', c: [88, 0, 24], r: [12, 12, 11] }, { t: 'edema', c: [60, 30, 8], r: [6, 6, 6] }], tip: '看清每个序列需要的屏气时间，不要超过患者的能力。' },
  { id: 'a2', region: 'abdomen', title: '黄疸，气促，屏不住气', who: '男，78 岁，住院', order: '上腹部 MRI，了解胆道和胰腺情况。', form: '家属代填：慢性支气管炎多年，无植入物。', a: A(NO, NM, '喘得厉害，最多屏气 9 秒。', '没有发热。', { fast: '空腹 8 小时。' }), ok: true, need: ['ssa', 't2f', 'lava'], limitK: 1.3, motion: .1, hold: 11, metal: null, pose: { pitch: -2, yaw: 5, roll: -5 }, lesions: [{ t: 'tumor', c: [36, 6, -4], r: [10, 9, 10] }], tip: '屏气做不到时，用呼吸触发，或减少层数、相位编码来缩短单次屏气。' },
  { id: 'a3', region: 'abdomen', title: '肝囊肿复查，沿用上一班的方案', who: '男，50 岁，门诊', order: '上腹部 MRI 平扫。', form: FORM, a: A(NO, NM, '可以配合，能屏气 20 秒。', NN, { fast: '空腹 5 小时。' }), ok: true, need: ['ssa', 't2f', 'lava'], motion: .1, hold: 22, metal: null, pose: { pitch: 2, yaw: 3, roll: 4 }, lesions: [{ t: 'fluid', c: [84, 10, 36], r: [10, 10, 10] }], preset: { t2f: { resp: 'free' }, lava: { fs: 0, nsl: 24 } }, tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。' },
  { id: 'a4', region: 'abdomen', title: '反复腹痛', who: '女，39 岁，门诊', order: '上腹部 MRI 平扫。', form: FORM, a: A('没有手术史。上周在别的医院吞过一个会拍照的胶囊，没注意有没有排出来。', '没有进过金属碎屑。', OK, NN, { fast: '空腹 6 小时。' }), ok: false, need: [], motion: .1, pose: {}, lesions: [], why: '胶囊内镜含有电池和金属，仍在体内时进入磁场有损伤肠道的风险。必须先停下，确认已经排出，通常要拍腹部 X 线片，再安排检查。' },
  free('abdomen', ['ssa'], [{ t: 'fluid', c: [88, 0, 24], r: [12, 12, 11] }, { t: 'tumor', c: [60, 30, 8], r: [9, 9, 9] }], '试着在屏气、呼吸触发和自由呼吸之间切换，比较伪影。'),
  /* Pelvis */
  { id: 'p1', region: 'pelvis', title: '月经量多，超声提示子宫肌瘤', who: '女，44 岁，门诊', order: '盆腔 MRI 平扫，了解肌瘤数目和位置。', form: FORM, a: A('没有做过手术。', '没有进过金属碎屑。牛仔裤有金属拉链和铆钉。', OK, '没有怀孕，月经刚结束。', { bladder: '适中。没有节育环。' }), ok: true, need: ['t2s', 't2a', 't2c'], motion: .3, metal: [0, 90, 10], pose: { pitch: 3, yaw: -6, roll: 6, t: [5, 0, 0] }, lesions: [{ t: 'fibroid', c: [12, -2, 34], r: [11, 11, 10] }, { t: 'fibroid', c: [2, -14, 12], r: [5, 5, 5] }], tip: '先做矢状位，再用它来确定横轴位的上下范围。' },
  { id: 'p2', region: 'pelvis', title: '急性下腹痛', who: '女，29 岁，急诊', order: '盆腔 MRI，排除附件病变。', form: FORM, a: A(NO, NM, '疼得厉害，腿一直在动。', '尿检未怀孕，没有发热。', { bladder: '比较胀，刚去排过一部分。没有节育环。' }), ok: true, need: ['t2a', 'dwi', 't2s'], first: 't2a', limitK: .9, motion: 3, metal: null, pose: { pitch: -3, yaw: 5, roll: -5 }, lesions: [{ t: 'edema', c: [38, -6, 22], r: [17, 15, 14] }], tip: '优先做横轴 T2 和 DWI。DWI 是单次激发，不容易受移动影响。' },
  { id: 'p3', region: 'pelvis', title: '盆腔复查，沿用上一班的方案', who: '女，57 岁，门诊', order: '盆腔 MRI 平扫。', form: FORM, a: A(NO, NM, OK, '已绝经，没有发热。', { bladder: '适中。10 年前已取出节育环。' }), ok: true, need: ['t2s', 't2a'], motion: .3, metal: null, pose: { pitch: 3, yaw: 4, roll: 4 }, lesions: [{ t: 'tumor', c: [4, -14, 4], r: [10, 9, 9] }], preset: { t2s: { te: 20 }, t2a: { pdir: 'u' } }, tip: '方案被人改过。先扫描，找出图像哪里不对，再改参数重扫。' },
  { id: 'p4', region: 'pelvis', title: '不规则出血 1 个月', who: '女，31 岁，门诊', order: '盆腔 MRI 平扫。', form: FORM, a: A(NO, NM, OK, '月经已经晚了 5 周，还没验过，最近恶心。', { bladder: '适中。没有节育环。' }), ok: false, need: [], motion: .3, pose: {}, lesions: [], why: '患者很可能已经怀孕。是否扫描要由放射科医生和申请医生权衡后决定。必须先停下，确认是否怀孕并重新评估检查方式，不能直接开始。' },
  free('pelvis', ['t2s'], [{ t: 'fibroid', c: [12, -2, 34], r: [11, 11, 10] }]),
  /* Head vessels */
  { id: 'v1', region: 'hvessel', title: '头痛，母亲有动脉瘤病史', who: '女，48 岁，门诊', order: '头颅 MRA，排除颅内动脉瘤。', form: FORM, a: A(NO, '没有进过金属碎屑。头上有发卡。', OK, NN), ok: true, need: ['tof', 't2'], motion: .2, metal: [50, 0, 40], pose: { pitch: 7, yaw: -6, roll: 6, t: [3, 2, 0] }, lesions: [{ t: 'blood', c: [2, 34, 13], r: [3.4, 3.4, 3.4], hard: 1 }], tip: '扫描后切换到 MIP 查看整套血管。层块要从颅底开始。' },
  { id: 'v2', region: 'hvessel', title: '一过性说话不清', who: '男，69 岁，急诊', order: '头颅 MRA，了解颅内动脉狭窄。', form: '家属代填：有高血压，放过心脏支架，带来了植入卡。', a: A('冠脉支架 5 年，植入卡写明 3 T 规定条件下可以扫描，值班医生已核对。', NM, '有些烦躁，头不时转动。', NN), ok: true, need: ['tof'], limitK: 1.05, motion: 2.6, metal: null, pose: { pitch: -5, yaw: 7, roll: -5 }, lesions: [], tip: '先固定好头部。可以适当缩短 TOF，但不要牺牲覆盖范围。' },
  { id: 'v3', region: 'hvessel', title: 'MRA 复查，沿用上一班的方案', who: '女，55 岁，门诊', order: '头颅 MRA 复查。', form: FORM, a: A(NO, NM, OK, NN), ok: true, need: ['tof'], motion: .2, metal: null, limitK: 1.8, pose: { pitch: 4, yaw: 4, roll: 4 }, lesions: [], preset: { tof: { slabs: 1, nsl: 90, ovl: 0, fa: 40 } }, tip: '方案被人改过。留意远端血管的亮度，再改参数重扫。' },
  { id: 'v4', region: 'hvessel', title: '头痛复查', who: '男，63 岁，门诊', order: '头颅 MRA。', form: '患者自己填写：20 多年前脑出血，做过开颅手术。', a: A('当时说是动脉瘤，在脑子里夹了一个夹子。手术记录找不到了，也不知道是什么材料。', '没有进过金属碎屑。', OK, NN), ok: false, need: [], motion: .2, pose: {}, lesions: [], why: '较早的动脉瘤夹可能带铁磁性，进入磁场后移位会致命。材料和型号查清以前绝对不能进入扫描间，应调取手术记录，并由 MR 安全负责人和神经外科确认。' },
  free('hvessel', ['tof'], [{ t: 'blood', c: [2, 34, 13], r: [3.4, 3.4, 3.4], hard: 1 }], '试着改变层块数、重叠和 Flip Angle，看远端血管怎样变化。')
];
root.REG = { REGIONS, CASES };
})(typeof window !== 'undefined' ? window : globalThis);
