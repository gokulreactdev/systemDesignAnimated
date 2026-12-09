/* Shared registry the lesson modules write into: lessons, the HTML escaper, the code highlighter and control builders. */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KW = new Set(('def return if elif else for while in not and or is None True False class import from as with lambda yield break continue pass try except raise global nonlocal self ' +
  // JavaScript / TypeScript, Kotlin and Swift, for the web and mobile lessons
  'const let var function async await new this export default null undefined true false typeof instanceof switch case throw catch finally of interface type extends implements ' +
  'fun val suspend object data sealed override private public internal when init func guard struct enum protocol nil self Self static').split(' '));
function hl(code) {
    const re = /(#[^\n]*|\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) out += `<span class="tc">${esc(m[1])}</span>`;
      else if (m[2]) out += `<span class="ts">${esc(m[2])}</span>`;
      else if (m[3]) out += `<span class="tn">${m[3]}</span>`;
      else out += KW.has(m[4]) ? `<span class="tk">${m[4]}</span>` : m[4];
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
