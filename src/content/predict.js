import { App } from '../registry.js';
import { trackIds } from '../three/scenes-dsa.js';

/*
  "Quiz me" questions for the step-by-step algorithm lessons.
  PREDICT[lessonId]({ frames, i, data, opts }) returns null, or a question to ask before frame i + 1 is shown:
  { q, options: [{ id, label, at? }], a }
  at  key of the 3D item that stands for the option, so tapping it answers too
  a   id of the right option, always read from frame i + 1 or worked out from the data
  Each lesson finds every possible question, sorts them into kinds, and keeps a few of each kind spread over the run.
  `node scripts/check-predict.mjs` works out every answer again in its own way.
*/

const opt = (label, at, id = at || label) => (at ? { id, label: String(label), at } : { id: String(id), label: String(label) });
const yesNo = (kind, q, yes) => ({ kind: kind + (yes ? '+' : '-'), q, options: [opt('Yes', null, 'yes'), opt('No', null, 'no')], a: yes ? 'yes' : 'no' });

/* The right option plus up to three others (most tempting first), with the right one at a place that depends on i. */
function choose(kind, q, i, right, others, max = 4) {
  const list = [];
  for (const o of others) {
    if (list.length < max - 1 && ![right, ...list].some(x => x.id === o.id || x.label === o.label)) list.push(o);
  }
  if (!list.length) return null;
  list.splice((i * 7 + (i >> 2)) % (list.length + 1), 0, right);
  return { kind, q, options: list, a: right.id };
}
/* Same, for options with a natural order (array positions, bucket numbers). */
function chooseAt(kind, q, n, others, make) {
  const nums = [...new Set([n, ...others])].slice(0, 4).sort((a, b) => a - b);
  return nums.length < 2 ? null : { kind, q, options: nums.map(make), a: make(n).id };
}

/* ask() looks at one step; caps says how many questions of each kind a run may have. */
function quiz(caps, ask) {
  const cache = new WeakMap();
  const plan = (frames, data, opts) => {
    const kinds = {}, keep = new Map();
    for (let i = 0; i + 1 < frames.length; i++) {
      const r = ask({ frames, i, data, opts, f: frames[i], s: frames[i].s, nf: frames[i + 1], ns: frames[i + 1].s });
      if (r) (kinds[r.kind] = kinds[r.kind] || []).push([i, { q: r.q, options: r.options, a: r.a }]);
    }
    for (const k in kinds) {
      const all = kinds[k], n = Math.min(caps[k], all.length);
      for (let j = 0; j < n; j++) keep.set(...all[Math.floor((j + 0.5) * all.length / n)]);
    }
    return keep;
  };
  return ({ frames, i, data, opts }) => {
    if (!cache.has(frames)) cache.set(frames, plan(frames, data, opts || {}));
    return cache.get(frames).get(i) || null;
  };
}

const range = (lo, hi) => Array.from({ length: Math.max(0, hi - lo + 1) }, (_, k) => lo + k);
/* Index of the item painted with this role ('cmp', 'act', ...) in a { index: role } map. */
const having = (m, role) => { const k = Object.keys(m).find(x => m[x] === role); return k == null ? -1 : +k; };
const current = s => Object.keys(s.ncls).find(k => s.ncls[k] === 'act');
const hotEdge = s => Object.keys(s.ecls).find(k => s.ecls[k] === 'hot');

