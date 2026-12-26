import { App } from '../registry.js';
/* Moving Parts: data structures & algorithms lessons. Each frame-based lesson
   turns its input into a list of snapshots ({s, msg, line}) that the player steps through. */
(() => {
  'use strict';
  const { add, esc } = App;

  /* ---------- helpers ---------- */
  const rec = () => { const fr = []; return { fr, p(s, msg, line) { fr.push({ s: JSON.parse(JSON.stringify(s)), msg, line }); } }; };
  const ints = (str, o = {}) => {
    const { max = 16, min = 1, lo = 1, hi = 999 } = o;
    const a = String(str).split(/[\s,]+/).filter(Boolean).map(Number);
    if (a.some(x => !Number.isFinite(x))) throw new Error('Enter whole numbers separated by spaces or commas.');
    if (a.length < min) throw new Error(`Enter at least ${min} number${min > 1 ? 's' : ''}.`);
    if (a.length > max) throw new Error(`Use at most ${max} numbers so the animation stays readable.`);
    if (a.some(x => x < lo || x > hi)) throw new Error(`Keep numbers between ${lo} and ${hi}.`);
    return a.map(Math.round);
  };
  const rand = (n, lo, hi) => Array.from({ length: n }, () => lo + Math.floor(Math.random() * (hi - lo + 1)));
  const randUniq = (n, lo, hi) => { const s = new Set(); while (s.size < n) s.add(lo + Math.floor(Math.random() * (hi - lo + 1))); return [...s]; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const L = { cmp: ['var(--red)', 'Comparing'], act: ['var(--gold)', 'Moving / current'], done: ['var(--slate)', 'Done / in place'], def: ['var(--bar)', 'Waiting'], piv: ['var(--ink)', 'Pivot'], win: ['var(--panel)', 'In window / on path'] };
  const legend = (...k) => k.map(x => L[x]);
  const FILLED = new Set(['cmp', 'act', 'done', 'piv']);
  const DEFS = '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ah" d="M0 0L10 5L0 10z"/></marker><marker id="ahr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ahr" d="M0 0L10 5L0 10z"/></marker></defs>';
  const T = (x, y, s, cls = '', anchor = 'middle', style = '') => `<text class="${cls}" x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" text-anchor="${anchor}"${style ? ` style="${style}"` : ''}>${esc(s)}</text>`;

  function bars(s, W, H) {
    const a = s.a, n = a.length, max = Math.max(...a, 1);
    const padX = 14, top = 28, bottom = 40;
    const gap = n > 24 ? 2 : n > 14 ? 4 : 8;
    const bw = (W - 2 * padX - gap * (n - 1)) / n;
    let out = '';
    a.forEach((v, i) => {
      const h = Math.max(3, (H - top - bottom) * v / max);
      const x = padX + i * (bw + gap), y = H - bottom - h;
      const c = (s.m && s.m[i]) || ((s.d || []).includes(i) ? 'done' : (s.rg && (i < s.rg[0] || i > s.rg[1]) ? 'dim' : 'def'));
      out += `<rect class="f-${c}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(4, bw / 4).toFixed(1)}"/>`;
      if (bw >= 20) out += T(x + bw / 2, y - 7, v, c === 'dim' ? 'mut' : '');
      if (s.p && s.p[i]) out += T(x + bw / 2, H - 6, s.p[i], 'ptr');
    });
    if (s.rg) {
      const x1 = padX + s.rg[0] * (bw + gap), x2 = padX + s.rg[1] * (bw + gap) + bw;
      out += `<path class="lnk-r" d="M${x1.toFixed(1)} ${H - bottom + 5}v7H${x2.toFixed(1)}v-7"/>`;
    }
    return out;
  }

  function cells(vals, W, y, o = {}) {
    const n = vals.length, gap = n > 12 ? 4 : 8;
    const size = Math.max(20, Math.min(o.max || 56, (W - 28 - gap * (n - 1)) / n));
    const total = n * size + gap * (n - 1), x0 = (W - total) / 2;
    const cx = i => x0 + i * (size + gap) + size / 2;
    let out = '';
    vals.forEach((v, i) => {
      const c = (o.cls && o.cls[i]) || 'def', x = x0 + i * (size + gap);
      out += `<rect class="cl cl-${c}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="6"/>`;
      out += T(cx(i), y + size / 2 + 5, v, FILLED.has(c) ? 'on' : c === 'dim' ? 'mut' : '', 'middle', `font-size:${Math.max(13, Math.min(18, size * .4)).toFixed(0)}px;font-weight:600`);
      if (o.idx !== false) out += T(cx(i), y - 8, i, 'mut');
      const p = o.ptr && o.ptr[i];
      if (p) out += `<path class="arrow" d="M${cx(i).toFixed(1)} ${(y + size + 26).toFixed(1)}v-14" marker-end="url(#ahr)"/>` + T(cx(i), y + size + 44, p, 'ptr');
    });
    return { svg: out, size, cx, x0, gap };
  }

  function treePos(nodes, root, W, top, h) {
    const pos = {};
    let k = 0, maxD = 0;
    const walk = (i, d) => { if (i == null || i < 0) return; walk(nodes[i].l, d + 1); pos[i] = { r: k++, d }; if (d > maxD) maxD = d; walk(nodes[i].r, d + 1); };
    walk(root, 0);
    const n = k, R = Math.max(15, Math.min(22, (W - 24) / Math.max(n, 1) / 2.2));
    const span = W - 24 - 2 * R;
    Object.values(pos).forEach(p => {
      p.x = 12 + R + (n === 1 ? span / 2 : p.r * span / (n - 1));
      p.y = top + R + p.d * (h - 2 * R) / Math.max(maxD, 3);
    });
    return { pos, R };
  }
  function drawTree(nodes, root, W, top, h, cls = {}) {
    if (root == null || root < 0) return T(W / 2, top + 40, 'Empty tree', 'mut');
    const { pos, R } = treePos(nodes, root, W, top, h);
    let e = '', c = '';
    for (const i in pos) {
      const n = nodes[i], p = pos[i];
      for (const ch of [n.l, n.r]) if (ch != null && ch >= 0 && pos[ch]) {
        const q = pos[ch], hot = cls[ch] && cls[ch] !== 'def' && cls[i] && cls[i] !== 'def';
        e += `<line class="${hot ? 'ln-hot' : 'ln'}" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>`;
      }
      const k = cls[i] || 'def';
      c += `<circle class="cl cl-${k}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${R.toFixed(1)}"/>` + T(p.x, p.y + 5, n.v, FILLED.has(k) ? 'on' : '', 'middle', 'font-weight:600');
    }
    return e + c;
  }

  function drawGraph(G, W, h, o = {}) {
    const P = id => ({ x: 30 + G.nodes[id][0] * (W - 60), y: 30 + G.nodes[id][1] * (h - 64) });
    const R = W < 480 ? 17 : 21;
    let e = '', lab = '', c = '';
    G.edges.forEach(([a, b, w]) => {
      const A = P(a), B = P(b), k = o.ecls && (o.ecls[a + b] || o.ecls[b + a]);
      e += `<line class="${k ? 'ln-' + k : 'ln'}" x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${B.x.toFixed(1)}" y2="${B.y.toFixed(1)}"/>`;
      if (w != null) lab += T((A.x + B.x) / 2, (A.y + B.y) / 2 + 5, w, 'halo big');
    });
    for (const id in G.nodes) {
      const p = P(id), k = (o.ncls && o.ncls[id]) || 'def';
      c += `<circle class="cl cl-${k}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${R}"/>` + T(p.x, p.y + 5, id, FILLED.has(k) ? 'on' : '', 'middle', 'font-size:15px;font-weight:600');
      if (o.sub && o.sub[id] != null) c += T(p.x, p.y + R + 17, o.sub[id], 'halo', 'middle', 'font-weight:600');
    }
    return e + lab + c;
  }

  /* =====================================================================
     1. Big-O
     ===================================================================== */
  const CLS = [
    { n: 'O(1)', col: 'var(--slate)', f: () => 1, lg: () => 0, ex: 'Read a[i], push to a stack' },
    { n: 'O(log n)', col: 'var(--c4)', f: n => Math.log2(Math.max(n, 1)), lg: n => Math.log10(Math.max(1, Math.log2(n))), ex: 'Binary search, balanced tree lookup' },
    { n: 'O(n)', col: 'var(--gold)', f: n => n, lg: n => Math.log10(n), ex: 'One pass over the data' },
    { n: 'O(n log n)', col: 'var(--c3)', f: n => n * Math.log2(Math.max(n, 1)), lg: n => Math.log10(n * Math.max(1, Math.log2(n))), ex: 'Merge sort, heap sort' },
    { n: 'O(n²)', col: 'var(--red)', f: n => n * n, lg: n => 2 * Math.log10(n), ex: 'Compare every pair' },
    { n: 'O(2ⁿ)', col: 'var(--ink)', f: n => 2 ** n, lg: n => n * Math.log10(2), ex: 'Try every subset' }
  ];
  function fmtOps(lg) {
    if (lg < 15) return Math.round(10 ** lg).toLocaleString('en-US');
    return '10^' + Math.floor(lg).toLocaleString('en-US');
  }
  function fmtTime(lg) { // lg = log10(seconds)
    if (lg > 17.64) return 'longer than the age of the universe';
    const s = 10 ** lg;
    if (s < 1e-6) return 'under a microsecond';
    if (s < 1e-3) return (s * 1e6).toFixed(0) + ' µs';
    if (s < 1) return (s * 1e3).toFixed(0) + ' ms';
    if (s < 60) return s.toFixed(1) + ' s';
    if (s < 3600) return (s / 60).toFixed(1) + ' min';
    if (s < 86400) return (s / 3600).toFixed(1) + ' hours';
    if (s < 3.15e7) return (s / 86400).toFixed(1) + ' days';
    return Math.round(s / 3.15e7).toLocaleString('en-US') + ' years';
  }
  add({
    id: 'big-o', track: 'dsa', title: 'Big-O and complexity', tags: 'time space asymptotic analysis',
    blurb: 'How running time grows with input size, and why that decides which solution passes.',
    viz: {
      kind: 'custom',
      mount(host) {
        host.innerHTML = `<div class="viz">
          <div class="stagecol"><div class="fig mat" style="min-height:360px;border-radius:16px"><svg role="img" aria-label="Growth curves of common complexity classes"></svg></div>
          <p class="cap">Curves show steps for the first 32 inputs. Drag n to see what happens at real sizes.</p>
          <div class="ctrls"><div class="inputs"><label class="rng" style="flex:1 1 260px"><span>Input size n <output id="bigoN"></output></span><input id="bigoR" type="range" min="0" max="60" step="1" value="12" aria-label="Input size n"></label></div></div></div>
          <div class="side-panel"><h3>Steps for this n, at 100 million steps a second</h3><div class="bigo-rows"></div></div></div>`;
        const svg = host.querySelector('svg'), fig = host.querySelector('.fig'), r = host.querySelector('#bigoR'), out = host.querySelector('#bigoN'), rows = host.querySelector('.bigo-rows');
        const nOf = () => Math.max(1, Math.round(10 ** (r.value / 10)));
        function draw() {
          const W = fig.clientWidth, H = fig.clientHeight, n = nOf();
          if (!W) return;
          const ml = 44, mr = W < 520 ? 70 : 92, mt = 26, mb = 34, XM = 32, YM = 256;
          const X = x => ml + (x - 1) / (XM - 1) * (W - ml - mr), Y = y => H - mb - y / YM * (H - mt - mb);
          let g = '';
          for (let y = 0; y <= YM; y += 64) g += `<line class="grid-l" x1="${ml}" x2="${W - mr}" y1="${Y(y)}" y2="${Y(y)}"/>` + T(ml - 8, Y(y) + 4, y, 'mut', 'end');
          for (let x = 1; x <= XM; x += (W < 520 ? 10 : 5)) g += T(X(x), H - mb + 18, x, 'mut');
          g += T(W - mr, H - 4, 'input size n', 'mut', 'end');
          const labels = [];
          CLS.forEach(c => {
            const pts = [];
            let exit = null;
            for (let x = 1; x <= XM; x += 0.25) {
              const y = c.f(x);
              if (y > YM) { exit = x; pts.push(`${X(x).toFixed(1)},${Y(YM).toFixed(1)}`); break; }
              pts.push(`${X(x).toFixed(1)},${Y(y).toFixed(1)}`);
            }
            g += `<polyline class="curve" style="stroke:${c.col}" points="${pts.join(' ')}"/>`;
            if (exit) labels.push({ x: X(exit), y: mt - 8, t: c.n, top: true });
            else labels.push({ x: W - mr + 6, y: Y(c.f(XM)) + 4, t: c.n });
          });
          const side = labels.filter(l => !l.top).sort((a, b) => b.y - a.y);
          for (let i = 1; i < side.length; i++) if (side[i - 1].y - side[i].y < 16) side[i].y = side[i - 1].y - 16;
          labels.forEach(l => (g += T(l.x, l.y, l.t, 'halo', l.top ? 'middle' : 'start', 'font-weight:600')));
          if (n <= XM) {
            g += `<line class="axis" x1="${X(n)}" x2="${X(n)}" y1="${mt}" y2="${H - mb}" style="stroke-dasharray:4 4"/>`;
            CLS.forEach(c => { const y = c.f(n); if (y <= YM) g += `<circle cx="${X(n)}" cy="${Y(y)}" r="5" style="fill:${c.col}"/>`; });
          }
          g += `<line class="axis" x1="${ml}" x2="${ml}" y1="${mt}" y2="${H - mb}"/><line class="axis" x1="${ml}" x2="${W - mr}" y1="${H - mb}" y2="${H - mb}"/>`;
          svg.innerHTML = g;
          out.textContent = n.toLocaleString('en-US');
          rows.innerHTML = CLS.map(c => {
            const lg = c.lg(n), w = Math.min(100, Math.max(1.5, lg / 18 * 100));
            return `<div class="meter"><b style="color:${c.col === 'var(--ink)' ? 'var(--ink)' : c.col}">${c.n}</b><div class="tr"><i style="width:${w}%;background:${c.col}"></i></div></div><small>${fmtOps(lg)} steps, ${fmtTime(lg - 8)}</small>`;
          }).join('');
        }
        r.addEventListener('input', draw);
        const ro = new ResizeObserver(draw);
        ro.observe(fig);
        return () => ro.disconnect();
      }
    },
    body: `<h2>Counting steps, not seconds</h2>
      <p>Big-O describes how the number of basic steps grows as the input grows. It ignores constants and small terms because, at scale, the shape of the curve wins: an O(n log n) sort beats an O(n²) sort on a computer a thousand times faster once n passes about 20,000.</p>
      <h3>Reading a complexity</h3>
      <ul><li><b>Drop constants:</b> 3n + 20 is O(n).</li><li><b>Keep the biggest term:</b> n² + n log n is O(n²).</li><li><b>Different inputs get different letters:</b> looping over two arrays of sizes a and b is O(a + b), nesting them is O(a · b).</li><li><b>Halving each step gives log n:</b> binary search, balanced trees and heaps.</li></ul>
      <h3>Best, average, worst</h3>
      <p>Quick sort is O(n log n) on average but O(n²) when every pivot is the smallest item. Interviewers usually want the worst case, plus the average when the two differ. <b>Amortized</b> cost spreads rare expensive steps over many cheap ones: appending to a dynamic array is O(1) amortized even though an occasional resize copies everything.</p>
      <h3>Space counts too</h3>
      <p>Extra memory is measured the same way. Recursion uses stack space: a recursive DFS on a path of n nodes needs O(n) stack.</p>
      <p class="key">Rule of thumb for interviews: about 10⁸ simple steps run in a second. With n = 10⁵, O(n²) is 10¹⁰ steps and will time out; O(n log n) is about 1.7 million and is instant.</p>`,
    table: { title: 'What input size each class can handle in about a second', head: ['Complexity', 'Max n'], rows: [['O(n!)', '≈ 10'], ['O(2ⁿ)', '≈ 25'], ['O(n³)', '≈ 500'], ['O(n²)', '≈ 10⁴'], ['O(n log n)', '≈ 10⁶'], ['O(n)', '≈ 10⁸'], ['O(log n), O(1)', 'any']] },
    practice: { items: ['Find the complexity of two nested loops where the inner loop runs i times', 'Contains Duplicate: do it in O(n²), then O(n log n), then O(n)', 'Explain why pushing onto a JavaScript array (or appending to a Python list) is O(1) amortized', 'Analyse the recursive Fibonacci function, then the memoized one'] },
    code: {
      title: 'One function per class', src: `
def constant(a):            # O(1)
    return a[0]

def logarithmic(n):         # O(log n): halve until nothing is left
    steps = 0
    while n > 1:
        n //= 2
        steps += 1
    return steps

def linear(a):              # O(n)
    return sum(a)

def linearithmic(a):        # O(n log n)
    return sorted(a)

def quadratic(a):           # O(n^2): every pair
    return [(x, y) for x in a for y in a]

def exponential(a):         # O(2^n): every subset
    if not a:
        return [[]]
    rest = exponential(a[1:])
    return rest + [[a[0]] + s for s in rest]` }
  });

  /* =====================================================================
     2. Two pointers
     ===================================================================== */
  add({
    id: 'two-pointers', track: 'dsa', title: 'Arrays and two pointers', tags: 'array two sum sorted pair',
    blurb: 'Walk two indices toward each other to find a pair in a sorted array in one pass.',
    viz: {
      kind: 'frames', height: 300, alt: 'Two pointers moving inward over a sorted array',
      fields: [{ id: 'arr', label: 'Sorted array', value: '1 3 4 6 8 11 14 17', w: 16 }, { id: 't', label: 'Target sum', value: '19', w: 5 }],
      random: () => { const a = randUniq(9, 1, 40).sort((x, y) => x - y); const i = Math.floor(Math.random() * 4), j = 5 + Math.floor(Math.random() * 4); return { arr: a.join(' '), t: String(a[i] + a[j]) }; },
      parse(v) { const a = ints(v.arr, { min: 2, max: 14 }).sort((x, y) => x - y); const t = ints(v.t, { max: 1, hi: 2000 })[0]; return { a, t }; },
      pseudo: ['L, R = 0, len(a) - 1', 'while L < R:', '    s = a[L] + a[R]', '    if s == target: return L, R', '    if s < target: L += 1   # need bigger', '    else: R -= 1            # need smaller', 'return None'],
      legend: legend('cmp', 'done', 'def'),
      frames({ a, t }) {
        const r = rec();
        let Lp = 0, R = a.length - 1;
        const S = x => ({ a, L: Lp, R, ...x });
        r.p(S({}), `Target ${t}. Start L at the smallest item and R at the largest.`, 0);
        while (Lp < R) {
          const s = a[Lp] + a[R];
          r.p(S({ sum: s }), `a[L] + a[R] = ${a[Lp]} + ${a[R]} = ${s}.`, 2);
          if (s === t) { r.p(S({ sum: s, ok: 1 }), `${s} is the target. Answer: indices ${Lp} and ${R}.`, 3); return r.fr; }
          if (s < t) { r.p(S({ sum: s }), `${s} < ${t}. a[L] is too small even with the largest partner, so drop it: move L right.`, 4); Lp++; }
          else { r.p(S({ sum: s }), `${s} > ${t}. a[R] is too big even with the smallest partner, so drop it: move R left.`, 5); R--; }
        }
        r.p(S({ none: 1 }), `L and R met. No pair adds up to ${t}.`, 6);
        return r.fr;
      },
      draw(s, W, H, d) {
        const cls = s.a.map((_, i) => (i < s.L || i > s.R || s.none) ? 'dim' : (i === s.L || i === s.R) ? (s.ok ? 'done' : 'cmp') : 'def');
        const ptr = {};
        if (!s.none) { ptr[s.L] = 'L'; ptr[s.R] = s.L === s.R ? 'L R' : 'R'; }
        const c = cells(s.a, W, H / 2 - 34, { cls, ptr });
        return DEFS + c.svg + T(W / 2, 30, s.sum != null ? `${s.a[s.L]} + ${s.a[s.R]} = ${s.sum}   (target ${d.t})` : `target ${d.t}`, 'big');
      }
    },
    body: `<h2>Why it works</h2>
      <p>In a sorted array, the smallest item sits at the left and the largest at the right. If their sum is too small, the left item can never be part of the answer: pairing it with anything else only makes the sum smaller. So you can throw it away and move L. The same logic discards the right item when the sum is too big. Each step removes one candidate, so the whole search is one pass.</p>
      <h3>The pattern, more generally</h3>
      <ul><li><b>Opposite ends, moving inward:</b> pair sums, palindromes, container with most water, 3Sum (fix one item, two-pointer the rest).</li><li><b>Same direction, fast and slow:</b> remove duplicates in place, partition arrays, detect a cycle in a linked list.</li><li><b>Two arrays:</b> merge two sorted lists, find their intersection.</li></ul>
      <p class="key">Spot it when the input is sorted (or can be sorted cheaply) and a brute force would check every pair. Two pointers turns O(n²) into O(n).</p>
      <h3>Arrays in memory</h3>
      <p>An array stores items next to each other, so reading a[i] is one address calculation: O(1). Inserting in the middle shifts everything after it: O(n). Dynamic arrays (Python lists, Java ArrayList) grow by a constant factor when full, Java's by half, which keeps appends O(1) amortized.</p>`,
    table: { title: 'Array operations', head: ['Operation', 'Time'], rows: [['Read or write a[i]', 'O(1)'], ['Append (dynamic array)', 'O(1) amortized'], ['Insert or delete in the middle', 'O(n)'], ['Search unsorted', 'O(n)'], ['Search sorted (binary search)', 'O(log n)'], ['Two-pointer pair search', 'O(n)']] },
    practice: { items: ['Two Sum II (input array is sorted)', 'Valid Palindrome', 'Container With Most Water', '3Sum', 'Remove Duplicates from Sorted Array', 'Trapping Rain Water'] },
    code: {
      title: 'Pair with target sum', src: `
def pair_with_sum(a, target):
    """a is sorted. Returns indices (L, R) or None. O(n) time, O(1) space."""
    L, R = 0, len(a) - 1
    while L < R:
        s = a[L] + a[R]
        if s == target:
            return L, R
        if s < target:
            L += 1      # a[L] is too small for any partner
        else:
            R -= 1      # a[R] is too big for any partner
    return None

print(pair_with_sum([1, 3, 4, 6, 8, 11, 14, 17], 19))   # (4, 5)` }
  });

  /* =====================================================================
     3. Sliding window
     ===================================================================== */
  add({
    id: 'sliding-window', track: 'dsa', title: 'Sliding window', tags: 'substring subarray window hashmap',
    blurb: 'Grow and shrink a window over a string to find the longest stretch without repeats.',
    viz: {
      kind: 'frames', height: 320, alt: 'A window sliding across the letters of a string',
      fields: [{ id: 's', label: 'String', value: 'abcabcbb', w: 14 }],
      random: () => ({ s: Array.from({ length: 10 + Math.floor(Math.random() * 4) }, () => pick('abcdef'.split(''))).join('') }),
      parse(v) { const s = String(v.s).trim(); if (!s) throw new Error('Type a string.'); if (s.length > 16) throw new Error('Use at most 16 characters.'); return { s: [...s] }; },
      pseudo: ['seen = {}; left = 0; best = 0', 'for right, ch in enumerate(s):', '    if ch in seen and seen[ch] >= left:', '        left = seen[ch] + 1   # jump past repeat', '    seen[ch] = right', '    best = max(best, right - left + 1)', 'return best'],
      legend: [['var(--gold)', 'New character'], ['var(--panel)', 'Current window'], ['var(--red)', 'Repeat'], ['var(--slate)', 'Best window']],
      frames({ s }) {
        const r = rec();
        const seen = {};
        let Lp = 0, best = 0, bl = 0, br = -1;
        const S = (R, x) => ({ s, L: Lp, R, seen, bl, br, best, ...x });
        r.p(S(-1), 'Start with an empty window. left = 0, best = 0.', 0);
        for (let R = 0; R < s.length; R++) {
          const ch = s[R];
          r.p(S(R), `Extend the window: read '${ch}' at index ${R}.`, 1);
          if (ch in seen && seen[ch] >= Lp) {
            const was = seen[ch];
            r.p(S(R, { dup: was }), `'${ch}' already appears in the window at index ${was}.`, 2);
            Lp = was + 1;
            r.p(S(R), `Shrink: move left past it, to ${Lp}. Everything before is no longer in the window.`, 3);
          }
          seen[ch] = R;
          const len = R - Lp + 1, word = s.slice(Lp, R + 1).join('');
          if (len > best) { best = len; bl = Lp; br = R; r.p(S(R), `Window "${word}" has length ${len}: new best.`, 5); }
          else r.p(S(R), `Window "${word}" has length ${len}. Best stays ${best}.`, 5);
        }
        r.p(S(-1, { end: 1 }), `Done in one pass. Longest run without repeats: "${s.slice(bl, br + 1).join('')}", length ${best}.`, 6);
        return r.fr;
      },
      draw(st, W, H) {
        const cls = st.s.map((_, i) => i === st.dup ? 'cmp' : i === st.R ? 'act' : (i >= st.L && i <= st.R) ? 'win' : st.end && i >= st.bl && i <= st.br ? 'done' : i < st.L ? 'dim' : 'def');
        const ptr = {};
        if (!st.end && st.R >= 0) { ptr[st.L] = 'left'; ptr[st.R] = st.L === st.R ? 'left right' : 'right'; }
        const y = H / 2 - 40;
        const c = cells(st.s, W, y, { cls, ptr });
        let out = DEFS + c.svg;
        if (st.br >= 0) {
          const x1 = c.cx(st.bl) - c.size / 2, x2 = c.cx(st.br) + c.size / 2, yb = y - 26;
          out += `<path class="ln-done" d="M${x1} ${yb + 6}v-6H${x2}v6"/>` + T((x1 + x2) / 2, yb - 8, `best = ${st.best}`, 'halo', 'middle', 'font-weight:600;fill:var(--slate)');
        }
        const m = Object.entries(st.seen).map(([k, v]) => `${k}→${v}`).join('   ');
        out += T(W / 2, H - 18, m ? `seen: ${m}` : 'seen: (empty)', 'mut');
        return out;
      }
    },
    body: `<h2>Keep a window, never restart</h2>
      <p>The brute force checks every substring: O(n²) of them, each costing up to O(n) to verify. A sliding window keeps the current candidate between two indices and only ever moves them forward. The right edge adds one character per step; the left edge jumps forward when the window breaks a rule. Each index moves at most n times, so the whole scan is O(n).</p>
      <h3>Two flavours</h3>
      <ul><li><b>Fixed size k:</b> add the new item, remove the one that fell out. Max sum of k consecutive items, moving averages.</li><li><b>Variable size:</b> expand until the window is invalid, shrink until it is valid again. Longest substring without repeats, smallest subarray with sum ≥ target, minimum window substring.</li></ul>
      <p class="key">Here the dictionary remembers the last index of each character, so the left edge can jump straight past a repeat instead of creeping one step at a time.</p>
      <h3>Signals in a question</h3>
      <p>"Contiguous", "substring", "subarray", "longest / shortest / at most k" are strong hints. If all numbers are non-negative, a window works for sum targets; with negatives, reach for prefix sums and a hash map instead.</p>`,
    table: { title: 'Cost', head: ['Approach', 'Time', 'Space'], rows: [['Check every substring', 'O(n³)', 'O(n)'], ['Every start, extend with a set', 'O(n²)', 'O(k)'], ['Sliding window + last index', 'O(n)', 'O(k)']] },
    practice: { items: ['Longest Substring Without Repeating Characters', 'Maximum Average Subarray I', 'Minimum Size Subarray Sum', 'Longest Repeating Character Replacement', 'Permutation in String', 'Minimum Window Substring'] },
    code: {
      title: 'Longest substring without repeats', src: `
def longest_unique(s):
    seen = {}          # char -> last index where it appeared
    left = best = 0
    for right, ch in enumerate(s):
        if ch in seen and seen[ch] >= left:
            left = seen[ch] + 1          # jump past the repeat
        seen[ch] = right
        best = max(best, right - left + 1)
    return best

print(longest_unique("abcabcbb"))   # 3 ("abc")` }
  });

  /* =====================================================================
     4. Binary search
     ===================================================================== */
  add({
    id: 'binary-search', track: 'dsa', title: 'Binary search', tags: 'search sorted log n halving',
    blurb: 'Halve a sorted range on every step to find a value in O(log n).',
    viz: {
      kind: 'frames', height: 300, alt: 'Binary search narrowing a sorted array',
      fields: [{ id: 'arr', label: 'Array (sorted for you)', value: '2 5 8 12 16 23 38 56 72 91', w: 16 }, { id: 't', label: 'Find', value: '23', w: 5 }],
      random: () => { const a = randUniq(12, 1, 99).sort((x, y) => x - y); return { arr: a.join(' '), t: String(Math.random() < .8 ? pick(a) : 50) }; },
      parse(v) { const a = [...new Set(ints(v.arr, { max: 16 }))].sort((x, y) => x - y); return { a, t: ints(v.t, { max: 1 })[0] }; },
      pseudo: ['lo, hi = 0, len(a) - 1', 'while lo <= hi:', '    mid = (lo + hi) // 2', '    if a[mid] == target: return mid', '    if a[mid] < target:', '        lo = mid + 1   # drop left half', '    else:', '        hi = mid - 1   # drop right half', 'return -1'],
      legend: [['var(--gold)', 'mid'], ['var(--slate)', 'Found'], ['var(--dim)', 'Eliminated']],
      frames({ a, t }) {
        const r = rec();
        let lo = 0, hi = a.length - 1, n = 0;
        const S = x => ({ a, lo, hi, ...x });
        r.p(S({}), `Look for ${t} among ${a.length} sorted items. The answer, if present, is somewhere in [lo, hi].`, 0);
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          n++;
          r.p(S({ mid }), `Step ${n}: mid = (${lo} + ${hi}) // 2 = ${mid}, and a[mid] = ${a[mid]}.`, 2);
          if (a[mid] === t) { r.p(S({ mid, found: mid }), `Found ${t} at index ${mid} after ${n} step${n > 1 ? 's' : ''}. A linear scan could have needed ${a.length}.`, 3); return r.fr; }
          if (a[mid] < t) { lo = mid + 1; r.p(S({}), `${a[mid]} < ${t}, so everything up to mid is too small. lo = ${lo}.`, 5); }
          else { hi = mid - 1; r.p(S({}), `${a[mid]} > ${t}, so everything from mid on is too big. hi = ${hi}.`, 7); }
        }
        r.p(S({ gone: 1 }), `lo passed hi: the range is empty, so ${t} is not in the array.`, 8);
        return r.fr;
      },
      draw(s, W, H) {
        const cls = s.a.map((_, i) => i === s.found ? 'done' : i === s.mid ? 'act' : (i < s.lo || i > s.hi) ? 'dim' : 'def');
        const ptr = {};
        if (!s.gone) {
          const add2 = (i, t) => { if (i >= 0 && i < s.a.length) ptr[i] = ptr[i] ? ptr[i] + ' ' + t : t; };
          add2(s.lo, 'lo'); if (s.mid != null) add2(s.mid, 'mid'); add2(s.hi, 'hi');
        }
        return DEFS + cells(s.a, W, H / 2 - 40, { cls, ptr }).svg + T(W / 2, 28, s.gone ? 'empty range' : `range [${s.lo}, ${s.hi}]: ${Math.max(0, s.hi - s.lo + 1)} candidates`, 'mut');
      }
    },
    body: `<h2>Throw away half every time</h2>
      <p>Because the array is sorted, one comparison with the middle item tells you which half cannot contain the target. After k steps only n / 2ᵏ candidates remain, so a million items take at most 20 comparisons.</p>
      <h3>Getting the edges right</h3>
      <ul><li>Pick one convention and stick to it. Here the range is inclusive: <code>[lo, hi]</code>, loop while <code>lo &lt;= hi</code>, move to <code>mid ± 1</code>.</li><li>In languages with fixed-size integers write <code>lo + (hi - lo) / 2</code> so the sum can't overflow.</li><li>For "first position where…" questions, keep the candidate: <code>hi = mid</code> with <code>lo &lt; hi</code>.</li></ul>
      <h3>Binary search on the answer</h3>
      <p>The idea works on anything monotonic, not just arrays. "What is the smallest ship capacity that delivers all packages in D days?" Try a capacity; if it works, every larger one works too. Binary search the capacity range and test each mid with a quick greedy check.</p>
      <p class="key">If a yes/no question flips from no to yes exactly once as a number grows, you can binary search that number.</p>`,
    table: { title: 'Cost', head: ['Case', 'Time', 'Space'], rows: [['Best (target at first mid)', 'O(1)', 'O(1)'], ['Average and worst', 'O(log n)', 'O(1)'], ['Recursive version', 'O(log n)', 'O(log n) stack']] },
    practice: { items: ['Binary Search', 'Search Insert Position', 'First Bad Version', 'Find First and Last Position of Element', 'Search in Rotated Sorted Array', 'Koko Eating Bananas', 'Capacity To Ship Packages Within D Days'] },
    code: {
      title: 'Iterative binary search', src: `
def binary_search(a, target):
    lo, hi = 0, len(a) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return mid
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1

# First index where a[i] >= target (lower bound)
def lower_bound(a, target):
    lo, hi = 0, len(a)
    while lo < hi:
        mid = (lo + hi) // 2
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo` }
  });

  /* =====================================================================
     5. Sorting
     ===================================================================== */
  function sortFrames(a0, algo) {
    const a = a0.slice(), n = a.length, r = rec(), d = [];
    const P = (msg, line, m = {}, x = {}) => r.p({ a, m, d, ...x }, msg, line);
    const finish = () => { d.length = 0; for (let k = 0; k < n; k++) d.push(k); P(`Sorted: ${a.join(' ')}.`, -1); };
    P(`Start: ${a.join(' ')}.`, -1);
    if (algo === 'bubble') {
      for (let i = 0; i < n - 1; i++) {
        let sw = false;
        for (let j = 0; j < n - 1 - i; j++) {
          P(`Compare ${a[j]} and ${a[j + 1]}.`, 3, { [j]: 'cmp', [j + 1]: 'cmp' });
          if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; sw = true; P(`${a[j + 1]} is bigger, so swap: the larger value keeps bubbling right.`, 4, { [j]: 'act', [j + 1]: 'act' }); }
        }
        d.push(n - 1 - i);
        P(`End of pass ${i + 1}: ${a[n - 1 - i]} is in its final place.`, 2);
        if (!sw) { P('No swaps happened in this pass, so the array is already sorted. Stop early.', 5); break; }
      }
    } else if (algo === 'selection') {
      for (let i = 0; i < n; i++) {
        let mn = i;
        P(`Find the smallest value from index ${i} onward. Start with ${a[i]}.`, 1, { [i]: 'act' });
        for (let j = i + 1; j < n; j++) {
          P(`Is ${a[j]} smaller than the current minimum ${a[mn]}?`, 3, { [mn]: 'act', [j]: 'cmp' });
          if (a[j] < a[mn]) mn = j;
        }
        const moved = mn !== i;
        [a[i], a[mn]] = [a[mn], a[i]];
        d.push(i);
        P(moved ? `Swap the minimum ${a[i]} into index ${i}.` : `${a[i]} is already the minimum; it stays at index ${i}.`, 4, { [i]: 'done', [mn]: moved ? 'act' : 'done' });
      }
    } else if (algo === 'insertion') {
      d.push(0);
      for (let i = 1; i < n; i++) {
        const key = a[i];
        let j = i - 1;
        P(`Take ${key} and insert it into the sorted part on its left.`, 1, { [i]: 'act' });
        while (j >= 0 && a[j] > key) {
          P(`${a[j]} > ${key}: shift ${a[j]} one place right.`, 2, { [j]: 'cmp', [j + 1]: 'act' });
          a[j + 1] = a[j]; a[j] = key; j--;
        }
        if (j >= 0) P(`${a[j]} ≤ ${key}: stop. ${key} belongs right after it.`, 2, { [j]: 'cmp', [j + 1]: 'act' });
        d.length = 0; for (let k = 0; k <= i; k++) d.push(k);
        P(`${key} lands at index ${j + 1}. The first ${i + 1} items are sorted.`, 4, { [j + 1]: 'act' });
      }
    } else if (algo === 'merge') {
      const ms = (lo, hi) => {
        if (lo >= hi) return;
        const mid = (lo + hi) >> 1;
        P(`Split [${lo}..${hi}] into [${lo}..${mid}] and [${mid + 1}..${hi}].`, 2, {}, { rg: [lo, hi] });
        ms(lo, mid); ms(mid + 1, hi);
        const Lh = a.slice(lo, mid + 1), Rh = a.slice(mid + 1, hi + 1);
        P(`Merge the sorted halves [${Lh.join(' ')}] and [${Rh.join(' ')}].`, 4, {}, { rg: [lo, hi] });
        let i = 0, j = 0, k = lo;
        while (i < Lh.length || j < Rh.length) {
          const takeL = j >= Rh.length || (i < Lh.length && Lh[i] <= Rh[j]);
          a[k++] = takeL ? Lh[i++] : Rh[j++];
          [...Lh.slice(i), ...Rh.slice(j)].forEach((x, q) => { a[k + q] = x; }); // what is still to be merged, so that every value stays on the stage
          P(`Take ${a[k - 1]}, the smaller front item, into position ${k - 1}.`, 5, { [k - 1]: 'act' }, { rg: [lo, hi] });
        }
        if (lo === 0 && hi === n - 1) for (let q = 0; q < n; q++) d.push(q);
      };
      ms(0, n - 1);
    } else {
      const qs = (lo, hi) => {
        if (lo > hi) return;
        if (lo === hi) { d.push(lo); P(`Range [${lo}] has one item: ${a[lo]} is in place.`, 1, {}, { rg: [lo, hi] }); return; }
        const pv = a[hi];
        let i = lo;
        P(`Partition [${lo}..${hi}] around the pivot ${pv} (the last item).`, 2, { [hi]: 'piv' }, { rg: [lo, hi] });
        for (let j = lo; j < hi; j++) {
          P(`Is ${a[j]} < ${pv}?`, 4, { [hi]: 'piv', [j]: 'cmp' }, { rg: [lo, hi], p: { [i]: j === i ? 'i j' : 'i', ...(j !== i ? { [j]: 'j' } : {}) } });
          if (a[j] < pv) {
            [a[i], a[j]] = [a[j], a[i]];
            P(`Yes: swap ${a[i]} into the "smaller" zone at index ${i}.`, 4, { [hi]: 'piv', [i]: 'act' }, { rg: [lo, hi] });
            i++;
          }
        }
        [a[i], a[hi]] = [a[hi], a[i]];
        d.push(i);
        P(`Swap the pivot ${pv} into index ${i}. Everything left of it is smaller, and nothing to the right is smaller.`, 5, { [i]: 'done' }, { rg: [lo, hi] });
        qs(lo, i - 1); qs(i + 1, hi);
      };
      qs(0, n - 1);
    }
    finish();
    return r.fr;
  }
  const SORT_PSEUDO = {
    bubble: ['for i in range(n - 1):', '    swapped = False', '    for j in range(n - 1 - i):', '        if a[j] > a[j + 1]:', '            swap a[j], a[j + 1]; swapped = True', '    if not swapped: break   # already sorted'],
    selection: ['for i in range(n):', '    m = i', '    for j in range(i + 1, n):', '        if a[j] < a[m]: m = j', '    swap a[i], a[m]'],
    insertion: ['for i in range(1, n):', '    key = a[i]; j = i - 1', '    while j >= 0 and a[j] > key:', '        a[j + 1] = a[j]; j -= 1', '    a[j + 1] = key'],
    merge: ['def merge_sort(lo, hi):', '    if lo >= hi: return', '    mid = (lo + hi) // 2', '    merge_sort(lo, mid); merge_sort(mid + 1, hi)', '    merge a[lo..mid] with a[mid+1..hi]:', '        repeatedly take the smaller front item'],
    quick: ['def quick_sort(lo, hi):', '    if lo >= hi: return', '    pivot = a[hi]; i = lo', '    for j in range(lo, hi):', '        if a[j] < pivot: swap a[i], a[j]; i += 1', '    swap a[i], a[hi]   # pivot in final place', '    quick_sort(lo, i - 1); quick_sort(i + 1, hi)']
  };
  add({
    id: 'sorting', track: 'dsa', title: 'Sorting algorithms', tags: 'bubble selection insertion merge quick sort',
    blurb: 'Five classic sorts side by side: watch why O(n²) and O(n log n) feel so different.',
    viz: {
      kind: 'frames', height: 340, alt: 'Bars being sorted', speed: 6,
      fields: [{ id: 'arr', label: 'Values (1–999)', value: '38 27 43 3 9 82 10 51 19 64', w: 18 }],
      options: [{ id: 'algo', label: 'Algorithm', value: 'quick', choices: [['bubble', 'Bubble sort'], ['selection', 'Selection sort'], ['insertion', 'Insertion sort'], ['merge', 'Merge sort'], ['quick', 'Quick sort']] }],
      random: () => ({ arr: rand(12, 3, 99).join(' ') }),
      parse(v) { return { a: ints(v.arr, { min: 2, max: 32 }) }; },
      pseudo: (d, o) => SORT_PSEUDO[o.algo],
      legend: legend('cmp', 'act', 'done', 'piv'),
      frames: (d, o) => sortFrames(d.a, o.algo),
      draw: (s, W, H) => bars(s, W, H),
      extra: (s, d, o) => `<p class="note">${{ bubble: 'Stable, in place. O(n²) comparisons; O(n) if already sorted thanks to the early exit.', selection: 'In place but not stable. Always O(n²) comparisons, but at most n − 1 swaps.', insertion: 'Stable, in place, O(n²) worst case. Very fast on small or nearly sorted input, so real libraries use it for short runs.', merge: 'Stable. Always O(n log n), but needs O(n) extra memory for merging.', quick: 'In place, not stable. O(n log n) on average; O(n²) if pivots are always the smallest or largest, which random pivots make vanishingly rare.' }[o.algo]}</p>`
    },
    body: `<h2>Two families</h2>
      <p><b>Simple sorts</b> (bubble, selection, insertion) compare neighbours or scan for a minimum. They're short to write and need no extra memory, but they do O(n²) work: double the input and the time quadruples.</p>
      <p><b>Divide and conquer sorts</b> (merge, quick) split the problem. Merge sort halves the array log n times and does O(n) merging per level. Quick sort puts one pivot in its final place per partition and recurses on both sides.</p>
      <h3>What real libraries do</h3>
      <ul><li><b>Python and Java (objects)</b> use Timsort: merge sort that detects already-sorted runs and uses insertion sort on small pieces. Stable, O(n log n) worst case.</li><li><b>C++ std::sort</b> uses introsort: quick sort that switches to heap sort if recursion gets too deep, so it never hits O(n²).</li></ul>
      <h3>Stability</h3>
      <p>A stable sort keeps equal items in their original order. That matters when you sort by one key and then another, for example orders by date, then by customer.</p>
      <p class="key">You can't beat O(n log n) with comparisons alone. Counting sort and radix sort go faster by using the values themselves, when the range of keys is small.</p>`,
    table: { title: 'Sorting at a glance', head: ['Algorithm', 'Best', 'Average', 'Worst', 'Extra space', 'Stable'], rows: [['Bubble', 'O(n)', 'O(n²)', 'O(n²)', 'O(1)', 'yes'], ['Selection', 'O(n²)', 'O(n²)', 'O(n²)', 'O(1)', 'no'], ['Insertion', 'O(n)', 'O(n²)', 'O(n²)', 'O(1)', 'yes'], ['Merge', 'O(n log n)', 'O(n log n)', 'O(n log n)', 'O(n)', 'yes'], ['Quick', 'O(n log n)', 'O(n log n)', 'O(n²)', 'O(log n)', 'no'], ['Heap', 'O(n log n)', 'O(n log n)', 'O(n log n)', 'O(1)', 'no'], ['Counting', 'O(n + k)', 'O(n + k)', 'O(n + k)', 'O(n + k)', 'yes']] },
    practice: { items: ['Sort an Array (implement merge sort and quick sort)', 'Sort Colors (Dutch national flag)', 'Merge Intervals', 'Kth Largest Element in an Array (quickselect)', 'Largest Number', 'Count of Smaller Numbers After Self (merge sort trick)'] },
    code: {
      title: 'Merge sort and quick sort', src: `
def merge_sort(a):
    if len(a) <= 1:
        return a
    mid = len(a) // 2
    left, right = merge_sort(a[:mid]), merge_sort(a[mid:])
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:          # <= keeps it stable
            out.append(left[i]); i += 1
        else:
            out.append(right[j]); j += 1
    return out + left[i:] + right[j:]

def quick_sort(a, lo=0, hi=None):
    if hi is None:
        hi = len(a) - 1
    if lo >= hi:
        return a
    pivot, i = a[hi], lo
    for j in range(lo, hi):
        if a[j] < pivot:
            a[i], a[j] = a[j], a[i]
            i += 1
    a[i], a[hi] = a[hi], a[i]            # pivot lands in its final place
    quick_sort(a, lo, i - 1)
    quick_sort(a, i + 1, hi)
    return a` }
  });

  /* =====================================================================
     6. Linked list
     ===================================================================== */
  add({
    id: 'linked-list', track: 'dsa', title: 'Linked lists', tags: 'reverse pointer node',
    blurb: 'Reverse a linked list in place by flipping one arrow at a time.',
    viz: {
      kind: 'frames', height: 300, alt: 'Linked list nodes with their next pointers being reversed',
      fields: [{ id: 'arr', label: 'Node values', value: '1 2 3 4 5', w: 12 }],
      random: () => ({ arr: rand(3 + Math.floor(Math.random() * 4), 1, 99).join(' ') }),
      parse(v) { return { a: ints(v.arr, { max: 7, hi: 999 }) }; },
      pseudo: ['prev, curr = None, head', 'while curr:', '    nxt = curr.next     # remember the rest', '    curr.next = prev    # flip the arrow', '    prev = curr         # step prev forward', '    curr = nxt          # step curr forward', 'return prev             # new head'],
      legend: [['var(--gold)', 'curr'], ['var(--slate)', 'prev'], ['var(--panel)', 'nxt']],
      frames({ a }) {
        const r = rec(), n = a.length, nx = a.map((_, i) => (i + 1 < n ? i + 1 : -1)), fl = a.map(() => 0);
        let prev = -1, curr = 0, nxt = null;
        const S = x => ({ v: a, nx, fl, prev, curr, nxt, ...x });
        const nm = i => (i < 0 ? 'None' : a[i]);
        r.p(S({ head: 0 }), `head → ${a.join(' → ')} → None. Start with prev = None and curr = head.`, 0);
        while (curr !== -1) {
          nxt = nx[curr];
          r.p(S({}), `Save nxt = ${nm(nxt)} so the rest of the list isn't lost.`, 2);
          nx[curr] = prev;
          fl[curr] = 1;
          r.p(S({ flip: curr }), `Flip: ${a[curr]}.next now points back to ${nm(prev)}.`, 3);
          prev = curr;
          r.p(S({}), `prev moves to ${a[prev]}.`, 4);
          curr = nxt;
          r.p(S({}), curr < 0 ? 'curr is None: every arrow has been flipped.' : `curr moves to ${a[curr]}.`, 5);
        }
        r.p(S({ head: prev, nxt: null }), `Return prev. New list: head → ${a.slice().reverse().join(' → ')} → None. O(n) time, O(1) extra space.`, 6);
        return r.fr;
      },
      draw(s, W, H) {
        const n = s.v.length, slot = (W - 20) / (n + 2), w = Math.min(64, slot * 0.6), h = 44, y = H / 2 - 10;
        const cx = i => 10 + slot * (i + 1.5);
        let out = DEFS;
        out += T(10 + slot * 0.5, y + 5, 'None', 'mut') + T(10 + slot * (n + 1.5), y + 5, 'None', 'mut');
        s.nx.forEach((t, i) => {
          if (!s.fl[i]) {
            const x2 = t === -1 ? cx(n) - 26 : cx(t) - w / 2 - 3;
            out += `<path class="lnk" d="M${cx(i) + w / 2} ${y}H${x2}" marker-end="url(#ah)"/>`;
          } else {
            const tx = t === -1 ? 10 + slot * 0.5 + 18 : cx(t);
            const yb = y + h / 2;
            out += `<path class="lnk-r" d="M${cx(i)} ${yb}Q${(cx(i) + tx) / 2} ${yb + 52} ${tx} ${t === -1 ? y + 10 : yb + 3}" marker-end="url(#ahr)"/>`;
          }
        });
        s.v.forEach((v, i) => {
          const k = i === s.curr ? 'act' : i === s.prev ? 'done' : i === s.nxt ? 'win' : 'def';
          out += `<rect class="cl cl-${k}" x="${cx(i) - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="8"/>` + T(cx(i), y + 6, v, FILLED.has(k) ? 'on' : '', 'middle', 'font-size:16px;font-weight:600');
          const labs = [];
          if (i === s.head) labs.push('head');
          if (i === s.prev) labs.push('prev');
          if (i === s.curr) labs.push('curr');
          if (i === s.nxt) labs.push('nxt');
          labs.forEach((t, j) => (out += T(cx(i), y - h / 2 - 12 - j * 17, t, 'ptr')));
        });
        return out;
      }
    },
    body: `<h2>Nodes that point to the next node</h2>
      <p>A linked list stores each value in its own node with a pointer to the next one. There's no index arithmetic, so reaching the k-th item means walking k pointers: O(n). In exchange, inserting or deleting next to a node you already hold is O(1), with no shifting.</p>
      <h3>Reversing in place</h3>
      <p>Three pointers are enough. <code>curr</code> is the node being flipped, <code>prev</code> is the already-reversed part, and <code>nxt</code> saves the rest of the list before the flip cuts it off. Forgetting <code>nxt</code> is the classic bug: the moment you write <code>curr.next = prev</code>, the remaining nodes become unreachable.</p>
      <h3>Patterns that come up again and again</h3>
      <ul><li><b>Dummy head:</b> start with a fake node so inserting at the front needs no special case.</li><li><b>Fast and slow pointers:</b> fast moves two steps, slow one. They meet if there's a cycle; when fast reaches the end, slow is at the middle.</li><li><b>Two lists in step:</b> merging sorted lists, adding numbers digit by digit.</li></ul>
      <p class="key">Draw the boxes and arrows before you code. Most linked-list bugs are a pointer overwritten one line too early.</p>`,
    table: { title: 'Linked list vs array', head: ['Operation', 'Linked list', 'Array'], rows: [['Access k-th item', 'O(n)', 'O(1)'], ['Insert/delete at front', 'O(1)', 'O(n)'], ['Insert/delete after a known node', 'O(1)', 'O(n)'], ['Search', 'O(n)', 'O(n)'], ['Memory per item', 'value + pointer', 'value'], ['Cache friendliness', 'poor', 'excellent']] },
    practice: { items: ['Reverse Linked List', 'Merge Two Sorted Lists', 'Linked List Cycle', 'Middle of the Linked List', 'Remove Nth Node From End of List', 'Reorder List', 'LRU Cache (hash map + doubly linked list)'] },
    code: {
      title: 'Reverse, iteratively and recursively', src: `
class Node:
    def __init__(self, val, next=None):
        self.val = val
        self.next = next

def reverse(head):
    prev, curr = None, head
    while curr:
        nxt = curr.next        # 1. remember the rest
        curr.next = prev       # 2. flip the arrow
        prev, curr = curr, nxt # 3. step both forward
    return prev

def reverse_recursive(head):
    if head is None or head.next is None:
        return head
    new_head = reverse_recursive(head.next)
    head.next.next = head      # the node after me points back to me
    head.next = None
    return new_head` }
  });

  /* =====================================================================
     7. Stacks and queues
     ===================================================================== */
  add({
    id: 'stack-queue', track: 'dsa', title: 'Stacks and queues', tags: 'lifo fifo deque push pop',
    blurb: 'Run the same operations on a stack and a queue and watch LIFO and FIFO part ways.',
    viz: {
      kind: 'frames', height: 340, alt: 'A stack and a queue receiving the same operations', pseudoTitle: 'Operations',
      fields: [{ id: 'ops', label: 'Operations (push N or pop, comma separated)', value: 'push 4, push 7, push 1, pop, push 9, pop, pop', w: 24 }],
      random: () => { const o = []; let size = 0; for (let k = 0; k < 8; k++) { if (size && Math.random() < .4) { o.push('pop'); size--; } else { o.push('push ' + (1 + Math.floor(Math.random() * 99))); size++; } } return { ops: o.join(', ') }; },
      parse(v) {
        const ops = String(v.ops).split(',').map(s => s.trim()).filter(Boolean).map(s => {
          const m = s.match(/^push\s+(-?\d+)$/i);
          if (m) return { op: 'push', v: +m[1] };
          if (/^pop$/i.test(s)) return { op: 'pop' };
          throw new Error(`"${s}" isn't an operation. Use "push 5" or "pop".`);
        });
        if (!ops.length) throw new Error('Add some operations.');
        if (ops.length > 14) throw new Error('Use at most 14 operations.');
        return { ops };
      },
      pseudo: d => d.ops.map(o => (o.op === 'push' ? `push ${o.v}` : 'pop')),
      legend: [['var(--gold)', 'Just added'], ['var(--red)', 'Removed next']],
      frames({ ops }) {
        const r = rec(), st = [], q = [];
        r.p({ st, q }, 'Both start empty. Each operation goes to the stack and to the queue.', -1);
        ops.forEach((o, k) => {
          if (o.op === 'push') { st.push(o.v); q.push(o.v); r.p({ st, q, k, add: 1 }, `push ${o.v}: the stack puts it on top; the queue puts it at the back.`, k); }
          else {
            if (!st.length) { r.p({ st, q, k, empty: 1 }, 'pop on an empty structure: Python raises an error here, JavaScript returns undefined.', k); return; }
            r.p({ st, q, k, rm: 1 }, `pop: the stack will remove its top (${st[st.length - 1]}); the queue will remove its front (${q[0]}).`, k);
            const a = st.pop(), b = q.shift();
            r.p({ st, q, k, out: [a, b] }, `Stack returned ${a} (last in, first out). Queue returned ${b} (first in, first out).`, k);
          }
        });
        r.p({ st, q, fin: 1 }, `Final stack (bottom→top): ${st.join(' ') || 'empty'}. Final queue (front→back): ${q.join(' ') || 'empty'}.`, -1);
        return r.fr;
      },
      draw(s, W, H) {
        let out = '';
        const half = W * 0.42;
        out += T(half / 2, 26, W < 460 ? 'Stack' : 'Stack: last in, first out', 'big') + T(half + (W - half) / 2, 26, W < 460 ? 'Queue' : 'Queue: first in, first out', 'big');
        const bw = Math.min(120, half * 0.62), bh = Math.min(34, (H - 110) / Math.max(7, s.st.length)), x = half / 2 - bw / 2;
        out += `<path class="lnk" d="M${x - 8} ${H - 70}V${H - 34}H${x + bw + 8}V${H - 70}"/>`;
        s.st.forEach((v, i) => {
          const y = H - 40 - (i + 1) * (bh + 4), top = i === s.st.length - 1;
          const k = top && s.add ? 'act' : top && s.rm ? 'cmp' : 'def';
          out += `<rect class="cl cl-${k}" x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6"/>` + T(half / 2, y + bh / 2 + 5, v, FILLED.has(k) ? 'on' : '', 'middle', 'font-weight:600');
          if (top) out += W < 460 ? T(x + bw / 2, y - 8, 'top', 'ptr') : T(x - 12, y + bh / 2 + 5, 'top', 'ptr', 'end');
        });
        const qx0 = half + 16, qw = W - qx0 - 16, n = Math.max(5, s.q.length), size = Math.min(48, (qw - 4 * (n - 1)) / n), qy = H / 2 - size / 2;
        out += `<line class="ln" x1="${qx0}" x2="${W - 16}" y1="${qy - 8}" y2="${qy - 8}"/><line class="ln" x1="${qx0}" x2="${W - 16}" y1="${qy + size + 8}" y2="${qy + size + 8}"/>`;
        s.q.forEach((v, i) => {
          const xx = qx0 + i * (size + 4);
          const k = i === s.q.length - 1 && s.add ? 'act' : i === 0 && s.rm ? 'cmp' : 'def';
          out += `<rect class="cl cl-${k}" x="${xx}" y="${qy}" width="${size}" height="${size}" rx="6"/>` + T(xx + size / 2, qy + size / 2 + 5, v, FILLED.has(k) ? 'on' : '', 'middle', 'font-weight:600');
        });
        if (s.q.length) {
          out += T(qx0 + size / 2, qy + size + 30, 'front', 'ptr');
          if (s.q.length > 1) out += T(qx0 + (s.q.length - 1) * (size + 4) + size / 2, qy + size + 30, 'back', 'ptr');
        }
        if (s.out) {
          out += T(half / 2, 52, `pop() → ${s.out[0]}`, 'big', 'middle', 'fill:var(--red)');
          out += T(half + (W - half) / 2, 52, `dequeue() → ${s.out[1]}`, 'big', 'middle', 'fill:var(--red)');
        }
        return out;
      }
    },
    body: `<h2>Same items, different exit</h2>
      <p>A <b>stack</b> removes the most recent item first, like a pile of plates. A <b>queue</b> removes the oldest item first, like a line at a counter. Both do their core operations in O(1).</p>
      <h3>Where stacks show up</h3>
      <ul><li>Function calls: every call pushes a frame; returning pops it. Recursion is a stack you don't see.</li><li>Undo, browser back, matching brackets, evaluating expressions.</li><li><b>Monotonic stack:</b> keep items in increasing order to answer "next greater element" for every position in O(n).</li></ul>
      <h3>Where queues show up</h3>
      <ul><li>Breadth-first search processes nodes in the order they were found.</li><li>Task schedulers, print spoolers, and message queues between services (see the system design track).</li><li><b>Deque</b> (double-ended queue): add or remove at both ends. Powers the sliding window maximum.</li></ul>
      <p class="key">In JavaScript an array is a fine stack (push, pop), but shift() can move every remaining item, which is O(n), so keep a head index for a queue. In Python use collections.deque, and in Java use ArrayDeque.</p>`,
    table: { title: 'Operations', head: ['Operation', 'Stack', 'Queue (deque)'], rows: [['Add', 'push O(1)', 'append O(1)'], ['Remove', 'pop top O(1)', 'popleft front O(1)'], ['Peek', 'top O(1)', 'front O(1)'], ['Search', 'O(n)', 'O(n)']] },
    practice: { items: ['Valid Parentheses', 'Min Stack', 'Evaluate Reverse Polish Notation', 'Daily Temperatures (monotonic stack)', 'Implement Queue using Stacks', 'Sliding Window Maximum (deque)'] },
    code: {
      title: 'Bracket matching with a stack', src: `
from collections import deque

def balanced(s):
    pairs = {')': '(', ']': '[', '}': '{'}
    stack = []
    for ch in s:
        if ch in '([{':
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack

q = deque()
q.append(4); q.append(7)
print(q.popleft())          # 4, first in first out
print(balanced("{[()]}"))   # True` }
  });

  /* =====================================================================
     8. Hash table
     ===================================================================== */
  const hsum = k => [...k].reduce((s, c) => s + c.charCodeAt(0), 0);
  add({
    id: 'hash-table', track: 'dsa', title: 'Hash tables', tags: 'hash map dictionary set collision chaining',
    blurb: 'Turn a key into a bucket number for O(1) lookups, and see what happens on collisions.',
    viz: {
      kind: 'frames', height: 380, alt: 'Keys being hashed into buckets with chaining',
      fields: [{ id: 'keys', label: 'Keys to insert', value: 'cat dog emu fox owl ant bee yak', w: 18 }, { id: 'find', label: 'Then look up', value: 'owl', w: 6 }],
      options: [{ id: 'b', label: 'Buckets', value: '7', choices: [['5', '5'], ['7', '7'], ['11', '11']] }],
      random: () => { const words = 'ant bat cat cow dog eel elk emu fox gnu hen owl pig ram rat yak bee ape'.split(' ').sort(() => Math.random() - .5).slice(0, 9); return { keys: words.join(' '), find: pick(words) }; },
      parse(v) {
        const keys = String(v.keys).split(/[\s,]+/).filter(Boolean);
        if (!keys.length) throw new Error('Enter some keys.');
        if (keys.length > 14) throw new Error('Use at most 14 keys.');
        if (keys.some(k => k.length > 8)) throw new Error('Keep each key to 8 characters or fewer.');
        return { keys, find: String(v.find).trim() };
      },
      pseudo: ['def put(key):', '    i = hash(key) % len(buckets)', '    for entry in buckets[i]:', '        if entry == key: return   # already there', '    buckets[i].append(key)', 'def get(key):', '    i = hash(key) % len(buckets)', '    walk buckets[i] until entry == key'],
      legend: [['var(--gold)', 'Inserted / found'], ['var(--red)', 'Comparing'], ['var(--panel)', 'Active bucket']],
      frames({ keys, find }, o) {
        const B = +o.b, b = Array.from({ length: B }, () => []), r = rec();
        let count = 0;
        const calc = k => `hash("${k}") = ${[...k].map(c => c.charCodeAt(0)).join(' + ')} = ${hsum(k)};  ${hsum(k)} % ${B} = ${hsum(k) % B}`;
        r.p({ b, B, n: 0 }, `${B} empty buckets. hash(key) here is the sum of character codes (real tables use much better mixing).`, -1);
        keys.forEach(k => {
          const i = hsum(k) % B;
          r.p({ b, B, n: count, hb: i, calc: calc(k) }, `put("${k}"): it goes to bucket ${i}.`, 1);
          for (let j = 0; j < b[i].length; j++) {
            r.p({ b, B, n: count, hb: i, hk: [i, j, 'cmp'], calc: calc(k) }, `Bucket ${i} already holds "${b[i][j]}": a collision. Compare it with "${k}".`, 2);
            if (b[i][j] === k) { r.p({ b, B, n: count, hb: i, hk: [i, j, 'act'], calc: calc(k) }, `"${k}" is already stored. Nothing to add.`, 3); return; }
          }
          b[i].push(k); count++;
          r.p({ b, B, n: count, hb: i, hk: [i, b[i].length - 1, 'act'], calc: calc(k) }, `Append "${k}" to bucket ${i}. Load factor is now ${count}/${B} = ${(count / B).toFixed(2)}.`, 4);
        });
        if (find) {
          const i = hsum(find) % B;
          r.p({ b, B, n: count, hb: i, calc: calc(find) }, `get("${find}"): hash again, go straight to bucket ${i}. No scan of the other buckets.`, 6);
          for (let j = 0; j < b[i].length; j++) {
            if (b[i][j] === find) { r.p({ b, B, n: count, hb: i, hk: [i, j, 'done'], calc: calc(find) }, `Found "${find}" after ${j + 1} comparison${j ? 's' : ''}.`, 7); return r.fr; }
            r.p({ b, B, n: count, hb: i, hk: [i, j, 'cmp'], calc: calc(find) }, `"${b[i][j]}" isn't it; follow the chain.`, 7);
          }
          r.p({ b, B, n: count, hb: i, calc: calc(find) }, `End of bucket ${i}: "${find}" is not in the table.`, 7);
        }
        return r.fr;
      },
      draw(s, W, H) {
        const top = 46, rowH = (H - top - 10) / s.B, bh = Math.min(34, rowH * 0.74), bx = 14, iw = 38;
        let out = DEFS;
        if (s.calc) out += T(W / 2, 26, s.calc, 'mono', 'middle', 'font-size:13px;font-weight:600;font-family:JetBrains Mono,monospace');
        s.b.forEach((chain, i) => {
          const y = top + i * rowH + (rowH - bh) / 2;
          if (s.hb === i) out += `<rect class="cl cl-win" x="4" y="${y - 3}" width="${W - 8}" height="${bh + 6}" rx="8"/>`;
          out += `<rect class="cl cl-def" x="${bx}" y="${y}" width="${iw}" height="${bh}" rx="5"/>` + T(bx + iw / 2, y + bh / 2 + 5, i, 'mut', 'middle', 'font-weight:600');
          const ew = Math.min(64, (W - bx - iw - 30) / Math.max(4, chain.length) - 20);
          chain.forEach((k, j) => {
            const x = bx + iw + 22 + j * (ew + 20);
            const c = s.hk && s.hk[0] === i && s.hk[1] === j ? s.hk[2] : 'def';
            out += `<path class="lnk" d="M${x - 20} ${y + bh / 2}H${x - 3}" marker-end="url(#ah)"/>`;
            out += `<rect class="cl cl-${c}" x="${x}" y="${y}" width="${ew}" height="${bh}" rx="5"/>` + T(x + ew / 2, y + bh / 2 + 5, k, FILLED.has(c) ? 'on' : '', 'middle', 'font-weight:600');
          });
        });
        return out;
      }
    },
    body: `<h2>Key in, bucket number out</h2>
      <p>A hash function turns any key into a number. Taking it modulo the number of buckets gives an index into an array, so the table jumps straight to where the key must live. With a good hash and a table that grows as it fills, put, get and delete are O(1) on average.</p>
      <h3>Collisions are normal</h3>
      <p>Different keys land in the same bucket all the time. Two common fixes:</p>
      <ul><li><b>Chaining</b> (shown here): each bucket holds a small list. Java's HashMap turns long chains into balanced trees.</li><li><b>Open addressing:</b> on a collision, probe the next slots until a free one turns up. Python's dict does this.</li></ul>
      <h3>Load factor and resizing</h3>
      <p>Load factor = items ÷ buckets. When it passes a threshold (about 0.75 in Java, 2/3 in Python) the table doubles and re-inserts everything. That one step is O(n), but it happens so rarely that inserts stay O(1) amortized.</p>
      <p class="key">The hash used here, summing character codes, is deliberately weak: "act" and "cat" always collide. Real hash functions mix the bits so similar keys scatter.</p>
      <h3>Interview reflex</h3>
      <p>"Have I seen this before?" and "how many times?" are hash map questions. Two Sum in O(n), counting frequencies, grouping anagrams by their sorted letters, and caching results all start with a dictionary.</p>`,
    table: { title: 'Cost', head: ['Operation', 'Average', 'Worst'], rows: [['Insert', 'O(1)', 'O(n)'], ['Lookup', 'O(1)', 'O(n)'], ['Delete', 'O(1)', 'O(n)'], ['Resize', 'O(n), rare', 'O(n)'], ['Iterate in key order', 'not supported', 'use a tree map']] },
    practice: { items: ['Two Sum', 'Valid Anagram', 'Group Anagrams', 'Top K Frequent Elements', 'Longest Consecutive Sequence', 'Subarray Sum Equals K (prefix sums + map)', 'Design HashMap'] },
    code: {
      title: 'A tiny chained hash map', src: `
class HashMap:
    def __init__(self, size=8):
        self.buckets = [[] for _ in range(size)]
        self.count = 0

    def _index(self, key):
        return hash(key) % len(self.buckets)

    def put(self, key, value):
        bucket = self.buckets[self._index(key)]
        for pair in bucket:
            if pair[0] == key:
                pair[1] = value
                return
        bucket.append([key, value])
        self.count += 1
        if self.count / len(self.buckets) > 0.75:
            self._resize()

    def get(self, key):
        for k, v in self.buckets[self._index(key)]:
            if k == key:
                return v
        raise KeyError(key)

    def _resize(self):
        old = self.buckets
        self.buckets = [[] for _ in range(len(old) * 2)]
        self.count = 0
        for bucket in old:
            for k, v in bucket:
                self.put(k, v)` }
  });

  /* =====================================================================
     9. Binary search tree
     ===================================================================== */
  const BST_P = {
    base: ['def insert(node, v):', '    if node is None: return Node(v)', '    if v < node.val: node.left = insert(node.left, v)', '    elif v > node.val: node.right = insert(node.right, v)', '    return node'],
    search: ['def search(node, v):', '    while node and node.val != v:', '        node = node.left if v < node.val else node.right', '    return node'],
    inorder: ['def inorder(node):', '    if node is None: return', '    inorder(node.left)', '    visit(node)', '    inorder(node.right)'],
    preorder: ['def preorder(node):', '    if node is None: return', '    visit(node)', '    preorder(node.left)', '    preorder(node.right)'],
    postorder: ['def postorder(node):', '    if node is None: return', '    postorder(node.left)', '    postorder(node.right)', '    visit(node)'],
    level: ['queue = deque([root])', 'while queue:', '    node = queue.popleft(); visit(node)', '    if node.left: queue.append(node.left)', '    if node.right: queue.append(node.right)']
  };
  add({
    id: 'bst', track: 'dsa', title: 'Binary search trees', tags: 'bst tree traversal inorder preorder postorder level order',
    blurb: 'Insert, search and traverse a tree where every left child is smaller and every right child larger.',
    viz: {
      kind: 'frames', height: 420, alt: 'A binary search tree being built and traversed',
      fields: [{ id: 'vals', label: 'Insert in order', value: '50 30 70 20 40 60 80 35 45 65', w: 18 }, { id: 'find', label: 'Search for', value: '45', w: 5 }],
      options: [{ id: 'then', label: 'Then run', value: 'search', choices: [['search', 'Search'], ['inorder', 'In-order traversal'], ['preorder', 'Pre-order traversal'], ['postorder', 'Post-order traversal'], ['level', 'Level-order (BFS)']] }],
      random: () => { const a = randUniq(10, 1, 99); return { vals: a.join(' '), find: String(pick(a)) }; },
      parse(v) { return { vals: ints(v.vals, { max: 15 }), find: ints(v.find || '0', { max: 1, lo: 0 })[0] }; },
      pseudo: (d, o) => BST_P.base.concat(BST_P[o.then]),
      legend: [['var(--red)', 'Comparing'], ['var(--gold)', 'Current / inserted'], ['var(--slate)', 'Visited / found'], ['var(--panel)', 'Path']],
      frames({ vals, find }, o) {
        const r = rec(), nodes = [];
        let root = -1;
        const S = (cls, x = {}) => ({ nodes, root, cls, ...x });
        r.p(S({}), 'Start with an empty tree.', -1);
        vals.forEach(v => {
          if (root < 0) { nodes.push({ v, l: -1, r: -1 }); root = 0; r.p(S({ 0: 'act' }), `Tree is empty: ${v} becomes the root.`, 1); return; }
          let i = root;
          const path = {};
          while (true) {
            const n = nodes[i];
            if (v === n.v) { r.p(S({ ...path, [i]: 'cmp' }), `${v} is already in the tree. BSTs usually skip duplicates.`, 4); return; }
            const dir = v < n.v ? 'l' : 'r';
            r.p(S({ ...path, [i]: 'cmp' }), `${v} ${v < n.v ? '<' : '>'} ${n.v}: go ${dir === 'l' ? 'left' : 'right'}.`, dir === 'l' ? 2 : 3);
            path[i] = 'win';
            if (n[dir] < 0) { nodes.push({ v, l: -1, r: -1 }); n[dir] = nodes.length - 1; r.p(S({ ...path, [nodes.length - 1]: 'act' }), `Empty spot: ${v} is inserted as the ${dir === 'l' ? 'left' : 'right'} child of ${n.v}.`, 1); return; }
            i = n[dir];
          }
        });
        const b = BST_P.base.length, out = [];
        if (o.then === 'search') {
          let i = root;
          const path = {};
          r.p(S({}, { label: `Search for ${find}` }), `Search for ${find}, starting at the root. Each step discards a whole subtree.`, b);
          let steps = 0;
          while (i >= 0) {
            steps++;
            const n = nodes[i];
            if (n.v === find) { r.p(S({ ...path, [i]: 'done' }, { label: `Found ${find}` }), `Found ${find} after ${steps} comparison${steps > 1 ? 's' : ''}.`, b + 3); return r.fr; }
            r.p(S({ ...path, [i]: 'cmp' }, { label: `Search for ${find}` }), `${find} ${find < n.v ? '<' : '>'} ${n.v}: go ${find < n.v ? 'left' : 'right'}.`, b + 2);
            path[i] = 'win';
            i = find < n.v ? n.l : n.r;
          }
          r.p(S(path, { label: `${find} not found` }), `Fell off the tree: ${find} is not stored.`, b + 3);
          return r.fr;
        }
        const vis = {};
        const visit = (i, line) => { out.push(nodes[i].v); vis[i] = 'done'; r.p(S({ ...vis, [i]: 'act' }, { out }), `Visit ${nodes[i].v}.`, b + line); };
        const enter = (i, line, msg) => r.p(S({ ...vis, [i]: 'cmp' }, { out }), msg, b + line);
        if (o.then === 'level') {
          const q = [root];
          r.p(S({}, { out, q: [nodes[root].v] }), 'Put the root in a queue.', b);
          while (q.length) {
            const i = q.shift();
            out.push(nodes[i].v); vis[i] = 'done';
            if (nodes[i].l >= 0) q.push(nodes[i].l);
            if (nodes[i].r >= 0) q.push(nodes[i].r);
            r.p(S({ ...vis, [i]: 'act' }, { out, q: q.map(k => nodes[k].v) }), `Dequeue and visit ${nodes[i].v}; enqueue its children.`, b + 2);
          }
        } else {
          const walk = i => {
            if (i < 0) return;
            const v = nodes[i].v;
            if (o.then === 'preorder') { visit(i, 2); walk(nodes[i].l); walk(nodes[i].r); }
            else if (o.then === 'inorder') { enter(i, 2, `At ${v}: finish the left subtree before visiting ${v}.`); walk(nodes[i].l); visit(i, 3); walk(nodes[i].r); }
            else { enter(i, 2, `At ${v}: both subtrees come before ${v}.`); walk(nodes[i].l); walk(nodes[i].r); visit(i, 4); }
          };
          walk(root);
        }
        r.p(S(vis, { out, fin: 1 }), `${{ inorder: 'In-order gives the values sorted', preorder: 'Pre-order lists a parent before its children (good for copying a tree)', postorder: 'Post-order lists children before the parent (good for deleting a tree)', level: 'Level order goes row by row' }[o.then]}: ${out.join(', ')}.`, -1);
        return r.fr;
      },
      draw(s, W, H) {
        let out = drawTree(s.nodes, s.root, W, 16, H - 74, s.cls);
        if (s.out) out += T(14, H - 18, 'Output: ' + (s.out.join(', ') || '…'), 'big', 'start');
        if (s.q) out += T(14, H - 44, 'Queue: ' + (s.q.join(', ') || 'empty'), 'mut', 'start');
        if (s.label) out += T(14, H - 18, s.label, 'big', 'start');
        return out;
      }
    },
    body: `<h2>Order baked into the shape</h2>
      <p>Every node's left subtree holds smaller values and its right subtree larger ones. Searching is binary search on a tree: compare, then go left or right, discarding a whole subtree each time. The cost is the tree's height.</p>
      <h3>Balanced vs degenerate</h3>
      <p>Insert 1, 2, 3, 4, 5 in order and every node goes right: the "tree" is a linked list with height n and O(n) searches. Self-balancing trees (AVL, red-black) rotate nodes after inserts to keep the height near log₂ n. Java's TreeMap and C++'s std::map are red-black trees; databases use the wider B-tree.</p>
      <h3>Four ways to walk a tree</h3>
      <ul><li><b>In-order</b> (left, node, right): sorted output. Validating a BST is "is the in-order sequence increasing?"</li><li><b>Pre-order</b> (node, left, right): serialising a tree.</li><li><b>Post-order</b> (left, right, node): computing heights, freeing memory.</li><li><b>Level-order</b>: a queue, row by row. Shortest depth, right side view.</li></ul>
      <p class="key">Most tree problems are a recursive function that asks both children for an answer and combines them. Decide what each call returns before writing any code.</p>`,
    table: { title: 'Cost (h = height)', head: ['Operation', 'Balanced', 'Degenerate'], rows: [['Search', 'O(log n)', 'O(n)'], ['Insert', 'O(log n)', 'O(n)'], ['Delete', 'O(log n)', 'O(n)'], ['Min / max', 'O(log n)', 'O(n)'], ['Traversal', 'O(n)', 'O(n)'], ['Extra space (recursion)', 'O(h)', 'O(n)']] },
    practice: { items: ['Maximum Depth of Binary Tree', 'Invert Binary Tree', 'Validate Binary Search Tree', 'Lowest Common Ancestor of a BST', 'Binary Tree Level Order Traversal', 'Kth Smallest Element in a BST', 'Serialize and Deserialize Binary Tree'] },
    code: {
      title: 'BST insert, search and traversals', src: `
from collections import deque

class Node:
    def __init__(self, val):
        self.val, self.left, self.right = val, None, None

def insert(node, v):
    if node is None:
        return Node(v)
    if v < node.val:
        node.left = insert(node.left, v)
    elif v > node.val:
        node.right = insert(node.right, v)
    return node

def search(node, v):
    while node and node.val != v:
        node = node.left if v < node.val else node.right
    return node

def inorder(node, out):
    if node:
        inorder(node.left, out)
        out.append(node.val)
        inorder(node.right, out)
    return out

def level_order(root):
    out, q = [], deque([root] if root else [])
    while q:
        node = q.popleft()
        out.append(node.val)
        if node.left: q.append(node.left)
        if node.right: q.append(node.right)
    return out` }
  });

  /* =====================================================================
     10. Heap
     ===================================================================== */
  add({
    id: 'heap', track: 'dsa', title: 'Heaps and priority queues', tags: 'heap priority queue sift up down min heap',
    blurb: 'A tree stored in an array that always hands you the smallest item in O(log n).',
    viz: {
      kind: 'frames', height: 430, alt: 'A min-heap shown as a tree and as an array',
      fields: [{ id: 'vals', label: 'Push in order', value: '9 4 7 1 8 2 6 3', w: 16 }, { id: 'pops', label: 'Then pop', value: '2', w: 4 }],
      random: () => ({ vals: rand(9, 1, 99).join(' '), pops: '2' }),
      parse(v) { const vals = ints(v.vals, { max: 15 }); const pops = ints(v.pops || '0', { max: 1, lo: 0, hi: 15 })[0]; return { vals, pops: Math.min(pops, vals.length) }; },
      pseudo: ['def push(x):', '    a.append(x); i = len(a) - 1', '    while i > 0 and a[(i-1)//2] > a[i]:', '        swap a[i], a[(i-1)//2]; i = (i-1)//2', 'def pop():', '    swap a[0], a[-1]; smallest = a.pop()', '    i = 0', '    while a child of i is smaller than a[i]:', '        swap a[i] with its smaller child; go down', '    return smallest'],
      legend: [['var(--red)', 'Comparing'], ['var(--gold)', 'Moving'], ['var(--slate)', 'Popped / settled']],
      frames({ vals, pops }) {
        const r = rec(), a = [], out = [];
        const S = (cls, x = {}) => ({ a, cls, out, ...x });
        r.p(S({}), 'Min-heap rule: every parent is ≤ its children. Stored as an array: children of i live at 2i+1 and 2i+2.', -1);
        vals.forEach(x => {
          a.push(x);
          let i = a.length - 1;
          r.p(S({ [i]: 'act' }), `push(${x}): add it at the end (index ${i}).`, 1);
          while (i > 0) {
            const p = (i - 1) >> 1;
            r.p(S({ [i]: 'act', [p]: 'cmp' }), `Compare ${a[i]} with its parent ${a[p]}.`, 2);
            if (a[p] <= a[i]) { r.p(S({ [i]: 'done' }), `${a[p]} ≤ ${a[i]}: heap rule holds. Stop.`, 2); break; }
            [a[p], a[i]] = [a[i], a[p]];
            r.p(S({ [p]: 'act' }), `Parent is bigger, so swap: ${a[p]} moves up.`, 3);
            i = p;
          }
        });
        for (let k = 0; k < pops; k++) {
          const last = a.length - 1;
          r.p(S({ 0: 'done', [last]: 'act' }), `pop(): the minimum ${a[0]} is at the root. Swap it with the last item ${a[last]}.`, 5);
          [a[0], a[last]] = [a[last], a[0]];
          out.push(a.pop());
          if (!a.length) { r.p(S({}), `Popped ${out[out.length - 1]}. Heap is empty.`, 9); break; }
          let i = 0;
          r.p(S({ 0: 'act' }), `Removed ${out[out.length - 1]}. Now sift ${a[0]} down from the root.`, 6);
          while (true) {
            const lc = 2 * i + 1, rc = 2 * i + 2;
            let m = i;
            if (lc < a.length && a[lc] < a[m]) m = lc;
            if (rc < a.length && a[rc] < a[m]) m = rc;
            const cmp = { [i]: 'act' };
            if (lc < a.length) cmp[lc] = 'cmp';
            if (rc < a.length) cmp[rc] = 'cmp';
            if (lc >= a.length) { r.p(S({ [i]: 'done' }), `${a[i]} has no children. Done.`, 7); break; }
            r.p(S(cmp), `Children of ${a[i]}: ${a[lc]}${rc < a.length ? ' and ' + a[rc] : ''}.`, 7);
            if (m === i) { r.p(S({ [i]: 'done' }), `${a[i]} is ≤ both children. Heap restored.`, 7); break; }
            [a[i], a[m]] = [a[m], a[i]];
            r.p(S({ [m]: 'act' }), `Swap with the smaller child ${a[i]}.`, 8);
            i = m;
          }
        }
        r.p(S({}, { fin: 1 }), `Heap array: [${a.join(', ')}]${out.length ? `. Popped in order: ${out.join(', ')}` : ''}.`, -1);
        return r.fr;
      },
      draw(s, W, H) {
        const nodes = s.a.map((v, i) => ({ v, l: 2 * i + 1 < s.a.length ? 2 * i + 1 : -1, r: 2 * i + 2 < s.a.length ? 2 * i + 2 : -1 }));
        let out = DEFS + drawTree(nodes, s.a.length ? 0 : -1, W, 12, H - 150, s.cls);
        const c = cells(s.a.length ? s.a : [' '], W, H - 96, { cls: s.a.map((_, i) => s.cls[i] || 'def'), max: 44 });
        out += T(14, H - 116, 'Array', 'mut', 'start') + c.svg;
        if (s.out.length) out += T(14, H - 12, 'Popped: ' + s.out.join(', '), 'big', 'start', 'fill:var(--slate)');
        return out;
      }
    },
    body: `<h2>Always know the minimum</h2>
      <p>A binary heap keeps one promise: each parent is no larger than its children. That's weaker than a BST's ordering, which makes it cheap to maintain. The smallest item is always at the root, ready in O(1). Push and pop each walk one root-to-leaf path: O(log n).</p>
      <h3>Why an array?</h3>
      <p>A heap is a complete tree, filled row by row, so it packs perfectly into an array. The parent of i is (i − 1) // 2 and its children are 2i + 1 and 2i + 2. No pointers, great cache behaviour.</p>
      <h3>Building a heap from n items is O(n)</h3>
      <p>Sifting down from the last parent to the root (heapify) costs less than n pushes, because most nodes sit near the bottom and barely move.</p>
      <h3>Where they shine</h3>
      <ul><li><b>Top k:</b> keep a min-heap of size k while streaming; anything bigger than the root replaces it. O(n log k).</li><li><b>Merging k sorted lists:</b> the heap holds the current head of each list.</li><li><b>Dijkstra and A*:</b> pull the closest unvisited node next.</li><li><b>Schedulers:</b> run the task with the earliest deadline.</li></ul>
      <p class="key">JavaScript has no built-in heap, so you write a small one (see the code below). Python has heapq, a min-heap on a plain list, and Java has PriorityQueue. For a max-heap, reverse the comparison or push negated values.</p>`,
    table: { title: 'Cost', head: ['Operation', 'Time'], rows: [['Peek min', 'O(1)'], ['Push', 'O(log n)'], ['Pop min', 'O(log n)'], ['Build from n items', 'O(n)'], ['Heap sort', 'O(n log n)'], ['Search arbitrary value', 'O(n)']] },
    practice: { items: ['Kth Largest Element in a Stream', 'Last Stone Weight', 'K Closest Points to Origin', 'Top K Frequent Elements', 'Merge k Sorted Lists', 'Find Median from Data Stream (two heaps)', 'Task Scheduler'] },
    code: {
      title: 'Top k and k-way merge with a heap', src: `
import heapq

def k_largest(nums, k):
    heap = []                         # min-heap of the k largest so far
    for x in nums:
        heapq.heappush(heap, x)
        if len(heap) > k:
            heapq.heappop(heap)       # drop the smallest
    return sorted(heap, reverse=True)

def merge_k_sorted(lists):
    heap = [(lst[0], i, 0) for i, lst in enumerate(lists) if lst]
    heapq.heapify(heap)               # O(k)
    out = []
    while heap:
        val, i, j = heapq.heappop(heap)
        out.append(val)
        if j + 1 < len(lists[i]):
            heapq.heappush(heap, (lists[i][j + 1], i, j + 1))
    return out

print(k_largest([9, 4, 7, 1, 8, 2, 6, 3], 3))   # [9, 8, 7]` }
  });

  /* =====================================================================
     11. Graph traversal
     ===================================================================== */
  const G1 = {
    nodes: { A: [.08, .18], B: [.36, .06], C: [.3, .55], D: [.62, .3], E: [.55, .86], F: [.92, .1], G: [.9, .58], H: [.06, .86], I: [.8, .98] },
    edges: [['A', 'B'], ['A', 'C'], ['A', 'H'], ['B', 'D'], ['C', 'D'], ['C', 'E'], ['C', 'H'], ['D', 'F'], ['D', 'G'], ['E', 'G'], ['E', 'I'], ['F', 'G'], ['G', 'I']]
  };
  App.G1 = G1;
  const adj = G => { const m = {}; Object.keys(G.nodes).forEach(k => (m[k] = [])); G.edges.forEach(([a, b, w]) => { m[a].push([b, w]); m[b].push([a, w]); }); Object.values(m).forEach(l => l.sort((x, y) => x[0].localeCompare(y[0]))); return m; };
  add({
    id: 'bfs-dfs', track: 'dsa', title: 'Graph traversal: BFS and DFS', tags: 'graph breadth first depth first search queue stack',
    blurb: 'Explore a graph level by level with a queue, or branch by branch with a stack.',
    viz: {
      kind: 'frames', height: 420, alt: 'Breadth-first or depth-first search spreading through a graph',
      fields: [{ id: 'start', label: 'Start node (A–I)', value: 'A', w: 4 }],
      options: [{ id: 'algo', label: 'Algorithm', value: 'bfs', choices: [['bfs', 'Breadth-first (queue)'], ['dfs', 'Depth-first (stack)']] }],
      random: () => ({ start: pick(Object.keys(G1.nodes)) }),
      parse(v) { const s = String(v.start).trim().toUpperCase(); if (!G1.nodes[s]) throw new Error('Pick a start node from A to I.'); return { start: s }; },
      pseudo: (d, o) => o.algo === 'bfs'
        ? ['queue = deque([start]); seen = {start}', 'while queue:', '    node = queue.popleft()', '    visit(node)', '    for nb in neighbors(node):', '        if nb not in seen:', '            seen.add(nb); queue.append(nb)']
        : ['stack = [start]; seen = set()', 'while stack:', '    node = stack.pop()', '    if node in seen: continue', '    seen.add(node); visit(node)', '    for nb in reversed(neighbors(node)):', '        if nb not in seen: stack.append(nb)'],
      legend: [['var(--gold)', 'Current'], ['var(--slate)', 'Visited'], ['var(--panel)', 'Waiting in queue/stack'], ['var(--red)', 'Checking edge']],
      frames({ start }, o) {
        const A = adj(G1), r = rec(), order = [], tree = {}, seen = new Set();
        const S = (cur, x = {}) => {
          const ncls = {};
          order.forEach(k => (ncls[k] = 'done'));
          (x.list || []).forEach(k => { if (!ncls[k]) ncls[k] = 'win'; });
          if (cur) ncls[cur] = 'act';
          const ecls = { ...tree };
          if (x.edge) ecls[x.edge] = 'hot';
          return { ncls, ecls, order: order.slice(), list: x.list || [], kind: o.algo };
        };
        if (o.algo === 'bfs') {
          const q = [start];
          seen.add(start);
          r.p(S(null, { list: q }), `Put ${start} in the queue and mark it seen.`, 0);
          while (q.length) {
            const u = q.shift();
            order.push(u);
            r.p(S(u, { list: q }), `Dequeue ${u} (the oldest entry) and visit it.`, 3);
            for (const [v] of A[u]) {
              if (!seen.has(v)) {
                seen.add(v); q.push(v); tree[u + v] = 'done';
                r.p(S(u, { list: q, edge: u + v }), `${v} is new: mark it seen and add it to the back of the queue.`, 6);
              } else r.p(S(u, { list: q, edge: u + v }), `${v} was already seen. Skip.`, 5);
            }
          }
          r.p(S(null), `BFS order: ${order.join(' → ')}. Highlighted edges form a shortest-path tree: each node was reached with the fewest edges.`, -1);
        } else {
          const st = [start], from = {};
          r.p(S(null, { list: st }), `Push ${start} on the stack.`, 0);
          while (st.length) {
            const u = st.pop();
            if (seen.has(u)) { r.p(S(null, { list: st }), `Pop ${u}: already visited, skip it.`, 3); continue; }
            seen.add(u); order.push(u);
            if (from[u]) tree[from[u] + u] = 'done';
            r.p(S(u, { list: st }), `Pop ${u} (the newest entry) and visit it.`, 4);
            const nb = A[u].map(x => x[0]).reverse();
            for (const v of nb) if (!seen.has(v)) { st.push(v); from[v] = u; }
            if (nb.some(v => !seen.has(v))) r.p(S(u, { list: st }), `Push ${u}'s unvisited neighbours. The alphabetically first one ends up on top, so DFS dives there next.`, 6);
          }
          r.p(S(null), `DFS order: ${order.join(' → ')}. It went as deep as possible before backing up.`, -1);
        }
        return r.fr;
      },
      draw(s, W, H) {
        let out = drawGraph(G1, W, H - 64, { ncls: s.ncls, ecls: s.ecls });
        out += T(14, H - 40, (s.kind === 'bfs' ? 'Queue (front → back): ' : 'Stack (bottom → top): ') + (s.list.join(' ') || 'empty'), 'big', 'start');
        out += T(14, H - 14, 'Visited: ' + (s.order.join(' → ') || '…'), 'mut', 'start');
        return out;
      }
    },
    body: `<h2>Two ways to explore</h2>
      <p><b>Breadth-first search</b> visits everything one edge away, then two edges away, and so on. Because it uses a queue, the first time it reaches a node is along a shortest path (counting edges). That makes BFS the tool for "minimum number of moves" in unweighted graphs and grids.</p>
      <p><b>Depth-first search</b> follows one branch as far as it goes, then backtracks. It's naturally recursive and is the basis for cycle detection, topological sort, connected components and maze solving.</p>
      <h3>Representing a graph</h3>
      <ul><li><b>Adjacency list</b> (used here): each node keeps a list of neighbours. O(V + E) memory. The default.</li><li><b>Adjacency matrix:</b> a V × V grid of booleans. O(1) edge checks, O(V²) memory. Good for dense graphs.</li><li><b>Grids</b> are graphs too: each cell's neighbours are up, down, left and right.</li></ul>
      <p class="key">Mark a node as seen when you add it to the queue, not when you pop it. Otherwise the same node can be queued many times.</p>
      <h3>Variations</h3>
      <p>Multi-source BFS starts with several nodes in the queue (rotting oranges, distance to nearest exit). Bidirectional BFS searches from both ends and meets in the middle. 0-1 BFS uses a deque for edges that cost 0 or 1.</p>`,
    table: { title: 'Cost (V nodes, E edges)', head: ['', 'BFS', 'DFS'], mono: false, rows: [['Time', 'O(V + E)', 'O(V + E)'], ['Extra space', 'O(V) queue', 'O(E) stack as shown, O(V) if recursive'], ['Shortest path (unweighted)', 'yes', 'no'], ['Uses', 'levels, nearest', 'cycles, order, components']] },
    practice: { items: ['Number of Islands', 'Flood Fill', 'Rotting Oranges (multi-source BFS)', 'Clone Graph', 'Course Schedule (cycle detection / topological sort)', 'Word Ladder', 'Pacific Atlantic Water Flow'] },
    code: {
      title: 'BFS and DFS on an adjacency list', src: `
from collections import deque

graph = {
    'A': ['B', 'C', 'H'], 'B': ['A', 'D'], 'C': ['A', 'D', 'E', 'H'],
    'D': ['B', 'C', 'F', 'G'], 'E': ['C', 'G', 'I'], 'F': ['D', 'G'],
    'G': ['D', 'E', 'F', 'I'], 'H': ['A', 'C'], 'I': ['E', 'G'],
}

def bfs(start):
    seen, order, q = {start}, [], deque([start])
    while q:
        node = q.popleft()
        order.append(node)
        for nb in graph[node]:
            if nb not in seen:
                seen.add(nb)          # mark when enqueued
                q.append(nb)
    return order

def dfs(start):
    seen, order = set(), []           # a set, so each "seen?" check is O(1)
    def visit(node):
        seen.add(node)
        order.append(node)
        for nb in graph[node]:
            if nb not in seen:
                visit(nb)
    visit(start)
    return order

print(bfs('A'))   # ['A', 'B', 'C', 'H', 'D', 'E', 'F', 'G', 'I']
print(dfs('A'))   # ['A', 'B', 'D', 'C', 'E', 'G', 'F', 'I', 'H']` }
  });

  /* =====================================================================
     12. Dijkstra
     ===================================================================== */
  const G2 = {
    nodes: { A: [.04, .5], B: [.3, .08], C: [.3, .92], D: [.55, .5], E: [.78, .08], F: [.78, .92], G: [.97, .5] },
    edges: [['A', 'B', 4], ['A', 'C', 2], ['B', 'C', 1], ['B', 'D', 5], ['C', 'D', 8], ['C', 'F', 10], ['D', 'E', 2], ['D', 'F', 6], ['E', 'G', 3], ['F', 'G', 2]]
  };
  App.G2 = G2;
  /* The map as text ("AB4 AC2"), so roads can be typed as well as dragged. `map` holds towns the reader has moved. */
  const roadText = G => G.edges.map(([a, b, w]) => a + b + w).join(' ');
  App.roadText = roadText;
  function readMap(v) {
    if (v.roads == null) return G2;
    const seen = new Set(), edges = String(v.roads).toUpperCase().split(/[\s,]+/).filter(Boolean).map(t => {
      const m = /^([A-G])-?([A-G])[-:]?(\d{1,2})$/.exec(t);
      if (!m || m[1] === m[2] || +m[3] < 1) throw new Error(`Cannot read the road "${t}". Write two towns and a length from 1 to 99, like AB4.`);
      const k = [m[1], m[2]].sort().join('');
      if (seen.has(k)) throw new Error(`The road ${k} is listed twice.`);
      seen.add(k);
      return [m[1], m[2], +m[3]];
    });
    if (!edges.length) throw new Error('Add at least one road, like AB4.');
    return { nodes: { ...G2.nodes, ...(v.map ? JSON.parse(v.map) : {}) }, edges };
  }
  add({
    id: 'dijkstra', track: 'dsa', title: "Dijkstra's shortest path", tags: 'shortest path weighted graph priority queue greedy',
    blurb: 'Always settle the closest unfinished node next, and shortest paths fall out.',
    viz: {
      kind: 'frames', height: 420, alt: "Dijkstra's algorithm relaxing edges in a weighted graph",
      fields: [{ id: 'start', label: 'From', value: 'A', w: 4 }, { id: 'to', label: 'To', value: 'G', w: 4 }, { id: 'roads', label: 'Roads and their lengths', value: roadText(G2), w: 24 }],
      random: () => { const k = Object.keys(G2.nodes); return { start: pick(k), to: pick(k) }; },
      parse(v) { const s = String(v.start).trim().toUpperCase(), t = String(v.to).trim().toUpperCase(); if (!G2.nodes[s] || !G2.nodes[t]) throw new Error('Use nodes A to G.'); return { start: s, to: t, G: readMap(v) }; },
      pseudo: ['dist = {all: inf}; dist[start] = 0', 'pq = [(0, start)]', 'while pq:', '    d, u = heappop(pq)', '    if d > dist[u]: continue     # stale entry', '    for v, w in neighbors(u):', '        if d + w < dist[v]:', '            dist[v] = d + w; prev[v] = u', '            heappush(pq, (dist[v], v))'],
      legend: [['var(--gold)', 'Settling now'], ['var(--slate)', 'Settled / final path'], ['var(--red)', 'Relaxing edge']],
      frames({ start, to, G }) {
        const A = adj(G), r = rec(), dist = {}, prev = {}, done = new Set();
        Object.keys(G2.nodes).forEach(k => (dist[k] = Infinity));
        dist[start] = 0;
        let pq = [[0, start]];
        const S = (cur, x = {}) => {
          const ncls = {}, ecls = {};
          done.forEach(k => (ncls[k] = 'done'));
          if (cur) ncls[cur] = 'act';
          Object.entries(prev).forEach(([v, u]) => (ecls[u + v] = 'done'));
          if (x.edge) ecls[x.edge] = 'hot';
          if (x.path) { Object.keys(ecls).forEach(k => delete ecls[k]); for (let i = 1; i < x.path.length; i++) ecls[x.path[i - 1] + x.path[i]] = 'done'; x.path.forEach(k => (ncls[k] = 'done')); }
          const sub = {};
          for (const k in dist) sub[k] = dist[k] === Infinity ? '∞' : String(dist[k]);
          return { ncls, ecls, sub, pq: pq.map(([d, v]) => `(${d}, ${v})`) };
        };
        r.p(S(null), `Every distance starts at infinity except ${start}, which is 0.`, 0);
        while (pq.length) {
          pq.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
          const [d, u] = pq.shift();
          if (d > dist[u]) { r.p(S(null), `Pop (${d}, ${u}): stale, we already found ${u} at ${dist[u]}. Skip.`, 4); continue; }
          done.add(u);
          r.p(S(u), `Pop (${d}, ${u}): the closest unsettled node. Its distance ${d} is now final.`, 3);
          for (const [v, w] of A[u]) {
            if (done.has(v)) continue;
            const nd = d + w;
            if (nd < dist[v]) {
              const old = dist[v];
              dist[v] = nd; prev[v] = u; pq.push([nd, v]);
              r.p(S(u, { edge: u + v }), `${u}→${v}: ${d} + ${w} = ${nd} beats ${old === Infinity ? '∞' : old}. Update ${v} and push it.`, 7);
            } else r.p(S(u, { edge: u + v }), `${u}→${v}: ${d} + ${w} = ${nd} is no better than ${dist[v]}. Keep it.`, 6);
          }
        }
        const path = [];
        for (let k = to; k; k = prev[k]) { path.unshift(k); if (k === start) break; }
        r.p(S(null, { path }), dist[to] === Infinity ? `${to} can't be reached from ${start}.` : `Shortest ${start}→${to}: ${path.join(' → ')}, total ${dist[to]}. Follow prev pointers back from ${to} to rebuild it.`, -1);
        return r.fr;
      },
      draw(s, W, H, d) {
        let out = drawGraph((d && d.G) || G2, W, H - 40, { ncls: s.ncls, ecls: s.ecls, sub: s.sub });
        out += T(14, H - 14, 'Priority queue: ' + (s.pq.join(' ') || 'empty'), 'big', 'start');
        return out;
      }
    },
    body: `<h2>Greedy, and provably right</h2>
      <p>Dijkstra keeps a tentative distance for every node. It repeatedly takes the unsettled node with the smallest distance, declares that distance final, and tries to improve its neighbours ("relaxing" each edge). With non-negative weights, nothing discovered later can produce a shorter route to a settled node, because every other route already starts out at least as long.</p>
      <h3>The priority queue does the heavy lifting</h3>
      <p>A min-heap hands back the closest node in O(log V). Instead of decreasing keys in place, the usual trick is to push a new entry and skip stale ones when they're popped, as the pseudocode does on line 5.</p>
      <h3>When to use something else</h3>
      <ul><li><b>Unweighted graph:</b> plain BFS is simpler and faster.</li><li><b>Negative edges:</b> Bellman-Ford, O(V·E). It also detects negative cycles.</li><li><b>All pairs, small graph:</b> Floyd-Warshall, O(V³).</li><li><b>One target with a good distance estimate</b> (maps, games): A* adds a heuristic to aim the search.</li></ul>
      <p class="key">Route planners, network routing (OSPF) and many "minimum cost" interview problems are Dijkstra underneath.</p>`,
    table: { title: 'Cost', head: ['Implementation', 'Time'], rows: [['Binary heap', 'O((V + E) log V)'], ['Array scan, dense graphs', 'O(V²)'], ['Fibonacci heap', 'O(E + V log V)'], ['Space', 'O(V + E)']] },
    practice: { items: ['Network Delay Time', 'Path With Minimum Effort', 'Cheapest Flights Within K Stops (track the stops used as well as the city)', 'Swim in Rising Water', 'Path with Maximum Probability', 'Minimum Cost to Make at Least One Valid Path'] },
    code: {
      title: 'Dijkstra with a priority queue', src: `
import heapq

def dijkstra(graph, start):
    """graph: {node: [(neighbor, weight), ...]} with weights >= 0"""
    dist = {node: float('inf') for node in graph}
    prev = {}
    dist[start] = 0
    pq = [(0, start)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist[u]:
            continue                      # stale entry
        for v, w in graph[u]:
            if d + w < dist[v]:
                dist[v] = d + w
                prev[v] = u
                heapq.heappush(pq, (dist[v], v))
    return dist, prev

def path_to(prev, start, target):
    if target != start and target not in prev:
        return None                       # no route
    path = [target]
    while path[-1] != start:
        path.append(prev[path[-1]])
    return path[::-1]` }
  });

  /* =====================================================================
     13. Dynamic programming: LCS
     ===================================================================== */
  add({
    id: 'dynamic-programming', track: 'dsa', title: 'Dynamic programming', tags: 'dp memoization tabulation lcs longest common subsequence',
    blurb: 'Fill a table of small answers to build a big one: the longest common subsequence.',
    viz: {
      kind: 'frames', height: 440, alt: 'A dynamic programming table filling cell by cell', speed: 6,
      fields: [{ id: 'a', label: 'String A', value: 'ABCBDAB', w: 9 }, { id: 'b', label: 'String B', value: 'BDCABA', w: 9 }],
      random: () => { const g = n => Array.from({ length: n }, () => pick('ABCD'.split(''))).join(''); return { a: g(6 + Math.floor(Math.random() * 3)), b: g(5 + Math.floor(Math.random() * 3)) }; },
      parse(v) { const a = String(v.a).trim(), b = String(v.b).trim(); if (!a || !b) throw new Error('Enter two strings.'); if (a.length > 10 || b.length > 10) throw new Error('Keep each string to 10 characters.'); return { a: [...a], b: [...b] }; },
      pseudo: ['dp = (m+1) x (n+1) table of zeros', 'for i in 1..m:', '    for j in 1..n:', '        if A[i-1] == B[j-1]:', '            dp[i][j] = dp[i-1][j-1] + 1', '        else:', '            dp[i][j] = max(dp[i-1][j], dp[i][j-1])', 'walk back from dp[m][n] to read the answer'],
      legend: [['var(--gold)', 'Filling'], ['var(--red)', 'Depends on'], ['var(--slate)', 'Answer path']],
      frames({ a, b }) {
        const m = a.length, n = b.length, r = rec();
        const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(null));
        for (let i = 0; i <= m; i++) dp[i][0] = 0;
        for (let j = 0; j <= n; j++) dp[0][j] = 0;
        const S = x => ({ a, b, dp, ...x });
        r.p(S({}), 'Row 0 and column 0 are 0: an empty string shares nothing with anything.', 0);
        for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
          if (a[i - 1] === b[j - 1]) {
            dp[i][j] = dp[i - 1][j - 1] + 1;
            r.p(S({ cur: [i, j], dep: [[i - 1, j - 1]] }), `A[${i - 1}] = B[${j - 1}] = '${a[i - 1]}'. Match: diagonal + 1 = ${dp[i][j]}.`, 4);
          } else {
            dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
            r.p(S({ cur: [i, j], dep: [[i - 1, j], [i, j - 1]] }), `'${a[i - 1]}' ≠ '${b[j - 1]}'. Take the better of above (${dp[i - 1][j]}) and left (${dp[i][j - 1]}): ${dp[i][j]}.`, 6);
          }
        }
        const path = [];
        let i = m, j = n, res = '';
        while (i > 0 && j > 0) {
          path.push([i, j]);
          if (a[i - 1] === b[j - 1]) { res = a[i - 1] + res; r.p(S({ path, res }), `'${a[i - 1]}' matches here: it's part of the answer. Go diagonally.`, 7); i--; j--; }
          else if (dp[i - 1][j] >= dp[i][j - 1]) { r.p(S({ path, res }), 'No match: move toward the larger neighbour (up).', 7); i--; }
          else { r.p(S({ path, res }), 'No match: move toward the larger neighbour (left).', 7); j--; }
        }
        r.p(S({ path, res, fin: 1 }), `Longest common subsequence: "${res}" (length ${dp[m][n]}). ${m * n} cells, each O(1): O(m·n) total.`, -1);
        return r.fr;
      },
      draw(s, W, H) {
        const m = s.a.length, n = s.b.length;
        const size = Math.max(22, Math.min(46, (W - 30) / (n + 2), (H - 54) / (m + 2)));
        const x0 = (W - size * (n + 2)) / 2, y0 = 10;
        const has = (arr, i, j) => arr && arr.some(p => p[0] === i && p[1] === j);
        let out = '';
        s.b.forEach((ch, j) => (out += T(x0 + size * (j + 2.5), y0 + size * 0.62, ch, 'big')));
        s.a.forEach((ch, i) => (out += T(x0 + size * 0.5, y0 + size * (i + 2.62), ch, 'big')));
        for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
          const x = x0 + size * (j + 1), y = y0 + size * (i + 1), v = s.dp[i][j];
          let c = v == null ? 'dim' : 'def';
          if (has(s.path, i, j)) c = 'done';
          if (has(s.dep, i, j)) c = 'cmp';
          if (s.cur && s.cur[0] === i && s.cur[1] === j) c = 'act';
          out += `<rect class="cl cl-${c}" x="${x + 1}" y="${y + 1}" width="${size - 2}" height="${size - 2}" rx="4"/>`;
          if (v != null) out += T(x + size / 2, y + size / 2 + 5, v, FILLED.has(c) ? 'on' : '', 'middle', 'font-weight:600');
        }
        if (s.res != null) out += T(W / 2, H - 14, `Found so far: "${s.res}"`, 'big');
        return out;
      }
    },
    body: `<h2>Solve each small problem once</h2>
      <p>Dynamic programming applies when a problem breaks into overlapping subproblems and the best answer is built from best answers to those subproblems. Naive recursion recomputes the same subproblems exponentially many times; DP stores each result and reuses it.</p>
      <h3>Two ways to write it</h3>
      <ul><li><b>Top-down (memoization):</b> write the recursion, cache results in a dictionary. Easiest to get right.</li><li><b>Bottom-up (tabulation):</b> fill a table in an order where every dependency is already computed, as in the animation. No recursion depth limits, and often easy to shrink to one or two rows of memory.</li></ul>
      <h3>A recipe that works</h3>
      <ol><li>Define the state in words: <i>dp[i][j] = length of the LCS of the first i letters of A and the first j letters of B.</i></li><li>Write the transition: match → diagonal + 1; otherwise the max of dropping a letter from either string.</li><li>Set base cases: empty prefixes give 0.</li><li>Pick the fill order and read the answer from dp[m][n].</li></ol>
      <p class="key">Classic families: 1-D (climbing stairs, house robber, coin change), 2-D on two strings (LCS, edit distance), knapsack (take it or leave it), intervals (burst balloons) and DP on trees.</p>
      <p>A subsequence keeps order but may skip letters: "BCBA" is a subsequence of both "ABCBDAB" and "BDCABA". There can be several longest ones; the walk back finds one.</p>`,
    table: { title: 'Famous DP problems', head: ['Problem', 'State', 'Time'], mono: false, rows: [['Climbing stairs', 'dp[i] ways to step i', 'O(n)'], ['Coin change', 'dp[x] fewest coins for x', 'O(n·k)'], ['0/1 knapsack', 'dp[i][w] best value', 'O(n·W)'], ['LCS', 'dp[i][j] prefixes', 'O(m·n)'], ['Edit distance', 'dp[i][j] edits', 'O(m·n)'], ['Longest increasing subsequence', 'dp[i] ending at i', 'O(n²), or O(n log n) with binary search']] },
    practice: { items: ['Climbing Stairs', 'House Robber', 'Coin Change', 'Longest Increasing Subsequence', 'Longest Common Subsequence', 'Edit Distance', 'Partition Equal Subset Sum', 'Word Break'] },
    code: {
      title: 'LCS, bottom-up and top-down', src: `
from functools import lru_cache

def lcs(a, b):
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i - 1] == b[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    # walk back to recover one answer
    out, i, j = [], m, n
    while i and j:
        if a[i - 1] == b[j - 1]:
            out.append(a[i - 1]); i -= 1; j -= 1
        elif dp[i - 1][j] >= dp[i][j - 1]:
            i -= 1
        else:
            j -= 1
    return ''.join(reversed(out))

def lcs_len(a, b):
    @lru_cache(maxsize=None)
    def go(i, j):
        if i == len(a) or j == len(b):
            return 0
        if a[i] == b[j]:
            return 1 + go(i + 1, j + 1)
        return max(go(i + 1, j), go(i, j + 1))
    return go(0, 0)

print(lcs("ABCBDAB", "BDCABA"))   # BCBA` }
  });

  /* =====================================================================
     14. Backtracking: N-Queens
     ===================================================================== */
  add({
    id: 'backtracking', track: 'dsa', title: 'Recursion and backtracking', tags: 'n queens recursion backtracking permutations subsets',
    blurb: 'Place queens one row at a time and undo the moves that lead nowhere.',
    viz: {
      kind: 'frames', height: 440, alt: 'Queens being placed and removed on a chessboard', speed: 6,
      fields: [{ id: 'n', label: 'Board size (4–8)', value: '5', w: 4 }],
      options: [{ id: 'mode', label: 'Find', value: 'first', choices: [['first', 'First solution'], ['all', 'All solutions (up to 6×6)']] }],
      random: o => ({ n: String(4 + Math.floor(Math.random() * (o.mode === 'all' ? 3 : 5))) }),
      parse(v, o) { const n = ints(v.n, { max: 1, lo: 4, hi: 8 })[0]; if (o.mode === 'all' && n > 6) throw new Error('For all solutions use a board of 6 or less, or the animation runs for ages.'); return { n }; },
      pseudo: ['def solve(row):', '    if row == n: record solution; return', '    for col in range(n):', '        if attacked(row, col): continue', '        place queen at (row, col)', '        solve(row + 1)', '        remove queen       # backtrack'],
      legend: [['var(--gold)', 'Trying'], ['var(--red)', 'Attacked by'], ['var(--slate)', 'Queen placed']],
      frames({ n }, o) {
        const r = rec(), q = Array(n).fill(-1), sols = [];
        let stop = false, tries = 0;
        const S = x => ({ n, q, sols: sols.length, ...x });
        const attacker = (row, col) => { for (let rr = 0; rr < row; rr++) { const c = q[rr]; if (c === col || Math.abs(c - col) === row - rr) return [rr, c]; } return null; };
        r.p(S({}), `Place ${n} queens so no two share a row, column or diagonal. One queen per row, starting at row 0.`, 0);
        const solve = row => {
          if (stop) return;
          if (row === n) {
            sols.push(q.slice());
            r.p(S({ win: 1 }), `Solution ${sols.length}: columns ${q.join(', ')} for rows 0 to ${n - 1}.`, 1);
            if (o.mode === 'first') stop = true;
            return;
          }
          for (let c = 0; c < n && !stop; c++) {
            tries++;
            const at = attacker(row, c);
            if (at) { r.p(S({ tr: [row, c], bad: at }), `Row ${row}, col ${c}: attacked by the queen at (${at[0]}, ${at[1]}). Skip.`, 3); continue; }
            q[row] = c;
            r.p(S({ tr: [row, c] }), `Row ${row}, col ${c} is safe. Place a queen and move to row ${row + 1}.`, 4);
            const had = sols.length;
            solve(row + 1);
            if (stop) return;
            q[row] = -1;
            r.p(S({ back: [row, c] }), sols.length > had ? `Every board with a queen at (${row}, ${c}) has been tried. Remove it and look for more solutions.` : `Nothing below worked with a queen at (${row}, ${c}). Remove it and move on.`, 6);
          }
        };
        solve(0);
        r.p(S({ win: sols.length > 0, fin: 1 }), o.mode === 'first' ? `Found a solution after trying ${tries} squares. Trying every board with one queen per row would mean ${n ** n} boards.` : `${sols.length} solutions for n = ${n}, ${tries} squares tried.`, -1);
        return r.fr;
      },
      draw(s, W, H) {
        const n = s.n, size = Math.min((W - 40) / n, (H - 50) / n, 64), x0 = (W - size * n) / 2, y0 = 12;
        let out = '';
        for (let rr = 0; rr < n; rr++) for (let c = 0; c < n; c++) {
          const x = x0 + c * size, y = y0 + rr * size;
          out += `<rect x="${x}" y="${y}" width="${size}" height="${size}" style="fill:${(rr + c) % 2 ? 'var(--panel)' : 'var(--node)'};stroke:var(--line)"/>`;
        }
        const queen = (rr, c, cls) => { const x = x0 + c * size + size / 2, y = y0 + rr * size + size / 2, k = size * 0.32; return `<path class="${cls}" d="M${x - k} ${y + k * .7}h${2 * k}l${k * .25} ${-k * 1.3}-${k * .6} ${k * .55}-${k * .4} ${-k * .95}-${k * .25} ${k * .95}-${k * .25} ${-k * .95}-${k * .4} ${k * .95}-${k * .6} ${-k * .55}z"/><circle class="${cls}" cx="${x}" cy="${y - k * .95}" r="${k * .18}"/>`; };
        s.q.forEach((c, rr) => { if (c >= 0 && !(s.tr && s.tr[0] === rr)) out += queen(rr, c, s.bad && s.bad[0] === rr ? 'f-cmp' : 'f-done'); });
        if (s.tr) out += `<rect x="${x0 + s.tr[1] * size + 2}" y="${y0 + s.tr[0] * size + 2}" width="${size - 4}" height="${size - 4}" rx="4" style="fill:none;stroke:var(--gold);stroke-width:3"/>` + queen(s.tr[0], s.tr[1], s.bad ? 'f-dim' : 'f-act');
        if (s.bad) {
          const ax = x0 + s.bad[1] * size + size / 2, ay = y0 + s.bad[0] * size + size / 2, bx = x0 + s.tr[1] * size + size / 2, by = y0 + s.tr[0] * size + size / 2;
          out += `<line class="ln-hot" x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" style="stroke-dasharray:6 5"/>`;
        }
        if (s.back) out += `<rect x="${x0 + s.back[1] * size + 3}" y="${y0 + s.back[0] * size + 3}" width="${size - 6}" height="${size - 6}" rx="4" style="fill:none;stroke:var(--red);stroke-width:3;stroke-dasharray:5 4"/>`;
        out += T(W / 2, H - 12, `Solutions found: ${s.sols}`, 'big');
        return out;
      }
    },
    body: `<h2>Choose, explore, un-choose</h2>
      <p>Backtracking builds a solution one decision at a time. After each choice it recurses; if the partial solution can't possibly work, it returns early and undoes the choice. It's a depth-first search over the tree of all decisions, with branches cut off as soon as they break a rule.</p>
      <h3>The template</h3>
      <ol><li>If the current state is complete, record it.</li><li>For each possible next choice: skip it if it breaks a constraint, otherwise apply it, recurse, and undo it.</li></ol>
      <p>Undoing is what lets one shared board (or list, or set) serve the whole search, instead of copying it at every level.</p>
      <h3>Recursion in one paragraph</h3>
      <p>A recursive function needs a base case that stops, and a step that moves toward it. Each call gets its own frame on the call stack holding its local variables, which is why deep recursion can overflow (Python's default limit is about 1,000 frames).</p>
      <p class="key">Pruning is everything. There are about 4.4 billion ways to put 8 queens on a chessboard. One queen per row cuts that to 8⁸, about 17 million. Checking attacks as you go finds the first solution after placing 113 queens, and all 92 after about 2,000.</p>
      <h3>Same shape, different problems</h3>
      <p>Subsets (take or skip each item), permutations (pick an unused item), combination sum, word search on a grid, Sudoku and N-Queens all use this template.</p>`,
    table: { title: 'Typical costs', head: ['Problem', 'Time'], rows: [['Subsets', 'O(n · 2ⁿ)'], ['Permutations', 'O(n · n!)'], ['N-Queens', 'O(n!)'], ['Word search (grid m×n, word L)', 'O(m·n·3ᴸ)'], ['Sudoku', 'O(9^empty) worst']] },
    practice: { items: ['Subsets', 'Permutations', 'Combination Sum', 'Letter Combinations of a Phone Number', 'Word Search', 'Palindrome Partitioning', 'N-Queens', 'Sudoku Solver'] },
    code: {
      title: 'N-Queens and subsets', src: `
def n_queens(n):
    cols, diag, anti = set(), set(), set()
    board, out = [-1] * n, []

    def solve(row):
        if row == n:
            out.append(board[:])
            return
        for c in range(n):
            if c in cols or row - c in diag or row + c in anti:
                continue                      # attacked: prune
            cols.add(c); diag.add(row - c); anti.add(row + c)
            board[row] = c
            solve(row + 1)
            cols.remove(c); diag.remove(row - c); anti.remove(row + c)

    solve(0)
    return out

def subsets(items):
    out, cur = [], []
    def go(i):
        if i == len(items):
            out.append(cur[:]); return
        cur.append(items[i]); go(i + 1)       # take it
        cur.pop();            go(i + 1)       # leave it
    go(0)
    return out

print(len(n_queens(8)))   # 92` }
  });
})();
