/* 中英文切换。界面文字以中文书写，tr('中文') 或 tr`中文 ${值}` 按当前语言显示；英文在 en.js。
   数据文件里的文字用 I18N.bind(对象) 登记，切换语言时原地替换。 */
(function (root) {
'use strict';
const CJK = /[\u3400-\u9fff\uff00-\uffef、。“”]/, bound = [];
let lang = 'zh';
const en = () => root.EN || {};
const fill = (s, a) => s.replace(/\{(\d+)\}/g, (_, i) => a[i]);
function tr(s, ...a) {
  if (Array.isArray(s)) s = s.reduce((x, y, i) => x + (i ? `{${i - 1}}` : '') + y, '');
  if (lang === 'en' && s in en()) s = en()[s];
  return a.length ? fill(s, a) : s;
}
/* 登记对象中所有中文字符串的位置 */
function bind(o, seen = new Set()) {
  if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
  for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') { if (CJK.test(v)) bound.push([o, k, v]); } else bind(v, seen); }
}
function set(l) {
  lang = l === 'en' ? 'en' : 'zh'; bound.forEach(([o, k, v]) => { o[k] = tr(v); });
  if (root.document) { document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'; document.title = tr('影像扫描模拟器'); }
  try { localStorage.setItem('mri-lang', lang); } catch (e) { /* 无法保存时下次按浏览器语言 */ }
}
function initial() {
  try { const l = localStorage.getItem('mri-lang'); if (l) return l; } catch (e) { /* 同上 */ }
  return /^zh/i.test((root.navigator && navigator.language) || 'zh') ? 'zh' : 'en';
}
root.tr = tr; root.I18N = { set, bind, initial, CJK, bound, get lang() { return lang; } };
})(typeof window !== 'undefined' ? window : globalThis);
