import { App } from '../registry.js';
import { Clock, Net, nodeW, mapper, T, box, line, kpi, meter, spark, nw3, map3, node3, edge3, sim3d } from './simkit.js';
/* Mobile app system design, part 2: push notifications, releases and an infinite feed.
   Each simulation keeps its own Clock, so pause and speed affect everything the same way. */
(() => {
  'use strict';
  const { add, ctl } = App;
  const { R, S, B, C } = ctl;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex = n => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');

  /* =====================================================================
     1. Push notifications and background work
     ===================================================================== */
  add(sim3d({
    id: 'mob-push', track: 'mob', title: 'Push notifications and background work',
    tags: 'apns fcm push notification device token silent push data message collapse key ttl doze background throttling',
    blurb: 'Register the phone, send through APNs or FCM, and see what the OS does with each push in each app state.',
    viz: {
      kind: 'sim', height: 440, alt: 'A server sending push messages through a platform push service to a phone',
      intro: 'The app registers with the push service, gets a device token and uploads it to your server. Then the server sends a push every 3 seconds. Change the device state and the push type.',
      legend: [['var(--red)', 'Request: register, upload token (outlined red: rejected)'], ['var(--slate)', 'Reply: token, or 200 accepted'], ['var(--gold)', 'Push message, and messages held at the push service']],
      mount(api) {
        const clk = Clock(), net = Net();
        const SV = { id: 'sv', label: 'Your server', x: 0, y: 0, click: true }, PS = { id: 'ps', label: 'APNs', x: 1, y: 1, click: true }, PH = { id: 'ph', label: 'Phone' };
        const TTL = 30000, WIN = 12000, WIN_ON = 2500, BUDGET = 2, REFILL = 9000;
        let plat = 'ios', dev = 'fg', ptype = 'alert', useCk = true, auto = true;
        let installed, serverTok, tokGen, token, registering, store, tray, mid, acc, budget, refill, score, evt, sayT;
        let sent, delivered, collapsed, dropped, removed, expired, opened;
        function reset() {
          net.ps.length = 0;
          installed = true; serverTok = 0; tokGen = 0; token = ''; registering = false; store = []; tray = []; mid = 0; acc = 0;
          budget = BUDGET; refill = 0; score = [0, 0]; evt = null; sayT = -1e9;
          sent = delivered = collapsed = dropped = removed = expired = opened = 0;
          PS.label = plat === 'ios' ? 'APNs' : 'FCM';
          register();
        }
        const flash = (txt, c = 'red') => (evt = { txt, c, until: clk.t + 1800 });
        const note = (txt, bad) => { if (clk.t - sayT > 3500) { sayT = clk.t; api.say(txt, bad); } };
        const winOpen = () => clk.t % WIN < WIN_ON;
        function register() {
          if (registering || !installed) return;
          registering = true;
          const gen = tokGen + 1;
          net.send(PH, PS, { dur: 650, cls: 'pk-r', label: 'register', done: () => {
            if (!installed) { registering = false; return; }
            tokGen = gen; token = hex(4) + '..' + hex(2);
            net.send(PS, PH, { dur: 650, cls: 'pk', label: plat === 'ios' ? 'token' : 'ID', done: () => {
              if (!installed) { registering = false; return; }
              net.send(PH, SV, { dur: 900, cls: 'pk-r', label: (plat === 'ios' ? 'token ' : 'ID ') + token, done: () => {
                registering = false;
                if (installed && tokGen === gen) { serverTok = gen; acc = 2400; }
              } });
            } });
          } });
        }
        function sendOne() {
          if (!serverTok) return false;
          const m = { id: ++mid, type: ptype, ck: useCk ? 'score' : plat === 'android' && ptype === 'alert' ? 'app' : null, t0: clk.t, tok: serverTok };
          if (useCk) { score[Math.random() < .5 ? 0 : 1]++; m.txt = `Score ${score[0]}-${score[1]}`; } else m.txt = 'Message ' + m.id;
          sent++;
          net.send(SV, PS, { dur: 650, cls: 'pk-g', label: '#' + m.id, done: () => atService(m) });
          return true;
        }
        function atService(m) {
          if (!installed || m.tok !== tokGen) {
            dropped++;
            net.send(PS, SV, { dur: 650, cls: 'pk-x', label: plat === 'ios' ? '410 Unregistered' : '404 UNREGISTERED', done: () => {
              if (serverTok && serverTok === m.tok) {
                serverTok = 0; removed++;
                api.say('The push service rejected the token, so the server deletes it and stops sending. Without this cleanup, servers waste work on dead devices for months.', true);
              }
            } });
            return;
          }
          net.send(PS, SV, { dur: 650, cls: 'pk', label: '200' });
          if (m.ck) {
            const j = store.findIndex(x => x.ck === m.ck);
            if (j >= 0) { store.splice(j, 1); collapsed++; flash('collapsed', 'gold'); }
          } else if (plat === 'ios' && dev === 'off' && store.length) {
            dropped += store.length; store = [];
            flash('older dropped');
            note('APNs keeps only one pending notification per app for an offline phone. Without a collapse key, the older ones are simply lost.', true);
          }
          store.push(m);
        }
        function canGo(m) {
          if (dev === 'off') return false;
          if (dev === 'fg' || dev === 'quit') return true;
          if (m.type === 'alert') return true;
          if (dev === 'doze') return winOpen();
          if (plat === 'ios') { if (budget >= 1) { budget--; return true; } return false; }
          return true;
        }
        function show(m, kind, txt, sub) {
          tray = tray.filter(x => !(plat === 'ios' && m.ck && x.ck === m.ck && kind !== 'bad')); // apns-collapse-id also replaces the alert on screen
          tray.unshift({ k: m.id, kind, txt, sub, ck: kind === 'bad' ? null : m.ck });
          if (tray.length > 4) tray.length = 4;
        }
        function arrive(m) {
          if (!installed) { dropped++; return; }
          if (dev === 'off') { store.unshift(m); return; }
          if (dev === 'quit') {
            if (plat === 'ios' && m.type === 'alert') { delivered++; show(m, 'alert', m.txt, 'shown by iOS'); return; }
            dropped++; show(m, 'bad', '#' + m.id + ' not delivered', 'app is stopped'); flash('dropped by OS');
            note(plat === 'ios' ? 'The app was force-quit. iOS still shows visible alerts, but it will not launch the app for a silent push until the user opens it again.' : 'The app was force-stopped. Android delivers nothing to a stopped app, visible or not, until the user opens it again.', true);
            return;
          }
          delivered++;
          if (dev === 'fg') show(m, m.type === 'alert' ? 'alert' : 'quiet', m.type === 'alert' ? m.txt : 'Synced #' + m.id, m.type === 'alert' ? 'in-app banner' : 'app was running');
          else if (m.type === 'alert') show(m, 'alert', m.txt, plat === 'ios' ? 'lock screen' : 'system tray');
          else show(m, 'quiet', 'Woke app: #' + m.id, 'synced in the background');
        }
        const STATE = () => ({ fg: 'App open', bg: 'In background', doze: (plat === 'ios' ? 'Idle, saving power' : 'Doze (idle)') + (winOpen() ? ': window' : ''), off: 'Offline', quit: plat === 'ios' ? 'Force-quit' : 'Force-stopped' })[dev];
        api.controls(
          S('plat', 'Platform', [['ios', 'iOS (APNs)'], ['android', 'Android (FCM)']], 'ios') +
          S('dev', 'Device state', [['fg', 'App in foreground'], ['bg', 'App in background'], ['doze', 'Idle, power saving'], ['off', 'Offline'], ['quit', 'App force-quit or stopped']], 'fg') +
          S('ptype', 'Push type', [['alert', 'Visible alert, high priority'], ['silent', 'Silent / data, normal priority']], 'alert') +
          C('ck', 'Collapse key "score"', true) + C('auto', 'Server sends every 3 s', true) + B('burst', 'Burst of 10', true) + B('uninst', 'Uninstall / reinstall'), change);
        function change(k, v) {
          if (k === 'plat') { plat = v; reset(); api.say(v === 'ios' ? 'iOS: the app gets a device token from APNs and your server talks to APNs over HTTP/2.' : 'Android: the app gets an installation ID from FCM, which delivers through Google Play services. Older apps still use a registration token, now deprecated.'); }
          if (k === 'dev') {
            dev = v;
            api.say({
              fg: 'App in foreground: every push reaches your code at once. The OS does not show a banner by itself; your app decides whether to show one.',
              bg: plat === 'ios' ? 'In the background iOS shows visible alerts itself. Silent pushes wake the app for a few seconds but are rationed: here two at a time, refilled slowly. The rest wait at APNs.' : 'In the background Android puts notification messages in the tray. Data messages wake your app briefly; longer work should go to WorkManager.',
              doze: 'The phone is idle and saving power. High priority visible alerts still arrive at once. Silent and normal priority pushes wait for a maintenance window (every 12 s here) and collapse while they wait.',
              off: `No connection. The push service holds messages until their time to live runs out (30 s here). ${plat === 'ios' ? 'APNs keeps just one per app, the newest.' : 'FCM always collapses waiting notification messages. Data messages wait one by one, up to 100, unless they share a collapse key.'}`,
              quit: plat === 'ios' ? 'The user swiped the app away. Visible alerts still show, but silent pushes no longer launch the app.' : 'The app was force-stopped in settings. Android delivers nothing to it until the user opens it again.'
            }[v], v === 'off' || v === 'quit');
            if (v === 'fg') launch();
          }
          if (k === 'ptype') { ptype = v; api.say(v === 'alert' ? 'Visible alert, high priority (apns-priority 10 / FCM high): for something the user should see now. The OS can show it without running your code.' : 'Silent push (content-available, apns-priority 5) or FCM data message: shows nothing, wakes your code to sync. The OS treats it as a hint and may delay or skip it.'); }
          if (k === 'ck') { useCk = v; api.say(plat === 'android' && ptype === 'alert' ? 'FCM ignores the collapse key for notification messages: they always collapse while they wait. Switch to Silent / data to see the key at work.' : v ? 'Collapse key on: a newer message with the same key replaces an older one that is still waiting. Right for scores and counts.' : plat === 'ios' ? 'No collapse key: every push stands alone, right for chat. For an offline phone, APNs still keeps only the newest one.' : 'No collapse key: every data message stands alone. Right for chat messages, but they pile up while the phone is unreachable.'); }
          if (k === 'auto') auto = v;
          if (k === 'burst') {
            if (!serverTok) { api.say('The server has no valid token for this device, so there is nobody to send to.', true); return; }
            for (let i = 0; i < 10; i++) clk.after(i * 110, sendOne);
            api.say('Ten pushes in a row. Try it with the phone offline or idle and a collapse key on: nine of them collapse into one.');
          }
          if (k === 'uninst') {
            if (installed) { installed = false; tray = []; api.say('App removed. The server still holds the old token. The next send comes back as Unregistered and the server deletes the token.', true); }
            else { installed = true; tray = []; api.say('App reinstalled. It registers again and gets a new token, which it must upload to your server.'); register(); }
          }
        }
        const launch = () => { if (installed && !token) register(); }; // an app asks for a token every time it starts
        /* The push service retires the token. Your server only finds out when its next push is rejected. */
        function cancelToken() {
          tokGen++; token = '';
          api.say(serverTok ? 'The push service has retired this token, but your server does not know. Its next push will be rejected.' : 'The push service has retired this token.', true);
        }
        /* The reader taps a notification: that opens the app. */
        function openNote() {
          const j = tray.findIndex(x => x.kind === 'alert');
          if (j < 0) return;
          const was = dev;
          tray.splice(j, 1); opened++;
          if (dev === 'off') { api.say('The app opens and shows what it has. The phone is still offline.'); return; }
          dev = 'fg'; api.set('dev', 'fg'); launch();
          api.say(was === 'quit' ? 'Tapping the notification opens the app, so silent pushes can reach it again too.' : was === 'fg' ? 'Opened. Only the app knows this: it has to report the tap to your server itself.' : 'Tapping the notification opens the app, so every push now reaches your code at once.');
        }
        const tokText = () => (!installed ? 'token is dead' : token ? 'token ' + token : registering ? 'registering' : 'token is dead');
        const note1 = () => tray.find(x => x.kind === 'alert');
        reset();
        const geo2 = (W, H) => {
          const pw = Math.max(140, Math.min(200, W * 0.27)), ph = Math.min(H - 30, 330), phx = W - pw / 2 - 12, phy = H / 2;
          const w = nodeW(W, 112), base = mapper(W - pw - 40, H, w, 46, 96);
          return { pw, ph, phx, phy, w, P: n => (n.id === 'ph' ? { x: phx - pw * 0.25, y: phy } : base(n)) };
        };
        const geo3 = (W, DD) => {
          const pw = clamp(W * 0.2, 2.2, 2.9), pd = Math.min(DD - 1.4, 4.8), phx = W / 2 - pw / 2 - 0.4, Wl = W - pw - 1.1;
          const m3 = map3(Wl, DD, { b: 1.0 }), off = -W / 2 + Wl / 2;
          return { pw, pd, phx, w: nw3(Wl * 1.1), P3: n => (n.id === 'ph' ? [phx, 0, 0] : (p => [p[0] + off, 0, p[2]])(m3(n))) };
        };
        return {
          hands: () => [
            { id: 'sv', do: 'Send one push' },
            ...(installed && (token || dev !== 'off') ? [{ id: 'ps', do: token ? 'Retire the phone token' : 'Register the phone again' }] : []),
            { id: 'ph', do: !installed ? 'Install the app again' : dev === 'off' ? 'Bring the phone online' : 'Take the phone offline' },
            ...(note1() ? [{ id: 'note', do: 'Open the notification' }] : [])
          ],
          click(id) {
            if (id === 'note') { openNote(); return; }
            if (id === 'sv') {
              if (!sendOne()) api.say('The server has no valid token for this phone, so there is nobody to send to.', true);
              else api.say(!installed || serverTok !== tokGen ? 'Push sent to a token that no longer works. See what comes back.' : dev === 'off' ? 'Push sent. The phone is offline, so the push service keeps it for now.' : 'Push sent. The push service accepts it, then delivers it when the phone allows.');
              return;
            }
            if (id !== 'ps' && id !== 'ph') return;
            if (!installed) change('uninst', true);
            else if (id === 'ph') { const v = dev === 'off' ? 'fg' : 'off'; api.set('dev', v); change('dev', v); }
            else if (!token && dev === 'off') api.say('The phone is offline, so it cannot ask for a token.');
            else if (registering) api.say('The phone is registering right now. A token is on its way to your server.');
            else if (token) cancelToken();
            else { register(); api.say('The app opens and registers again. It gets a new token and uploads it to your server.'); }
          },
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            refill += dt;
            if (refill >= REFILL) { refill = 0; budget = Math.min(BUDGET, budget + 1); }
            if (auto && serverTok) { acc += dt; if (acc >= 3000) { acc = 0; sendOne(); } }
            for (let i = 0; i < store.length; i++) {
              const m = store[i];
              if (clk.t - m.t0 > TTL) {
                store.splice(i--, 1); dropped++; expired++; flash('expired');
                note('A message sat at the push service past its time to live and was thrown away. Delivery is best effort.', true);
                continue;
              }
              if (canGo(m)) { store.splice(i--, 1); net.send(PS, PH, { dur: 700, cls: 'pk-g', label: '#' + m.id, done: () => arrive(m) }); }
            }
          },
          scene(W, DD) {
            const g = geo3(W, DD), { P3, pw, pd, phx, w } = g, items = [];
            items.push(edge3(SV, PS), edge3(PS, PH), edge3(PH, SV, 'dash'));
            items.push(node3({ ...SV, sub: serverTok ? 'has the token' : 'no token' }, P3, w));
            items.push(node3({ ...PS, sub: plat === 'ios' ? 'Apple' : 'Google', cls: store.length > 3 ? 'hot' : '' }, P3, w));
            items.push({ t: 'block', k: 'n-ph', p: [phx, 0, 0], s: [pw, 0.22, pd], c: installed ? 'node' : 'dim', noPop: true, pick: true, pid: 'ph' });
            items.push({ t: 'tile', k: 'ph-scr', p: [phx, 0.225, 0.1], s: [pw - 0.3, pd - 0.95], c: 'win' });
            items.push({ t: 'text', k: 'ph-l', p: [phx, 0.02, -pd / 2 - 0.3], text: plat === 'ios' ? 'iPhone' : 'Android phone', size: 0.26, c: 'ink', flat: true });
            items.push({ t: 'text', k: 'ph-st', p: [phx, 0.24, -pd / 2 + 0.28], text: installed ? STATE() : 'App removed', size: 0.22, c: !installed || dev === 'off' || dev === 'quit' ? 'red' : 'ink', flat: true });
            items.push({ t: 'text', k: 'ph-tok', p: [phx, 0.24, pd / 2 - 0.26], text: tokText(), size: 0.19, c: 'muted', flat: true });
            const top = note1(), rowD = Math.min(0.62, (pd - 1.25) / 4 - 0.1);
            tray.forEach((it, j) => items.push({ t: 'block', k: 'tr-' + it.k, nofit: true, p: [phx, 0.23, -pd / 2 + 0.62 + rowD / 2 + j * (rowD + 0.1)], s: [pw - 0.5, 0.08, rowD], c: it.kind === 'alert' ? 'slate' : it.kind === 'bad' ? 'red' : 'panel', label: it.txt, sub: it.sub, onTop: true, pick: it === top, pid: it === top ? 'note' : undefined }));
            const p = P3(PS), n = Math.min(store.length, 8), z = p[2] + 0.95;
            for (let k = 0; k < n; k++) items.push({ t: 'block', k: 'st-' + store[k].id, nofit: true, p: [p[0] - 0.95 + k * 0.27, 0, z], s: [0.2, 0.3, 0.2], c: 'gold', glow: true, plain: true });
            if (store.length) items.push({ t: 'text', k: 'st-l', nofit: true, p: [p[0] + 0.25, 0.02, z + 0.42], flat: true, text: `held: ${store.length}` + (store.length > n ? ` (+${store.length - n})` : ''), size: 0.22, c: 'gold' });
            if (evt && evt.until > clk.t) items.push({ t: 'text', k: 'evt', nofit: true, p: [p[0], 1.25, p[2] - 0.75], text: evt.txt, size: 0.28, c: evt.c, bill: true });
            return { items };
          },
          packets: (W, DD) => net.pk3(geo3(W, DD).P3),
          draw(W, H) {
            const { pw, ph, phx, phy, w, P } = geo2(W, H);
            let o = line(P(SV), P(PS)) + line(P(PS), P(PH)) + line(P(PH), P(SV), 'dash');
            o += box({ ...SV, sub: serverTok ? 'has the token' : 'no token' }, P(SV), w) + box({ ...PS, sub: plat === 'ios' ? 'Apple' : 'Google', cls: store.length > 3 ? 'hot' : '' }, P(PS), w);
            const c = P(PS), n = Math.min(store.length, 10);
            for (let k = 0; k < n; k++) o += `<rect class="f-act" x="${(c.x - w / 2 + k * 12).toFixed(1)}" y="${(c.y + 34).toFixed(1)}" width="9" height="14" rx="2"/>`;
            if (store.length) o += T(c.x - w / 2, c.y + 66, `held at push service: ${store.length}`, 'mut', 'start');
            if (evt && evt.until > clk.t) o += T(c.x, c.y - 36, evt.txt, 'pl halo', 'middle', `fill:var(--${evt.c === 'gold' ? 'gold' : 'red'})`);
            const x0 = phx - pw / 2, y0 = phy - ph / 2;
            o += `<g data-id="ph"><rect class="panel" x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="20"/>`;
            o += T(phx, y0 + 24, installed ? STATE() : 'App removed', 'nl', 'middle', !installed || dev === 'off' || dev === 'quit' ? 'fill:var(--red);font-weight:600' : 'font-weight:600');
            const top = note1(), rh = Math.min(48, (ph - 90) / 4 - 6);
            tray.forEach((it, j) => {
              const y = y0 + 40 + j * (rh + 6), cls = it.kind === 'alert' ? 'slot-k' : it.kind === 'bad' ? 'slot-ev' : 'slot';
              if (it === top) o += '<g data-id="note">';
              o += `<rect class="${cls}" x="${(x0 + 10).toFixed(1)}" y="${y.toFixed(1)}" width="${(pw - 20).toFixed(1)}" height="${rh.toFixed(1)}" rx="8"/>`;
              const tc = it.kind === 'alert' ? 'on' : '';
              o += T(phx, y + rh / 2 - 2, it.txt, tc, 'middle', 'font-weight:600') + T(phx, y + rh / 2 + 13, it.sub, tc || 'mut', 'middle', 'font-size:11px') + (it === top ? '</g>' : '');
            });
            o += T(phx, y0 + ph - 14, tokText(), 'mut') + '</g>';
            return o + net.draw(P);
          },
          stats() {
            const why = !installed ? 'The app is gone. Sends fail until the server removes the token.'
              : dev === 'off' ? 'Messages wait at the push service until the phone reconnects or they expire.'
                : dev === 'quit' ? (plat === 'ios' ? 'Visible alerts still show. Silent pushes are dropped.' : 'Nothing reaches a stopped app.')
                  : ptype === 'silent' && dev !== 'fg' ? 'Silent pushes are rationed by the OS. Do not build features that need every one to arrive.'
                    : 'A 200 from the push service means accepted, not delivered. Neither service sends your server a receipt for each push.';
            return `<div class="kpis">${kpi('Sent', sent)}${kpi('Delivered', delivered, delivered ? 'good' : '')}${kpi('Collapsed', collapsed)}${kpi('Dropped', dropped, dropped ? 'bad' : '')}${kpi('Tokens removed', removed)}${opened ? kpi('Opened', opened, 'good') : ''}${kpi('Held now', store.length)}</div>
              <h3>Outcome of sent pushes</h3>${meter('Delivered', sent ? delivered / sent : 0, delivered)}${meter('Collapsed', sent ? collapsed / sent : 0, collapsed)}${meter('Dropped', sent ? dropped / sent : 0, dropped, true)}
              ${plat === 'ios' ? meter('Silent budget', budget / BUDGET, budget + ' of ' + BUDGET) : ''}
              <p class="note">${why} Expired so far: ${expired}.</p>`;
          }
        };
      }
    },
    body: `<h2>How a push gets to a phone</h2>
      <p>Your server cannot open a connection to a phone. Phones sleep, switch networks and sit behind carrier NAT. So each platform runs one shared push service that keeps a single, battery-friendly connection open to every device: <b>APNs</b> (Apple Push Notification service) on iOS and <b>FCM</b> (Firebase Cloud Messaging) on Android. Every app on the phone shares that one connection.</p>
      <ol><li>The app asks the OS to register for pushes. The OS talks to the push service and hands the app an address for this one install: a <b>device token</b> from APNs, or a <b>Firebase installation ID</b> (FID) from FCM. Older Android apps still use an FCM registration token, which Google has deprecated. Below, "token" means any of these.</li><li>The app uploads the token to your server, together with the user ID, platform and app version.</li><li>To notify, your server sends an authenticated request to APNs or FCM that names the token. The service answers at once: accepted or rejected.</li><li>The service delivers when it can. The OS then decides: show it, wake your app, hold it, or drop it.</li></ol>
      <p>Accepted is not delivered. Neither service sends your server a receipt for each push; the most you get is FCM's delivery export and Apple's totals. If you need to know a push was received or opened, the app has to report that back itself.</p>
      <h3>Visible pushes and silent pushes</h3>
      <p>A <b>visible</b> push (an APNs alert, or an FCM notification message) carries a title and body that the OS can show without running your code. A <b>silent</b> push (APNs <code>content-available</code> with push type <code>background</code>, or an FCM data-only message) shows nothing and wakes your app for a short time to sync. Payloads are small, about 4 KB on both platforms, so send an ID and let the app fetch the rest.</p>
      <p>Silent pushes are hints, not commands. Apple requires priority 5 for background pushes and advises against sending more than two or three an hour; the system may delay or skip them. On Android, normal priority messages wait while the phone is in Doze, and FCM can downgrade high priority messages that never lead to a visible notification. If the user force-quits an iOS app, silent pushes stop until they open it again. A force-stopped Android app receives nothing at all.</p>
      <h3>Priority, collapse keys and time to live</h3>
      <ul><li><b>Priority:</b> high (APNs 10, FCM high) is for things the user should see now, like a chat message or a driver arriving. Normal priority lets the OS batch delivery to save battery.</li><li><b>Collapse key:</b> <code>apns-collapse-id</code> on iOS, <code>collapse_key</code> on FCM. A newer message with the same key replaces an older one that is still waiting, and on iOS replaces the notification on screen too. FCM uses the key for data messages only: notification messages always collapse and ignore it. Use it for state (a score, an unread count), not for events the user must see one by one. FCM keeps at most four different collapse keys per device at a time.</li><li><b>Time to live:</b> how long the service keeps trying. FCM allows up to 28 days; APNs takes an expiration time. "Your driver is here" is useless after five minutes, so give it a short TTL.</li><li><b>Offline phones:</b> APNs stores only one pending notification per app. FCM stores up to 100 non-collapsible messages, then drops them all and tells the app to do a full sync.</li></ul>
      <h3>Tokens go stale</h3>
      <p>Tokens change when the app is reinstalled or restored to a new phone, and the service can rotate them. Upload the token on every launch on iOS and in <code>onRegistered</code> on Android (<code>onNewToken</code> in older apps). Store one row per device with a last-seen time, and delete a token as soon as the service says it is dead: HTTP 410 <code>Unregistered</code> from APNs, <code>UNREGISTERED</code> (404) from FCM. Firebase treats an Android registration as expired after 270 days of inactivity.</p>
      <h3>Designing it in an interview</h3>
      <p>Put a <b>notification service</b> between product services and the push providers. It looks up a user's devices, applies preferences, quiet hours and rate limits, renders the text in the user's language, and fans out through a queue to provider-specific workers that retry with backoff. Keep an inbox in your own database as the source of truth so the app can show what it missed when it next opens. Mention permission: iOS, and Android 13 and later, ask the user before showing notifications, and many say no, so the product must still work without push.</p>
      <p class="key">Treat push as a best-effort doorbell. It tells the app that something changed; the app then syncs from your server, which holds the real state.</p>`,
    table: { title: 'APNs and FCM side by side', head: ['', 'APNs (iOS)', 'FCM (Android)'], mono: false, rows: [['Address', 'device token', 'installation ID (older apps: registration token)'], ['Max payload', '4 KB (5 KB for VoIP)', '4 KB'], ['Urgent', 'apns-priority 10', 'priority high'], ['Battery friendly', 'apns-priority 5 (required for background)', 'priority normal (default)'], ['Silent / data', 'content-available: 1, push type background', 'data-only message'], ['Replace an older one', 'apns-collapse-id (up to 64 bytes)', 'collapse_key, data messages only (4 keys per device)'], ['Expiry', 'apns-expiration (a timestamp)', 'ttl, up to 28 days'], ['Dead token', '410 Unregistered', '404 UNREGISTERED']] },
    practice: { title: 'Questions to answer out loud', items: ['Design the notification system for a chat app with 50 million users. How do you fan a message out to a group of 1,000 members, each with several devices?', 'A user says they never got the "order shipped" push. Walk through every place it could have been lost and what you would log to find out.', 'When would you send a silent push instead of a visible one, and why can a feature not depend on it arriving?', 'How do you keep device tokens accurate when users reinstall, switch phones or log out?'] },
    code: {
      title: 'Sending one push to both platforms (Firebase Admin SDK)', lang: 'js', src: `
import { getMessaging } from "firebase-admin/messaging";

async function sendScore(userId, text) {
  const devices = await db.devicesFor(userId);    // one row per device
  for (const d of devices) {
    try {
      await getMessaging().send({
        fid: d.installationId,                    // older app versions: token: d.token
        // Android: a data message, which the app turns into a notification.
        // FCM ignores collapseKey on messages that have a notification part.
        data: { matchId: "m42", title: "Match update", body: text },
        android: { collapseKey: "score", priority: "high", ttl: 10 * 60 * 1000 },
        // iOS: a visible alert, shown by the system
        apns: {
          headers: { "apns-collapse-id": "score", "apns-priority": "10" },
          payload: { aps: { alert: { title: "Match update", body: text } } },
        },
      });
    } catch (e) {
      // App removed or registration expired: stop sending to this device
      if (e.code === "messaging/registration-token-not-registered") {
        await db.deleteDevice(d.id);
      }
    }
  }
}` }
  }));

  /* =====================================================================
     2. Shipping mobile apps: releases, rollouts and flags
     ===================================================================== */
  add(sim3d({
    id: 'mob-releases', track: 'mob', title: 'Shipping mobile apps: releases, rollouts and flags',
    tags: 'phased release staged rollout app store google play feature flag remote config kill switch force update crash free users',
    blurb: 'Ship a buggy version through review and a gradual rollout, then contain it with a halt, a kill switch and a forced update.',
    viz: {
      kind: 'sim', height: 460, alt: 'A population of app users on several versions while a new version rolls out',
      intro: 'Version 4.3 goes to store review now, and it has a crash bug in a new feature. Watch the rollout, then use the kill switch, pause or force update.',
      legend: [['var(--muted)', 'Old version 4.1'], ['var(--slate)', 'Current 4.2'], ['var(--gold)', 'New release 4.3'], ['var(--c4)', 'Next release (the fix)'], ['var(--red)', 'Crashed in the last day; outlined packets are crash reports']],
      mount(api) {
        const clk = Clock(), net = Net();
        const DAY = 5000, N = 120, COLS = 12, ROWS = 10, SCHED = [1, 2, 5, 10, 20, 50, 100];
        const TEAM = { id: 'tm', label: 'Your team', click: true }, REV = { id: 'rv', label: 'Store review' }, STO = { id: 'st', label: 'App store', click: true };
        const FLG = { id: 'fl', label: 'Remote config', click: true }, CRS = { id: 'cr', label: 'Crash reports', click: true }, GRID = { id: 'grid' };
        const UN = Array.from({ length: N }, (_, i) => ({ id: 'u' + i, u: i }));
        const COL3 = ['def', 'slate', 'gold', 'c4', 'c3', 'c5'], COL2 = ['cl-def', 'o1', 'o2', 'o4', 'o3', 'o5'];
        let store = 'apple', bugNext = true, flagOn = true;
        let vers, users, minV, crashes, bugStart, lastCrash, ttm, hist, ht, upPk;
        function reset() {
          net.ps.length = 0;
          vers = [{ name: '4.1', bug: false, state: 'out', pct: 100 }, { name: '4.2', bug: false, state: 'out', pct: 100 }];
          users = Array.from({ length: N }, (_, i) => ({ i, v: Math.random() < .22 ? 0 : 1, rank: Math.random(), auto: Math.random() < .7, lazy: Math.random() < .1, crashT: -1e9, flag: flagOn, fetchAt: Math.random() * DAY * .5, exposed: false, blocked: false }));
          minV = 0; crashes = 0; bugStart = null; lastCrash = -1e9; ttm = null; hist = []; ht = 0; upPk = 0;
          clk.after(400, ship);
        }
        const day = () => clk.t / DAY;
        const newest = () => vers[vers.length - 1];
        function ship() {
          const cur = newest();
          if (cur.state === 'review') { api.say(`Version ${cur.name} is still in review. Wait for it before shipping another build.`); return; }
          if (cur.state === 'live') cur.state = 'stopped';
          const r = { name: '4.' + (vers.length + 1), bug: bugNext, state: 'review', t0: clk.t, rdur: DAY * (0.6 + Math.random() * 0.6), pct: 0, paused: false, pacc: 0, ps: 0 };
          vers.push(r);
          net.send(TEAM, REV, { dur: 900, cls: 'pk-r', label: 'build ' + r.name });
          api.say(`Build ${r.name} submitted${r.bug ? ' (with a crash bug in the new feature)' : ' (bug fixed)'}. Review usually takes about a day, so nothing reaches users yet.`, r.bug);
        }
        function avail(u) {
          let a = -1, m = -1;
          for (let k = vers.length - 1; k >= 0; k--) {
            const r = vers[k];
            if (r.state === 'out') { if (a < 0) a = k; if (m < 0) m = k; break; }
            if (r.state !== 'live') continue;
            const inPct = u.rank * 100 < r.pct;
            if (store === 'apple') { if (m < 0) m = k; if (a < 0 && inPct && !r.paused) a = k; }
            else if (inPct && !r.paused) { if (a < 0) a = k; if (m < 0) m = k; }
          }
          return [a, m];
        }
        function crash(u) {
          u.crashT = clk.t; crashes++; lastCrash = clk.t;
          if (bugStart == null) { bugStart = clk.t; ttm = null; }
          if (net.ps.length < 70 && Math.random() < .6) net.send(UN[u.i], CRS, { dur: 800, cls: 'pk-x' });
        }
        const forceTarget = () => {
          for (let k = vers.length - 1; k >= 0; k--) { const r = vers[k]; if (r.state === 'out' || (store === 'apple' && r.state === 'live')) return k; }
          return 0;
        };
        api.controls(
          S('store', 'Store', [['apple', 'App Store: phased release'], ['play', 'Google Play: staged rollout']], 'apple') +
          B('ship', 'Ship next version', true) + C('bug', 'Next build has a crash bug', true) + B('step', 'Increase rollout') + B('pause', 'Pause / resume rollout') +
          C('flag', 'New feature on (remote flag)', true) + B('force', 'Force update'), change);
        function change(k, v) {
          const r = newest();
          if (k === 'store') { store = v; reset(); api.say(v === 'apple' ? 'App Store phased release: a fixed 7-day schedule (1, 2, 5, 10, 20, 50, 100%) for users with automatic updates. Anyone can still update by hand.' : 'Google Play staged rollout: you choose the percentage and raise it yourself. Halting stops new users from getting the version.'); }
          if (k === 'ship') ship();
          if (k === 'bug') { bugNext = v; api.say(v ? 'The next build will contain the crash bug.' : 'The next build has the bug fixed. Ship it to replace the broken version.'); }
          if (k === 'step') {
            if (r.state !== 'live') { api.say(r.state === 'review' ? `${r.name} is still in review.` : 'No rollout in progress.'); return; }
            if (store === 'apple') { r.state = 'out'; r.pct = 100; api.say(`App Store phased release cannot skip steps, but you can release to everyone at once. ${r.name} is now available to all users.`, r.bug && flagOn); }
            else { r.pct = nextPct(r); if (r.pct >= 100) r.state = 'out'; api.say(`Rollout of ${r.name} raised to ${r.pct}%. Play never raises it for you.`); }
          }
          if (k === 'pause') {
            if (r.state !== 'live') { api.say('There is no rollout in progress to pause.'); return; }
            r.paused = !r.paused;
            if (r.paused) { r.ps = clk.t; api.say(store === 'apple' ? `Phased release of ${r.name} paused: no new automatic updates (you can pause for 30 days in total). Users who already have it keep it; manual updates still work.` : `Rollout of ${r.name} halted: no new users get it. Users who already have it keep it. This is not a rollback.`, true); }
            else { if (store === 'apple') r.pacc += clk.t - r.ps; api.say(`Rollout of ${r.name} resumed.`); }
          }
          if (k === 'flag') { flagOn = v; api.say(v ? 'Feature flag on. Apps pick it up the next time they fetch config.' : 'Kill switch: the new feature is off in remote config. Each app picks this up on its next config fetch, so crashes fade out over hours, not instantly.', !v); }
          if (k === 'force') {
            const t = forceTarget(), nv = newest();
            if (t <= minV) { api.say(`Minimum version is already ${vers[minV].name}, the newest version every user can install.`); return; }
            minV = t;
            const warn = store === 'play' && nv.state === 'live' && forceTarget() < vers.length - 1 ? ` ${nv.name} is only staged to ${nv.pct}%, so forcing users onto it would lock most of them out.` : '';
            api.say(`Minimum supported version is now ${vers[t].name}. Older apps show a blocking "update required" screen on next launch.${warn}${vers[t].bug && flagOn ? ' Careful: that version still has the bug and the flag is on.' : ''}`, !!warn || (vers[t].bug && flagOn));
          }
        }
        /* The newest build is broken and the reports show it, so the next build your team ships is the fix. */
        const fixDue = () => newest().bug && newest().state !== 'review' && crashes > 0;
        const nextPct = r => SCHED.find(p => p > r.pct) || 100;
        reset();
        const geo3 = (W, DD) => {
          const w = nw3(W * 0.85), xa = -W / 2 + 0.35 + w / 2, xb = xa + w + 0.4, gx0 = xb + w / 2 + 0.55, gx1 = W / 2 - 0.3;
          const cell = Math.min((gx1 - gx0) / COLS, (DD - 1.7) / ROWS), gw = cell * COLS, gh = cell * ROWS;
          const cx0 = gx0 + (gx1 - gx0 - gw) / 2, cz0 = -gh / 2 + 0.3;
          const pos = { tm: [xa, 0, -2.25], rv: [xa, 0, 0], st: [xa, 0, 2.25], fl: [xb, 0, -1.4], cr: [xb, 0, 1.4], grid: [cx0 + gw / 2, 0, cz0 + gh / 2] };
          const U = i => [cx0 + (i % COLS + 0.5) * cell, 0.1, cz0 + (Math.floor(i / COLS) + 0.5) * cell];
          return { w, cell, cx0, cz0, gw, gh, U, P3: n => (n.u != null ? U(n.u) : pos[n.id]) };
        };
        const geo2 = (W, H) => {
          const slim = W < 460, w = slim ? 96 : nodeW(W, 104), xa = w / 2 + (slim ? 4 : 8), xb = xa + w + (slim ? 8 : 16), gx0 = xb + w / 2 + (slim ? 12 : 20), gx1 = W - 10;
          const cell = Math.min((gx1 - gx0) / COLS, (H - 70) / ROWS), gw = cell * COLS, gh = cell * ROWS;
          const cx0 = gx0 + (gx1 - gx0 - gw) / 2, cy0 = 36 + (H - 46 - gh) / 2;
          const pos = { tm: { x: xa, y: H * .17 }, rv: { x: xa, y: H * .5 }, st: { x: xa, y: H * .83 }, fl: { x: xb, y: H * .28 }, cr: { x: xb, y: H * .72 } };
          const U = i => ({ x: cx0 + (i % COLS + 0.5) * cell, y: cy0 + (Math.floor(i / COLS) + 0.5) * cell });
          return { w, cell, cx0, cy0, gw, gh, U, P: n => (n.u != null ? U(n.u) : pos[n.id]) };
        };
        const status = () => {
          const r = newest();
          if (r.state === 'review') return `${r.name} in review`;
          if (r.state === 'live') return store === 'apple' ? `${r.name}: day ${Math.min(7, Math.floor((clk.t - r.live - r.pacc - (r.paused ? clk.t - r.ps : 0)) / DAY) + 1)}, ${r.pct}%${r.paused ? ', paused' : ''}` : `${r.name}: ${r.pct}%${r.paused ? ', halted' : ''}`;
          if (r.state === 'out') return `${r.name}: 100%`;
          return `${r.name} stopped`;
        };
        const reviewSub = () => { const r = newest(); return r.state === 'review' ? `checking ${r.name}` : 'idle'; };
        const crashing = () => users.filter(u => u.crashT > clk.t - DAY).length;
        return {
          hands: () => {
            const r = newest(), t = forceTarget();
            return [
              { id: 'fl', do: flagOn ? 'Turn the new feature off' : 'Turn the new feature on' },
              ...(r.state === 'live' ? [{ id: 'st', do: store === 'play' ? `Raise rollout to ${nextPct(r)}%` : 'Release to everyone' }] : t > minV ? [{ id: 'st', do: `Require version ${vers[t].name}` }] : []),
              ...(r.state === 'review' ? [] : [{ id: 'tm', do: fixDue() ? 'Ship a fix' : 'Ship the next version' }]),
              ...(r.state === 'live' ? [{ id: 'cr', do: r.paused ? 'Resume the rollout' : 'Pause the rollout' }] : [])
            ];
          },
          click(id) {
            const r = newest();
            if (id === 'fl') { api.set('flag', !flagOn); change('flag', !flagOn); }
            if (id === 'st') change(r.state !== 'live' && forceTarget() > minV ? 'force' : 'step', true);
            if (id === 'cr') change('pause', true);
            if (id === 'tm') {
              if (fixDue()) { bugNext = false; api.set('bug', false); }
              ship();
            }
          },
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            for (const r of vers) {
              if (r.state === 'review' && clk.t - r.t0 >= r.rdur) {
                r.state = 'live'; r.live = clk.t; r.pct = 1;
                net.send(REV, STO, { dur: 800, cls: 'pk', label: 'approved' });
                api.say(`${r.name} approved. ${store === 'apple' ? 'Phased release starts: 1% of automatic updaters on day 1.' : 'Staged rollout starts at 1%. Raise it with Increase rollout.'}`);
              }
              if (r.state === 'live' && store === 'apple' && !r.paused) {
                const d = Math.floor((clk.t - r.live - r.pacc) / DAY);
                r.pct = SCHED[Math.min(6, d)];
                if (d >= 6) r.state = 'out';
              }
            }
            const f = dt / DAY;
            upPk = Math.max(0, upPk - dt);
            let exposedNow = 0;
            for (const u of users) {
              const [a, m] = avail(u);
              if (u.v < minV) u.blocked = true;
              let rate = 0, to = -1;
              if (u.blocked) { if (m >= minV) { rate = 1.2; to = m; } }
              else if (!u.lazy) {
                if (u.auto && a > u.v) { rate = 0.8; to = a; }
                else if (m > u.v) { rate = u.auto ? 0.05 : 0.15; to = m; }
              }
              if (to > u.v && Math.random() < rate * f) {
                u.v = to; u.blocked = false;
                if (upPk <= 0 && net.ps.length < 70) { upPk = 120; net.send(STO, UN[u.i], { dur: 800, cls: 'pk' }); }
              }
              if (clk.t >= u.fetchAt) {
                u.fetchAt = clk.t + DAY * (0.15 + Math.random() * 0.5);
                if (u.flag !== flagOn) { u.flag = flagOn; if (net.ps.length < 70) net.send(FLG, UN[u.i], { dur: 700, cls: 'pk-g' }); }
              }
              if (vers[u.v].bug && u.flag && !u.blocked) {
                exposedNow++; u.exposed = true;
                if (Math.random() < 0.8 * f) crash(u);
              }
            }
            if (bugStart != null && exposedNow === 0 && clk.t - lastCrash > DAY * 0.25) {
              ttm = clk.t - bugStart; bugStart = null;
              api.say(`Mitigated: no user can hit the bug any more. It took ${(ttm / DAY).toFixed(1)} days from the first crash.`);
            }
            ht += dt;
            if (ht > DAY / 4) { ht = 0; hist.push(crashing()); if (hist.length > 60) hist.shift(); }
          },
          scene(W, DD) {
            const g = geo3(W, DD), { P3, w, cell, U } = g, items = [];
            items.push(edge3(TEAM, REV), edge3(REV, STO), edge3(STO, GRID), edge3(FLG, GRID, 'dash'), edge3(GRID, CRS, 'dash'));
            items.push(node3({ ...TEAM, sub: 'builds ' + newest().name }, P3, w));
            items.push(node3({ ...REV, sub: reviewSub(), cls: newest().state === 'review' ? 'hot' : '' }, P3, w));
            items.push({ ...node3({ ...STO, sub: status() }, P3, w), top: minV > 0 ? 'min ' + vers[minV].name : undefined, ts: 0.26 });
            items.push(node3({ ...FLG, sub: flagOn ? 'feature on' : 'feature off', cls: flagOn ? '' : 'prim' }, P3, w));
            items.push(node3({ ...CRS, sub: crashing() + ' users / day', cls: crashing() ? 'hot' : '' }, P3, w));
            items.push({ t: 'text', k: 'g-l', p: [g.cx0, 0.02, g.cz0 - 0.5], text: `${N} users, one square each`, size: 0.24, c: 'muted', flat: true, ax: 'left' });
            for (const u of users) {
              const hot = u.crashT > clk.t - DAY, p = U(u.i);
              items.push({ t: 'block', k: 'u' + u.i, p: [p[0], 0.06, p[2]], s: [cell * 0.78, hot ? 0.34 : 0.12, cell * 0.78], c: u.blocked ? 'dim' : hot ? 'red' : COL3[Math.min(u.v, 5)], glow: hot, plain: true });
            }
            // Added after the tiles so packet arrival ripples outline a tile, not the whole grid.
            items.push({ t: 'block', k: 'n-grid', p: P3(GRID), s: [g.gw + 0.3, 0.06, g.gh + 0.3], c: 'panel', plain: true, noPop: true });
            return { items };
          },
          packets: (W, DD) => net.pk3(geo3(W, DD).P3),
          draw(W, H) {
            const g = geo2(W, H), { P, w, cell, U } = g;
            let o = line(P(TEAM), P(REV)) + line(P(REV), P(STO)) + line(P(STO), { x: g.cx0, y: P(STO).y }) + line(P(FLG), { x: g.cx0, y: P(FLG).y }, 'dash') + line(P(CRS), { x: g.cx0, y: P(CRS).y }, 'dash');
            o += `<rect class="panel" x="${(g.cx0 - 6).toFixed(1)}" y="${(g.cy0 - 6).toFixed(1)}" width="${(g.gw + 12).toFixed(1)}" height="${(g.gh + 12).toFixed(1)}" rx="8"/>`;
            o += T(g.cx0, g.cy0 - (W < 460 && minV > 0 ? 32 : 14), W < 460 ? `${N} users` : `${N} users, one square each`, 'mut', 'start');
            if (minV > 0) o += T(g.cx0 + g.gw, g.cy0 - 14, 'minimum version ' + vers[minV].name, 'pl', 'end', 'fill:var(--red)');
            for (const u of users) {
              const p = U(u.i), hot = u.crashT > clk.t - DAY, s = cell - 4;
              o += `<rect class="${u.blocked ? 'slot-ev' : hot ? 'o0' : COL2[Math.min(u.v, 5)]}" x="${(p.x - s / 2).toFixed(1)}" y="${(p.y - s / 2).toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" rx="3"/>`;
            }
            o += box({ ...TEAM, sub: 'builds ' + newest().name }, P(TEAM), w) + box({ ...REV, sub: reviewSub(), cls: newest().state === 'review' ? 'hot' : '' }, P(REV), w) + box({ ...STO, sub: status() }, P(STO), w);
            o += box({ ...FLG, sub: flagOn ? 'feature on' : 'feature off', cls: flagOn ? '' : 'prim' }, P(FLG), w) + box({ ...CRS, sub: crashing() + ' users / day', cls: crashing() ? 'hot' : '' }, P(CRS), w);
            return o + net.draw(P);
          },
          stats() {
            const cnt = vers.map((_, k) => users.filter(u => u.v === k).length), blocked = users.filter(u => u.blocked).length;
            const cf = 100 * (1 - crashing() / N), exposed = users.filter(u => u.exposed).length;
            const tm = bugStart != null ? `${((clk.t - bugStart) / DAY).toFixed(1)} d, ongoing` : ttm != null ? (ttm / DAY).toFixed(1) + ' days' : 'none yet';
            return `<div class="kpis">${kpi('Day', day().toFixed(1))}${kpi('Crash-free users', cf.toFixed(1) + '%', cf < 99 ? 'bad' : 'good')}${kpi('Exposed to bug', exposed, exposed ? 'bad' : '')}${kpi('Time to mitigate', tm, bugStart != null ? 'bad' : '')}</div>
              <h3>Users per version</h3>${vers.map((r, k) => (k > 3 && k < vers.length - 1 && !cnt[k] ? '' : meter(r.name + (r.bug ? ' (bug)' : ''), cnt[k] / N, cnt[k], r.bug && cnt[k] > 0, `var(--${['bar', 'slate', 'gold', 'c4', 'c3', 'c5'][Math.min(k, 5)]})`))).join('')}${blocked ? meter('Update required', blocked / N, blocked, true) : ''}
              <h3>Users crashing per day</h3>${spark(hist, 10)}
              <p class="note">Rollout: ${status()}. One day here is 5 seconds. Crash-free users counts anyone with no crash in the last day.</p>`;
          }
        };
      }
    },
    body: `<h2>You cannot roll back a phone</h2>
      <p>On the web you deploy, watch the graphs, and roll back in minutes. A mobile release is different. The build goes through store review, users update when they feel like it, and once a version is on a phone you cannot take it back. Months later you will still have users on versions you have forgotten about. So mobile teams manage risk with three tools: a gradual rollout of the binary, remote flags that change behaviour without a release, and a minimum supported version as the last resort.</p>
      <h3>Store review and gradual rollouts</h3>
      <p>Every build is reviewed before release. Many reviews finish within a day, but plan for longer, especially before holidays. That delay is why a fix through the store is never instant.</p>
      <ul><li><b>App Store phased release</b> offers the update to a growing random share of users who have automatic updates on: 1%, 2%, 5%, 10%, 20%, 50%, then 100% over seven days. You cannot choose the percentages. You can pause for up to 30 days in total, or release to everyone at once. During the rollout anyone can still update by hand from the store.</li><li><b>Google Play staged rollout</b> lets you pick any percentage and raise it when you are ready; it never advances on its own. You can halt it, after which no new users get that version, and resume it later. You can also target a rollout to certain countries.</li></ul>
      <p>Pausing or halting is not a rollback on either store. Users who already have the version keep it. The way out is a new build with a higher version number, and that build goes through review again.</p>
      <h3>Feature flags and the kill switch</h3>
      <p>Ship new code turned off and turn it on from a server. The app fetches a config (from a service such as Firebase Remote Config, LaunchDarkly or Statsig, or your own endpoint), caches it on disk, and checks flags at runtime. Flags let you turn a broken feature off without a release (the kill switch in the simulation), roll a feature out by percentage, country or app version separately from the binary, and run experiments.</p>
      <p>Flags are not instant either. Apps usually fetch config at launch and then every few hours; real-time config listeners cut that to seconds for apps that are open. A phone that is offline keeps its cached value. Always build a safe default into the binary for the first launch, before any config has arrived. A flag only helps if the broken code is behind it: a crash at startup, before config loads, needs a new build. Delete flags once a feature is stable, or they pile up into combinations nobody has tested.</p>
      <h3>Forcing updates</h3>
      <p>Keep a <b>minimum supported version</b> in remote config, or have the API return a specific error to clients that are too old. Below it, the app shows a blocking "update required" screen with a link to the store. Use it sparingly: for security fixes, a broken payment flow, or an API you can no longer support. Google Play has an in-app update flow (immediate or flexible); on iOS you show your own screen and open the App Store page. Never force users onto a version the store will not give them yet: during a Play staged rollout most users cannot install the new build.</p>
      <h3>Watching a rollout</h3>
      <p>The headline number is <b>crash-free users</b>, usually reported per day by tools like Firebase Crashlytics or Sentry and by the store consoles. Many consumer apps aim for 99.9% or better. Compare the new version with the previous one over the same days, and agree on a rule before you ship, for example "halt if the new version is clearly worse than the old one". Also watch ANRs (app not responding) on Android, hangs on iOS, and business metrics such as checkout completion.</p>
      <h3>Old versions never fully leave</h3>
      <p>Because old versions linger, your API must keep serving them. Add fields instead of changing them, never remove an endpoint while a supported version still calls it, and log the app version on every request so you know who is left. Interviewers like to hear that you design for the oldest supported client, not the newest.</p>
      <p class="key">Release the binary slowly, control behaviour from the server, and keep a minimum version as the last resort. When a bug ships: flip the kill switch first, halt the rollout, then ship a fix.</p>`,
    table: { title: 'Tools for controlling a release', head: ['Tool', 'How fast it acts', 'Who it reaches', 'Can you undo it?'], mono: false, rows: [['Phased or staged rollout', 'days', 'only users who update', 'no: pause or halt only'], ['Remote feature flag', 'minutes to hours', 'apps that fetch config', 'yes: flip it back'], ['Minimum supported version', 'next app launch', 'every user below it', 'yes, but users must update'], ['Hotfix build', 'review plus rollout: a day or more', 'users who update', 'no'], ['Server-side change', 'minutes', 'everyone', 'yes']] },
    practice: { title: 'Questions to answer out loud', items: ['A new version is crashing for 2% of users on day two of a phased release. What do you do in the next hour, and in the next day?', 'Design a feature flag system for a mobile app with 10 million users. Where is config cached, how often is it fetched, and what happens offline?', 'You want to remove an old API endpoint. How do you find out which app versions still call it, and how do you move those users off?', 'What is the difference between a staged rollout and a flag-based rollout, and when would you use each?'] },
    code: {
      title: 'Remote config with a kill switch and a minimum version', lang: 'swift', src: `
struct AppConfig: Codable {
    var minSupportedVersion: String
    var newCheckoutEnabled: Bool
    // Safe default baked into the binary: new feature off
    static let fallback = AppConfig(minSupportedVersion: "0", newCheckoutEnabled: false)
}

func isOlder(_ a: String, than b: String) -> Bool {
    a.compare(b, options: .numeric) == .orderedAscending   // "4.10" > "4.9"
}

func loadConfig() async -> AppConfig {
    if let (data, _) = try? await URLSession.shared.data(from: configURL),
       let fresh = try? JSONDecoder().decode(AppConfig.self, from: data) {
        ConfigCache.save(fresh)            // keep it for offline launches
        return fresh
    }
    return ConfigCache.load() ?? .fallback
}

@MainActor
func apply(_ config: AppConfig) {
    let current = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0"
    if isOlder(current, than: config.minSupportedVersion) {
        router.show(.updateRequired)       // blocking screen with a store link
        return
    }
    Features.newCheckout = config.newCheckoutEnabled   // the kill switch
}` }
  }));

  /* =====================================================================
     3. Case study: an infinite scrolling feed
     ===================================================================== */
  add(sim3d({
    id: 'mob-feed', track: 'mob', title: 'Case study: an infinite scrolling feed',
    tags: 'feed infinite scroll list virtualization recyclerview lazycolumn uicollectionview cursor pagination prefetch image cache web mobile',
    blurb: 'Recycle a handful of row views, fetch cursor pages before the end, prefetch images, and keep frames under budget.',
    viz: {
      kind: 'sim', height: 460, alt: 'A feed scrolling through a phone screen while pages and images load',
      intro: 'The feed scrolls by itself. Only rows on screen plus a small buffer have views; the rest are just data. Turn virtualization off or slow the network and watch the numbers.',
      legend: [['var(--red)', 'Page request (outlined red: lost)'], ['var(--slate)', 'Page of posts returned'], ['var(--gold)', 'Image fetch, and an image that is ready'], ['var(--muted)', 'Row with no view: data only']],
      mount(api) {
        const clk = Clock(), net = Net();
        const VIS = 6, BUF = 3, CACHE = 40, MAXIMG = 6;
        const NETS = { wifi: { rtt: 500, img: 400, drop: 0 }, '4g': { rtt: 1000, img: 800, drop: 0 }, '3g': { rtt: 2600, img: 2200, drop: 0 }, flaky: { rtt: 1300, img: 1000, drop: .35 } };
        const PH = { id: 'ph', label: 'Phone' }, APIN = { id: 'api', label: 'Feed API', click: true }, CDN = { id: 'cdn', label: 'Image CDN', click: true };
        let speed = 3, virt = true, pf = 8, psz = 20, netm = '4g', cut = false, fling = 0; // fling: extra speed of a flick, in rows/s
        let rows, s, pending, failed, retryAt, backoff, cursor, reqs, lost, imgReqs, imgLoading, cache, blank, loadT, loadHits, loadVis, frames, dropped, frameMs, everImg;
        function reset() {
          net.ps.length = 0;
          rows = []; s = 0; pending = false; failed = false; retryAt = 0; backoff = 1000; cursor = null;
          reqs = lost = imgReqs = imgLoading = blank = loadT = loadHits = frames = dropped = everImg = 0; loadVis = false; frameMs = 4;
          cache = new Map();
          loadPage();
        }
        function loadPage() {
          if (pending) return;
          pending = true; failed = false; reqs++;
          const N0 = NETS[netm], n = psz, isLost = cut || Math.random() < N0.drop;
          const lose = () => clk.after(1200, () => {
            pending = false; failed = true; lost++; retryAt = clk.t + (cut ? Math.max(3000, backoff) : backoff); backoff = Math.min(8000, backoff * 2);
            api.say('A page request timed out. The list keeps what it has and shows a retry row; it retries with backoff, or click the row to retry now.', true);
          });
          const lab = cursor == null ? 'GET /feed' : 'after=' + cursor;
          net.send(PH, APIN, { dur: N0.rtt / 2, cls: isLost ? 'pk-x' : 'pk-r', label: lab, drop: isLost ? 0.55 : 0, done: () => {
            if (isLost || cut) { lose(); return; }
            net.send(APIN, PH, { dur: N0.rtt / 2, cls: 'pk', label: n + ' posts', done: () => {
              if (cut) { lose(); return; }
              const at = rows.length;
              for (let i = 0; i < n; i++) rows.push({ i: at + i, img: 0, seen: false });
              cursor = 'p' + (at + n); pending = false; backoff = 1000;
              if (!virt) { const spike = n * 0.9; dropped += Math.floor(spike / 16.7); }
            } });
          } });
        }
        function loadImg(r) {
          if (cache.has(r.i)) { r.img = 2; cache.delete(r.i); cache.set(r.i, 1); return; }
          r.img = 1; imgLoading++; imgReqs++;
          const N0 = NETS[netm];
          const lose = () => { imgLoading--; r.img = 0; r.wait = clk.t + 1500; }; // no signal: try this one again later
          net.send(PH, CDN, { dur: N0.img / 2, cls: cut ? 'pk-x' : 'pk-g', drop: cut ? 0.55 : 0, done: () => cut ? lose() : net.send(CDN, PH, { dur: N0.img / 2, cls: 'pk-g', done: () => {
            if (cut) { lose(); return; }
            imgLoading--; r.img = 2; everImg++;
            cache.set(r.i, 1);
            if (virt && cache.size > CACHE) {
              const old = cache.keys().next().value; cache.delete(old);
              const fv = Math.floor(s);
              if (rows[old] && (old < fv - BUF || old > fv + VIS + BUF)) rows[old].img = 0;
            }
          } }) });
        }
        const win = () => { const fv = Math.floor(s), lv = Math.floor(s + VIS - 1e-6); return { fv, lv }; };
        const renderedRange = () => {
          const { fv, lv } = win();
          if (!virt) return [0, rows.length - 1];
          return [Math.max(0, fv - BUF), Math.min(rows.length - 1, lv + BUF)];
        };
        const memMB = () => {
          const [a, b] = renderedRange(), views = Math.max(0, b - a + 1);
          return virt ? views * 0.2 + cache.size * 0.5 : rows.length * 0.2 + rows.filter(r => r.img === 2).length * 0.5;
        };
        api.controls(
          R('speed', 'Scroll speed (rows/s)', 0, 12, 1, 3) + C('virt', 'Virtualize the list', true) + R('pf', 'Prefetch distance (rows)', 0, 20, 1, 8) +
          R('psz', 'Page size', 5, 50, 5, 20) + S('net', 'Network', [['wifi', 'Wi-Fi'], ['4g', '4G'], ['3g', 'Slow 3G'], ['flaky', 'Flaky (35% lost)']], '4g'),
          (k, v) => {
            if (k === 'speed') speed = v;
            if (k === 'virt') { virt = v; api.say(v ? 'Virtualized: about a dozen row views are reused as you scroll, so memory and layout cost stay flat however long the feed gets.' : 'Not virtualized: every loaded row keeps its view and decoded image. Memory and per-frame layout cost grow with every page.', !v); }
            if (k === 'pf') { pf = v; api.say(v ? `The next page is requested when ${v} loaded rows are left, and images for the next ${Math.min(v, 12)} rows are fetched early.` : 'No prefetching: pages load only when you hit the end, and images only when a row is on screen. Expect spinners and blank images.', !v); }
            if (k === 'psz') { psz = v; api.say(`Pages of ${v} posts. Bigger pages mean fewer requests but a slower first screen and more wasted data if the user stops early.`); }
            if (k === 'net') { netm = v; api.say({ wifi: 'Fast network: prefetching easily stays ahead.', '4g': 'Typical mobile network.', '3g': 'Slow network: a page takes seconds. Prefetch distance decides whether users see a spinner.', flaky: 'Flaky network: about a third of requests are lost. Watch the retry row.' }[v], v === 'flaky'); }
          });
        reset();
        function clearImages() {
          const { fv, lv } = win();
          let n = 0;
          cache.clear();
          rows.forEach(r => { if (r.img === 2 && (r.i < fv || r.i > lv)) { r.img = 0; n++; } });
          api.say(`${n} pictures dropped from memory. Rows that were ready early must fetch theirs again.`, true);
        }
        const retryRow = () => failed && rows.length <= win().lv + 3; // the row is on the stage
        const apiNode = () => ({ ...APIN, sub: cut ? 'no connection' : pending ? 'serving a page' : 'cursor pages', cls: cut ? 'down' : pending ? 'hot' : '' });
        const cdnNode = () => ({ ...CDN, sub: cut ? 'no connection' : imgLoading ? imgLoading + ' in flight' : 'sized images', cls: cut ? 'down' : '' });
        const geo3 = (W, DD) => {
          const w = nw3(W * 0.9), pitch = 0.56, scr = VIS * pitch, pw = clamp(W * 0.22, 2.3, 3.0), pd = scr + 1.0;
          const px = -W / 2 + W * 0.36, nx = W / 2 - w / 2 - 0.45;
          const pos = { ph: [px, 0, 0], api: [nx, 0, -1.6], cdn: [nx, 0, 1.6] };
          return { w, pitch, scr, pw, pd, px, P3: n => pos[n.id] };
        };
        const geo2 = (W, H) => {
          const w = nodeW(W, 108), pitch = clamp((H - 40) / 16, 22, 34), scr = VIS * pitch, pw = Math.min(230, W * 0.36), px = Math.max(pw / 2 + 120, W * 0.38), py = H / 2;
          const nx = W - w / 2 - 12, pos = { ph: { x: px + pw / 2 - 8, y: py }, api: { x: nx, y: H * 0.25 }, cdn: { x: nx, y: H * 0.75 } };
          return { w, pitch, scr, pw, px, py, top: py - scr / 2, P: n => pos[n.id] };
        };
        return {
          tick(dt) {
            clk.tick(dt); net.tick(dt);
            const maxS = Math.max(0, rows.length + 1 - VIS);
            fling = fling < 0.2 ? 0 : fling * Math.exp(-dt / 700);
            const v = speed + fling;
            s = Math.min(s + v * dt / 1000, maxS);
            const { fv, lv } = win();
            const vis = rows.length > 0 && s + VIS > rows.length + 0.05 && (pending || failed);
            if (vis) { loadT += dt; if (!loadVis) loadHits++; }
            loadVis = vis;
            if (!pending && !failed && rows.length && rows.length - 1 - lv <= pf) loadPage();
            if (failed && clk.t >= retryAt) loadPage();
            for (let i = fv; i <= Math.min(lv, rows.length - 1); i++) { const r = rows[i]; if (r && !r.seen) { r.seen = true; if (r.img !== 2) blank++; } }
            const hi = Math.min(rows.length - 1, lv + Math.min(pf, 12));
            for (let i = Math.max(0, fv); i <= hi && imgLoading < MAXIMG; i++) if (rows[i].img === 0 && clk.t >= (rows[i].wait || 0)) loadImg(rows[i]);
            const [a, b] = renderedRange(), rendered = Math.max(0, b - a + 1);
            frameMs = 3 + (virt ? rendered * 0.15 + v * 0.1 : rows.length * 0.04 + v * 0.05);
            const fr = dt / 16.7;
            frames += fr;
            if (frameMs > 16.7) dropped += fr * (1 - 16.7 / frameMs);
          },
          hands: () => [
            { id: 'ph', do: 'Flick the feed' },
            { id: 'api', do: cut ? 'Restore the connection' : 'Cut the connection' },
            { id: 'cdn', do: 'Clear the image cache' },
            ...(retryRow() ? [{ id: 'retry', do: 'Retry the page' }] : [])
          ],
          click(id) {
            if (id === 'retry' && failed) { backoff = 1000; loadPage(); api.say('Retrying now.'); }
            if (id === 'ph') { fling = Math.min(36, fling + 18); api.say('A quick flick. Rows rush by, and the pictures have less time to arrive before you see them.'); }
            if (id === 'cdn') clearImages();
            if (id === 'api') {
              cut = !cut;
              if (!cut) { backoff = 1000; if (failed) retryAt = clk.t; }
              api.say(cut ? 'No connection. The rows already loaded keep scrolling, but no new page or picture arrives.' : 'The connection is back. The list picks up at the same cursor, so no post is missed or shown twice.', cut);
            }
          },
          scene(W, DD) {
            const g = geo3(W, DD), { w, pitch, scr, pw, pd, px, P3 } = g, items = [];
            items.push(edge3(PH, APIN, cut ? 'cut' : ''), edge3(PH, CDN, cut ? 'cut' : ''));
            items.push(node3(apiNode(), P3, w), node3(cdnNode(), P3, w));
            items.push({ t: 'tile', k: 'track', p: [px, 0.005, 0], s: [pw - 0.4, Math.min(DD - 0.6, scr + 2.8)], c: 'dim', o: 0.35 });
            items.push({ t: 'block', k: 'n-ph', p: [px, 0, 0], s: [pw, 0.18, pd], c: 'node', noPop: true, pick: true, pid: 'ph' });
            items.push({ t: 'tile', k: 'scr', p: [px, 0.185, 0], s: [pw - 0.25, scr], c: 'win' });
            const zTop = -scr / 2, { fv, lv } = win(), [ra, rb] = renderedRange(), rowW = pw - 0.5;
            const lo = Math.max(0, fv - 3), hi = Math.min(rows.length, lv + 3);
            for (let i = lo; i <= hi; i++) {
              const z = zTop + (i - s + 0.5) * pitch;
              if (i === rows.length) {
                if (pending || failed) items.push({ t: 'block', k: 'r-end', nofit: true, snap: true, p: [px, 0.19, z], s: [rowW, 0.1, pitch * 0.8], c: failed ? 'red' : 'act', label: failed ? 'Retry' : 'Loading...', onTop: true, pick: failed, pid: 'retry', fs: 0.2 });
                continue;
              }
              const r = rows[i], on = i >= fv && i <= lv;
              if (i >= ra && i <= rb) {
                const lab = virt ? `Post ${i + 1} / view ${i % (VIS + 1 + 2 * BUF)}` : `Post ${i + 1}`;
                items.push({ t: 'block', k: 'r-' + i, nofit: true, snap: true, p: [px, 0.19, z], s: [rowW, 0.1, pitch * 0.8], c: on ? 'node' : 'def', label: lab, onTop: true, fs: Math.min(0.19, (rowW - 0.9) / (lab.length * 0.56)) });
                items.push({ t: 'block', k: 'im-' + i, nofit: true, snap: true, p: [px + rowW / 2 - 0.27, 0.19, z], s: [0.3, 0.16, 0.3], c: r.img === 2 ? 'gold' : 'dim', glow: r.img === 2 && on, plain: true });
              } else items.push({ t: 'tile', k: 'g-' + i, nofit: true, snap: true, p: [px, 0.19, z], s: [rowW, pitch * 0.8], c: 'dim', o: 0.7 });
            }
            const above = virt ? Math.max(0, ra) : 0, below = Math.max(0, rows.length - 1 - rb);
            const tx = px - pw / 2 - 0.2;
            items.push({ t: 'text', k: 'ab', nofit: true, p: [tx, 0.02, -pd / 2 + 0.2], text: virt ? `${above} above: data only` : `${fv} above: still rendered`, size: 0.2, c: virt ? 'muted' : 'red', flat: true, ax: 'right' });
            items.push({ t: 'text', k: 'be', nofit: true, p: [tx, 0.02, pd / 2 - 0.2], text: `${below} loaded below`, size: 0.2, c: 'muted', flat: true, ax: 'right' });
            items.push({ t: 'text', k: 'ph-l', nofit: true, p: [tx, 0.02, 0], text: 'Phone screen', size: 0.24, c: 'slate', flat: true, ax: 'right' });
            return { items };
          },
          packets: (W, DD) => net.pk3(geo3(W, DD).P3),
          draw(W, H) {
            const g = geo2(W, H), { w, pitch, scr, pw, px, py, top, P } = g;
            let o = line(P(PH), P(APIN), cut ? 'cut' : '') + line(P(PH), P(CDN), cut ? 'cut' : '');
            o += `<g data-id="ph"><rect class="panel" x="${(px - pw / 2).toFixed(1)}" y="${(top - 28).toFixed(1)}" width="${pw.toFixed(1)}" height="${(scr + 56).toFixed(1)}" rx="20"/>`;
            o += `<rect class="slot" x="${(px - pw / 2 + 8).toFixed(1)}" y="${top.toFixed(1)}" width="${(pw - 16).toFixed(1)}" height="${scr.toFixed(1)}" rx="4"/>`;
            const { fv, lv } = win(), [ra, rb] = renderedRange(), rw = pw - 34;
            const lo = Math.max(0, fv - 6), hi = Math.min(rows.length, lv + 6);
            for (let i = lo; i <= hi; i++) {
              const y = top + (i - s) * pitch + 2, h = pitch - 4;
              if (y < 4 || y + h > H - 4) continue;
              const x = px - rw / 2;
              if (i === rows.length) {
                if (pending || failed) o += `<g data-id="retry"><rect class="${failed ? 'slot-ev' : 'f-act'}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${rw.toFixed(1)}" height="${h.toFixed(1)}" rx="5"/>` + T(px, y + h / 2 + 5, failed ? 'Retry' : 'Loading...', failed ? 'pl' : 'on', 'middle', failed ? 'fill:var(--red);cursor:pointer' : 'font-weight:600') + '</g>';
                continue;
              }
              const on = i >= fv && i <= lv;
              if (i >= ra && i <= rb) {
                o += `<rect class="cl cl-def" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${rw.toFixed(1)}" height="${h.toFixed(1)}" rx="5"${on ? '' : ' opacity=".55"'}/>`;
                o += `<rect class="${rows[i].img === 2 ? 'f-act' : 'f-dim'}" x="${(x + rw - h + 2).toFixed(1)}" y="${(y + 3).toFixed(1)}" width="${(h - 6).toFixed(1)}" height="${(h - 6).toFixed(1)}" rx="3"/>`;
                o += T(x + 10, y + h / 2 + 5, virt ? `Post ${i + 1}  (view ${i % (VIS + 1 + 2 * BUF)})` : `Post ${i + 1}`, '', 'start');
              } else o += `<rect class="cl cl-dim" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${rw.toFixed(1)}" height="${h.toFixed(1)}" rx="5"/>` + T(x + 10, y + h / 2 + 5, `Post ${i + 1}: data only`, 'mut', 'start');
            }
            const lx = px - pw / 2 - 10;
            o += T(lx, top + 14, virt ? `${Math.max(0, ra)} above` : `${fv} above`, virt ? 'mut' : 'pl', 'end', virt ? '' : 'fill:var(--red)') + T(lx, top + 30, virt ? 'data only' : 'still rendered', 'mut', 'end');
            o += T(lx, top + scr - 18, `${Math.max(0, rows.length - 1 - rb)} below`, 'mut', 'end') + T(lx, top + scr - 2, 'loaded', 'mut', 'end');
            o += `<rect x="${(px - pw / 2 + 8).toFixed(1)}" y="${top.toFixed(1)}" width="${(pw - 16).toFixed(1)}" height="${scr.toFixed(1)}" rx="4" style="fill:none;stroke:var(--slate);stroke-width:2.5"/>`;
            o += T(lx, top + scr / 2 + 5, 'Phone screen', 'nl', 'end', 'fill:var(--slate)');
            o += '</g>' + box(apiNode(), P(APIN), w) + box(cdnNode(), P(CDN), w);
            return o + net.draw(P);
          },
          stats() {
            const [a, b] = renderedRange(), rendered = Math.max(0, b - a + 1), mem = memMB(), dr = frames ? dropped / frames : 0;
            return `<div class="kpis">${kpi('Rows rendered', `${rendered} of ${rows.length}`, !virt && rows.length > 60 ? 'bad' : '')}${kpi('Memory (est.)', Math.round(mem) + ' MB', mem > 150 ? 'bad' : '')}${kpi('Page requests', reqs + (lost ? `, ${lost} lost` : ''))}${kpi('Image requests', imgReqs)}${kpi('Blank images seen', blank, blank ? 'bad' : '')}${kpi('Spinner shown', (loadT / 1000).toFixed(1) + ' s', loadHits ? 'bad' : '')}${kpi('Dropped frames (est.)', Math.round(dropped), dr > .05 ? 'bad' : '')}${kpi('Next cursor', cursor || 'none')}</div>
              <h3>Frame time vs 60 Hz budget</h3>${meter('Per frame', frameMs / 33.4, frameMs.toFixed(1) + ' ms', frameMs > 16.7)}${meter('Budget', 0.5, '16.7 ms')}
              <p class="note">${virt ? `About ${VIS + 1 + 2 * BUF} row views were created once and are reused for every post.` : 'Every loaded row still has a view, so layout work and memory keep growing.'} Network times are slowed down for the animation.</p>`;
          }
        };
      }
    },
    body: `<h2>A list that never ends</h2>
      <p>A feed looks simple: a list of posts that loads more as you scroll. It is a favourite interview question because it touches rendering, networking, caching and memory at once. The same ideas apply on the web and in native apps, only the names change.</p>
      <h3>Only render what is on screen</h3>
      <p>A phone shows maybe 6 to 10 rows at a time. If you create a view for every loaded row, a user who scrolls through 500 posts holds 500 views and their decoded images in memory, and every layout pass gets slower. <b>List virtualization</b> keeps views only for the visible rows plus a small buffer, and reuses the views that scroll off one end for the rows coming in at the other.</p>
      <ul><li><b>Android:</b> <code>RecyclerView</code> recycles view holders through a pool. In Jetpack Compose, <code>LazyColumn</code> composes only the items near the screen.</li><li><b>iOS:</b> <code>UITableView</code> and <code>UICollectionView</code> reuse cells through <code>dequeueReusableCell</code>. In SwiftUI, <code>List</code> and <code>LazyVStack</code> create rows lazily.</li><li><b>Web:</b> the DOM has no built-in recycling, so libraries such as react-window or TanStack Virtual render a window of rows inside a tall spacer. CSS <code>content-visibility: auto</code> lets the browser skip rendering off-screen sections.</li></ul>
      <p>Give every item a stable key, such as the post ID, so the list can tell an insert from a move and keep scroll position. Rows of different heights need measuring and caching, or an estimate that is corrected after the row renders, or the scrollbar jumps.</p>
      <h3>Paginate with a cursor</h3>
      <p>Offset pagination (<code>?offset=40&amp;limit=20</code>) breaks on a live feed. If three posts are added at the top while you read, the next page repeats three posts you already saw; deletions make you skip some. The database also walks past every skipped row, so deep pages get slow. <b>Cursor pagination</b> returns an opaque <code>next_cursor</code> that encodes where the last page ended, for example the last post's timestamp and ID. The next request asks for 20 items after that cursor. It is stable when items are added and uses an index seek. The server builds the cursor; the client just sends it back.</p>
      <h3>Load before the user gets there</h3>
      <p>Request the next page while the user is still a few rows from the end. Android's Paging library calls this <code>prefetchDistance</code> and sets it to one page by default. Too small and users see a spinner; too large and you spend data on posts nobody reads. Images matter more than JSON. Prefetch images for the next few rows (<code>UICollectionViewDataSourcePrefetching</code> on iOS, loaders such as Glide, Coil, Kingfisher or Nuke, preload hints on the web), and ask the CDN for a size that matches the view, not the original upload. Keep decoded images in a size-limited memory cache and the downloaded bytes in a disk cache.</p>
      <h3>Failure and smoothness</h3>
      <ul><li>When a page fails, show a retry row at the end, retry with backoff, and keep every row already loaded.</li><li>At 60 Hz each frame has 16.7 ms; at 120 Hz only 8.3 ms. Binding a row must be cheap: no JSON parsing, image decoding or text measuring on the main thread.</li><li>Cache the first page on disk so a cold start shows content at once, then refresh. Show new posts as a "new posts" pill instead of pushing the list down under the user's thumb.</li><li>Save the scroll position and the cursor so the user comes back to the same place after rotation or after the OS kills the app in the background.</li></ul>
      <h3>What interviewers look for</h3>
      <p>Start with the API (<code>GET /feed?after=cursor&amp;limit=20</code> returning items and <code>next_cursor</code>), then the client layers: a repository that merges the disk cache and the network, a paging component, and a virtualized list. Then talk numbers: page size, prefetch distance, image sizes, memory budget, and what happens on a slow or flaky network.</p>
      <p class="key">An infinite feed stays fast when three things are bounded: the number of views (virtualization), the memory for images (a sized cache), and the wait at the end of the list (cursor pages fetched ahead of time).</p>`,
    table: { title: 'Pagination styles compared', head: ['Style', 'Request', 'Stable when posts are added', 'Deep pages', 'Jump to page N'], rows: [['Offset', '?offset=40&limit=20', 'no: repeats or gaps', 'slow: skipped rows are scanned', 'yes'], ['Page number', '?page=3', 'no', 'slow', 'yes'], ['Cursor (keyset)', '?after=<cursor>&limit=20', 'yes', 'fast: index seek', 'no']] },
    practice: { title: 'Questions to answer out loud', items: ['Design the home feed of a photo-sharing app for mobile and web. What does the API return, and what does the client cache?', 'Why does offset pagination show duplicate posts on a busy feed, and how does a cursor fix it?', 'Users on slow networks see blank image squares while scrolling. Name three changes that would help.', 'How do you show new posts that arrive while the user is halfway down the feed without losing their place?'] },
    code: {
      title: 'Cursor paging into a lazy list', lang: 'kotlin', src: `
class FeedSource(private val api: FeedApi) : PagingSource<String, Post>() {
    override suspend fun load(params: LoadParams<String>): LoadResult<String, Post> =
        try {
            // key is the opaque cursor from the last page; null means "from the top"
            val page = api.feed(after = params.key, limit = params.loadSize)
            LoadResult.Page(data = page.items, prevKey = null, nextKey = page.nextCursor)
        } catch (e: IOException) {
            LoadResult.Error(e)                  // the list shows a retry row
        }

    override fun getRefreshKey(state: PagingState<String, Post>): String? = null
}

val feed = Pager(PagingConfig(pageSize = 20, prefetchDistance = 10)) { FeedSource(api) }
    .flow.cachedIn(viewModelScope)

@Composable
fun FeedList(items: LazyPagingItems<Post>) {
    LazyColumn {                                 // composes only rows near the screen
        items(count = items.itemCount, key = items.itemKey { it.id }) { i ->
            val post = items[i]
            if (post != null) PostRow(post) else PostPlaceholder()
        }
    }
}` }
  }));
})();
