/* Shared registry the lesson modules write into: lessons, the HTML escaper, the code highlighter and control builders. */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/* Keywords per language; the highlighter also knows each language's comment and string syntax. */
const words = s => new Set(s.split(' '));
const KWS = {
  py: words('def return if elif else for while in not and or is None True False class import from as with lambda yield break continue pass try except finally raise global nonlocal self async await assert del'),
  js: words('const let var function return if else for while do in of new this class extends super import export default from as async await yield try catch finally throw typeof instanceof void delete switch case break continue null undefined true false static get set'),
  java: words('public private protected static final abstract class interface enum record extends implements new return if else for while do switch case default break continue try catch finally throw throws this super null true false void int long double float boolean char byte short var import package synchronized instanceof'),
  kotlin: words('fun val var class object interface data sealed enum override private public internal protected open abstract suspend return if else when for while do in is as try catch finally throw null true false this super import package by companion init lateinit'),
  swift: words('func let var class struct enum protocol extension actor return if else guard switch case default for while repeat in try catch throw throws async await nil true false self Self static private public internal fileprivate import init deinit some any mutating')
};
KWS.ts = new Set([...KWS.js, ...words('type interface enum implements private public readonly as unknown never any keyof')]);
const COMMENT = { py: '#[^\\n]*' };
function hl(code, lang = 'py') {
    const kw = KWS[lang] || KWS.py;
    const comment = COMMENT[lang] || '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/';
    const str = '"(?:[^"\\\\\\n]|\\\\.)*"|\'(?:[^\'\\\\\\n]|\\\\.)*\'' + (lang === 'js' || lang === 'ts' ? '|`(?:[^`\\\\]|\\\\.)*`' : '');
    const re = new RegExp(`(${comment})|(${str})|\\b(\\d+(?:\\.\\d+)?[LlFf]?)\\b|\\b([A-Za-z_]\\w*)\\b`, 'g');
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) out += `<span class="tc">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="ts">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="tn">${m[3]}</span>`;
      else out += kw.has(m[4]) ? `<span class="tk">${m[4]}</span>` : m[4];
    }
    return out + esc(code.slice(last));
  }

const ctl = {
    R: (k, label, min, max, step, val, unit = '') => `<label class="rng"><span>${label} <output data-out="${k}">${val}${unit}</output></span><input type="range" data-k="${k}" data-unit="${unit}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`,
    S: (k, label, ch, val) => `<label>${label}<select data-k="${k}">${ch.map(([v, l]) => `<option value="${v}"${v === val ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`,
    B: (k, label, primary) => `<button type="button" class="btn${primary ? '' : ' ghost'}" data-k="${k}">${label}</button>`,
    C: (k, label, on) => `<label class="chk"><input type="checkbox" data-k="${k}"${on ? ' checked' : ''}>${label}</label>`,
    T: (k, label, val, w) => `<label>${label}<input type="text" data-k="${k}" value="${esc(val)}" style="width:${w || 16}em" spellcheck="false" autocomplete="off"></label>`
  };


const lessons = [];
const byId = Object.create(null);
export const App = {
  esc, hl, ctl, hero: null,
  reduced: typeof window !== 'undefined' && !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches,
  add(l) { lessons.push(l); byId[l.id] = l; },
  get lessons() { return lessons; },
  byId
};
export { esc, hl };
