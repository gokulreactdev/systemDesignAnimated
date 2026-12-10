import { App } from '../registry.js';
import { Clock, Net, nodeW, mapper, T, box, line, kpi, meter, spark, zipf, nw3, map3, node3, edge3, sim3d } from './simkit.js';
/* Mobile app system design, part 1: app architecture, offline-first sync, flaky networks. */
(() => {
  'use strict';
  const { add, esc, ctl } = App;
  const { S, B, C } = ctl;

  /* ---------- helpers shared by the three simulations ---------- */
  const f1 = x => (+x).toFixed(1);
  /* Links that carry a packet right now, in either direction. */
  const hotOf = net => { const s = new Set(); for (const p of net.ps) { s.add(p.a.id + '>' + p.b.id); s.add(p.b.id + '>' + p.a.id); } return s; };
  const isHot = (h, a, b) => h.has(a.id + '>' + b.id);
  /* A node drawn as a card with custom contents (phones, the sync server). No nested <g>. */
  function card(n, c, w, h, inner, rx = 12) {
    return `<g class="nd ${n.cls || ''}" data-id="${n.id}"${n.click ? ' data-click="1"' : ''}><rect x="${f1(c.x - w / 2)}" y="${f1(c.y - h / 2)}" width="${f1(w)}" height="${f1(h)}" rx="${rx}"/>${inner}</g>`;
  }
  const bar = (x, y, w, h, col, op = 1) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" rx="2" style="fill:${col};stroke:none;opacity:${op}"/>`;
  const SM = 'font-size:11px';
  /* A phone lying on the 3D floor: body, screen, lines of text or bars on the screen, caption in front. */
  function phone3(n, P3, o) {
    const p = P3(n), pw = o.land ? o.L : o.S, pd = o.land ? o.S : o.L, sw = pw - 0.18, sd = pd - 0.34;
    const items = [
      { t: 'block', k: 'n-' + n.id, p, s: [pw, 0.22, pd], c: o.dead ? 'dim' : 'node', pick: !!n.click, pid: n.id },
      { t: 'block', k: 'scr-' + n.id, p: [p[0], 0.22, p[2]], s: [sw, 0.03, sd], c: o.dead ? 'dim' : 'win', plain: true, noPop: true },
      { t: 'text', k: 'cap-' + n.id, p: [p[0], 0.02, p[2] + pd / 2 + 0.32], text: o.caption || n.label, size: 0.27, c: o.dead ? 'red' : 'ink', flat: true }
    ];
    const n0 = (o.lines || []).length, step = o.step || sd / Math.max(4, n0 + 0.6), x0 = p[0] - sw / 2 + 0.12, z0 = p[2] - sd / 2 + step * 0.65;
    (o.lines || []).forEach((L, i) => {
      if (!L) return;
      const z = z0 + i * step;
      if (L.bar) items.push({ t: 'block', k: `lb-${n.id}-${i}`, nofit: true, p: [x0 + (sw - 0.24) / 2, 0.25, z], s: [sw - 0.24, 0.025, step * 0.5], c: L.c || 'slate', plain: true, noPop: true });
      else items.push({ t: 'text', k: `lt-${n.id}-${i}`, nofit: true, p: [L.center ? p[0] : x0, 0.27, z], text: L.text, size: L.size || Math.min(0.2, step * 0.62), c: L.c || 'ink', flat: true, ax: L.center ? 'center' : 'left' });
    });
    return { items, p, pw, pd, sw, sd, step, z0 };
  }

  /* =====================================================================
     1. Mobile app architecture
     ===================================================================== */
  add(sim3d({
    id: 'mob-architecture', track: 'mob', title: 'Mobile app architecture: layers and data flow', tags: 'mvvm viewmodel repository unidirectional data flow single source of truth process death saved state configuration change compose swiftui observable',
    blurb: 'Send events up and state down through UI, ViewModel, repository, database and API, then rotate the screen or kill the process.',
    viz: {
      kind: 'sim', height: 440, alt: 'A phone screen, ViewModel, repository, local database, server API and saved state, with events and state flowing between them',
      intro: 'The screen opened: it shows the list from the local database at once, then the repository refreshes it from the server. Rotate the screen, or kill the app process.',
      legend: [['var(--red)', 'Event or request going out'], ['var(--slate)', 'State or data coming back'], ['var(--gold)', 'Write to the database or saved state']],
      mount(api) {
        const clk = Clock(), net = Net();
        const UI = { id: 'ui', label: 'Screen', x: 0, y: .34, click: true }, VM = { id: 'vm', label: 'ViewModel', x: .37, y: .34 }, RP = { id: 'rp', label: 'Repository', x: .7, y: .34 };
        const DB = { id: 'db', label: 'Local DB', x: 1, y: 0 }, AP = { id: 'ap', label: 'Server API', x: 1, y: .8 }, SS = { id: 'ss', label: 'Saved state', x: .37, y: 1 };
        const E = [[UI, VM], [VM, RP], [RP, DB], [RP, AP], [VM, SS]];
        const Q0 = 'red shoes';
        let online = true, holder = 'vm', saveQ = true, auto = true;
        let ep = 0, alive = true, killing = false, land = false, rebuilding = false, vmDown = false, fetching = false;
        let serverVer = 3, dbVer = 2, vmData = null, vmQuery = Q0, uiData = null, uiQuery = Q0, savedQuery = Q0;
        let calls = 0, reads = 0, lost = 0, tServer = 0, tAuto = 0, last = null;

        api.controls(B('rot', 'Rotate screen', true) + B('kill', 'Kill app process') + B('ref', 'Tap refresh') + C('net', 'Network on', true) +
          S('hold', 'Screen state lives in', [['vm', 'a ViewModel'], ['screen', 'the screen object']], 'vm') + C('save', 'Save query in saved state', true) + C('auto', 'Auto refresh', true), (k, v) => {
          if (k === 'rot') rotate();
          if (k === 'kill') kill();
          if (k === 'ref') refresh(true);
          if (k === 'net') { online = v; api.say(v ? 'Back online. The next refresh reaches the server again.' : 'Network off. Reads still work: the screen only ever reads from the local database.', !v); }
          if (k === 'hold') { holder = v; api.say(v === 'vm' ? 'State lives in a ViewModel, which outlives the screen during a rotation.' : 'Anti-pattern: the screen object owns its state, so anything that destroys the screen destroys the state too.', v !== 'vm'); }
          if (k === 'save') { saveQ = v; api.say(v ? 'The search text is copied into saved state, which the OS keeps even if it kills the process.' : 'No saved state: the search text only lives in memory.', !v); }
          if (k === 'auto') auto = v;
        });

        const hop = (a, b, cls, label, fn, o = {}) => { const e = ep; net.send(a, b, { dur: o.dur || 520, cls, label, drop: o.drop, done: () => { if (e === ep && fn) fn(); } }); };
        /* The database query is observable: every change to the table flows up as new state. */
        function emit() {
          reads++;
          const v = dbVer;
          hop(DB, RP, 'pk', 'rows v' + v, () => hop(RP, VM, 'pk', 'v' + v, () => { if (!vmDown) { vmData = v; render(); } }));
        }
        function render() {
          if (rebuilding || vmDown || !alive) return;
          const v = vmData, q = vmQuery;
          hop(VM, UI, 'pk', 'state', () => { if (!rebuilding) { uiData = v; uiQuery = q; } });
        }
        function fetchNet() {
          if (fetching) return;
          if (!online) {
            hop(RP, AP, 'pk-x', 'offline', null, { drop: .45 });
            api.say(`No network, so the fetch fails at once. The screen keeps showing what the database has (v${dbVer}). Offline is a normal state, not an error screen.`, true);
            return;
          }
          fetching = true; calls++;
          hop(RP, AP, 'pk-r', 'GET /items', () => {
            const v = serverVer;
            hop(AP, RP, 'pk', 'v' + v, () => hop(RP, DB, 'pk-g', 'save v' + v, () => { fetching = false; const changed = v !== dbVer; dbVer = v; if (changed) emit(); }));
          });
        }
        function refresh(user) {
          if (!alive || killing || rebuilding) return;
          const go = () => hop(VM, RP, 'pk-r', 'refresh', fetchNet);
          if (user) { hop(UI, VM, 'pk-r', 'tap', go); api.say('Events go up: the tap becomes an event for the ViewModel, which asks the repository. The repository saves the answer in the database, and new state comes back down.'); }
          else go();
        }
        function load(withNet) {
          hop(UI, VM, 'pk-r', 'open', () => hop(VM, RP, 'pk-r', 'load', () => { hop(RP, DB, 'pk-r', 'read', emit); if (withNet) fetchNet(); }));
        }
        function restoreQuery() {
          vmQuery = '';
          if (saveQ) { hop(SS, VM, 'pk-g', 'query', () => { vmQuery = savedQuery; render(); }); return; }
          lost++;
          const e = ep;
          clk.after(5000, () => { if (e === ep && alive && vmQuery === '') { vmQuery = Q0; render(); } }); // the user types it again
        }
        function rotate() {
          if (!alive || killing || rebuilding) return;
          land = !land; rebuilding = true; uiData = null; uiQuery = null;
          const keep = holder === 'vm';
          if (!keep) { vmDown = true; vmData = null; vmQuery = null; fetching = false; }
          api.say(keep ? 'Rotation on Android destroys and rebuilds the screen. The ViewModel outlives it, so the new screen gets the current state straight from memory: no database read, no network call.'
            : 'Rotation destroys the screen object, and the state it owned goes with it. The new screen has to load everything again.', !keep);
          const e = ep;
          clk.after(800, () => {
            if (e !== ep) return;
            rebuilding = false;
            if (keep) { last = ['Rotation', [['Search text', 'kept in memory', 1], ['Result list', 'kept, no reload', 1], ['Extra network calls', 'none', 1]]]; render(); return; }
            vmDown = false;
            restoreQuery();
            last = ['Rotation', [['Search text', saveQ ? 'restored from saved state' : 'lost', saveQ], ['Result list', 'lost: read DB again', 0], ['Extra network calls', online ? 'one refetch' : 'tried, offline', 0]]];
            load(true);
          });
        }
        function kill() {
          if (!alive || killing) return;
          killing = true;
          api.say('The user switches to another app. The app writes its small UI state out, then the OS needs memory and ends the process.', true);
          const doKill = () => {
            alive = false; ep++; net.ps.length = 0; fetching = false; rebuilding = false; vmDown = false;
            vmData = null; vmQuery = null; uiData = null; uiQuery = null;
            api.say('Process killed. Everything in memory is gone: screen, ViewModel and repository. Only the database and the saved state, which the OS holds, survive.', true);
            clk.after(2400, restore);
          };
          if (saveQ) { const e = ep; net.send(VM, SS, { dur: 520, cls: 'pk-g', label: 'save query', done: () => { if (e === ep) { savedQuery = vmQuery || ''; doKill(); } } }); }
          else clk.after(500, doKill);
        }
        function restore() {
          alive = true; killing = false;
          api.say('The user comes back. The OS starts a fresh process and rebuilds the screen. The new ViewModel is empty: it restores the query from saved state, reads the list from the database, then refreshes from the network.');
          restoreQuery(); load(true);
          last = ['Process death', [['Search text', saveQ ? 'restored from saved state' : 'lost', saveQ], ['Result list', 'reloaded from local DB', 1], ['ViewModel', 'recreated empty', 0]]];
        }
        load(true);

        const labels = () => {
          const down = !alive || vmDown;
          UI.cls = alive ? '' : 'down';
          VM.cls = down ? 'down' : ''; VM.sub = down ? 'destroyed' : holder === 'vm' ? 'outlives screen' : 'tied to screen';
          RP.cls = alive ? '' : 'down'; RP.sub = alive ? (fetching ? 'fetching' : 'data layer') : 'destroyed';
          DB.cls = 'prim'; DB.sub = 'owns data: v' + dbVer;
          AP.cls = online ? '' : 'down'; AP.sub = online ? 'has v' + serverVer : 'unreachable';
          SS.cls = saveQ ? '' : 'soft'; SS.sub = saveQ ? (savedQuery ? 'query: ' + savedQuery : 'kept by the OS') : 'not used';
        };
        const screenText = () => !alive ? 'killed' : rebuilding ? 'rebuilding' : uiQuery == null ? '...' : uiQuery || '(empty)';
        const edgeCls = (h, a, b) => isHot(h, a, b) ? 'hot' : (b === AP && !online) ? 'cut' : (b === SS && !saveQ) ? 'dash' : '';
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            tServer += dt; if (tServer > 6000) { tServer = 0; serverVer++; }
            if (auto) { tAuto += dt; if (tAuto > 7000) { tAuto = 0; if (alive && !killing && !rebuilding && !fetching) refresh(false); } }
          },
          click(id) { if (id === 'ui') rotate(); },
          scene(W, DD) {
            labels();
            const w = nw3(W), P3 = map3(W, DD, { t: 0.15 }), h = hotOf(net), items = [];
            const ph = phone3(UI, P3, {
              S: 1.3, L: 2.1, land, dead: !alive, caption: 'Screen (UI)',
              lines: [{ text: screenText(), c: alive && uiQuery ? 'ink' : 'muted', center: true }, uiData != null && { bar: true }, uiData != null && { bar: true }, uiData != null && { bar: true }, { text: uiData != null ? 'list v' + uiData : '', c: 'muted', center: true }]
            });
            const u = ph.p, r = P3(RP), x0 = u[0] - 1.28, x1 = r[0] + w / 2 + 0.3, z0 = u[2] - 1.3, z1 = u[2] + 1.62;
            items.push({ t: 'tile', k: 'proc', p: [(x0 + x1) / 2, 0.004, (z0 + z1) / 2], s: [x1 - x0, z1 - z0], c: alive ? 'slate' : 'red', o: 0.1 });
            items.push({ t: 'text', k: 'proc-l', p: [(x0 + x1) / 2, 0.02, z0 - 0.25], text: alive ? 'App process (memory)' : 'App process: killed', size: 0.26, c: alive ? 'muted' : 'red', flat: true });
            E.forEach(([a, b]) => items.push(edge3(a, b, edgeCls(h, a, b))));
            items.push(...ph.items);
            [VM, RP, DB, AP, SS].forEach(n => items.push(node3(n, P3, w)));
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { t: 0.15 })),
          draw(W, H) {
            labels();
            const w = nodeW(W, 112), P = mapper(W, H, w, 44, 34), h = hotOf(net);
            const u = P(UI), r = P(RP), x0 = Math.max(3, u.x - 64), x1 = r.x + w / 2 + 14, y0 = u.y - 84, y1 = u.y + 84;
            let o = `<rect class="panel" x="${f1(x0)}" y="${f1(y0)}" width="${f1(x1 - x0)}" height="${f1(y1 - y0)}" rx="14"${alive ? '' : ' style="stroke:var(--red);stroke-dasharray:6 5"'}/>` +
              T((x0 + x1) / 2 - 30, y0 - 8, alive ? 'App process (memory)' : 'App process: killed', alive ? 'mut' : 'ptr');
            E.forEach(([a, b]) => (o += line(P(a), P(b), edgeCls(h, a, b))));
            const pw = land ? 112 : 76, phh = land ? 76 : 112, y = u.y - phh / 2, top = y + 26, step = (phh - 46) / 3;
            let inner = T(u.x, y + 17, screenText(), 'ns', 'middle', SM);
            for (let i = 0; i < 3; i++) inner += bar(u.x - pw / 2 + 9, top + i * step, pw - 18, step * 0.55, uiData != null ? 'var(--slate)' : 'var(--panel)');
            inner += T(u.x, y + phh - 8, uiData != null ? 'list v' + uiData : '', 'ns', 'middle', SM) + T(u.x, y + phh + 17, 'Screen (UI)', 'nl halo');
            o += card(UI, u, pw, phh, inner, 12);
            [VM, RP, DB, AP, SS].forEach(n => (o += box(n, P(n), w)));
            return o + net.draw(P);
          },
          stats() {
            const fresh = uiData != null && uiData >= serverVer;
            return `<div class="kpis">${kpi('Network calls', calls)}${kpi('DB reads', reads)}${kpi('Screen shows', uiData == null ? 'nothing' : 'v' + uiData, fresh ? 'good' : '')}${kpi('State lost', lost, lost ? 'bad' : '')}</div>
              <h3>${last ? esc(last[0]) + ': what happened' : 'Rotate the screen or kill the process'}</h3>
              ${last ? `<ol class="hops">${last[1].map(([a, b, ok]) => `<li><span>${esc(a)}</span><b style="color:var(${ok ? '--slate' : '--red'})">${esc(b)}</b></li>`).join('')}</ol>` : ''}
              <p class="note">The server has v${serverVer} and the local database has v${dbVer}. ${online ? 'New items appear on the server every few seconds.' : 'Offline: the app keeps working from the database.'} On iOS a rotation does not rebuild the screen, but the process can still be ended in the background.</p>`;
          }
        };
      }
    },
    body: `<h2>The operating system owns your app's lifetime</h2>
      <p>On a server you decide when a process starts and stops. On a phone you don't. The OS rebuilds screens when the configuration changes, ends background processes to free memory, and the network comes and goes as the user walks around. Mobile architecture is mostly a plan for where each piece of state lives, so that none of these events lose anything the user cares about.</p>
      <h3>The layers</h3>
      <ul><li><b>UI layer.</b> Composables or Views on Android, SwiftUI views or UIKit view controllers on iOS. It draws the current state and turns taps into events. It holds no business logic.</li>
      <li><b>State holder.</b> On Android this is usually a <code>ViewModel</code> that exposes one immutable <code>UiState</code> as a <code>StateFlow</code>. On iOS it is typically a class marked with the <code>@Observable</code> macro (or an older <code>ObservableObject</code>) that the view owns with <code>@State</code>. It turns events into calls on the data layer and data into screen state.</li>
      <li><b>Domain layer (optional).</b> Use cases that hold logic shared by several screens, such as "get the feed with blocked users removed". Add it when the logic is reused, not by default.</li>
      <li><b>Data layer.</b> One repository per kind of data (items, users, payments). A repository combines data sources, usually a local database and a network API, and hides which one an answer came from.</li></ul>
      <h3>Unidirectional data flow</h3>
      <p>Events go up, state comes down. The screen never edits data directly: it calls <code>onRefresh()</code> or <code>onQueryChanged("red shoes")</code>, the state holder updates its state, and the screen redraws from that state. Because there is exactly one path for changes, you can log every event, reproduce a bug by replaying events, and test the state holder without a device. Jetpack Compose and SwiftUI are both built around this idea: the UI is a function of state.</p>
      <h3>A single source of truth</h3>
      <p>Each piece of data has one owner, and only the owner changes it. For app data in an offline-capable app, the owner is the local database (Room or SQLDelight on Android; SwiftData, Core Data or SQLite on iOS). The network never feeds the screen directly. The repository writes the server's answer into the database, and the database's observable query pushes the change up to the screen. That's why the simulation shows the list instantly from disk and then updates it a moment later, and why it keeps working when you switch the network off.</p>
      <h3>Three lifetimes to design for</h3>
      <ol><li><b>Configuration change (Android).</b> Rotation, dark mode, a language change, resizing a window or unfolding a foldable destroy and recreate the Activity by default. A ViewModel survives this, so no data is reloaded. iOS does not recreate the screen on rotation; it just lays the views out again.</li>
      <li><b>Process death in the background (both platforms).</b> When the user leaves and the system needs memory, it ends the process. Everything in memory is gone, ViewModel included. Users expect to come back to the same place, so save small UI state that the OS keeps for you: <code>SavedStateHandle</code> or <code>rememberSaveable</code> on Android, <code>@SceneStorage</code> or state restoration with <code>NSUserActivity</code> on iOS. Store IDs and short strings only: Android recommends keeping saved state under about 50 KB, because it travels through a 1 MB system buffer.</li>
      <li><b>The user closes the app on purpose.</b> Swiping it away clears saved state as well. Only the database, files and the server remain, which is what the user expects.</li></ol>
      <h3>What interviewers look for</h3>
      <p>Draw the layers with arrows for events and state. For each piece of state, say where it lives and what lifetime it needs. Explain what the user sees with no network, how you test the ViewModel with a fake repository, and how dependency injection (Hilt or Koin on Android, plain initializer injection on iOS) wires it together. A single huge Activity or view controller that fetches, caches and draws is the classic red flag.</p>
      <p class="key">Match each piece of state to the lifetime it needs: memory for the current screen session, saved state for small UI details that must survive process death, and the local database for anything the user would be upset to lose.</p>`,
    table: { title: 'Where state lives', head: ['Place', 'Survives rotation (Android)', 'Survives process death', 'Good for'], mono: false, rows: [
      ['Inside the screen (remember, view properties)', 'no', 'no', 'animations, focus'],
      ['ViewModel or observable model', 'yes', 'no', 'loaded screen data'],
      ['Saved state (SavedStateHandle, rememberSaveable, @SceneStorage)', 'yes', 'yes', 'IDs, query text, selected tab'],
      ['Local database or files', 'yes', 'yes', 'app data, drafts, outbox'],
      ['Server', 'yes', 'yes', 'shared truth across devices']] },
    practice: { title: 'Questions to answer out loud', items: [
      'Design the architecture for a news feed screen that must open instantly and work offline. Where does each piece of state live?',
      'A user types a long message, switches to another app, and comes back to an empty text box. What went wrong, and how do you fix it on Android and on iOS?',
      'Why should the repository write network results into the database instead of handing them straight to the UI?',
      'How would you unit test a ViewModel without a device, a database or a network?'] },
    code: {
      title: 'Saved screen state and an offline-first repository', lang: 'kotlin', src: `
class SearchViewModel(
    private val repo: ItemRepository,
    private val saved: SavedStateHandle
) : ViewModel() {
    // Small UI state: kept by the OS, so it survives process death
    val query: StateFlow<String> = saved.getStateFlow("query", "")

    // App data: always read from the database, the single source of truth
    val items: StateFlow<List<Item>> = query
        .flatMapLatest { q -> repo.observe(q) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    fun onQueryChanged(q: String) { saved["query"] = q }     // event goes up

    fun onRefresh() {
        viewModelScope.launch { runCatching { repo.refresh(query.value) } }
    }
}

class ItemRepository(private val dao: ItemDao, private val api: ItemApi) {
    fun observe(q: String): Flow<List<Item>> = dao.search(q)  // emits on every change

    suspend fun refresh(q: String) {
        val fresh = api.search(q)      // throws when offline; the UI keeps the DB data
        dao.upsertAll(fresh)           // the DB emits, and new state flows down
    }
}` }
  }));

  /* =====================================================================
     2. Offline-first apps and sync
     ===================================================================== */
  add(sim3d({
    id: 'mob-offline', track: 'mob', title: 'Offline-first apps and sync', tags: 'offline first sync outbox queue conflict resolution last write wins merge crdt local database workmanager',
    blurb: 'Write locally first, queue changes in an outbox, sync two phones through a server, and resolve conflicting edits.',
    viz: {
      kind: 'sim', height: 440, alt: 'Two phones with local to-do lists and outboxes syncing through a server',
      intro: 'Both phones edit a shared list. Each edit is saved locally at once and queued in an outbox. Take Phone A offline, keep editing, then bring it back. Try "Both edit Milk" under each policy.',
      legend: [['var(--red)', 'Changes pushed up, or a pull request'], ['var(--slate)', 'Server acknowledges'], ['var(--gold)', 'Changes synced down, and pending items']],
      mount(api) {
        const clk = Clock(), net = Net();
        const NAMES = ['Milk', 'Bread', 'Eggs'];
        const SV = { id: 'sv', label: 'Sync server', x: .5, y: .4 };
        const dev = (id, x) => ({ id, label: 'Phone ' + id.toUpperCase(), x, y: .4, click: true, off: false, items: NAMES.map(t => ({ title: t, done: false, rev: 0 })), outbox: [], sending: false, pulling: false, needPull: false, n: 0, next: 1200 + Math.random() * 1800 });
        const A = dev('a', 0), Bd = dev('b', 1), DV = [A, Bd];
        const srv = { rev: 0, items: NAMES.map(t => ({ title: t, done: false, rev: 0, t: 0, ft: { title: 0, done: 0 }, by: '' })), seen: new Set(), hit: [-9e9, -9e9, -9e9] };
        const PN = { lww: 'last write wins', server: 'server wins', merge: 'merge per field' };
        let policy = 'lww', auto = true, conflicts = 0, lostEdits = 0, divStart = null, lastConv = null, cid = 0, hist = [], ht = 0;

        api.controls(C('aoff', 'Phone A offline', false) + C('boff', 'Phone B offline', false) +
          S('pol', 'Conflict policy', [['lww', 'Last write wins'], ['server', 'Server wins'], ['merge', 'Merge per field']], 'lww') +
          B('ea', 'Edit on A') + B('eb', 'Edit on B') + B('both', 'Both edit Milk', true) + C('auto', 'Automatic edits', true), (k, v) => {
          if (k === 'aoff') setOff(A, v);
          if (k === 'boff') setOff(Bd, v);
          if (k === 'pol') { policy = v; api.say({ lww: 'Last write wins: the edit with the later timestamp replaces the whole item. Simple, but the other edit is silently dropped.', server: 'Server wins: an edit based on an old version is rejected, and the phone takes the server copy. Nothing is overwritten, but the late edit is lost.', merge: 'Merge per field: each field keeps its own timestamp, so a title edit and a tick on the same item both survive.' }[v]); }
          if (k === 'ea') edit(A);
          if (k === 'eb') edit(Bd);
          if (k === 'both') { edit(A, 0, 'title'); edit(Bd, 0, 'done'); api.say(`Phone A renames Milk while Phone B ticks it. Both edits start from the same version: a conflict. Policy: ${PN[policy]}.`); }
          if (k === 'auto') auto = v;
        });

        function setOff(d, v) {
          d.off = v;
          api.set(d.id + 'off', v);
          if (v) api.say(`${d.label} is offline. Edits still save to its local database at once and wait in its outbox.`, true);
          else { d.needPull = true; api.say(`${d.label} is back online. It pushes its outbox, then pulls what changed while it was away.`); }
        }
        function edit(d, i = Math.floor(Math.random() * 3), f = Math.random() < .5 ? 'title' : 'done') {
          const it = d.items[i];
          if (f === 'title') { d.n++; it.title = NAMES[i] + ' ' + d.id.toUpperCase() + d.n; } else it.done = !it.done;
          d.outbox.push({ cid: ++cid, i, f, v: it[f], snap: { title: it.title, done: it.done }, t: clk.t, base: it.rev, by: d.id });
        }
        const other = d => (d === A ? Bd : A);
        /* Server side: apply one change under the chosen policy. Change ids make a resend harmless. */
        function receive(c) {
          if (srv.seen.has(c.cid)) return;
          srv.seen.add(c.cid);
          const r = srv.items[c.i], clash = r.rev > c.base && r.by !== c.by;
          if (clash) { conflicts++; srv.hit[c.i] = clk.t; }
          let ok = true;
          if (policy === 'lww') {
            if (c.t >= r.t) { const o = c.f === 'title' ? 'done' : 'title'; if (clash && r[o] !== c.snap[o]) lostEdits++; r.title = c.snap.title; r.done = c.snap.done; }
            else ok = false;
          } else if (policy === 'server') { if (clash) ok = false; else r[c.f] = c.v; }
          else if (c.t >= r.ft[c.f]) { r[c.f] = c.v; r.ft[c.f] = c.t; }
          else ok = false;
          if (!ok) { lostEdits++; return; }
          r.t = Math.max(r.t, c.t); r.rev = ++srv.rev; r.by = c.by;
        }
        /* Phone side: take the server copy, then replay edits still waiting in the outbox on top. */
        function adopt(d, i) {
          const r = srv.items[i], it = d.items[i];
          it.title = r.title; it.done = r.done; it.rev = r.rev;
          d.outbox.forEach(c => { if (c.i === i) it[c.f] = c.v; });
        }
        function push(d) {
          const batch = d.outbox.slice(0, 20);
          d.sending = true;
          net.send(d, SV, { dur: 650, cls: 'pk-r', label: batch.length + (batch.length > 1 ? ' changes' : ' change'), done: () => {
            const touched = new Set();
            batch.forEach(c => { receive(c); touched.add(c.i); });
            const lostAck = d.off;
            net.send(SV, d, { dur: 650, cls: lostAck ? 'pk-x' : 'pk', label: 'ack', drop: lostAck ? .5 : undefined, done: () => {
              d.sending = false;
              if (lostAck || d.off) return; // the ack never arrived: the outbox resends, the server skips change ids it has seen
              d.outbox = d.outbox.filter(c => !batch.includes(c));
              touched.forEach(i => adopt(d, i));
            } });
            fanout(other(d), touched);
          } });
        }
        function fanout(o, set) {
          if (!set.size) return;
          if (o.off) { o.needPull = true; return; }
          const ids = [...set];
          net.send(SV, o, { dur: 650, cls: 'pk-g', label: 'sync', done: () => { if (o.off) { o.needPull = true; return; } ids.forEach(i => adopt(o, i)); } });
        }
        function pull(d) {
          d.needPull = false; d.pulling = true;
          net.send(d, SV, { dur: 650, cls: 'pk-r', label: 'pull', done: () => net.send(SV, d, { dur: 650, cls: 'pk-g', label: 'changes', done: () => {
            d.pulling = false;
            if (d.off) { d.needPull = true; return; }
            [0, 1, 2].forEach(i => adopt(d, i));
          } }) });
        }
        const diverge = () => [0, 1, 2].filter(i => A.items[i].title !== Bd.items[i].title || A.items[i].done !== Bd.items[i].done).length;
        const pend = (d, i) => d.outbox.some(c => c.i === i);
        const rowText = it => (it.done ? '[x] ' : '[ ] ') + it.title;
        const devSub = d => (d.off ? 'offline' : 'online') + (d.outbox.length ? `, ${d.outbox.length} queued` : '');

        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            DV.forEach(d => {
              if (auto) { d.next -= dt; if (d.next <= 0) { d.next = 2600 + Math.random() * 2600; edit(d); } }
              if (!d.off && !d.sending && d.outbox.length) push(d);
              if (!d.off && d.needPull && !d.pulling) pull(d);
            });
            const dv = diverge();
            if (dv && divStart == null) divStart = clk.t;
            if (!dv && divStart != null) { lastConv = clk.t - divStart; divStart = null; }
            ht += dt;
            if (ht > 500) { ht = 0; hist.push(A.outbox.length + Bd.outbox.length); if (hist.length > 80) hist.shift(); }
          },
          click(id) { const d = DV.find(x => x.id === id); if (d) setOff(d, !d.off); },
          scene(W, DD) {
            const P3 = map3(W, DD, { l: 0.15, r: 0.15, t: 0.1 }), h = hotOf(net), items = [];
            DV.forEach(d => items.push(edge3(d, SV, isHot(h, d, SV) ? 'hot' : d.off ? 'cut' : '')));
            const S0 = Math.min(1.95, W * 0.15);
            DV.forEach(d => {
              const ph = phone3(d, P3, { S: S0, L: 2.3, caption: d.label, step: 0.4, lines: [{ text: devSub(d), c: d.off ? 'red' : 'muted', size: 0.17 }, ...d.items.map((it, i) => ({ text: rowText(it), c: pend(d, i) ? 'gold' : 'ink', size: 0.19 }))] });
              items.push(...ph.items);
              const z = ph.p[2] + ph.pd / 2 + 1.0, n = Math.min(d.outbox.length, 7);
              items.push({ t: 'tile', k: 'obx-' + d.id, p: [ph.p[0], 0.004, z], s: [ph.pw, 0.4], c: 'gold', o: 0.12 });
              for (let k = 0; k < n; k++) items.push({ t: 'block', k: `ob-${d.id}-${k}`, nofit: true, p: [ph.p[0] - ph.pw / 2 + 0.2 + k * 0.26, 0, z], s: [0.2, 0.22, 0.2], c: 'gold', glow: true, plain: true });
              items.push({ t: 'text', k: 'obt-' + d.id, nofit: true, p: [ph.p[0], 0.02, z + 0.4], text: d.outbox.length ? `outbox: ${d.outbox.length}` : 'outbox empty', size: 0.2, c: d.outbox.length ? 'gold' : 'muted', flat: true });
            });
            const p = P3(SV), sw = Math.min(2.3, W * 0.18), sd = 1.9;
            items.push({ t: 'block', k: 'n-sv', p, s: [sw, 0.4, sd], c: 'node' });
            items.push({ t: 'text', k: 'sv-h', nofit: true, p: [p[0], 0.42, p[2] - sd / 2 + 0.3], text: `rev ${srv.rev}, ${PN[policy]}`, size: 0.16, c: 'muted', flat: true });
            srv.items.forEach((it, i) => {
              const flash = clk.t - srv.hit[i] < 1600;
              if (flash) items.push({ t: 'block', k: 'svh-' + i, nofit: true, p: [p[0], 0.4, p[2] - sd / 2 + 0.72 + i * 0.38], s: [sw - 0.2, 0.02, 0.3], c: 'red', o: 0.35, plain: true, noPop: true });
              items.push({ t: 'text', k: 'svr-' + i, nofit: true, p: [p[0] - sw / 2 + 0.15, 0.43, p[2] - sd / 2 + 0.72 + i * 0.38], text: rowText(it), size: 0.18, c: flash ? 'red' : 'ink', flat: true, ax: 'left' });
            });
            items.push({ t: 'text', k: 'sv-cap', p: [p[0], 0.02, p[2] + sd / 2 + 0.32], text: 'Sync server', size: 0.27, c: 'ink', flat: true });
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { l: 0.15, r: 0.15, t: 0.1 })),
          draw(W, H) {
            const cw = Math.max(124, Math.min(170, W * 0.25)), ch = 140, sw = Math.max(128, Math.min(180, W * 0.26)), P = mapper(W, H, cw, 44, 34), h = hotOf(net);
            let o = '';
            DV.forEach(d => (o += line(P(d), P(SV), isHot(h, d, SV) ? 'hot' : d.off ? 'cut' : '')));
            const rows = (c, w, list, flash, pendF) => list.map((it, i) => {
              const y = c.y - ch / 2 + 62 + i * 26, hot = flash && flash(i);
              return (hot ? bar(c.x - w / 2 + 6, y - 14, w - 12, 20, 'var(--red)', 0.2) : '') + T(c.x - w / 2 + 12, y, rowText(it), '', 'start', `font-size:12px;${pendF && pendF(i) ? 'fill:var(--gold);font-weight:600' : ''}`);
            }).join('');
            DV.forEach(d => {
              const c = P(d);
              d.cls = d.off ? 'down' : '';
              o += card(d, c, cw, ch, T(c.x, c.y - ch / 2 + 20, d.label, 'nl') + T(c.x, c.y - ch / 2 + 37, devSub(d), 'ns', 'middle', SM) + rows(c, cw, d.items, null, i => pend(d, i)));
              const y0 = c.y + ch / 2 + 12, n = Math.min(d.outbox.length, Math.floor((cw - 16) / 13));
              for (let k = 0; k < n; k++) o += `<rect class="f-act" x="${f1(c.x - cw / 2 + 8 + k * 13)}" y="${f1(y0)}" width="10" height="14" rx="2"/>`;
              o += T(c.x, y0 + 34, d.outbox.length ? `outbox: ${d.outbox.length} pending` : 'outbox empty', d.outbox.length ? 'pl' : 'mut');
            });
            const c = P(SV);
            o += card(SV, c, sw, ch, T(c.x, c.y - ch / 2 + 20, 'Sync server', 'nl') + T(c.x, c.y - ch / 2 + 37, `rev ${srv.rev}, ${PN[policy]}`, 'ns', 'middle', SM) + rows(c, sw, srv.items, i => clk.t - srv.hit[i] < 1600, null));
            return o + net.draw(P);
          },
          stats() {
            const dv = diverge(), pendN = A.outbox.length + Bd.outbox.length;
            const conv = divStart != null ? `apart ${((clk.t - divStart) / 1000).toFixed(1)} s` : lastConv == null ? 'in sync' : (lastConv / 1000).toFixed(1) + ' s';
            return `<div class="kpis">${kpi('Pending changes', `${A.outbox.length} + ${Bd.outbox.length}`, pendN > 4 ? 'bad' : '')}${kpi('Conflicts', conflicts)}${kpi('Edits lost', lostEdits, lostEdits ? 'bad' : '')}${kpi('Items that differ', `${dv} of 3`, dv ? 'bad' : 'good')}${kpi('Time to converge', conv)}</div>
              <h3>Outbox size, last 40 s</h3>${spark(hist, 6)}
              <p class="note">Gold rows are local edits not yet confirmed by the server. "Edits lost" counts edits that the policy threw away or overwrote. Click a phone to toggle its network.</p>`;
          }
        };
      }
    },
    body: `<h2>Local first, network later</h2>
      <p>An offline-first app reads from and writes to a database on the device. The network is used to keep that database in step with the server, in the background. Every tap feels instant because it never waits for a round trip, and the app keeps working in a tunnel, on a plane or on a congested festival network. The cost is that you now run a small distributed system: two phones and a server can each hold a different version of the same item.</p>
      <h3>The write path: an outbox</h3>
      <ol><li>In one local transaction, update the row and append a change record to an <b>outbox</b> table. If the app crashes, both happened or neither did.</li>
      <li>The UI observes the database, so it shows the edit at once, marked as pending if you like.</li>
      <li>A sync job drains the outbox in batches whenever there is a network. On Android this is WorkManager with a "network connected" constraint and backoff. On iOS you sync when the app becomes active and schedule background refresh with <code>BGTaskScheduler</code>, knowing the system decides when it runs.</li>
      <li>The server applies the changes and returns the new revisions. Only then does the app delete those outbox entries.</li></ol>
      <p>Give every change a unique ID. If the server applied a batch but the acknowledgement was lost, the phone sends the batch again, and the server must recognise and skip what it already has.</p>
      <h3>The read path: pull with a cursor</h3>
      <p>The phone asks "what changed since cursor 1842?" and the server answers with changed records and a new cursor. Use revision numbers assigned by the server, not phone clocks. A silent push notification or an open socket can tell the app to pull now instead of polling. Deletes need <b>tombstones</b>, a record that says "item 7 was deleted", or another device will bring the item back on its next sync.</p>
      <h3>Conflicts</h3>
      <p>Two edits conflict when both started from the same version of an item. You pick a rule per type of data:</p>
      <ul><li><b>Last write wins.</b> The later timestamp replaces the whole record. It is simple and it always converges, but it silently drops the other edit, and phone clocks can be minutes off. Prefer server order or hybrid logical clocks over raw device time.</li>
      <li><b>Server wins.</b> Reject changes based on an old revision. The phone takes the server copy, and you may tell the user their edit did not apply.</li>
      <li><b>Merge per field.</b> Keep a version per field, so a renamed title and a ticked checkbox both survive. Two edits to the same field still need a rule.</li>
      <li><b>Ask the user.</b> Right for documents and notes, where losing a paragraph is unacceptable. Keep both versions and show them.</li>
      <li><b>CRDTs</b> (conflict-free replicated data types) are counters, sets, maps and text sequences designed so that replicas merge in any order to the same result. Libraries such as Automerge and Yjs power collaborative editors. The price is extra metadata and harder schema changes.</li></ul>
      <h3>Not everything should be offline</h3>
      <p>A bank transfer or a seat booking must be confirmed by the server, so make those online-only and say so in the UI. Likes, drafts, notes, to-do items and read receipts are ideal for queued writes. Managed options such as Firestore, Realm or Couchbase Lite handle the queue and sync for you, at the cost of a fixed conflict model.</p>
      <p class="key">In an interview, walk through one edit end to end: local transaction, outbox, sync job, server apply with a change ID, acknowledgement, other devices pulling. Then pick a conflict rule for each type of data and say what the user sees when an edit loses.</p>`,
    table: { title: 'Conflict policies', head: ['Policy', 'What survives', 'What can be lost', 'Good for'], mono: false, rows: [
      ['Last write wins', 'the latest whole record', 'the other edit, silently', 'settings, profile fields'],
      ['Server wins', 'the first edit to arrive', 'late offline edits', 'inventory, bookings'],
      ['Merge per field', 'edits to different fields', 'one of two edits to the same field', 'to-do items, contacts'],
      ['Ask the user', 'both versions', 'nothing, but costs a decision', 'notes, documents'],
      ['CRDT', 'every edit, merged', 'nothing, but more metadata', 'shared lists, collaborative text']] },
    practice: { title: 'Questions to answer out loud', items: [
      'Design offline support for a notes app used on a phone and a tablet. How do you sync, and how do you resolve conflicts?',
      'The server applied a batch of changes but the acknowledgement was lost. What stops the resend from applying them twice?',
      'Why are phone timestamps risky for last write wins, and what can you use instead?',
      'How do you sync deletes so an item deleted on one device does not come back from another?'] },
    code: {
      title: 'An outbox and a sync loop', lang: 'swift', src: `
struct Change: Codable {
    let id: UUID              // lets the server skip a change it already applied
    let itemID: String
    let field: String
    let value: String
    let baseRevision: Int     // the server version this edit started from
    let editedAt: Date
}

actor SyncEngine {
    private let db: LocalStore    // SQLite, Core Data or SwiftData behind a protocol
    private let api: SyncAPI

    init(db: LocalStore, api: SyncAPI) { self.db = db; self.api = api }

    // 1. Save locally and queue the change in one transaction
    func edit(itemID: String, field: String, value: String) async throws {
        try await db.transaction { tx in
            let item = try tx.update(itemID, field: field, value: value)
            try tx.enqueue(Change(id: UUID(), itemID: itemID, field: field, value: value,
                                  baseRevision: item.revision, editedAt: Date()))
        }
    }

    // 2. When online: push the outbox, then pull what changed elsewhere
    func sync() async throws {
        let pending = try await db.outbox(limit: 100)
        if !pending.isEmpty {
            let result = try await api.push(pending)        // server resolves conflicts
            try await db.apply(result.records, removing: pending.map { $0.id })
        }
        let page = try await api.pull(since: try await db.cursor())
        try await db.apply(page.records, cursor: page.nextCursor)  // replays pending edits on top
    }
}` }
  }));

  /* =====================================================================
     3. Networking on flaky mobile networks
     ===================================================================== */
  add(sim3d({
    id: 'mob-network', track: 'mob', title: 'Networking on flaky mobile networks', tags: 'timeout retry exponential backoff jitter idempotency key batching radio battery image cache lru mobile network',
    blurb: 'Pick a network, then watch timeouts, retries with backoff and jitter, idempotency keys, batching and an image cache at work.',
    viz: {
      kind: 'sim', height: 460, alt: 'A phone sending payments, analytics and image requests through a mobile network, with memory and disk caches',
      intro: 'The app takes a payment every few seconds, scrolls a feed of images and logs analytics. Switch to Slow 3G or Flapping, then turn off retries, jitter or idempotency keys to see what breaks.',
      legend: [['var(--red)', 'Request going out'], ['var(--slate)', 'Response coming back'], ['var(--gold)', 'Batched analytics'], ['var(--red)', 'Outlined: lost, timed out or no signal']],
      mount(api) {
        const clk = Clock(), net = Net();
        const AP = { id: 'app', label: 'App', x: 0, y: .22 }, NW = { id: 'nw', label: 'Mobile network', x: .48, y: .22 }, SRV = { id: 'srv', label: 'API server', x: 1, y: 0 };
        const CDN = { id: 'cdn', label: 'Image CDN', x: 1, y: .62 }, MEM = { id: 'mem', label: 'Memory cache', x: 0, y: 1 }, DSK = { id: 'dsk', label: 'Disk cache', x: .48, y: 1 };
        const E = [[AP, NW], [NW, SRV], [NW, CDN], [AP, MEM], [MEM, DSK], [DSK, NW]];
        const QUAL = {
          wifi: { name: 'Wi-Fi', hop: 300, loss: .02, slow: .02, tail: 300 },
          lte: { name: '4G', hop: 420, loss: .05, slow: .05, tail: 3500 },
          g3: { name: 'Slow 3G', hop: 850, loss: .12, slow: .2, tail: 4500 },
          flap: { name: 'Flapping', hop: 420, loss: .06, slow: .05, tail: 3500 }
        };
        const KB = { hdr: 0.8, evt: 0.2, pay: 1.5, img: 120 };
        let q = 'lte', retries = true, jitter = true, idem = true, batching = true, cacheOn = true;
        let rid = 0, payN = 0, payOk = 0, imgOk = 0, fails = 0, charges = 0, dup = 0, prevented = 0, retryN = 0, wakes = 0, used = 0;
        let radioUntil = -1, rs = [], rt = 0, memHits = 0, diskHits = 0, netImgs = 0, imgLoads = 0;
        let evQ = 0, evOldest = 0, tPay = 2500, tScroll = 3500, tEvt = 2000, wasOn = true, payState = 'ready';
        const mem = [], disk = new Set(), keys = new Set(), charged = new Set(), slots = [], pickImg = zipf(12, 1.1);
        let crowdQ = [], crowdHist = [], cb = 0;

        api.controls(S('q', 'Network', [['wifi', 'Wi-Fi'], ['lte', '4G'], ['g3', 'Slow 3G'], ['flap', 'Flapping (drops out)']], 'lte') +
          C('retry', 'Retries with backoff', true) + C('jit', 'Jitter', true) + C('idem', 'Idempotency keys', true) + C('batch', 'Batch analytics', true) + C('cache', 'Image cache', true) + B('pay', 'Pay now', true), (k, v) => {
          if (k === 'q') { q = v; crowdHist = []; api.say({ wifi: 'Wi-Fi: short round trips, little loss, and a radio that sleeps almost at once.', lte: '4G: fine most of the time, but every transfer keeps the radio at high power for seconds afterwards.', g3: 'Slow 3G: long round trips, more loss, and slow server replies that hit the timeout. Retries start to matter.', flap: 'Flapping: the signal drops out for about 3 seconds in every 7, like a train going through tunnels.' }[v], v === 'g3' || v === 'flap'); }
          if (k === 'retry') { retries = v; api.say(v ? 'Retries on: a failed request waits, then tries again, up to 5 more times.' : 'Retries off: every timeout or lost packet is shown to the user as a failure.', !v); }
          if (k === 'jit') { jitter = v; api.say(v ? 'Jitter on: each wait is a random time up to the backoff limit, so phones spread out their retries.' : 'Jitter off: every phone waits exactly 0.5, 1, 2, 4 s. After an outage they all retry at the same instant. Choose Flapping to see the spike.', !v); }
          if (k === 'idem') { idem = v; api.say(v ? 'Idempotency keys on: each payment carries one key, reused on every retry, so the server charges it once.' : 'Keys off: if a reply is lost or late, the retry looks like a new payment and the customer is charged twice.', !v); }
          if (k === 'batch') { batching = v; api.say(v ? 'Batching on: analytics wait and ride along with the next request, or go every 15 s. The radio gets to sleep.' : 'Batching off: every analytics event wakes the radio on its own. Watch the radio meter.', !v); }
          if (k === 'cache') { cacheOn = v; if (!v) { mem.length = 0; disk.clear(); } api.say(v ? 'Image cache on: memory first, then disk, then the network.' : 'Cache off: every image comes over the network again, even one you saw a second ago.', !v); }
          if (k === 'pay') pay();
        });

        const Q = () => QUAL[q];
        const onlineAt = t => q !== 'flap' || (t % 7000) < 4200;
        const online = () => onlineAt(clk.t);
        const timeoutMs = () => 4 * Q().hop + 900;
        function wake(ms) {
          if (clk.t >= radioUntil) wakes++;
          radioUntil = Math.max(radioUntil, clk.t + ms + Q().tail);
        }
        function pay() {
          const r = { kind: 'pay', id: ++rid, pid: ++payN, key: 'k' + payN, att: 0, done: false, from: AP, dst: SRV, label: 'pay ' + payN };
          payState = `${payN} sending`; attempt(r);
        }
        function sendEvents(n) {
          attempt({ kind: 'evt', id: ++rid, n, att: 0, done: false, from: AP, dst: SRV, label: n > 1 ? 'events x' + n : 'event' });
        }
        /* One try of a request: up to the network, on to the server or CDN, and back. Packets can be lost either way. */
        function attempt(r) {
          if (!online()) { // the app knows there is no network: wait for it instead of burning an attempt
            if (!r.waiting) net.send(r.from, NW, { dur: 320, cls: 'pk-x', label: 'no signal', drop: .5 });
            r.waiting = true;
            if (r.kind === 'pay') payState = `${r.pid} waiting`;
            clk.after(300, () => { if (!r.done) attempt(r); });
            return;
          }
          r.waiting = false; r.att++;
          const a = r.att, lbl = r.label + (a > 1 ? ' try ' + a : '');
          const qq = Q(), lostUp = Math.random() < qq.loss, slow = Math.random() < qq.slow ? 1800 + Math.random() * 1600 : 0;
          let lostDown = Math.random() < qq.loss;
          wake(4 * qq.hop);
          if (batching && evQ && r.kind !== 'evt') { const n = evQ; evQ = 0; clk.after(60, () => sendEvents(n)); } // ride along while the radio is up anyway
          used += KB.hdr + (r.kind === 'pay' ? KB.pay : r.kind === 'evt' ? KB.evt * r.n : 0);
          clk.after(timeoutMs(), () => { if (!r.done && r.att === a) fail(r, a); });
          const cls = r.kind === 'evt' ? 'pk-g' : 'pk-r';
          net.send(r.from, NW, { dur: qq.hop, cls: lostUp ? 'pk-x' : cls, label: lbl, drop: lostUp ? .6 : undefined, done: () => {
            if (lostUp) return; // vanished: only the timeout will notice
            net.send(NW, r.dst, { dur: qq.hop, cls, done: () => {
              const res = serve(r);
              clk.after(120 + slow, () => net.send(r.dst, NW, { dur: qq.hop, cls: 'pk', done: () => {
                if (!online()) lostDown = true;
                if (r.kind === 'img') used += KB.img;
                net.send(NW, r.from, { dur: qq.hop, cls: lostDown ? 'pk-x' : 'pk', label: lostDown ? 'lost' : res, drop: lostDown ? .6 : undefined, done: () => { if (!lostDown) ok(r); } });
              } }));
            } });
          } });
        }
        /* The server does the work as soon as a request arrives, even if the reply is lost later. */
        function serve(r) {
          if (r.kind !== 'pay') return r.kind === 'img' ? 'img' : 'ok';
          if (idem && keys.has(r.key)) { prevented++; return 'replayed'; }
          if (charged.has(r.pid)) dup++; else charged.add(r.pid);
          charges++;
          if (idem) keys.add(r.key);
          return 'paid';
        }
        function ok(r) {
          if (r.done) return;
          r.done = true;
          if (r.kind === 'pay') { payOk++; payState = `${r.pid} paid`; }
          else if (r.kind === 'img') { imgOk++; netImgs++; if (cacheOn) { disk.add(r.img); putMem(r.img); } show(r.img, 'net'); }
        }
        function fail(r, a) {
          if (r.done || r.att !== a) return;
          if (r.kind === 'evt') { r.done = true; if (!evQ) evOldest = clk.t; evQ += r.n; return; } // events go back to the queue
          if (retries && r.att < 6) {
            const cap = Math.min(8000, 500 * 2 ** (r.att - 1)), d = jitter ? Math.random() * cap : cap;
            retryN++;
            if (r.kind === 'pay') payState = `${r.pid} retry in ${(d / 1000).toFixed(1)} s`;
            clk.after(d, () => { if (!r.done) attempt(r); });
            return;
          }
          r.done = true; fails++;
          if (r.kind === 'pay') { payState = `${r.pid} failed`; api.say(`Payment ${r.pid} failed${retries ? ' after 6 attempts' : ''}. The user sees an error, though the server may have charged it anyway.`, true); }
        }
        function putMem(id) { const i = mem.indexOf(id); if (i >= 0) mem.splice(i, 1); mem.push(id); if (mem.length > 5) mem.shift(); }
        function show(id, src) { slots.push({ id, src }); if (slots.length > 3) slots.shift(); }
        function loadImage(id) {
          imgLoads++;
          const viaNet = from => attempt({ kind: 'img', id: ++rid, img: id, att: 0, done: false, from, dst: CDN, label: 'img ' + id });
          if (!cacheOn) { viaNet(AP); return; }
          net.send(AP, MEM, { dur: 260, cls: 'pk-r', label: 'img ' + id, done: () => {
            if (mem.includes(id)) { memHits++; imgOk++; putMem(id); net.send(MEM, AP, { dur: 260, cls: 'pk', label: 'memory', done: () => show(id, 'mem') }); return; }
            net.send(MEM, DSK, { dur: 300, cls: 'pk-r', done: () => {
              if (disk.has(id)) { diskHits++; imgOk++; net.send(DSK, MEM, { dur: 300, cls: 'pk', done: () => { putMem(id); net.send(MEM, AP, { dur: 260, cls: 'pk', label: 'disk', done: () => show(id, 'disk') }); } }); return; }
              viaNet(DSK);
            } });
          } });
        }
        /* 300 other phones lose the signal at the same moment and retry with the same rules. */
        function crowd(t0) {
          if (!retries) return;
          for (let i = 0; i < 300; i++) {
            let t = t0;
            for (let k = 0; k < 6; k++) {
              const cap = Math.min(8000, 500 * 2 ** k);
              t += jitter ? Math.random() * cap : cap;
              if (onlineAt(t)) { crowdQ.push(t); break; }
            }
          }
          crowdQ.sort((x, y) => x - y);
        }
        const radioPct = () => (rs.length ? rs.reduce((s, x) => s + x, 0) / rs.length : 0);
        const hit = () => (imgLoads ? (memHits + diskHits) / imgLoads : 0);
        const dataTxt = () => (used >= 1024 ? (used / 1024).toFixed(1) + ' MB' : Math.round(used) + ' KB');
        const labels = () => {
          const on = online();
          NW.cls = on ? '' : 'down'; NW.sub = on ? Q().name : 'no signal';
          SRV.sub = `${charges} charge${charges === 1 ? '' : 's'}`; SRV.cls = dup ? 'hot' : '';
          CDN.sub = `${netImgs} images sent`;
          MEM.cls = cacheOn ? '' : 'soft'; MEM.sub = cacheOn ? `${memHits} hits, ${mem.length} of 5` : 'off';
          DSK.cls = cacheOn ? '' : 'soft'; DSK.sub = cacheOn ? `${diskHits} hits, ${disk.size} files` : 'off';
        };
        const radioOn = () => clk.t < radioUntil;
        const edgeCls = (h, a, b) => isHot(h, a, b) ? 'hot' : (a === AP && b === NW && !online()) ? 'cut' : (!cacheOn && (b === MEM || b === DSK || a === DSK)) ? 'dash' : '';

        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            const on = online();
            if (q === 'flap' && wasOn && !on) { crowd(clk.t); api.say('Signal lost. Requests in flight fail; new ones fail at once. Retries back off and wait for the signal to return.', true); }
            if (q === 'flap' && !wasOn && on) api.say(jitter || !retries ? 'Signal back. With jitter, retries from many phones arrive spread out.' : 'Signal back. Without jitter, every phone that failed at the same moment retries at the same moment: see the spike in the panel.', !jitter && retries);
            wasOn = on;
            while (crowdQ.length && crowdQ[0] <= clk.t) { crowdQ.shift(); cb++; }
            rt += dt;
            if (rt >= 250) {
              rt = 0;
              rs.push(radioOn() ? 1 : 0); if (rs.length > 120) rs.shift();
              crowdHist.push((cb + (on ? 12 + Math.floor(Math.random() * 6) : 0)) * 4); cb = 0; if (crowdHist.length > 120) crowdHist.shift();
            }
            tPay -= dt; if (tPay <= 0) { tPay = 14000; pay(); }
            tScroll -= dt; if (tScroll <= 0) { tScroll = 14000; for (let i = 0; i < 3; i++) { const id = pickImg() + 1; clk.after(i * 300, () => loadImage(id)); } }
            tEvt -= dt; if (tEvt <= 0) { tEvt = 2000; if (!evQ) evOldest = clk.t; evQ++; }
            if (evQ && on) {
              if (!batching) { while (evQ) { evQ--; sendEvents(1); } }
              else if (clk.t - evOldest > 15000) { sendEvents(evQ); evQ = 0; }
            }
          },
          scene(W, DD) {
            labels();
            const w = nw3(W), P3 = map3(W, DD, { t: 0.1 }), h = hotOf(net), items = [];
            E.forEach(([a, b]) => items.push(edge3(a, b, edgeCls(h, a, b))));
            const ph = phone3(AP, P3, { S: 1.5, L: 2.0, caption: 'App', step: 0.36, lines: [
              { text: radioOn() ? 'radio: high power' : 'radio: idle', c: radioOn() ? 'red' : 'muted', size: 0.16 }, null, null,
              { text: 'Pay ' + payState, size: 0.16, c: /failed/.test(payState) ? 'red' : 'ink' },
              { text: evQ ? `${evQ} events queued` : 'events sent', size: 0.15, c: 'muted' }] });
            items.push(...ph.items);
            const zImg = ph.z0 + ph.step * 1.5, tw = (ph.sw - 0.4) / 3;
            for (let i = 0; i < 3; i++) {
              const s = slots[i];
              items.push({ t: 'block', k: 'img-' + i, nofit: true, p: [ph.p[0] - ph.sw / 2 + 0.17 + tw / 2 + i * (tw + 0.05), 0.25, zImg], s: [tw, 0.05, ph.step * 1.4], c: !s ? 'dim' : s.src === 'net' ? 'gold' : 'slate', plain: true, noPop: true });
            }
            const rp = [ph.p[0] + ph.pw / 2 + 0.32, 0, ph.p[2] - ph.pd / 2 + 0.25];
            items.push({ t: 'block', k: 'radio', p: rp, s: [0.32, 0.5, 0.32], c: radioOn() ? 'red' : 'dim', glow: radioOn(), plain: true });
            items.push({ t: 'text', k: 'radio-l', p: [rp[0], 0.02, rp[2] + 0.42], text: 'radio', size: 0.2, c: 'muted', flat: true });
            [NW, SRV, CDN, MEM, DSK].forEach(n => items.push({ ...node3(n, P3, w), fs: Math.min(0.3, w * 1.45 / n.label.length) })); // one line even on a narrow stage
            return { items };
          },
          packets: (W, DD) => net.pk3(map3(W, DD, { t: 0.1 })),
          draw(W, H) {
            labels();
            const w = nodeW(W, 112), P = mapper(W, H, w, 40, 34), h = hotOf(net);
            let o = '';
            E.forEach(([a, b]) => (o += line(P(a), P(b), edgeCls(h, a, b))));
            const c = P(AP), pw = 100, phh = 128, x = c.x - pw / 2, y = c.y - phh / 2, ro = radioOn();
            let inner = T(c.x, y + 16, ro ? 'radio: high' : 'radio: idle', '', 'middle', `${SM};font-weight:600;fill:var(${ro ? '--red' : '--muted'})`);
            for (let i = 0; i < 3; i++) {
              const s = slots[i], sx = x + 8 + i * 29;
              inner += bar(sx, y + 26, 26, 26, !s ? 'var(--panel)' : s.src === 'net' ? 'var(--gold)' : 'var(--slate)') + T(sx + 13, y + 66, s ? s.src : '', 'ns', 'middle', 'font-size:10px');
            }
            inner += T(c.x, y + 88, 'Pay ' + payState.split(' ')[0], 'ns', 'middle', SM) + T(c.x, y + 104, payState.split(' ').slice(1).join(' ') || ' ', '', 'middle', `${SM};font-weight:600;fill:var(${/failed/.test(payState) ? '--red' : '--ink'})`) +
              T(c.x, y + 120, evQ ? `${evQ} events queued` : 'events sent', 'ns', 'middle', 'font-size:10px') + T(c.x, y + phh + 17, 'App', 'nl halo');
            o += card(AP, c, pw, phh, inner, 12);
            [NW, SRV, CDN, MEM, DSK].forEach(n => (o += box(n, P(n), w)));
            return o + net.draw(P);
          },
          stats() {
            const done = payOk + imgOk + fails, rate = done ? (payOk + imgOk) / done : 1, rp = radioPct(), peak = crowdHist.length ? Math.max(...crowdHist) : 0;
            return `<div class="kpis">${kpi('Success rate', Math.round(rate * 100) + '%', rate < .95 ? 'bad' : 'good')}${kpi('Double charges', dup, dup ? 'bad' : '')}${kpi('Duplicates prevented', prevented, prevented ? 'good' : '')}${kpi('Radio wake-ups', wakes)}${kpi('Data used', dataTxt())}${kpi('Cache hit rate', cacheOn ? Math.round(hit() * 100) + '%' : 'off')}</div>
              ${meter('Radio on', rp, Math.round(rp * 100) + '%', rp > .7)}
              ${meter('Retries', Math.min(1, retryN / 40), retryN)}
              ${q === 'flap' ? `<h3>Server load from 300 phones, req/s</h3>${spark(crowdHist, 200)}<p class="note">Peak in the last 30 s: ${peak} req/s. Normal traffic is about 60 req/s.</p>` : '<p class="note">Choose Flapping to see what 300 phones do to the server when the signal comes back.</p>'}
              <p class="note">"Radio on" is the share of the last 30 s the cellular radio spent at high power, the main battery cost of networking. Tail times are shortened for the animation; real LTE tails last about 10 s.</p>`;
          }
        };
      }
    },
    body: `<h2>The network is the least reliable part of your app</h2>
      <p>A phone moves between cells, drops from Wi-Fi to cellular at the front door, sits behind captive portals and loses signal in lifts. Round trips run from roughly 10 to 50 ms on good Wi-Fi to several hundred milliseconds on a weak 3G link, and packet loss comes in bursts. Mobile networking is about failing well: never hang, never double-charge, and never drain the battery doing it.</p>
      <h3>Timeouts</h3>
      <p>Every request needs a deadline. OkHttp defaults to 10 s for connecting, reading and writing, and has no limit on the whole call unless you set <code>callTimeout</code>. URLSession's <code>timeoutIntervalForRequest</code> defaults to 60 s, and it measures time without new data, not total time. Pick values per call: a payment can wait 20 to 30 s, a typeahead search should give up after 2 to 3 s because the user has already typed more.</p>
      <h3>Retries with exponential backoff and jitter</h3>
      <p>Retry only failures that may go away: timeouts, dropped connections, 503 and 429 (honouring <code>Retry-After</code>). Never retry 400, 401 or 403. Wait longer after each failure, for example 0.5, 1, 2, 4 s up to a cap, and stop after 3 to 5 attempts. Add <b>jitter</b>: wait a random time between zero and the limit. Without it, every phone that failed in the same outage retries in the same instant, and the recovering server takes a wave of traffic. Retry at one layer only. If the HTTP client, the repository and the sync job each retry 3 times, one failure turns into 27 requests. When the phone knows it has no network, wait for connectivity instead of burning attempts: WorkManager network constraints on Android, <code>waitsForConnectivity</code> on iOS.</p>
      <h3>Idempotency keys</h3>
      <p>A timeout does not mean the request failed. The server may have charged the card and the reply got lost. If the client retries a plain POST, the customer pays twice. The fix: the client creates a random key (a UUID) once per operation, not per attempt, and sends it in an <code>Idempotency-Key</code> header. The server stores the key with the result and replays the stored answer for any repeat. Stripe, for example, keeps keys for at least 24 hours. Save the key with the pending order on the device, so a retry after the app restarts reuses it. GET, PUT and DELETE are idempotent by design; POST needs the key.</p>
      <h3>Batching and the radio</h3>
      <p>A cellular radio does not switch off when a transfer ends. It stays at high power for a "tail" of several seconds in case more data comes. Android's documentation describes a typical 3G radio that stays at full power for about 5 s and then at low power for about 12 s after every transfer, and LTE measurements put the tail around 10 s. So an app that sends one tiny analytics ping every 20 seconds keeps the radio busy most of the time. Batch non-urgent traffic, send it together with requests you make anyway, prefetch what the user will probably need in one burst, and defer big uploads to Wi-Fi and charging (WorkManager constraints, or a discretionary background <code>URLSession</code> on iOS). Respect Low Data Mode and Data Saver.</p>
      <h3>Image caching</h3>
      <p>Look in memory first (decoded bitmaps in an LRU cache sized in bytes, often about an eighth of the app's memory limit), then on disk (encoded files, often 50 to 250 MB), and only then on the network, where HTTP caching headers can still save a download. Ask the CDN for the size you will display, cancel loads for cells that scroll away, and merge duplicate requests for the same URL. Coil and Glide on Android and Kingfisher, SDWebImage or <code>URLCache</code> on iOS are common examples.</p>
      <p class="key">In an interview, say what happens on a timeout: which calls retry, how long they wait, how the server avoids doing the work twice, and how background traffic is batched so the radio can sleep.</p>`,
    table: { title: 'Defaults and rules of thumb', head: ['Topic', 'Typical value'], mono: false, rows: [
      ['OkHttp connect, read and write timeouts', '10 s each; no whole-call limit by default'],
      ['URLSession request timeout', '60 s without new data'],
      ['Retry attempts', '3 to 5, with capped exponential backoff and full jitter'],
      ['Idempotency key lifetime', 'at least 24 h (Stripe keeps keys 24 h)'],
      ['Cellular radio tail after a transfer', 'about 10 s on LTE'],
      ['Memory image cache', 'about 1/8 of the app memory limit'],
      ['Disk image cache', '50 to 250 MB']] },
    practice: { title: 'Questions to answer out loud', items: [
      'A user taps Pay on a train and the request times out. Walk through what the client and the server do so the user is charged exactly once.',
      'Why does exponential backoff need jitter? What happens to the server without it?',
      'Your app drains 8% of the battery per hour in the background. How would you find out whether networking is the cause, and what would you change?',
      'Design the image loading pipeline for an infinite photo feed. Where are the caches, how big are they, and what happens when a cell scrolls off screen?'] },
    code: {
      title: 'Retry with backoff, jitter and an idempotency key', lang: 'kotlin', src: `
suspend fun <T> withRetry(
    maxAttempts: Int = 5,
    baseMs: Long = 500,
    capMs: Long = 8_000,
    block: suspend () -> T
): T {
    var attempt = 0
    while (true) {
        try {
            return block()
        } catch (e: IOException) {           // timeouts and dropped connections only
            attempt++
            if (attempt >= maxAttempts) throw e
            val ceiling = minOf(capMs, baseMs shl (attempt - 1))
            delay(Random.nextLong(0, ceiling + 1))   // full jitter
        }
    }
}

suspend fun pay(api: PaymentsApi, order: PendingOrder): Receipt {
    // One key per payment, stored with the order, reused on every retry
    val key = order.idempotencyKey
    return withRetry { api.charge(idempotencyKey = key, orderId = order.id, cents = order.cents) }
}` }
  }));
})();
