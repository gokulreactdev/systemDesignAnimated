import { App } from '../registry.js';

/*
  3D scenes for the algorithm lessons. Each takes the current frame snapshot and the
  world size and returns { items, hud }. Items carry stable keys, so when a value moves
  between steps its block glides to the new place instead of being redrawn.
*/

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Stable identities for values that move around an array between frames:
   each value is matched to the nearest equal value in the previous frame. */
const idCache = new WeakMap();
export function trackIds(frames, get, tag = 'a') {
  let byTag = idCache.get(frames);
  if (!byTag) idCache.set(frames, (byTag = {}));
  if (byTag[tag]) return byTag[tag];
  let next = 0, prevA = null, prevI = null;
  const out = frames.map(f => {
    const a = (f.s && get(f.s)) || [];
    let ids;
    if (!prevA) { // a rearranged input keeps the identities its values had before (see hands-dsa.js)
      const seed = frames.seed && frames.seed[tag];
      ids = seed && seed.length === a.length ? seed.slice() : a.map(() => next++);
      next = Math.max(next, ...ids.map(k => k + 1), 0);
    }
    else {
      const used = new Set();
      ids = a.map((v, j) => {
        let best = -1, bd = 1e9;
        for (let k = 0; k < prevA.length; k++) {
          if (used.has(k) || prevA[k] !== v) continue;
          const dd = Math.abs(k - j);
          if (dd < bd) { bd = dd; best = k; }
        }
        if (best < 0) return next++;
        used.add(best);
        return prevI[best];
      });
    }
    prevA = a; prevI = ids;
    return ids;
  });
  byTag[tag] = out;
  return out;
}

/* ---------- shared builders ---------- */

export function rowLayout(n, W, max = 1.05) {
  const gap = n > 12 ? 0.12 : 0.2;
  const size = clamp((W * 0.9 - gap * (n - 1)) / n, 0.42, max);
  const total = n * size + gap * (n - 1);
  return { size, gap, x: i => -total / 2 + size / 2 + i * (size + gap), at: x => clamp(Math.round((x + total / 2 - size / 2) / (size + gap)), 0, n - 1), total };
}

/* A row of value cubes with index numbers behind and pointer labels in front. */
function cellRow(vals, W, z, o = {}) {
  const L = rowLayout(vals.length, W, o.max);
  const s = L.size, items = [];
  vals.forEach((v, i) => {
    const c = (o.cls && o.cls[i]) || 'def';
    const hot = c === 'act' || c === 'cmp' || c === 'done';
    const dim = c === 'dim';
    items.push({
      t: 'block', k: (o.key || 'c') + (o.ids ? o.ids[i] : i), p: [L.x(i), hot && c !== 'done' ? 0.28 : 0, z],
      s: [s, dim ? s * 0.3 : s * 0.62, s * 0.86], c, label: v, onTop: true, tc: dim ? 'muted' : undefined, glow: c === 'act' || c === 'cmp',
      fs: clamp(s * 0.4, 0.18, 0.42)
    });
    if (o.idx !== false) items.push({ t: 'text', k: (o.key || 'c') + 'i' + i, p: [L.x(i), 0.01, z - s * 0.43 - 0.62], text: String(i), size: clamp(s * 0.28, 0.16, 0.24), c: 'muted', flat: true, noPop: true });
  });
  if (o.ptr) {
    const at = {};
    Object.entries(o.ptr).forEach(([i, names]) => String(names).split(' ').forEach(nm => { at[nm] = +i; }));
    const seen = {};
    Object.entries(at).forEach(([nm, i]) => {
      const j = (seen[i] = (seen[i] || 0) + 1) - 1;
      const zz = z + s * 0.43 + 0.42 + j * 0.42;
      items.push({ t: 'text', k: 'ptr-' + nm, p: [L.x(i), 0.02, zz], text: nm, size: clamp(s * 0.36, 0.22, 0.34), c: 'cmp', flat: true, rate: 7 });
    });
    Object.entries(at).forEach(([nm, i]) => items.push({ t: 'ball', k: 'ptrb-' + nm, p: [L.x(i), 0.09, z + s * 0.43 + 0.16], r: 0.07, c: 'cmp', glow: true }));
  }
  return { items, L };
}

