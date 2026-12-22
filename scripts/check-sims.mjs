// Headless check for every live simulation: mounts it with a fake control panel, runs the clock,
// presses every button and flips every control, and validates the 2D drawing and 3D scene output.
// It taps every part hands() offers, drags everything that can be held (also off the edge of the mat), and checks the guess
// asked before a tour step. Then plays the lesson's guided tour from start to end and checks that every control, option and node it names exists.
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
const GUESS = {};
for (const f of readdirSync(path.join(here, '../src/content')).filter(f => f.startsWith('guesses-'))) for (const m of Object.values(await import(path.join(here, '../src/content', f)))) Object.assign(GUESS, m);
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
    if (s.click) { if (!pickable().some(it => (it.pick || (sim.hands && sim.hands().some(h => h.id === it.pid))) && (it.pid ?? it.k) === s.click)) bad('nothing to click called ' + s.click); else sim.click(s.click); }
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
/* Everything a reader can do with their hands: what hands() lists must be on the stage, and must do something. */
function useHands(l, sim, run, check) {
  const errs = [], did = new Set(), W = 11.5, D = 8.6;
  if (!sim.hands) return { errs: ['nothing can be tapped: no hands()'], taps: 0, drags: 0 };
  const list = when => {
    const hs = sim.hands(), pids = new Set(sim.scene(W, D).items.map(it => it.pid)), seen = new Set();
    for (const h of hs) {
      if (!h.id || !h.do) errs.push(`${when}: a hand without id or do`);
      if (seen.has(h.id)) errs.push(`${when}: ${h.id} listed twice`);
      seen.add(h.id);
      if (!pids.has(h.id)) errs.push(`${when}: nothing on the stage has pid ${h.id}`);
      if (String(h.do).length > 30) errs.push(`"${h.do}" is too long for a button`);
      if (/undefined|NaN|null/.test(h.do)) errs.push('button says ' + h.do);
    }
    if (hs.length > 10) errs.push(`${when}: ${hs.length} buttons at once`);
    return hs;
  };
  const look = () => JSON.stringify([sim.hands(), (sim.packets(W, D) || []).length, sim.stats(), sim.scene(W, D).items.map(it => [it.k, it.c, it.s, it.sub, it.label, it.lit, it.down])]);
  let taps = 0, drags = 0;
  for (let round = 0; round < 3; round++) for (const h of list('round ' + round)) {
    if (!sim.hands().some(x => x.id === h.id)) continue; // an earlier tap took it away
    const before = look();
    try { sim.click(h.id); taps++; did.add(h.do); } catch (e) { errs.push(`tap ${h.id}: ${e.message}`); continue; }
    let changed = false;
    for (let t = 0; t < 2000 && !changed; t += 66) { run(66); changed = before !== look(); }
    if (!changed) errs.push(`tapping ${h.id} (${h.do}) changes nothing`);
    run(1500); check('after tapping ' + h.id); list('after ' + h.id);
  }
  const held = [...new Set(sim.scene(W, D).items.filter(it => it.grab).map(it => it.pid ?? it.k))];
  if (held.length && !sim.drag) errs.push('items can be held but there is no drag()');
  if (sim.drag) for (const id of held) for (const [x, z] of [[2, 1], [-5.75, 4.3], [5.75, -4.3], [0, 0]]) {
    drags++;
    try {
      sim.drag(id, 'start', 0, 0, W, D);
      for (let k = 1; k <= 5; k++) { const r = sim.drag(id, 'move', x * k / 5, z * k / 5, W, D); run(66); if (r && !(r.length === 2 && r.every(Number.isFinite))) errs.push(`drag ${id} returned ${JSON.stringify(r)}`); }
      check('while dragging ' + id);
      sim.drag(id, 'end', x, z, W, D);
      run(1500);
      const rest = JSON.stringify(sim.scene(W, D).items.filter(it => (it.pid ?? it.k) === id).map(it => (it.p || []).map(n => n.toFixed(1))));
      const [hx, , hz] = sim.scene(W, D).items.find(it => (it.pid ?? it.k) === id).p;
      sim.drag(id, 'start', hx, hz, W, D); sim.drag(id, 'move', -x, -z, W, D); run(66); sim.drag(id, 'cancel', hx, hz, W, D); run(1500);
      if (rest !== JSON.stringify(sim.scene(W, D).items.filter(it => (it.pid ?? it.k) === id).map(it => (it.p || []).map(n => n.toFixed(1))))) errs.push(`Escape does not put ${id} back`);
    } catch (e) { errs.push(`drag ${id}: ${e.message}`); }
    run(1000); check('after dragging ' + id);
  }
  if (sim.hint && sim.hint.length > 130) errs.push('hint is too long');
  const g = GUESS[l.id], n = (TOURS[l.id] || []).length;
  if (!g) errs.push('no guess in src/content/guesses-*.js');
  else {
    if (!(Number.isInteger(g.step) && g.step >= 1 && g.step < n)) errs.push(`guess before step ${g.step} of ${n}`);
    if (!g.q || !g.why || !Array.isArray(g.options) || g.options.length < 2 || g.options.length > 3 || !g.options[g.a]) errs.push('guess is not complete');
    if (g.options && new Set(g.options).size !== g.options.length) errs.push('guess has two equal answers');
  }
  return { errs, taps, drags, did };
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
  sim = l.viz.mount(api); run(2000); // hands start from the lesson's own settings
  const hands = useHands(l, sim, run, check);
  errs.push(...hands.errs, ...playTour(l));
  const uniq = [...new Set(errs)];
  console.log((uniq.length ? 'FAIL ' : 'ok   ') + l.track.padEnd(4) + l.id.padEnd(22) + (l.viz.scene3d ? '3D' : '2D') + `  ${hands.taps} taps, ${hands.drags} drags` + (verbose && hands.did ? '  ' + [...hands.did].join(' / ') : '') + (uniq.length ? '\n   ' + uniq.slice(0, 6).join('\n   ') : ''));
  if (uniq.length) bad++;
}
console.log(`${sims.length} simulations checked, ${bad} with problems`);
process.exit(bad ? 1 : 0);
