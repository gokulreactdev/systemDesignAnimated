// Headless check for hands-on algorithm lessons: at many steps of every lesson, taps and drags everything the stage
// offers (src/three/hands-dsa.js), feeds the result back in the way the player does, and checks the lesson still runs,
// the scene stays valid and the pieces keep their identity. Usage: node scripts/check-hands.mjs [lesson-id-prefix]
const { App } = await import('../src/registry.js');
await import('../src/lessons/dsa.js');
const { DSA3D, trackIds } = await import('../src/three/scenes-dsa.js');
const { HANDS } = await import('../src/three/hands-dsa.js');

const W = 11.5, D = 9, only = process.argv[2] || '';
let bad = 0;
const lessons = App.lessons.filter(l => l.viz && l.viz.kind === 'frames' && l.id.startsWith(only));
for (const l of lessons) {
  const v = l.viz, h = HANDS[l.id], errs = new Set(), n = { taps: 0, drags: 0, moved: 0 };
  if (!h) { console.log('FAIL', l.id, 'nothing to do with your hands'); bad++; continue; }
  const run = (vals, opts) => { const data = v.parse(vals, opts); return { data, frames: v.frames(data, opts) }; };
  const items = (r, i, opts, held) => {
    const out = DSA3D[l.id]({ s: r.frames[i].s, d: r.data, opts, W, D, fi: i, frames: r.frames, held }).items, keys = new Set();
    for (const it of out) {
      if (keys.has(it.k)) errs.add('two items share the key ' + it.k);
      keys.add(it.k);
      if (it.p && it.p.some(x => !Number.isFinite(x))) errs.add('bad position for ' + it.k);
    }
    return out;
  };
  const use = (r, res, vals, opts, drag) => { // what FramePlayer does with a result
    if (!res) throw new Error('no result');
    if (res.say && /undefined|NaN|null/.test(res.say)) errs.add('caption says: ' + res.say);
    if (res.i != null) { if (!r.frames[res.i]) errs.add('jump to a step that does not exist'); return r; }
    if (!res.vals) return r;
    const nv = { ...vals, ...res.vals }, no = { ...opts, ...res.opts }, next = run(nv, no);
    if (res.seed) next.frames.seed = res.seed;
    if (l.id === 'sorting' && !drag) { // a swap keeps every number
      const bag = f => f.s.a.slice().sort((a, b) => a - b).join();
      if (bag(next.frames[0]) !== bag(r.frames[0])) errs.add('a swap changed the numbers');
    }
    if (res.after) {
      const old = run({ ...nv, ...res.after }, no).frames;
      let k = 0;
      while (k < next.frames.length - 1 && old[k] && old[k].msg === next.frames[k].msg) k++;
      if (k === 0 && next.frames.length > 2) errs.add('`after` finds nothing in common');
    }
    items(next, 0, no, res.held); items(next, next.frames.length - 1, no);
    n.moved++;
    return next;
  };
  const optsets = (v.options || []).reduce((a, o) => a.flatMap(s => o.choices.map(([c]) => ({ ...s, [o.id]: c }))), [{}]);
  for (const opts of optsets) for (let round = 0; round < 3; round++) {
    const base = Object.fromEntries((v.fields || []).map(f => [f.id, f.value]));
    const vals = round ? { ...base, ...v.random(opts) } : base, r = run(vals, opts), step = Math.max(1, Math.floor(r.frames.length / 12));
    for (let i = 0; i < r.frames.length; i += step) {
      const c = { vals, opts, data: r.data, frames: r.frames, i, s: r.frames[i].s, mem: {} };
      const can = items(r, i, opts).map(it => ({ it, p: h.part(it, c) })).filter(x => x.p);
      for (const { it, p } of can) {
        const id = p.pid ?? it.k;
        try {
          if (p.pick) { n.taps++; use(r, h.tap(id, c), vals, opts); }
          if (p.pick && l.id === 'sorting' && can.length > 1) { const other = can.find(x => x.it !== it).it.k; c.mem.sel = null; h.tap(id, c); use(r, h.tap(other, c), vals, opts); c.mem.sel = null; }
          if (p.grab) {
            n.drags++;
            let cur = r;
            const at = (phase, x, z, up) => { const cc = { ...c, vals, frames: cur.frames, data: cur.data }; const res = h.hold({ phase, id, x, z, up, W, D }, phase === 'start' ? c : cc); cur = use(cur, res, vals, opts, true); return res; };
            const [x, , z] = it.p;
            at('start', x, z, 0);
            for (const [dx, dz, up] of [[0.3, 0, 0], [3, 1, -1], [-6, -4, 2], [1.4, 0.2, 0.4]]) at('move', Math.max(-W / 2, Math.min(W / 2, x + dx)), Math.max(-D / 2, Math.min(D / 2, z + dz)), up);
            at('end', x, z, 0);
            if (h.hold && c.mem.d && c.mem.d.ids) { // sorting, sliding window: the held piece must still be there
              const ids = trackIds(cur.frames, s => s.a || s.s)[0];
              if (new Set(ids).size !== ids.length || !ids.includes(+id.slice(1))) errs.add('a dragged piece lost its identity');
            }
          }
        } catch (e) { errs.add(`${id} at step ${i}: ${e.message}`); }
      }
    }
  }
  if (!n.taps && !n.drags) errs.add('nothing can be tapped or dragged');
  if (h.hint.length > 125) errs.add('hint is too long');
  if (errs.size) bad++;
  console.log(errs.size ? 'FAIL' : 'ok  ', l.id.padEnd(20), `${n.taps} taps, ${n.drags} drags, ${n.moved} new runs`, [...errs].slice(0, 6).join(' | '));
}
/* Dijkstra: a dragged map must still give the true shortest distance (checked against Bellman-Ford). */
if ('dijkstra'.startsWith(only) || only.startsWith('dij')) {
  const v = App.byId.dijkstra.viz, h = HANDS.dijkstra, names = Object.keys(App.G2.nodes);
  let wrong = 0;
  for (let t = 0; t < 300; t++) {
    let vals = { start: names[t % 7], to: names[(t * 3 + 1) % 7], roads: App.roadText(App.G2) };
    const mem = {};
    for (let k = 0; k < 3; k++) {
      const c = { vals, data: v.parse(vals, {}), mem }, id = 'n' + names[(t + k) % 7];
      h.hold({ phase: 'start', id, x: 0, z: 0, W, D }, c);
      vals = { ...vals, ...h.hold({ phase: 'end', id, x: Math.sin(t * 7 + k) * 4.5, z: Math.cos(t * 5 + k) * 3.5, W, D }, c).vals };
    }
    const d = v.parse(vals, {}), fr = v.frames(d, {}), dist = Object.fromEntries(names.map(x => [x, Infinity]));
    dist[d.start] = 0;
    for (let k = 0; k < 7; k++) for (const [a, b, w] of d.G.edges) { dist[b] = Math.min(dist[b], dist[a] + w); dist[a] = Math.min(dist[a], dist[b] + w); }
    const said = +/total (\d+)/.exec(fr[fr.length - 1].msg)[1];
    if (said !== dist[d.to]) wrong++;
  }
  console.log(wrong ? 'FAIL' : 'ok  ', 'dijkstra maps'.padEnd(20), `300 dragged maps, ${wrong} wrong distances`);
  if (wrong) bad++;
}
console.log(`\n${lessons.length} lessons checked, ${bad} with problems`);
process.exit(bad ? 1 : 0);