/* Bars for the sorting lessons. */
export function barLayout(n, W, D) {
  const gap = n > 20 ? 0.08 : n > 12 ? 0.14 : 0.24;
  const bw = clamp((W * 0.92 - gap * (n - 1)) / n, 0.16, 0.95);
  const total = n * bw + gap * (n - 1);
  return { bw, x: i => -total / 2 + bw / 2 + i * (bw + gap), at: x => clamp(Math.round((x + total / 2 - bw / 2) / (bw + gap)), 0, n - 1), Hmax: Math.min(5.4, D * 0.6) };
}
function barScene(s, W, D, ids, top) {
  const a = s.a, max = top || Math.max(...a, 1), { bw, x, Hmax } = barLayout(a.length, W, D);
  const items = [];
  a.forEach((v, i) => {
    const c = (s.m && s.m[i]) || ((s.d || []).includes(i) ? 'done' : s.rg && (i < s.rg[0] || i > s.rg[1]) ? 'dim' : 'def');
    const lift = c === 'act' ? 0.9 : c === 'cmp' ? 0.45 : 0;
    items.push({
      t: 'block', k: 'b' + ids[i], p: [x(i), 0, -0.6 + lift], s: [bw, 0.2 + (Hmax * v) / max, Math.min(bw, 0.9)], c,
      glow: c === 'cmp' || c === 'act' || c === 'piv', top: bw >= 0.42 ? v : undefined, ts: clamp(bw * 0.42, 0.18, 0.32), topc: c === 'dim' ? 'muted' : 'ink'
    });
    if (s.p && s.p[i]) String(s.p[i]).split(' ').forEach((nm, j) => items.push({ t: 'text', k: 'ptr-' + nm, p: [x(i), 0.02, 0.6 + 0.4 * j + 0.9], text: nm, size: 0.32, c: 'cmp', flat: true }));
  });
  if (s.rg) {
    const x1 = x(s.rg[0]) - bw / 2 - 0.12, x2 = x(s.rg[1]) + bw / 2 + 0.12;
    items.push({ t: 'tile', k: 'range', p: [(x1 + x2) / 2, 0.006, 0.05], s: [x2 - x1, 2.3], c: 'slate', o: 0.16 });
  }
  return items;
}

/* Tree layout on the floor: root at the back and a little higher, leaves toward the viewer. */
function treeItems(nodes, root, W, D, cls, keyOf, z0, z1) {
  const items = [];
  if (root == null || root < 0) return items;
  const pos = {};
  let k = 0, maxD = 0;
  const walk = (i, d) => { if (i == null || i < 0) return; walk(nodes[i].l, d + 1); pos[i] = { r: k++, d }; maxD = Math.max(maxD, d); walk(nodes[i].r, d + 1); };
  walk(root, 0);
  const n = k, span = Math.min(W * 0.86, n * 1.25 + 1);
  const R = clamp(span / Math.max(n, 1) / 2.3, 0.26, 0.46);
  for (const i in pos) {
    const p = pos[i];
    p.x = n === 1 ? 0 : -span / 2 + (p.r * span) / (n - 1);
    p.z = z0 + (p.d * (z1 - z0)) / Math.max(maxD, 3);
    p.y = R + 0.06 + (maxD - p.d) * 0.22;
  }
  for (const i in pos) {
    const nd = nodes[i], p = pos[i], c = cls[i] || 'def';
    items.push({ t: 'ball', k: keyOf(+i), p: [p.x, p.y, p.z], r: R, c, label: nd.v, glow: c === 'act' || c === 'cmp', fs: R * 0.74 });
    for (const ch of [nd.l, nd.r]) if (ch != null && ch >= 0 && pos[ch]) {
      const hot = cls[ch] && cls[ch] !== 'def' && cls[i] && cls[i] !== 'def';
      items.push({ t: 'link', k: 'e' + keyOf(ch), from: keyOf(+i), to: keyOf(ch), ya: 0, yb: 0, trimA: R, trimB: R, c: hot ? 'done' : 'line', w: hot ? 3.2 : 2 });
    }
  }
  return items;
}

