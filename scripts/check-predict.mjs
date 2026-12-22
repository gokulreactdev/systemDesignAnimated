// Headless check for the "Quiz me" questions in src/content/predict.js.
// Plays every step-by-step lesson with its default inputs and 200 random ones, for every option choice, and checks
// the shape of each question. SOLVE below then answers each question again from the picture on screen (frame i) and the
// input only, without looking at frame i + 1 or at predict.js, and both answers must agree.
// Usage: node scripts/check-predict.mjs [lesson-id-prefix] [--show]   (--show prints the questions of each default run)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const here = path.dirname(fileURLToPath(import.meta.url));
const { App } = await import('../src/registry.js');
await import(path.join(here, '../src/lessons/dsa.js'));
const { DSA3D } = await import('../src/three/scenes-dsa.js');
const { PREDICT } = await import('../src/content/predict.js');

const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const show = process.argv.includes('--show');
const RUNS = 200, MAX_Q = 70, MAX_LABEL = 28;

// The lessons use Math.random for their Random button: seed it so a failure can be repeated.
let seed = 20240607;
Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- a second opinion on every answer: returns the label that must be right ---------- */
const nums = q => (q.match(/\d+/g) || []).map(Number);
const min = a => a.reduce((x, y) => Math.min(x, y)), max = a => a.reduce((x, y) => Math.max(x, y));
const yes = b => (b ? 'Yes' : 'No');
const sorted = a => a.slice().sort((x, y) => x - y);
const roles = (m, r) => Object.keys(m).filter(k => m[k] === r).map(Number);

