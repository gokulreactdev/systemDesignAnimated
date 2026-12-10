// Headless check for every live simulation: mounts it with a fake control panel, runs the clock,
// presses every button and flips every control, and validates the 2D drawing and 3D scene output.
// Then plays the lesson's guided tour from start to end and checks that every control, option and node it names exists.
// Usage: node scripts/check-sims.mjs [lesson-id-prefix] [--tour]   (--tour prints what the simulation says at each step)
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const lessonsDir = path.join(here, '../src/lessons');
const { App } = await import('../src/registry.js');
for (const f of ['dsa.js', 'sd.js', ...readdirSync(lessonsDir).filter(f => /^(web|mob)-.*\.js$/.test(f)).sort()]) {
  try { await import(path.join(lessonsDir, f)); } catch (e) { console.log('LOAD FAIL', f, e.message); }
}

const { TOURS } = await import('../src/content/tours.js');
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const verbose = process.argv.includes('--tour');
let bad = 0;

function playTour(l) {
  const steps = TOURS[l.id], errs = [], ctl = {};
  if (!steps) return ['no guided tour in src/content/tours.js'];
  let handler = null, said = [];
  const api = {
    say: t => said.push(t),
    controls(h, fn) {
      handler = fn;
      for (const [tag, k] of h.matchAll(/<(?:input|select|button)[^>]*data-k="([^"]+)"[^>]*>/g)) {
        const attr = n => (tag.match(new RegExp(` ${n}="([^"]*)"`)) || [])[1];
        if (tag.startsWith('<select')) {
          const list = [...h.split(`data-k="${k}"`)[1].split('</select>')[0].matchAll(/value="([^"]*)"( selected)?/g)];
          ctl[k] = { type: 'select', opts: list.map(m => m[1]), v: (list.find(m => m[2]) || list[0])[1] };
        } else if (tag.startsWith('<button')) ctl[k] = { type: 'button' };
        else if (attr('type') === 'range') ctl[k] = { type: 'range', min: +attr('min'), max: +attr('max'), step: +attr('step'), v: +attr('value') };
        else if (attr('type') === 'checkbox') ctl[k] = { type: 'checkbox', v: / checked/.test(tag) };
        else ctl[k] = { type: 'text', v: attr('value') };
      }
    },
    get: k => ctl[k] && ctl[k].v,
    set(k, v) { if (ctl[k]) ctl[k].v = v; },
    setOptions(k, items, v) { if (ctl[k]) { ctl[k].opts = items.map(i => i[0]); if (v != null) ctl[k].v = v; } }
  };
  const sim = l.viz.mount(api);
  steps.forEach((s, i) => {
    const bad = m => errs.push(`tour step ${i + 1} (${s.t}): ${m}`);
    said = [];
    for (const [k, v] of Object.entries(s.set || {})) {
      const c = ctl[k];
      if (!c) { bad('no control ' + k); continue; }
      if (c.type === 'select' && !c.opts.includes(v)) bad(`${k} has no option ${v}`);
      if (c.type === 'checkbox' && typeof v !== 'boolean') bad(`${k} needs true or false`);
      if (c.type === 'range' && (v < c.min || v > c.max || Math.abs((v - c.min) / c.step % 1) > 1e-9)) bad(`${k} cannot be ${v}`);
      if (c.v !== v) { c.v = v; handler(k, v, { dataset: { k } }); }
    }
    const pickable = () => sim.scene(11.5, 8.6).items;
    if (s.click) { if (!pickable().some(it => it.pick && (it.pid ?? it.k) === s.click)) bad('nothing to click called ' + s.click); else sim.click(s.click); }
    const q = (s.press || []).map(p => (Array.isArray(p) ? p : [p, 0]));
    for (const [k] of q) if (!ctl[k] || ctl[k].type !== 'button') bad('no button ' + k);
    let seen = !s.at;
    for (let t = 0; t < (s.sec || 10) * 1000; t += 33) {
      for (const e of q) if (e[1] <= t && !e.done) { e.done = true; handler(e[0], true, { dataset: { k: e[0] } }); }
      sim.tick(33);
      if (!seen && t % 990 === 0) seen = pickable().some(it => it.k === s.at);
    }
    if (!seen) bad('no item ' + s.at);
    if (verbose) console.log(`\n${l.id} ${i + 1}. ${s.t}: ${s.d}\n   SAID ${said.join(' | ').slice(0, 520)}\n   ${sim.stats().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 330)}`);
  });
  return errs;
}
const sims = App.lessons.filter(l => l.viz && l.viz.kind === 'sim' && l.id.startsWith(only));
for (const l of sims) {
  const errs = [];
  let html = '', handler = null;
  const ctrls = () => [...html.matchAll(/data-k="([^"]+)"/g)].map(m => m[1]);
  const api = {
    say: () => {},
    controls(h, fn) { html = h; handler = fn; },
    get(k) { const m = html.match(new RegExp(`data-k="${k}"[^>]*value="([^"]*)"`)); return m ? m[1] : undefined; },
    set() {}, setOptions() {}
  };
  let sim;
  try { sim = l.viz.mount(api); } catch (e) { console.log('MOUNT FAIL', l.id, e.stack.split('\n').slice(0, 3).join(' | ')); bad++; continue; }
  const check = (when) => {
    try {
      const svg = sim.draw(900, l.viz.height || 420);
      if (typeof svg !== 'string' || /NaN|undefined/.test(svg)) errs.push(when + ': draw has NaN/undefined');
      const st = sim.stats ? sim.stats() : '';
      if (/NaN|undefined/.test(st)) errs.push(when + ': stats has NaN/undefined');
      if (l.viz.scene3d) {
        for (const [W, D] of [[14, 7], [11.5, 8.6], [7.8, 8.6]]) {
          const sc = sim.scene(W, D), items = sc.items || [];
          const keys = new Set();
          for (const it of items) {
            if (!it.k) errs.push(when + ': item without key ' + JSON.stringify(it).slice(0, 80));
            else if (keys.has(it.k)) errs.push(when + ': duplicate key ' + it.k);
            keys.add(it.k);
            const nums = [...(it.p || []), ...(it.s || [])];
            if (nums.some(n => typeof n !== 'number' || !isFinite(n))) errs.push(when + ': bad numbers in ' + it.k);
            for (const f of ['label', 'sub', 'text', 'face', 'top']) if (it[f] != null && /[^\u0000-ÿ]/.test(String(it[f]))) errs.push(when + `: non-Latin ${f} in ${it.k}: ${it[f]}`);
          }
          for (const it of items) if (it.t === 'link' && (!keys.has(it.from) || !keys.has(it.to))) errs.push(when + ': dangling link ' + it.k);
          const ps = sim.packets(W, D) || [];
          for (const p of ps) if (!p.p || p.p.some(n => !isFinite(n))) errs.push(when + ': bad packet');
        }
      }
    } catch (e) { errs.push(when + ': ' + e.stack.split('\n').slice(0, 2).join(' | ')); }
  };
  const run = (ms) => { for (let t = 0; t < ms; t += 33) { try { sim.tick(33); } catch (e) { errs.push('tick: ' + e.message); break; } } };
  run(4000); check('start');
  for (const k of ctrls()) {
    const tag = html.slice(Math.max(0, html.indexOf(`data-k="${k}"`) - 40), html.indexOf(`data-k="${k}"`) + 200);
    const opts = [...(html.split(`data-k="${k}"`)[1] || '').split('</select>')[0].matchAll(/<option value="([^"]*)"/g)].map(m => m[1]);
    const vals = /type="range"/.test(tag) ? [+((tag.match(/min="([^"]+)"/) || [])[1] || 0), +((tag.match(/max="([^"]+)"/) || [])[1] || 1)]
      : /type="checkbox"/.test(tag) ? [true, false] : opts.length && /<select/.test(tag) ? opts : [true];
    for (const v of vals) { try { handler && handler(k, v, { dataset: { k } }); } catch (e) { errs.push(`control ${k}=${v}: ${e.message}`); } run(2500); check(`${k}=${v}`); }
  }
  if (sim.click && l.viz.scene3d) {
    const ids = (sim.scene(14, 7).items || []).filter(it => it.pick).map(it => it.pid ?? it.k);
    for (const id of ids) { try { sim.click(id); } catch (e) { errs.push('click ' + id + ': ' + e.message); } run(3000); check('click ' + id); }
  }
  run(15000); check('end');
  errs.push(...playTour(l));
  const uniq = [...new Set(errs)];
  console.log((uniq.length ? 'FAIL ' : 'ok   ') + l.track.padEnd(4) + l.id.padEnd(22) + (l.viz.scene3d ? '3D' : '2D') + (uniq.length ? '\n   ' + uniq.slice(0, 6).join('\n   ') : ''));
  if (uniq.length) bad++;
}
console.log(`${sims.length} simulations checked, ${bad} with problems`);
process.exit(bad ? 1 : 0);