/* ---------- sorting: one set of questions per algorithm ---------- */
const SORT = {
  bubble({ i, f, s, nf, ns, bar }) {
    if (nf.line === 2) {
      const e = ns.d[ns.d.length - 1];
      return choose('final', 'This pass is over. Which bar just reached its final place?', i, bar(e), [e - 1, 0, ...range(1, e - 2)].filter(k => k >= 0).map(bar));
    }
    if (f.line !== 3) return null;
    const j = Math.min(...Object.keys(s.m).map(Number));
    return yesNo('swap', `${s.a[j]} is left of ${s.a[j + 1]}. Do they swap?`, nf.line === 4);
  },
  selection({ i, f, s, nf, ns, bar }) {
    if (f.line !== 3) return null;
    const j = having(s.m, 'cmp'), mn = having(s.m, 'act'), smaller = s.a[j] < s.a[mn];
    if (nf.line !== 4) return yesNo('min', `Does ${s.a[j]} become the new minimum?`, having(ns.m, 'act') === j);
    const to = ns.d[ns.d.length - 1];
    return choose('pick', `This is the last bar to check. Which value goes to index ${to}?`, i, bar(smaller ? j : mn), [smaller ? mn : j, to, ...range(to, s.a.length - 1)].map(bar));
  },
  insertion({ nf, ns }) {
    // Once a step says "stop" or shifts to the front, the landing place is known: only ask about passing.
    if (nf.line !== 2) return null;
    const key = ns.a[having(ns.m, 'act')], left = ns.a[having(ns.m, 'cmp')];
    return yesNo('pass', `Does ${key} move left past ${left}?`, left > key);
  },
  merge({ i, f, s, nf, bar }) {
    if (f.line !== 4 || nf.line !== 5) return null;
    const [lo, hi] = s.rg, r = ((lo + hi) >> 1) + 1;
    if (s.a[lo] === s.a[r]) return null;
    const right = s.a[lo] < s.a[r] ? lo : r;
    return choose('first', 'Which value is taken first in this merge?', i, bar(right), [right === lo ? r : lo, hi, r - 1].map(bar));
  },
  quick({ i, f, s, nf, ns, idx }) {
    if (f.line !== 4) return null;
    const pv = s.a[having(s.m, 'piv')];
    if (nf.line === 5) {
      const to = having(ns.m, 'done'), [lo, hi] = s.rg;
      return chooseAt('pivot', `That was the last check. Where does the pivot ${pv} land?`, to, [hi, to + 1, to - 1, lo].filter(k => k >= lo && k <= hi), idx);
    }
    const j = having(s.m, 'cmp');
    return j < 0 ? null : yesNo('side', `Pivot ${pv}: does ${s.a[j]} go to the "smaller" side?`, having(ns.m, 'act') >= 0);
  }
};