/* Where a graph node (given as fractions of the floor) stands, and back again. */
export const graphPlace = (W, D, zb = 1.6) => ({
  at: ([u, v]) => [-W / 2 + 0.9 + u * (W - 1.8), -D / 2 + 0.7 + v * (D - zb)],
  from: (x, z) => [clamp((x + W / 2 - 0.9) / (W - 1.8), 0, 1), clamp((z + D / 2 - 0.7) / (D - zb), 0, 1)]
});
function graphItems(G, W, D, o) {
  const items = [], spot = graphPlace(W, D, o.zb || 2.2);
  const X = id => spot.at(G.nodes[id])[0], Z = id => spot.at(G.nodes[id])[1];
  const R = W < 10 ? 0.34 : 0.42;
  G.edges.forEach(([a, b, w]) => {
    const k = o.ecls && (o.ecls[a + b] || o.ecls[b + a]);
    items.push({ t: 'link', k: 'e' + a + b, from: 'n' + a, to: 'n' + b, ya: 0, yb: 0, trimA: R, trimB: R, c: k === 'hot' ? 'cmp' : k === 'done' ? 'done' : 'line', w: k ? 3.4 : 2 });
    if (w != null) {
      // Sit the weight just beside its edge (on the side facing the viewer) so a coloured edge never hides it.
      const dx = X(b) - X(a), dz = Z(b) - Z(a), L = Math.hypot(dx, dz) || 1;
      let px = -dz / L, pz = dx / L;
      if (pz < 0 || (pz === 0 && px < 0)) { px = -px; pz = -pz; }
      items.push({ t: 'text', k: 'w' + a + b, p: [(X(a) + X(b)) / 2 + px * 0.24, 0.03, (Z(a) + Z(b)) / 2 + pz * 0.24], text: String(w), size: 0.3, c: k === 'hot' ? 'cmp' : 'ink', flat: true });
    }
  });
  for (const id in G.nodes) {
    const c = (o.ncls && o.ncls[id]) || 'def';
    items.push({
      t: 'ball', k: 'n' + id, p: [X(id), R + 0.06 + (c === 'act' ? 0.45 : 0), Z(id)], r: R, c, label: id, glow: c === 'act', fs: R * 0.8,
      top: o.sub && o.sub[id] != null ? o.sub[id] : undefined, ts: 0.3, topc: c === 'done' ? 'done' : 'ink', ring: c === 'win' ? 'gold' : undefined
    });
  }
  return items;
}

/* ---------- per-lesson scenes ---------- */

