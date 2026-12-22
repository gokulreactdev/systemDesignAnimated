import { App } from '../registry.js';
import { barLayout, graphPlace, rowLayout, trackIds } from './scenes-dsa.js';

/*
  What the reader can do with their hands in each algorithm lesson. Every action ends up as new input
  values (the same text fields under the stage) or as a jump to another step, so typing always does the same job.
    hint          one line under the stage
    part(it, c)   what an item on the stage offers: { grab, tip } to drag it, { pick, tip } to tap it, or null
    tap(id, c)    and
    hold(e, c)    return any of
      vals        new input values            opts   new option values
      seed        identities for the first step, so pieces glide instead of being redrawn (see trackIds)
      at          [x, z] to keep the held piece on a rail
      show        'last' shows the result while dragging, otherwise the first step
      after       earlier input values: continue from the first step that is new compared with them (`skip` steps later)
      i           a step to jump to            say    a line for the caption
      held        extra data for the scene while a piece is held
  c is { vals, opts, data, frames, i, s, mem }; mem lasts as long as the lesson is open.
*/
const join = a => a.join(' ');
const move = (a, from, to) => { const b = a.slice(); b.splice(to, 0, b.splice(from, 1)[0]); return b; };
const swap = (a, i, j) => { const b = a.slice(); [b[i], b[j]] = [b[j], b[i]]; return b; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Tap one piece, then another: calls both(first, second) on the second tap. */
const pair = (c, id, first, both) => {
  const a = c.mem.sel;
  if (a == null || a === id) { c.mem.sel = a === id ? null : id; return { say: a === id ? 'Put back.' : first(id) }; }
  c.mem.sel = null;
  return both(a, id);
};
const opsDone = c => { const n = c.s.fin ? c.data.ops.length : c.s.k == null ? 0 : c.s.k + 1; return c.data.ops.slice(0, n).map(o => (o.op === 'push' ? 'push ' + o.v : 'pop')); };
const addOp = (c, op) => {
  const done = opsDone(c);
  if (done.length >= 14) return { say: 'That is 14 operations, the most this lesson shows. Choose "Reset example" to start again.' };
  return { vals: { ops: [...done, op].join(', ') }, after: done.length ? { ops: done.join(', ') } : null, say: op === 'pop' ? 'Pop, on both of them.' : `${op}, on both of them.` };
};
const jump = (c, test, none) => {
  const k = c.frames.findIndex((f, i) => i > c.i && f.s && test(f.s)), i = k >= 0 ? k : c.frames.findIndex(f => f.s && test(f.s));
  return i >= 0 ? { i } : { say: none };
};

export const HANDS = {
  sorting: {
    hint: 'Drag a bar sideways to move it, or up and down to change its value. Or tap two bars to swap them.',
    part: it => (it.t === 'block' ? { grab: true, pick: true, tip: 'Drag to move or resize' } : null),
    tap(id, c) {
      const ids = trackIds(c.frames, s => s.a)[c.i], a = c.s.a, at = k => ids.indexOf(+k.slice(1));
      return pair(c, id, k => `${a[at(k)]} is picked. Now tap the bar to swap it with.`, (p, q) => ({
        vals: { arr: join(swap(a, at(p), at(q))) }, seed: { a: swap(ids, at(p), at(q)) }, say: `${a[at(p)]} and ${a[at(q)]} have changed places.`
      }));
    },
    hold(e, c) {
      const m = c.mem;
      if (e.phase === 'start') {
        const ids = trackIds(c.frames, s => s.a)[c.i];
        m.sel = null;
        m.d = { a: c.s.a.slice(), ids: ids.slice(), from: ids.indexOf(+e.id.slice(1)), x: e.x, z: e.z, mode: null, max: Math.max(...c.s.a, 1) };
      }
      const d = m.d, n = d.a.length, L = barLayout(n, e.W, e.D);
      if (!d.mode && Math.max(Math.abs(e.x - d.x), Math.abs(e.up)) > 0.14) d.mode = Math.abs(e.x - d.x) > Math.abs(e.up) ? 'move' : 'size';
      const held = e.phase === 'end' ? null : { max: d.max };
      if (d.mode === 'size') {
        const a = d.a.slice();
        a[d.from] = clamp(Math.round(d.a[d.from] + (e.up / L.Hmax) * d.max), 1, Math.max(99, d.max));
        return { vals: { arr: join(a) }, seed: { a: d.ids }, at: [d.x, d.z], held, say: `${d.a[d.from]} becomes ${a[d.from]}.` };
      }
      const to = d.mode ? L.at(e.x) : d.from;
      return { vals: { arr: join(move(d.a, d.from, to)) }, seed: { a: move(d.ids, d.from, to) }, at: [e.x, d.mode ? d.z + 0.7 : d.z], held, say: `${d.a[d.from]} goes to place ${to + 1} of ${n}.` };
    }
  },

  dijkstra: {
    hint: 'Drag a town: its roads get longer or shorter, and the best route changes as you move. Tap a town to travel there.',
    part: it => (it.t === 'ball' ? { grab: true, pick: true, tip: 'Drag to move, tap to go here' } : null),
    tap: (id, c) => ({ vals: { to: id.slice(1) }, say: `New destination: ${id.slice(1)}.` }),
    hold(e, c) {
      if (e.phase === 'start') c.mem.G = JSON.parse(JSON.stringify(c.data.G));
      const G = c.mem.G, id = e.id.slice(1), spot = graphPlace(e.W, e.D);
      const nodes = { ...G.nodes, [id]: spot.from(e.x, e.z).map(v => +v.toFixed(3)) };
      const len = (N, a, b) => { const p = spot.at(N[a]), q = spot.at(N[b]); return Math.hypot(p[0] - q[0], p[1] - q[1]) || 1e-3; };
      const edges = G.edges.map(([a, b, w]) => [a, b, a === id || b === id ? clamp(Math.round((w * len(nodes, a, b)) / Math.max(0.4, len(G.nodes, a, b))), 1, 99) : w]);
      return { vals: { map: JSON.stringify(nodes), roads: App.roadText({ edges }) }, show: 'last' };
    }
  },

  'sliding-window': {
    hint: 'Drag a letter to another place in the string, or tap two letters to swap them.',
    part: it => (it.t === 'block' ? { grab: true, pick: true, tip: 'Drag to move' } : null),
    tap(id, c) {
      const a = c.data.s, ids = trackIds(c.frames, s => s.s)[c.i], at = k => ids.indexOf(+k.slice(1));
      return pair(c, id, k => `"${a[at(k)]}" is picked. Now tap the letter to swap it with.`, (p, q) => ({ vals: { s: swap(a, at(p), at(q)).join('') }, seed: { a: swap(ids, at(p), at(q)) }, say: 'Swapped.' }));
    },
    hold(e, c) {
      const m = c.mem;
      if (e.phase === 'start') { const ids = trackIds(c.frames, s => s.s)[c.i]; m.sel = null; m.d = { a: c.data.s.slice(), ids: ids.slice(), from: ids.indexOf(+e.id.slice(1)), z: e.z }; }
      const d = m.d, to = rowLayout(d.a.length, e.W).at(e.x);
      return { vals: { s: move(d.a, d.from, to).join('') }, seed: { a: move(d.ids, d.from, to) }, at: [e.x, d.z + 0.5], say: `"${d.a[d.from]}" goes to place ${to + 1}.` };
    }
  },

  'binary-search': {
    hint: 'Tap any number to search for it.',
    part: it => (it.t === 'block' ? { pick: true, tip: `Find ${it.label}` } : null),
    tap: (id, c) => ({ vals: { t: String(c.s.a[+id.slice(1)]) }, say: `Looking for ${c.s.a[+id.slice(1)]}.` })
  },

  'two-pointers': {
    hint: 'Tap two numbers: their sum becomes the target. Can the pointers find them?',
    part: it => (it.t === 'block' ? { pick: true, tip: `Use ${it.label}` } : null),
    tap(id, c) {
      const a = c.s.a, v = k => a[+k.slice(1)];
      return pair(c, id, k => `${v(k)} plus which number? Tap a second one.`, (p, q) => ({ vals: { t: String(v(p) + v(q)) }, say: `New target: ${v(p)} + ${v(q)} = ${v(p) + v(q)}.` }));
    }
  },

  'linked-list': {
    hint: 'Tap a node to take it out of the list.',
    part: (it, c) => (it.t === 'block' && c.data.a.length > 1 ? { pick: true, tip: `Remove ${it.label}` } : null),
    tap(id, c) { const a = c.data.a.slice(), [v] = a.splice(+id.slice(1), 1); return { vals: { arr: join(a) }, say: +id.slice(1) ? `${v} is gone. The arrow before it now points past it.` : `${v} is gone. The list now starts at the next node.` }; }
  },

  'stack-queue': {
    hint: 'Pull the top block off the stack to pop, or tap the tray under it to push a new one.',
    part(it, c) {
      if (it.k === 'sbase') return { pick: true, tip: 'Push a block' };
      if (it.k === 'st' + (c.s.st.length - 1)) return { grab: true, pick: true, tip: 'Pull off to pop' };
      if (it.front) return { pick: true, tip: 'Take from the front', pid: 'q' };
      return null;
    },
    tap: (id, c) => addOp(c, id === 'sbase' ? 'push ' + (((c.s.st[c.s.st.length - 1] || 3) * 7 + 5 + c.data.ops.length) % 19 + 1) : 'pop'),
    hold(e, c) {
      if (e.phase === 'start') c.mem.d = [e.x, e.z];
      const far = Math.hypot(e.x - c.mem.d[0], e.z - c.mem.d[1]) > 0.8;
      return e.phase === 'end' ? (far ? { ...addOp(c, 'pop'), skip: 1 } : { say: 'Pull it further to take it off.' }) : { say: far ? 'Let go to pop it.' : 'Pull it off the stack.' };
    }
  },

  'hash-table': {
    hint: 'Tap a key to look it up.',
    part: it => (it.t === 'block' && it.k.startsWith('k-') ? { pick: true, tip: `Look up ${it.label}` } : null),
    tap: (id, c) => ({ vals: { find: id.slice(2) }, after: { find: '~' }, say: `Look up "${id.slice(2)}".` })
  },

  bst: {
    hint: 'Tap a number to search for it from the root.',
    part: it => (it.t === 'ball' ? { pick: true, tip: `Find ${it.label}` } : null),
    tap(id, c) { const v = c.s.nodes[+id.slice(1)].v; return { vals: { find: String(v) }, opts: { then: 'search' }, after: { find: '0' }, say: `Search for ${v}.` }; }
  },

  heap: {
    hint: 'Tap the top ball to pop the smallest number.',
    part: (it, c) => (it.t === 'ball' && c.s.a.length && it.k === 'h' + trackIds(c.frames, s => s.a)[c.i][0] ? { pick: true, tip: 'Pop the smallest', pid: 'root' } : null),
    tap(id, c) {
      const n = c.s.out.length;
      if (n >= c.data.vals.length) return { say: 'The heap is empty.' };
      return { vals: { pops: String(n + 1) }, after: { pops: String(n) }, say: 'Pop the smallest number.' };
    }
  },

  'bfs-dfs': {
    hint: 'Tap any node to start from there.',
    part: it => (it.t === 'ball' ? { pick: true, tip: `Start from ${it.label}` } : null),
    tap: id => ({ vals: { start: id.slice(1) }, say: `Start again from ${id.slice(1)}.` })
  },

  'dynamic-programming': {
    hint: 'Tap a cell to jump to the moment it is filled in.',
    part: it => (it.t === 'block' ? { pick: true, tip: 'See how it is filled', calm: true } : null),
    tap(id, c) { const [i, j] = id.slice(1).split('-').map(Number); return i && j ? jump(c, s => s.cur && s.cur[0] === i && s.cur[1] === j, 'This cell is never the current one.') : { say: 'The first row and column are always 0: one of the strings is empty there.' }; }
  },

  backtracking: {
    hint: 'Tap a square to jump to the next time a queen is tried there.',
    part: it => (it.t === 'block' ? { pick: true, tip: 'See it tried here', calm: true } : null),
    tap(id, c) { const [r, k] = id.slice(2).split('-').map(Number); return jump(c, s => s.tr && s.tr[0] === r && s.tr[1] === k, 'No queen is ever tried on this square: a solution was found first.'); }
  }
};