const SOLVE = {
  'two-pointers'({ s, data }) {
    const sum = data.a[s.L] + data.a[s.R];
    return sum === data.t ? 'None: this is the answer' : sum < data.t ? 'L moves right' : 'R moves left';
  },
  'sliding-window'({ q, s, data }) {
    const before = data.s.slice(s.L, s.R), at = before.lastIndexOf(data.s[s.R]);
    return q.includes('repeat') ? yes(at >= 0) : `Index ${s.L + at + 1} ('${data.s[s.L + at + 1]}')`;
  },
  'binary-search'({ q, s, data }) {
    const at = data.a.indexOf(data.t), mid = Math.floor((s.lo + s.hi) / 2);
    if (q.includes('Which cell')) return `Index ${mid} (value ${data.a[mid]})`;
    if (at === mid) return 'Nothing: it is found';
    const inLeft = data.a.slice(0, mid + 1).some(v => v > data.t);
    return inLeft ? 'mid and all to its right' : 'mid and all to its left';
  },
  sorting({ q, s, data, opts }) {
    const a = s.a, n = nums(q);
    if (opts.algo === 'bubble') return q.includes('swap') ? yes(n[0] > n[1]) : String(max(a.filter((_, k) => !s.d.includes(k))));
    if (opts.algo === 'selection') return q.includes('minimum') ? yes(n[0] < min(a.slice(s.d.length, roles(s.m, 'cmp')[0]))) : String(sorted(data.a)[n[0]]);
    if (opts.algo === 'insertion') return yes(n[0] < n[1]);
    if (opts.algo === 'merge') return String(min(a.slice(s.rg[0], s.rg[1] + 1)));
    if (q.includes('side')) return yes(n[1] < n[0]);
    return 'Index ' + (s.rg[0] + a.slice(s.rg[0], s.rg[1] + 1).filter(v => v < n[0]).length);
  },
  'linked-list'({ q, s, data, options, a }) {
    const k = s.prev, last = data.a.length - 1, i = q.includes('flips') ? s.curr - 1 : q.includes('head') ? last : s.prev + 1;
    if (i < 0 || i > last) return 'None';
    if (q.includes('head') && k !== last) return 'wrong moment';
    // Equal values get "(node N)" so that they can be told apart.
    const same = data.a.filter(v => v === data.a[i]).length > 1;
    return same ? `${data.a[i]} (node ${i + 1})` : String(data.a[i]);
  },
  'stack-queue'({ q, frames, i, data }) {
    // Replay the operations that have finished by now on fresh lists.
    const done = new Set(frames.slice(0, i + 1).filter(f => f.s.add || f.s.out || f.s.empty).map(f => f.line)).size;
    const st = [], qu = [];
    data.ops.slice(0, done).forEach(o => { if (o.op === 'push') { st.push(o.v); qu.push(o.v); } else { st.pop(); qu.shift(); } });
    const next = data.ops[done], stack = q.includes('stack');
    if (next.op === 'pop') return q.includes('pop') ? String(stack ? st[st.length - 1] : qu[0]) : 'wrong operation';
    return q.includes('push ' + next.v + '.') ? (stack ? 'On top' : 'At the back') : 'wrong operation';
  },
  'hash-table'({ q, f, s, data, opts }) {
    if (q.startsWith('What')) return s.b[nums(q)[0]].length ? 'It is compared with a key' : 'The key is added';
    const key = q.startsWith('Find') ? data.find : data.keys.find(k => q.startsWith(`Next "${k}"`));
    if (q.startsWith('Next')) {
      // Every key before this one is already in the table, and the step before it has finished with its own key.
      const stored = new Set(s.b.flat()), at = data.keys.findIndex((k, n) => k === key && data.keys.slice(0, n).every(x => stored.has(x)));
      if (at < 0 || f.line === 1 || f.line === 2) return 'wrong moment';
    }
    let h = 0;
    for (const c of key) h += c.charCodeAt(0);
    return q.includes(`hash ${h}. ${h} % ${opts.b} `) ? 'Bucket ' + (h % +opts.b) : 'wrong sum in the question';
  },
  bst({ q, s, data, opts, frames, i: step }) {
    if (q.includes('visited')) {
      const { nodes, root } = s, walk = (i, how) => {
        if (i < 0) return [];
        const L = walk(nodes[i].l, how), R = walk(nodes[i].r, how), me = [nodes[i].v];
        return how === 'inorder' ? [...L, ...me, ...R] : how === 'preorder' ? [...me, ...L, ...R] : [...L, ...R, ...me];
      };
      let order;
      if (opts.then === 'level') { order = []; let row = [root]; while (row.length) { order.push(...row.map(i => nodes[i].v)); row = row.flatMap(i => [nodes[i].l, nodes[i].r]).filter(i => i >= 0); } }
      else order = walk(root, opts.then);
      return String(order[(s.out || []).length]);
    }
    const [v, at] = nums(q), find = q.startsWith('Looking'), i = s.nodes.findIndex(n => n.v === at);
    const stored = frames.slice(0, step + 1).filter(f => /becomes the root|is inserted as|already in the tree/.test(f.msg)).length;
    if (v !== (find ? data.find : data.vals[stored])) return 'wrong value in the question';
    // The node named must be the next one on the way down: the root, or a child of the node just compared.
    const from = roles(s.cls, 'cmp')[0], was = s.nodes[from];
    if (i !== s.root && !(was && (v < was.v ? was.l : was.r) === i)) return 'wrong node in the question';
    return v < at ? 'Left' : 'Right';
  },
  heap({ q, s }) {
    const a = s.a, i = roles(s.cls, 'act')[0], v = nums(q);
    if (q.includes('pop')) return String(min(a));
    if (q.includes('parent')) return a[i] === v[0] && a[Math.floor((i - 1) / 2)] === v[1] ? yes(v[0] < v[1]) : 'wrong values in the question';
    const kids = a.slice(2 * i + 1, 2 * i + 3), best = min(kids);
    return best >= a[i] ? `None: ${a[i]} stays` : `${kids.indexOf(best) ? 'Right' : 'Left'} child (${best})`;
  },
  'bfs-dfs'({ q, s, data, frames, i, opts }) {
    const near = u => App.G1.edges.filter(e => e.includes(u)).map(e => (e[0] === u ? e[1] : e[0])).sort();
    if (q.includes('edge')) { const [, u, v] = q.match(/: (\w+) to (\w+)\./); return near(u).includes(v) ? yes(!s.order.includes(v) && !s.list.includes(v)) : 'no such edge'; }
    const seen = new Set(), order = [];
    if (opts.algo === 'bfs') {
      const wait = [data.start]; seen.add(data.start);
      while (wait.length) { const u = wait.shift(); order.push(u); near(u).forEach(v => { if (!seen.has(v)) { seen.add(v); wait.push(v); } }); }
    } else {
      // Every pop counts here, also of nodes that were visited in the meantime.
      const wait = [data.start];
      while (wait.length) { const u = wait.pop(); order.push(u); if (seen.has(u)) continue; seen.add(u); near(u).reverse().forEach(v => { if (!seen.has(v)) wait.push(v); }); }
    }
    return order[opts.algo === 'bfs' ? s.order.length : frames.slice(0, i + 1).filter(f => f.line === 3 || f.line === 4).length];
  },
  dijkstra({ q, s, data }) {
    const G = data.G || App.G2, cost = {};
    for (const k in G.nodes) cost[k] = k === data.start ? 0 : Infinity;
    // Bellman-Ford: true shortest distances with a different algorithm.
    for (const _ in G.nodes) for (const [a, b, w] of G.edges) { cost[a] = Math.min(cost[a], cost[b] + w); cost[b] = Math.min(cost[b], cost[a] + w); }
    if (q.includes('settled')) {
      const open = Object.keys(G.nodes).filter(k => s.ncls[k] !== 'done' && s.ncls[k] !== 'act' && s.sub[k] !== '∞');
      const best = min(open.map(k => +s.sub[k])), first = open.filter(k => +s.sub[k] === best);
      if (first.length > 1) return 'a tie: should not be asked';
      return cost[first[0]] === best ? first[0] : 'not the true distance';
    }
    const [, u, v, du, w, dv] = q.match(/^(\w+) to (\w+) costs (\S+) \+ (\S+)\. \w+ has (\S+) now/);
    const edge = G.edges.find(e => e[0] !== e[1] && e.includes(u) && e.includes(v));
    if (!edge || edge[2] !== +w || s.sub[u] !== du || s.sub[v] !== dv || cost[u] !== +du) return 'wrong numbers in the question';
    return yes(+du + +w < +dv);
  },
  'dynamic-programming'({ s, data }) {
    // The first empty cell, filled by the recursive definition instead of the table.
    const w = data.b.length + 1, k = s.dp.flat().indexOf(null), memo = {};
    const lcs = (i, j) => (!i || !j ? 0 : memo[[i, j]] ??= data.a[i - 1] === data.b[j - 1] ? 1 + lcs(i - 1, j - 1) : Math.max(lcs(i - 1, j), lcs(i, j - 1)));
    return String(lcs(Math.floor(k / w), k % w));
  },
  backtracking({ q, s }) {
    const [row, col] = nums(q), hit = s.q.slice(0, row).flatMap((c, r) => (c === col || c - r === col - row || c + r === col + row ? [r] : []));
    if (q.includes('What happens')) {
      // Every square of the row must be attacked, or have been tried and undone.
      const [r, c] = s.back || s.tr;
      return r === row && c === s.n - 1 && (s.back || s.bad) ? `Remove the queen in row ${row - 1}` : 'wrong moment';
    }
    if (q.includes('Which queen')) return hit.length === 1 ? 'Queen in row ' + hit[0] : 'not exactly one attacker';
    return yes(!hit.length);
  }
};

