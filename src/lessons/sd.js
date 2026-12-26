import { App } from '../registry.js';
import { Clock, Net, nodeW, mapper, T, box, line, kpi, meter, avg, pctl, pick, zipf, spark, PK3, nw3, map3, ROLE3, node3, edge3 } from './simkit.js';
/* Moving Parts: system design lessons. Each simulation keeps its own clock so
   pause and speed controls affect everything consistently.
   What the reader can do on the stage itself: hands() lists the items that can be tapped now and what
   a tap does, click(id) does it, and drag(id, phase, x, z, W, D) follows an item marked `grab`. */
(() => {
  'use strict';
  const { add, esc, ctl } = App;
  const { R, S, B, C, T: TXT } = ctl;

  /* Engine and drawing helpers live in simkit.js, shared with the web and mobile lessons. */
  let EVID = 0;

  /* =====================================================================
     1. Request journey
     ===================================================================== */
  add({
    id: 'request-journey', track: 'sd', title: 'What happens when you load a page', tags: 'dns cdn tls http latency architecture overview',
    blurb: 'Follow one request through DNS, a CDN, a load balancer, an app server, a cache and a database.',
    viz: {
      kind: 'sim', height: 400, panel: 'Latency budget', alt: 'A request travelling through the parts of a web system',
      intro: 'A request is on its way.',
      legend: [['var(--red)', 'Request'], ['var(--slate)', 'Response']],
      mount(api) {
        const N = {
          br: { id: 'br', label: 'Browser', x: 0, y: .5, click: true }, dns: { id: 'dns', label: 'DNS', x: .24, y: 0, click: true }, cdn: { id: 'cdn', label: 'CDN edge', x: .24, y: 1 },
          lb: { id: 'lb', label: 'Balancer', x: .44, y: .5 }, app: { id: 'app', label: 'App server', x: .7, y: .5 }, ca: { id: 'ca', label: 'Cache', x: 1, y: .08, click: true }, db: { id: 'db', label: 'Database', x: 1, y: .92 }
        };
        const E = [['br', 'dns'], ['br', 'cdn'], ['br', 'lb'], ['lb', 'app'], ['app', 'ca'], ['app', 'db']];
        const net = Net();
        let log = [], total = 0, busy = false, active = null, dnsWarm = false, cacheWarm = false, again = false;
        api.controls(B('go', 'Send request', true) + C('dns', 'DNS answer cached', false) + C('cache', 'Product already in cache', false), (k, v) => {
          if (k === 'go') run(); else if (k === 'dns') dnsWarm = v; else if (k === 'cache') cacheWarm = v;
        });
        function run() {
          if (busy) return;
          busy = true; log = []; total = 0;
          const st = [], knewDns = dnsWarm;
          let hit = false;
          if (!dnsWarm) st.push(['br', 'dns', 'Ask DNS: what is the IP address of shop.example.com?', 20, 'DNS lookup'], ['dns', 'br', 'DNS answers 203.0.113.7, the load balancer, with a time-to-live of 5 minutes.', 20, 'DNS answer']);
          st.push(['br', 'cdn', 'Fetch app.js and images from the nearest CDN edge.', 12, 'Static files: request'], ['cdn', 'br', 'The edge already has them, so the origin servers never see this traffic.', 12, 'Static files: response']);
          st.push(['br', 'lb', 'Open a TCP + TLS connection to the balancer and send GET /api/products/42.', 45, 'TCP + TLS + request'], ['lb', 'app', 'The balancer picks a healthy app server.', 1, 'Balancer to app'], ['app', 'ca', 'The app asks the cache for product:42.', 1, 'Cache lookup']);
          // What the cache holds is decided when the request gets there, so it can still change on the way.
          st.push(() => (hit = cacheWarm) ? [['ca', 'app', 'Cache hit: the product comes back from memory in under a millisecond.', 1, 'Cache hit']]
            : [['ca', 'app', 'Cache miss: the app has to ask the database.', 1, 'Cache miss'], ['app', 'db', 'SELECT * FROM products WHERE id = 42', 2, 'DB query'], ['db', 'app', 'The database finds the row through its primary-key index.', 8, 'DB result'], ['app', 'ca', 'Save the row in the cache for 10 minutes so the next request is fast.', 1, 'Cache fill']]);
          st.push(['app', 'lb', 'The app builds the JSON response: 200 OK.', 3, 'Build response'], ['lb', 'br', 'The response travels back and the browser renders the page.', 25, 'Response to browser']);
          let k = 0;
          const next = () => {
            if (k >= st.length) {
              busy = false; active = null;
              api.say(`Done in about ${total} ms. ${knewDns && hit ? 'With DNS and data cached, most of the time is network distance.' : dnsWarm && cacheWarm ? 'Send it again: the DNS answer and the product are cached now.' : 'Send it again to see what the forgotten answer costs.'}`);
              if (again) { again = false; run(); }
              return;
            }
            if (typeof st[k] === 'function') st.splice(k, 1, ...st[k]());
            const [a, b, msg, ms, short] = st[k++];
            active = [a, b];
            api.say(msg);
            net.send(N[a], N[b], { dur: 650 + ms * 10, cls: (b === 'br' || (a !== 'br' && (b === 'lb' || (b === 'app' && a !== 'lb')))) ? 'pk' : 'pk-r', done: () => {
              total += ms; log.push([short, ms]);
              if (short === 'DNS answer') { dnsWarm = true; api.set('dns', true); }
              if (short === 'Cache fill') { cacheWarm = true; api.set('cache', true); }
              next();
            } });
          };
          next();
        }
        let fresh = true; // the first request leaves on the first tick, after a tour step has set DNS and the cache
        return {
          tick(dt) { if (fresh) { fresh = false; if (!busy) run(); } net.tick(dt); },
          hands: () => [
            { id: 'br', do: !busy ? 'Send a request' : again ? 'Cancel the next one' : 'Send one more after this' },
            { id: 'dns', do: dnsWarm ? 'Make DNS forget' : 'Make DNS remember' },
            { id: 'ca', do: cacheWarm ? 'Empty the cache' : 'Put the product in cache' }
          ],
          click(id) {
            if (id === 'br') {
              if (!busy) { run(); return; }
              again = !again;
              api.say(again ? 'One more request will leave as soon as this one is back.' : 'The waiting request is cancelled.');
            }
            if (id === 'dns') {
              dnsWarm = !dnsWarm; api.set('dns', dnsWarm);
              api.say(dnsWarm ? 'The DNS answer is remembered. The next request skips the lookup and saves about 40 ms.' : 'The DNS answer is forgotten. The next request has to look up the address first.');
            }
            if (id === 'ca') {
              cacheWarm = !cacheWarm; api.set('cache', cacheWarm);
              api.say(cacheWarm ? 'The product is in the cache. The next lookup there will be a hit.' : 'The cache is empty. The next lookup misses, and the app has to ask the database.');
            }
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD);
            N.br.sub = again ? '1 more waiting' : '';
            N.dns.sub = dnsWarm ? 'cached' : '';
            N.ca.sub = cacheWarm ? 'warm' : 'cold';
            const items = E.map(([a, b]) => edge3(N[a], N[b], active && ((active[0] === a && active[1] === b) || (active[0] === b && active[1] === a)) ? 'hot' : ''));
            Object.values(N).forEach(n => items.push(node3(n, P3, w)));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W), P = mapper(W, H, w, 34, 34);
            N.br.sub = again ? '1 more waiting' : '';
            N.dns.sub = dnsWarm ? 'cached' : '';
            N.ca.sub = cacheWarm ? 'warm' : 'cold';
            let o = '';
            E.forEach(([a, b]) => { const hot = active && ((active[0] === a && active[1] === b) || (active[0] === b && active[1] === a)); o += line(P(N[a]), P(N[b]), hot ? 'hot' : ''); });
            Object.values(N).forEach(n => (o += box(n, P(n), w)));
            return o + net.draw(P);
          },
          stats: () => `<div class="kpis">${kpi('Elapsed', total + ' ms', 'bad')}${kpi('Steps', log.length)}</div><ol class="hops">${log.map(([m, ms]) => `<li><span>${esc(m)}</span><b>${ms} ms</b></li>`).join('')}</ol><p class="note">Times are typical for a user a few hundred kilometres from the data centre. The animation is slowed down so you can follow it.</p>`
        };
      }
    },
    body: `<h2>The map every design starts from</h2>
      <p>Almost every system design interview grows out of this picture. Knowing what each box does, and roughly what it costs in time, lets you reason about where to add capacity and where things break.</p>
      <h3>Step by step</h3>
      <ol><li><b>DNS</b> turns a name into an IP address. The browser, the operating system and the resolver all cache the answer for its time-to-live, so most requests skip this.</li><li><b>CDN</b> edges near the user serve images, scripts and video. They absorb most bytes and keep them off your servers.</li><li><b>TCP and TLS</b> handshakes cost one to three round trips before any data flows. HTTP/2 reuses one connection for many requests; HTTP/3 (QUIC) shortens the handshake.</li><li><b>The load balancer</b> spreads requests across identical app servers and stops sending to unhealthy ones.</li><li><b>App servers</b> should be stateless: any server can handle any request because sessions live in a shared store. That's what makes adding servers easy.</li><li><b>The cache</b> keeps hot data in memory. A hit avoids the database entirely.</li><li><b>The database</b> is the source of truth and usually the hardest part to scale.</li></ol>
      <p class="key">Interview habit: draw this skeleton first, then ask which box will be the bottleneck for the numbers in the question.</p>`,
    table: { title: 'Where the time goes', head: ['Step', 'Typical cost'], rows: [['DNS lookup (uncached)', '20–120 ms'], ['TCP + TLS 1.3 handshake', '1–2 round trips'], ['Round trip, same city', '1–5 ms'], ['Round trip, across an ocean', '80–150 ms'], ['Cache read (in-memory store)', '< 1 ms'], ['Indexed database read', '1–10 ms'], ['Full table scan, large table', 'seconds']] },
    practice: { title: 'Questions to answer out loud', items: ['What happens when you type a URL into a browser and press Enter?', 'Why should app servers be stateless, and where does session data go instead?', 'Which parts of this picture would you scale first for 10× more users?', 'What is a DNS TTL, and what goes wrong if it is very long during a migration?'] }
  });

  /* =====================================================================
     2. Load balancing
     ===================================================================== */
  add({
    id: 'load-balancing', track: 'sd', title: 'Load balancing', tags: 'round robin least connections health check horizontal scaling',
    blurb: 'Spread traffic across servers, compare algorithms, and click a server to crash it.',
    viz: {
      kind: 'sim', height: 430, alt: 'Requests flowing through a load balancer to four servers',
      intro: 'Server 4 is slower than the others. Switch to least connections and watch its queue drain. Click any server to crash it.',
      legend: [['var(--red)', 'Request'], ['var(--slate)', 'Response'], ['var(--gold)', 'Waiting in a server queue']],
      mount(api) {
        const clk = Clock(), net = Net();
        const U = { id: 'u', label: 'Users', x: 0, y: .5, click: true }, LB = { id: 'lb', label: 'Balancer', x: .33, y: .5 };
        const SV = [0, 1, 2, 3].map(i => ({ id: 's' + i, label: 'Server ' + (i + 1), x: .74, y: i / 3, cap: 2, act: 0, q: [], done: 0, up: true, ep: 0, click: true }));
        let algo = 'rr', rate = 5, rr = 0, acc = 0, lat = [], errs = 0, slow = true;
        api.controls(S('algo', 'Algorithm', [['rr', 'Round robin'], ['lc', 'Least connections'], ['rand', 'Random'], ['hash', 'IP hash (sticky)']], 'rr') + R('rate', 'Requests / sec', 1, 12, 1, 5) + C('slow', 'Server 4 is slower', true), (k, v) => {
          if (k === 'algo') { algo = v; lat = []; api.say({ rr: 'Round robin: each server gets the next request in turn, whatever its load.', lc: 'Least connections: each request goes to the server with the fewest requests in progress or waiting.', rand: 'Random: simple and stateless, fine at large scale, lumpy at small scale.', hash: 'IP hash: the same user always lands on the same server. Good for local caches, bad for balance.' }[v]); }
          if (k === 'rate') rate = v;
          if (k === 'slow') slow = v;
        });
        const spawn = () => { const req = { t0: clk.t, c: Math.floor(Math.random() * 6) }; net.send(U, LB, { dur: 450, cls: 'pk-r', done: () => route(req) }); };
        function route(req) {
          const up = SV.filter(s => s.up);
          if (!up.length) { errs++; net.send(LB, U, { dur: 450, cls: 'pk-x', label: '503' }); return; }
          let s;
          if (algo === 'rr') s = up[rr++ % up.length];
          else if (algo === 'lc') s = up.reduce((m, x) => (x.act + x.q.length < m.act + m.q.length ? x : m));
          else if (algo === 'rand') s = pick(up);
          else s = up[(req.c * 7 + 3) % up.length];
          net.send(LB, s, { dur: 420, cls: 'pk-r', done: () => arrive(s, req) });
        }
        function arrive(s, req) {
          if (!s.up) { errs++; net.send(s, U, { dur: 600, cls: 'pk-x', label: 'error' }); return; }
          if (s.act < s.cap) start(s, req); else s.q.push(req);
        }
        function start(s, req) {
          s.act++;
          const ep = s.ep, ms = (s.id === 's3' && slow ? 2700 : 850) * (0.75 + Math.random() * 0.5);
          clk.after(ms, () => {
            if (s.ep !== ep) return;
            s.act--; s.done++;
            net.send(s, LB, { dur: 420, cls: 'pk', done: () => net.send(LB, U, { dur: 450, cls: 'pk', done: () => { lat.push(clk.t - req.t0); if (lat.length > 60) lat.shift(); } }) });
            if (s.q.length) start(s, s.q.shift());
          });
        }
        return {
          tick(dt) { clk.tick(dt); net.tick(dt); acc += dt * rate / 1000; while (acc >= 1) { acc--; spawn(); } },
          hands: () => [{ id: 'u', do: 'Send 10 more requests' }, ...SV.map(s => ({ id: s.id, do: (s.up ? 'Crash ' : 'Restart ') + s.label }))],
          click(id) {
            if (id === 'u') { for (let i = 0; i < 10; i++) clk.after(i * 60, spawn); api.say('Ten extra requests arrive almost at once. The balancer has to find a place for all of them.'); return; }
            const s = SV.find(x => x.id === id);
            if (!s) return;
            s.up = !s.up;
            if (!s.up) { const lost = s.act + s.q.length; errs += lost; s.act = 0; s.q = []; s.ep++; api.say(`${s.label} crashed. ${lost} in-flight request${lost === 1 ? '' : 's'} failed. Health checks mark it down, and the balancer stops sending it traffic.`, true); }
            else api.say(`${s.label} passed its health check and is back in rotation.`);
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD, { r: 0.45 }), items = [edge3(U, LB)];
            SV.forEach(s => items.push(edge3(LB, s, s.up ? '' : 'cut')));
            items.push(node3({ ...U, sub: errs ? errs + ' failed' : '' }, P3, w), node3(LB, P3, w));
            SV.forEach(s => {
              s.cls = s.up ? (s.q.length > 3 ? 'hot' : '') : 'down';
              s.sub = s.up ? `${s.act} of ${s.cap} busy` : 'down: click';
              items.push(node3(s, P3, w));
              const p = P3(s), x = p[0] + w / 2 + 0.3, n = Math.min(s.q.length, 10);
              items.push({ t: 'tile', k: 'qz-' + s.id, p: [x, 0.005, p[2]], s: [0.42, 0.42], c: 'gold', o: 0.18 });
              for (let k = 0; k < n; k++) items.push({ t: 'block', k: `q-${s.id}-${k}`, nofit: true, p: [x, k * 0.2, p[2]], s: [0.3, 0.16, 0.3], c: 'gold', glow: true, plain: true });
              if (s.q.length > n) items.push({ t: 'text', k: 'qn-' + s.id, nofit: true, p: [x, n * 0.2 + 0.25, p[2]], text: '+' + (s.q.length - n), size: 0.24, c: 'gold', bill: true });
            });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { r: 0.45 })),
          draw(W, H) {
            const w = nodeW(W, 104), P = mapper(W, H, w, 34, 34);
            let o = line(P(U), P(LB));
            SV.forEach(s => (o += line(P(LB), P(s), s.up ? '' : 'cut')));
            o += box({ ...U, sub: errs ? errs + ' failed' : '' }, P(U), w) + box(LB, P(LB), w);
            SV.forEach(s => {
              s.cls = s.up ? (s.q.length > 3 ? 'hot' : '') : 'down';
              s.sub = s.up ? `${s.act} of ${s.cap} busy` : 'down: click';
              const c = P(s);
              o += box(s, c, w);
              const x0 = c.x + w / 2 + 8, room = Math.floor((W - x0 - 8) / 10), n = Math.min(s.q.length, Math.max(0, room - 2));
              for (let k = 0; k < n; k++) o += `<rect class="f-act" x="${x0 + k * 10}" y="${c.y - 6}" width="7" height="12" rx="2"/>`;
              if (s.q.length > n) o += T(x0 + n * 10 + 2, c.y + 5, '+' + (s.q.length - n), 'pl', 'start');
            });
            return o + net.draw(P);
          },
          stats() {
            const tot = SV.reduce((a, s) => a + s.done, 0) || 1;
            return `<div class="kpis">${kpi('Avg response', (avg(lat) / 1000).toFixed(1) + ' s')}${kpi('p95 response', (pctl(lat, .95) / 1000).toFixed(1) + ' s', pctl(lat, .95) > 6000 ? 'bad' : '')}${kpi('Failed', errs, errs ? 'bad' : '')}${kpi('Queued', SV.reduce((a, s) => a + s.q.length, 0))}</div>
              <h3>Share of requests served</h3>${SV.map(s => meter(s.label.replace('Server ', 'Server '), s.done / tot, s.done, !s.up)).join('')}
              <p class="note">Times include the slowed-down animation. Compare algorithms by the p95, not the average.</p>`;
          }
        };
      }
    },
    body: `<h2>One address, many servers</h2>
      <p>A load balancer accepts every request and forwards it to one of several identical servers. It lets you add capacity by adding machines (horizontal scaling) and limits the damage of a failure: when a health check fails, the server leaves the pool and new requests go elsewhere. Requests already on that server can still fail unless something sends them again.</p>
      <h3>Choosing a server</h3>
      <ul><li><b>Round robin</b> is simple and fair when servers and requests are uniform. One slow server still gets its full share, and its queue grows.</li><li><b>Least connections</b> adapts to slow servers and long requests automatically.</li><li><b>Weighted</b> versions give bigger machines more traffic.</li><li><b>Hashing</b> (by IP, user or URL) keeps a user on one server. Useful for local caches, but a server leaving reshuffles many users; consistent hashing limits that.</li><li><b>Power of two choices:</b> pick two servers at random and use the less busy one. Nearly as good as least connections with almost no shared state.</li></ul>
      <h3>Layer 4 vs layer 7</h3>
      <p>An L4 balancer routes TCP connections by address and port: fast and protocol-blind. An L7 balancer reads HTTP, so it can route /api and /images to different pools, terminate TLS, and retry idempotent requests.</p>
      <p class="key">The balancer itself must not be a single point of failure: run a pair with a floating IP, or several behind DNS or anycast.</p>`,
    table: { title: 'Algorithms compared', head: ['Algorithm', 'Handles slow servers', 'Sticky', 'State needed'], mono: false, rows: [['Round robin', 'no', 'no', 'a counter'], ['Weighted round robin', 'if weights are right', 'no', 'weights'], ['Least connections', 'yes', 'no', 'live counts'], ['Random / two choices', 'two choices: mostly', 'no', 'none / little'], ['IP or consistent hash', 'no', 'yes', 'hash ring']] },
    practice: { title: 'Questions to answer out loud', items: ['How does a load balancer know a server is unhealthy? What should a health-check endpoint test?', 'Why do sticky sessions make scaling and deploys harder?', 'How would you avoid the balancer being a single point of failure?', 'When would you pick an L4 balancer over an L7 one?'] },
    code: {
      title: 'Least connections and power of two choices', src: `
import random

class Balancer:
    def __init__(self, servers):
        self.active = {s: 0 for s in servers}   # requests in progress
        self.healthy = set(servers)

    def least_connections(self):
        return min(self.healthy, key=lambda s: self.active[s])

    def two_choices(self):
        pool = sorted(self.healthy)
        if len(pool) < 2:
            return pool[0] if pool else None     # nothing to compare
        a, b = random.sample(pool, 2)
        return a if self.active[a] <= self.active[b] else b

    def start(self, server):
        self.active[server] += 1

    def finish(self, server):
        self.active[server] -= 1

    def health_check_failed(self, server):
        self.healthy.discard(server)` }
  });

  /* =====================================================================
     3. Caching
     ===================================================================== */
  add({
    id: 'caching', track: 'sd', title: 'Caching and eviction', tags: 'cache aside lru lfu fifo hit ratio redis memcached',
    blurb: 'Keep hot data in memory, choose what to evict, and watch the hit ratio respond.',
    viz: {
      kind: 'sim', height: 420, alt: 'An app reading through a cache in front of a database',
      intro: 'Cache-aside: the app checks the cache first and only goes to the database on a miss.',
      legend: [['var(--red)', 'Request / miss'], ['var(--slate)', 'Data returned'], ['var(--gold)', 'Cache write']],
      mount(api) {
        const clk = Clock(), net = Net();
        const APP = { id: 'app', label: 'App server', x: 0, y: .5, click: true }, CA = { id: 'ca', label: 'Cache', x: .7, y: 0 }, DB = { id: 'db', label: 'Database', x: .7, y: 1 };
        const KEYS = 'ABCDEFGHIJ'.split('');
        let cap = 4, policy = 'lru', rate = 3, dist = 'skew', acc = 0, hits = 0, misses = 0, lat = [], dbT = [], evicted = null;
        let E = [];
        const counts = {};
        KEYS.forEach(k => (counts[k] = 0));
        let skewPick = zipf(KEYS.length, 1.2);
        api.controls(S('policy', 'Eviction', [['lru', 'Least recently used'], ['lfu', 'Least frequently used'], ['fifo', 'First in, first out']], 'lru') + R('cap', 'Cache slots', 1, 8, 1, 4) + S('dist', 'Traffic', [['skew', 'Some keys are popular'], ['uniform', 'All keys equally likely']], 'skew') + R('rate', 'Requests / sec', 1, 6, 1, 3) + B('flush', 'Flush cache'), (k, v) => {
          if (k === 'policy') { policy = v; hits = misses = 0; }
          if (k === 'cap') { cap = v; while (E.length > cap) evict(); hits = misses = 0; }
          if (k === 'dist') { dist = v; hits = misses = 0; }
          if (k === 'rate') rate = v;
          if (k === 'flush') flush();
        });
        function flush() { E = []; hits = misses = 0; api.say('Cache flushed. Every request misses until it warms up again: this "cold start" is why flushing a big cache in production can knock over the database.', true); }
        const victim = () => {
          const by = { lru: (a, b) => a.t - b.t, lfu: (a, b) => a.f - b.f || a.t - b.t, fifo: (a, b) => a.ins - b.ins }[policy];
          return E.slice().sort(by)[0];
        };
        function evict() { const v = victim(); E = E.filter(e => e !== v); evicted = { k: v.k, until: clk.t + 1400 }; }
        function put(k) {
          const e = E.find(x => x.k === k);
          if (e) { e.t = clk.t; return; }
          if (E.length >= cap) evict();
          E.push({ k, f: 1, t: clk.t, ins: clk.t, flash: clk.t + 700 });
        }
        const RARE = KEYS[KEYS.length - 1];
        function req(key) {
          const k = key || KEYS[dist === 'skew' ? skewPick() : Math.floor(Math.random() * KEYS.length)];
          counts[k]++;
          net.send(APP, CA, { dur: 420, cls: 'pk-r', label: 'get ' + k, done: () => {
            const e = E.find(x => x.k === k);
            if (e) {
              e.f++; e.t = clk.t; e.flash = clk.t + 500; hits++;
              net.send(CA, APP, { dur: 420, cls: 'pk', label: k, done: () => { lat.push(1); if (lat.length > 60) lat.shift(); } });
            } else {
              misses++;
              net.send(CA, APP, { dur: 420, cls: 'pk-x', label: 'miss', done: () => net.send(APP, DB, { dur: 520, cls: 'pk-r', label: 'select ' + k, done: () => { dbT.push(clk.t); net.send(DB, APP, { dur: 520, cls: 'pk', label: k, done: () => { lat.push(15); if (lat.length > 60) lat.shift(); net.send(APP, CA, { dur: 420, cls: 'pk-g', label: 'set ' + k, done: () => put(k) }); } }); } }) });
            }
          } });
        }
        return {
          tick(dt) { clk.tick(dt); net.tick(dt); acc += dt * rate / 1000; while (acc >= 1) { acc--; req(); } dbT = dbT.filter(t => t > clk.t - 5000); },
          // Every cached key can be tapped; only the first six (the popular ones) get a button, to keep the row short.
          hands: () => [{ id: 'app', do: `Ask for key ${RARE}` }, ...(E.length ? [{ id: 'ca', do: 'Flush the cache' }] : []), ...E.map(e => e.k).sort().slice(0, 6).map(k => ({ id: 'ck-' + k, do: 'Evict key ' + k }))],
          click(id) {
            if (id === 'app') { api.say(`The app asks for key ${RARE}. ${E.some(e => e.k === RARE) ? 'It is in the cache, so this is quick.' : `It is not in the cache, so the database has to answer. Then ${RARE} takes a slot${E.length >= cap ? ', and another key has to leave' : ''}.`}`); req(RARE); return; }
            if (id === 'ca') { if (E.length) flush(); else api.say('The cache is empty already.'); return; }
            const e = E.find(x => 'ck-' + x.k === id);
            if (!e) return;
            E = E.filter(x => x !== e);
            evicted = { k: e.k, until: clk.t + 1400 };
            api.say(`You took key ${e.k} out of the cache. The next request for ${e.k} misses and has to go to the database.`);
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD, { t: 0.4 }), items = [edge3(APP, CA), edge3(APP, DB)];
            items.push(node3(APP, P3, w), node3({ ...DB, sub: `${(dbT.length / 5).toFixed(1)} queries/s` }, P3, w));
            const c = P3(CA), slot = Math.max(0.42, Math.min(0.85, Math.min(W * 0.5, 6) / cap - 0.14)), pw = cap * (slot + 0.14) + 0.5, pd = slot + 0.85;
            const cx = Math.min(W / 2 - pw / 2 - 0.1, c[0]), z = c[2];
            items.push({ t: 'block', k: 'n-ca', pid: 'ca', pick: true, p: [cx, 0, z], s: [pw, 0.16, pd], c: 'panel', noPop: true });
            items.push({ t: 'text', k: 'ca-l', p: [cx - pw / 2 + 0.2, 0.18, z - pd / 2 + 0.24], text: `Cache, ${{ lru: 'LRU', lfu: 'LFU', fifo: 'FIFO' }[policy]}`, size: 0.24, c: 'ink', flat: true, ax: 'left' });
            items.push({ t: 'text', k: 'ca-r', p: [cx + pw / 2 - 0.2, 0.18, z - pd / 2 + 0.24], text: 'next out', size: 0.2, c: 'muted', flat: true, ax: 'right' });
            const order = E.slice().sort({ lru: (a, b) => b.t - a.t, lfu: (a, b) => b.f - a.f || b.t - a.t, fifo: (a, b) => b.ins - a.ins }[policy]);
            for (let i = 0; i < cap; i++) {
              const e = order[i], x = cx - pw / 2 + 0.25 + slot / 2 + i * (slot + 0.14), zz = z + 0.16;
              items.push({ t: 'tile', k: 'slot' + i, p: [x, 0.165, zz], s: [slot, slot], c: 'dim' });
              if (e) items.push({ t: 'block', k: 'ck-' + e.k, pid: 'ck-' + e.k, pick: true, p: [x, 0.16, zz], s: [slot * 0.86, slot * 0.72, slot * 0.86], c: e.flash > clk.t ? 'act' : 'slate', glow: e.flash > clk.t, label: e.k, sub: policy === 'lfu' ? 'used ' + e.f : undefined, fs: slot * 0.34 });
            }
            if (evicted && evicted.until > clk.t) items.push({ t: 'text', k: 'evict', nofit: true, p: [cx, 1.25, z + pd / 2], text: `evicted ${evicted.k}`, size: 0.28, c: 'red', bill: true });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { t: 0.4 })),
          draw(W, H) {
            const w = nodeW(W), P = mapper(W, H, w, 64, 34);
            let o = line(P(APP), P(CA)) + line(P(APP), P(DB));
            o += box(APP, P(APP), w) + box({ ...DB, sub: `${(dbT.length / 5).toFixed(1)} queries/s` }, P(DB), w);
            const c = P(CA), slot = Math.max(24, Math.min(40, (Math.min(W * .55, 400) - 24) / cap - 6)), pw = cap * (slot + 6) + 18, ph = slot + 50, x0 = Math.min(W - pw - 6, Math.max(6, c.x - pw / 2)), y0 = c.y - ph / 2;
            o += `<rect class="panel" data-id="ca" style="cursor:pointer" x="${x0}" y="${y0}" width="${pw}" height="${ph}" rx="10"/>` + T(x0 + 12, y0 + 20, `Cache, ${{ lru: 'LRU', lfu: 'LFU', fifo: 'FIFO' }[policy]}`, 'nl', 'start') + T(x0 + pw - 12, y0 + 20, 'next out →', 'mut', 'end');
            const order = E.slice().sort({ lru: (a, b) => b.t - a.t, lfu: (a, b) => b.f - a.f || b.t - a.t, fifo: (a, b) => b.ins - a.ins }[policy]);
            for (let i = 0; i < cap; i++) {
              const e = order[i], x = x0 + 12 + i * (slot + 6), y = y0 + 32;
              const k = !e ? 'slot' : e.flash > clk.t ? 'slot-new' : 'slot-k';
              if (e) o += `<g data-id="ck-${e.k}" style="cursor:pointer">`;
              o += `<rect class="${k}" x="${x}" y="${y}" width="${slot}" height="${slot}" rx="6"/>`;
              if (e) o += T(x + slot / 2, y + slot / 2 + 5, e.k, 'on', 'middle', 'font-weight:700;font-size:15px') + (policy === 'lfu' ? T(x + slot - 4, y + slot - 4, e.f, 'on', 'end', 'font-size:13px') : '') + '</g>';
            }
            if (evicted && evicted.until > clk.t) o += T(x0 + pw / 2, y0 + ph + 20, `evicted ${evicted.k}`, 'pl halo', 'middle', 'fill:var(--red)');
            return o + net.draw(P);
          },
          stats() {
            const tot = hits + misses, hr = tot ? hits / tot : 0, mx = Math.max(1, ...Object.values(counts));
            return `<div class="kpis">${kpi('Hit ratio', tot ? Math.round(hr * 100) + '%' : '–', hr > .7 ? 'good' : '')}${kpi('Avg latency', avg(lat).toFixed(1) + ' ms')}${kpi('Hits', hits)}${kpi('Misses', misses)}</div>
              <h3>Requests per key</h3>${KEYS.map(k => meter('Key ' + k, counts[k] / mx, counts[k])).join('')}
              <p class="note">A hit costs about 1 ms, a miss about 15 ms (cache round trip, database query, cache write).</p>`;
          }
        };
      }
    },
    body: `<h2>Keep the answers you need often close by</h2>
      <p>A cache holds a copy of data that is expensive to fetch or compute. Real traffic is lopsided: a small set of keys gets most requests, so even a small cache can serve most reads. Switch the traffic to "all keys equally likely" and the hit ratio collapses to roughly slots ÷ keys.</p>
      <h3>How reads and writes flow</h3>
      <ul><li><b>Cache-aside</b> (shown): the app checks the cache, falls back to the database, then fills the cache. Simple and the most common.</li><li><b>Read-through:</b> the cache library itself loads from the database on a miss.</li><li><b>Write-through:</b> every write goes to cache and database together. Reads are fresh, writes are slower.</li><li><b>Write-back:</b> write to the cache, flush to the database later. Fast, but a crash can lose data.</li><li><b>Write-around:</b> writes skip the cache; good when written data is rarely read soon.</li></ul>
      <h3>Choosing what to throw out</h3>
      <p><b>LRU</b> evicts what hasn't been touched for longest and suits most workloads. <b>LFU</b> protects long-term favourites but adapts slowly when popularity shifts. <b>FIFO</b> ignores usage entirely. Most systems also set a <b>TTL</b> so stale entries expire.</p>
      <p class="key">The two hard problems: invalidation (delete or update the cached copy when the source changes) and stampedes (a hot key expires and thousands of requests hit the database at once; fix with a lock, request coalescing, or refreshing early).</p>`,
    table: { title: 'Where caches live', head: ['Layer', 'Example', 'Typical hit time'], mono: false, rows: [['Browser', 'HTTP cache, Cache-Control headers', '0 ms'], ['CDN edge', 'images, scripts, video', '5–20 ms'], ['App memory', 'in-process LRU map', 'microseconds'], ['Distributed cache', 'Redis, Memcached', '< 1 ms'], ['Database', 'buffer pool (its own memory)', '1 ms or more']] },
    practice: { title: 'Questions to answer out loud', items: ['LRU Cache (implement get and put in O(1))', 'LFU Cache', 'How do you keep a cache consistent when the database row changes?', 'What is a cache stampede and how do you prevent one?', 'Why can a hot key overload a single cache node, and what can you do about it?'] },
    code: {
      title: 'LRU cache in O(1)', src: `
from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.data = OrderedDict()          # oldest first

    def get(self, key):
        if key not in self.data:
            return None                    # miss: caller loads from the database
        self.data.move_to_end(key)         # now the most recently used
        return self.data[key]

    def put(self, key, value):
        self.data[key] = value
        self.data.move_to_end(key)
        if len(self.data) > self.capacity:
            self.data.popitem(last=False)  # evict least recently used

def get_product(cache, db, product_id):    # cache-aside
    item = cache.get(product_id)
    if item is None:
        item = db.load(product_id)
        cache.put(product_id, item)
    return item` }
  });

  /* =====================================================================
     4. CDN
     ===================================================================== */
  add({
    id: 'cdn', track: 'sd', title: 'Content delivery networks', tags: 'cdn edge origin latency static assets ttl purge',
    blurb: 'Serve files from edges near each user and watch latency and origin load drop.',
    viz: {
      kind: 'sim', height: 430, alt: 'Users in four regions fetching files from edges and an origin server',
      intro: 'Each region has an edge server nearby. Turn the CDN off to see every request cross the world to the origin.',
      legend: [['var(--red)', 'Request'], ['var(--slate)', 'Served from edge'], ['var(--gold)', 'Served by origin']],
      mount(api) {
        const clk = Clock(), net = Net();
        const O = { id: 'o', label: 'Origin', sub: 'Virginia', x: .5, y: .5 };
        const RG = [['Paris', 45, 0, 0, .27, .27], ['Tokyo', 85, 1, 0, .73, .27], ['São Paulo', 60, 0, 1, .27, .73], ['Sydney', 105, 1, 1, .73, .73]].map(([name, ms, ux, uy, ex, ey], i) => ({
          name, ms, u: { id: 'u' + i, label: name, sub: 'users', x: ux, y: uy, click: true }, e: { id: 'e' + i, label: 'Edge', x: ex, y: ey }, cache: new Map(), coming: 0, got: 0, lat: []
        }));
        const FILES = ['logo.png', 'app.js', 'hero.jpg', 'font.woff2', 'video.mp4', 'style.css'];
        const fp = zipf(FILES.length, 1);
        let on = true, rate = 4, ttl = 10000, acc = 0, hits = 0, miss = 0, originT = [];
        api.controls(C('cdn', 'CDN on', true) + R('rate', 'Requests / sec', 1, 10, 1, 4) + R('ttl', 'Edge cache time', 2, 30, 1, 10, ' s') + B('purge', 'Purge all edges'), (k, v) => {
          if (k === 'cdn') { on = v; RG.forEach(r => (r.lat = [])); api.say(v ? 'CDN on: users talk to the nearest edge.' : 'CDN off: every request travels to the origin in Virginia.', !v); }
          if (k === 'rate') rate = v;
          if (k === 'ttl') ttl = v * 1000;
          if (k === 'purge') { RG.forEach(r => r.cache.clear()); api.say('Purged. Every edge must refetch from the origin: deploys that purge everything cause a brief load spike.', true); }
        });
        const rec = (r, ms) => { r.u.sub = `file ${++r.got}: ${ms} ms`; r.lat.push(ms); if (r.lat.length > 20) r.lat.shift(); };
        const liveIn = r => [...r.cache.values()].filter(t => t > clk.t).length;
        // `tell` explains the result when the reader sent this request by hand.
        function req(r = pick(RG), tell = () => {}) {
          const f = FILES[fp()], far = 300 + r.ms * 6;
          if (!on) {
            originT.push(clk.t);
            net.send(r.u, O, { dur: far, cls: 'pk-r', done: () => net.send(O, r.u, { dur: far, cls: 'pk-g', done: () => { rec(r, 2 * r.ms + 10); tell(`${r.name} got ${f} all the way from Virginia: ${2 * r.ms + 10} ms.`); } }) });
            return;
          }
          net.send(r.u, r.e, { dur: 280, cls: 'pk-r', done: () => {
            const exp = r.cache.get(f);
            if (exp && exp > clk.t) { hits++; net.send(r.e, r.u, { dur: 280, cls: 'pk', done: () => { rec(r, 12); tell(`The ${r.name} edge had a copy of ${f}: only 12 ms.`); } }); }
            else {
              miss++; originT.push(clk.t);
              net.send(r.e, O, { dur: far - 200, cls: 'pk-r', label: 'miss', done: () => net.send(O, r.e, { dur: far - 200, cls: 'pk-g', label: f, done: () => { r.cache.set(f, clk.t + ttl); net.send(r.e, r.u, { dur: 280, cls: 'pk', done: () => { rec(r, 2 * r.ms + 22); tell(`The ${r.name} edge had no fresh copy of ${f}, so it came from Virginia: ${2 * r.ms + 22} ms. The next reader gets it from the edge.`); } }); } }) });
            }
          } });
        }
        // Push instead of pull: the edge fetches every file before anyone asks for it.
        function fill(r) {
          FILES.forEach(f => {
            r.coming++; originT.push(clk.t);
            net.send(r.e, O, { dur: 100 + r.ms * 6, cls: 'pk-r', done: () => net.send(O, r.e, { dur: 100 + r.ms * 6, cls: 'pk-g', label: f, done: () => { r.coming--; r.cache.set(f, clk.t + ttl); } }) });
          });
        }
        return {
          tick(dt) { clk.tick(dt); net.tick(dt); acc += dt * rate / 1000; while (acc >= 1) { acc--; req(); } originT = originT.filter(t => t > clk.t - 5000); },
          hands: () => [...RG.map(r => ({ id: r.u.id, do: 'Open a file in ' + r.name })), ...(on ? RG.filter(r => liveIn(r) || !r.coming).map(r => ({ id: r.e.id, do: (liveIn(r) ? 'Purge ' : 'Fill ') + r.name + ' edge' })) : [])],
          click(id) {
            const r = RG.find(x => x.u.id === id || x.e.id === id);
            if (!r) return;
            if (id === r.u.id) { api.say(`A reader in ${r.name} asks for a file${on ? '. The nearest edge looks for a copy first.' : '. With the CDN off, the request goes all the way to Virginia.'}`); req(r, api.say); return; }
            if (!on) { api.say('The CDN is off, so this edge is not used.'); return; }
            if (liveIn(r)) { r.cache.clear(); api.say(`The ${r.name} edge is empty. Its next readers wait for Virginia, and the other cities notice nothing.`); }
            else if (r.coming) api.say('The copies are already on their way.');
            else { fill(r); api.say(`The ${r.name} edge fetches all ${FILES.length} files before anyone asks. This is called warming the cache: the first reader does not have to wait.`); }
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD), items = [];
            RG.forEach(r => items.push(edge3(r.u, r.e, on ? '' : 'dash'), edge3(r.e, O, 'dash')));
            RG.forEach(r => {
              const live = liveIn(r);
              items.push(node3(r.u, P3, w), node3({ ...r.e, click: on, cls: on ? '' : 'soft', sub: on ? `${live} file${live === 1 ? '' : 's'} cached` : 'off', aside: true }, P3, w));
              const p = P3(r.e);
              for (let k = 0; k < (on ? live : 0); k++) items.push({ t: 'block', k: `cf-${r.e.id}-${k}`, nofit: true, p: [p[0] + w * 0.16 + (k % 2) * 0.27, 0.6 + Math.floor(k / 2) * 0.23, p[2]], s: [0.22, 0.22, 0.22], c: 'slate', glow: true, plain: true });
            });
            items.push(node3({ ...O, cls: 'prim' }, P3, w * 1.1));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 96), P = mapper(W, H, w, 34, 34);
            let o = '';
            RG.forEach(r => { o += line(P(r.u), P(r.e), on ? '' : 'dash') + line(P(r.e), P(O), 'dash'); });
            RG.forEach(r => {
              const live = liveIn(r);
              o += box(r.u, P(r.u), w) + box({ ...r.e, click: on, cls: on ? '' : 'soft', sub: on ? `${live} file${live === 1 ? '' : 's'} cached` : 'off' }, P(r.e), w);
            });
            o += box({ ...O, cls: 'prim' }, P(O), w);
            return o + net.draw(P);
          },
          stats() {
            const tot = hits + miss;
            return `<div class="kpis">${kpi('Edge hit ratio', on && tot ? Math.round(hits / tot * 100) + '%' : '–', 'good')}${kpi('Origin load', (originT.length / 5).toFixed(1) + '/s', on ? '' : 'bad')}</div>
              <h3>Average latency by region</h3>${RG.map(r => meter(r.name, avg(r.lat) / 240, Math.round(avg(r.lat)) + ' ms', !on)).join('')}
              <p class="note">One-way distances to Virginia: Paris ≈ 45 ms, São Paulo ≈ 60 ms, Tokyo ≈ 85 ms, Sydney ≈ 105 ms. An edge in the same city is about 6 ms away.</p>`;
          }
        };
      }
    },
    body: `<h2>Move the bytes closer to people</h2>
      <p>Light in fibre covers about 200 km per millisecond, so a round trip from Sydney to Virginia can never be faster than about 160 ms. A CDN puts copies of your files in hundreds of cities. A user in Sydney fetches from Sydney, and the origin server only sees the first request per file per edge.</p>
      <h3>Pull vs push</h3>
      <ul><li><b>Pull CDN:</b> the edge fetches from your origin on the first miss and caches it for the TTL. Zero setup; the first user in each region pays the slow path.</li><li><b>Push CDN:</b> you upload files ahead of time. Good for large, rarely changing files such as video.</li></ul>
      <h3>Keeping it fresh</h3>
      <p>The origin controls caching with HTTP headers (<code>Cache-Control: max-age=31536000, immutable</code>). The usual trick is to put a content hash in the file name, <code>app.3f9a1c.js</code>, so a new release is a new URL and nothing needs purging. HTML pages get short TTLs, or none.</p>
      <p class="key">CDNs also absorb attacks and traffic spikes, terminate TLS near the user, and increasingly run code at the edge for things like redirects, A/B tests and auth checks.</p>`,
    table: { title: 'What to put on a CDN', head: ['Content', 'Cache it?', 'Typical TTL'], mono: false, rows: [['Hashed JS, CSS, fonts', 'yes', '1 year'], ['Images and video', 'yes', 'days to a year'], ['HTML pages', 'sometimes', 'seconds to minutes'], ['Public API responses', 'sometimes', 'seconds'], ['Personal or logged-in data', 'no', '–']] },
    practice: { title: 'Questions to answer out loud', items: ['How would you serve a video site to users on every continent?', 'Why do file names with content hashes make cache invalidation easy?', 'What happens to your origin if every edge is purged at once?', 'When would you choose a push CDN over a pull CDN?'] }
  });

  /* =====================================================================
     5. Replication
     ===================================================================== */
  add({
    id: 'replication', track: 'sd', title: 'Database replication', tags: 'primary replica leader follower failover replication lag sync async',
    blurb: 'Copy data to replicas, see stale reads from replication lag, and fail over when the primary dies.',
    viz: {
      kind: 'sim', height: 430, alt: 'A primary database replicating writes to two replicas',
      intro: 'Writes go to the primary; reads go to replicas. With a long delay, reads can return old versions. Try "Crash primary".',
      legend: [['var(--red)', 'Write / read request'], ['var(--gold)', 'Replication'], ['var(--slate)', 'Reply']],
      mount(api) {
        const clk = Clock(), net = Net();
        const WR = { id: 'w', label: 'Writer', sub: 'app', x: 0, y: .12, click: true }, RD = { id: 'r', label: 'Reader', sub: 'app', x: 0, y: .88, click: true };
        const D = [{ id: 'd0', label: 'DB 1', x: .45, y: .5, role: 'primary', ver: 0, up: true, click: true }, { id: 'd1', label: 'DB 2', x: 1, y: .1, role: 'replica', ver: 0, up: true, click: true }, { id: 'd2', label: 'DB 3', x: 1, y: .9, role: 'replica', ver: 0, up: true, click: true }];
        let mode = 'async', lag = 1200, auto = true, acked = 0, stale = 0, reads = 0, lost = 0, errs = 0, wlat = [], tw = 0, tr = 0, failing = false, term = 0, got = 0;
        api.controls(S('mode', 'Replication', [['async', 'Asynchronous'], ['sync', 'Synchronous']], 'async') + R('lag', 'Replication delay', 0, 3000, 250, 1200, ' ms') + C('auto', 'Automatic traffic', true) + B('w', 'Write') + B('r', 'Read') + B('kill', 'Crash primary'), (k, v) => {
          if (k === 'mode') { mode = v; wlat = []; api.say(v === 'sync' ? 'Synchronous: the primary waits for both replicas before saying "ok". No lost writes, but slower ones, and a write gets no "ok" if a replica dies while the primary waits for it.' : 'Asynchronous: the primary says "ok" at once and copies in the background. Fast, but replicas lag and a crash can lose recent writes.'); }
          if (k === 'lag') lag = v;
          if (k === 'auto') auto = v;
          if (k === 'w') write();
          if (k === 'r') read();
          if (k === 'kill') { const p = prim(); if (p) crash(p); }
        });
        const prim = () => D.find(d => d.role === 'primary' && d.up) || null;
        function write() {
          const p = prim();
          if (!p) { errs++; api.say('No primary right now: writes fail until a replica is promoted.', true); return; }
          const t0 = clk.t;
          net.send(WR, p, { dur: 450, cls: 'pk-r', label: 'write', done: () => {
            if (!p.up || p.role !== 'primary') { errs++; net.send(p, WR, { dur: 450, cls: 'pk-x', label: 'failed' }); return; }
            const v = ++p.ver, reps = D.filter(d => d !== p && d.up && d.role === 'replica');
            const mine = term;
            let need = reps.length;
            const ack = () => { acked = Math.max(acked, v); wlat.push(clk.t - t0); if (wlat.length > 20) wlat.shift(); net.send(p, WR, { dur: 450, cls: 'pk', label: 'ok v' + v }); };
            reps.forEach(rp => net.send(p, rp, { dur: 500 + lag, cls: 'pk-g', label: 'v' + v, done: () => {
              if (!rp.up || term !== mine) return; // a new primary is in charge: late copies from the old one no longer count
              rp.ver = Math.max(rp.ver, v);
              if (mode === 'sync') net.send(rp, p, { dur: 350, cls: 'pk', label: 'ack', done: () => { if (--need === 0 && prim() === p && term === mine) ack(); } });
            } }));
            if (mode === 'async' || !reps.length) ack();
          } });
        }
        function read(tell = () => {}) {
          const c = D.filter(d => d.up && d.role === 'replica');
          const d = c.length ? pick(c) : prim();
          if (!d) { errs++; tell('No database is up, so the read fails.', true); return; }
          net.send(RD, d, { dur: 420, cls: 'pk-r', label: 'read', done: () => {
            if (!d.up) { errs++; tell(`${d.label} crashed before it could answer.`, true); return; }
            reads++;
            const st = d.ver < acked, ver = d.ver;
            if (st) stale++;
            tell(st ? `${d.label} answers v${d.ver}, but v${acked} is already confirmed. That is a stale read.` : `${d.label} answers v${d.ver}, which is up to date.`, st);
            net.send(d, RD, { dur: 420, cls: st ? 'pk-x' : 'pk', label: (st ? 'stale v' : 'v') + d.ver, done: () => { RD.sub = `read ${++got}: ${st ? 'old ' : ''}v${ver}`; } });
          } });
        }
        function crash(d) {
          d.up = false;
          if (d.role === 'primary') { failing = true; api.say(`${d.label}, the primary, crashed. Writes fail while the cluster notices and elects a new primary…`, true); clk.after(1800, promote); }
          else api.say(`${d.label} crashed. ${D.some(x => x.up && x.role !== 'primary') ? 'Reads move to the remaining replica.' : 'Reads now go to the primary.'}${mode === 'sync' ? ' A synchronous write that was waiting for it never gets its "ok".' : ''}`, mode === 'sync');
        }
        function promote() {
          failing = false;
          if (prim()) return;
          const c = D.filter(x => x.up).sort((a, b) => b.ver - a.ver)[0];
          if (!c) { api.say('Every database is down.', true); return; }
          D.forEach(x => { if (x.role === 'primary') x.role = 'replica'; });
          c.role = 'primary';
          term++;
          const l = Math.max(0, acked - c.ver);
          lost += l;
          api.say(`Failover: ${c.label} had the newest data (v${c.ver}) and is now the primary. ${l ? `${l} write${l > 1 ? 's' : ''} the client was told succeeded never reached it and ${l > 1 ? 'are' : 'is'} lost.` : 'No acknowledged write was lost.'}`, l > 0);
          acked = Math.min(acked, c.ver);
        }
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            if (auto) { tw += dt; tr += dt; if (tw > 1600) { tw = 0; write(); } if (tr > 750) { tr = 0; read(); } }
          },
          hands: () => [{ id: 'w', do: 'Write a new version' }, { id: 'r', do: 'Read from a copy' }, ...D.map(d => ({ id: d.id, do: !d.up ? 'Restart ' + d.label : d.role === 'primary' ? `Crash ${d.label}, the primary` : 'Crash ' + d.label }))],
          click(id) {
            if (id === 'w') { const p = prim(); if (p) api.say(`A write goes to ${p.label}, the primary. ${mode === 'sync' ? 'It says "ok" after the replicas have it too.' : 'It says "ok" at once, and the gold copies follow.'}`); write(); return; }
            if (id === 'r') { read(api.say); return; }
            const d = D.find(x => x.id === id);
            if (!d) return;
            if (d.up) { crash(d); return; }
            d.up = true;
            const p = prim();
            if (p && p !== d) { d.role = 'replica'; d.ver = p.ver; api.say(`${d.label} restarted, copied a fresh snapshot from the primary and rejoined as a replica.`); }
            else if (p) { D.forEach(x => { x.ver = Math.min(x.ver, d.ver); }); api.say(`${d.label} is back before a new primary was chosen, so it stays in charge.`); }
            else if (failing) api.say(`${d.label} is back and can take part in choosing the new primary.`);
            else promote();
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD, { t: 0.2 }), p = prim(), items = [];
            if (p) { items.push(edge3(WR, p)); D.forEach(d => { if (d !== p) items.push(edge3(p, d, d.up ? 'dash' : 'cut')); }); }
            D.forEach(d => { if (d.role === 'replica' || !p) items.push(edge3(RD, d, d.up ? '' : 'cut')); });
            items.push(node3(WR, P3, w), node3(RD, P3, w));
            const top = Math.max(...D.map(d => d.ver)), base = Math.max(0, top - 10);
            D.forEach(d => {
              items.push(node3({ ...d, cls: !d.up ? 'down' : d.role === 'primary' ? 'prim' : '', sub: d.up ? `${d.role} · v${d.ver}` : 'down: click', aside: true }, P3, w));
              const q = P3(d);
              for (let v = base + 1; v <= d.ver; v++) items.push({ t: 'block', k: `v-${d.id}-${v}`, nofit: true, p: [q[0] + w * 0.27, 0.6 + (v - base - 1) * 0.1, q[2]], s: [w * 0.32, 0.075, 0.45], c: d.up ? 'gold' : 'dim', glow: d.up && v === d.ver, plain: true });
            });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { t: 0.2 })),
          draw(W, H) {
            const w = nodeW(W, 100), P = mapper(W, H, w, 34, 34), p = prim();
            let o = '';
            if (p) { o += line(P(WR), P(p)); D.forEach(d => { if (d !== p) o += line(P(p), P(d), d.up ? 'dash' : 'cut'); }); }
            D.forEach(d => { if (d.role === 'replica' || !p) o += line(P(RD), P(d), d.up ? '' : 'cut'); });
            o += box(WR, P(WR), w) + box(RD, P(RD), w);
            D.forEach(d => o += box({ ...d, cls: !d.up ? 'down' : d.role === 'primary' ? 'prim' : '', sub: d.up ? `${d.role} · v${d.ver}` : 'down: click' }, P(d), w));
            return o + net.draw(P);
          },
          stats() {
            const p = prim();
            return `<div class="kpis">${kpi('Last acknowledged', 'v' + acked)}${kpi('Avg write time', (avg(wlat) / 1000).toFixed(1) + ' s')}${kpi('Stale reads', `${stale} of ${reads}`, stale ? 'bad' : '')}${kpi('Lost writes', lost, lost ? 'bad' : '')}</div>
              <h3>How far behind each copy is</h3>${D.map(d => meter(d.label, p && d.up ? 1 - Math.min(1, (p.ver - d.ver) / 5) : 0, !d.up ? 'down' : d === p ? 'primary' : `${p ? p.ver - d.ver : '?'} behind`, !d.up || (p && p.ver - d.ver > 1))).join('')}
              <p class="note">Click any database to crash it or bring it back.${errs ? ` ${errs} request${errs > 1 ? 's' : ''} failed during outages.` : ''}</p>`;
          }
        };
      }
    },
    body: `<h2>More copies, more readers, survives a crash</h2>
      <p>Replication keeps the same data on several machines. Replicas spread read traffic, can sit in other regions, and give you a standby when the primary dies. The design question is when the primary tells the client a write "succeeded".</p>
      <h3>Synchronous or asynchronous</h3>
      <ul><li><b>Asynchronous:</b> acknowledge after the primary writes; copy later. Fast, but replicas lag behind, and a crash loses whatever hadn't been copied. Most setups default to this.</li><li><b>Synchronous:</b> acknowledge only after replicas confirm. Nothing acknowledged is ever lost, but every write waits for the slowest replica, and one dead replica can stop writes.</li><li><b>Semi-synchronous:</b> wait for one replica, not all. A common middle ground.</li></ul>
      <h3>Living with lag</h3>
      <p>Users notice lag as "I posted a comment and it disappeared". Fixes: read your own recent writes from the primary, or wait until a replica has caught up with your write. Pinning a user to one replica solves a different problem: it stops the page from jumping back in time between two reads.</p>
      <h3>Other topologies</h3>
      <p><b>Multi-leader</b> accepts writes in several regions and must resolve conflicts. <b>Leaderless</b> systems (Dynamo-style stores like Cassandra) write to W of N replicas and read from R; if R + W > N, every read overlaps the latest write.</p>
      <p class="key">Failover sounds simple and isn't: you must detect the crash reliably, pick the most up-to-date replica, and make sure the old primary can't come back thinking it's still in charge (split brain).</p>`,
    table: { title: 'Replication choices', head: ['Mode', 'Write speed', 'Data loss on crash', 'Reads can be stale'], mono: false, rows: [['Async', 'fast', 'recent writes', 'yes'], ['Semi-sync', 'medium', 'rarely', 'yes'], ['Sync', 'slow', 'none', 'from async readers only'], ['Quorum R + W > N', 'medium', 'none if quorum holds', 'no (with care)']] },
    practice: { title: 'Questions to answer out loud', items: ['A user updates their profile and immediately sees the old version. Why, and how do you fix it?', 'How would you serve reads in Europe for a database whose primary is in the US?', 'What is split brain and how do fencing tokens prevent it?', 'Explain why R + W > N gives you up-to-date reads in a leaderless store.'] }
  });

  /* =====================================================================
     6. Consistent hashing
     ===================================================================== */
  const fmix = s => {
    let h = 0x811c9dc5;
    for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  const OCOL = ['var(--red)', 'var(--slate)', 'var(--gold)', 'var(--c3)', 'var(--c4)', 'var(--c5)'];
  add({
    id: 'consistent-hashing', track: 'sd', title: 'Sharding and consistent hashing', tags: 'partitioning shard hash ring virtual nodes rebalancing',
    blurb: 'Split data across servers so adding or removing one moves only a small slice of keys.',
    viz: {
      kind: 'sim', height: 460, panel: 'Keys per server', alt: 'A hash ring with servers and keys placed around it',
      intro: 'Each key belongs to the first server clockwise from it. Add a server and count how few keys move.',
      legend: [['var(--ink)', 'Ring flashes on keys that moved']],
      mount(api) {
        const clk = Clock();
        const KEYS = Array.from({ length: 48 }, (_, i) => 'user:' + (i + 1)).map(k => ({ k, a: fmix(k) }));
        let servers = [{ n: 'S1', c: 0 }, { n: 'S2', c: 1 }, { n: 'S3', c: 2 }], nid = 3, v = 1, pts = [], own = {}, moved = {}, last = null, held = null;
        const place = {}; // where the reader dropped a server; used while each server has one point
        // The prefix is a salt picked so the first servers do not land on top of each other.
        const build = () => { pts = servers.flatMap(s => Array.from({ length: v }, (_, i) => ({ s, a: v === 1 && place[s.n] != null ? place[s.n] : fmix('ring1373:' + s.n + '#' + i), i }))).sort((x, y) => x.a - y.a); };
        const ownerOf = a => { for (const p of pts) if (p.a >= a) return p.s; return pts[0].s; };
        const assign = () => { const o = {}; KEYS.forEach(x => (o[x.k] = ownerOf(x.a).n)); return o; };
        const modN = list => { const o = {}; const names = list.map(s => s.n); KEYS.forEach(x => (o[x.k] = names[Math.floor(x.a * 4294967296) % names.length])); return o; };
        build(); own = assign();
        function change(fn, what) {
          const beforeRing = own, beforeMod = modN(servers);
          fn(); build(); own = assign(); held = null;
          const afterMod = modN(servers);
          let ring = 0, mod = 0;
          KEYS.forEach(x => { if (beforeRing[x.k] !== own[x.k]) { ring++; moved[x.k] = clk.t + 1800; } if (beforeMod[x.k] !== afterMod[x.k]) mod++; });
          last = { what, ring, mod };
          api.say(`${what}: the ring moved ${ring} of ${KEYS.length} keys (${Math.round(ring / KEYS.length * 100)}%). Plain "hash mod N" would have moved ${mod} (${Math.round(mod / KEYS.length * 100)}%).`);
        }
        const ringR = (W, D) => Math.max(1.8, Math.min(W, D) / 2 - 0.9);
        const addS = () => {
          if (servers.length >= 6) { api.say('Six servers is the most this demo draws.', true); return; }
          const c = freeC();
          change(() => servers.push({ n: 'S' + (++nid), c }), `Added S${nid + 1}`);
        };
        const rmS = n => {
          if (servers.length <= 2) { api.say('Keep at least two servers.', true); return; }
          const s = n ? servers.find(x => x.n === n) : servers[Math.floor(Math.random() * servers.length)];
          if (s) change(() => (servers = servers.filter(x => x !== s)), `Removed ${s.n}`);
        };
        api.controls(B('add', 'Add server', true) + B('rm', 'Remove a server') + S('v', 'Virtual nodes per server', [['1', '1'], ['3', '3'], ['10', '10'], ['50', '50']], '1'), (k, val) => {
          if (k === 'add') addS();
          if (k === 'rm') rmS();
          if (k === 'v') { v = +val; held = null; build(); own = assign(); last = null; api.say(v === 1 ? 'One point per server: arcs are uneven, so some servers own far more keys than others.' : `${v} points per server: each server's share is spread around the ring, so load evens out and a leaving server's keys scatter across all the others.`); }
        });
        const freeC = () => { const used = new Set(servers.map(s => s.c)); return [0, 1, 2, 3, 4, 5].find(x => !used.has(x)); };
        // Puts a server on the ring at angle `a` (0 to 1, clockwise from the top), at least `gap` away from the others.
        function put(n, a, gap) {
          const others = pts.filter(p => p.s.n !== n).map(p => p.a);
          for (let i = 0; i < 12; i++) {
            const hit = others.find(b => { const d = Math.abs(a - b); return Math.min(d, 1 - d) < gap; });
            if (hit == null) break;
            a = (hit + gap * 1.01) % 1;
          }
          const was = own;
          place[n] = a; build(); own = assign();
          KEYS.forEach(x => { if (was[x.k] !== own[x.k]) moved[x.k] = clk.t + 900; });
        }
        return {
          tick: dt => clk.tick(dt),
          hint: 'Drag a server around the ring (1 virtual node each).',
          hands: () => [...(servers.length < 6 ? [{ id: 'add', do: `Add S${nid + 1} to the ring` }] : []), ...(servers.length > 2 ? servers.map(s => ({ id: 'srv-' + s.n, do: 'Remove ' + s.n })) : [])],
          click(id) { if (id === 'add') addS(); else if (id.startsWith('srv-')) rmS(id.slice(4)); },
          drag(id, phase, x, z, W, D) {
            const n = id.startsWith('srv-') ? id.slice(4) : '', p = pts.find(q => q.s.n === n);
            if (v !== 1 || !p || !isFinite(x) || !isFinite(z)) { held = null; return; }
            if (phase === 'start' || !held || held.n !== n) held = { n, own, a: p.a };
            if (phase === 'cancel') { put(n, held.a, 0); held = null; return; }
            // The pointer may be anywhere on the floor; only its direction from the middle counts.
            put(n, (Math.atan2(z, x) / (2 * Math.PI) + 1.25) % 1, phase === 'end' ? 0.022 : 0.0005);
            if (phase === 'end') {
              const ring = KEYS.filter(q => held.own[q.k] !== own[q.k]).length;
              held = null;
              last = { ring };
              api.say(ring ? `${n} moved: ${ring} of ${KEYS.length} keys changed hands (${Math.round(ring / KEYS.length * 100)}%). The other ${KEYS.length - ring} stayed where they were.` : `${n} moved, but it passed no keys, so nothing changed hands.`);
            }
            const t = place[n] * 2 * Math.PI - Math.PI / 2, Rr = ringR(W, D);
            return [Rr * Math.cos(t), Rr * Math.sin(t)]; // keep the held server on the ring
          },
scene(W, DD) {
            const Rr = ringR(W, DD), OC = ['red', 'slate', 'gold', 'c3', 'c4', 'c5'];
            const XY = (a, r, y = 0) => { const t = a * 2 * Math.PI - Math.PI / 2; return [r * Math.cos(t), y, r * Math.sin(t)]; };
            const items = [];
            pts.forEach((p, i) => {
              const prev = pts[(i - 1 + pts.length) % pts.length];
              let a0 = prev.a, a1 = p.a;
              if (pts.length === 1) { a0 = p.a; a1 = p.a + 0.9999; }
              if (a1 <= a0) a1 += 1;
              const seg = Math.max(2, Math.ceil((a1 - a0) * 140));
              items.push({ t: 'poly', k: `arc${i}-${pts.length}`, pts: Array.from({ length: seg + 1 }, (_, j) => XY(a0 + ((a1 - a0) * j) / seg, Rr, 0.04)), c: OC[p.s.c], w: 5, o: 0.8 });
            });
            KEYS.forEach(x => {
              const s = servers.find(q => q.n === own[x.k]), m = moved[x.k] && moved[x.k] > clk.t;
              items.push({ t: 'ball', k: 'k-' + x.k, nofit: true, p: XY(x.a, Rr - 0.6, m ? 0.6 : 0.16), r: 0.11, c: OC[s.c], glow: m });
            });
            pts.forEach(p => {
              const big = p.i === 0;
              items.push({ t: 'ball', k: `sp-${p.s.n}-${p.i}`, p: XY(p.a, Rr, big ? 0.3 : 0.17), r: big ? 0.27 : 0.13, c: OC[p.s.c], pick: true, grab: v === 1 || undefined, pid: 'srv-' + p.s.n, glow: true, top: big ? p.s.n : undefined, ts: 0.32 });
            });
            items.push({ t: 'text', k: 'cs', p: [0, 0.02, -0.25], text: `${servers.length} servers`, size: 0.44, c: 'ink', flat: true });
            items.push({ t: 'text', k: 'ck', p: [0, 0.02, 0.4], text: `${KEYS.length} keys`, size: 0.3, c: 'muted', flat: true });
            if (servers.length < 6) items.push({ t: 'block', k: 'spare', pid: 'add', pick: true, p: [0, 0, 1.15], s: [1.3, 0.34, 0.5], c: OC[freeC()], label: `spare S${nid + 1}`, fs: 0.24 });
            return { items };
          },
          packets: () => [],
          draw(W, H) {
            const cx = W / 2, cy = H / 2, Rr = Math.max(80, Math.min(W, H) / 2 - 52);
            const XY = (a, r) => { const t = a * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
            let o = `<circle class="ring" cx="${cx}" cy="${cy}" r="${Rr}"/>`;
            pts.forEach((p, i) => {
              const prev = pts[(i - 1 + pts.length) % pts.length];
              let a0 = prev.a, a1 = p.a;
              if (pts.length === 1) { a0 = p.a; a1 = p.a + 0.9999; }
              if (a1 <= a0) a1 += 1;
              const [x0, y0] = XY(a0, Rr), [x1, y1] = XY(a1, Rr);
              o += `<path class="arc" style="stroke:${OCOL[p.s.c]};stroke-opacity:.55" d="M${x0.toFixed(1)} ${y0.toFixed(1)}A${Rr} ${Rr} 0 ${a1 - a0 > .5 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}"/>`;
            });
            KEYS.forEach(x => {
              const s = servers.find(q => q.n === own[x.k]), [kx, ky] = XY(x.a, Rr - 24);
              o += `<circle class="o${s.c}" cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="5"/>`;
              const m = moved[x.k];
              if (m && m > clk.t) { const k = 1 - (m - clk.t) / 1800; o += `<circle class="pulse" cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="${(6 + k * 12).toFixed(1)}" style="opacity:${(1 - k).toFixed(2)}"/>`; }
            });
            pts.forEach(p => {
              const [px, py] = XY(p.a, Rr), big = p.i === 0;
              o += `<g data-id="srv-${p.s.n}" style="cursor:pointer"><circle class="o${p.s.c}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${big ? 10 : 5}" style="stroke:var(--bg);stroke-width:2"/>`;
              if (big) { const [lx, ly] = XY(p.a, Rr + 26); o += T(lx, ly + 5, p.s.n, 'nl halo'); }
              o += '</g>';
            });
            o += T(cx, cy - 6, `${servers.length} servers`, 'big') + T(cx, cy + 14, `${KEYS.length} keys`, 'mut');
            if (servers.length < 6) o += `<g data-id="add" style="cursor:pointer"><rect x="${cx - 46}" y="${cy + 26}" width="92" height="26" rx="13" style="fill:${OCOL[freeC()]}"/>` + T(cx, cy + 44, `spare S${nid + 1}`, 'on', 'middle', 'font-weight:600') + '</g>';
            return o;
          },
          stats() {
            const cnt = {};
            servers.forEach(s => (cnt[s.n] = 0));
            KEYS.forEach(x => cnt[own[x.k]]++);
            const mx = Math.max(...Object.values(cnt)), fair = KEYS.length / servers.length;
            return servers.map(s => meter(s.n, cnt[s.n] / mx, cnt[s.n] + ' keys', false, OCOL[s.c])).join('') +
              `<p class="note">A fair share would be ${fair.toFixed(1)} keys each. The busiest server holds ${(mx / fair).toFixed(1)}× that.</p>` +
              (last ? `<div class="kpis">${kpi('Moved (ring)', last.ring, 'good')}${last.mod == null ? '' : kpi('Moved (mod N)', last.mod, 'bad')}</div>` : '') +
              `<p class="note">${v === 1 ? 'Drag a server around the ring, or tap it to remove it.' : 'Tap a server on the ring to remove it.'}</p>`;
          }
        };
      }
    },
    body: `<h2>When one database isn't enough</h2>
      <p>Sharding (partitioning) splits data across machines so each holds a slice. You pick a <b>shard key</b>, such as user ID, and a rule that maps each key to a shard. Every query that includes the key goes straight to one shard.</p>
      <h3>Range vs hash partitioning</h3>
      <ul><li><b>By range</b> (A–F on shard 1, G–M on shard 2): range scans are cheap, but popular ranges create hot spots, for example all of today's orders landing on one shard.</li><li><b>By hash:</b> keys spread evenly, but range queries must ask every shard.</li></ul>
      <h3>Why not just hash mod N?</h3>
      <p>With <code>shard = hash(key) % N</code>, changing N changes the answer for almost every key, so adding one server means moving nearly all the data. Consistent hashing places servers and keys on the same circle; a key belongs to the next server clockwise. Adding a server to N others only takes keys from the servers next to it on the ring: about 1 in every N + 1.</p>
      <h3>Virtual nodes</h3>
      <p>With one point per server the arcs are uneven, so load is too. Giving each server many points (virtual nodes) evens out the shares, lets bigger machines take more points, and spreads a departing server's keys across all the others instead of dumping them on one neighbour.</p>
      <p class="key">Used by Amazon's Dynamo, Cassandra, Riak, and many CDNs and cache clients. The costs of sharding: cross-shard joins and transactions become hard, and a bad shard key is very expensive to change later.</p>`,
    table: { title: 'Choosing a shard key', head: ['Key', 'Good for', 'Risk'], mono: false, rows: [['User ID', 'per-user data', 'celebrity users are hot'], ['Hash of ID', 'even spread', 'no range scans'], ['Timestamp', 'time-range queries', 'all new writes on one shard'], ['Region / tenant', 'data locality, compliance', 'uneven tenant sizes'], ['Composite (tenant, ID)', 'multi-tenant SaaS', 'more complex routing']] },
    practice: { title: 'Questions to answer out loud', items: ['How would you shard a social network\'s posts table? What about the followers table?', 'What happens to a sharded system when one key becomes extremely popular?', 'How do you add a shard without downtime?', 'Why do consistent hashing rings use virtual nodes?'] },
    code: {
      title: 'A hash ring with virtual nodes', src: `
import bisect, hashlib

def h(s):
    return int(hashlib.md5(s.encode()).hexdigest(), 16)

class HashRing:
    def __init__(self, vnodes=100):
        self.vnodes = vnodes
        self.points = []           # sorted hash positions
        self.owner = {}            # position -> server

    def add(self, server):
        for i in range(self.vnodes):
            p = h(f"{server}#{i}")
            bisect.insort(self.points, p)
            self.owner[p] = server

    def remove(self, server):
        for i in range(self.vnodes):
            p = h(f"{server}#{i}")
            self.points.remove(p)
            del self.owner[p]

    def get(self, key):
        i = bisect.bisect(self.points, h(key)) % len(self.points)
        return self.owner[self.points[i]]   # first server clockwise

ring = HashRing()
for s in ["db1", "db2", "db3"]:
    ring.add(s)
print(ring.get("user:42"))` }
  });

  /* =====================================================================
     7. Message queues
     ===================================================================== */
  add({
    id: 'message-queue', track: 'sd', title: 'Message queues', tags: 'queue kafka rabbitmq sqs async producer consumer backpressure at least once',
    blurb: 'Decouple producers from consumers, absorb spikes, and redeliver work when a consumer crashes.',
    viz: {
      kind: 'sim', height: 440, alt: 'Producers adding messages to a queue that consumers drain',
      intro: 'Producers send faster than one consumer can keep up. Add consumers, or click one to crash it.',
      legend: [['var(--red)', 'New message'], ['var(--gold)', 'Delivered to consumer'], ['var(--slate)', 'Acknowledged']],
      mount(api) {
        const clk = Clock(), net = Net();
        const PR = [{ id: 'p1', label: 'Producer 1', x: 0, y: .2, click: true }, { id: 'p2', label: 'Producer 2', x: 0, y: .8, click: true }], Q = { id: 'q', label: 'Queue', x: .42, y: .5 };
        const CS = Array.from({ length: 5 }, (_, i) => ({ id: 'c' + i, label: 'Consumer ' + (i + 1), x: 1, y: .5, busy: null, fetching: false, down: false, ep: 0, start: 0, click: true }));
        let rate = 3, n = 2, pt = 1500, acc = 0, q = [], mid = 0, produced = [], consumed = [], redel = 0, hist = [], ht = 0;
        const inflight = new Map();
        api.controls(R('rate', 'Messages in / sec', 1, 10, 1, 3) + R('n', 'Consumers', 1, 5, 1, 2) + R('pt', 'Work per message', .5, 4, .5, 1.5, ' s') + B('spike', 'Traffic spike (+30)'), (k, v) => {
          if (k === 'rate') rate = v;
          if (k === 'n') n = v;
          if (k === 'pt') pt = v * 1000;
          if (k === 'spike') { for (let i = 0; i < 30; i++) clk.after(i * 40, () => produce()); api.say('A burst of 30 messages arrives. The queue absorbs it; consumers work through it at their own pace instead of falling over.'); }
        });
        function produce(p = pick(PR)) {
          produced.push(clk.t);
          net.send(p, Q, { dur: 420, cls: 'pk-r', done: () => q.push({ id: ++mid, t0: clk.t, tries: 0 }) });
        }
        function deliver(c) {
          const m = q.shift();
          c.fetching = true;
          inflight.set(m.id, m);
          clk.after(pt * 2 + 1500, () => { if (inflight.has(m.id)) { inflight.delete(m.id); m.tries++; redel++; q.unshift(m); api.say(`No ack for message #${m.id} before its visibility timeout, so the queue makes it visible again for another consumer. Delivery is "at least once": consumers must handle duplicates.`, true); } });
          net.send(Q, c, { dur: 360, cls: 'pk-g', label: '#' + m.id, done: () => {
            c.fetching = false;
            if (c.down) return;
            c.busy = m; c.start = clk.t;
            clk.after(pt, () => {
              if (c.busy !== m) return;
              c.busy = null;
              if (!inflight.has(m.id)) return;
              inflight.delete(m.id);
              consumed.push(clk.t);
              net.send(c, Q, { dur: 320, cls: 'pk', label: 'ack' });
            });
          } });
        }
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            acc += dt * rate / 1000;
            while (acc >= 1) { acc--; produce(); }
            for (let i = 0; i < n; i++) { const c = CS[i]; if (!c.down && !c.busy && !c.fetching && q.length) deliver(c); }
            ht += dt;
            if (ht > 500) { ht = 0; hist.push(q.length); if (hist.length > 80) hist.shift(); }
            produced = produced.filter(t => t > clk.t - 10000);
            consumed = consumed.filter(t => t > clk.t - 10000);
          },
          hands: () => [...PR.map(p => ({ id: p.id, do: 'Send 10 from ' + p.label })), ...CS.slice(0, n).map((c, i) => ({ id: c.id, do: (c.down ? 'Restart consumer ' : 'Crash consumer ') + (i + 1) }))],
          click(id) {
            const p = PR.find(x => x.id === id);
            if (p) { for (let i = 0; i < 10; i++) clk.after(i * 50, () => produce(p)); api.say(`${p.label} drops off 10 messages and moves on. It does not wait for the work to be done.`); return; }
            const c = CS.find(x => x.id === id);
            if (!c) return;
            const ep = ++c.ep;
            if (c.down) { c.down = false; api.say(`${c.label} is back early and ready for work.`); return; }
            c.down = true;
            const had = c.busy;
            c.busy = null;
            api.say(`Consumer crashed${had ? ` while working on #${had.id}. The message was never acknowledged, so it isn't lost: it will reappear after its visibility timeout` : ''}. The consumer restarts in 3 seconds.`, true);
            clk.after(3000, () => { if (c.ep === ep) c.down = false; });
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD), items = [];
            CS.forEach((c, i) => (c.y = n === 1 ? .5 : i / (n - 1)));
            PR.forEach(p => items.push(edge3(p, Q)));
            for (let i = 0; i < n; i++) items.push(edge3(Q, CS[i]));
            PR.forEach(p => items.push(node3(p, P3, w)));
            const c = P3(Q), tw = Math.min(W * 0.3, 4.4), td = 0.8;
            items.push({ t: 'block', k: 'qbase', p: c, s: [tw + 0.12, 0.05, td + 0.12], c: 'panel', plain: true, noPop: true });
            items.push({ t: 'block', k: 'n-q', p: c, s: [tw, 0.66, td], c: 'glass', o: 0.16, plain: true, noPop: true });
            items.push({ t: 'text', k: 'ql', p: [c[0], 1.6, c[2]], text: `Queue: ${q.length} waiting`, size: 0.28, c: 'ink', bill: true });
            const cube = 0.3, gap = 0.06, room = Math.floor((tw - 0.2) / (cube + gap)), fit = room;
            q.slice(0, fit).forEach((m, i) => items.push({ t: 'block', k: 'm' + m.id, nofit: true, p: [c[0] + tw / 2 - 0.1 - cube / 2 - i * (cube + gap), 0.08, c[2]], s: [cube, 0.42, cube * 1.3], c: m.tries ? 'red' : 'gold', glow: true, plain: true }));
            items.push({ t: 'text', k: 'qf', p: [c[0] + tw / 2 - 0.1, 0.02, c[2] + td / 2 + 0.3], text: 'front', size: 0.22, c: 'muted', flat: true, ax: 'right' });
            items.push({ t: 'text', k: 'qb', p: [c[0] - tw / 2 + 0.1, 0.02, c[2] + td / 2 + 0.3], text: 'back', size: 0.22, c: 'muted', flat: true, ax: 'left' });
            for (let i = 0; i < n; i++) {
              const cs = CS[i];
              items.push(node3({ ...cs, label: (W < 11 ? 'Worker ' : 'Consumer ') + (i + 1), cls: cs.down ? 'down' : '', sub: cs.down ? 'crashed' : cs.busy ? `working on #${cs.busy.id}` : 'idle' }, P3, w));
              if (cs.busy) {
                const k = Math.min(1, (clk.t - cs.start) / pt), p = P3(cs), bw = Math.max(0.02, (w - 0.2) * k);
                items.push({ t: 'block', k: 'pg-' + cs.id, nofit: true, p: [p[0] - w / 2 + 0.1 + bw / 2, 0.62, p[2] + 0.49], s: [bw, 0.04, 0.09], c: 'gold', glow: true, plain: true, noPop: true, snap: true });
              }
            }
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 108), P = mapper(W, H, w, 34, 34);
            CS.forEach((c, i) => (c.y = n === 1 ? .5 : i / (n - 1)));
            let o = '';
            PR.forEach(p => (o += line(P(p), P(Q))));
            for (let i = 0; i < n; i++) o += line(P(Q), P(CS[i]));
            PR.forEach(p => (o += box(p, P(p), w)));
            const c = P(Q), tw = Math.min(W * .32, 280), th = 54, x0 = c.x - tw / 2, y0 = c.y - th / 2;
            o += `<rect class="panel" x="${x0}" y="${y0}" width="${tw}" height="${th}" rx="27"/>` + T(c.x, y0 - 10, `Queue: ${q.length} waiting`, 'nl halo');
            const fit = Math.floor((tw - (q.length * 13 > tw - 30 ? 54 : 30)) / 13);
            q.slice(0, fit).forEach((m, i) => (o += `<rect class="${m.tries ? 'f-cmp' : 'f-act'}" x="${x0 + tw - 22 - i * 13}" y="${c.y - 9}" width="10" height="18" rx="2"/>`));
            if (q.length > fit) o += T(x0 + 14, c.y + 5, '+' + (q.length - fit), 'pl', 'start');
            o += T(x0 + tw - 14, y0 + th + 18, 'front', 'mut', 'end') + T(x0 + 14, y0 + th + 18, 'back', 'mut', 'start');
            for (let i = 0; i < n; i++) {
              const cs = CS[i], cp = P(cs);
              o += box({ ...cs, label: (w < 106 ? 'Worker ' : 'Consumer ') + (i + 1), cls: cs.down ? 'down' : '', sub: cs.down ? 'crashed' : cs.busy ? `${w < 106 ? 'on' : 'working on'} #${cs.busy.id}` : 'idle' }, cp, w);
              if (cs.busy) { const k = Math.min(1, (clk.t - cs.start) / pt); o += `<rect class="prog-tr" x="${cp.x - w / 2 + 8}" y="${cp.y + 19}" width="${w - 16}" height="4" rx="2"/><rect class="prog-fill" x="${cp.x - w / 2 + 8}" y="${cp.y + 19}" width="${((w - 16) * k).toFixed(1)}" height="4" rx="2"/>`; }
            }
            return o + net.draw(P);
          },
          stats() {
            const cap = n * 1000 / pt, oldest = q.length ? (clk.t - q[0].t0) / 1000 : 0, over = rate > cap;
            return `<div class="kpis">${kpi('Arriving', rate + '/s', over ? 'bad' : '')}${kpi('Can process', cap.toFixed(1) + '/s', over ? '' : 'good')}${kpi('Oldest waiting', oldest.toFixed(1) + ' s', oldest > 5 ? 'bad' : '')}${kpi('Redelivered', redel)}</div>
              <h3>Queue depth, last 40 s</h3>${spark(hist, 10)}
              <p class="note">${over ? 'Arrivals exceed capacity, so the queue grows without limit. Add consumers or make each message cheaper.' : 'Consumers keep up, so the queue stays short.'} Processed in the last 10 s: ${consumed.length}.</p>`;
          }
        };
      }
    },
    body: `<h2>Put a buffer between services</h2>
      <p>A message queue lets one service hand off work without waiting for another to finish it. The producer writes a message and moves on; consumers pull messages when they're ready. That buys three things: the producer stays fast, traffic spikes get absorbed instead of crashing the consumer, and you scale consumers independently.</p>
      <h3>Delivery guarantees</h3>
      <ul><li><b>At most once:</b> fire and forget; a crash loses the message.</li><li><b>At least once</b> (shown): the message stays hidden while a consumer works on it and is deleted only on acknowledgement. A crash means redelivery, so the same message can be processed twice.</li><li><b>Exactly once</b> is really at least once plus <b>idempotent</b> consumers: record a message ID or use upserts so repeats have no extra effect.</li></ul>
      <h3>Queue vs log</h3>
      <p>A classic queue (RabbitMQ, SQS) deletes messages once consumed and spreads them across workers. A log (Kafka, Kinesis) keeps messages for days; each consumer group tracks its own position, so many systems can read the same stream and replay history. Ordering is guaranteed only within a partition.</p>
      <p class="key">Watch the age of the oldest message, not just queue length. Set a dead-letter queue for messages that fail repeatedly so one poison message can't block everything.</p>`,
    table: { title: 'Common choices', head: ['System', 'Model', 'Good at'], mono: false, rows: [['RabbitMQ', 'broker queues', 'routing, task queues'], ['Amazon SQS', 'managed queue', 'zero ops, scale'], ['Apache Kafka', 'partitioned log', 'high throughput, replay, streams'], ['Redis Streams', 'log in memory', 'light, fast'], ['Google Pub/Sub', 'managed pub/sub', 'fan-out across services']] },
    practice: { title: 'Questions to answer out loud', items: ['Design the email-sending pipeline for a sign-up flow. What happens if the email provider is down?', 'How do you make a payment consumer safe to run twice on the same message?', 'How would you keep per-user ordering while processing in parallel?', 'What is backpressure, and what should a producer do when the queue is full?'] },
    code: {
      title: 'An idempotent consumer', src: `
def handle(message, db):
    """Called for every delivery. The same message may arrive twice."""
    if not db.exists("processed", message.id):
        # We may crash before the next line, or handle two copies at once.
        # The payment provider charges only once per key, so both are safe.
        charge_customer(message.order_id, message.amount, idempotency_key=message.id)
        db.insert_if_absent("processed", message.id)
    message.ack()                        # work done, now or by an earlier copy

def consume(queue, db):
    while True:
        msg = queue.receive(visibility_timeout=30)
        try:
            handle(msg, db)
        except Exception:
            if msg.attempts >= 5:
                queue.send_to_dead_letter(msg)
                msg.ack()                # it lives in the dead-letter queue now
            # otherwise no ack: the message becomes visible again after 30 s` }
  });

  /* =====================================================================
     8. Rate limiting
     ===================================================================== */
  add({
    id: 'rate-limiting', track: 'sd', title: 'Rate limiting', tags: 'token bucket fixed window sliding window 429 throttling api',
    blurb: 'Let bursts through up to a limit and turn away the rest with 429 Too Many Requests.',
    viz: {
      kind: 'sim', height: 440, alt: 'A token bucket rate limiter between a client and an API',
      intro: 'Token bucket: each request spends a token; tokens refill at a steady rate. Send a burst and watch the bucket empty.',
      legend: [['var(--slate)', 'Allowed'], ['var(--red)', 'Rejected (429)'], ['var(--gold)', 'Token']],
      mount(api) {
        const clk = Clock(), net = Net();
        const NEXT = { token: ['fixed', 'a fixed window'], fixed: ['sliding', 'a sliding window'], sliding: ['token', 'a token bucket'] };
        const CL = { id: 'c', label: 'Client', x: 0, y: 0, click: true }, LM = { id: 'l', label: 'Limiter', x: .5, y: 0, click: true }, AP = { id: 'a', label: 'API', x: 1, y: 0 };
        let algo = 'token', lim = 4, cap = 8, crate = 3, tokens = 8, acc = 0, ok = 0, no = 0, ev = [], wStart = 0, wCount = 0, log = [];
        api.controls(S('algo', 'Algorithm', [['token', 'Token bucket'], ['fixed', 'Fixed window'], ['sliding', 'Sliding window log']], 'token') + R('lim', 'Limit per second', 1, 10, 1, 4) + R('cap', 'Bucket size (burst)', 1, 20, 1, 8) + R('crate', 'Client sends / sec', 0, 20, 1, 3) + B('burst', 'Send a burst of 15', true), (k, v) => {
          if (k === 'algo') setAlgo(v);
          if (k === 'lim') lim = v;
          if (k === 'cap') { cap = v; tokens = Math.min(tokens, cap); }
          if (k === 'crate') crate = v;
          if (k === 'burst') for (let i = 0; i < 15; i++) clk.after(i * 45, send);
        });
        function setAlgo(v) {
          algo = v;
          api.say({ token: 'Token bucket: allows bursts up to the bucket size, then exactly the refill rate.', fixed: 'Fixed window: count requests per calendar second. Try bursts just before and just after a boundary: up to 2× the limit gets through.', sliding: 'Sliding window log: counts requests in the last 1000 ms exactly. Precise, but stores a timestamp per request.' }[v]);
        }
        const usedNow = () => (algo === 'fixed' ? (Math.floor(clk.t / 1000) * 1000 === wStart ? wCount : 0) : log.filter(x => x > clk.t - 1000).length);
        function allow() {
          const t = clk.t;
          if (algo === 'token') { if (tokens >= 1) { tokens -= 1; return true; } return false; }
          if (algo === 'fixed') { const ws = Math.floor(t / 1000) * 1000; if (ws !== wStart) { wStart = ws; wCount = 0; } if (wCount < lim) { wCount++; return true; } return false; }
          log = log.filter(x => x > t - 1000);
          if (log.length < lim) { log.push(t); return true; }
          return false;
        }
        function send() {
          net.send(CL, LM, { dur: 380, cls: 'pk-r', done: () => {
            const a = allow();
            ev.push({ t: clk.t, a });
            if (a) { ok++; net.send(LM, AP, { dur: 380, cls: 'pk', done: () => net.send(AP, CL, { dur: 700, cls: 'pk', label: '200' }) }); }
            else { no++; net.send(LM, CL, { dur: 380, cls: 'pk-x', label: '429' }); }
          } });
        }
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            tokens = Math.min(cap, tokens + lim * dt / 1000);
            acc += dt * crate / 1000;
            while (acc >= 1) { acc--; send(); }
            ev = ev.filter(e => e.t > clk.t - 10000);
          },
          hands: () => [{ id: 'c', do: 'Send 5 requests at once' }, { id: 'l', do: 'Use ' + NEXT[algo][1] }, { id: 'bk', do: algo === 'token' ? 'Empty the bucket' : algo === 'fixed' ? 'Reset the counter' : 'Clear the log' }],
          click(id) {
            if (id === 'c') { for (let i = 0; i < 5; i++) clk.after(i * 45, send); api.say('The client sends 5 requests at once. Watch how many get past the limiter.'); }
            if (id === 'l') { const to = NEXT[algo][0]; api.set('algo', to); setAlgo(to); }
            if (id !== 'bk') return;
            if (algo === 'token') { const n = Math.floor(tokens); tokens = 0; api.say(`${n} saved token${n === 1 ? '' : 's'} gone. Requests are turned away until new tokens drip in, ${lim} a second.`, true); return; }
            const used = usedNow();
            wCount = 0; log = [];
            api.say(`The ${algo === 'fixed' ? 'counter' : 'log'} said ${used} of ${lim} used. It starts again from 0, so ${lim} more can get in right away.`);
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD, { t: 0.1 }), items = [edge3(CL, LM), edge3(LM, AP), node3(CL, P3, w), node3(LM, P3, w), node3(AP, P3, w)];
            const lc = P3(LM), bz = lc[2] + 1.75;
            if (algo === 'token') {
              const cols = 5, rows = Math.ceil(cap / cols), r = 0.13, pitch = 0.32, bw = cols * pitch + 0.2, bd = 0.6, bh = rows * pitch + 0.2;
              items.push({ t: 'block', k: 'bk-f', pid: 'bk', pick: true, p: [lc[0], 0, bz], s: [bw + 0.1, 0.06, bd + 0.1], c: 'panel', plain: true, noPop: true });
              items.push({ t: 'block', k: 'bk-l' + rows, p: [lc[0] - bw / 2, 0.06, bz], s: [0.04, bh, bd], c: 'glass', o: 0.22, plain: true, noPop: true });
              items.push({ t: 'block', k: 'bk-r' + rows, p: [lc[0] + bw / 2, 0.06, bz], s: [0.04, bh, bd], c: 'glass', o: 0.22, plain: true, noPop: true });
              items.push({ t: 'block', k: 'bk-b' + rows, pid: 'bk', pick: true, calm: true, p: [lc[0], 0.06, bz - bd / 2], s: [bw, bh, 0.04], c: 'glass', o: 0.22, plain: true, noPop: true });
              const full = Math.floor(tokens);
              for (let i = 0; i < cap; i++) {
                const col = i % cols, row = Math.floor(i / cols);
                items.push({ t: 'ball', k: 'tok' + i, pid: 'bk', pick: true, p: [lc[0] - bw / 2 + 0.1 + pitch / 2 + col * pitch, 0.08 + r + row * pitch, bz], r, c: i < full ? 'gold' : 'dim', glow: i < full, scale: i < full ? 1 : 0.5 });
              }
              items.push({ t: 'text', k: 'tokt', p: [lc[0], 0.02, bz + bd / 2 + 0.35], text: `${tokens.toFixed(1)} of ${cap} tokens, +${lim}/s`, size: 0.26, c: 'ink', flat: true });
            } else {
              const used = usedNow();
              const bw = Math.min(4, W * 0.4), f = Math.min(1, used / lim), fw = Math.max(0.02, bw * f);
              items.push({ t: 'block', k: 'mt', pid: 'bk', pick: true, p: [lc[0], 0, bz], s: [bw, 0.12, 0.42], c: 'dim', plain: true, noPop: true });
              items.push({ t: 'block', k: 'mf', pid: 'bk', pick: true, calm: true, nofit: true, p: [lc[0] - bw / 2 + fw / 2, 0, bz], s: [fw, 0.3, 0.44], c: used >= lim ? 'red' : 'slate', glow: used >= lim, plain: true, noPop: true, snap: true });
              if (algo === 'fixed') { const k = (clk.t % 1000) / 1000, kw = Math.max(0.02, bw * k); items.push({ t: 'block', k: 'mw', nofit: true, p: [lc[0] - bw / 2 + kw / 2, 0, bz - 0.36], s: [kw, 0.06, 0.1], c: 'gold', glow: true, plain: true, noPop: true, snap: true }); }
              items.push({ t: 'text', k: 'mtt', p: [lc[0], 0.02, bz + 0.6], text: `${used} of ${lim} used ${algo === 'fixed' ? 'this second' : 'in the last 1000 ms'}`, size: 0.26, c: 'ink', flat: true });
            }
            const tz = DD / 2 - 1.0, x0 = -W / 2 + 0.6, x1 = W / 2 - 0.6, X = t => x1 - ((clk.t - t) / 10000) * (x1 - x0);
            items.push({ t: 'tile', k: 'axis', p: [0, 0.01, tz], s: [x1 - x0, 0.04], c: 'line' });
            items.push({ t: 'text', k: 'ax0', p: [x0, 0.02, tz + 0.55], text: '10 s ago', size: 0.22, c: 'muted', flat: true, ax: 'left' });
            items.push({ t: 'text', k: 'ax1', p: [x1, 0.02, tz + 0.55], text: 'now', size: 0.22, c: 'muted', flat: true, ax: 'right' });
            ev.forEach(e => {
              if (e.id == null) e.id = ++EVID;
              items.push(e.a
                ? { t: 'block', k: 'ev' + e.id, nofit: true, p: [X(e.t), 0, tz - 0.12], s: [0.07, 0.55, 0.14], c: 'slate', plain: true, rate: 22 }
                : { t: 'block', k: 'ev' + e.id, nofit: true, p: [X(e.t), 0, tz + 0.18], s: [0.07, 0.3, 0.14], c: 'red', glow: true, plain: true, rate: 22 });
            });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { t: 0.1 })),
          draw(W, H) {
            const w = nodeW(W, 110), P = mapper(W, H, w, 44, H - 44);
            let o = line(P(CL), P(LM)) + line(P(LM), P(AP)) + box(CL, P(CL), w) + box(LM, P(LM), w) + box(AP, P(AP), w);
            const lc = P(LM), top = lc.y + 44;
            if (algo === 'token') {
              const cols = 5, rws = Math.ceil(cap / cols), r = 8, bw = cols * 2 * (r + 3) + 16, bh = rws * 2 * (r + 3) + 14, bx = lc.x - bw / 2;
              o += `<g data-id="bk" style="cursor:pointer"><rect x="${bx}" y="${top}" width="${bw}" height="${bh}" style="fill:transparent"/><path class="bucket" d="M${bx} ${top}V${top + bh}H${bx + bw}V${top}"/>`;
              const full = Math.floor(tokens);
              for (let i = 0; i < cap; i++) {
                const col = i % cols, row = Math.floor(i / cols), x = bx + 8 + r + 3 + col * 2 * (r + 3), y = top + bh - 7 - r - 3 - row * 2 * (r + 3);
                o += `<circle class="${i < full ? 'tok' : 'slot'}" cx="${x}" cy="${y}" r="${r}"/>`;
              }
              o += '</g>' + T(lc.x, top + bh + 20, `${tokens.toFixed(1)} of ${cap} tokens, +${lim}/s`, 'pl halo');
            } else {
              const used = usedNow();
              const bw = Math.min(220, W * .5), bx = lc.x - bw / 2;
              o += `<g data-id="bk" style="cursor:pointer"><rect class="prog-tr" x="${bx}" y="${top + 10}" width="${bw}" height="16" rx="4"/><rect class="${used >= lim ? 'prog-fill' : 'f-done'}" x="${bx}" y="${top + 10}" width="${(bw * Math.min(1, used / lim)).toFixed(1)}" height="16" rx="4"/></g>`;
              o += T(lc.x, top + 46, `${used} of ${lim} used ${algo === 'fixed' ? 'this second' : 'in the last 1000 ms'}`, 'pl halo');
              if (algo === 'fixed') { const k = (clk.t % 1000) / 1000; o += `<rect class="f-act" x="${bx}" y="${top + 2}" width="${(bw * k).toFixed(1)}" height="4" rx="2"/>`; }
            }
            const ty = H - 50, x0 = 14, x1 = W - 14, X = t => x1 - (clk.t - t) / 10000 * (x1 - x0);
            o += `<line class="axis" x1="${x0}" x2="${x1}" y1="${ty}" y2="${ty}"/>` + T(x0, H - 10, '10 s ago', 'mut', 'start') + T(x1, H - 10, 'now', 'mut', 'end');
            if (algo === 'fixed') for (let s = Math.ceil((clk.t - 10000) / 1000) * 1000; s <= clk.t; s += 1000) o += `<line class="grid-l" x1="${X(s).toFixed(1)}" x2="${X(s).toFixed(1)}" y1="${ty - 30}" y2="${ty + 24}"/>`;
            ev.forEach(e => { const x = X(e.t).toFixed(1); o += e.a ? `<line style="stroke:var(--slate);stroke-width:3" x1="${x}" x2="${x}" y1="${ty}" y2="${ty - 24}"/>` : `<line style="stroke:var(--red);stroke-width:3" x1="${x}" x2="${x}" y1="${ty}" y2="${ty + 18}"/>`; });
            return o + net.draw(P);
          },
          stats() {
            const last = ev.filter(e => e.t > clk.t - 5000), a5 = last.filter(e => e.a).length;
            return `<div class="kpis">${kpi('Allowed', ok, 'good')}${kpi('Rejected', no, no ? 'bad' : '')}${kpi('Allowed / s, last 5 s', (a5 / 5).toFixed(1))}${kpi('Limit', lim + '/s')}</div>
              <p class="note">Timeline: blue marks above the line were allowed, red marks below were rejected. Over a long stretch the allowed rate cannot stay above the limit, whatever the client sends.</p>`;
          }
        };
      }
    },
    body: `<h2>Protect the service from its users</h2>
      <p>A rate limiter caps how many requests a client can make in a time period. It stops one noisy client, a bug in a retry loop, or an attack from taking capacity away from everyone else, and it enforces pricing tiers on public APIs.</p>
      <h3>The algorithms</h3>
      <ul><li><b>Token bucket:</b> tokens drip in at the limit rate up to a maximum; each request spends one. Allows short bursts, enforces the average. The most common choice.</li><li><b>Leaky bucket:</b> requests queue and leave at a fixed rate. Smooths output completely.</li><li><b>Fixed window:</b> one counter per calendar second or minute. Cheap, but a burst at the end of one window plus one at the start of the next lets 2× through.</li><li><b>Sliding window log:</b> keep timestamps of recent requests. Exact, but memory grows with traffic.</li><li><b>Sliding window counter:</b> blend the current and previous fixed windows by overlap. Nearly exact with two counters.</li></ul>
      <h3>In a real system</h3>
      <p>Limiters usually run in the API gateway, keyed by API key, user or IP. With many gateway servers, counters live in a shared store such as Redis, updated with an atomic script. Rejected requests get <code>429 Too Many Requests</code> and a <code>Retry-After</code> header; well-behaved clients back off exponentially with jitter.</p>
      <p class="key">Decide what happens when the limiter's store is down: failing open keeps the service up but unprotected; failing closed protects it but blocks everyone.</p>`,
    table: { title: 'Algorithms compared', head: ['Algorithm', 'Bursts', 'Memory per key', 'Accuracy'], mono: false, rows: [['Token bucket', 'up to bucket size', '2 numbers', 'good'], ['Leaky bucket', 'smoothed out', 'a queue', 'good'], ['Fixed window', 'up to 2× at edges', '1 counter', 'rough'], ['Sliding log', 'none beyond limit', '1 timestamp per request', 'exact'], ['Sliding counter', 'small', '2 counters', 'very good']] },
    practice: { title: 'Questions to answer out loud', items: ['Design a rate limiter for a public API with free and paid tiers.', 'How do you rate limit consistently across 50 gateway servers?', 'Why does a fixed window let twice the limit through, and which algorithm fixes it?', 'What should a client do after receiving a 429?'] },
    code: {
      title: 'Token bucket', src: `
import time

class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate = rate               # tokens added per second
        self.capacity = capacity       # maximum burst
        self.tokens = capacity
        self.last = time.monotonic()

    def allow(self):
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False                   # respond 429 Too Many Requests

buckets = {}                           # one bucket per API key

def check(api_key):
    b = buckets.setdefault(api_key, TokenBucket(rate=4, capacity=8))
    return b.allow()` }
  });

  /* =====================================================================
     9. CAP theorem
     ===================================================================== */
  add({
    id: 'cap-theorem', track: 'sd', title: 'CAP theorem and consistency', tags: 'cap consistency availability partition tolerance eventual pacelc',
    blurb: 'Cut the network between two nodes and choose: refuse requests, or answer with possibly old data.',
    viz: {
      kind: 'sim', height: 400, panel: 'Cluster state', alt: 'Two database nodes, a network partition and two clients',
      intro: 'Write a value through Node A, then read it through Node B. Then cut the network and try again in each mode.',
      legend: [['var(--red)', 'Request / failure'], ['var(--gold)', 'Replication'], ['var(--slate)', 'Success']],
      mount(api) {
        const clk = Clock(), net = Net();
        const C1 = { id: 'c1', label: 'Client 1', x: 0, y: 0, click: true }, A = { id: 'a', label: 'Node A', x: .22, y: 1 }, Bn = { id: 'b', label: 'Node B', x: .78, y: 1 }, C2 = { id: 'c2', label: 'Client 2', x: 1, y: 0, click: true };
        const st = { a: 0, b: 0 };
        let part = false, mode = 'CP', pending = false, cnt = 0, errs = 0, stale = 0, reads = 0, open = 0, got = 0;
        let away = false, held = null; // Node B pulled out of reach, and where it is while the reader holds it (as a share of the floor)
        api.controls(B('w', 'Client 1 writes', true) + B('r', 'Client 2 reads') + C('part', 'Cut the network between A and B', false) + S('mode', 'During a partition, choose', [['CP', 'Consistency (CP)'], ['AP', 'Availability (AP)']], 'CP'), (k, v) => {
          if (k === 'w') write();
          if (k === 'r') read();
          if (k === 'mode') { mode = v; api.say(v === 'CP' ? 'CP: if a node cannot confirm it has the latest data, it refuses to answer.' : 'AP: every node always answers, even if its data might be old.'); }
          if (k === 'part') setPart(v);
        });
        const FALL = .46; // a packet that meets the partition gets this far
        // Copies travel from A to B. `lost` runs if the network is cut before the packet has crossed.
        function copy(v, label, dur, done, lost) {
          const p = net.send(A, Bn, { dur: part ? 900 : dur, drop: part ? FALL : 0, cls: 'pk-g', label, done: part ? lost : done });
          p.made = done; p.lost = lost;
        }
        function setPart(v) {
          if (part === v) return;
          part = v;
          if (v) {
            net.ps.forEach(p => { if (p.lost && !p.drop && p.t < p.dur * FALL) { p.drop = FALL; p.done = p.lost; } });
            api.say('Partition: A and B are both running but cannot reach each other. Now try a write and a read.', true);
          } else {
            away = false;
            net.ps.forEach(p => { if (p.lost && p.drop) { p.drop = 0; p.done = p.made; } }); // still short of the break: it gets through after all
            if (pending) { pending = false; copy(st.a, 'sync x=' + st.a, 800, () => { st.b = Math.max(st.b, st.a); api.say(`Network healed. A sent B everything it missed, and both now hold x = ${st.a}. That catch-up is eventual consistency.`); }, () => { pending = true; }); }
            else api.say('Network healed.');
          }
        }
        function write() {
          const v = ++cnt;
          open++;
          const refuse = () => { errs++; if (!--open) cnt = Math.max(st.a, st.b); net.send(A, C1, { dur: 500, cls: 'pk-x', label: 'error' }); api.say(`CP: A can't reach B to copy x = ${v}, so it rejects the write. Client 1 gets an error: the data stays consistent, but the system is not available for this request.`, true); };
          net.send(C1, A, { dur: 500, cls: 'pk-r', label: 'x=' + v, done: () => {
            if (mode === 'CP') {
              copy(v, 'x=' + v, 700, () => { st.b = Math.max(st.b, v); net.send(Bn, A, { dur: 450, cls: 'pk', label: 'ack', done: () => { open--; st.a = Math.max(st.a, v); net.send(A, C1, { dur: 500, cls: 'pk', label: 'ok' }); api.say(`Both nodes stored x = ${v} before Client 1 heard "ok".`); } }); }, refuse);
            } else {
              open--;
              st.a = Math.max(st.a, v);
              net.send(A, C1, { dur: 500, cls: 'pk', label: 'ok' });
              copy(v, 'x=' + v, 700, () => { st.b = Math.max(st.b, v); }, () => { pending = true; });
              if (part) { pending = true; api.say(`AP: A accepts x = ${v} immediately. B can't hear about it until the network heals.`); }
              else api.say(`AP: A says "ok" at once and copies x = ${v} to B in the background.`);
            }
          } });
        }
        const hear = t => () => { C2.sub = `read ${++got}: ${t}`; };
        function read() {
          net.send(C2, Bn, { dur: 500, cls: 'pk-r', label: 'read x', done: () => {
            reads++;
            if (mode === 'CP' && part) { errs++; net.send(Bn, C2, { dur: 500, cls: 'pk-x', label: 'unavailable', done: hear('refused') }); api.say('CP: B is cut off and may have missed writes, so it refuses to answer rather than risk returning old data.', true); return; }
            const s = st.b < st.a;
            if (s) stale++;
            net.send(Bn, C2, { dur: 500, cls: s ? 'pk-x' : 'pk', label: 'x=' + st.b + (s ? ' (old)' : ''), done: hear((s ? 'old ' : '') + 'x = ' + st.b) });
            api.say(s ? `B answers x = ${st.b}, but A already holds x = ${st.a}. Available, but not consistent.` : `B answers x = ${st.b}, the latest value.`, s);
          } });
        }
        // Node B stands at home, or at the edge of the floor once it has been pulled away, or wherever the reader holds it.
        const floor = (W, DD) => {
          const P = map3(W, DD, { t: 0.4, b: 0.9 });
          return n => {
            const p = P(n);
            if (n.id !== 'b') return p;
            if (held) return [held[0] * W, 0, held[1] * DD];
            return away ? [W / 2 - nw3(W) / 2 - 0.3, 0, p[2]] : p;
          };
        };
        clk.after(300, write);
        return {
          tick(dt) { clk.tick(dt); net.tick(dt); },
          hint: 'Pull Node B away from Node A to cut the cable.',
          hands: () => [{ id: 'c1', do: 'Write a new value' }, { id: 'c2', do: 'Read from Node B' }, { id: 'net', do: part ? 'Reconnect the cable' : 'Cut the cable' }],
          click(id) {
            if (id === 'c1') { api.say('Client 1 sends a new value to Node A.'); write(); }
            if (id === 'c2') { api.say('Client 2 asks Node B for the value.'); read(); }
            if (id === 'net') { setPart(!part); api.set('part', part); }
          },
          drag(id, phase, x, z, W, D) {
            if (id !== 'b' || !isFinite(x) || !isFinite(z)) { held = null; return; }
            const P = map3(W, D, { t: 0.4, b: 0.9 }), a = P(A), reach = P(Bn)[0] - a[0], far = Math.hypot(x - a[0], z - a[2]) / reach;
            // The cable breaks at 1.2 times its length. A cable cut in another way stays cut until B has been out there and back.
            if (far > 1.2 && !away) { away = true; setPart(true); api.set('part', true); }
            else if (far < 1.12 && away) { setPart(false); api.set('part', false); }
            held = phase === 'end' || phase === 'cancel' ? null : [x / W, z / D];
          },
scene(W, DD) {
            const w = nw3(W), P3 = floor(W, DD), pa = P3(A), pb = P3(Bn);
            const items = [edge3(C1, A), edge3(C2, Bn), edge3(A, Bn, part ? 'cut' : '')];
            items.push(!part ? { t: 'block', k: 'plug', pid: 'net', pick: true, p: [(pa[0] + pb[0]) / 2, 0, (pa[2] + pb[2]) / 2], s: [0.7, 0.24, 0.42], c: 'slate', onTop: true, label: 'cable', fs: 0.2 }
              : { t: 'block', k: 'wall', pid: 'net', pick: true, nofit: true, p: [(pa[0] + pb[0]) / 2, 0, (pa[2] + pb[2]) / 2], s: [0.12, 1.5, 2.4], c: 'red', o: 0.4, glow: true, plain: true, top: 'partition', topc: 'red', ts: 0.3 });
            items.push(node3(C1, P3, w), node3(C2, P3, w), node3({ ...A, sub: 'x = ' + st.a, cls: 'prim' }, P3, w), { ...node3({ ...Bn, sub: 'x = ' + st.b, cls: st.b < st.a ? 'hot' : 'prim' }, P3, w), grab: true });
            return { items };
          },
          packets: (W, DD) => net.pk3(floor(W, DD)),
          draw(W, H) {
            const w = nodeW(W), P = mapper(W, H, w, 40, 50);
            const pa = P(A), pb = P(Bn), mx = (pa.x + pb.x) / 2, my = pa.y;
            let o = line(P(C1), pa) + line(P(C2), pb) + line(pa, pb, part ? 'cut' : '');
            o += `<g data-id="net" style="cursor:pointer"><circle cx="${mx}" cy="${my}" r="22" style="fill:transparent"/>` + (part ? '' : `<rect x="${mx - 16}" y="${my - 9}" width="32" height="18" rx="5" style="fill:var(--slate)"/>`);
            if (part) o += `<path class="ln-hot" d="M${mx - 12} ${my - 12}L${mx + 12} ${my + 12}M${mx + 12} ${my - 12}L${mx - 12} ${my + 12}"/>` + T(mx, my - 22, 'partition', 'pl halo', 'middle', 'fill:var(--red)');
            o += '</g>';
            o += box(C1, P(C1), w) + box(C2, P(C2), w) + box({ ...A, sub: 'x = ' + st.a, cls: 'prim' }, pa, w) + box({ ...Bn, sub: 'x = ' + st.b, cls: st.b < st.a ? 'hot' : 'prim' }, pb, w);
            return o + net.draw(P);
          },
          stats: () => `<div class="kpis">${kpi('Node A', 'x = ' + st.a)}${kpi('Node B', 'x = ' + st.b, st.b < st.a ? 'bad' : '')}${kpi('Errors', errs, errs ? 'bad' : '')}${kpi('Stale reads', `${stale} of ${reads}`, stale ? 'bad' : '')}</div>
            <p class="note">Mode: ${mode === 'CP' ? 'consistency first. During a partition some requests fail.' : 'availability first. During a partition some answers are out of date.'} Network: ${part ? 'partitioned' : 'healthy'}.</p>`
        };
      }
    },
    body: `<h2>You can't have everything during a partition</h2>
      <p>The CAP theorem says that when a network partition splits a distributed system, each node must choose between <b>consistency</b> (every read sees the latest write, or gets an error) and <b>availability</b> (every request gets a non-error answer). Partitions happen in any real network, so the practical question is which one you give up while it lasts.</p>
      <h3>CP and AP in practice</h3>
      <ul><li><b>CP</b> systems (ZooKeeper, etcd, a single-primary SQL database, MongoDB with majority writes) refuse requests on the minority side. Right for money, inventory, locks and leader election.</li><li><b>AP</b> systems (Cassandra, DNS, shopping carts, DynamoDB with its default eventually consistent reads) keep answering and reconcile later with last-write-wins, version vectors or merge rules. Right for feeds, likes and caches.</li></ul>
      <h3>PACELC: the rest of the time</h3>
      <p>Even with no partition, there's a trade-off between <b>latency</b> and <b>consistency</b>: waiting for replicas in other regions to confirm every write is slow. Many systems let you choose per request, for example quorum reads for checkout and single-replica reads for browsing.</p>
      <h3>Consistency models, strongest to weakest</h3>
      <p><b>Linearizable</b> (behaves like one copy), <b>sequential</b>, <b>causal</b> (effects never appear before their causes), <b>read-your-writes</b>, and <b>eventual</b> (copies converge if writes stop).</p>
      <p class="key">In an interview, don't say "we'll use a CP database" for the whole system. Pick per feature: payments CP, timelines AP.</p>`,
    table: { title: 'Which side to pick', head: ['Feature', 'Choice', 'Why'], mono: false, rows: [['Bank balance', 'CP', 'never show money that is gone'], ['Seat or stock reservation', 'CP', 'no double booking'], ['Social feed', 'AP', 'slightly old is fine'], ['Like counts', 'AP', 'approximate is fine'], ['Shopping cart', 'AP + merge', 'never lose an added item'], ['Config and leader election', 'CP', 'everyone must agree']] },
    practice: { title: 'Questions to answer out loud', items: ['Explain CAP with a two-node example, without jargon.', 'Is a single-node database CP or AP? Why is the question odd?', 'How does a shopping cart stay available during a partition and still not lose items?', 'What is PACELC and why is it more useful day to day than CAP?'] }
  });

  /* =====================================================================
     10. Microservices & circuit breakers
     ===================================================================== */
  add({
    id: 'circuit-breaker', track: 'sd', title: 'Microservices and circuit breakers', tags: 'microservices api gateway timeout retry circuit breaker cascading failure bulkhead',
    blurb: 'Watch one hanging service drag down the whole system, then stop it with a circuit breaker.',
    viz: {
      kind: 'sim', height: 440, alt: 'An API gateway calling several services, with a circuit breaker in front of payments',
      intro: 'Tick "Payments is hanging" with the breaker off and watch checkout requests pile up until browsing fails too.',
      legend: [['var(--red)', 'Request'], ['var(--slate)', 'Success'], ['var(--gold)', 'Breaker half-open']],
      mount(api) {
        const clk = Clock(), net = Net();
        const CL = { id: 'cl', label: 'Users', x: 0, y: .5, click: true }, GW = { id: 'gw', label: 'Gateway', x: .27, y: .5 }, AU = { id: 'au', label: 'Auth', x: .62, y: 0 }, CT = { id: 'ct', label: 'Catalog', x: .62, y: .42 }, OR = { id: 'or', label: 'Orders', x: .62, y: 1 }, PY = { id: 'py', label: 'Payments', x: 1, y: 1, click: true };
        const GWCAP = 10, OCAP = 4, TIMEOUT = 3500, OPEN = 5000;
        let rate = 3, payFail = false, brOn = true, acc = 0, gw = 0, ob = 0, wait = [], br = { st: 'closed', fails: 0, until: 0, trial: false }, timeouts = 0, fast = 0, res = { browse: [], checkout: [] };
        api.controls(C('fail', 'Payments is hanging', false) + C('br', 'Circuit breaker on', true) + R('rate', 'Requests / sec', 1, 8, 1, 3), (k, v) => {
          if (k === 'fail') setFail(v);
          if (k === 'br') setBr(v);
          if (k === 'rate') rate = v;
        });
        function setFail(v) { payFail = v; api.say(v ? 'Payments now accepts connections but never answers. Every call waits for the full timeout.' : 'Payments is healthy again.', v); }
        function setBr(v) {
          brOn = v; br = { st: 'closed', fails: 0, until: 0, trial: false };
          api.say(v ? 'The breaker is in place. After three failures in a row it opens and stops the calls to Payments.' : 'No breaker now: Orders keeps calling Payments, whatever happens there.');
        }
        const BRT = { off: 'no breaker', closed: 'breaker closed', open: 'breaker open', half: 'half-open' };
        const brShow = () => (!brOn ? 'off' : br.st === 'open' && clk.t >= br.until ? 'half' : br.st);
        const rec = (kind, ok) => { const a = res[kind]; a.push(ok ? 1 : 0); if (a.length > 30) a.shift(); };
        function spawn() {
          const kind = Math.random() < .55 ? 'browse' : 'checkout';
          net.send(CL, GW, { dur: 340, cls: 'pk-r', done: () => {
            if (gw >= GWCAP) { rec(kind, false); net.send(GW, CL, { dur: 340, cls: 'pk-x', label: '503' }); return; }
            gw++;
            net.send(GW, AU, { dur: 260, cls: 'pk-r', done: () => net.send(AU, GW, { dur: 260, cls: 'pk', done: () => {
              if (kind === 'browse') net.send(GW, CT, { dur: 300, cls: 'pk-r', done: () => clk.after(120, () => net.send(CT, GW, { dur: 300, cls: 'pk', done: () => finish(kind, true) })) });
              else net.send(GW, OR, { dur: 300, cls: 'pk-r', done: () => { wait.push(1); pump(); } });
            } }) });
          } });
        }
        function finish(kind, ok, label) { gw--; rec(kind, ok); net.send(GW, CL, { dur: 340, cls: ok ? 'pk' : 'pk-x', label: label || '' }); }
        function pump() { while (ob < OCAP && wait.length) { wait.shift(); ob++; call(); } }
        function result(ok) {
          if (!brOn) return;
          if (br.st === 'half') {
            br.trial = false;
            if (ok) { br.st = 'closed'; br.fails = 0; api.say('Trial call succeeded: the breaker closes and traffic flows to Payments again.'); }
            else { br.st = 'open'; br.until = clk.t + OPEN; api.say('Trial call failed: the breaker opens again for another 5 seconds.', true); }
          } else if (br.st === 'closed') {
            if (ok) br.fails = 0;
            else if (++br.fails >= 3) { br.st = 'open'; br.until = clk.t + OPEN; api.say('Three failures in a row: the breaker opens. For 5 seconds, checkout fails instantly instead of tying up threads waiting on Payments.', true); }
          }
        }
        function call() {
          const done = (ok, label) => { ob--; net.send(OR, GW, { dur: 300, cls: ok ? 'pk' : 'pk-x', label, done: () => finish('checkout', ok, label) }); pump(); };
          if (brOn && br.st === 'open' && clk.t >= br.until) { br.st = 'half'; br.trial = false; }
          if (brOn && (br.st === 'open' || (br.st === 'half' && br.trial))) { fast++; clk.after(60, () => done(false, 'try later')); return; }
          if (brOn && br.st === 'half') { br.trial = true; api.say('Half-open: the breaker lets one trial call through to test Payments.'); }
          const failing = payFail;
          net.send(OR, PY, { dur: 300, cls: 'pk-r', done: () => { if (!failing) clk.after(180, () => net.send(PY, OR, { dur: 300, cls: 'pk', done: () => { result(true); done(true, 'paid'); } })); } });
          if (failing) clk.after(TIMEOUT, () => { timeouts++; result(false); done(false, 'timeout'); });
        }
        return {
          tick(dt) { clk.tick(dt); net.tick(dt); acc += dt * rate / 1000; while (acc >= 1) { acc--; spawn(); } },
          hands: () => [{ id: 'cl', do: 'Send a rush of 10' }, { id: 'brk', do: brOn ? 'Remove the breaker' : 'Fit a breaker' }, { id: 'py', do: payFail ? 'Fix Payments' : 'Hang Payments' }],
          click(id) {
            if (id === 'cl') { for (let i = 0; i < 10; i++) clk.after(i * 50, spawn); api.say(`Ten more requests arrive almost at once. The gateway can hold ${GWCAP} at a time and turns the rest away.`); }
            if (id === 'py') { setFail(!payFail); api.set('fail', payFail); }
            if (id === 'brk') { setBr(!brOn); api.set('br', brOn); }
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD, { t: 0.1 });
            const items = [edge3(CL, GW), edge3(GW, AU), edge3(GW, CT), edge3(GW, OR), edge3(OR, PY, payFail ? 'dash' : '')];
            items.push(node3(CL, P3, w), node3({ ...GW, sub: `${gw} of ${GWCAP} busy`, cls: gw >= GWCAP ? 'hot' : '' }, P3, w), node3(AU, P3, w), node3(CT, P3, w));
            items.push(node3({ ...OR, sub: `${ob}/${OCAP} busy · ${wait.length} wait`, cls: ob >= OCAP ? 'hot' : '' }, P3, w), node3({ ...PY, sub: payFail ? 'hanging' : 'healthy', cls: payFail ? 'down' : '' }, P3, w));
            const a = P3(OR), b = P3(PY), show = brShow();
            items.push({ t: 'block', k: 'brk', pid: 'brk', pick: true, p: [(a[0] + b[0]) / 2, 0, a[2] - 1.05], s: [Math.min(2.1, w), 0.2, 0.6], onTop: true, c: { off: 'dim', closed: 'slate', open: 'red', half: 'gold' }[show], label: BRT[show], glow: show !== 'off', fs: 0.24 });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { t: 0.1 })),
          draw(W, H) {
            const w = nodeW(W, 108), P = mapper(W, H, w, 34, 34);
            let o = line(P(CL), P(GW)) + line(P(GW), P(AU)) + line(P(GW), P(CT)) + line(P(GW), P(OR)) + line(P(OR), P(PY), payFail ? 'dash' : '');
            o += box(CL, P(CL), w) + box({ ...GW, sub: `${gw} of ${GWCAP} busy`, cls: gw >= GWCAP ? 'hot' : '' }, P(GW), w) + box(AU, P(AU), w) + box(CT, P(CT), w);
            o += box({ ...OR, sub: `${ob}/${OCAP} busy · ${wait.length} wait`, cls: ob >= OCAP ? 'hot' : '' }, P(OR), w) + box({ ...PY, sub: payFail ? 'hanging' : 'healthy', cls: payFail ? 'down' : '' }, P(PY), w);
            const a = P(OR), b = P(PY), mx = (a.x + b.x) / 2, my = a.y - 30, show = brShow();
            const look = { off: 'fill:var(--bg);stroke:var(--line);stroke-width:1.5;stroke-dasharray:4 4', closed: 'fill:var(--slate)', open: 'fill:var(--red)', half: 'fill:var(--gold)' }[show];
            o += `<g data-id="brk" style="cursor:pointer"><rect x="${mx - 58}" y="${my - 13}" width="116" height="26" rx="13" style="${look}"/>` + T(mx, my + 5, BRT[show], show === 'off' ? 'mut' : 'on', 'middle', 'font-weight:600') + '</g>';
            return o + net.draw(P);
          },
          stats() {
            const p = a => (a.length ? Math.round(avg(a) * 100) + '%' : '–');
            const bs = avg(res.browse), cs = avg(res.checkout);
            return `<div class="kpis">${kpi('Browse success', p(res.browse), res.browse.length && bs < .9 ? 'bad' : 'good')}${kpi('Checkout success', p(res.checkout), res.checkout.length && cs < .9 ? 'bad' : 'good')}${kpi('Timeouts', timeouts, timeouts ? 'bad' : '')}${kpi('Failed fast', fast)}</div>
              ${meter('Gateway', gw / GWCAP, `${gw}/${GWCAP}`, gw >= GWCAP)}${meter('Orders', ob / OCAP, `${ob}/${OCAP}`, ob >= OCAP)}
              <p class="note">Success is over the last 30 requests of each kind. Browsing never touches Payments, yet without a breaker it still fails once the gateway fills up with stuck checkouts.</p>`;
          }
        };
      }
    },
    body: `<h2>Small services, new ways to fail</h2>
      <p>Microservices split an application into services that are deployed, scaled and owned separately: auth, catalog, orders, payments. An <b>API gateway</b> sits in front, handling routing, authentication, rate limiting and response aggregation so clients see one API. The price is that every user request is now several network calls, and any of them can be slow.</p>
      <h3>How one slow service takes down everything</h3>
      <p>A dead service is easy: calls fail fast. A <i>hanging</i> service is worse. Callers wait for their timeout while holding a thread, a connection and memory. Orders runs out of threads, requests queue in the gateway, the gateway runs out of slots, and now browsing fails too, even though Catalog is perfectly healthy. That's a cascading failure.</p>
      <h3>The defences</h3>
      <ul><li><b>Timeouts</b> on every network call, shorter than the caller's own deadline.</li><li><b>Retries</b> only for idempotent calls, with exponential backoff and jitter, and a retry budget so retries can't multiply load.</li><li><b>Circuit breaker:</b> after repeated failures, stop calling and fail instantly for a while; then let one trial call through (half-open) to see if the service recovered.</li><li><b>Bulkheads:</b> give each dependency its own thread or connection pool so one can't exhaust the others.</li><li><b>Fallbacks:</b> cached data, a default, or "we'll confirm by email" instead of an error.</li></ul>
      <p class="key">Start with a modular monolith unless separate teams or very different scaling needs force the split. Microservices solve organisational problems as much as technical ones.</p>`,
    table: { title: 'Breaker states', head: ['State', 'Calls', 'Moves to'], mono: false, rows: [['Closed', 'pass through; failures counted', 'open after N failures'], ['Open', 'fail instantly', 'half-open after a cool-down'], ['Half-open', 'one trial call', 'closed on success, open on failure']] },
    practice: { title: 'Questions to answer out loud', items: ['A downstream service is slow, not down. Walk through what happens to your service, and how you protect it.', 'When is it safe to retry a request? What makes a request idempotent?', 'What does an API gateway do, and what should it not do?', 'Monolith or microservices for a five-person startup? Defend your answer.'] },
    code: {
      title: 'A minimal circuit breaker', src: `
import threading, time

class CircuitBreaker:
    def __init__(self, max_failures=3, cool_down=5.0):
        self.max_failures = max_failures
        self.cool_down = cool_down
        self.failures = 0
        self.opened_at = None                    # None means closed
        self.trial_running = False
        self.lock = threading.Lock()

    def call(self, fn, *args, fallback=None):
        with self.lock:
            trial = self.opened_at is not None
            if trial:
                waiting = time.monotonic() - self.opened_at < self.cool_down
                if waiting or self.trial_running:
                    return fallback              # open: fail fast
                self.trial_running = True        # half-open: only this call may try
        ok = False
        try:
            result = fn(*args)                   # no lock held during the slow call
            ok = True
            return result
        except Exception:
            return fallback
        finally:
            with self.lock:
                self._record(ok, trial)

    def _record(self, ok, trial):
        if trial:
            self.trial_running = False
        if ok:
            if trial or self.opened_at is None:
                self.failures = 0
                self.opened_at = None            # closed again
        else:
            self.failures += 1
            if trial or self.failures >= self.max_failures:
                self.opened_at = time.monotonic()   # (re)open

payments = CircuitBreaker()
# payments.call(charge, order, fallback="try again later")` }
  });

  /* =====================================================================
     11. URL shortener case study
     ===================================================================== */
  const AL = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const b62 = n => { const st = []; let s = ''; while (n > 0) { const q = Math.floor(n / 62), r = n % 62; st.push(`${n.toLocaleString('en-US')} = 62 × ${q.toLocaleString('en-US')} + ${r} → ${AL[r]}`); s = AL[r] + s; n = q; } return { code: s || '0', st }; };
  add({
    id: 'url-shortener', track: 'sd', title: 'Case study: a URL shortener', tags: 'tinyurl bitly base62 id generation redirect design interview',
    blurb: 'Design the classic interview system end to end, then shorten and open links in the simulation.',
    viz: {
      kind: 'sim', height: 420, panel: 'Inside the system', alt: 'Short link creation and redirect flowing through API servers, an ID counter, a cache and a database',
      intro: 'Shorten a link, then open it twice: the first open misses the cache, the second hits.',
      legend: [['var(--red)', 'Request / miss'], ['var(--slate)', 'Response'], ['var(--gold)', 'Cache fill']],
      mount(api) {
        const clk = Clock(), net = Net();
        const CLn = { id: 'cl', label: 'Client', x: 0, y: .5, click: true }, AP = { id: 'api', label: 'API servers', x: .38, y: .5, click: true }, ID = { id: 'id', label: 'ID counter', x: 1, y: 0 }, CA = { id: 'ca', label: 'Cache', x: 1, y: .5, click: true }, DB = { id: 'db', label: 'Database', x: 1, y: 1 };
        let counter = 1000000, links = [], cache = new Map(), hits = 0, miss = 0, steps = [], auto = false, ta = 0;
        const seed = ['https://example.com/blog/2026/how-we-scaled-our-feed', 'https://example.org/docs/getting-started?ref=homepage', 'https://example.net/shop/item/48213?color=blue'];
        seed.forEach(u => { const id = ++counter, r = b62(id); links.push({ code: r.code, url: u, id }); steps = r.st; });
        let sel = links[0].code; // the link picked in the list
        const opts = () => links.map(l => [l.code, 'sho.rt/' + l.code]);
        api.controls(TXT('url', 'Long URL', 'https://example.com/a/very/long/path?utm_source=newsletter', 20) + B('short', 'Shorten', true) + S('pick', 'Short link', opts(), links[0].code) + B('open', 'Open link') + C('auto', 'Automatic clicks', false), (k, v) => {
          if (k === 'short' || (k === 'url' && v === 'enter')) shorten(String(api.get('url')).trim());
          if (k === 'pick') sel = v;
          if (k === 'open') open(sel);
          if (k === 'auto') auto = v;
        });
        const cacheSet = c => { cache.delete(c); cache.set(c, 1); if (cache.size > 3) cache.delete(cache.keys().next().value); };
        function shorten(url) {
          if (!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(url) || url.length > 300) { api.say('Enter a full URL starting with http:// or https://.', true); return; }
          api.say('POST /shorten. The API asks the ID counter for the next unique number.');
          net.send(CLn, AP, { dur: 450, cls: 'pk-r', label: 'POST', done: () => net.send(AP, ID, { dur: 450, cls: 'pk-r', label: 'next id', done: () => {
            const id = ++counter, r = b62(id);
            net.send(ID, AP, { dur: 450, cls: 'pk', label: String(id), done: () => {
              steps = r.st;
              api.say(`ID ${id.toLocaleString('en-US')} in base 62 is "${r.code}". Store code → URL in the database.`);
              net.send(AP, DB, { dur: 450, cls: 'pk-r', label: 'INSERT', done: () => net.send(DB, AP, { dur: 420, cls: 'pk', label: 'ok', done: () => {
                links.unshift({ code: r.code, url, id });
                sel = r.code;
                api.setOptions('pick', opts(), sel);
                net.send(AP, CLn, { dur: 450, cls: 'pk', label: 'sho.rt/' + r.code });
                api.say(`Created sho.rt/${r.code}. Now open it.`);
              } }) });
            } });
          } }) });
        }
        function open(code) {
          const l = links.find(x => x.code === code);
          if (!l) return;
          net.send(CLn, AP, { dur: 450, cls: 'pk-r', label: 'GET /' + code, done: () => net.send(AP, CA, { dur: 380, cls: 'pk-r', label: code, done: () => {
            const redirect = () => { net.send(AP, CLn, { dur: 450, cls: 'pk', label: '302' }); if (!auto) api.say(`302 redirect to ${l.url}`); };
            CLn.sub = `visit ${hits + miss + 1}: cache ${cache.has(code) ? 'hit' : 'miss'}`;
            if (cache.has(code)) { hits++; cacheSet(code); net.send(CA, AP, { dur: 380, cls: 'pk', label: 'hit', done: redirect }); }
            else { miss++; net.send(CA, AP, { dur: 380, cls: 'pk-x', label: 'miss', done: () => net.send(AP, DB, { dur: 420, cls: 'pk-r', label: 'SELECT', done: () => net.send(DB, AP, { dur: 420, cls: 'pk', label: 'url', done: () => { net.send(AP, CA, { dur: 380, cls: 'pk-g', label: 'set' }); cacheSet(code); redirect(); } }) }) }); }
          } }) });
        }
        const zp = () => Math.min(links.length - 1, Math.floor(-Math.log(Math.random()) * 1.2));
        return {
          tick(dt) { clk.tick(dt); net.tick(dt); if (auto) { ta += dt; if (ta > 900) { ta = 0; open(links[zp()].code); } } },
          hands: () => [{ id: 'cl', do: 'Open sho.rt/' + sel }, { id: 'api', do: 'Shorten the long URL' }, ...(cache.size ? [{ id: 'ca', do: 'Empty the cache' }] : [])],
          click(id) {
            if (id === 'cl') { api.say(`GET /${sel}. The API looks in the cache first.`); open(sel); }
            if (id === 'api') shorten(String(api.get('url') || '').trim());
            if (id === 'ca') {
              const n = cache.size;
              cache.clear();
              api.say(n ? `${n} link${n === 1 ? '' : 's'} gone from the cache. The next visit to each one has to ask the database.` : 'The cache is empty already.');
            }
          },
scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD), items = [edge3(CLn, AP), edge3(AP, ID), edge3(AP, CA), edge3(AP, DB)];
            items.push(node3(CLn, P3, w), node3({ ...AP, sub: 'stateless' }, P3, w), node3({ ...ID, sub: 'at ' + counter }, P3, w), node3({ ...CA, sub: `${cache.size} of 3 links`, aside: true }, P3, w), node3({ ...DB, sub: `${links.length} rows`, aside: true }, P3, w));
            const ca = P3(CA), db = P3(DB);
            [...cache.keys()].forEach((code, i) => items.push({ t: 'block', k: 'cc-' + code, nofit: true, p: [ca[0] + w * 0.27, 0.6 + i * 0.25, ca[2]], s: [0.34, 0.22, 0.34], c: 'gold', glow: true, plain: true }));
            links.slice(0, 12).forEach((l, i) => items.push({ t: 'block', k: 'row-' + l.code, nofit: true, p: [db[0], (Math.min(links.length, 12) - 1 - i) * 0.07 + 0.6, db[2]], s: [w * 0.32, 0.05, 0.45], c: i ? 'slate' : 'gold', glow: !i, plain: true }));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 104), P = mapper(W, H, w, 34, 34);
            let o = line(P(CLn), P(AP)) + line(P(AP), P(ID)) + line(P(AP), P(CA)) + line(P(AP), P(DB));
            o += box(CLn, P(CLn), w) + box({ ...AP, sub: 'stateless' }, P(AP), w) + box({ ...ID, sub: 'at ' + counter }, P(ID), w) + box({ ...CA, sub: `${cache.size} of 3 links` }, P(CA), w) + box({ ...DB, sub: `${links.length} rows` }, P(DB), w);
            return o + net.draw(P);
          },
          stats() {
            const tot = hits + miss;
            return `<div class="kpis">${kpi('Links stored', links.length)}${kpi('Cache hit ratio', tot ? Math.round(hits / tot * 100) + '%' : '–', 'good')}</div>
              <h3>Base 62 of the newest ID</h3><ol class="hops">${steps.map(s => `<li><span class="mono">${esc(s)}</span></li>`).join('')}</ol>
              <p class="note">Read the remainders bottom to top to get the code. Seven base-62 characters cover 3.5 trillion links.</p>`;
          }
        };
      }
    },
    body: `<h2>Walking the interview</h2>
      <h3>1. Requirements</h3>
      <ul><li>Shorten a long URL; redirect a short URL to the original. Optional: custom aliases, expiry, click analytics.</li><li>Non-functional: redirects must be fast (under ~50 ms) and highly available. Codes must never collide. Links shouldn't be guessable if they're private.</li></ul>
      <h3>2. Estimates</h3>
      <p>Say 100 million new links a month and 100 reads per write. Writes: 100M ÷ 2.6M seconds ≈ 40 per second. Reads: about 4,000 per second, peaking near 20,000. At 500 bytes per row, five years is 6 billion rows ≈ 3 TB. Read-heavy, small data per item: cache aggressively.</p>
      <h3>3. API</h3>
      <p><code>POST /shorten {url}</code> → <code>{code}</code>, and <code>GET /{code}</code> → <code>301</code> or <code>302</code> with a <code>Location</code> header. A 301 is cached by browsers, cutting load; a 302 lets you count every click.</p>
      <h3>4. Generating codes</h3>
      <ul><li><b>Counter + base 62</b> (shown): unique and short. Hand each API server a block of 1,000 IDs at a time so the counter isn't a bottleneck. Downside: codes are sequential and guessable.</li><li><b>Hash the URL</b> (for example MD5, written in base 62, first 7 characters): same URL gets the same code, but collisions must be checked and resolved.</li><li><b>Random 7 characters:</b> unguessable; check the database for the rare collision.</li></ul>
      <h3>5. Storage and scale</h3>
      <p>A key-value table <code>code → url, created, owner</code>. Lookups are always by key, so a key-value store or a sharded SQL table both work; shard by code. A cache in front serves popular links: traffic follows a power law, so a small cache absorbs most reads. Analytics go to a queue and are aggregated asynchronously so redirects stay fast.</p>
      <p class="key">Close by naming the bottlenecks and failure modes: the ID service (pre-allocated blocks), hot links (cache, CDN), abuse (rate limits, malware URL checks) and region outages (replicate the read path).</p>`,
    table: { title: 'Numbers for this design', head: ['Quantity', 'Estimate'], rows: [['New links / month', '100 million'], ['Writes / second', '≈ 40'], ['Reads / second (avg, 100:1)', '≈ 4,000'], ['Storage over 5 years', '≈ 3 TB'], ['Codes with 7 base-62 chars', '62⁷ ≈ 3.5 trillion'], ['Cache for top 20% of daily links', 'tens of GB']] },
    practice: { title: 'Follow-up questions', items: ['How do you support custom aliases without clashing with generated codes?', 'How would you expire links, and clean them up?', 'Design the click-analytics pipeline without slowing down redirects.', 'How do you stop people from shortening malware links?', 'Which would you pick: 301 or 302? Why?'] },
    code: {
      title: 'Base 62 encode and decode', src: `
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode(n):
    if n == 0:
        return ALPHABET[0]
    out = []
    while n:
        n, r = divmod(n, 62)
        out.append(ALPHABET[r])
    return ''.join(reversed(out))

def decode(code):
    n = 0
    for ch in code:
        n = n * 62 + ALPHABET.index(ch)
    return n

print(encode(1000004))           # 4c96
print(decode(encode(1000004)))   # 1000004` }
  });

  /* Draw node boxes above packets so packets slide out from under them. */
  const NODE_RE = /<g class="nd[^"]*"[^>]*>[\s\S]*?<\/g>/g;
  App.lessons.filter(l => l.track === 'sd' && l.viz.kind === 'sim').forEach(l => {
    const mount = l.viz.mount;
    l.viz.scene3d = true;
    l.viz.mount = api => {
      const sim = mount(api), draw = sim.draw;
      sim.draw = (W, H) => { const s = draw(W, H), nodes = s.match(NODE_RE) || []; return s.replace(NODE_RE, '') + nodes.join(''); };
      return sim;
    };
  });

  /* =====================================================================
     12. Back-of-the-envelope estimation
     ===================================================================== */
  const LAT = [['L1 cache reference', 0.5], ['Branch mispredict', 5], ['L2 cache reference', 7], ['Mutex lock / unlock', 25], ['Main memory reference', 100], ['Compress 1 KB (fast codec)', 3000], ['Send 1 KB over 1 Gbps', 10000], ['Random 4 KB read from SSD', 150000], ['Read 1 MB from memory', 250000], ['Round trip in one data centre', 500000], ['Read 1 MB from SSD', 1000000], ['Disk seek', 10000000], ['Read 1 MB from disk', 20000000], ['Round trip US ↔ Europe', 150000000]];
  const fmtNs = ns => ns < 1000 ? ns + ' ns' : ns < 1e6 ? ns / 1000 + ' µs' : ns < 1e9 ? ns / 1e6 + ' ms' : ns / 1e9 + ' s';
  const fmtB = b => { const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB']; let i = 0; while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; } return (b >= 100 ? Math.round(b) : b.toFixed(1)) + ' ' + u[i]; };
  const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1000) + 'K' : n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(1);
  const PRESETS = {
    micro: { dau: 200, reads: 100, writes: 2, size: 1, years: 5, peak: 3, repl: 3, qps: 2000 },
    photo: { dau: 300, reads: 50, writes: 0.2, size: 2000, years: 10, peak: 3, repl: 3, qps: 1500 },
    chat: { dau: 500, reads: 40, writes: 40, size: 0.2, years: 3, peak: 2, repl: 3, qps: 3000 },
    url: { dau: 30, reads: 13, writes: 0.11, size: 0.5, years: 5, peak: 5, repl: 3, qps: 5000 }
  };
  add({
    id: 'estimation', track: 'sd', title: 'Back-of-the-envelope estimation', tags: 'capacity planning qps storage bandwidth latency numbers',
    blurb: 'Turn users and habits into requests per second, storage and servers, with every sum shown.',
    viz: {
      kind: 'custom',
      mount(host) {
        const f = (id, label, step) => `<label>${label}<input type="number" id="e-${id}" min="0" step="${step}" inputmode="decimal"></label>`;
        host.innerHTML = `<div class="viz"><div class="stagecol">
          <div class="calc">
            <label class="full">Start from<select id="e-preset"><option value="micro">A microblog (short text posts)</option><option value="photo">Photo sharing</option><option value="chat">A chat app</option><option value="url">A URL shortener</option></select></label>
            ${f('dau', 'Daily active users (millions)', 'any')}${f('reads', 'Reads per user per day', 'any')}${f('writes', 'Writes per user per day', 'any')}${f('size', 'Size of one write (KB)', 'any')}${f('years', 'Keep data for (years)', 'any')}${f('peak', 'Peak ÷ average traffic', 'any')}${f('repl', 'Copies of each item', '1')}${f('qps', 'Requests one server handles / s', 'any')}
          </div>
          <div class="lat"><h3>Latency numbers to know (approximate)</h3>${LAT.map(([n, ns]) => `<div class="meter"><span>${n}</span><div class="tr"><i style="width:${((Math.log10(ns) + 0.5) / 8.9 * 100).toFixed(1)}%"></i></div><b>${fmtNs(ns)}</b></div>`).join('')}<p class="note">Bars are on a log scale: each step is ten times slower. Memory is about 100,000× faster than a disk seek; one ocean round trip costs as much as 1.5 million memory reads.</p></div>
          </div><div class="side-panel"><h3>Estimates</h3><div class="bigs" id="e-out"></div><p class="work" id="e-work"></p></div></div>`;
        const $ = id => host.querySelector('#e-' + id);
        const keys = ['dau', 'reads', 'writes', 'size', 'years', 'peak', 'repl', 'qps'];
        const load = p => keys.forEach(k => ($(k).value = PRESETS[p][k]));
        function calc() {
          const v = {};
          keys.forEach(k => (v[k] = Math.max(0, parseFloat($(k).value) || 0)));
          const users = v.dau * 1e6, wq = users * v.writes / 86400, rq = users * v.reads / 86400, peak = (wq + rq) * v.peak;
          const perDay = users * v.writes * v.size * 1000, total = perDay * 365 * v.years * v.repl, egress = rq * v.size * 1000 * v.peak;
          const servers = v.qps ? Math.ceil(peak / v.qps) : 0;
          $('out').innerHTML = [['Write QPS', fmtN(wq)], ['Read QPS', fmtN(rq)], ['Peak QPS', fmtN(peak)], ['New data / day', fmtB(perDay)], ['Total storage', fmtB(total)], ['Peak read bandwidth', fmtB(egress) + '/s'], ['App servers at peak', servers + (servers ? ' + spare' : '')], ['Read : write', wq ? Math.round(rq / wq) + ' : 1' : '–']].map(([a, b]) => kpi(a, b)).join('');
          $('work').innerHTML = esc(`Write QPS = ${v.dau}M users × ${v.writes} writes ÷ 86,400 s = ${fmtN(wq)}. Read QPS = ${v.dau}M × ${v.reads} ÷ 86,400 = ${fmtN(rq)}. Peak = (${fmtN(wq)} + ${fmtN(rq)}) × ${v.peak} = ${fmtN(peak)}. Storage = ${fmtB(perDay)} a day × 365 × ${v.years} years × ${v.repl} copies = ${fmtB(total)}. Servers = ${fmtN(peak)} ÷ ${v.qps} per server, rounded up, plus headroom for failures.`);
        }
        $('preset').addEventListener('change', e => { load(e.target.value); calc(); });
        host.addEventListener('input', calc);
        load('micro');
        calc();
        return () => {};
      }
    },
    body: `<h2>Rough numbers, fast</h2>
      <p>Estimation tells you which parts of a design matter. 40 writes a second fits on one database; 400,000 does not. You don't need precision, just the right power of ten, reached out loud with round numbers.</p>
      <h3>A repeatable method</h3>
      <ol><li>Start from daily active users and what each one does per day.</li><li>Divide by 86,400 (call it 100,000) for average requests per second, then multiply by 2–5 for the peak.</li><li>Storage = writes per day × size × retention × copies.</li><li>Bandwidth = requests per second × response size.</li><li>Compare each number with what one machine can do, and you know what to shard, cache or replicate.</li></ol>
      <h3>Handy conversions</h3>
      <ul><li>1 million requests a day ≈ 12 per second. 1 billion a day ≈ 12,000 per second.</li><li>2¹⁰ ≈ a thousand, 2²⁰ ≈ a million, 2³⁰ ≈ a billion, 2⁴⁰ ≈ a trillion.</li><li>A single well-indexed SQL database: thousands to tens of thousands of simple queries a second. An in-memory cache node: about 100,000 operations a second.</li></ul>
      <p class="key">State your assumptions before you calculate, round aggressively, and say what the result means for the design. The conclusion matters more than the arithmetic.</p>`,
    table: { title: 'Availability in nines', head: ['Availability', 'Downtime per year', 'Per month'], rows: [['99%', '3.65 days', '7.3 hours'], ['99.9%', '8.8 hours', '43.8 min'], ['99.99%', '52.6 min', '4.4 min'], ['99.999%', '5.3 min', '26 s']] },
    practice: { title: 'Try these', items: ['Estimate storage for a photo app with 500M users uploading 2 photos a week at 3 MB each.', 'How many cache nodes would hold the top 20% of a day\'s tweets?', 'Estimate the bandwidth needed to stream video to 1 million concurrent viewers at 5 Mbps.', 'How many web servers for 50,000 peak requests a second?'] }
  });
})();