/* ---------- one entry per lesson ---------- */
export const PREDICT = {
  'two-pointers': quiz({ L: 4, R: 4, hit: 1 }, ({ data, f, s, nf }) => {
    if (f.line !== 2) return null;
    const a = { 3: 'hit', 4: 'L', 5: 'R' }[nf.line];
    return {
      kind: a, a, q: `The sum is ${s.sum}, the target is ${data.t}. Which pointer moves?`,
      options: [opt('L moves right', 'c' + s.L, 'L'), opt('R moves left', 'c' + s.R, 'R'), opt('None: this is the answer', null, 'hit')]
    };
  }),

  'sliding-window': quiz({ 'dup+': 2, 'dup-': 2, 'old-': 2, jump: 3 }, ({ frames, i, f, s, nf, ns }) => {
    const ch = s.s[s.R];
    if (f.line === 1 && s.R > s.L) return yesNo(ch in s.seen && nf.line !== 2 ? 'old' : 'dup', `Is this '${ch}' a repeat inside the window?`, nf.line === 2);
    if (f.line !== 2) return null;
    const ids = trackIds(frames, st => st.s)[i];
    return chooseAt('jump', 'Which index does left jump to?', ns.L, [s.dup, s.R, s.dup + 2, s.L].filter(k => k <= s.R), k => opt(`Index ${k} ('${s.s[k]}')`, 'c' + ids[k]));
  }),

  'binary-search': quiz({ half: 5, mid: 4 }, ({ data, f, s, nf, ns }) => {
    if (f.line === 2) {
      return {
        kind: 'half', q: `Looking for ${data.t}, and mid is ${s.a[s.mid]}. What is thrown away?`,
        options: [opt('mid and all to its left', null, 'left'), opt('mid and all to its right', null, 'right'), opt('Nothing: it is found', null, 'found')],
        a: { 3: 'found', 5: 'left', 7: 'right' }[nf.line]
      };
    }
    if (nf.line !== 2 || s.lo === s.hi) return null;
    return chooseAt('mid', `mid is halfway from ${s.lo} to ${s.hi}, rounded down. Which cell?`, ns.mid, [s.lo, s.hi, ns.mid + 1], k => opt(`Index ${k} (value ${s.a[k]})`, 'c' + k));
  }),

  sorting: quiz({
    'swap+': 3, 'swap-': 2, final: 4, 'min+': 2, 'min-': 2, pick: 4, 'pass+': 5, 'pass-': 4, first: 7, pivot: 4, 'side+': 2, 'side-': 2
  }, c => {
    const ids = trackIds(c.frames, st => st.a)[c.i];
    const bar = k => opt(c.s.a[k], 'b' + ids[k]), idx = k => opt('Index ' + k, 'b' + ids[k]);
    return SORT[c.opts.algo]({ ...c, bar, idx });
  }),

  'linked-list': quiz({ flip: 6, step: 2, head: 1 }, ({ i, s, nf, ns }) => {
    const n = s.v.length;
    const node = k => opt(s.v.filter(v => v === s.v[k]).length > 1 ? `${s.v[k]} (node ${k + 1})` : s.v[k], 'n' + k);
    const none = side => opt('None', 'none' + side, 'none');
    if (nf.line === 3) {
      // Flipped arrows reach the None on the left; the last node still points at the None on the right.
      const rest = range(0, n - 1).filter(k => k !== s.curr);
      return choose('flip', `The arrow of ${s.v[s.curr]} flips. Where does it point next?`, i, s.prev < 0 ? none('L') : node(s.prev),
        [...(s.nxt < 0 ? [] : [node(s.nxt)]), ...(s.prev < 0 ? [] : [none(s.nxt < 0 ? 'R' : 'L')]), ...rest.map(node)], 3);
    }
    if (nf.line === 5) return choose('step', 'Where does curr go now?', i, ns.curr < 0 ? none('R') : node(ns.curr), [node(s.prev), ...(ns.curr < 0 ? [] : [none('R')]), node(0), node(n - 1)], 3);
    if (nf.line === 6) return choose('head', 'Which node is the new head?', i, node(ns.head), [0, 1, n - 2].filter(k => k >= 0 && k < n).map(node), 3);
    return null;
  }),

  'stack-queue': quiz({ pop: 6, push: 3 }, ({ frames, i, data, s, ns }) => {
    const n = s.st.length;
    if (n < (ns.rm ? 2 : 1) || !(ns.rm || ns.add)) return null;
    // Take turns between the two sides, so both get asked about.
    const side = data.ops.slice(0, ns.k).filter(o => (o.op === 'pop') === !!ns.rm).length % 2 ? 'queue' : 'stack';
    if (ns.rm) {
      const qids = trackIds(frames, st => st.q)[i];
      const val = k => (side === 'stack' ? opt(s.st[k], 'st' + k) : opt(s.q[k], 'q' + qids[k]));
      const right = side === 'stack' ? n - 1 : 0;
      return choose('pop', `Next is pop. Which value does the ${side} give back?`, i, val(right), [n - 1 - right, ...range(0, n - 1)].map(val));
    }
    const v = ns.st[n];
    return side === 'stack'
      ? choose('push', `Next is push ${v}. Where does it go in the stack?`, i, opt('On top'), [opt('At the bottom')])
      : choose('push', `Next is push ${v}. Where does it go in the queue?`, i, opt('At the back'), [opt('At the front')]);
  }),

  'hash-table': quiz({ put: 5, 'clash+': 2, 'clash-': 1, get: 1 }, ({ frames, i, data, f, nf, ns }) => {
    if (nf.line === 1 || nf.line === 6) {
      const key = nf.line === 6 ? data.find : data.keys[frames.slice(0, i + 1).filter(x => x.line === 1).length];
      const sum = [...key].reduce((t, c) => t + c.charCodeAt(0), 0), b = ns.hb, B = ns.B;
      return chooseAt(nf.line === 6 ? 'get' : 'put', `${nf.line === 6 ? 'Find' : 'Next'} "${key.length > 10 ? key.slice(0, 9) + '…' : key}": hash ${sum}. ${sum} % ${B} is which bucket?`, b, [(b + 1) % B, (b + B - 1) % B, (b + 3 + i % 2) % B], k => opt('Bucket ' + k, 'bi' + k));
    }
    if (f.line !== 1) return null;
    const clash = nf.line === 2;
    return {
      kind: 'clash' + (clash ? '+' : '-'), q: `What happens first in bucket ${ns.hb}?`, a: clash ? 'compare' : 'add',
      options: [opt('The key is added', null, 'add'), opt('It is compared with a key', null, 'compare')]
    };
  }),

  bst: quiz({ 'in-l': 2, 'in-r': 2, 'find-l': 3, 'find-r': 3, visit: 6 }, ({ frames, i, data, opts, s, nf, ns }) => {
    const out = s.out || [], node = k => opt(s.nodes[k].v, 'n' + k);
    if (ns.out) {
      // Level order starts at the root because it is the only node in the queue: nothing to guess.
      if (ns.out.length === out.length || (opts.then === 'level' && !out.length)) return null;
      const j = having(ns.cls, 'act'), left = range(0, s.nodes.length - 1).filter(k => !out.includes(s.nodes[k].v));
      const near = left.filter(k => [s.nodes[k].l, s.nodes[k].r].includes(j) || [s.nodes[j].l, s.nodes[j].r].includes(k));
      const name = { inorder: 'In-order', preorder: 'Pre-order', postorder: 'Post-order', level: 'Level order' }[opts.then];
      return choose('visit', `${name}: which node is visited next?`, i, node(j), [...near, ...left].map(node));
    }
    const at = having(ns.cls, 'cmp');
    if (at < 0 || nf.line === 4) return null;
    const find = !!ns.label;
    const v = find ? data.find : data.vals[frames.slice(1, i + 1).filter(x => x.line === 1 || x.line === 4).length];
    const n = s.nodes[at], left = v < n.v, side = (name, k, id) => opt(name, k < 0 ? null : 'n' + k, id);
    return {
      kind: (find ? 'find-' : 'in-') + (left ? 'l' : 'r'), a: left ? 'left' : 'right',
      q: find ? `Looking for ${v}, next stop is ${n.v}. Left or right from there?` : `Next, insert ${v}. At node ${n.v}, does it go left or right?`,
      options: [side('Left', n.l, 'left'), side('Right', n.r, 'right')]
    };
  }),

  heap: quiz({ 'up+': 2, 'up-': 2, pop: 2, down: 3, stay: 1 }, ({ frames, i, f, s, nf, ns }) => {
    const ids = trackIds(frames, st => st.a)[i], ball = (k, label) => opt(label ?? s.a[k], 'h' + ids[k]);
    if (nf.line === 5) return choose('pop', 'Next is pop. Which value comes out?', i, ball(0), [s.a.length - 1, ...range(1, s.a.length - 1)].map(k => ball(k)));
    const p = having(s.cls, 'cmp'), me = having(s.cls, 'act');
    if (p < 0) return null;
    if (f.line === 2) return yesNo('up', `Does ${s.a[me]} swap with its parent ${s.a[p]}?`, nf.line === 3);
    const l = 2 * me + 1, r = l + 1;
    if (s.a[l] === s.a[r]) return null;
    const to = nf.line === 8 ? having(ns.cls, 'act') : me;
    return {
      kind: to === me ? 'stay' : 'down', q: `Which child does ${s.a[me]} swap with?`, a: 'h' + ids[to],
      options: [ball(l, `Left child (${s.a[l]})`), ...(r < s.a.length ? [ball(r, `Right child (${s.a[r]})`)] : []), ball(me, `None: ${s.a[me]} stays`)]
    };
  }),

  'bfs-dfs': quiz({ next: 6, 'add+': 2, 'add-': 2 }, ({ i, s, nf, ns }) => {
    const node = k => opt(k, 'n' + k), wait = s.list;
    if (s.kind === 'bfs') {
      if (nf.line === 3) return choose('next', 'Which node is visited next?', i, node(wait[0]), [wait[wait.length - 1], ...wait].map(node));
      const u = current(ns), e = hotEdge(ns);
      return e ? yesNo('add', `Next edge: ${u} to ${e.slice(u.length)}. Is ${e.slice(u.length)} added to the queue?`, nf.line === 6) : null;
    }
    if (nf.line !== 3 && nf.line !== 4) return null;
    return choose('next', 'Which node is taken off the stack next?', i, node(wait[wait.length - 1]), wait.map(node));
  }),

  dijkstra: quiz({ next: 6, 'better+': 2, 'better-': 2 }, ({ i, data, s, nf, ns }) => {
    const G = data.G || App.G2, u = current(ns), node = k => opt(k, 'n' + k);
    if (nf.line === 3) {
      const wait = Object.keys(G.nodes).filter(k => s.sub[k] !== '∞' && !['done', 'act'].includes(s.ncls[k]));
      // Two nodes tied for the smallest distance: either could go first, so don't ask.
      if (wait.some(k => k !== u && +s.sub[k] === +s.sub[u])) return null;
      return choose('next', 'Which node is settled next?', i, node(u), wait.map(node));
    }
    const e = hotEdge(ns);
    if (!e) return null;
    const v = e.slice(u.length), w = G.edges.find(([a, b]) => (a === u && b === v) || (a === v && b === u))[2];
    if (s.sub[v] === '∞') return null;
    return yesNo('better', `${u} to ${v} costs ${s.sub[u]} + ${w}. ${v} has ${s.sub[v]} now. Update ${v}?`, nf.line === 7);
  }),

  'dynamic-programming': quiz({ match: 4, differ: 4 }, ({ i, s, ns }) => {
    if (!ns.cur) return null;
    const [r, c] = ns.cur, same = s.a[r - 1] === s.b[c - 1];
    if (!same && s.dp[r - 1][c] === s.dp[r][c - 1]) return null;
    const v = ns.dp[r][c], from = Math.max(0, v - (i * 7 + r) % 3);
    return {
      kind: same ? 'match' : 'differ', q: `Next cell: row '${s.a[r - 1]}', column '${s.b[c - 1]}'. Which number goes in?`, a: String(v),
      options: range(from, from + 2).map(k => opt(k))
    };
  }),

  backtracking: quiz({ 'safe+': 3, 'safe-': 3, who: 2, back: 2 }, ({ i, s, ns }) => {
    if (ns.back && !s.win) {
      const row = ns.back[0] + 1;
      return choose('back', `Row ${row} has no squares left to try. What happens next?`, i, opt(`Remove the queen in row ${row - 1}`, 'q' + (row - 1)), [opt(`Leave row ${row} empty`), opt('Stop: there is no answer')]);
    }
    if (!ns.tr || !ns.tr[0]) return null;
    const [row, col] = ns.tr;
    const hits = range(0, row - 1).filter(r => s.q[r] === col || Math.abs(s.q[r] - col) === row - r);
    if (hits.length === 1 && row > 1 && i % 2) {
      const queen = r => opt('Queen in row ' + r, 'q' + r);
      return chooseAt('who', `Row ${row}, col ${col} is not safe. Which queen attacks it?`, hits[0], range(0, row - 1), queen);
    }
    return yesNo('safe', `Next square: row ${row}, col ${col}. Is it safe?`, !ns.bad);
  })
};
