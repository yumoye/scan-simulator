/* Language switch. UI text is written in Chinese; tr('...') or tr`...${value}` shows it in the current language. English text is in en.js.
   Text in data files is registered with I18N.bind(object) and replaced in place when the language changes. */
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
/* Record where every Chinese string sits in the object */
function bind(o, seen = new Set()) {
  if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o);
  for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') { if (CJK.test(v)) bound.push([o, k, v]); } else bind(v, seen); }
}
function set(l) {
  lang = l === 'en' ? 'en' : 'zh'; bound.forEach(([o, k, v]) => { o[k] = tr(v); });
  if (root.document) { document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'; document.title = tr('影像扫描模拟器'); }
  try { localStorage.setItem('mri-lang', lang); } catch (e) { /* Without storage, follow the browser language next time */ }
}
function initial() {
  try { const l = localStorage.getItem('mri-lang'); if (l) return l; } catch (e) { /* Same as above */ }
  return /^zh/i.test((root.navigator && navigator.language) || 'zh') ? 'zh' : 'en';
}
root.tr = tr; root.I18N = { set, bind, initial, CJK, bound, get lang() { return lang; } };
})(typeof window !== 'undefined' ? window : globalThis);