export const DSA3D = {
  'two-pointers'({ s, d, W }) {
    const cls = s.a.map((_, i) => (i < s.L || i > s.R || s.none) ? 'dim' : (i === s.L || i === s.R) ? (s.ok ? 'done' : 'cmp') : 'def');
    const ptr = {};
    if (!s.none) { ptr[s.L] = 'L'; ptr[s.R] = s.L === s.R ? 'L R' : 'R'; }
    const { items } = cellRow(s.a, W, -0.5, { cls, ptr });
    return { items, hud: [s.sum != null ? { text: `${s.a[s.L]} + ${s.a[s.R]} = ${s.sum}`, c: s.ok ? 'done' : 'cmp' } : '', `target ${d.t}`].filter(Boolean) };
  },

  'sliding-window'({ s: st, W, fi, frames }) {
    const cls = st.s.map((_, i) => i === st.dup ? 'cmp' : i === st.R ? 'act' : (i >= st.L && i <= st.R) ? 'win' : st.end && i >= st.bl && i <= st.br ? 'done' : i < st.L ? 'dim' : 'def');
    const ptr = {};
    if (!st.end && st.R >= 0) { ptr[st.L] = 'left'; ptr[st.R] = st.L === st.R ? 'left right' : 'right'; }
    const z = -0.4;
    const { items, L } = cellRow(st.s, W, z, { cls, ptr, ids: trackIds(frames, f => f.s)[fi] });
    if (!st.end && st.R >= 0 && st.R >= st.L) {
      const x1 = L.x(st.L) - L.size / 2 - 0.1, x2 = L.x(st.R) + L.size / 2 + 0.1;
      items.push({ t: 'tile', k: 'win', p: [(x1 + x2) / 2, 0.006, z], s: [x2 - x1, L.size * 1.25], c: 'gold', o: 0.28, glow: true });
    }
    if (st.br >= 0) {
      const x1 = L.x(st.bl) - L.size / 2, x2 = L.x(st.br) + L.size / 2, zb = z - L.size * 0.43 - 0.85;
      items.push({ t: 'tile', k: 'best', p: [(x1 + x2) / 2, 0.01, zb], s: [x2 - x1, 0.12], c: 'done' });
      items.push({ t: 'text', k: 'bestt', p: [(x1 + x2) / 2, 0.02, zb - 0.32], text: `best = ${st.best}`, size: 0.3, c: 'done', flat: true });
    }
    const m = Object.entries(st.seen).map(([k, v]) => `${k}→${v}`).join('  ');
    return { items, hud: [m ? `seen: ${m}` : 'seen: (empty)'] };
  },

  'binary-search'({ s, W }) {
    const cls = s.a.map((_, i) => i === s.found ? 'done' : i === s.mid ? 'act' : (i < s.lo || i > s.hi) ? 'dim' : 'def');
    const ptr = {};
    if (!s.gone) {
      const add2 = (i, t) => { if (i >= 0 && i < s.a.length) ptr[i] = ptr[i] ? ptr[i] + ' ' + t : t; };
      add2(s.lo, 'lo'); if (s.mid != null) add2(s.mid, 'mid'); add2(s.hi, 'hi');
    }
    const z = -0.5;
    const { items, L } = cellRow(s.a, W, z, { cls, ptr });
    if (!s.gone && s.hi >= s.lo) {
      const x1 = L.x(s.lo) - L.size / 2 - 0.1, x2 = L.x(s.hi) + L.size / 2 + 0.1;
      items.push({ t: 'tile', k: 'range', p: [(x1 + x2) / 2, 0.006, z], s: [x2 - x1, L.size * 1.3], c: 'slate', o: 0.22 });
    }
    return { items, hud: [s.gone ? 'empty range' : `range [${s.lo}, ${s.hi}]: ${Math.max(0, s.hi - s.lo + 1)} candidates`] };
  },

  sorting({ s, W, D, fi, frames, held }) {
    const ids = trackIds(frames, st => st.a)[fi];
    return { items: barScene(s, W, D, ids, held && held.max), hud: [] };
  },

  'linked-list'({ s, W }) {
    const n = s.v.length, slot = Math.min(1.75, (W * 0.94) / (n + 2)), w = Math.min(1.25, slot * 0.68), h = 0.5, dd = 0.95;
    const cx = i => slot * (i + 1.5 - (n + 2) / 2);
    const items = [];
    const noneL = cx(-1), noneR = cx(n);
    items.push({ t: 'text', k: 'noneL', p: [noneL, 0.02, 0], text: 'None', size: 0.3, c: 'muted', flat: true });
    items.push({ t: 'text', k: 'noneR', p: [noneR, 0.02, 0], text: 'None', size: 0.3, c: 'muted', flat: true });
    s.v.forEach((v, i) => {
      const k = i === s.curr ? 'act' : i === s.prev ? 'done' : i === s.nxt ? 'win' : 'def';
      items.push({ t: 'block', k: 'n' + i, p: [cx(i), k === 'act' ? 0.2 : 0, 0], s: [w, h, dd], c: k, label: v, onTop: true, glow: k === 'act', fs: Math.min(0.42, w * 0.4) });
    });
    s.nx.forEach((t, i) => {
      const flipped = !!s.fl[i];
      const to = t === -1 ? [flipped ? noneL + 0.35 : noneR - 0.4, 0.3, 0] : 'n' + t;
      items.push({
        t: 'link', k: 'e' + i + (flipped ? 'f' : ''), from: 'n' + i, to, ya: h / 2, yb: h / 2, arrow: true,
        trimA: w / 2 + 0.02, trimB: t === -1 ? 0 : w / 2 + 0.08, arc: flipped ? 1.2 : 0, c: flipped ? 'cmp' : 'def', w: flipped ? 3.4 : 2.8
      });
    });
    const at = {};
    [['head', s.head], ['prev', s.prev], ['curr', s.curr], ['nxt', s.nxt]].forEach(([nm, i]) => {
      if (i == null || i < 0) return;
      const j = (at[i] = (at[i] || 0) + 1) - 1;
      items.push({ t: 'text', k: 'lab-' + nm, p: [cx(i), 0.02, dd / 2 + 0.45 + j * 0.46], text: nm, size: 0.36, c: nm === 'curr' ? 'act' : nm === 'prev' ? 'done' : 'cmp', flat: true });
    });
    return { items, hud: [] };
  },

  'stack-queue'({ s, fi, frames }) {
    const items = [];
    const sx = -2.6, bw = 1.5, sh = 0.42, slots = Math.max(4, s.st.length), wallH = slots * (sh + 0.04) + 0.3;
    items.push({ t: 'text', k: 'sl', p: [sx, 0.02, 1.35], text: 'Stack: last in, first out', size: 0.3, c: 'ink', flat: true });
    items.push({ t: 'block', k: 'sbase', p: [sx, 0, 0], s: [bw + 0.5, 0.1, 1.3], c: 'panel', plain: true, noPop: true });
    items.push({ t: 'block', k: 'swl' + slots, p: [sx - bw / 2 - 0.18, 0.1, 0], s: [0.05, wallH, 1.2], c: 'glass', o: 0.2, plain: true, noPop: true });
    items.push({ t: 'block', k: 'swr' + slots, p: [sx + bw / 2 + 0.18, 0.1, 0], s: [0.05, wallH, 1.2], c: 'glass', o: 0.2, plain: true, noPop: true });
    s.st.forEach((v, i) => {
      const top = i === s.st.length - 1;
      const k = top && s.add ? 'act' : top && s.rm ? 'cmp' : 'def';
      const y = 0.1 + i * (sh + 0.04);
      items.push({ t: 'block', k: 'st' + i, p: [sx, y, 0], s: [bw, sh, 1.0], c: k, label: v, glow: k !== 'def', fs: 0.3 });
      if (top) items.push({ t: 'text', k: 'stop', p: [sx - bw / 2 - 0.35, y + sh / 2, 0.5], text: 'top', size: 0.28, c: 'cmp', bill: true, ax: 'right' });
    });
    const qids = trackIds(frames, st => st.q)[fi];
    const size = 0.8, gap = 0.1, n = Math.max(5, s.q.length), qx0 = -0.4, qw = n * (size + gap) + 0.1;
    items.push({ t: 'text', k: 'ql', p: [qx0 + qw / 2, 0.02, 1.35], text: 'Queue: first in, first out', size: 0.3, c: 'ink', flat: true });
    items.push({ t: 'block', k: 'qrail1-' + n, p: [qx0 + qw / 2, 0, -size / 2 - 0.12], s: [qw, 0.16, 0.06], c: 'glass', o: 0.4, plain: true, noPop: true });
    items.push({ t: 'block', k: 'qrail2-' + n, p: [qx0 + qw / 2, 0, size / 2 + 0.12], s: [qw, 0.16, 0.06], c: 'glass', o: 0.4, plain: true, noPop: true });
    s.q.forEach((v, i) => {
      const k = i === s.q.length - 1 && s.add ? 'act' : i === 0 && s.rm ? 'cmp' : 'def';
      items.push({ t: 'block', k: 'q' + qids[i], front: i === 0, p: [qx0 + 0.05 + size / 2 + i * (size + gap), 0, 0], s: [size, size * 0.7, size], c: k, label: v, onTop: true, glow: k !== 'def', fs: 0.32 });
    });
    if (s.q.length) {
      items.push({ t: 'text', k: 'qfront', p: [qx0 + 0.05 + size / 2, 0.02, size / 2 + 0.5], text: 'front', size: 0.26, c: 'cmp', flat: true });
      if (s.q.length > 1) items.push({ t: 'text', k: 'qback', p: [qx0 + 0.05 + size / 2 + (s.q.length - 1) * (size + gap), 0.02, size / 2 + 0.5], text: 'back', size: 0.26, c: 'cmp', flat: true });
    }
    const hud = [];
    if (s.out) hud.push({ text: `pop() → ${s.out[0]}`, c: 'cmp' }, { text: `dequeue() → ${s.out[1]}`, c: 'cmp' });
    if (s.empty) hud.push({ text: 'pop on empty: error', c: 'cmp' });
    return { items, hud };
  },

  'hash-table'({ s }) {
    const items = [];
    const rowH = 0.78, bh = 0.4, bd = rowH * 0.74, top = -(s.B * rowH) / 2;
    const iw = 0.7, ix = 0, maxLen = Math.max(3, ...s.b.map(c => c.length)), ew = 1.15, step = ew + 0.42;
    const x1 = ix + iw / 2 + 0.45 + maxLen * step;
    s.b.forEach((chain, i) => {
      const z = top + i * rowH + rowH / 2;
      if (s.hb === i) items.push({ t: 'tile', k: 'hb', p: [(ix - iw / 2 - 0.15 + x1) / 2, 0.006, z], s: [x1 - ix + iw / 2 + 0.15, rowH * 0.94], c: 'gold', o: 0.18, glow: true });
      items.push({ t: 'block', k: 'bi' + i, p: [ix, 0, z], s: [iw, bh, bd], c: s.hb === i ? 'act' : 'panel', label: i, onTop: true, fs: 0.28, glow: s.hb === i, noPop: true });
      let prevK = 'bi' + i;
      chain.forEach((k, j) => {
        const c = s.hk && s.hk[0] === i && s.hk[1] === j ? s.hk[2] : 'def';
        const key = 'k-' + k;
        items.push({ t: 'block', k: key, p: [ix + iw / 2 + 0.45 + ew / 2 + j * step, c === 'def' ? 0 : 0.16, z], s: [ew, bh, bd], c, label: k, onTop: true, glow: c !== 'def', fs: 0.28 });
        items.push({ t: 'link', k: 'l-' + k, from: prevK, to: key, ya: bh / 2, yb: bh / 2, arrow: true, trimA: (j ? ew : iw) / 2, trimB: ew / 2 + 0.05, c: 'def', w: 2.4 });
        prevK = key;
      });
    });
    return { items, hud: [s.calc || '', `load factor ${s.n}/${s.B} = ${(s.n / s.B).toFixed(2)}`].filter(Boolean) };
  },

  bst({ s, W, D }) {
    const items = treeItems(s.nodes, s.root, W, D, s.cls, i => 'n' + i, -D / 2 + 0.9, D / 2 - 0.9);
    const hud = [];
    if (s.label) hud.push(s.label);
    if (s.q) hud.push('Queue: ' + (s.q.join(', ') || 'empty'));
    if (s.out) hud.push({ text: 'Output: ' + (s.out.join(', ') || '…'), c: 'done' });
    if (s.root == null || s.root < 0) items.push({ t: 'text', k: 'empty', p: [0, 0.02, 0], text: 'Empty tree', size: 0.4, c: 'muted', flat: true });
    return { items, hud };
  },

  heap({ s, W, D, fi, frames }) {
    const ids = trackIds(frames, st => st.a)[fi];
    const nodes = s.a.map((v, i) => ({ v, l: 2 * i + 1 < s.a.length ? 2 * i + 1 : -1, r: 2 * i + 2 < s.a.length ? 2 * i + 2 : -1 }));
    const items = treeItems(nodes, s.a.length ? 0 : -1, W, D, s.cls, i => 'h' + ids[i], -D / 2 + 0.7, D * 0.12);
    const zr = D / 2 - 1.3;
    const { items: row } = cellRow(s.a.length ? s.a : [], W, zr, { cls: s.a.map((_, i) => s.cls[i] || 'def'), max: 0.8, ids, key: 'c' });
    items.push(...row);
    items.push({ t: 'text', k: 'arrl', p: [-W / 2 + 0.3, 0.02, zr - 0.85], text: 'Array', size: 0.28, c: 'muted', flat: true, ax: 'left' });
    return { items, hud: s.out.length ? [{ text: 'Popped: ' + s.out.join(', '), c: 'done' }] : [] };
  },

  'bfs-dfs'({ s, W, D }) {
    const items = graphItems(App.G1, W, D, { ncls: s.ncls, ecls: s.ecls, zb: 1.6 });
    return { items, hud: [(s.kind === 'bfs' ? 'Queue (front → back): ' : 'Stack (bottom → top): ') + (s.list.join(' ') || 'empty'), { text: 'Visited: ' + (s.order.join(' → ') || '…'), c: 'done' }] };
  },

  dijkstra({ s, d, W, D }) {
    const items = graphItems(d.G || App.G2, W, D, { ncls: s.ncls, ecls: s.ecls, sub: s.sub, zb: 1.6 });
    return { items, hud: ['Priority queue: ' + (s.pq.join(' ') || 'empty')] };
  },

  'dynamic-programming'({ s, W, D }) {
    const m = s.a.length, n = s.b.length;
    const size = Math.min(0.95, (W - 1.2) / (n + 2), (D - 0.6) / (m + 2));
    const x0 = -(size * (n + 2)) / 2, z0 = -(size * (m + 2)) / 2;
    const has = (arr, i, j) => arr && arr.some(p => p[0] === i && p[1] === j);
    const items = [];
    s.b.forEach((ch, j) => items.push({ t: 'text', k: 'hb' + j, p: [x0 + size * (j + 2.5), 0.02, z0 + size * 0.5], text: ch, size: size * 0.5, c: 'ink', flat: true, noPop: true }));
    s.a.forEach((ch, i) => items.push({ t: 'text', k: 'ha' + i, p: [x0 + size * 0.5, 0.02, z0 + size * (i + 2.5)], text: ch, size: size * 0.5, c: 'ink', flat: true, noPop: true }));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
      const v = s.dp[i][j];
      let c = v == null ? 'dim' : 'def';
      if (has(s.path, i, j)) c = 'done';
      if (has(s.dep, i, j)) c = 'cmp';
      if (s.cur && s.cur[0] === i && s.cur[1] === j) c = 'act';
      items.push({
        t: 'block', k: `d${i}-${j}`, p: [x0 + size * (j + 1.5), 0, z0 + size * (i + 1.5)], s: [size * 0.9, v == null ? 0.05 : 0.12 + v * size * 0.42, size * 0.9], c,
        face: v == null ? undefined : v, ffs: size * 0.42, glow: c === 'act' || c === 'cmp', plain: v == null, noPop: true
      });
    }
    return { items, hud: s.res != null ? [{ text: `Found so far: "${s.res}"`, c: 'done' }] : [] };
  },

  backtracking({ s, W, D }) {
    const n = s.n, size = Math.min(1.05, (W - 1) / n, (D - 0.8) / n);
    const x0 = -(size * n) / 2, z0 = -(size * n) / 2 - 0.1;
    const X = c => x0 + size * (c + 0.5), Z = r => z0 + size * (r + 0.5);
    const items = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const back = s.back && s.back[0] === r && s.back[1] === c;
      const tr = s.tr && s.tr[0] === r && s.tr[1] === c;
      items.push({ t: 'block', k: `sq${r}-${c}`, p: [X(c), 0, Z(r)], s: [size * 0.98, 0.12, size * 0.98], c: back ? 'red' : tr ? 'gold' : (r + c) % 2 ? 'panel' : 'nodeHi', plain: true, noPop: true, glow: back || tr });
    }
    s.q.forEach((c, r) => {
      if (c < 0 || (s.tr && s.tr[0] === r)) return;
      items.push({ t: 'piece', k: 'q' + r, p: [X(c), 0.12, Z(r)], size: size * 0.62, c: s.bad && s.bad[0] === r ? 'cmp' : 'done', glow: s.bad && s.bad[0] === r });
    });
    if (s.tr) items.push({ t: 'piece', k: 'q' + s.tr[0], p: [X(s.tr[1]), s.bad ? 0.12 : 0.4, Z(s.tr[0])], size: size * 0.62, c: s.bad ? 'dim' : 'act', glow: !s.bad });
    if (s.bad) items.push({ t: 'link', k: 'atk', from: [X(s.bad[1]), 0.5, Z(s.bad[0])], to: [X(s.tr[1]), 0.5, Z(s.tr[0])], c: 'cmp', dashed: true, w: 3 });
    return { items, hud: [{ text: `Solutions found: ${s.sols}`, c: s.sols ? 'done' : '' }] };
  }
};
