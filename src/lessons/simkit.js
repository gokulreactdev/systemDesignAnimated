import { App } from '../registry.js';
/* Shared toolkit for live simulations (system design, web and mobile lessons).
   A simulation keeps its own Clock, moves packets with Net, draws a flat SVG with box/line/T,
   and describes a 3D scene with node3/edge3 placed by map3. */
const { esc } = App;
/* ---------- engine ---------- */
function Clock() {
  const q = [];
  let t = 0;
  return {
    get t() { return t; },
    after(ms, fn) { q.push({ at: t + ms, fn }); },
    tick(dt) {
      t += dt;
      for (let i = 0; i < q.length; i++) if (q[i].at <= t) { const e = q.splice(i, 1)[0]; i--; e.fn(); }
    }
  };
}
function Net() {
  const ps = [];
  return {
    ps,
    send(a, b, o = {}) { const p = { a, b, t: 0, dur: o.dur || 600, cls: o.cls || 'pk', label: o.label || '', done: o.done, drop: o.drop }; ps.push(p); return p; },
    tick(dt) {
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.t += dt;
        if (p.t >= (p.drop ? p.dur * p.drop : p.dur)) { ps.splice(i, 1); if (p.done) p.done(p); }
      }
    },
    pk3(P3) {
      return ps.map(p => {
        const k = Math.min(1, p.t / p.dur), e = k < .5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2;
        const A = P3(p.a), Bp = P3(p.b);
        return { p: [A[0] + (Bp[0] - A[0]) * e, 0.42 + Math.sin(Math.PI * e) * 0.5, A[2] + (Bp[2] - A[2]) * e], c: PK3[p.cls] || 'red', label: p.label };
      });
    },
    draw(P) {
      return ps.map(p => {
        const k = Math.min(1, p.t / p.dur), e = k < .5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2;
        const A = P(p.a), Bp = P(p.b), x = A.x + (Bp.x - A.x) * e, y = A.y + (Bp.y - A.y) * e;
        return `<circle class="${p.cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>` + (p.label ? `<text class="pl halo" x="${x.toFixed(1)}" y="${(y - 12).toFixed(1)}" text-anchor="middle">${esc(p.label)}</text>` : '');
      }).join('');
    }
  };
}
const nodeW = (W, min = 92) => Math.max(Math.min(min, W / 4.3), Math.min(132, W * 0.16));
const mapper = (W, H, w, top = 36, bottom = 36) => n => ({ x: w / 2 + 10 + n.x * (W - w - 20), y: top + n.y * (H - top - bottom) });
const T = (x, y, s, cls = '', anchor = 'middle', style = '') => `<text class="${cls}" x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" text-anchor="${anchor}"${style ? ` style="${style}"` : ''}>${esc(s)}</text>`;
function box(n, c, w, h = 50) {
  const x = c.x - w / 2, y = c.y - h / 2;
  return `<g class="nd ${n.cls || ''}" data-id="${n.id}"${n.click ? ' data-click="1"' : ''}><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="8"/>` +
    T(c.x, n.sub ? c.y - 3 : c.y + 5, n.label, 'nl') + (n.sub ? T(c.x, c.y + 15, n.sub, 'ns') : '') + '</g>';
}
const line = (A, Bp, cls = '') => `<line class="edge ${cls}" x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${Bp.x.toFixed(1)}" y2="${Bp.y.toFixed(1)}"/>`;
const kpi = (label, val, cls = '') => `<div class="kpi ${cls}"><span>${label}</span><b>${esc(val)}</b></div>`;
const meter = (label, frac, val, red, col) => `<div class="meter"><span>${label}</span><div class="tr"><i class="${red ? 'r' : ''}" style="width:${Math.max(0, Math.min(100, frac * 100)).toFixed(1)}%${col ? ';background:' + col : ''}"></i></div><b>${esc(val)}</b></div>`;
const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pctl = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const zipf = (n, s = 1.1) => { const w = Array.from({ length: n }, (_, i) => 1 / (i + 1) ** s), tot = w.reduce((a, b) => a + b, 0); return () => { let r = Math.random() * tot; for (let i = 0; i < n; i++) { r -= w[i]; if (r <= 0) return i; } return n - 1; }; };
const spark = (vals, max) => {
  const m = Math.max(max || 1, ...vals), n = vals.length;
  const pts = vals.map((v, i) => `${(i / Math.max(1, n - 1) * 300).toFixed(1)},${(54 - v / m * 50).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 300 56" preserveAspectRatio="none"><line class="base" x1="0" x2="300" y1="54" y2="54"/><polyline points="${pts}"/></svg>`;
};


/* ---------- 3D: the same simulations on a floor in world units ---------- */
const PK3 = { pk: 'slate', 'pk-r': 'red', 'pk-g': 'gold', 'pk-x': 'red' };
const nw3 = W => Math.max(1.7, Math.min(2.6, W * 0.16));
const map3 = (W, DD, o = {}) => {
  const w = nw3(W), ml = w / 2 + 0.3 + (o.l || 0), mr = w / 2 + 0.3 + (o.r || 0), mt = 0.75 + (o.t || 0), mb = 0.75 + (o.b || 0);
  return n => [-W / 2 + ml + n.x * (W - ml - mr), 0, -DD / 2 + mt + n.y * (DD - mt - mb)];
};
const ROLE3 = { prim: 'slate', hot: 'red', down: 'dim', soft: 'dim' };
const node3 = (n, P3, w) => {
  const cls = n.cls || '';
  // `device` asks the stage for the object that fits this label; `aside` moves it left to leave room for a stack
  return { t: 'block', k: 'n-' + n.id, p: P3(n), s: [w, 0.6, 1.15], device: n.kind || true, aside: n.aside, down: cls === 'down' || cls === 'soft', hot: cls === 'hot', c: ROLE3[cls] || 'node', label: n.label, sub: n.sub || undefined,
    tc: cls === 'down' ? 'red' : undefined, stc: cls === 'down' ? 'red' : undefined, pick: !!n.click, pid: n.id, glow: cls === 'hot' };
};
const edge3 = (a, b, cls = '') => {
  const dashed = cls === 'cut' || cls === 'dash';
  return { t: 'link', k: `e-${a.id}-${b.id}${dashed ? '-d' : ''}`, from: 'n-' + a.id, to: 'n-' + b.id, ya: 0.06, yb: 0.06,
    c: cls === 'hot' ? 'cmp' : cls === 'cut' ? 'red' : 'line', dashed, w: cls === 'hot' ? 3.4 : 2.2 };
};

export { Clock, Net, nodeW, mapper, T, box, line, kpi, meter, avg, pctl, pick, zipf, spark, PK3, nw3, map3, ROLE3, node3, edge3 };

/* Call on a sim lesson object before App.add(lesson): turns on the 3D stage (the sim must
   provide scene() and packets()) and draws node boxes above packets in the flat view. */
const NODE_RE = /<g class="nd[^"]*"[^>]*>[\s\S]*?<\/g>/g;
export function sim3d(lesson) {
  const v = lesson.viz, mount = v.mount;
  v.scene3d = true;
  v.mount = api => {
    const sim = mount(api), draw = sim.draw;
    sim.draw = (W, H) => { const s = draw(W, H), nodes = s.match(NODE_RE) || []; return s.replace(NODE_RE, '') + nodes.join(''); };
    return sim;
  };
  return lesson;
}
