import { App } from '../registry.js';
import { Clock, Net, nodeW, mapper, T, box, line, kpi, avg, pick, spark, nw3, map3, node3, edge3, sim3d } from './simkit.js';
/* Moving Parts: frontend system design lessons on client data, real-time updates and autocomplete. */
(() => {
  'use strict';
  const { add, ctl } = App;
  const { R, S, B, C, T: Txt } = ctl;

  const ms = v => Math.round(v) + ' ms';
  const keep = (a, v, n = 40) => { a.push(v); if (a.length > n) a.shift(); };
  const f1 = v => (+v).toFixed(1);
  /* A thin progress bar in the flat view. */
  const bar2 = (x, y, w, frac, cls) => `<rect class="prog-tr" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="5" rx="2.5"/><rect class="${cls}" x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w * Math.min(1, frac)))}" height="5" rx="2.5"/>`;
  /* The same bar lying along the front edge of a node's top in 3D. */
  const bar3 = (k, p, w, frac, c) => {
    const bw = Math.max(0.02, (w - 0.2) * Math.min(1, frac));
    return { t: 'block', k, nofit: true, p: [p[0] - w / 2 + 0.1 + bw / 2, 0.62, p[2] + 0.49], s: [bw, 0.04, 0.09], c, glow: true, plain: true, noPop: true, snap: true };
  };

  /* =====================================================================
     1. Fetching and caching data in the client
     ===================================================================== */
  add(sim3d({
    id: 'web-data', track: 'web', title: 'Fetching and caching data in the client',
    tags: 'query cache stale while revalidate swr tanstack react query dedupe optimistic update rollback invalidation',
    blurb: 'Share one query cache across components: de-duplicate requests, show cached data at once, refresh in the background, and roll back a failed optimistic like.',
    viz: {
      kind: 'sim', height: 430, alt: 'Three components reading the same post through a shared client query cache',
      intro: 'Three components on one page all need the same post. With the shared cache they make one request between them. Press Like, or click a component to remount it.',
      legend: [['var(--red)', 'GET request, or a rejected write'], ['var(--slate)', 'Data returned or served from cache'], ['var(--gold)', 'Like sent to the server (a write)']],
      mount(api) {
        const clk = Clock(), net = Net();
        const CP = [
          { id: 'pc', label: 'Post card', x: 0, y: 0, click: true },
          { id: 'hb', label: 'Nav badge', x: 0, y: .5, click: true },
          { id: 'sb', label: 'Sidebar', x: 0, y: 1, click: true }
        ];
        const CA = { id: 'ca', label: 'Query cache', x: .47, y: .5, click: true }, AP = { id: 'api', label: 'API server', x: 1, y: .5, click: true };
        let useCache = true, staleMs = 5000, errPct = 25, server = 120, think = 200; // think: how long the server works on each request
        let entry = null, inflight = null, epoch = 0;
        let nreq = 0, hits = 0, dedup = 0, rollbacks = 0, lat = [], likeLat = null, reqT = [], hist = [], ht = 0, navAcc = 0, othAcc = 0;
        const resetComps = () => CP.forEach(c => Object.assign(c, { val: null, loading: false, saving: false, t0: 0, bad: 0 }));
        const resetStats = () => { nreq = hits = dedup = rollbacks = 0; lat = []; likeLat = null; reqT = []; hist = []; };
        resetComps();
        api.controls(C('cache', 'Shared query cache', true) + R('stale', 'Stale time', 0, 20, 1, 5, ' s') + R('err', 'Server rejects writes', 0, 80, 5, 25, '%') +
          B('like', 'Like the post', true) + B('open', 'Open page (mount all 3)') + B('clear', 'Clear cache'), (k, v) => {
          if (k === 'cache') {
            useCache = v; entry = null; inflight = null; epoch++; resetComps(); resetStats(); openPage();
            api.say(v ? 'Cache on: the three components share one request and one copy of the data.' : 'Cache off: each component fetches for itself. Three components, three identical requests.', !v);
          }
          if (k === 'stale') { staleMs = v * 1000; api.say(v ? `Data younger than ${v} s counts as fresh: remounting a component shows it with no request at all.` : 'Stale time 0: data is stale at once. It still shows instantly from the cache, but every mount also refetches in the background.'); }
          if (k === 'err') errPct = v;
          if (k === 'like') like();
          if (k === 'open') { openPage(); api.say(useCache ? 'All three components mount in the same moment. The cache sends at most one request and the others wait for it.' : 'All three components mount at once and each sends its own request for the same data.'); }
          if (k === 'clear') clearCache();
        });
        function clearCache() { entry = null; inflight = null; epoch++; api.say('Cache cleared. The next mount is a cold start and has to wait for the network.'); }
        const fresh = () => !!entry && clk.t - entry.at < staleMs;
        const count = () => { nreq++; reqT.push(clk.t); };
        function show(c, v) { c.val = v; if (c.loading) { c.loading = false; keep(lat, clk.t - c.t0); } }
        function openPage() { CP.forEach(mountC); }
        function mountC(c) {
          c.t0 = clk.t;
          if (!useCache) { c.val = null; c.loading = true; direct(c); return; }
          if (entry) {
            hits++; c.loading = false; c.val = entry.data; keep(lat, 0);
            net.send(CA, c, { dur: 260, cls: 'pk', label: 'hit' });
            if (!fresh()) refetch(true);
          } else { c.val = null; c.loading = true; refetch(true); }
        }
        function direct(c) {
          count();
          net.send(c, AP, { dur: 620, cls: 'pk-r', label: 'GET', done: () => clk.after(think, () => {
            const v = server;
            net.send(AP, c, { dur: 620, cls: 'pk', label: '200', done: () => { if (!useCache) show(c, v); } });
          }) });
        }
        function refetch(fromMount) {
          if (entry && entry.pend) return; // a write is in flight; it refetches when it settles
          if (inflight) { if (fromMount) dedup++; return; }
          const my = { epoch };
          inflight = my; count();
          net.send(CA, AP, { dur: 520, cls: 'pk-r', label: 'GET /post', done: () => clk.after(think, () => {
            const v = server;
            net.send(AP, CA, { dur: 520, cls: 'pk', label: '200', done: () => {
              if (inflight === my) inflight = null;
              if (my.epoch !== epoch || !useCache) return; // cancelled by a like or a cache clear
              entry = { data: v, at: clk.t, pend: 0 };
              CP.forEach(c => net.send(CA, c, { dur: 300, cls: 'pk', done: () => { if (entry && useCache) show(c, entry.data); } }));
            } });
          }) });
        }
        function like() {
          const pc = CP[0];
          if (!useCache) {
            if (pc.val == null) { api.say('The post has not loaded yet.'); return; }
            const t0 = clk.t; pc.saving = true; count();
            net.send(pc, AP, { dur: 620, cls: 'pk-g', label: 'POST like', done: () => clk.after(think, () => {
              const ok = Math.random() * 100 >= errPct;
              if (ok) server++;
              const v = server;
              net.send(AP, pc, { dur: 620, cls: ok ? 'pk' : 'pk-x', label: ok ? '200' : '500', done: () => {
                pc.saving = false;
                if (ok) { pc.val = v; likeLat = clk.t - t0; api.say('Saved, but the user waited a full round trip to see it, and only the Post card knows. The badge and sidebar show the old count until they fetch again.'); }
                else { pc.bad = clk.t + 900; api.say('The server rejected the like. Nothing to undo, since the screen never changed, but the user waited and then saw an error.', true); }
              } });
            }) });
            api.say('No cache: the Post card shows "saving" and waits for the server before changing the number.');
            return;
          }
          if (!entry) { api.say('Wait for the post to load first.'); return; }
          epoch++; inflight = null; // cancel refetches in flight so they cannot overwrite the optimistic value
          entry.data += 1; entry.pend++; likeLat = 0;
          const e = entry;
          CP.forEach(c => { if (!c.loading) c.val = e.data; });
          count();
          api.say('Optimistic update: the cache adds the like at once and all three components show it. The write goes to the server in the background.');
          net.send(pc, CA, { dur: 220, cls: 'pk-g', label: 'like', done: () => net.send(CA, AP, { dur: 520, cls: 'pk-g', label: 'POST like', done: () => clk.after(think, () => {
            const ok = Math.random() * 100 >= errPct;
            if (ok) server++;
            net.send(AP, CA, { dur: 520, cls: ok ? 'pk' : 'pk-x', label: ok ? '200' : '500', done: () => {
              if (entry !== e) return;
              e.pend--;
              if (ok) {
                api.say('The server accepted. The cache marks the post stale and refetches, so the count also picks up likes from other people.');
                if (!e.pend) { e.at = -1e9; refetch(false); }
              } else {
                e.data -= 1; rollbacks++;
                CP.forEach(c => { if (!c.loading) { c.val = e.data; c.bad = clk.t + 1200; } });
                api.say('The server rejected the like (500). The cache undoes its optimistic change and all three components roll back together. Tell the user it failed.', true);
                if (!e.pend) { e.at = -1e9; refetch(false); }
              }
            } });
          }) }) });
        }
        openPage();
        const decor = c => {
          const pend = useCache && entry && entry.pend > 0 && !c.loading;
          const sub = c.loading ? 'loading...' : c.saving ? 'saving...' : c.val == null ? '' : pend ? `${c.val}, pending` : `${c.val} likes`;
          return { ...c, sub, cls: c.loading ? 'soft' : c.bad > clk.t ? 'hot' : pend ? 'prim' : '' };
        };
        const cacheNode = () => {
          const sub = !entry ? (inflight ? 'fetching' : 'empty') : entry.pend ? 'write pending' : fresh() ? `fresh ${f1((staleMs - (clk.t - entry.at)) / 1000)} s` : inflight ? 'refetching' : 'stale';
          return { ...CA, sub };
        };
        const freshFrac = () => (entry && staleMs && !entry.pend ? Math.max(0, 1 - (clk.t - entry.at) / staleMs) : 0);
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            navAcc += dt; othAcc += dt; ht += dt;
            if (navAcc > 3400) { navAcc = 0; mountC(pick(CP)); }
            if (othAcc > 7000) { othAcc = 0; server++; }
            if (ht > 2000) { ht = 0; keep(hist, reqT.filter(t => t > clk.t - 2000).length, 20); }
            reqT = reqT.filter(t => t > clk.t - 4000);
          },
          hands: () => [
            ...CP.map(c => ({ id: c.id, do: `Remount the ${c.label}` })),
            ...(useCache ? [{ id: 'ca', do: entry ? 'Clear the cache' : 'Fill the cache again' }] : []),
            { id: 'api', do: think > 200 ? 'Make the server fast' : 'Make the server slow' }
          ],
          click(id) {
            if (id === 'ca' && useCache) {
              if (entry) clearCache();
              else { openPage(); api.say('All three components ask for the post. The empty cache sends one request and shares the answer.'); }
              return;
            }
            if (id === 'api') {
              think = think > 200 ? 200 : 2000;
              api.say(think > 200 ? (useCache ? 'The server now needs 2 s per request. Cached data still shows at once. Only an empty cache makes the user wait.' : 'The server now needs 2 s per request. Without a cache, every component waits for it each time.') : 'The server answers quickly again.', think > 200);
              return;
            }
            const c = CP.find(x => x.id === id);
            if (!c) return;
            const kept = !!entry, isFresh = fresh();
            mountC(c);
            api.say(useCache ? (!kept ? `${c.label} remounted. The cache is empty, so it waits for the server.` : isFresh ? `${c.label} remounted and got fresh data from the cache: no request.` : `${c.label} remounted. It shows the cached copy at once and the cache refreshes it in the background (stale-while-revalidate).`) : `${c.label} remounted with no cache, so it shows a spinner and fetches again.`);
          },
          scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD), items = [];
            if (useCache) { CP.forEach(c => items.push(edge3(c, CA))); items.push(edge3(CA, AP)); }
            else CP.forEach(c => items.push(edge3(c, AP, 'dash')));
            CP.forEach(c => items.push(node3(decor(c), P3, w)));
            if (useCache) {
              const p = P3(CA);
              items.push(node3(cacheNode(), P3, w));
              const fr = freshFrac();
              if (fr > 0) items.push(bar3('fr-bar', p, w, fr, 'slate'));
              items.push({ t: 'text', k: 'ca-v', p: [p[0], 0.02, p[2] + 0.95], text: entry ? `post 42: ${entry.data} likes` : 'no data yet', size: 0.24, c: 'muted', flat: true });
            }
            items.push(node3({ ...AP, sub: `${server} likes${think > 200 ? ', slow' : ''}` }, P3, w));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 112), P = mapper(W, H, w, 36, 40);
            let o = '';
            if (useCache) { CP.forEach(c => (o += line(P(c), P(CA)))); o += line(P(CA), P(AP)); }
            else CP.forEach(c => (o += line(P(c), P(AP), 'dash')));
            CP.forEach(c => (o += box(decor(c), P(c), w)));
            if (useCache) {
              const c = P(CA);
              o += box(cacheNode(), c, w);
              const fr = freshFrac();
              if (fr > 0) o += bar2(c.x - w / 2 + 8, c.y + 32, w - 16, fr, 'f-done');
              o += T(c.x, c.y + 56, entry ? `post 42: ${entry.data} likes` : 'no data yet', 'mut halo');
            }
            o += box({ ...AP, sub: `${server} likes${think > 200 ? ', slow' : ''}` }, P(AP), w);
            return o + net.draw(P);
          },
          stats() {
            return `<div class="kpis">${kpi('Network requests', nreq)}${kpi('Cache hits', hits, hits ? 'good' : '')}${kpi('Avg time to show', lat.length ? ms(avg(lat)) : '-')}${kpi('Rollbacks', rollbacks, rollbacks ? 'bad' : '')}${kpi('Requests saved by dedupe', dedup)}${kpi('Like shows after', likeLat == null ? '-' : ms(likeLat))}</div>
              <h3>Requests per 2 s</h3>${spark(hist, 3)}
              <p class="note">Times are simulation time with the network slowed down. A cache hit renders in the same frame, so it counts as 0 ms; the short blue dot is drawn only so you can see it.</p>`;
          }
        };
      }
    },
    body: `<h2>Server data is a cache, not state</h2>
      <p>Most of what a page shows belongs to the server: a post, a list of orders, a user profile. The browser only holds a copy, and that copy starts to age the moment it arrives. Treating it as a cache with keys, freshness rules and invalidation, rather than as ordinary component state, removes a whole class of bugs. That is the idea behind query libraries such as TanStack Query, SWR, RTK Query and Apollo Client.</p>
      <h3>One key, one request</h3>
      <p>Each piece of server data gets a key, for example <code>['post', 42]</code>. Every component that needs it subscribes to that key. If three components mount in the same frame, the cache starts one request and the other two wait on the same promise. This is <b>request de-duplication</b>. Without it, a nav badge, a card and a sidebar each send their own identical GET, which you can see in the simulation by turning the cache off and pressing "Open page".</p>
      <h3>Stale-while-revalidate</h3>
      <p>The name comes from an HTTP <code>Cache-Control</code> extension (RFC 5861). With <code>max-age=60, stale-while-revalidate=300</code>, a cache serves the response freely for 60 seconds. For the next 300 seconds it may still serve the old copy, but it fetches a new one in the background so the next reader gets fresh data. Nobody waits on the network.</p>
      <p>Client libraries apply the same pattern in JavaScript. A <b>stale time</b> decides how long data counts as fresh. While it is fresh, a remount reads the cache and sends nothing. Once it is stale, the component still renders the cached copy immediately, and the library refetches in the background, typically when a component mounts, when the window regains focus, or when the network reconnects. TanStack Query's default stale time is zero, so it always revalidates; SWR de-duplicates identical requests made within two seconds. A separate <b>cache time</b> (called <code>gcTime</code> in TanStack Query, five minutes by default) controls how long unused data stays in memory before it is thrown away.</p>
      <h3>Choosing the stale time</h3>
      <ul><li><b>0 to a few seconds</b> for data that changes often and matters: prices, stock, inbox counts.</li><li><b>Minutes</b> for data that rarely changes during a session: a user's profile, a list of countries, feature flags.</li><li><b>Infinity plus explicit invalidation</b> when you control every write, for example data your own app edits.</li></ul>
      <p>After a successful write, <b>invalidate</b> the keys it affects. The cache marks them stale and any mounted component refetches. That is simpler and safer than trying to patch every cached list by hand.</p>
      <h3>Optimistic updates and rollback</h3>
      <p>A like button that waits 300 ms for the server feels broken. An optimistic update changes the cache first, so every component shows the new count in the same frame, and sends the write in the background. The recipe is the same in every library:</p>
      <ol><li>Cancel any refetch in flight for that key, so an older response cannot overwrite the optimistic value.</li><li>Take a snapshot of the current value, then write the new value into the cache.</li><li>Send the write. If it fails, put the snapshot back and tell the user. Turn up "Server rejects writes" to watch all three components roll back together.</li><li>When the write settles, success or failure, invalidate the key so the cache ends up matching the server.</li></ol>
      <p>Use optimistic updates when the write almost always succeeds and is easy to undo: likes, toggles, renaming, reordering. Do not use them for payments, bookings or anything where showing success and then taking it back would mislead or cost the user. For those, show a pending state and wait.</p>
      <h3>What interviewers look for</h3>
      <p>In a frontend system design round, say where server data lives, how it is keyed, when it is considered stale, and what happens on a failed write. Mention retries with backoff for failed reads, pagination keys for lists, and that a normalised store (one record per entity ID) avoids the same post showing two different like counts in two lists.</p>
      <p class="key">Keep one cached copy per key, show it immediately, refresh it in the background, and invalidate after writes. Make writes optimistic only when a rollback is cheap and honest.</p>`,
    table: { title: 'Fetching strategies compared', head: ['Approach', 'Requests for 3 components', 'Time to show on revisit', 'Stays consistent'], mono: false, rows: [['fetch in each component', '3', 'full round trip', 'no, each has its own copy'], ['Shared cache, long stale time', '1, then 0', 'instant, may be old', 'yes, one copy'], ['Shared cache, stale-while-revalidate', '1 per revisit, in background', 'instant, then refreshed', 'yes, one copy'], ['Optimistic write', '1 write + 1 refetch', 'instant', 'yes, after rollback or refetch']] },
    practice: { title: 'Questions to answer out loud', items: ['Three widgets on a dashboard need the current user. How do you make sure only one request is sent?', 'How would you choose the stale time for a product price versus a list of countries?', 'Walk through an optimistic "add to cart". What happens if the server says the item is out of stock?', 'A user edits a post on one screen. How do the list view and the detail view both end up showing the new title?'] },
    code: {
      title: 'A tiny query cache with de-duplication, stale-while-revalidate and optimistic writes', src: `
// key -> { data, at (fetch time), promise (request in flight), writes (still being saved), subs (listeners) }
const cache = new Map();

function entryFor(key) {
  let e = cache.get(key);
  if (!e) { e = { at: -Infinity, writes: 0, subs: new Set() }; cache.set(key, e); }   // -Infinity: always stale
  return e;
}
const notify = e => e.subs.forEach(fn => fn());

function fetchOnce(key, fetcher) {
  const e = entryFor(key);
  if (!e.promise) {                       // de-duplicate: one request per key
    const p = fetcher()
      .then(data => {
        if (e.promise === p) { e.data = data; e.at = Date.now(); notify(e); }   // skip it if a write came first
        return data;
      })
      .finally(() => { if (e.promise === p) e.promise = undefined; });
    e.promise = p;
  }
  return e.promise;
}

// Return cached data now; refresh in the background if it is stale.
function read(key, fetcher, staleMs = 0) {
  const e = entryFor(key);
  if (!e.writes && Date.now() - e.at >= staleMs) fetchOnce(key, fetcher).catch(() => {});
  return e.data;                          // undefined until the first load is done
}

async function optimistic(key, update, write) {
  const e = entryFor(key);
  const snapshot = e.data;
  e.promise = undefined;                  // forget a refetch in flight: its answer would be too old
  e.writes++;
  e.data = update(snapshot);              // every subscriber sees it in this frame
  notify(e);
  try {
    await write();
  } catch (err) {
    e.data = snapshot;                    // roll back and let the UI show an error
    throw err;
  } finally {
    e.writes--;
    e.at = -Infinity;                     // invalidate: the next read refetches
    notify(e);
  }
}` }
  }));

  /* =====================================================================
     2. Real-time updates
     ===================================================================== */
  add(sim3d({
    id: 'web-realtime', track: 'web', title: 'Real-time updates: polling, SSE and WebSockets',
    tags: 'short polling long polling server sent events eventsource websocket reconnect backoff last-event-id push chat live',
    blurb: 'Get server events onto the screen with polling, long polling, server-sent events or a WebSocket, and survive a dropped connection.',
    viz: {
      kind: 'sim', height: 430, alt: 'A browser receiving events from a server with different real-time methods',
      intro: 'Short polling asks every few seconds whether anything happened. Switch methods and compare requests, delay and wasted empty answers. Then drop the connection.',
      legend: [['var(--red)', 'HTTP request from the browser, or a failure'], ['var(--slate)', 'HTTP response'], ['var(--gold)', 'Pushed event or socket frame']],
      mount(api) {
        const clk = Clock(), net = Net();
        const CL = { id: 'c', label: 'Browser', x: 0, y: 0, click: true }, SV = { id: 's', label: 'Server', x: 1, y: 0, click: true };
        const ONE = 650, HDR = 800, SSEB = 20, WSB = 6; // one-way trip (sim ms); overhead bytes per HTTP round trip, SSE event, WS frame
        const DIR = { short: 'a new request every few seconds, news or not', long: 'the server holds each request until there is news', sse: 'one long response: server to browser only', ws: 'one socket: frames go both ways' };
        let method = 'short', rate = 18, iv = 3000;
        let log = [], eid = 0, lastId = 0, recv = [];
        let cid = 0, conn = 'closed', outage = 0, held = null, tries = 0, retryAt = 0, pollAcc = 0, evAcc = 0, t0m = 0;
        let reqT = [], byT = [], empties = 0, delays = [], fails = 0;
        api.controls(S('m', 'Method', [['short', 'Short polling'], ['long', 'Long polling'], ['sse', 'Server-sent events'], ['ws', 'WebSocket']], 'short') +
          R('rate', 'Events / min', 6, 90, 6, 18) + R('iv', 'Poll interval', 1, 10, 1, 3, ' s') + B('drop', 'Drop connection') + B('send', 'Send a message', true), (k, v) => {
          if (k === 'm') {
            start(v);
            api.say({ short: 'Short polling: a plain GET on a timer. Simple and cache-friendly, but most answers are empty and an event waits up to a full interval.', long: 'Long polling: the server keeps the request open until it has an event, answers, and the browser asks again at once.', sse: 'Server-sent events: one GET whose response never ends. The server writes events into it as they happen. Data flows one way only.', ws: 'WebSocket: one HTTP request upgrades to a socket. After that, either side can send small frames at any time.' }[v]);
          }
          if (k === 'rate') rate = v;
          if (k === 'iv') { iv = v * 1000; if (method !== 'short') api.say('The poll interval only matters for short polling.'); }
          if (k === 'drop') drop();
          if (k === 'send') send();
        });
        const down = () => clk.t < outage;
        const http = () => { reqT.push(clk.t); byT.push([clk.t, HDR]); };
        const bytes = b => byT.push([clk.t, b]);
        const evLabel = evs => (evs.length ? (evs.length === 1 ? 'event ' + evs[0].id : evs.length + ' events') : 'empty');
        function arrive(e) {
          if (e.got) return;
          e.got = true; lastId = Math.max(lastId, e.id);
          keep(delays, clk.t - e.t0, 30);
          recv.unshift({ id: e.id, d: clk.t - e.t0, own: e.own });
          if (recv.length > 5) recv.pop();
        }
        function newEvent(own) {
          const e = { id: ++eid, t0: clk.t, got: false, own };
          log.push(e); if (log.length > 60) log.shift();
          if (method === 'long' && held) answerHeld(false);
          if ((method === 'sse' || method === 'ws') && conn === 'open') push(e);
        }
        function push(e) {
          const my = cid;
          bytes(method === 'ws' ? WSB : SSEB);
          net.send(SV, CL, { dur: ONE, cls: 'pk-g', label: '' + e.id, done: () => { if (my === cid) arrive(e); } });
        }
        const failPk = (label, then) => net.send(CL, SV, { dur: ONE, cls: 'pk-x', label, drop: .5, done: () => { fails++; if (then) then(); } });
        function retry(fn, backoff) {
          tries++;
          const d = backoff ? Math.min(16000, 1000 * 2 ** (tries - 1)) * (0.8 + Math.random() * 0.4) : 3000, my = cid;
          retryAt = clk.t + d;
          clk.after(d, () => { if (my === cid) { retryAt = 0; fn(); } });
        }
        function poll() {
          const my = cid, since = lastId;
          http();
          if (down()) { failPk('GET'); return; }
          net.send(CL, SV, { dur: ONE, cls: 'pk-r', label: 'GET', done: () => {
            if (my !== cid) return;
            if (down()) { fails++; return; }
            const evs = log.filter(e => e.id > since);
            if (!evs.length) empties++;
            net.send(SV, CL, { dur: ONE, cls: 'pk', label: evLabel(evs), done: () => { if (my === cid) evs.forEach(arrive); } });
          } });
        }
        function lp() {
          const my = cid, since = lastId;
          http();
          if (down()) { failPk('GET', () => { if (my === cid) retry(lp, true); }); return; }
          net.send(CL, SV, { dur: ONE, cls: 'pk-r', label: 'GET (wait)', done: () => {
            if (my !== cid) return;
            if (down()) { fails++; retry(lp, true); return; }
            held = { since, t: clk.t, my };
            if (log.some(e => e.id > since)) answerHeld(false);
          } });
        }
        function answerHeld(timeout) {
          const h = held; held = null;
          if (!h || h.my !== cid) return;
          const evs = timeout ? [] : log.filter(e => e.id > h.since);
          if (!evs.length) empties++;
          net.send(SV, CL, { dur: ONE, cls: 'pk', label: timeout ? 'timeout, empty' : evLabel(evs), done: () => {
            if (h.my !== cid) return;
            evs.forEach(arrive); tries = 0; lp();
          } });
        }
        function sse() {
          const my = ++cid, since = lastId;
          conn = 'connecting'; http();
          const lab = since ? 'GET, last id ' + since : 'GET /events';
          if (down()) { failPk(lab, () => { if (my === cid) { conn = 'closed'; retry(sse, false); } }); return; }
          net.send(CL, SV, { dur: ONE, cls: 'pk-r', label: lab, done: () => {
            if (my !== cid) return;
            if (down()) { fails++; conn = 'closed'; retry(sse, false); return; }
            conn = 'open'; tries = 0;
            net.send(SV, CL, { dur: ONE, cls: 'pk', label: '200 stream' });
            log.filter(e => e.id > since).forEach((e, i) => clk.after(150 + i * 140, () => { if (my === cid && conn === 'open') push(e); }));
          } });
        }
        function ws() {
          const my = ++cid;
          conn = 'connecting'; http();
          if (down()) { failPk('GET Upgrade', () => { if (my === cid) { conn = 'closed'; retry(ws, true); } }); return; }
          net.send(CL, SV, { dur: ONE, cls: 'pk-r', label: 'GET Upgrade', done: () => {
            if (my !== cid) return;
            if (down()) { fails++; conn = 'closed'; retry(ws, true); return; }
            net.send(SV, CL, { dur: ONE, cls: 'pk', label: '101', done: () => {
              if (my !== cid) return;
              conn = 'open'; tries = 0;
              const since = lastId;
              if (eid > since) {
                bytes(WSB);
                net.send(CL, SV, { dur: ONE, cls: 'pk-g', label: 'resume ' + since, done: () => { if (my === cid && conn === 'open') log.filter(e => e.id > since).forEach(push); } });
              }
            } });
          } });
        }
        function start(m) {
          method = m; cid++; conn = 'closed'; held = null; tries = 0; retryAt = 0; pollAcc = 0;
          log.forEach(e => (e.got = true)); lastId = eid; recv = [];
          reqT = []; byT = []; empties = 0; delays = []; fails = 0; t0m = clk.t;
          if (m === 'short') poll(); else if (m === 'long') lp(); else if (m === 'sse') sse(); else ws();
        }
        function drop() {
          outage = clk.t + 6000; cid++; held = null; tries = 0; retryAt = 0;
          if (method === 'sse') { conn = 'closed'; retry(sse, false); api.say('Connection lost for 6 s. EventSource reconnects by itself after the retry delay the server set (3 s here) and sends Last-Event-ID, so the server can replay what was missed.', true); }
          else if (method === 'ws') { conn = 'closed'; retry(ws, true); api.say('Connection lost for 6 s. A WebSocket does not reconnect by itself: app code retries with exponential backoff and jitter, then asks to resume from the last event it saw.', true); }
          else if (method === 'long') { retry(lp, true); api.say('Connection lost for 6 s. The held request fails; the client retries with backoff and asks for everything after the last event it saw.', true); }
          else api.say('Connection lost for 6 s. Polls fail until the network is back; the next good poll collects everything that was missed.', true);
        }
        function send() {
          if (method === 'ws') {
            if (conn !== 'open') { api.say('The socket is not open. The app has to queue the message and send it after reconnecting.', true); return; }
            bytes(WSB);
            const my = cid;
            net.send(CL, SV, { dur: ONE, cls: 'pk-g', label: 'msg', done: () => { if (my === cid && !down()) newEvent(true); } });
            api.say('Sent as a frame on the same socket: no new request and only a few bytes of framing. The server broadcasts it back as an event.');
            return;
          }
          http();
          if (down()) { failPk('POST msg'); api.say('The network is down, so the POST fails.', true); return; }
          net.send(CL, SV, { dur: ONE, cls: 'pk-r', label: 'POST msg', done: () => {
            if (down()) { fails++; return; }
            newEvent(true);
            net.send(SV, CL, { dur: ONE, cls: 'pk', label: '201' });
          } });
          api.say(method === 'sse' ? 'An event stream only carries data from server to browser, so sending needs a separate POST with its own headers.' : 'With polling, sending is a normal POST request.');
        }
        /* The network comes back early. The client does not know: it still waits for its own next try. */
        function reconnect() {
          outage = clk.t;
          const left = retryAt > clk.t ? f1((retryAt - clk.t) / 1000) : '';
          api.say(left ? `The network is back, but the browser does not know yet. Its next try is in ${left} s.` : method === 'short' ? 'The network is back. The next poll collects everything that was missed.' : 'The network is back. The browser is connecting again.');
        }
        function happen() {
          newEvent(false);
          api.say(`Event ${eid} happened on the server. ` + (method === 'short' ? 'The server cannot call the browser, so the event waits for the next poll.'
            : persist() ? 'The line is open, so it is on its way already.'
              : down() ? 'The line is down, so it waits in the log until the browser is back.'
                : method === 'long' ? 'It goes out with the answer to the waiting request, or with the next one.' : 'The line is not open yet, so it waits in the log.'));
        }
        start('short');
        const span = () => Math.min(60000, Math.max(5000, clk.t - t0m));
        const clientNode = () => {
          const left = retryAt > clk.t ? `retry in ${f1((retryAt - clk.t) / 1000)} s` : '';
          let sub;
          if (method === 'short') sub = down() ? 'offline' : `polls every ${iv / 1000} s`;
          else if (method === 'long') sub = left || (down() ? 'offline' : held ? 'waiting' : 'asking');
          else sub = left || (down() ? 'offline' : conn === 'open' ? 'connected' : 'connecting');
          return { ...CL, sub, cls: down() ? 'down' : '' };
        };
        const serverNode = () => ({ ...SV, sub: down() ? 'unreachable' : held ? 'holding request' : `${eid} events so far` });
        const persist = () => (method === 'sse' || method === 'ws') && conn === 'open' && !down();
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            evAcc += dt * rate / 60000;
            while (evAcc >= 1) { evAcc--; newEvent(false); }
            if (method === 'short') { pollAcc += dt; if (pollAcc >= iv) { pollAcc = 0; poll(); } }
            if (method === 'long' && held && clk.t - held.t > 15000) answerHeld(true);
            const cut = clk.t - 60000;
            reqT = reqT.filter(t => t > cut); byT = byT.filter(b => b[0] > cut);
          },
          hands: () => [
            { id: 'c', do: down() ? 'Restore the network' : 'Cut the connection' },
            { id: 's', do: 'Create an event' },
            { id: 'scr', do: 'Send a message' }
          ],
          click(id) {
            if (id === 'c') { if (down()) reconnect(); else drop(); }
            if (id === 's') happen();
            if (id === 'scr') send();
          },
          scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD), items = [], a = P3(CL), b = P3(SV), on = persist(), dashed = down() || !on;
            items.push({ t: 'link', k: 'conn-' + (dashed ? 'd' : 's'), from: 'n-c', to: 'n-s', ya: 0.06, yb: 0.06, c: down() ? 'red' : on ? 'slate' : 'line', dashed, w: on ? 3.6 : 2.2 });
            items.push(node3(clientNode(), P3, w), node3(serverNode(), P3, w));
            items.push({ t: 'text', k: 'dir', p: [(a[0] + b[0]) / 2, 0.02, a[2] + 0.95], text: DIR[method], size: 0.26, c: 'muted', flat: true });
            const pw = Math.min(W * 0.4, 5.2), z0 = a[2] + 1.45, pd = Math.min(2.8, DD / 2 - 0.35 - z0), zc = z0 + pd / 2;
            const lx = -W / 2 + 0.3 + pw / 2, rx = W / 2 - 0.3 - pw / 2;
            items.push({ t: 'block', k: 'scr', p: [lx, 0, zc], s: [pw, 0.1, pd], c: 'panel', noPop: true, pick: true, pid: 'scr' });
            items.push({ t: 'text', k: 'scr-h', p: [lx - pw / 2 + 0.2, 0.12, z0 + 0.25], text: 'On screen, newest first', size: 0.22, c: 'muted', flat: true, ax: 'left' });
            const rh = Math.min(0.5, (pd - 0.6) / 5);
            recv.forEach((r, i) => items.push({ t: 'block', k: 'rx-' + r.id, nofit: true, p: [lx, 0.1, z0 + 0.55 + rh / 2 + i * rh], s: [pw - 0.4, 0.08, rh * 0.82], c: i ? 'slate' : 'gold', onTop: true, label: `event ${r.id}${r.own ? ' (yours)' : ''}: ${f1(r.d / 1000)} s late`, fs: Math.min(0.2, rh * 0.5), glow: !i }));
            items.push({ t: 'block', k: 'log', p: [rx, 0, zc], s: [pw, 0.1, pd], c: 'panel', noPop: true });
            items.push({ t: 'text', k: 'log-h', p: [rx - pw / 2 + 0.2, 0.12, z0 + 0.25], text: 'Server event log (gold: not on screen yet)', size: 0.2, c: 'muted', flat: true, ax: 'left' });
            const cube = 0.42, gap = 0.12, cols = Math.max(3, Math.floor((pw - 0.3) / (cube + gap))), rows = Math.max(1, Math.floor((pd - 0.6) / (cube + gap)));
            log.slice(-cols * rows).forEach((e, i) => items.push({ t: 'block', k: 'ev-' + e.id, nofit: true, p: [rx - pw / 2 + 0.2 + cube / 2 + (i % cols) * (cube + gap), 0.1, z0 + 0.55 + cube / 2 + Math.floor(i / cols) * (cube + gap)], s: [cube, 0.3, cube], c: e.got ? 'slate' : 'gold', onTop: true, label: '' + e.id, fs: 0.17, glow: !e.got, plain: true }));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 116), P = mapper(W, H, w, 40, 40), a = P(CL), b = P(SV), on = persist();
            const style = down() ? 'stroke:var(--red);stroke-dasharray:7 6;stroke-width:2.5' : on ? 'stroke:var(--slate);stroke-width:4' : 'stroke-dasharray:5 5';
            let o = `<line class="edge" style="${style}" x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}"/>`;
            o += T((a.x + b.x) / 2, a.y + 46, DIR[method], 'mut');
            o += box(clientNode(), a, w) + box(serverNode(), b, w);
            const pw = Math.min(W * 0.44, 300), py = a.y + 70, ph = Math.max(120, Math.min(H - py - 14, 230)), lx = 10, rx = W - 10 - pw;
            o += `<g data-id="scr"><rect class="panel" x="${lx}" y="${f1(py)}" width="${f1(pw)}" height="${f1(ph)}" rx="10"/>` + T(lx + 12, py + 20, 'On screen, newest first', 'mut', 'start');
            const rh = Math.min(24, (ph - 32) / 5);
            recv.forEach((r, i) => {
              const y = py + 30 + i * rh;
              o += `<rect class="${i ? 'f-done' : 'f-act'}" x="${lx + 10}" y="${f1(y)}" width="${f1(pw - 20)}" height="${f1(rh - 4)}" rx="4"/>` +
                T(lx + 18, y + rh / 2 + 2, `event ${r.id}${r.own ? ' (yours)' : ''}`, 'on', 'start') + T(lx + pw - 18, y + rh / 2 + 2, `${f1(r.d / 1000)} s late`, 'on', 'end');
            });
            o += '</g>';
            o += `<rect class="panel" x="${f1(rx)}" y="${f1(py)}" width="${f1(pw)}" height="${f1(ph)}" rx="10"/>` + T(rx + 12, py + 20, 'Server event log', 'mut', 'start') + T(rx + pw - 12, py + 20, 'gold: not on screen yet', 'mut', 'end');
            const cs = 26, gp = 6, cols = Math.max(3, Math.floor((pw - 20) / (cs + gp))), rows = Math.max(1, Math.floor((ph - 36) / (cs + gp)));
            log.slice(-cols * rows).forEach((e, i) => {
              const x = rx + 10 + (i % cols) * (cs + gp), y = py + 30 + Math.floor(i / cols) * (cs + gp);
              o += `<rect class="${e.got ? 'f-done' : 'f-act'}" x="${x}" y="${f1(y)}" width="${cs}" height="${cs}" rx="4"/>` + T(x + cs / 2, y + cs / 2 + 4, e.id, 'on', 'middle', 'font-size:11px');
            });
            return o + net.draw(P);
          },
          stats() {
            const sp = span(), rpm = reqT.length * 60000 / sp, kb = byT.reduce((s, x) => s + x[1], 0) * 60000 / sp / 1000;
            const note = { short: 'Every poll pays for full HTTP headers, and most come back empty when events are rare.', long: 'Few empty answers, but each event still costs a full request and response.', sse: 'One request, then about 20 bytes of framing per event. Reconnect and replay are built into EventSource.', ws: 'One upgrade request, then 2 to 14 bytes of framing per frame, in both directions. Reconnect is up to you.' }[method];
            return `<div class="kpis">${kpi('Requests / min', Math.round(rpm), rpm > 20 ? 'bad' : '')}${kpi('Avg delay', delays.length ? f1(avg(delays) / 1000) + ' s' : '-', avg(delays) > 2500 ? 'bad' : '')}${kpi('Empty responses', empties, empties > 5 ? 'bad' : '')}${kpi('Header overhead', f1(kb) + ' KB/min')}${kpi('Failed attempts', fails, fails ? 'bad' : '')}${kpi('Connection', persist() ? 'open' : method === 'short' || method === 'long' ? 'per request' : 'closed')}</div>
              <p class="note">${note} Overhead assumes about 800 bytes of headers per HTTP round trip; real values range from a few hundred bytes to several kilobytes with cookies. Times are simulation time with a one-way trip of 0.65 s.</p>`;
          }
        };
      }
    },
    body: `<h2>Getting news from the server</h2>
      <p>HTTP was built for the browser to ask and the server to answer. Chat, live scores, notifications and dashboards need the opposite: the server knows something happened and the browser should find out quickly. There are four common ways to get there, and each trades simplicity against delay and cost.</p>
      <h3>Short polling</h3>
      <p>The browser sends a normal GET every few seconds: "anything new since event 41?" It works through every proxy, uses your existing API and caches, and is easy to scale with stateless servers. The cost is delay and waste. An event waits on average half the poll interval before anyone asks for it, and most responses are empty when events are rare. With a 3 s interval, one open tab makes 20 requests a minute, each carrying full headers. Choose it when updates are infrequent and a few seconds of delay is fine: a build status page, an order tracker.</p>
      <h3>Long polling</h3>
      <p>The browser sends a request and the server does not answer until it has something, or until a timeout (often 20 to 60 s) passes. Then the browser immediately asks again. Delay drops to roughly one network trip, and empty answers become rare. Each event still costs a full request and response, and the server must keep many requests open at once, which suits event-driven servers better than thread-per-request ones.</p>
      <h3>Server-sent events</h3>
      <p>The browser opens one GET with <code>new EventSource(url)</code> and the server answers with <code>Content-Type: text/event-stream</code>, then keeps writing lines such as <code>id: 42</code> and <code>data: {...}</code> as events happen. It is plain HTTP, so it passes through most infrastructure. Reconnection is built in: if the connection drops, the browser waits for the reconnection time (the server can set it with a <code>retry:</code> line, in milliseconds) and reconnects, sending the last ID it saw in a <code>Last-Event-ID</code> header so the server can replay what was missed. Any answer other than a 200 event stream (a 204, a 500, the wrong content type) ends the retries for good, so watch for <code>readyState === EventSource.CLOSED</code> and start again yourself. Two limits: data flows only from server to browser, and on HTTP/1.1 browsers allow only about six connections per domain, shared across all tabs, so a user with many tabs open can run out. Over HTTP/2 each stream shares one connection, and the limit becomes the negotiated number of streams, commonly 100. Send a comment line every 15 to 30 s so proxies do not close an idle stream.</p>
      <h3>WebSockets</h3>
      <p>A WebSocket starts as an HTTP request with an <code>Upgrade</code> header; the server answers <code>101 Switching Protocols</code> and the same TCP connection becomes a two-way channel of small frames with 2 to 14 bytes of overhead each. It is the right tool when the browser also sends often: chat typing indicators, multiplayer games, collaborative editing. You also take on more work. There is no automatic reconnect, no built-in replay, and some corporate proxies block upgrades. Your code must reconnect with <b>exponential backoff plus jitter</b> (1 s, 2 s, 4 s, capped at around 30 s, each randomised) so that a server restart is not followed by every client reconnecting in the same second. After reconnecting, the client sends the last event ID it saw and the server replays the gap. Add heartbeats (ping frames or app-level messages) to detect a dead connection, because a socket can look open long after the network has gone.</p>
      <h3>Choosing</h3>
      <ul><li>Updates every minute or less often: short polling, perhaps paused while the tab is hidden.</li><li>Server-to-browser feeds such as notifications, prices or progress: SSE first, because it is plain HTTP and reconnects by itself.</li><li>Frequent messages in both directions: WebSocket.</li><li>Need it to work everywhere: use long polling where WebSockets are blocked. Socket.IO starts with long polling and upgrades to a WebSocket when it can.</li></ul>
      <p>At scale, every open connection is held by some server. Put a pub/sub layer (Redis, Kafka, a managed service) behind the connection servers so an event reaches whichever server holds each user's connection, and make the load balancer support long-lived connections.</p>
      <p class="key">Pick by direction and frequency: polling for rare updates, SSE for a one-way stream, WebSockets for chatty two-way traffic. Whatever you pick, design the reconnect: backoff with jitter, and resume from the last event ID.</p>`,
    table: { title: 'The four methods compared', head: ['Method', 'Direction', 'Typical delay', 'Cost per event', 'Reconnect'], mono: false, rows: [['Short polling', 'browser asks', 'up to one interval', 'a full request, often empty', 'next poll'], ['Long polling', 'browser asks, server waits', 'about one trip', 'a full request and response', 'your code'], ['Server-sent events', 'server to browser', 'about one trip', 'a few bytes of framing', 'built in for lost connections, with Last-Event-ID'], ['WebSocket', 'both ways', 'about one trip', '2 to 14 bytes per frame', 'your code, with backoff']] },
    practice: { title: 'Questions to answer out loud', items: ['Design live score updates for a sports page with a million viewers. Which method and why?', 'A chat app reconnects after the laptop wakes from sleep. How does it fetch the messages it missed without duplicates?', 'Why add jitter to reconnect backoff? What happens without it after a server deploy?', 'Your users open many tabs and SSE stops working on HTTP/1.1. What is going on and how do you fix it?'] },
    code: {
      title: 'An event stream with built-in resume, and a WebSocket with backoff', src: `
// Server-sent events: the browser reconnects and sends Last-Event-ID by itself.
const stream = new EventSource('/events');
stream.addEventListener('message', e => render(JSON.parse(e.data)));
stream.addEventListener('error', () => showBanner('Reconnecting...'));

// WebSocket: reconnect, backoff, jitter and resume are your job.
function connect(url, onEvent) {
  let tries = 0;
  let lastId = 0;
  let socket;

  const open = () => {
    socket = new WebSocket(url);
    socket.onopen = () => {
      tries = 0;
      socket.send(JSON.stringify({ type: 'resume', after: lastId }));
    };
    socket.onmessage = msg => {
      const event = JSON.parse(msg.data);
      if (event.id <= lastId) return;          // replayed duplicate
      lastId = event.id;
      onEvent(event);
    };
    socket.onclose = () => {
      const base = Math.min(30000, 1000 * 2 ** tries++);
      const wait = base / 2 + Math.random() * base / 2;   // jitter
      setTimeout(open, wait);
    };
  };
  open();
  return { send: data => socket.send(JSON.stringify(data)) };
}` }
  }));

  /* =====================================================================
     3. Case study: search autocomplete
     ===================================================================== */
  add(sim3d({
    id: 'web-typeahead', track: 'web', title: 'Case study: search autocomplete',
    tags: 'typeahead autocomplete debounce abortcontroller race condition out of order cache combobox aria accessibility',
    blurb: 'Build a search box that suggests as you type: debounce keystrokes, cancel stale requests, cache prefixes, and keep the results in the right order.',
    viz: {
      kind: 'sim', height: 330, alt: 'A search box sending a request per keystroke to a search API with a result cache beside it',
      intro: 'Every keystroke sends a request and the server answers at different speeds. Watch the list show results for an older query. Then try debounce and the stale-response options.',
      legend: [['var(--red)', 'Search request, or an aborted one'], ['var(--slate)', 'Search results'], ['var(--gold)', 'Results served from the client cache']],
      mount(api) {
        const clk = Clock(), net = Net();
        const CA = { id: 'ca', label: 'Result cache', x: 0, y: 0, click: true }, IN = { id: 'in', label: 'Search box', x: .36, y: 0, click: true }, AP = { id: 'api', label: 'Search API', x: 1, y: 0, click: true };
        const WORDS = ['react', 'redux', 'react hooks', 'rust', 'react', 'redis'];
        const DICT = ['react', 'react hooks', 'react native', 'react query', 'react router', 'redux', 'redux toolkit', 'redis', 'regex', 'remix', 'rest api', 'reduce', 'rust', 'rust async', 'ruby', 'rollup',
          'angular', 'apollo', 'api design', 'astro', 'async await', 'babel', 'bun', 'big o', 'css', 'css grid', 'css flexbox', 'cache', 'cdn', 'cookies', 'debounce', 'deno', 'django', 'docker', 'eslint', 'expo', 'express',
          'fetch', 'figma', 'firebase', 'flutter', 'git', 'github', 'go', 'graphql', 'hash map', 'html', 'http', 'http caching', 'indexeddb', 'ios', 'java', 'javascript', 'jest', 'json', 'kafka', 'kotlin', 'kubernetes',
          'linux', 'load balancer', 'mongodb', 'mysql', 'next.js', 'node', 'npm', 'oauth', 'php', 'postgres', 'python', 'python list', 'queue', 'quicksort', 'sql', 'svelte', 'swift', 'swiftui', 'system design',
          'tailwind', 'tcp', 'typescript', 'typescript generics', 'udp', 'unit test', 'vite', 'vitest', 'vue', 'webassembly', 'webpack', 'websocket', 'xml', 'yaml', 'yarn', 'zod', 'zustand'];
        let deb = 0, mode = 'none', cacheOn = false, minLen = 1, jit = true;
        let q = '', wi = 0, ci = 0, wait = 700, phase = 'type';
        let mine = 0, slowNext = false; // mine: until when the reader is the one typing; slowNext: the next answer takes 3 s
        let timer = null, cache = new Map(), fl = [], seq = 0, latest = 0, shownSeq = 0, shown = null, working = 0;
        let keys = 0, sent = 0, wrong = 0, hits = 0, killed = 0, ttr = [];
        const reset = () => { keys = sent = wrong = hits = killed = 0; ttr = []; };
        api.controls(Txt('q', 'Type it yourself', '', 12) + R('deb', 'Debounce', 0, 600, 50, 0, ' ms') +
          S('mode', 'Stale responses', [['none', 'Show every response'], ['ignore', 'Ignore out-of-date ones'], ['abort', 'Abort old requests']], 'none') +
          C('cache', 'Cache results by query', false) + R('min', 'Minimum length', 1, 3, 1, 1) +
          S('lat', 'Server', [['jit', 'Jittery: 0.1 to 1.2 s'], ['steady', 'Steady: 0.35 s']], 'jit'), change);
        function change(k, v) {
          if (k === 'q') { typed(v); return; }
          if (k === 'deb') { deb = v; api.say(v ? `Debounce ${v} ms: a request goes out only after the user stops typing for ${v} ms. Fewer requests, but results start a little later.` : 'No debounce: every keystroke sends a request.'); }
          if (k === 'mode') { mode = v; api.say({ none: 'Every response is shown when it arrives, even if a newer one already arrived. That is the classic race bug.', ignore: 'Each request gets a number; a response is shown only if it belongs to the latest one. Correct, but the server still does the work.', abort: 'Each new request aborts the previous one with an AbortController. Correct results, and the browser stops waiting for old answers.' }[v]); }
          if (k === 'cache') { cacheOn = v; if (!v) cache = new Map(); api.say(v ? 'Results are stored by query text. Typing a prefix you typed before shows results instantly with no request.' : 'Cache off.'); }
          if (k === 'min') { minLen = v; api.say(v > 1 ? `Nothing is sent until the box has ${v} characters. One-letter queries match too much to be useful and are the most expensive.` : 'Minimum length 1: even a single letter sends a request.'); }
          if (k === 'lat') jit = v === 'jit';
          reset();
        }
        /* The reader types: every change of the box is a keystroke, and Enter searches without waiting. */
        function typed(v) {
          const box = String(api.get('q') ?? '');
          if (v === 'enter' && (box !== 'enter' || q === 'enter')) { // the Enter key, not the word
            mine = q ? clk.t + 8000 : 0;
            if (timer) { const t = timer; timer = null; fire(t.q, t.t0); api.say('Enter: the search goes out at once, without waiting for the pause.'); }
            return;
          }
          const s = (typeof v === 'string' ? v : box).toLowerCase().trimStart().slice(0, 24);
          if (s === q) { if (s) mine = clk.t + 8000; return; }
          if (s && mine <= clk.t) api.say('Your turn: every key you press goes through the same search box.');
          q = s; key();
          if (s) mine = clk.t + 8000; else release(1500);
        }
        /* Back to the automatic typing, starting with the next word. */
        function release(ms) { mine = 0; ci = 0; phase = 'gap'; wait = ms; }
        function clearBox() { q = ''; api.set('q', ''); key(); release(1500); }
        const search = s => { const r = DICT.filter(d => d.startsWith(s)).slice(0, 4); return r.length ? r : ['no matches']; };
        function abortAll() {
          fl.forEach(r => {
            if (r.dead) return;
            r.dead = true; killed++;
            const p = r.pk;
            if (p && net.ps.includes(p)) { p.cls = 'pk-x'; p.label = 'abort'; p.done = null; p.drop = Math.min(1, p.t / p.dur + 0.12); }
          });
          fl = [];
        }
        function land(kq, items, s, t0) {
          if (mode === 'ignore' && s !== latest) { killed++; return; }
          const bad = s < shownSeq || q.length < minLen;
          shownSeq = Math.max(shownSeq, s);
          shown = { q: kq, items, bad };
          if (bad) {
            wrong++;
            api.say(q.length < minLen ? `Results for "${kq}" arrived after the box was cleared, so an old list pops up under an empty box.` : `Results for "${kq}" arrived late and replaced newer ones. The box says "${q}" but the list is for "${kq}".`, true);
          } else if (kq === q) keep(ttr, clk.t - t0);
        }
        function fire(kq, t0) {
          const s = latest = ++seq;
          if (cacheOn && cache.has(kq)) {
            hits++;
            if (mode === 'abort') abortAll();
            land(kq, cache.get(kq), s, t0);
            net.send(CA, IN, { dur: 240, cls: 'pk-g', label: 'cached' });
            return;
          }
          if (mode === 'abort') abortAll();
          sent++;
          const r = { q: kq, dead: false, pk: null };
          fl.push(r);
          r.pk = net.send(IN, AP, { dur: 380, cls: 'pk-r', label: kq, done: () => {
            working++;
            const late = slowNext; slowNext = false;
            clk.after(late ? 3000 : jit ? 100 + Math.random() * 1100 : 350, () => {
              working--;
              if (r.dead) return; // the connection was reset; the server's work is wasted
              r.pk = net.send(AP, IN, { dur: 380, cls: 'pk', label: kq, done: () => {
                fl = fl.filter(x => x !== r);
                if (r.dead) return;
                const items = search(kq);
                if (cacheOn) cache.set(kq, items);
                land(kq, items, s, t0);
              } });
            });
          } });
        }
        function key() {
          keys++; timer = null;
          const kq = q, t0 = clk.t;
          if (kq.length < minLen) { shown = null; latest = ++seq; if (mode === 'abort') abortAll(); return; }
          if (deb > 0) timer = { q: kq, t0, start: clk.t, at: clk.t + deb, dur: deb };
          else fire(kq, t0);
        }
        const inNode = () => ({ ...IN, sub: `"${q}|"`, cls: shown && shown.bad ? 'hot' : '' });
        const caNode = () => ({ ...CA, sub: cacheOn ? `${cache.size} queries` : 'off', cls: cacheOn ? '' : 'soft' });
        const apNode = () => ({ ...AP, sub: slowNext ? 'next answer: slow' : working ? `${working} working` : 'idle', cls: slowNext ? 'hot' : '' });
        const header = () => (shown ? (shown.bad ? `Results for "${shown.q}", box says "${q}"` : `Results for "${shown.q}"`) : q && q.length < minLen ? `Type ${minLen} letters to search` : 'Type to search');
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            if (timer && clk.t >= timer.at) { const t = timer; timer = null; fire(t.q, t.t0); }
            if (mine) {
              if (clk.t > mine) { clearBox(); api.say('No typing for 8 seconds, so the automatic typing continues.'); }
              return;
            }
            wait -= dt;
            if (wait <= 0) {
              const word = WORDS[wi % WORDS.length];
              if (phase === 'type') {
                q = word.slice(0, ++ci); key();
                if (ci >= word.length) { phase = 'read'; wait = 2600; } else wait = 160 + Math.random() * 160;
              } else if (phase === 'read') { q = ''; ci = 0; key(); phase = 'gap'; wait = 1000; }
              else { wi++; phase = 'type'; wait = 0; }
            }
          },
          hands: () => [
            { id: 'in', do: q ? 'Clear the search box' : 'Type the next word' },
            { id: 'api', do: slowNext ? 'Do not slow it down' : 'Slow down the next answer' },
            { id: 'ca', do: cacheOn ? 'Turn the cache off' : 'Turn the cache on' }
          ],
          click(id) {
            if (id === 'in') {
              if (q) { clearBox(); api.say(fl.length && mode === 'none' ? 'The box is empty, but an answer is still on its way. Watch what it does to the list.' : 'The box is empty, and so is the list.'); }
              else { phase = 'gap'; wait = 0; api.say('The next word is typed now.'); }
            }
            if (id === 'api') {
              slowNext = !slowNext;
              api.say(slowNext ? 'The next request the server gets will take 3 s to answer. Newer answers can overtake it.' : 'The server answers at its normal speed again.', slowNext);
            }
            if (id === 'ca') { api.set('cache', !cacheOn); change('cache', !cacheOn); }
          },
          scene(W, DD) {
            const w = nw3(W), P3 = map3(W, DD), items = [edge3(CA, IN, cacheOn ? '' : 'dash'), edge3(IN, AP)];
            items.push(node3(caNode(), P3, w), node3(inNode(), P3, w), node3(apNode(), P3, w));
            const a = P3(IN);
            if (timer) items.push(bar3('deb', a, w, (clk.t - timer.start) / timer.dur, 'gold'));
            const pw = Math.max(w + 1.4, 4.2), pd = 2.7, z0 = a[2] + 0.575 + 0.45, zc = z0 + pd / 2, x0 = a[0] - pw / 2;
            const bad = !!(shown && shown.bad);
            if (bad) items.push({ t: 'tile', k: 'dd-warn', nofit: true, p: [a[0], 0.004, zc], s: [pw + 0.24, pd + 0.24], c: 'red', o: 0.45 });
            items.push({ t: 'block', k: 'dd', p: [a[0], 0, zc], s: [pw, 0.1, pd], c: 'panel', noPop: true });
            items.push({ t: 'text', k: 'dd-h', p: [x0 + 0.22, 0.12, z0 + 0.3], text: header(), size: 0.22, c: bad ? 'red' : 'muted', flat: true, ax: 'left', mw: pw - 0.3 });
            (shown ? shown.items : []).forEach((s, i) => items.push({ t: 'text', k: 'dd-' + i, nofit: true, p: [x0 + 0.3, 0.12, z0 + 0.78 + i * 0.46], text: s, size: 0.27, c: bad ? 'red' : 'ink', flat: true, ax: 'left' }));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD)),
          draw(W, H) {
            const w = nodeW(W, 116), P = mapper(W, H, w, 40, 40), a = P(IN);
            let o = line(P(CA), a, cacheOn ? '' : 'dash') + line(a, P(AP));
            o += box(caNode(), P(CA), w) + box(inNode(), a, w) + box(apNode(), P(AP), w);
            if (timer) o += bar2(a.x - w / 2 + 8, a.y + 31, w - 16, (clk.t - timer.start) / timer.dur, 'f-act');
            const pw = Math.min(Math.max(w + 90, 220), W - 20), px = Math.max(10, Math.min(W - 10 - pw, a.x - pw / 2)), py = a.y + 44, ph = 36 + 4 * 24;
            const bad = !!(shown && shown.bad);
            o += `<rect class="panel" x="${f1(px)}" y="${f1(py)}" width="${f1(pw)}" height="${ph}" rx="8"${bad ? ' style="stroke:var(--red);stroke-width:2.5"' : ''}/>`;
            o += T(px + 12, py + 21, header(), 'mut', 'start', bad ? 'fill:var(--red);font-weight:600' : '');
            (shown ? shown.items : []).forEach((s, i) => (o += T(px + 16, py + 48 + i * 24, s, '', 'start', bad ? 'fill:var(--red)' : '')));
            return o + net.draw(P);
          },
          stats() {
            const saved = Math.max(0, keys - sent);
            return `<div class="kpis">${kpi('Requests sent', sent)}${kpi('Requests saved', saved, saved ? 'good' : '')}${kpi('Wrong results shown', wrong, wrong ? 'bad' : '')}${kpi('Avg time to results', ttr.length ? ms(avg(ttr)) : '-')}${kpi('Cache hits', hits)}${kpi(mode === 'ignore' ? 'Ignored responses' : 'Aborted requests', killed)}</div>
              <p class="note">Keystrokes so far: ${keys}. "Saved" counts keystrokes that did not cause a request (debounce, minimum length, cache). Time to results runs from the keystroke to the matching list, so debounce adds to it.</p>`;
          }
        };
      }
    },
    body: `<h2>A small box with a lot of design in it</h2>
      <p>Autocomplete looks simple: listen to the input, call an API, show a list. Done naively, it floods the server, shows results for the wrong query, and is unusable from a keyboard or screen reader. It is a favourite frontend interview question because it touches performance, correctness, caching and accessibility in one component.</p>
      <h3>Send fewer requests</h3>
      <ul><li><b>Debounce</b>: wait until the user pauses for 150 to 300 ms before sending. Someone typing "react hooks" makes 11 keystrokes; with a 250 ms debounce that is usually two or three requests. The cost is that results appear that much later, so do not go much above 300 ms.</li><li><b>Throttle</b> instead of debounce if you want results to keep updating during long, fast typing: at most one request every N ms.</li><li><b>Minimum length</b>: one-letter queries match almost everything and are the most expensive to answer. Starting at two or three characters saves requests and server work.</li><li><b>Cache by query</b>: keep a small map from query text to results in memory. Backspacing from "react" to "rea" or typing a word again then costs nothing. Bound the map (an LRU of a few hundred entries) and give entries a short lifetime.</li></ul>
      <h3>Show the right results</h3>
      <p>Responses do not come back in the order requests were sent. If "re" takes 900 ms and "react" takes 200 ms, the "react" results show first and then the "re" results overwrite them. The box says one thing and the list says another. Turn every option off in the simulation and you will see it happen. Two fixes:</p>
      <ol><li><b>Ignore out-of-date responses.</b> Give each request an increasing number and only render a response whose number is the latest. Simple and framework-neutral, but the old requests still use bandwidth and server time.</li><li><b>Abort them.</b> Create an <code>AbortController</code> per request, pass its <code>signal</code> to <code>fetch</code>, and call <code>abort()</code> on the previous controller when a new request starts. The old <code>fetch</code> promise rejects with an error named <code>AbortError</code>, which you catch and ignore. A controller cannot be reused once aborted, so create a fresh one each time. <code>AbortSignal.timeout(ms)</code> adds a time limit.</li></ol>
      <p>Aborting does not always stop the server's work, since the request may already be running there. It does stop the browser from waiting, parsing and rendering a stale answer, and with HTTP/2 the stream is reset so the response body is not transferred. Clear the list when the box is emptied, and make sure a late response cannot bring it back.</p>
      <h3>Accessibility</h3>
      <p>Follow the ARIA combobox pattern. The input gets <code>role="combobox"</code>, <code>aria-expanded</code> (true when the list is visible), <code>aria-controls</code> pointing at the list, and <code>aria-autocomplete="list"</code>. The list is <code>role="listbox"</code> and each suggestion is <code>role="option"</code>. Keyboard focus stays in the input: Down and Up arrows move a highlight through the options, and the input's <code>aria-activedescendant</code> names the highlighted option so screen readers announce it. Enter accepts, Escape closes the list. Announce the result count through a polite live region ("5 suggestions"), and never steal focus or replace the text while the user is typing.</p>
      <h3>The rest of the design</h3>
      <p>On the server side, prefix search is usually served from a trie or a search engine with edge n-grams, with popular prefixes cached at the CDN for a minute or two. On the client, highlight the matched part of each suggestion, keep the previous results visible while new ones load instead of flashing an empty list, and show recent searches when the box is focused but empty. In an interview, state the latency budget: suggestions should appear within about 100 to 200 ms of the user pausing.</p>
      <p class="key">Debounce or throttle to cut requests, abort or ignore stale responses so the list always matches the box, cache prefixes, and build it as an ARIA combobox so it works from the keyboard.</p>`,
    table: { title: 'Techniques and what they buy', head: ['Technique', 'Saves', 'Fixes wrong results', 'Cost'], mono: false, rows: [['Debounce 200 to 300 ms', 'most keystroke requests', 'mostly, not fully', 'results start later'], ['Minimum length 2 to 3', 'the costliest queries', 'no', 'nothing for one letter'], ['Ignore out-of-date responses', 'rendering only', 'yes', 'server still works'], ['AbortController', 'waiting and parsing', 'yes', 'a little code'], ['Client cache by query', 'repeat requests', 'no', 'memory, staleness']] },
    practice: { title: 'Questions to answer out loud', items: ['Design the search suggestions box for an online store. Walk from keystroke to rendered list.', 'Why can debounce alone still show results for the wrong query? What else do you need?', 'How would a screen reader user know suggestions appeared, and how do they pick one with the keyboard?', 'Suggestions are slow for users far from your servers. What would you cache, where, and for how long?'] },
    code: {
      title: 'Debounced, cancellable, cached suggestions', src: `
const cache = new Map();        // query -> suggestions
let controller = null;          // the request in flight
let timer;

function onInput(query, render) {
  clearTimeout(timer);
  controller?.abort();                  // the text changed, so an answer still on its way is out of date
  const q = query.trim().toLowerCase();
  if (q.length < 2) { render([]); return; }         // minimum length
  timer = setTimeout(() => load(q, render), 250);   // debounce
}

async function load(q, render) {
  const hit = cache.get(q);
  if (hit) { render(hit); return; }

  controller = new AbortController();
  try {
    const res = await fetch('/api/suggest?q=' + encodeURIComponent(q), { signal: controller.signal });
    const items = await res.json();
    cache.set(q, items);
    render(items);                      // only the latest request gets here
  } catch (err) {
    if (err.name !== 'AbortError') throw err;
  }
}

// Markup: <input role="combobox" aria-expanded="true" aria-controls="sugg"
//   aria-autocomplete="list" aria-activedescendant="sugg-2">
// <ul id="sugg" role="listbox"><li id="sugg-2" role="option" aria-selected="true">` }
  }));
})();