/* ---------- shape of a question ---------- */
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
// Labels of these options name a place or a move; every other option with `at` must carry the text of its 3D item.
const PLACE = /^(Index|L moves|R moves|Left$|Right$|Remove|Queen|None)/;

function checkRun(l, vals, opts, moved) {
  const v = l.viz, errs = [], asked = [], data = v.parse(vals, opts), frames = v.frames(data, opts), again = v.frames(data, opts);
  // After the reader drags values around, the first step starts with other identities (frames.seed): try that too.
  const row = frames[0].s.a || frames[0].s.s;
  if (moved && Array.isArray(row)) for (const fr of [frames, again]) fr.seed = { a: row.map((_, k) => 100 + (k + 1) % row.length) };
  freeze(frames);
  frames.forEach((f, i) => {
    const bad = m => errs.push(`${JSON.stringify(vals)} ${JSON.stringify(opts)} step ${i}: ${m}`);
    let r;
    try {
      r = PREDICT[l.id]({ frames, i, data, opts });
      // Once more with the same frames, and once with a fresh copy, so a stored result can't hide a difference.
      if (!isDeepStrictEqual(r, PREDICT[l.id]({ frames, i, data, opts })) || !isDeepStrictEqual(r, PREDICT[l.id]({ frames: again, i, data, opts }))) bad('two calls give different questions');
    } catch (e) { bad(e.stack.split('\n').slice(0, 2).join(' | ')); return; }
    if (r === null) return;
    if (i === frames.length - 1) { bad('question after the last step'); return; }
    asked.push([i, r]);
    const { q, options = [], a } = r, say = `"${q}" `;
    if (typeof q !== 'string' || !q || q.length > MAX_Q) bad(say + 'is empty or too long');
    if (/undefined|NaN|null|∞/.test(JSON.stringify(r))) bad(say + 'has a missing value: ' + JSON.stringify(r));
    if (options.length < 2 || options.length > 4) bad(say + `has ${options.length} options`);
    for (const key of ['id', 'label']) if (new Set(options.map(o => o[key])).size !== options.length) bad(say + `repeats an option ${key}`);
    for (const o of options) if (typeof o.id !== 'string' || typeof o.label !== 'string' || !o.label || o.label.length > MAX_LABEL) bad(say + 'has a bad option ' + JSON.stringify(o));
    const right = options.find(o => o.id === a);
    if (!right) { bad(say + 'has no option ' + a); return; }
    const ats = options.filter(o => o.at != null).map(o => o.at);
    if (new Set(ats).size !== ats.length) bad(say + 'uses one 3D item for two options');
    if (ats.length) {
      const items = DSA3D[l.id]({ s: f.s, d: data, opts, W: 11.5, D: 9, fi: i, frames }).items;
      for (const o of options) if (o.at != null) {
        const it = items.find(x => x.k === o.at);
        if (!it) { bad(say + 'points at a missing item ' + o.at); continue; }
        const text = it.label ?? it.top ?? it.text;
        if (text != null && !PLACE.test(o.label) && !o.label.split(/[ ()]+/).includes(String(text))) bad(say + `option ${o.label} points at the item "${text}"`);
      }
    }
    let want;
    try { want = SOLVE[l.id]({ q, options, f, s: f.s, i, frames, data, opts }); } catch (e) { want = 'solver failed: ' + e.message; }
    if (want !== right.label) bad(say + `says "${right.label}", but it should be "${want}"`);
  });
  return { errs, asked };
}

