import { App } from '../registry.js';
import { Clock, Net, nodeW, mapper, T, box, line, kpi, nw3, map3, node3, edge3, sim3d } from './simkit.js';
/* Moving Parts: frontend system design lessons on rendering strategies, the critical
   rendering path with Core Web Vitals, and bundles with HTTP caching.
   Each simulation computes a page-load timeline from its settings (in page milliseconds),
   then plays it back slowed down so you can follow every request. */
(() => {
  'use strict';
  const { add, esc, ctl } = App;
  const { R, S, B, C } = ctl;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const f1 = v => (+v).toFixed(1);
  const fmt = ms => (!isFinite(ms) ? 'never' : ms >= 1000 ? (ms / 1000).toFixed(ms >= 10000 ? 0 : 1) + ' s' : Math.round(ms) + ' ms');
  const fmtKB = kb => (kb >= 1000 ? (kb / 1000).toFixed(2) + ' MB' : kb >= 10 ? Math.round(kb) + ' KB' : kb.toFixed(1) + ' KB');
  /* Good / needs improvement / poor, with the published thresholds passed in. */
  const rate = (v, good, poor) => (v == null ? '' : v <= good ? 'good' : v > poor ? 'poor' : 'ni');
  const WORD = { good: 'good', ni: 'needs work', poor: 'poor' };
  const vk = (label, val, r) => `<div class="kpi${r === 'good' ? ' good' : r === 'poor' ? ' bad' : ''}"><span>${label}${r ? ': ' + WORD[r] : ''}</span><b${r === 'ni' ? ' style="color:var(--gold)"' : ''}>${esc(val)}</b></div>`;
  /* Remove page packets but keep long-lived ones (marked keep) such as a rebuild in progress. */
  const clearPage = net => { for (let j = net.ps.length - 1; j >= 0; j--) if (!net.ps[j].keep) net.ps.splice(j, 1); };
  const hotEdge = (net, a, b) => net.ps.some(q => (q.a.id === a && q.b.id === b) || (q.a.id === b && q.b.id === a));
  /* A small timeline drawn in the side panel: rows of [label, [[start, end, colour, opacity]]]. */
  function lanes(rows, total, p, marks = []) {
    const L = 54, Wd = 300, rh = 15, H = rows.length * rh + 4 + 12 * Math.max(1, marks.length), sx = t => L + (Wd - L - 4) * clamp(t / total, 0, 1);
    let s = `<svg viewBox="0 0 ${Wd} ${H}" style="width:100%;max-width:340px;height:auto;display:block;margin:6px 0" role="img" aria-label="Timeline">`;
    rows.forEach(([lab, segs], i) => {
      const y = i * rh + 2;
      s += `<text x="0" y="${y + 10}" style="font-size:11px;fill:var(--muted)">${esc(lab)}</text><rect x="${L}" y="${y + 1}" width="${Wd - L - 4}" height="${rh - 4}" rx="2" style="fill:var(--panel)"/>`;
      segs.forEach(([a, b, col, op]) => { if (a < Math.min(b, p)) s += `<rect x="${f1(sx(a))}" y="${y + 1}" width="${f1(Math.max(1.5, sx(Math.min(b, p)) - sx(a)))}" height="${rh - 4}" rx="2" style="fill:${col};opacity:${op ?? 1}"/>`; });
    });
    const yb = rows.length * rh + 2;
    marks.forEach(([t, lab, col], n) => { if (t <= p && isFinite(t)) s += `<line x1="${f1(sx(t))}" x2="${f1(sx(t))}" y1="0" y2="${yb + n * 12}" style="stroke:${col};stroke-width:1.5"/><text x="${f1(Math.min(Wd - 22, sx(t)))}" y="${yb + 11 + n * 12}" text-anchor="middle" style="font-size:11px;font-weight:600;fill:${col}">${esc(lab)}</text>`; });
    s += `<line x1="${f1(sx(p))}" x2="${f1(sx(p))}" y1="0" y2="${yb}" style="stroke:var(--ink);stroke-width:1;stroke-dasharray:2 2"/>`;
    return s + '</svg>';
  }

  /* =====================================================================
     1. Rendering strategies: CSR, SSR, SSG and streaming SSR
     ===================================================================== */
  const NETS = { fast: { rtt: 40, bw: 5 }, mob: { rtt: 150, bw: 1.2 }, slow: { rtt: 400, bw: 0.05 } };
  const ORIGIN = 80; // extra round trip from the CDN edge to the app server's region
  const STRAT = { csr: 'CSR', ssr: 'SSR', ssg: 'SSG', stream: 'Streaming SSR' };
  /* Screen states: colour role, subtitle. */
  const SCR = { blank: ['dim', 'blank'], shell: ['gold', 'skeleton only'], 'shell-live': ['gold', 'skeleton, clickable'], content: ['slate', 'content, not clickable'], live: ['slate', 'content, clickable'] };

  function planRender(s, o) {
    const { rtt: r, bw } = NETS[o.net], a = o.api, J = o.js, exec = J * 1.6, hyd = J * 1.6 + 60;
    const ev = [], m = {};
    const pk = (at, end, f, t, cls, label) => ev.push({ at, end, pk: true, f, t, cls, label });
    const st = (at, k, v) => ev.push({ at, k, v });
    const go = 2 * r, ow = r / 2, oo = (r + ORIGIN) / 2; // connection setup, one way to the edge, one way to the origin
    /* The app server is down: the request fails and the load ends there. */
    const noServer = (t, msg) => {
      ev.push({ at: t, end: t + 2 * oo, pk: true, f: 'br', t: 'app', cls: 'pk-x', label: 'no answer', drop: .9 });
      st(t + 2 * oo, 'br', 'request failed');
      ev.push({ at: t + 2 * oo, k: 'say', v: msg, bad: true });
      m.end = t + 2 * oo + 400;
    };
    st(0, 'br', 'connecting');
    st(go, 'br', 'requesting');
    const getJs = t0 => {
      pk(t0, t0 + ow, 'br', 'cdn', 'pk-r', 'GET app.js');
      const d = t0 + 2 * ow + 5 + J / bw;
      pk(t0 + ow + 5, d, 'cdn', 'br', 'pk', `app.js ${J} KB`);
      st(t0, 'br', 'loading JS');
      return d;
    };
    const hydrate = (h, jd, say) => {
      const hs = Math.max(jd, h);
      st(hs, 'br', 'hydrating');
      m.tti = hs + hyd;
      st(m.tti, 'scr', 'live'); st(m.tti, 'br', 'interactive');
      st(m.tti, 'say', say);
    };
    if (s === 'csr') {
      pk(go, go + ow, 'br', 'cdn', 'pk-r', 'GET /');
      m.ttfb = go + 2 * ow + 5;
      const h = m.ttfb + 5 / bw;
      pk(go + ow + 5, h, 'cdn', 'br', 'pk', 'empty HTML');
      st(h, 'say', 'The HTML is an empty div and a script tag. The screen stays blank until the JavaScript bundle downloads and runs.');
      const jd = getJs(h);
      st(jd, 'br', 'running JS');
      m.fcp = jd + exec;
      st(m.fcp, 'scr', 'shell'); st(m.fcp, 'br', 'fetching data');
      st(m.fcp, 'say', 'The app rendered a loading skeleton and only now asks the API for data: a second round trip that could not start earlier.');
      const q = m.fcp;
      m.cpu = 0;
      if (o.down) {
        noServer(q, 'The app itself came from the CDN, so a skeleton shows. The data has to come from the app server, which is down, so the skeleton never fills in.');
        m.lcp = m.tti = Infinity;
      } else {
        pk(q, q + oo, 'br', 'app', 'pk-r', 'GET /api');
        st(q + oo, 'app', 'wait for API');
        pk(q + oo, q + oo + a / 2, 'app', 'apis', 'pk-r', 'query');
        pk(q + oo + a / 2, q + oo + a, 'apis', 'app', 'pk', 'rows');
        st(q + oo + a + 5, 'app', 'idle');
        const dd = q + 2 * oo + a + 5 + 4 / bw;
        pk(q + oo + a + 5, dd, 'app', 'br', 'pk', 'JSON');
        m.lcp = m.tti = dd + 30;
        st(m.lcp, 'scr', 'live'); st(m.lcp, 'br', 'interactive');
        st(m.lcp, 'say', 'Data arrived and the content renders, already interactive. The server only served files and JSON, but the user waited through three trips in a row.');
      }
    } else if (s === 'ssg') {
      pk(go, go + ow, 'br', 'cdn', 'pk-r', 'GET /');
      m.ttfb = go + 2 * ow + 5;
      const h = m.ttfb + 40 / bw;
      pk(go + ow + 5, h, 'cdn', 'br', 'pk', 'prebuilt HTML');
      st(m.ttfb, 'say', 'The CDN edge answers with HTML that was rendered at build time. No server work per request, so the first byte is as fast as it gets.');
      m.fcp = m.lcp = h + 20;
      st(m.fcp, 'scr', 'content'); st(m.fcp, 'br', 'waiting for JS');
      st(m.fcp, 'say', () => `Content is visible early, but its data is as old as the last build (${fmtAge(o.age())}). Press Rebuild static pages to refresh it.`);
      hydrate(h, getJs(m.ttfb + 5), 'Hydration finished. Static pages suit content that is the same for every visitor and changes rarely.');
      m.cpu = 0;
    } else if (o.down) {
      noServer(go, 'The app server builds this page on every request, and it is down. Not one byte arrives, so the screen stays blank.');
      m.ttfb = m.fcp = m.lcp = m.tti = Infinity;
      m.cpu = 0;
    } else if (s === 'ssr') {
      pk(go, go + oo, 'br', 'app', 'pk-r', 'GET /');
      const t = go + oo;
      st(t, 'app', 'wait for API');
      st(t, 'say', 'The server cannot send a single byte until the API answers and the page is rendered. Slow data means a slow first byte.');
      pk(t, t + a / 2, 'app', 'apis', 'pk-r', 'query');
      pk(t + a / 2, t + a, 'apis', 'app', 'pk', 'rows');
      st(t + a, 'app', 'rendering');
      const sent = t + a + 50;
      st(sent, 'app', 'idle');
      m.ttfb = sent + oo;
      const h = m.ttfb + 40 / bw;
      pk(sent, h, 'app', 'br', 'pk', 'full HTML');
      m.fcp = m.lcp = h + 20;
      st(m.fcp, 'scr', 'content'); st(m.fcp, 'br', 'waiting for JS');
      st(m.fcp, 'say', 'The full HTML arrived, so the content shows at once. Clicks do nothing yet: the JavaScript still has to download and hydrate the page.');
      hydrate(h, getJs(m.ttfb + 5), 'Hydration finished: event handlers are attached and the page responds to clicks.');
      m.cpu = 50;
    } else {
      pk(go, go + oo, 'br', 'app', 'pk-r', 'GET /');
      const t = go + oo, sh = t + 10;
      st(t, 'app', 'sending shell');
      m.ttfb = sh + oo;
      const shd = m.ttfb + 8 / bw;
      pk(sh, shd, 'app', 'br', 'pk', 'shell');
      m.fcp = shd + 20;
      st(m.fcp, 'scr', 'shell');
      st(m.fcp, 'say', 'The server flushed the shell straight away, before the data was ready. The header and a skeleton paint early.');
      pk(t, t + a / 2, 'app', 'apis', 'pk-r', 'query');
      pk(t + a / 2, t + a, 'apis', 'app', 'pk', 'rows');
      st(t + 12, 'app', 'wait for API');
      st(t + a, 'app', 'render chunk');
      const cs = t + a + 40, cd = cs + oo + 32 / bw;
      st(cs, 'app', 'idle');
      pk(cs, cd, 'app', 'br', 'pk', 'late chunk');
      m.lcp = cd + 20;
      const jd = getJs(m.ttfb + 5), shellLive = Math.max(jd, shd) + J * 1.6 + 20;
      if (shellLive < m.lcp) { st(shellLive, 'scr', 'shell-live'); st(shellLive, 'br', 'shell live'); }
      st(m.lcp, 'scr', 'content');
      st(m.lcp, 'say', 'The slow part arrived later in the same response, as an HTML chunk with a tiny inline script that puts it in place.');
      m.tti = Math.max(shellLive, m.lcp) + 40;
      st(m.tti, 'scr', 'live'); st(m.tti, 'br', 'interactive');
      st(m.tti, 'say', 'Hydration finished, one section at a time. Streaming fixes the slow first byte of SSR, but the server still renders every request.');
      m.cpu = 50;
    }
    ev.sort((x, y) => x.at - y.at);
    return { ev, m, total: m.end || Math.max(m.tti, m.lcp) };
  }
  const fmtAge = mins => (mins < 1 ? 'just now' : mins < 60 ? Math.floor(mins) + ' min ago' : (mins / 60).toFixed(1) + ' h ago');

  add(sim3d({
    id: 'web-rendering', track: 'web', title: 'Rendering: CSR, SSR, SSG and streaming',
    tags: 'csr ssr ssg isr streaming hydration ttfb fcp lcp server side rendering static generation edge',
    blurb: 'Choose where the HTML is built and watch the screen go from blank to visible to interactive, and what each choice costs the server.',
    viz: {
      kind: 'sim', height: 440, panel: 'Page load', alt: 'A browser loading one page from a CDN edge, an app server and an API under four rendering strategies',
      intro: 'Client-side rendering: the browser gets an almost empty page and builds everything itself. Switch the strategy and compare the numbers.',
      legend: [['var(--red)', 'Request'], ['var(--slate)', 'Response: HTML, JS or data'], ['var(--gold)', 'Build-time work (static generation)']],
      mount(api) {
        const clk = Clock(), net = Net();
        const N = {
          scr: { id: 'scr', label: 'Screen', x: 0, y: 0, click: true }, br: { id: 'br', label: 'Browser', x: 0, y: 1, click: true },
          cdn: { id: 'cdn', label: 'CDN edge', x: .5, y: 0 }, app: { id: 'app', label: 'App server', x: .5, y: 1, click: true },
          bld: { id: 'bld', label: 'Build step', x: 1, y: 0, click: true }, apis: { id: 'apis', label: 'API / DB', x: 1, y: 1, click: true }
        };
        const E = [['scr', 'br'], ['br', 'cdn'], ['br', 'app'], ['app', 'apis'], ['bld', 'cdn'], ['bld', 'apis']];
        let strat = 'csr', age = 150, building = false, bst = 'idle', P = null, all = {}, i = 0, p = 0, f = 1, state = {};
        let clicks = 0, lostClicks = 0, tapped = null;
        const o = { net: 'mob', js: 300, api: 400, down: false, age: () => age };
        const INTRO = {
          csr: 'CSR: the server sends an empty page; the browser downloads JavaScript, then fetches data, then renders.',
          ssr: 'SSR: the server fetches data and renders full HTML for every request, then the browser hydrates it.',
          ssg: 'SSG: pages were rendered once at build time and sit on the CDN as plain files.',
          stream: 'Streaming SSR: the server sends the page shell at once and streams slow sections as their data arrives.'
        };
        api.controls(S('strat', 'Strategy', [['csr', 'Client-side rendering (CSR)'], ['ssr', 'Server-side rendering (SSR)'], ['ssg', 'Static generation (SSG) on a CDN'], ['stream', 'Streaming SSR']], 'csr') +
          S('net', 'Network', [['fast', 'Fast broadband'], ['mob', '4G phone'], ['slow', 'Slow 3G']], 'mob') +
          R('js', 'JS bundle', 50, 800, 50, 300, ' KB') + R('api', 'API latency', 50, 1500, 50, 400, ' ms') +
          B('go', 'Reload page', true) + B('build', 'Rebuild static pages'), (k, v) => {
          if (k === 'strat') { strat = v; clicks = lostClicks = 0; start(); api.say(INTRO[v]); }
          else if (k === 'net') { o.net = v; start(); }
          else if (k === 'js' || k === 'api') { o[k] = +v; start(); }
          else if (k === 'go') start();
          else if (k === 'build') rebuild();
        });
        function start() {
          P = planRender(strat, o);
          Object.keys(STRAT).forEach(s => (all[s] = planRender(s, o).m));
          i = 0; p = 0; f = clamp(7500 / P.total, 0.7, 7);
          clearPage(net);
          state = { scr: 'blank', br: 'connecting', app: 'idle' };
        }
        function rebuild() {
          if (building) { api.say('A rebuild is already running. New files reach the CDN when it finishes.'); return; }
          building = true; bst = 'querying data';
          api.say('Rebuilding: the build step queries the API, renders every page to HTML and uploads the files to the CDN. Visitors see new data only after this finishes.');
          net.send(N.bld, N.apis, { dur: 700, cls: 'pk-g', label: 'query', done: () => {
            net.send(N.apis, N.bld, { dur: 700, cls: 'pk-g', label: 'data', done: () => {
              bst = 'rendering pages';
              clk.after(900, () => {
                bst = 'uploading';
                net.send(N.bld, N.cdn, { dur: 800, cls: 'pk-g', label: 'HTML files', done: () => {
                  building = false; age = 0; bst = 'idle';
                  api.say('New HTML files are on the CDN. The next page view shows fresh data, still with no server work per request.');
                } }).keep = true;
              });
            } }).keep = true;
          } }).keep = true;
        }
        /* The reader clicks the page: it only answers if its JavaScript is attached. */
        function clickPage() {
          const ok = state.scr === 'live' || state.scr === 'shell-live';
          clicks++; if (!ok) lostClicks++;
          tapped = { ok, until: clk.t + 1300 };
          api.say({
            blank: 'The screen is still blank, so there is nothing to click.',
            shell: 'Only a skeleton is on the screen. The click does nothing.',
            content: 'You can read the page, but its JavaScript is not attached yet. The click is lost.',
            'shell-live': 'The header already answers clicks. The rest of the page is still on its way.',
            live: 'The page answers at once: its JavaScript is attached.'
          }[state.scr], !ok);
        }
        start();
        const subs = () => {
          N.scr.sub = SCR[state.scr][1];
          N.br.sub = state.br;
          N.cdn.sub = strat === 'ssg' ? 'HTML + JS files' : 'JS files';
          N.app.sub = o.down ? (strat === 'ssg' ? 'down, not needed' : 'down') : strat === 'ssg' ? 'not used' : strat === 'csr' && state.app === 'idle' ? 'JSON API only' : state.app;
          N.app.cls = o.down ? 'down' : strat === 'ssg' ? 'soft' : state.app !== 'idle' ? 'hot' : '';
          N.bld.sub = building ? bst : 'built ' + fmtAge(age);
          N.bld.cls = building ? 'hot' : strat === 'ssg' ? '' : 'soft';
          N.apis.sub = o.api + ' ms each';
        };
        const eCls = (a, b) => (hotEdge(net, a, b) ? 'hot' : a === 'br' && b === 'app' && o.down ? 'cut' : a === 'bld' ? 'dash' : '');
        const clockTxt = () => 't = ' + fmt(Math.min(p, P.total));
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt); age += dt / 1000;
            p += dt / f;
            const L = P.ev;
            while (i < L.length && L[i].at <= p) {
              const e = L[i++];
              if (e.pk) net.send(N[e.f], N[e.t], { dur: Math.max(300, (e.end - e.at) * f), cls: e.cls, label: e.label, drop: e.drop });
              else if (e.k === 'say') api.say(typeof e.v === 'function' ? e.v() : e.v, !!e.bad);
              else state[e.k] = e.v;
            }
            if (p > P.total + 2600 / f) start();
          },
          hands: () => [
            { id: 'scr', do: state.scr === 'blank' ? 'Click the blank screen' : 'Click the page' },
            { id: 'br', do: 'Reload the page' },
            { id: 'app', do: o.down ? 'Start the app server' : 'Take the app server down' },
            { id: 'apis', do: o.api >= 1000 ? 'Make the API fast' : 'Make the API slow' },
            { id: 'bld', do: 'Rebuild the static pages' }
          ],
          click(id) {
            if (id === 'scr') clickPage();
            if (id === 'br') { start(); api.say('The page loads again from the start.'); }
            if (id === 'bld') rebuild();
            if (id === 'apis') {
              o.api = o.api >= 1000 ? 400 : 1500; api.set('api', o.api); start();
              api.say(strat === 'ssg' ? `The API now takes ${o.api} ms. A static page does not ask it for anything, so this load does not change.` : `The API now takes ${o.api} ms to answer. Compare when the content shows under each strategy.`, o.api > 1000);
            }
            if (id === 'app') {
              o.down = !o.down; start();
              api.say(!o.down ? 'The app server is running again.' : strat === 'ssg' ? 'The app server is down, and nobody notices: the CDN has the finished page.' : 'The app server is down. The page loads again: see how far it gets.', o.down);
            }
          },
          scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD);
            subs();
            const items = E.map(([a, b]) => edge3(N[a], N[b], eCls(a, b)));
            Object.values(N).forEach(n => {
              const it = node3(n, P3, w);
              if (n.id === 'scr') { it.c = SCR[state.scr][0]; it.glow = state.scr === 'live' || state.scr === 'shell-live'; if (tapped && tapped.until > clk.t) Object.assign(it, { top: tapped.ok ? 'it answers' : 'no reaction', topc: tapped.ok ? 'slate' : 'red', topy: 1.35, ts: 0.28 }); }
              items.push(it);
            });
            const a = P3(N.scr), b = P3(N.br);
            items.push({ t: 'text', k: 'clock', p: [a[0] + 0.15, 0.02, a[2] + (b[2] - a[2]) * 0.32], text: clockTxt(), size: 0.26, c: 'ink', flat: true, ax: 'left' });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 112), Pm = mapper(W, H, w, 34, 34);
            subs();
            let out = '';
            E.forEach(([a, b]) => (out += line(Pm(N[a]), Pm(N[b]), eCls(a, b))));
            Object.values(N).forEach(n => {
              if (n.id !== 'scr') { out += box(n, Pm(n), w); return; }
              const c = Pm(n), col = SCR[state.scr][0], lit = col !== 'dim', fill = lit ? `var(--${col})` : 'var(--panel2)';
              if (tapped && tapped.until > clk.t) out += T(c.x + w / 2 + 6, c.y - 14, tapped.ok ? 'it answers' : 'no reaction', 'pl halo', 'start', tapped.ok ? '' : 'fill:var(--red)');
              out += `<g class="nd" data-id="scr" data-click="1"><rect x="${f1(c.x - w / 2)}" y="${f1(c.y - 25)}" width="${f1(w)}" height="50" rx="8" style="fill:${fill};stroke:${lit ? fill : 'var(--line)'}"/>` +
                T(c.x, c.y - 3, n.label, 'nl' + (lit ? ' on' : '')) + T(c.x, c.y + 15, n.sub, 'ns', 'middle', lit ? 'fill:var(--on)' : '') + '</g>';
            });
            const a = Pm(N.scr), b = Pm(N.br);
            out += T(a.x + 10, a.y + (b.y - a.y) * 0.4, clockTxt(), 'pl halo', 'start');
            return out + net.draw(Pm);
          },
          stats() {
            const m = P.m, at = (t, r) => (p >= t ? [fmt(t), r] : isFinite(t) || p < P.total ? ['...', ''] : ['never', 'poor']);
            const k1 = at(m.ttfb, rate(m.ttfb, 800, 1800)), k2 = at(m.fcp, rate(m.fcp, 1800, 3000)), k3 = at(m.lcp, rate(m.lcp, 2500, 4000)), k4 = at(m.tti, '');
            const t1 = m.fcp, t2 = m.lcp, t3 = m.tti, tot = P.total * 1.06;
            const firstSeg = strat === 'csr' || strat === 'stream' ? 'var(--gold)' : 'var(--slate)';
            const strip = lanes([
              ['Screen', [[t1, t2, firstSeg, strat === 'csr' || strat === 'stream' ? 1 : .45], [t2, t3, 'var(--slate)', .45], [t3, tot, 'var(--slate)', 1]]]
            ], tot, Math.min(p, tot), [[m.fcp, 'FCP', 'var(--gold)'], [m.tti, 'ready', 'var(--slate)']]);
            return `<div class="kpis">${vk('TTFB', k1[0], k1[1])}${vk('FCP', k2[0], k2[1])}${vk('LCP', k3[0], k3[1])}${kpi('Interactive', k4[0])}${kpi('Server render', m.cpu ? m.cpu + ' ms/view' : 'none')}${kpi('Data', strat === 'ssg' ? 'from build' : o.down ? 'none' : 'fresh')}${clicks ? kpi('Your clicks lost', `${lostClicks} of ${clicks}`, lostClicks ? 'bad' : 'good') : ''}</div>
              <h3>What the user sees</h3>${strip}
              <p class="note">Gold: skeleton only. Pale blue: content you cannot click yet. Solid blue: interactive.</p>
              <h3>All four with these settings</h3><ol class="hops">${Object.keys(STRAT).map(s => `<li${s === strat ? ' style="font-weight:600"' : ''}><span>${STRAT[s]}</span><b>LCP ${fmt(all[s].lcp)}, ready ${fmt(all[s].tti)}</b></li>`).join('')}</ol>
              <p class="note">${strat === 'ssg' ? `Pages were built ${fmtAge(age)}; every visitor sees that data until the next build.` : strat === 'csr' ? 'The server renders nothing, but the browser makes three trips in a row before content shows.' : 'The server renders every request, and its CPU time grows with traffic.'} Model: one connection setup of 2 round trips, the app server one region away from the edge, JavaScript costs about 1.6 ms per KB to run on a mid-range phone.</p>`;
          }
        };
      }
    },
    body: `<h2>Where is the HTML built?</h2>
      <p>Every page has to become HTML at some point. The rendering strategy decides <b>where</b> that happens (the browser, a server on each request, or a build machine ahead of time) and <b>when</b> the data is fetched. That one choice sets your first-byte time, how long the screen stays blank, how fresh the data is, and how much server capacity you pay for.</p>
      <h3>The four strategies</h3>
      <ul>
        <li><b>Client-side rendering (CSR).</b> The server returns a near-empty HTML file and a script tag. The browser downloads the bundle, runs it, then calls the API, then renders. Three trips in a row, so on a slow phone the screen is blank for seconds. Hosting is cheap (static files) and later navigation feels fast. Good for dashboards and apps behind a login, where search engines do not matter.</li>
        <li><b>Server-side rendering (SSR).</b> The server fetches data and renders full HTML for each request. Content shows as soon as the HTML arrives and crawlers see real markup. The cost: time to first byte now includes your slowest data call, and every page view burns server CPU.</li>
        <li><b>Static site generation (SSG).</b> Pages are rendered once at build time and served from a CDN like any other file. It is the fastest and cheapest option per request, but the data is only as fresh as the last build. Incremental regeneration (rebuild a page in the background after N seconds, or when content changes) narrows that gap. Good for docs, blogs, marketing and product pages that are the same for everyone.</li>
        <li><b>Streaming SSR.</b> The server sends the shell (layout, header, skeletons) immediately and keeps the response open. Slow sections wrapped in a suspense boundary are streamed later as HTML chunks, each with a small inline script that swaps it into place. You keep fresh, crawlable HTML without paying the slowest query in your first byte.</li>
      </ul>
      <h3>Hydration: visible is not the same as usable</h3>
      <p>With SSR, SSG and streaming, the HTML arrives without behaviour. The browser must still download the JavaScript, run the components again and attach event handlers. This is <b>hydration</b>. Until it finishes, buttons look ready but do nothing. A large bundle on a slow phone can leave a gap of several seconds between "I can see it" and "I can use it". Ways to shrink it: send less JavaScript, hydrate sections independently (selective hydration hydrates the part the user clicks first), use islands of interactivity on mostly static pages, or keep components that never need interaction on the server only (server components ship no code for them).</p>
      <h3>The numbers to talk about</h3>
      <ul>
        <li><b>TTFB</b> (time to first byte): good at 0.8 s or less. SSR without streaming adds the full data time here.</li>
        <li><b>FCP</b> (first contentful paint): good at 1.8 s or less. CSR pays for the bundle before anything appears.</li>
        <li><b>LCP</b> (largest contentful paint): good at 2.5 s or less, poor above 4 s, at the 75th percentile of real visits.</li>
        <li><b>Time to interactive</b> is not an official metric any more, but the gap between LCP and hydration is what users feel when the first tap does nothing.</li>
      </ul>
      <h3>Choosing in an interview</h3>
      <p>Most real products mix strategies per route. A shop might use static generation with regular revalidation for product pages, streaming SSR for search results with personalised blocks, and client rendering for the account dashboard. Say what the page needs: does it have to rank in search, is the data per user, how often does it change, how heavy is the interactive part? Then name the trade-off you accept. Interviewers look for this reasoning, not a favourite framework.</p>
      <p>Edge rendering (running SSR in CDN locations) cuts the network distance to the user, but if the data lives in one region, each query now travels further. Put rendering close to the data unless the data is replicated near the edge too.</p>
      <p class="key">Static when you can, streamed server rendering when the data is per request, client rendering when the page is an app behind a login. Then shrink the JavaScript, because hydration cost follows every strategy that renders HTML on a server.</p>`,
    table: {
      title: 'Strategies compared', head: ['Strategy', 'First byte', 'First content', 'Data freshness', 'Server cost per view'], mono: false,
      rows: [['CSR', 'fast (static file)', 'after JS + API call', 'fresh', 'API only'], ['SSR', 'waits for data + render', 'when HTML arrives', 'fresh', 'render every request'], ['SSG', 'fastest (CDN)', 'when HTML arrives', 'as of last build', 'none'], ['SSG + revalidation', 'fastest (CDN)', 'when HTML arrives', 'seconds to minutes old', 'one render per interval'], ['Streaming SSR', 'fast (shell first)', 'shell early, rest streamed', 'fresh', 'render every request']]
    },
    practice: {
      title: 'Questions to answer out loud',
      items: ['Design the rendering approach for an online store: home page, product pages, search results and the checkout. Which strategy for each, and why?', 'A server-rendered page shows content quickly but the first tap does nothing for two seconds. What is happening and how would you fix it?', 'Your product pages are statically generated but prices change several times a day. What are your options?', 'When does rendering at the CDN edge make a page slower rather than faster?']
    },
    code: {
      title: 'Streaming server rendering (React on Node, as one example)', src: `
import { renderToPipeableStream } from 'react-dom/server';
import { Suspense } from 'react';

function ProductPage({ id }) {
  return (
    <Layout>
      <ProductSummary id={id} />                {/* fast: part of the shell */}
      <Suspense fallback={<ReviewsSkeleton />}>
        <Reviews id={id} />                     {/* slow: streamed in later */}
      </Suspense>
    </Layout>
  );
}

export function handle(req, res) {
  const { pipe, abort } = renderToPipeableStream(<ProductPage id={req.params.id} />, {
    bootstrapScripts: ['/assets/client.4f9a2c.js'], // downloads and hydrates
    onShellReady() {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      pipe(res);                    // the shell leaves now, chunks follow
    },
    onShellError() {
      res.statusCode = 500;
      res.end('<p>Something went wrong</p>');
    },
    onError(err) { console.error(err); }
  });
  setTimeout(abort, 10000);         // give up on slow parts: the client renders them
}` }
  }));

  /* =====================================================================
     2. How the browser draws a page: critical rendering path and Core Web Vitals
     ===================================================================== */
  function planPaint(o) {
    const k = o.net === 'slow' ? 2.5 : 1;
    const ttfb = 300 * k + (o.busy ? 1500 : 0), htmlEnd = ttfb + 300 * k;
    const at = x => ttfb + (htmlEnd - ttfb) * x;          // when the bytes at position x of the HTML have arrived
    const M = { k, ttfb, htmlEnd };
    // Stylesheet
    M.cssReq = at(0.08);
    M.cssDone = o.css === 'inline' ? M.cssReq : M.cssReq + 420 * k;
    M.cssom = M.cssDone + 15;
    // Script: downloaded in parallel; any script waits for earlier stylesheets before it runs
    M.jsReq = at(0.12); M.jsDl = M.jsReq + 600 * k;
    let pausePos = 2, pe = 0;
    if (o.script === 'block') { M.execStart = Math.max(M.jsDl, M.cssom); pausePos = 0.12; }
    else if (o.script === 'defer') M.execStart = Math.max(M.jsDl, at(1), M.cssom);
    else { M.execStart = Math.max(M.jsDl, M.cssom); if (M.execStart < at(1)) pausePos = (M.execStart - ttfb) / (htmlEnd - ttfb); }
    M.execEnd = M.execStart + 250;
    pe = M.execEnd;
    const Tp = x => (x > pausePos ? Math.max(at(x), pe + (x - pausePos) * 40) : at(x) + 2); // when the parser reaches position x
    M.Tp = Tp; M.pausePos = pausePos;
    M.parseEnd = Tp(1);
    // First frame needs the CSSOM and some body content
    M.fcpBase = Math.max(M.cssom, Tp(0.3)) + 16;
    // Web font: requested once styles show that visible text uses it
    M.fontReq = Math.max(M.cssom, Tp(0.3));
    M.fontDone = M.fontReq + 450 * k;
    if (o.font === 'block') { M.textVis = Math.min(Math.max(M.fontDone, M.fcpBase), M.fcpBase + 3000); M.webAt = M.fontDone; }
    else if (o.font === 'swap') { M.textVis = M.fcpBase; M.webAt = Math.max(M.fontDone, M.fcpBase); }
    else { M.textVis = M.fcpBase; M.webAt = M.fontDone <= M.fontReq + 100 ? M.fcpBase : Infinity; }
    // Hero image, the largest element
    M.imgReq = o.hero === 'preload' ? at(0.02) : o.hero === 'bg' ? Math.max(M.cssom, Tp(0.4)) + 16 : at(0.4);
    M.imgDone = M.imgReq + (o.hero === 'preload' ? 450 : 650) * k;
    M.imgPaint = Math.max(M.imgDone, Math.max(M.cssom, Tp(0.4)) + 16);
    M.paraAt = Math.max(M.cssom, Tp(0.55)) + 16;
    M.fcp = Math.min(M.textVis, M.imgPaint);
    M.lcp = M.imgPaint;
    // Layout shifts
    M.shifts = [];
    if (!o.dims && M.imgPaint > M.paraAt) M.shifts.push({ t: M.imgPaint, v: 0.21, why: 'image without a size pushed the text down' });
    if (o.font === 'swap' && M.fontDone > M.fcpBase) M.shifts.push({ t: M.fontDone, v: 0.05, why: 'font swap re-wrapped the text' });
    // Main thread tasks and clicks
    M.tasks = [{ s: M.execStart, e: M.execEnd, label: 'app.js', split: o.yld }];
    const c1 = M.execStart + 100, tpS = Math.max(M.execEnd + 600, 2300 * Math.sqrt(k), M.lcp + 300);
    if (o.third) M.tasks.push({ s: tpS, e: tpS + 450, label: 'third-party tag', split: false });
    const c2 = tpS + 120, c3 = tpS + 1500;
    M.clicks = [c1, c2, c3].map((c, n) => {
      const tk = M.tasks.find(q => q.s <= c && q.e > c);
      const delay = !tk ? 0 : tk.split ? Math.min(tk.e - c, 50 - ((c - tk.s) % 50)) : tk.e - c;
      const proc = o.yld ? Math.min(o.work, 40) : o.work, pres = 24;
      return { n: n + 1, t: c, delay, proc, pres, total: delay + proc + pres, during: tk ? tk.label : '' };
    });
    M.clicks.forEach(c => {
      M.tasks.push({ s: c.t + c.delay, e: c.t + c.delay + c.proc, label: 'click handler', split: o.yld, click: true, c });
      if (o.yld && o.work > 40) M.tasks.push({ s: c.t + c.total, e: c.t + c.total + (o.work - 40), label: 'rest of the work, in chunks', split: true, click: true });
    });
    M.total = c3 + M.clicks[2].total + 500;
    return M;
  }
  /* CLS: shifts closer than 1 s together form a session window of at most 5 s; the largest window counts. */
  function clsAt(shifts, p) {
    let best = 0, cur = 0, ws = -1, last = -1e9;
    shifts.filter(s => s.t <= p).forEach(s => {
      if (s.t - last >= 1000 || s.t - ws > 5000) { cur = 0; ws = s.t; }
      cur += s.v; last = s.t; best = Math.max(best, cur);
    });
    return best;
  }

  add(sim3d({
    id: 'web-critical-path', track: 'web', title: 'How the browser draws a page',
    tags: 'critical rendering path dom cssom render tree layout paint composite core web vitals lcp cls inp defer async font-display layout shift long task',
    blurb: 'Watch HTML become the DOM, CSS block the first paint, a script stop the parser, and see LCP, CLS and INP react to each fix.',
    viz: {
      kind: 'sim', height: 460, panel: 'Core Web Vitals', alt: 'The browser parsing HTML and CSS, running scripts and painting a page, with a mock screen showing what the user sees',
      intro: 'A typical page: a stylesheet and a script in the head, a web font, a hero image without a size, and a third-party tag. Fix them one at a time.',
      legend: [['var(--red)', 'Request for a file'], ['var(--slate)', 'File arriving'], ['var(--gold)', 'User click and the paint after it']],
      mount(api) {
        const net = Net();
        const N = {
          srv: { id: 'srv', label: 'Server', x: 0, y: .5, click: true }, par: { id: 'par', label: 'Parser', x: .33, y: 0, click: true },
          css: { id: 'css', label: 'CSSOM', x: .33, y: .5 }, main: { id: 'main', label: 'Main thread', x: .33, y: 1, click: true },
          rnd: { id: 'rnd', label: 'Render', x: .66, y: .25 }, usr: { id: 'usr', label: 'User', x: .66, y: 1, click: true }
        };
        const SC = { id: 'scr', x: 1, y: .5 };
        const E = [['srv', 'par'], ['srv', 'css'], ['srv', 'main'], ['par', 'rnd'], ['css', 'rnd'], ['main', 'rnd'], ['usr', 'main']];
        const o = { net: 'fast', script: 'block', css: 'block', font: 'block', hero: 'img', dims: false, third: true, work: 250, yld: false, busy: false };
        let M = null, ev = [], i = 0, p = 0, f = 2;
        api.controls(
          S('script', 'Script in head', [['block', 'Plain script (blocks parser)'], ['defer', 'defer'], ['async', 'async']], 'block') +
          S('css', 'CSS', [['block', 'One blocking stylesheet'], ['inline', 'Critical CSS inlined']], 'block') +
          S('font', 'font-display', [['block', 'block'], ['swap', 'swap'], ['optional', 'optional']], 'block') +
          S('hero', 'Hero image', [['img', 'img tag'], ['bg', 'CSS background'], ['preload', 'img + preload, high priority']], 'img') +
          S('net', 'Connection', [['fast', 'Fast 4G'], ['slow', 'Slow 4G']], 'fast') +
          C('dims', 'Image has width and height', false) + C('third', 'Third-party tag (450 ms task)', true) +
          R('work', 'Click handler work', 20, 600, 10, 250, ' ms') + C('yld', 'Yield to the browser (split long tasks)', false) +
          B('go', 'Reload page', true), change);
        function change(k, v) {
          if (k === 'go') { start(); return; }
          o[k] = k === 'work' ? +v : v;
          start();
          const T2 = {
            script: { block: 'A plain script in the head stops the parser until it has downloaded and run. Nothing below it can be painted.', defer: 'defer: the script downloads in parallel and runs after parsing, in order. The page paints without waiting for it.', async: 'async: downloads in parallel and runs as soon as it arrives, in no fixed order. Fine for independent scripts such as analytics.' }[o.script],
            css: o.css === 'inline' ? 'The CSS for the first screen is inlined in the HTML, so the first frame does not wait for a stylesheet download.' : 'Stylesheets block rendering: the browser will not paint until the CSSOM is ready.',
            font: { block: 'font-display: block hides text for up to 3 s while the web font loads.', swap: 'font-display: swap shows fallback text at once and swaps when the font arrives, which can shift the layout.', optional: 'font-display: optional uses the web font only if it arrives almost immediately; otherwise this view keeps the fallback. No swap, no shift.' }[o.font],
            hero: { img: 'An img tag is found early by the preload scanner, even while the parser is blocked.', bg: 'A CSS background image is only discovered after the CSS is parsed and the element is styled, so it starts late.', preload: 'A preload with high fetch priority starts the hero download first, ahead of less important files.' }[o.hero],
            dims: o.dims ? 'Width and height (or aspect-ratio) let the browser reserve the image box before the image arrives.' : 'Without a size, the image box is 0 px tall until the file arrives, then everything below it jumps.',
            third: o.third ? 'A third-party tag runs one 450 ms task. You cannot split code you do not own; load it later or move it off the main thread.' : 'Third-party tag removed.',
            work: `Each click now runs ${o.work} ms of handler code before the browser can paint.`,
            yld: o.yld ? 'The handler updates the screen, then yields; the rest runs in small chunks. app.js also yields every 50 ms.' : 'No yielding: each task runs to the end before input can be handled.',
            net: o.net === 'slow' ? 'Slow 4G: network times are 2.5 times longer. CPU work stays the same.' : 'Fast 4G.'
          }[k];
          if (T2) api.say(T2);
        }
        /* A tap on the stage that stands for a control: move the control too. */
        const flip = (k, v) => { api.set(k, v); change(k, v); };
        /* The reader clicks the page now. The main thread runs one task at a time: the click waits for the
           one in progress, and its own handler pushes back whatever was due next. */
        function userClick() {
          if (p < M.fcp) { api.say('Nothing is on the screen yet, so there is nothing to click.', true); return; }
          if (M.clicks.filter(c => c.mine && !c.said).length >= 5) { api.say('Five of your clicks are already waiting. The main thread answers them one at a time.', true); return; }
          const t = p + 200, passed = new Set();
          let at = t, during = '';
          for (let k; (k = M.tasks.find(q => !passed.has(q) && q.s <= at && q.e > at));) {
            passed.add(k); during = during || k.label;
            at = k.split ? Math.min(k.e, k.s + (Math.floor((at - k.s) / 50) + 1) * 50) : k.e;
          }
          const proc = o.yld ? Math.min(o.work, 40) : o.work, pres = 24;
          const c = { t, delay: at - t, proc, pres, total: at - t + proc + pres, during, mine: true };
          let end = at + proc;
          M.tasks.filter(q => q.s >= at && (!q.split || q.c)).sort((x, y) => x.s - y.s).forEach(q => {
            const d = end - q.s;
            if (d > 0) { q.s += d; q.e += d; if (q.c) { q.c.delay += d; q.c.total += d; q.c.during = q.c.during || 'click handler'; } }
            end = Math.max(end, q.e);
          });
          M.tasks.push({ s: at, e: at + proc, label: 'click handler', split: o.yld, click: true, c });
          if (o.yld && o.work > 40) M.tasks.push({ s: t + c.total, e: t + c.total + (o.work - 40), label: 'rest of the work, in chunks', split: true, click: true });
          M.clicks.push(c);
          M.clicks.sort((x, y) => x.t - y.t);
          M.clicks.forEach(x => (M.total = Math.max(M.total, x.t + x.total + 500)));
          api.say(at - t > 1 ? `You click while the main thread is busy with ${during === 'click handler' ? 'an earlier click' : during}, so your click has to wait.` : 'You click. The main thread is free, so your handler starts at once.', at - t > 50);
        }
        function start() {
          M = planPaint(o);
          ev = []; i = 0; p = 0; f = clamp(10000 / M.total, 1, 4);
          clearPage(net);
          const k = M.k, pk = (at, end, a, b, cls, label) => ev.push({ at, end, a, b, cls, label });
          pk(0, M.ttfb, 'par', 'srv', 'pk-r', 'GET /');
          pk(M.ttfb, M.htmlEnd, 'srv', 'par', 'pk', 'HTML');
          if (o.css === 'block') { pk(M.cssReq, M.cssReq + 60 * k, 'par', 'srv', 'pk-r', 'GET style.css'); pk(M.cssReq + 60 * k, M.cssDone, 'srv', 'css', 'pk', 'style.css'); }
          else pk(M.cssReq, M.cssReq + 120, 'par', 'css', 'pk', 'inline CSS');
          pk(M.jsReq, M.jsReq + 60 * k, 'par', 'srv', 'pk-r', 'GET app.js'); pk(M.jsReq + 60 * k, M.jsDl, 'srv', 'main', 'pk', 'app.js');
          pk(M.imgReq, M.imgReq + 60 * k, o.hero === 'bg' ? 'css' : 'par', 'srv', 'pk-r', 'GET hero.jpg'); pk(M.imgReq + 60 * k, M.imgDone, 'srv', 'rnd', 'pk', 'hero.jpg');
          pk(M.fontReq, M.fontReq + 60 * k, 'css', 'srv', 'pk-r', 'GET font'); pk(M.fontReq + 60 * k, M.fontDone, 'srv', 'rnd', 'pk', 'font.woff2');
          const tp = M.tasks.find(t => t.label === 'third-party tag');
          if (tp) pk(tp.s - 300, tp.s, 'srv', 'main', 'pk', 'tag.js');
          ev.sort((x, y) => x.at - y.at);
          M.says = [
            [M.fcp, () => `First contentful paint at ${fmt(M.fcp)}.${o.font === 'block' && M.fontDone > M.fcpBase ? ' Text stayed invisible until the font arrived.' : ''}`],
            [M.lcp, () => `The hero image painted at ${fmt(M.lcp)}: that is the LCP, the largest element in the viewport.`],
            ...M.shifts.map(s => [s.t, () => `Layout shift of ${s.v.toFixed(2)}: the ${s.why}.`, true])
          ].sort((x, y) => x[0] - y[0]);
          M.si = 0;
        }
        /* Clicks can be added and pushed back while the page runs, so their packets are sent as they fall due. */
        const send = (a, b, d, label) => net.send(N[a], N[b], { dur: Math.max(300, d * f), cls: 'pk-g', label });
        function playClicks() {
          for (const c of M.clicks) {
            if (!c.sent && p >= c.t - 200) { c.sent = true; send('usr', 'main', 200, 'click'); }
            if (!c.painted && p >= c.t + c.delay + c.proc) { c.painted = true; send('main', 'rnd', c.pres, 'paint'); }
            if (!c.said && p >= c.t + c.total) {
              c.said = true;
              api.say(`${c.mine ? 'Your click' : 'Click ' + c.n}: waited ${Math.round(c.delay)} ms${c.during ? ' behind ' + c.during : ''}, ran ${c.proc} ms, painted ${c.pres} ms later. ${Math.round(c.total)} ms in total.`, c.total > 200);
            }
          }
        }
        start();
        const taskAt = t => M.tasks.find(q => q.s <= t && q.e > t);
        const parsedPos = t => { let x = 0; for (let s = 0; s <= 100; s++) if (M.Tp(s / 100) <= t) x = s; return x; };
        const subs = () => {
          const pp = parsedPos(p), paused = M.pausePos < 1 && p >= M.Tp(M.pausePos) - 2 && p < M.execEnd;
          N.srv.sub = (o.busy ? 'slow, ' : '') + 'TTFB ' + fmt(M.ttfb); N.srv.cls = o.busy ? 'hot' : '';
          N.par.sub = p < M.ttfb ? 'waiting for HTML' : paused ? 'paused by script' : pp >= 100 ? 'DOM complete' : `DOM ${pp}%`;
          N.par.cls = paused ? 'hot' : '';
          N.css.sub = o.css === 'inline' ? (p < M.cssom ? 'parsing inline CSS' : 'ready (inlined)') : p < M.cssReq ? 'not requested' : p < M.cssom ? 'blocks rendering' : 'ready';
          N.css.cls = o.css === 'block' && p >= M.cssReq && p < M.cssom ? 'hot' : '';
          const tk = taskAt(p);
          N.main.sub = tk ? tk.label : p >= M.ttfb && pp < 100 && !paused ? 'parsing HTML' : 'idle';
          N.main.cls = tk && !tk.split && tk.e - tk.s > 50 ? 'hot' : '';
          const frames = [[M.fcpBase, 'first frame'], [M.imgPaint, 'paint: image'], [M.webAt, 'paint: web font'], ...M.clicks.map(c => [c.t + c.delay + c.proc, 'frame after click'])].filter(x => x[0] <= p && p - x[0] < 400);
          N.rnd.sub = p < M.fcpBase ? (p < M.cssom ? 'waiting for CSSOM' : 'waiting for DOM') : frames.length ? frames[frames.length - 1][1] : 'style, layout, paint';
          N.rnd.cls = frames.length ? 'hot' : '';
          const done = M.clicks.filter(c => c.t <= p).length;
          N.usr.sub = done ? `${done} click${done > 1 ? 's' : ''} so far` : 'about to click';
        };
        /* What the mock screen shows at page time p. */
        const view = () => {
          const painted = p >= M.fcpBase, shift = M.shifts.find(s => s.why.startsWith('image') && p >= s.t && p < s.t + 700);
          return {
            painted, text: p >= M.textVis, para: p >= Math.max(M.paraAt, M.textVis), web: p >= M.webAt,
            hero: p >= M.imgPaint, space: o.dims || p >= M.imgPaint, shift: !!shift, fshift: M.shifts.some(s => s.why.startsWith('font') && p >= s.t && p < s.t + 700)
          };
        };
        const progress = () => { const tk = taskAt(p); return tk ? (p - tk.s) / (tk.e - tk.s) : -1; };
        return {
          tick(dt) {
            net.tick(dt);
            p += dt / f;
            while (i < ev.length && ev[i].at <= p) { const e = ev[i++]; net.send(N[e.a], N[e.b], { dur: Math.max(300, (e.end - e.at) * f), cls: e.cls, label: e.label }); }
            while (M.si < M.says.length && M.says[M.si][0] <= p) { const s = M.says[M.si++]; api.say(s[1](), !!s[2]); }
            playClicks();
            if (p > M.total + 2000 / f) start();
          },
          hands: () => [
            { id: 'usr', do: p < M.fcp ? 'Click the blank page' : 'Click the page' },
            { id: 'par', do: o.script === 'block' ? 'Defer the script' : 'Let the script block' },
            { id: 'scr', do: o.dims ? 'Drop the image size' : 'Give the image a size' },
            { id: 'main', do: o.third ? 'Remove the third-party tag' : 'Add a third-party tag' },
            { id: 'srv', do: o.busy ? 'Make the server fast' : 'Make the server slow' }
          ],
          click(id) {
            if (id === 'usr') userClick();
            if (id === 'par') flip('script', o.script === 'block' ? 'defer' : 'block');
            if (id === 'scr') flip('dims', !o.dims);
            if (id === 'main') flip('third', !o.third);
            if (id === 'srv') {
              o.busy = !o.busy; start();
              api.say(o.busy ? 'The server now needs 1.5 s longer for the first byte. Everything after it is late too, so no fix in the page can win that time back.' : 'The server answers quickly again.', o.busy);
            }
          },
          scene(W, DD) {
            const w = nw3(W), sw = w * 1.3, P3 = map3(W, DD, { r: (sw - w) / 2 });
            subs();
            const items = E.map(([a, b]) => edge3(N[a], N[b], hotEdge(net, a, b) ? 'hot' : ''));
            Object.values(N).forEach(n => items.push(node3(n, P3, w)));
            const pr = progress();
            if (pr >= 0) {
              const q = P3(N.main), bw = Math.max(0.02, (w - 0.2) * pr);
              items.push({ t: 'block', k: 'mt-pg', nofit: true, p: [q[0] - w / 2 + 0.1 + bw / 2, 0.62, q[2] + 0.49], s: [bw, 0.04, 0.09], c: N.main.cls ? 'red' : 'gold', glow: true, plain: true, noPop: true, snap: true });
            }
            // The mock screen
            const c = P3(SC), x = c[0], sd = DD - 1.5, z0 = c[2] - sd / 2, iw = sw - 0.36, v = view();
            items.push({ t: 'link', k: 'e-rnd-scr', from: 'n-rnd', to: 'n-scr', ya: 0.06, yb: 0.06, c: 'line', w: 2.2 });
            items.push({ t: 'block', k: 'n-scr', p: [x, 0, c[2]], s: [sw, 0.08, sd], c: 'panel', noPop: true, pick: true, pid: 'scr' });
            items.push({ t: 'text', k: 'scr-l', p: [x, 0.02, z0 - 0.3], text: v.painted ? 'Screen' : 'Screen: blank', size: 0.24, c: 'muted', flat: true });
            const y = 0.08, txt = v.shift || v.fshift ? 'red' : v.web ? 'ink' : 'def';
            if (v.painted) items.push({ t: 'block', k: 'sc-hd', p: [x, y, z0 + 0.42], s: [iw, 0.1, 0.46], c: 'slate', plain: true });
            if (v.text) items.push({ t: 'block', k: 'sc-h1', p: [x - iw * 0.15, y, z0 + 0.98], s: [iw * 0.7, 0.08, 0.2], c: txt, plain: true });
            const hz = z0 + 1.3, hd = 1.7;
            if (v.hero) items.push({ t: 'block', k: 'sc-hero', p: [x, y, hz + hd / 2], s: [iw, 0.2, hd], c: 'gold', label: 'hero image', sub: 'LCP', onTop: true });
            else if (v.painted && o.dims) items.push({ t: 'block', k: 'sc-hero0', p: [x, y, hz + hd / 2], s: [iw, 0.02, hd], c: 'dim', label: 'space kept', onTop: true });
            const zp = hz + (v.space ? hd + 0.32 : 0.12);
            if (v.para) [1, 0.94, 1, 0.58].forEach((fw, n) => items.push({ t: 'block', k: 'sc-p' + n, p: [x - iw * (1 - fw) / 2, y, zp + 0.1 + n * 0.38], s: [iw * fw, 0.08, 0.2], c: txt, plain: true }));
            if (v.shift) items.push({ t: 'text', k: 'sc-sh', nofit: true, p: [x, 1.0, zp + 0.6], text: 'layout shift', size: 0.26, c: 'red', bill: true });
            return { items };
          },
          packets: (W, DD) => { const w = nw3(W); return net.pk3(map3(W, DD, { r: (w * 1.3 - w) / 2 })); },
          draw(W, H) {
            const w = nodeW(W, 108), sw = w * 1.3, Pm = mapper(W, H, sw, 34, 34);
            subs();
            const c = Pm(SC), v = view();
            let out = E.map(([a, b]) => line(Pm(N[a]), Pm(N[b]), hotEdge(net, a, b) ? 'hot' : '')).join('') + line(Pm(N.rnd), c);
            Object.values(N).forEach(n => (out += box(n, Pm(n), w)));
            const pr = progress();
            if (pr >= 0) { const q = Pm(N.main); out += `<rect class="prog-tr" x="${f1(q.x - w / 2 + 8)}" y="${f1(q.y + 19)}" width="${f1(w - 16)}" height="4" rx="2"/><rect class="${N.main.cls ? 'prog-fill' : 'f-act'}" x="${f1(q.x - w / 2 + 8)}" y="${f1(q.y + 19)}" width="${f1((w - 16) * pr)}" height="4" rx="2"/>`; }
            const top = 26, hgt = H - 44, x0 = c.x - sw / 2, iw = sw - 20, ix = x0 + 10, u = hgt / 6;
            const tcls = v.shift || v.fshift ? 'f-cmp' : v.web ? 'f-piv' : 'f-def';
            out += `<g data-id="scr"><rect class="panel" x="${f1(x0)}" y="${top}" width="${f1(sw)}" height="${f1(hgt)}" rx="10"/>` + T(c.x, top - 8, v.painted ? 'Screen' : 'Screen: blank', 'mut');
            if (v.painted) out += `<rect class="f-done" x="${f1(ix)}" y="${f1(top + 10)}" width="${f1(iw)}" height="${f1(u * 0.4)}" rx="4"/>`;
            if (v.text) out += `<rect class="${tcls}" x="${f1(ix)}" y="${f1(top + 18 + u * 0.45)}" width="${f1(iw * 0.7)}" height="9" rx="3"/>`;
            const hy = top + 34 + u * 0.55, hh = u * 1.9;
            if (v.hero) out += `<rect class="f-act" x="${f1(ix)}" y="${f1(hy)}" width="${f1(iw)}" height="${f1(hh)}" rx="5"/>` + T(c.x, hy + hh / 2 + 5, 'hero image (LCP)', 'on', 'middle', 'font-weight:600');
            else if (v.painted && o.dims) out += `<rect class="slot" x="${f1(ix)}" y="${f1(hy)}" width="${f1(iw)}" height="${f1(hh)}" rx="5"/>` + T(c.x, hy + hh / 2 + 5, 'space kept', 'mut');
            const py = hy + (v.space ? hh + 12 : 4);
            if (v.para) [1, 0.94, 1, 0.58].forEach((fw, n) => (out += `<rect class="${tcls}" x="${f1(ix)}" y="${f1(py + n * 16)}" width="${f1(iw * fw)}" height="8" rx="3"/>`));
            if (v.shift) out += T(c.x, py + 82, 'layout shift', 'pl halo', 'middle', 'fill:var(--red)');
            return out + '</g>' + net.draw(Pm);
          },
          stats() {
            const cls = clsAt(M.shifts, p), seen = M.clicks.filter(c => c.t + c.total <= p), inp = seen.length ? Math.max(...seen.map(c => c.total)) : null;
            const lcpV = p >= M.lcp ? fmt(M.lcp) : '...', fcpV = p >= M.fcp ? fmt(M.fcp) : '...';
            const S2 = 'var(--slate)', main = M.tasks.map(t => [t.s, t.e, t.split || t.e - t.s <= 50 ? 'var(--gold)' : 'var(--red)', 1]);
            const tl = lanes([
              ['HTML', [[0, M.htmlEnd, S2]]], ['CSS', o.css === 'block' ? [[M.cssReq, M.cssDone, S2]] : []], ['app.js', [[M.jsReq, M.jsDl, S2]]],
              ['Image', [[M.imgReq, M.imgDone, S2]]], ['Font', [[M.fontReq, M.fontDone, S2]]], ['Main', main]
            ], M.total, p, [[M.fcp, 'FCP', 'var(--slate)'], [M.lcp, 'LCP', 'var(--gold)']]);
            return `<div class="kpis">${vk('LCP', lcpV, p >= M.lcp ? rate(M.lcp, 2500, 4000) : '')}${vk('CLS', cls.toFixed(2), p >= M.fcpBase ? rate(cls, 0.1, 0.25) : '')}${vk('INP', inp == null ? 'no clicks yet' : fmt(inp), inp == null ? '' : rate(inp, 200, 500))}${vk('FCP', fcpV, p >= M.fcp ? rate(M.fcp, 1800, 3000) : '')}</div>
              <h3>Network and main thread</h3>${tl}
              <ol class="hops">${M.clicks.slice(-5).map(c => `<li><span>${c.mine ? 'Your click' : 'Click ' + c.n}${c.t + c.total <= p ? ': wait ' + Math.round(c.delay) + ' + run ' + c.proc + ' + paint ' + c.pres : ''}</span><b>${c.t + c.total <= p ? fmt(c.total) : '...'}</b></li>`).join('')}</ol>
              <p class="note">Good / poor at the 75th percentile of real visits: LCP 2.5 s / 4 s, INP 200 ms / 500 ms, CLS 0.1 / 0.25. Red main-thread blocks are long tasks (over 50 ms) that delay input.</p>`;
          }
        };
      }
    },
    body: `<h2>From bytes to pixels</h2>
      <p>The <b>critical rendering path</b> is the work the browser must finish before it can show the first useful frame. Knowing it lets you explain why a page is blank, why it jumps, and why a button feels slow, which is exactly what a frontend system design round probes.</p>
      <ol>
        <li><b>Parse HTML into the DOM.</b> Parsing is incremental: the browser builds nodes as bytes arrive.</li>
        <li><b>Parse CSS into the CSSOM.</b> Stylesheets are <b>render-blocking</b>: the browser will not paint unstyled content, so it waits for every stylesheet in the head.</li>
        <li><b>Scripts.</b> A plain <code>&lt;script src&gt;</code> is <b>parser-blocking</b>: parsing stops until the file downloads and runs, and the script also waits for earlier stylesheets. <code>defer</code> downloads in parallel and runs after parsing, in document order. <code>async</code> downloads in parallel and runs as soon as it arrives, in any order. Module scripts are deferred by default.</li>
        <li><b>Render tree, layout, paint, composite.</b> The browser combines DOM and CSSOM into the visible tree, computes the size and position of every box (layout), fills in pixels (paint) and assembles layers on the GPU (composite). Changing transform or opacity can skip layout and paint, which is why those are the cheap properties to animate.</li>
      </ol>
      <p>Browsers also run a <b>preload scanner</b> that reads ahead in the raw HTML and starts downloads for images, scripts and stylesheets even while the parser is blocked. Resources it cannot see (CSS background images, fonts referenced in CSS, files requested by JavaScript) start late unless you preload them.</p>
      <h3>The three Core Web Vitals</h3>
      <ul>
        <li><b>LCP, Largest Contentful Paint:</b> when the largest image or text block in the viewport is painted. Good at 2.5 s or less, poor above 4 s. Usually a hero image or a headline. Fix with a fast server, early discovery (an img tag or a preload, never a lazy-loaded hero), <code>fetchpriority="high"</code> and smaller images.</li>
        <li><b>CLS, Cumulative Layout Shift:</b> how much visible content moves unexpectedly. Each shift scores the fraction of the viewport affected times the distance moved; shifts within 1 s of each other form a window of at most 5 s, and the worst window counts. Shifts right after a user input are excluded. Good at 0.1 or less, poor above 0.25. Fix by giving images and embeds a <code>width</code> and <code>height</code> or an <code>aspect-ratio</code>, reserving space for ads and banners, and using fallback fonts with matching metrics.</li>
        <li><b>INP, Interaction to Next Paint:</b> replaced First Input Delay as a Core Web Vital in 2024. For every click, tap and key press it measures input delay (waiting for the main thread) plus processing (your handlers) plus presentation (rendering the next frame), and reports roughly the worst one. Good at 200 ms or less, poor above 500 ms.</li>
      </ul>
      <p>All three are judged at the <b>75th percentile</b> of real page loads, separately for mobile and desktop. Lab tools are useful for debugging, but the scores that count come from field data.</p>
      <h3>Long tasks and the main thread</h3>
      <p>The main thread runs your JavaScript, parsing, style, layout and paint, one task at a time. Any task over <b>50 ms</b> is a long task: a click that arrives during it must wait. Break work up and give control back to the browser (<code>scheduler.yield()</code> where supported, otherwise a <code>setTimeout</code>), update the screen before doing the heavy part, move pure computation to a Web Worker, and load third-party tags late, because you cannot split code you do not own.</p>
      <h3>Web fonts</h3>
      <p><code>font-display: block</code> hides text for up to about 3 s while the font loads. <code>swap</code> shows fallback text at once and swaps later, which may shift layout. <code>optional</code> uses the font only if it is ready almost immediately, so there is no swap and no shift on that view. Preloading the main font and matching fallback metrics with <code>size-adjust</code> reduce both delay and shift.</p>
      <p class="key">Make the first screen depend on as little as possible: inline critical CSS, defer scripts, let the browser discover the LCP image early, reserve space for anything that loads late, and keep every main-thread task short so input is answered within 200 ms.</p>`,
    table: {
      title: 'What blocks what', head: ['Resource', 'Blocks parsing', 'Blocks first paint', 'Usual fix'], mono: false,
      rows: [['Stylesheet in head', 'no', 'yes', 'inline critical CSS, keep CSS small'], ['Plain script in head', 'yes', 'yes (nothing below is parsed)', 'defer or type=module'], ['async script', 'only while it runs', 'no', 'use for independent scripts'], ['defer script', 'no', 'no', 'runs after parsing, in order'], ['Web font', 'no', 'text only (block period)', 'preload, swap or optional, size-adjust'], ['Image', 'no', 'no, but sets LCP', 'img tag, preload, fetchpriority, width and height']]
    },
    practice: {
      title: 'Questions to answer out loud',
      items: ['A product page has an LCP of 4.5 s on mobile. Walk through how you would find the cause and what you would change.', 'What is the difference between async and defer, and when would you use each?', 'Users complain that they tap the wrong button because the page jumps. How do you find and fix the shift?', 'A click handler sorts 50,000 rows and INP is 900 ms. Give three ways to bring it under 200 ms.']
    },
    code: {
      title: 'Measuring the vitals and keeping clicks fast', src: `
// Field measurement with the browser's own APIs (libraries such as web-vitals wrap these).
new PerformanceObserver(list => {
  const entries = list.getEntries();
  const last = entries[entries.length - 1];      // the latest, largest candidate
  console.log('LCP', Math.round(last.startTime), last.element);
}).observe({ type: 'largest-contentful-paint', buffered: true });

let shifted = 0;                                  // simplified: ignores session windows
new PerformanceObserver(list => {
  for (const e of list.getEntries()) if (!e.hadRecentInput) shifted += e.value;
}).observe({ type: 'layout-shift', buffered: true });

// Show a response first, then do the heavy work in small pieces.
const afterNextPaint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const yieldToMain = () =>
  globalThis.scheduler?.yield ? scheduler.yield() : new Promise(r => setTimeout(r, 0));

button.addEventListener('click', async () => {
  showSpinner();                    // cheap visible feedback
  await afterNextPaint();           // the spinner is on screen before the work starts
  const parts = [];
  for (const chunk of chunksOf(rows, 500)) {
    parts.push(chunk.sort(byPrice));
    await yieldToMain();            // input can be handled between chunks
  }
  while (parts.length > 1) {        // join the sorted pieces, two at a time
    parts.push(merge(parts.shift(), parts.shift(), byPrice));
    await yieldToMain();
  }
  renderTable(parts[0] ?? []);
});

function merge(a, b, compare) {
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) out.push(compare(a[i], b[j]) <= 0 ? a[i++] : b[j++]);
  return out.concat(a.slice(i), b.slice(j));
}` }
  }));

  /* =====================================================================
     3. Bundles, code splitting and caching
     ===================================================================== */
  const NET3 = { fast: { rtt: 30, bw: 6 }, mob: { rtt: 100, bw: 1.2 }, slow: { rtt: 400, bw: 0.05 } };
  const HASH = { html: '', css: '2b71', font: '9e0d', hero: 'c3a8', bundle: '8c41', vendor: '5f2a', app: '8c41', home: '1d93', settings: '4b1e', admin: '7a06' };
  function files3(o) {
    const F = [
      { id: 'html', base: 'index', ext: 'html', raw: 30, cz: true, chg: true },
      { id: 'css', base: 'styles', ext: 'css', raw: 60, cz: true },
      { id: 'hero', base: 'hero', ext: 'avif', raw: 90 },
      { id: 'font', base: 'font', ext: 'woff2', raw: 40 }
    ];
    if (o.bund === 'one') F.push({ id: 'bundle', base: 'bundle', ext: 'js', raw: 1200, cz: true, js: true, chg: true });
    else {
      F.push({ id: 'vendor', base: 'vendor', ext: 'js', raw: 700, cz: true, js: true }, { id: 'app', base: 'app', ext: 'js', raw: 150, cz: true, js: true, chg: true },
        { id: 'home', base: 'home', ext: 'js', raw: 100, cz: true, js: true }, { id: 'settings', base: 'settings', ext: 'js', raw: 120, cz: true, js: true }, { id: 'admin', base: 'admin', ext: 'js', raw: 130, cz: true, js: true });
    }
    return F;
  }
  const fname = (f, o, deploy) => o.cache === 'hash' && f.id !== 'html' ? `${f.base}.${deploy && f.chg ? 'd27e' : HASH[f.id]}.${f.ext}` : `${f.base}.${f.ext}`;

  /* Simulates one page load over a single multiplexed connection: requests share the bandwidth,
     scripts run one after another on the main thread, and the user opens Settings afterwards. */
  function simLoad(o, visit, cuts = []) { // cuts: [{ a, b }], times when the line to the CDN is down
    const { rtt: r, bw } = NET3[o.net], ratio = { none: 1, gzip: 0.32, br: 0.26 }[o.comp];
    const F = files3(o), repeat = visit !== 'first', deploy = visit === 'deploy';
    const reqs = [], byId = {}, execs = [], pend = [];
    const lazy = o.bund === 'lazy';
    const order = o.bund === 'one' ? ['bundle'] : lazy ? ['vendor', 'app', 'home'] : ['vendor', 'app', 'home', 'settings', 'admin'];
    const discover = (id, at, nav) => {
      if (byId[id]) return;
      const f = F.find(x => x.id === id);
      const changed = deploy && f.chg;
      let kind;
      if (!repeat) kind = 'net';
      else if (id === 'html') kind = changed ? 'net' : '304';
      else if (o.cache === 'hash') kind = changed ? 'net' : 'hit';
      else if (o.cache === 'reval') kind = changed ? 'net' : '304';
      else kind = changed ? 'stale' : 'hit';
      const size = kind === 'net' ? f.raw * (f.cz ? ratio : 1) : kind === '304' ? 0.3 : 0;
      const q = { ...f, name: fname(f, o, deploy), kind, size, disc: at, nav: !!nav, left: size, fb: kind === 'hit' || kind === 'stale' ? at + 2 : at + r + (id === 'html' ? 20 : 4), end: kind === 'hit' || kind === 'stale' ? at + 4 : null };
      if (q.end == null) cuts.forEach(c => { if (at < c.b && q.fb > c.a) q.fb = Math.max(q.fb, c.b + r); }); // asked again once the line is back
      reqs.push(q); byId[id] = q;
    };
    let t = 0, mt = 0, xi = 0, ready = null, navStart = null, navEnd = null;
    const execMs = f => f.raw * 0.4;
    discover('html', 2 * r);
    const fired = new Set();
    const onDone = q => {
      if (q.id === 'html') {
        ['css', 'hero'].forEach(id => discover(id, t));
        (lazy ? ['vendor', 'app'] : order).forEach(id => discover(id, t));
        if (o.pre) { discover('font', t); if (lazy) discover('home', t); }
      }
      if (q.id === 'css') discover('font', t);
    };
    for (let guard = 0; guard < 200000; guard++) {
      // finish downloads
      const active = reqs.filter(q => q.end == null && t >= q.fb);
      const share = active.length && !cuts.some(c => t >= c.a && t < c.b) ? bw * 2 / active.length : 0;
      active.forEach(q => { q.left -= share; if (q.left <= 0) { q.end = t; } });
      reqs.forEach(q => { if (q.end != null && q.end <= t && !fired.has(q.id)) { fired.add(q.id); onDone(q); } });
      // pending discoveries (dynamic imports, navigation)
      for (let j = pend.length - 1; j >= 0; j--) if (pend[j].at <= t) { discover(pend[j].id, t, pend[j].nav); pend.splice(j, 1); }
      // scripts run in order once downloaded, after the HTML and CSS
      const css = byId.css, html = byId.html;
      while (xi < order.length) {
        const q = byId[order[xi]];
        if (!q || q.end == null || q.end > t || !css || css.end == null || !html || html.end == null) break;
        const s = Math.max(mt, t), e = s + execMs(q);
        execs.push({ s, e, id: q.id }); mt = e; xi++;
        if (lazy && q.id === 'app' && !byId.home) pend.push({ at: e, id: 'home' });
      }
      const allDone = reqs.every(q => q.end != null && q.end <= t) && pend.length === 0 && xi >= order.length && byId.font && t >= mt;
      if (ready == null && allDone) { ready = t; navStart = t + 800; if (lazy) pend.push({ at: navStart, id: 'settings', nav: true }); }
      if (ready != null && t >= navStart) {
        if (!lazy) { navEnd = navStart + 16; break; }
        const sq = byId.settings;
        if (sq && sq.end != null && sq.end <= t) { const s = Math.max(t, mt), e = s + execMs(sq); execs.push({ s, e, id: 'settings' }); navEnd = e + 16; break; }
      }
      t += 2;
    }
    const net = reqs.filter(q => q.kind === 'net' || q.kind === '304');
    return {
      reqs, execs, ready, navStart, navEnd, total: navEnd + 200,
      bytes: net.reduce((s, q) => s + q.size, 0), requests: net.length,
      hits: reqs.filter(q => q.kind === 'hit').length, stale: reqs.filter(q => q.kind === 'stale').length
    };
  }

  add(sim3d({
    id: 'web-loading', track: 'web', title: 'Bundles, code splitting and caching',
    tags: 'bundle code splitting lazy loading chunks preload modulepreload cache-control immutable content hash compression brotli gzip http2 cdn waterfall',
    blurb: 'Load one big bundle or split chunks over slow and fast networks, then come back: hashed file names and long cache lifetimes make repeat visits nearly free.',
    viz: {
      kind: 'sim', height: 460, panel: 'Network', alt: 'A request waterfall between a browser, its HTTP cache and a CDN edge',
      intro: 'First visit on a 4G phone with one big uncompressed bundle. Turn on compression and splitting, then switch to a repeat visit.',
      legend: [['var(--red)', 'Request'], ['var(--slate)', 'Bytes from the network'], ['var(--gold)', 'Served from the browser cache']],
      mount(api) {
        const net = Net();
        const N = { cdn: { id: 'cdn', label: 'CDN edge', x: 0, y: 0, click: true }, br: { id: 'br', label: 'Browser', x: 0, y: .5, click: true }, hc: { id: 'hc', label: 'Cache', x: 0, y: 1, click: true } };
        const o = { bund: 'one', comp: 'none', net: 'mob', cache: 'hash', pre: false };
        let visit = 'first', L = null, cmp = {}, ev = [], i = 0, p = 0, f = 1, cuts = [];
        api.controls(
          S('bund', 'JavaScript', [['one', 'One big bundle'], ['split', 'Split chunks, all loaded'], ['lazy', 'Split + lazy routes']], 'one') +
          S('comp', 'Compression', [['none', 'None'], ['gzip', 'gzip'], ['br', 'Brotli']], 'none') +
          S('net', 'Network', [['fast', 'Fast broadband'], ['mob', '4G phone'], ['slow', 'Slow 3G']], 'mob') +
          S('cache', 'Caching', [['hash', 'Hashed names, cache 1 year'], ['reval', 'Plain names, revalidate always'], ['short', 'Plain names, cache 10 min']], 'hash') +
          S('visit', 'Visit', [['first', 'First visit'], ['repeat', 'Repeat visit'], ['deploy', 'Repeat after a deploy']], 'first') +
          C('pre', 'Preload font and route chunk', false) + B('go', 'Reload page', true), change);
        function change(k, v) {
          if (k === 'visit') visit = v; else if (k !== 'go') o[k] = v;
          start();
          const msg = {
            bund: { one: 'One bundle: a single request, but every change to any code invalidates the whole file.', split: 'Split chunks: vendor code, app code and each route in its own file. The same bytes, more requests, much better caching.', lazy: 'Lazy routes: only the code for the current page loads; Settings and Admin are fetched when the user goes there.' }[o.bund],
            comp: { none: 'No compression: text files travel at full size.', gzip: 'gzip shrinks JavaScript, CSS and HTML to roughly a third. Images and fonts are already compressed.', br: 'Brotli is typically 15 to 20 percent smaller than gzip for text. Precompress at build time and serve with Content-Encoding: br.' }[o.comp],
            cache: { hash: 'Hashed names: a file\'s URL changes whenever its content does, so it can be cached for a year as immutable. Only the HTML is revalidated.', reval: 'Plain names with no-cache: every repeat visit asks about every file. Unchanged files answer 304 Not Modified, but each question costs a round trip.', short: 'Plain names cached for 10 minutes: repeat visits are fast, but after a deploy the browser can mix new HTML with old JavaScript.' }[o.cache],
            visit: { first: 'First visit: the cache is empty, so everything comes over the network.', repeat: 'Repeat visit: the HTTP cache already holds the files from the first visit.', deploy: 'Repeat visit after a deploy that changed only the app code.' }[visit],
            pre: o.pre ? 'Preload: the HTML tells the browser about the font and the route chunk up front, so they no longer wait for CSS or app.js.' : 'No preload: the font waits for the CSS, and a lazy route chunk waits for app.js to run.',
            net: { fast: 'Fast broadband: 30 ms round trips, about 50 Mbps.', mob: '4G phone: 100 ms round trips, about 10 Mbps.', slow: 'Slow 3G: 400 ms round trips, about 400 kbps. Bytes dominate everything.' }[o.net]
          }[k];
          if (msg) api.say(msg);
        }
        function start() {
          cuts = [];
          L = simLoad(o, visit);
          cmp = { first: simLoad(o, 'first'), repeat: simLoad(o, 'repeat'), deploy: simLoad(o, 'deploy') };
          i = 0; p = 0; f = clamp(9000 / L.total, 0.3, 10);
          clearPage(net);
          script();
        }
        function script() {
          ev = [];
          const r = NET3[o.net].rtt;
          L.reqs.forEach(q => {
            if (q.kind === 'hit') ev.push({ at: q.disc, end: q.disc + 200, a: 'hc', b: 'br', cls: 'pk-g', label: q.base });
            else if (q.kind === 'stale') ev.push({ at: q.disc, end: q.disc + 200, a: 'hc', b: 'br', cls: 'pk-x', label: 'old ' + q.base, say: `Broken: the new HTML expects the new ${q.base}.js, but the browser used its cached old copy for up to 10 minutes. This is why plain file names cannot get long cache lifetimes.` });
            else {
              ev.push({ at: q.disc, end: q.disc + r / 2, a: 'br', b: 'cdn', cls: 'pk-r', label: '' });
              ev.push({ at: q.disc + r / 2, end: q.end, a: 'cdn', b: 'br', cls: 'pk', label: q.kind === '304' ? '304' : q.base, id: q.id });
            }
          });
          ev.push({ at: L.ready, say: `Ready in ${fmt(L.ready)}: ${fmtKB(L.bytes)} over ${L.requests} network request${L.requests === 1 ? '' : 's'}, ${L.hits} from cache.` });
          ev.push({ at: L.navEnd, say: o.bund === 'lazy' ? `The user opened Settings: its chunk loaded on demand in ${fmt(L.navEnd - L.navStart)}. Prefetching it when the browser is idle would hide this.` : `The user opened Settings: instant, because its code was already downloaded with everything else.` });
          ev.sort((x, y) => x.at - y.at);
        }
        const cutNow = () => cuts.find(c => p >= c.a && p < c.b);
        /* Plan the rest of this load again with the line cut (or back). What already happened stays the same. */
        function replan() {
          L = simLoad(o, visit, cuts);
          script();
          i = ev.findIndex(e => e.at > p);
          if (i < 0) i = ev.length;
          net.ps.forEach(k => { // files on their way slow down or speed up from where they are
            const q = k.id && L.reqs.find(x => x.id === k.id), left = q ? (q.end - p) * f : 0;
            if (left > 0) { const done = Math.min(.95, k.t / k.dur); k.t = left * done / (1 - done); k.dur = k.t + left; }
          });
        }
        function cutLine() {
          const on = cutNow();
          if (on) {
            on.b = p;
            if (on.b <= on.a) cuts.splice(cuts.indexOf(on), 1);
            replan();
            api.say('The line is back. Files continue from where they stopped.');
            return;
          }
          const over = L.reqs.every(q => q.end <= p);
          if (over || cuts.length >= 6) start(); // nothing left to interrupt: load the page again and cut that
          const d = 4000 / f, saved = L.reqs.filter(q => q.kind === 'hit').length;
          cuts.push({ a: p, b: p + d });
          replan();
          api.say(`The line to the CDN is cut for ${fmt(d)}. Downloads stop and wait.${saved ? ' Files in the browser cache do not need the line.' : ' Nothing is in the browser cache, so the page can only wait.'}`, true);
        }
        start();
        const rows = () => L.reqs.slice().sort((a, b) => a.disc - b.disc);
        const BAR = { net: 'slate', '304': 'def', hit: 'gold', stale: 'red' };
        const subs = () => {
          const off = !!cutNow(), inCache = L.reqs.filter(q => (q.kind === 'hit' || q.kind === 'stale') && q.disc <= p).length;
          N.br.sub = p < L.ready ? (off ? 'waiting' : 'loading') : p < L.navStart ? 'ready' : p < L.navEnd ? 'opening Settings' : 'on Settings';
          N.cdn.sub = off ? 'no connection' : { none: 'uncompressed', gzip: 'gzip', br: 'Brotli' }[o.comp];
          N.cdn.cls = off ? 'down' : '';
          N.hc.sub = visit === 'first' ? 'empty' : `${inCache} hit${inCache === 1 ? '' : 's'}`;
        };
        const cdnEdge = () => (cutNow() ? 'cut' : hotEdge(net, 'cdn', 'br') ? 'hot' : '');
        const FILL = { net: 'f-done', '304': 'f-def', hit: 'f-act', stale: 'f-cmp' };
        return {
          tick(dt) {
            net.tick(dt);
            p += dt / f;
            while (i < ev.length && ev[i].at <= p) {
              const e = ev[i++];
              if (e.a) net.send(N[e.a], N[e.b], { dur: Math.max(300, (e.end - e.at) * f), cls: e.cls, label: e.label }).id = e.id;
              if (e.say) api.say(e.say, e.cls === 'pk-x');
            }
            if (p > L.total + 2600 / f) start();
          },
          hands: () => [
            { id: 'br', do: 'Reload the page' },
            { id: 'cdn', do: cutNow() ? 'Reconnect the line' : 'Cut the line' },
            { id: 'hc', do: visit === 'first' ? 'Come back with a cache' : 'Clear the browser cache' }
          ],
          click(id) {
            if (id === 'br') { start(); api.say('The page loads again from the start.'); }
            if (id === 'cdn') cutLine();
            if (id === 'hc') {
              visit = visit === 'first' ? 'repeat' : 'first';
              api.set('visit', visit); start();
              api.say(visit === 'first' ? 'The browser cache is empty. This visit downloads every file again.' : 'The user comes back, and the browser kept the files from last time. Gold means no download.');
            }
          },
          scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD);
            subs();
            const items = [edge3(N.cdn, N.br, cdnEdge()), edge3(N.br, N.hc, hotEdge(net, 'br', 'hc') ? 'hot' : '')];
            Object.values(N).forEach(n => items.push(node3(n, P3, w)));
            // Waterfall
            const xa = -W / 2 + w + 0.9, lw = Math.min(3, (W / 2 - 0.3 - xa) * 0.42), xb0 = xa + lw + 0.1, xb1 = W / 2 - 0.3, bwid = xb1 - xb0;
            const rs = rows(), n = rs.length + 1, ztop = -DD / 2 + 1.0, pitch = Math.min(0.8, (DD - 1.6) / n), sx = t => xb0 + bwid * clamp(t / L.total, 0, 1);
            const ph = ztop + (n - 1) * pitch;
            items.push({ t: 'tile', k: 'wf-bg', p: [(xa + xb1) / 2 - 0.05, 0.004, (ztop + ph) / 2], s: [xb1 - xa + 0.3, ph - ztop + pitch + 0.1], c: 'panel', o: 0.9 });
            items.push({ t: 'text', k: 'wf-t0', p: [xb0, 0.02, ztop - pitch * 0.9], text: '0 s', size: 0.24, c: 'muted', flat: true, ax: 'left' });
            items.push({ t: 'text', k: 'wf-t1', p: [xb1, 0.02, ztop - pitch * 0.9], text: fmt(L.total), size: 0.24, c: 'muted', flat: true, ax: 'right' });
            items.push({ t: 'text', k: 'wf-h', p: [xa, 0.02, ztop - pitch * 0.9], text: 'Waterfall', size: 0.26, c: 'ink', flat: true, ax: 'left' });
            const fs = Math.min(0.3, pitch * 0.48), lab = s => (s.length > lw / (fs * 0.56) ? s.slice(0, Math.floor(lw / (fs * 0.56)) - 1) + '.' : s);
            rs.forEach((q, j) => {
              const z = ztop + j * pitch;
              items.push({ t: 'text', k: 'wl-' + q.id, p: [xa, 0.02, z], text: lab(q.name), size: fs, c: q.disc <= p ? (q.nav ? 'gold' : 'ink') : 'muted', flat: true, ax: 'left' });
              if (p < q.disc) return;
              const e = q.end == null ? p : Math.min(q.end, p);
              if (q.kind === 'net' || q.kind === '304') {
                const wa = sx(Math.min(q.fb, p)) - sx(q.disc);
                if (wa > 0.01) items.push({ t: 'block', k: 'ww-' + q.id, nofit: true, snap: true, noPop: true, plain: true, p: [sx(q.disc) + wa / 2, 0.01, z], s: [wa, 0.04, pitch * 0.25], c: 'line' });
              }
              const s0 = q.kind === 'net' || q.kind === '304' ? q.fb : q.disc;
              if (p >= s0) { const bw2 = Math.max(q.kind === 'hit' || q.kind === 'stale' ? 0.12 : 0.05, sx(e) - sx(s0)); items.push({ t: 'block', k: 'wb-' + q.id, nofit: true, snap: true, noPop: true, plain: true, p: [sx(s0) + bw2 / 2, 0.01, z], s: [bw2, 0.14, pitch * 0.55], c: BAR[q.kind] }); }
            });
            const zm = ztop + rs.length * pitch;
            items.push({ t: 'text', k: 'wl-main', p: [xa, 0.02, zm], text: 'main thread', size: fs, c: 'ink', flat: true, ax: 'left' });
            L.execs.forEach((x, j) => { if (p >= x.s) { const bw2 = Math.max(0.05, sx(Math.min(x.e, p)) - sx(x.s)); items.push({ t: 'block', k: 'wx-' + j, nofit: true, snap: true, noPop: true, plain: true, p: [sx(x.s) + bw2 / 2, 0.01, zm], s: [bw2, 0.14, pitch * 0.55], c: 'c3' }); } });
            items.push({ t: 'block', k: 'wf-ph', nofit: true, snap: true, noPop: true, plain: true, p: [sx(Math.min(p, L.total)), 0.01, (ztop + zm) / 2], s: [0.025, 0.2, zm - ztop + pitch * 0.6], c: 'muted' });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 100), Pm = mapper(W, H, w, 34, 34);
            subs();
            let out = line(Pm(N.cdn), Pm(N.br), cdnEdge()) + line(Pm(N.br), Pm(N.hc), hotEdge(net, 'br', 'hc') ? 'hot' : '');
            Object.values(N).forEach(n => (out += box(n, Pm(n), w)));
            const xa = w + 34, lw = Math.min(150, (W - xa) * 0.3), xb0 = xa + lw, xb1 = W - 12, bwid = xb1 - xb0, sx = t => xb0 + bwid * clamp(t / L.total, 0, 1);
            const rs = rows(), n = rs.length + 1, top = 40, pitch = Math.min(34, (H - top - 16) / n);
            out += `<rect class="panel" x="${f1(xa - 8)}" y="${top - 28}" width="${f1(xb1 - xa + 14)}" height="${f1(n * pitch + 32)}" rx="10"/>` + T(xa, top - 10, 'Waterfall', 'nl', 'start') + T(xb0, top - 10, '0 s', 'mut', 'start') + T(xb1, top - 10, fmt(L.total), 'mut', 'end');
            rs.forEach((q, j) => {
              const y = top + j * pitch + pitch / 2;
              out += T(xa, y + 4, q.name, q.disc <= p ? 'pl' : 'mut', 'start', q.nav ? 'fill:var(--gold)' : '');
              if (p < q.disc) return;
              const e = q.end == null ? p : Math.min(q.end, p), s0 = q.kind === 'net' || q.kind === '304' ? q.fb : q.disc;
              if (s0 > q.disc) out += `<rect class="f-dim" x="${f1(sx(q.disc))}" y="${f1(y - 2)}" width="${f1(Math.max(1, sx(Math.min(s0, p)) - sx(q.disc)))}" height="4"/>`;
              if (p >= s0) out += `<rect class="${FILL[q.kind]}" x="${f1(sx(s0))}" y="${f1(y - 7)}" width="${f1(Math.max(q.kind === 'hit' || q.kind === 'stale' ? 7 : 2, sx(e) - sx(s0)))}" height="14" rx="3"/>`;
            });
            const ym = top + rs.length * pitch + pitch / 2;
            out += T(xa, ym + 4, 'main thread', 'pl', 'start');
            L.execs.forEach(x => { if (p >= x.s) out += `<rect class="o3" x="${f1(sx(x.s))}" y="${f1(ym - 7)}" width="${f1(Math.max(2, sx(Math.min(x.e, p)) - sx(x.s)))}" height="14" rx="3"/>`; });
            out += `<line x1="${f1(sx(Math.min(p, L.total)))}" x2="${f1(sx(Math.min(p, L.total)))}" y1="${top - 4}" y2="${f1(ym + 12)}" style="stroke:var(--ink);stroke-width:1;stroke-dasharray:3 3"/>`;
            return out + net.draw(Pm);
          },
          stats() {
            const doneQ = L.reqs.filter(q => q.end != null && q.end <= p && (q.kind === 'net' || q.kind === '304'));
            const bytes = doneQ.reduce((s, q) => s + q.size, 0), reqN = L.reqs.filter(q => q.disc <= p && (q.kind === 'net' || q.kind === '304')).length;
            const hits = L.reqs.filter(q => q.disc <= p && q.kind === 'hit').length, stale = L.reqs.filter(q => q.disc <= p && q.kind === 'stale').length;
            const row = (lab, x) => `<li><span>${lab}</span><b>${fmt(x.ready)}, ${fmtKB(x.bytes)}${x.stale ? ', broken' : ''}</b></li>`;
            const policy = { hash: 'HTML: Cache-Control: no-cache (revalidate). Assets: max-age=31536000, immutable.', reval: 'Every file: no-cache with an ETag. Unchanged files answer 304, one round trip each.', short: 'Assets: max-age=600 without a hash in the name. New HTML can meet old JavaScript.' }[o.cache];
            return `<div class="kpis">${kpi('Downloaded', fmtKB(bytes))}${kpi('Requests', reqN)}${kpi('Cache hits', hits, hits ? 'good' : '')}${kpi('Ready in', p >= L.ready ? fmt(L.ready) : '...', p >= L.ready && L.ready > 3000 ? 'bad' : '')}${kpi('Open Settings', p >= L.navEnd ? fmt(L.navEnd - L.navStart) : '...')}${stale ? kpi('Stale files', stale, 'bad') : kpi('Visit', { first: 'first', repeat: 'repeat', deploy: 'after deploy' }[visit])}</div>
              <h3>Same settings, three visits</h3><ol class="hops">${row('First visit', cmp.first)}${row('Repeat visit', cmp.repeat)}${row('After a deploy', cmp.deploy)}</ol>
              <p class="note">${policy} One HTTP/2 connection is shared by all requests; JavaScript costs about 0.4 ms per KB (uncompressed) to run.</p>`;
          }
        };
      }
    },
    body: `<h2>Ship less, ship it once</h2>
      <p>Loading performance comes down to three questions: how many bytes the user downloads, how many round trips sit in a chain before the page works, and how much of it can be reused next time. Bundling, code splitting, compression and HTTP caching each answer one of them.</p>
      <h3>Bundling and splitting</h3>
      <p>A bundler turns hundreds of source modules into a few files. One giant bundle is simple, but it has two costs. Every page pays for code it does not use, and any one-line change produces a new bundle, so every returning user downloads all of it again. <b>Code splitting</b> cuts the output into chunks:</p>
      <ul>
        <li><b>Vendor chunk:</b> third-party libraries that change rarely, so they stay cached across deploys.</li>
        <li><b>Route chunks:</b> each page loads its own code through a dynamic <code>import()</code>. Users who never open Admin never download it.</li>
        <li><b>Component chunks:</b> heavy widgets such as an editor, a chart or a map, loaded when they are needed.</li>
      </ul>
      <p>Splitting creates a new risk: <b>request chains</b>. If the route chunk is only discovered after <code>app.js</code> downloads and runs, that is a second trip in series. Fix it with <code>&lt;link rel="modulepreload"&gt;</code> or <code>preload</code> hints for what the current page needs, and <b>prefetch</b> likely next routes when the browser is idle or the user hovers a link.</p>
      <h3>HTTP/2 and HTTP/3 change the maths</h3>
      <p>With HTTP/1.1 a browser opened about six connections per host, so many small files queued up and concatenation was essential. HTTP/2 multiplexes many requests over one connection and HTTP/3 does the same over QUIC, which also avoids TCP head-of-line blocking. Requests are much cheaper, but not free: each file has headers and its own compression context, and very small files compress worse. The practical middle ground is a moderate number of chunks (tens, not hundreds), split along cache and route boundaries.</p>
      <h3>Compression</h3>
      <p>Text (HTML, CSS, JavaScript, JSON, SVG) compresses well: gzip often reaches a third of the original size and Brotli is usually 15 to 20 percent smaller than gzip. Precompress static files at build time at the highest level, and compress dynamic responses at a lower, faster level. Images, fonts and video are already compressed; shrink those with modern formats (AVIF, WebP, WOFF2) and correct dimensions instead.</p>
      <h3>Caching that is fast and safe</h3>
      <p>The standard recipe is <b>content hashing</b>. The build puts a hash of each file's content in its name, such as <code>app.8c41.js</code>. Because the URL changes whenever the content does, those files can be served with <code>Cache-Control: max-age=31536000, immutable</code>: the browser never even asks again. The HTML, which is the entry point that names the current files, is served with <code>no-cache</code> so it is revalidated every time; when nothing changed the server answers <code>304 Not Modified</code> with no body.</p>
      <ul>
        <li>Revalidating every asset is safe but costs a round trip per file on each visit, which hurts on high-latency networks.</li>
        <li>Long lifetimes on <b>unhashed</b> names are dangerous: after a deploy the browser can combine new HTML with old JavaScript.</li>
        <li>Keep old hashed files on the CDN for a while after a deploy, so users with an old page open can still lazy-load the chunks it expects.</li>
      </ul>
      <h3>What interviewers look for</h3>
      <p>Talk in budgets: for example under 170 KB of compressed JavaScript for the first route on a mid-range phone. Mention how you keep it: route-level splitting, bundle analysis in CI, a size check that fails the build, removing unused dependencies, and tree shaking. Separate first-visit cost (bytes and chains) from repeat-visit cost (cache policy), and explain deploys: what a returning user downloads when one line changes.</p>
      <p class="key">Hash every built file and cache it for a year as immutable, revalidate only the HTML, split by route and by how often code changes, preload what the current page needs, and compress all text with Brotli.</p>`,
    table: {
      title: 'Cache-Control by file type', head: ['File', 'Header', 'Why'],
      rows: [['index.html', 'no-cache', 'always check; 304 when unchanged'], ['app.8c41.js, styles.2b71.css', 'max-age=31536000, immutable', 'name changes with content'], ['hero.c3a8.avif, font.9e0d.woff2', 'max-age=31536000, immutable', 'same: hashed'], ['/api/products', 'private, max-age=0 or short', 'data, per user or fast-changing'], ['service worker file', 'no-cache', 'must pick up updates quickly']]
    },
    practice: {
      title: 'Questions to answer out loud',
      items: ['Design the asset pipeline and caching strategy for a large single-page app that deploys ten times a day.', 'Your first route ships 900 KB of JavaScript. How do you find out what is in it and bring it down?', 'With HTTP/2, should you still bundle? What are the trade-offs of many small files?', 'After a deploy, some users see a blank page and a "failed to fetch dynamically imported module" error. What happened and how do you prevent it?']
    },
    code: {
      title: 'Route splitting, prefetching and cache headers', src: `
// Route-level code splitting: each page becomes its own chunk.
import { lazy, Suspense } from 'react';

const Home = lazy(() => import('./pages/Home.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

export function App({ path }) {
  const Page = path === '/settings' ? Settings : Home;
  return (
    <Suspense fallback={<Spinner />}>
      <Page />
    </Suspense>
  );
}

// Warm the next route when the user shows intent (hover, focus or idle time).
export const prefetchSettings = () => import('./pages/Settings.jsx');

// Server or CDN rule: built files carry a content hash, e.g. settings.4b1e.js.
export function cacheHeaders(url) {
  if (url.startsWith('/assets/')) {
    return { 'Cache-Control': 'public, max-age=31536000, immutable' };
  }
  return { 'Cache-Control': 'no-cache' }; // HTML: revalidate, ETag gives a 304
}` }
  }));
})();
