// Headless check for every live simulation: mounts it with a fake control panel, runs the clock,
// presses every button and flips every control, and validates the 2D drawing and 3D scene output.
// Usage: node scripts/check-sims.mjs [lesson-id-prefix]
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const lessonsDir = path.join(here, '../src/lessons');
const { App } = await import('../src/registry.js');
for (const f of ['dsa.js', 'sd.js', ...readdirSync(lessonsDir).filter(f => /^(web|mob)-.*\.js$/.test(f)).sort()]) {
  try { await import(path.join(lessonsDir, f)); } catch (e) { console.log('LOAD FAIL', f, e.message); }
}

const only = process.argv[2] || '';
let bad = 0;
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
        for (const [W, D] of [[14, 7], [9, 7]]) {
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
  const uniq = [...new Set(errs)];
  console.log((uniq.length ? 'FAIL ' : 'ok   ') + l.track.padEnd(4) + l.id.padEnd(22) + (l.viz.scene3d ? '3D' : '2D') + (uniq.length ? '\n   ' + uniq.slice(0, 6).join('\n   ') : ''));
  if (uniq.length) bad++;
}
console.log(`${sims.length} simulations checked, ${bad} with problems`);
process.exit(bad ? 1 : 0);