/* ---------- run everything ---------- */
const combos = l => (l.viz.options || []).reduce((all, o) => all.flatMap(c => o.choices.map(([v]) => ({ ...c, [o.id]: v }))), [{}]);
const lessons = App.lessons.filter(l => l.viz && l.viz.kind === 'frames' && l.id.startsWith(only));
const randomRoads = () => {
  const ids = Object.keys(App.G2.nodes), all = ids.flatMap((a, i) => ids.slice(i + 1).map(b => a + b));
  return all.filter((_, k) => k === 0 || Math.random() < 0.5).map(r => r + (1 + Math.floor(Math.random() * 12))).join(' ');
};
let bad = 0;
for (const l of lessons) {
  const errs = [], perRun = [];
  let total = 0, most = 0;
  if (!PREDICT[l.id]) errs.push('no entry in src/content/predict.js');
  else for (const opts of combos(l)) {
    const defaults = Object.fromEntries(l.viz.fields.map(f => [f.id, f.value]));
    const first = checkRun(l, defaults, opts);
    errs.push(...first.errs);
    if (first.asked.length < 3 || first.asked.length > 12) errs.push(`default run ${JSON.stringify(opts)} asks ${first.asked.length} questions`);
    perRun.push(Object.values(opts).map(v => v + ' ').join('') + first.asked.length);
    if (show) {
      console.log(`\n${l.id} ${Object.values(opts).join(' ')}`);
      for (const [i, r] of first.asked) console.log(`  ${String(i).padStart(3)}  ${r.q}  [${r.options.map(o => (o.id === r.a ? '*' : '') + o.label).join(' | ')}]`);
    }
    // Dijkstra's map can be edited, so half of its random runs get random roads (short ones, so ties happen).
    for (let n = 0; n < RUNS; n++) {
      const vals = { ...defaults, ...l.viz.random(opts) };
      if (vals.roads && n % 2) vals.roads = randomRoads();
      const run = checkRun(l, vals, opts, n % 2);
      errs.push(...run.errs);
      total += run.asked.length; most = Math.max(most, run.asked.length);
    }
  }
  if (most > 12) errs.push(`a random run asks ${most} questions`);
  console.log((errs.length ? 'FAIL ' : 'ok   ') + l.id.padEnd(21) + `default: ${perRun.join(', ')}; random: ${total} questions, at most ${most} a run` + (errs.length ? `\n   ${errs.slice(0, 8).join('\n   ')}${errs.length > 8 ? `\n   and ${errs.length - 8} more` : ''}` : ''));
  if (errs.length) bad++;
}
console.log(`${lessons.length} lessons checked, ${bad} with problems`);
process.exit(bad || !lessons.length ? 1 : 0);
