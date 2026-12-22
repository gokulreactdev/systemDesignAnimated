/*
  Guided tours: each simulation is shown as a few steps that work its real controls.
  t     short title           d      one sentence: what to watch
  set   { control: value }    press  buttons to press, or [button, delay ms]
  click node to click         at     key of the 3D item to frame in gold
  sec   seconds before the tour moves on (default 10)
  keep  the step carries on from the stage as it is, even if the reader has changed something (others then start fresh)
  chain the step continues the one before it, so jumping here plays that one first (true, or ms to wait)
  `npm run check` verifies that every control, option and node named here exists.
*/
export const TOURS = {
  'request-journey': [
    { t: 'Cold start', d: 'Nothing is remembered yet, so the request visits every stop.', at: 'n-br', sec: 14 },
    { t: 'Ask again', d: 'DNS and the cache remember the answer now, so two stops are skipped.', set: { dns: true, cache: true }, press: ['go'], at: 'n-ca', sec: 12 },
    { t: 'Forget the data', d: 'The cache is empty, so the app goes on to the database and keeps a copy.', set: { cache: false }, press: ['go'], at: 'n-db', sec: 13 },
    { t: 'Forget the address', d: 'Only the DNS lookup is extra this time: about 40 ms more.', set: { dns: false, cache: true }, press: ['go'], at: 'n-dns', sec: 12 }
  ],
  'load-balancing': [
    { t: 'Take turns', d: 'Round robin deals requests out like cards, even to slow Server 4.', at: 'n-s3', sec: 12 },
    { t: 'Pick the least busy', d: 'Each request now goes to the server with the fewest open ones. The gold pile shrinks.', set: { algo: 'lc' }, at: 'n-lb', sec: 12 },
    { t: 'A server crashes', d: 'Traffic flows around it as soon as the balancer notices.', click: 's1', at: 'n-s1', chain: 4000 },
    { t: 'Rush hour', d: 'Twice the requests. See how high the gold queues get.', set: { rate: 10 }, at: 'n-u' },
    { t: 'Pin users to servers', d: 'IP hash always sends the same user to the same server, so the load is uneven.', set: { algo: 'hash', rate: 5 }, at: 'n-lb' }
  ],
  caching: [
    { t: 'Look here first', d: 'A hit comes straight back. A miss goes on to the database.', at: 'n-ca' },
    { t: 'One tiny slot', d: 'Almost everything misses now, and the database does the work.', set: { cap: 1 }, at: 'n-db' },
    { t: 'Eight slots', d: 'The popular keys all fit, so the database gets a rest.', set: { cap: 8 }, at: 'n-ca' },
    { t: 'Flush it', d: 'Empty again: every request misses until the cache warms up.', press: ['flush'], at: 'n-db' },
    { t: 'No favourites', d: 'When every key is equally likely, 4 slots for 10 keys catch only about 40%.', set: { cap: 4, dist: 'uniform' }, at: 'n-ca', sec: 12 }
  ],
  cdn: [
    { t: 'Copies near people', d: 'Each city reads from an edge server close by.', at: 'n-e0' },
    { t: 'Purge the copies', d: 'The edges are empty, so files make gold trips from the origin again.', press: ['purge'], at: 'n-o' },
    { t: 'Short memory', d: 'Files expire after 2 seconds, so edges keep going back for more.', set: { ttl: 2 }, at: 'n-e1' },
    { t: 'Switch it off', d: 'Now every request from Sydney crosses the world to Virginia.', set: { cdn: false, ttl: 10 }, at: 'n-u3' }
  ],
  replication: [
    { t: 'One writer, many readers', d: 'Writes go to the primary. Gold copies flow on to the replicas.', at: 'n-d0' },
    { t: 'Slow copies', d: 'Readers reach a replica before the copy does, and get an old version.', set: { lag: 3000 }, at: 'n-r', sec: 12 },
    { t: 'Crash the primary', d: 'A replica takes over. Writes that were never copied are gone.', press: ['w', ['kill', 900]], at: 'n-d0', sec: 12 },
    { t: 'Wait for the copies', d: 'Synchronous writes are slower, but a crash loses nothing that was confirmed.', set: { mode: 'sync', lag: 1250 }, at: 'n-w' }
  ],
  'consistent-hashing': [
    { t: 'Keys on a ring', d: 'Each key belongs to the first server clockwise from it.' },
    { t: 'Add a server', d: 'Only the keys just before it move. They flash white.', press: ['add'] },
    { t: 'Remove a server', d: 'S3 leaves. Its keys go to the next server along, and the rest stay put.', click: 'srv-S3' },
    { t: 'Many points each', d: 'With 50 points per server, the shares even out.', set: { v: '50' } }
  ],
  'message-queue': [
    { t: 'Drop it and go', d: 'Producers leave messages here and never wait for the work.', set: { rate: 1 }, at: 'n-q' },
    { t: 'Traffic spike', d: 'Thirty messages land at once. The queue swells, and nothing is lost.', press: ['spike'], at: 'n-q' },
    { t: 'Add workers', d: 'Five consumers work through the pile much faster than two.', set: { n: 5, rate: 2 }, at: 'n-c0', sec: 14 },
    { t: 'A worker crashes', d: 'A message it had not finished returns to the queue for someone else.', set: { n: 2, rate: 2 }, click: 'c0', at: 'n-c0', sec: 12, chain: 6000 },
    { t: 'Too few hands', d: 'Work arrives faster than it leaves, so the wait keeps growing.', set: { n: 1, rate: 5 }, at: 'n-q' }
  ],
  'rate-limiting': [
    { t: 'Spend a token', d: 'Each request takes one gold token. Tokens refill at a steady pace.', at: 'n-l' },
    { t: 'Send a burst', d: 'Saved tokens let the first few through. The rest are turned away.', press: ['burst'], at: 'n-l' },
    { t: 'Bigger bucket', d: 'Let 20 tokens pile up first, and nearly the whole burst gets in.', set: { cap: 20, crate: 0 }, press: [['burst', 5000]], at: 'n-l', sec: 12 },
    { t: 'Fixed window', d: 'A plain counter. It resets every second, as the gold bar shows.', set: { algo: 'fixed', cap: 8, crate: 8 }, at: 'n-l' },
    { t: 'Sliding window', d: 'It looks back over the last second, so no burst sneaks past a reset.', set: { algo: 'sliding' }, at: 'n-l' }
  ],
  'cap-theorem': [
    { t: 'Two copies', d: 'Client 1 writes to Node A, and A passes the value on to B.', press: ['w'], at: 'n-a' },
    { t: 'Cut the cable', d: 'Both nodes are running, but they cannot reach each other.', set: { part: true }, at: 'n-b', sec: 7 },
    { t: 'Stay correct', d: 'CP: Node A refuses the write so the copies never differ.', set: { mode: 'CP' }, press: ['w'], at: 'n-a' },
    { t: 'Stay open', d: 'AP: Node A accepts it, then Client 2 reads an old value from B.', set: { mode: 'AP' }, press: ['w', ['r', 3000]], at: 'n-b' },
    { t: 'Reconnect', d: 'The cable is back, and both nodes settle on the same value.', set: { part: false }, at: 'n-b', chain: true }
  ],
  'circuit-breaker': [
    { t: 'All healthy', d: 'A checkout travels through Orders to Payments and back.', at: 'n-or' },
    { t: 'Payments hangs', d: 'With no breaker, stuck calls fill Orders, then the Gateway.', set: { br: false, fail: true }, at: 'n-py', sec: 16 },
    { t: 'Add a breaker', d: 'After three timeouts it opens. Calls fail fast and browsing recovers.', set: { br: true }, at: 'brk', sec: 16 },
    { t: 'Payments recovers', d: 'One trial call gets through, and the breaker closes again.', set: { fail: false }, at: 'brk', sec: 14, chain: 12000 }
  ],
  'url-shortener': [
    { t: 'Make a short link', d: 'The counter hands out a number, and base 62 turns it into a short code.', press: ['short'], at: 'n-id' },
    { t: 'Open it', d: 'First visit: the cache misses, so the database answers.', press: ['open'], at: 'n-db', chain: true },
    { t: 'Open it again', d: 'Second visit: the cache answers without the database.', press: ['open'], at: 'n-ca', chain: true },
    { t: 'The crowd arrives', d: 'Popular links stay in the 3-slot cache and spare the database.', set: { auto: true }, at: 'n-ca' }
  ],
  'web-rendering': [
    { t: 'Build in the browser', d: 'An almost empty page arrives, then the screen waits for code and data.', set: { strat: 'csr' }, at: 'n-br', sec: 13 },
    { t: 'Build on the server', d: 'Real HTML arrives, but only after the server has fetched the data.', set: { strat: 'ssr' }, at: 'n-app', sec: 13 },
    { t: 'Build beforehand', d: 'The finished page is already on the CDN: the quickest first paint.', set: { strat: 'ssg' }, at: 'n-cdn', sec: 13 },
    { t: 'Send it in pieces', d: 'A skeleton shows early, and the content streams in behind it.', set: { strat: 'stream' }, at: 'n-scr', sec: 13 },
    { t: 'Heavy JavaScript', d: 'On slow 3G, you can see the page long before you can click it.', set: { net: 'slow', js: 600 }, at: 'n-scr', sec: 16 }
  ],
  'web-critical-path': [
    { t: 'The slow page', d: 'A script in the head stops the parser, so nothing paints yet.', at: 'n-par', sec: 13 },
    { t: 'Defer the script', d: 'The parser keeps going, and the first paint comes sooner.', set: { script: 'defer' }, at: 'n-par', sec: 13 },
    { t: 'Keep the space', d: 'The image has a size now, so the text no longer jumps when it lands.', set: { dims: true }, at: 'n-scr', sec: 13 },
    { t: 'Free the main thread', d: 'With short tasks, a click is answered quickly.', set: { third: false, yld: true }, at: 'n-main', sec: 13 }
  ],
  'web-loading': [
    { t: 'One big file', d: 'A first visit downloads everything, uncompressed.', at: 'n-cdn', sec: 12 },
    { t: 'Squeeze it', d: 'Brotli shrinks the text files, so their bars get shorter.', set: { comp: 'br' }, at: 'n-cdn', sec: 12 },
    { t: 'Split it', d: 'Fetch only what this page needs, and leave the rest for later.', set: { bund: 'lazy', pre: true }, at: 'n-br', sec: 12 },
    { t: 'Come back later', d: 'Gold means no download: the file was already in the browser cache.', set: { visit: 'repeat' }, at: 'n-hc', sec: 11 },
    { t: 'After a release', d: 'Only the chunk that changed is downloaded again.', set: { visit: 'deploy' }, at: 'n-br', sec: 11 }
  ],
  'web-data': [
    { t: 'One answer, shared', d: 'Three components need the same post. One request feeds them all.', set: { err: 0 }, at: 'n-ca' },
    { t: 'No cache', d: 'Now three identical requests go out.', set: { cache: false }, press: ['open'], at: 'n-api' },
    { t: 'Tap Like', d: 'The count changes at once, before the server has answered.', set: { cache: true }, press: [['like', 2500]], at: 'n-pc' },
    { t: 'The server says no', d: 'Most likes are rejected now, and the count rolls back.', set: { err: 80 }, press: ['like', ['like', 4000]], at: 'n-api', sec: 12 },
    { t: 'Old first, then fresh', d: 'The sidebar shows its old copy at once and refreshes behind it.', set: { stale: 0, err: 0 }, click: 'sb', at: 'n-sb' }
  ],
  'web-realtime': [
    { t: 'Keep asking', d: 'Short polling asks every 3 seconds, even when there is no news.', set: { m: 'short' }, at: 'n-c' },
    { t: 'Ask and wait', d: 'Long polling: the server holds the question until it has an answer.', set: { m: 'long' }, at: 'n-s' },
    { t: 'Just listen', d: 'Server-sent events: one open stream, and news arrives as it happens.', set: { m: 'sse' }, at: 'n-s' },
    { t: 'Talk both ways', d: 'A WebSocket carries your messages on the same open line.', set: { m: 'ws' }, press: [['send', 2500]], at: 'n-c' },
    { t: 'Lose the line', d: 'The browser waits longer before each retry, then catches up.', press: ['drop'], at: 'n-c', sec: 14 }
  ],
  'web-typeahead': [
    { t: 'A request per key', d: 'Slow answers arrive late and overwrite newer ones.', at: 'n-in', sec: 12 },
    { t: 'Wait for a pause', d: 'Debounce sends a request only when the typing stops.', set: { deb: 300 }, at: 'n-in', sec: 12 },
    { t: 'Cancel the old ones', d: 'Answers to old text can no longer reach the list.', set: { mode: 'abort' }, at: 'n-api', sec: 12 },
    { t: 'Remember answers', d: 'A word typed before is answered from the cache, in gold.', set: { cache: true, min: 2 }, at: 'n-ca', sec: 22 }
  ],
  'mob-architecture': [
    { t: 'Local first', d: 'The screen shows the local database, then the server refreshes it.', at: 'n-db' },
    { t: 'Rotate the phone', d: 'The ViewModel survives, so nothing is loaded again.', press: ['rot'], at: 'n-vm' },
    { t: 'The wrong home', d: 'State kept in the screen dies with it, so everything loads again.', set: { hold: 'screen' }, press: [['rot', 800]], at: 'n-ui' },
    { t: 'The app is killed', d: 'Saved state brings the search text back.', set: { hold: 'vm' }, press: [['kill', 800]], at: 'n-ss' },
    { t: 'No signal', d: 'The refresh fails, but the list is still on the screen.', set: { net: false }, press: [['ref', 800]], at: 'n-db' }
  ],
  'mob-offline': [
    { t: 'Save here first', d: 'Each edit lands on the phone at once, then goes to the server.', at: 'n-a' },
    { t: 'Phone A loses signal', d: 'Edits still work. They wait in the gold outbox.', set: { aoff: true }, at: 'n-a', sec: 15 },
    { t: 'Back online', d: 'The outbox empties, and the copies match again.', set: { aoff: false }, at: 'n-sv', chain: 7000 },
    { t: 'Two edits, one item', d: 'Last write wins, so one of the two edits disappears.', set: { pol: 'lww', auto: false }, press: ['both'], at: 'n-sv' },
    { t: 'Merge them', d: 'The new name and the tick box both survive.', set: { pol: 'merge' }, press: ['both'], at: 'n-sv' }
  ],
  'mob-network': [
    { t: 'One radio', d: 'Payments, pictures and analytics all share the same signal.', at: 'n-nw' },
    { t: 'Slow signal', d: 'Requests get lost, and the app waits longer before each retry.', set: { q: 'g3' }, press: ['pay'], at: 'n-nw', sec: 13 },
    { t: 'No order number', d: 'Without an idempotency key, a retry can charge twice.', set: { idem: false }, press: ['pay', ['pay', 4000]], at: 'n-srv', sec: 13 },
    { t: 'With an order number', d: 'The server spots a repeat and charges only once.', set: { idem: true }, press: ['pay', ['pay', 4000]], at: 'n-srv', sec: 13 },
    { t: 'A chatty app', d: 'No batching and no image cache: the radio hardly sleeps.', set: { q: 'lte', batch: false, cache: false }, at: 'radio' }
  ],
  'mob-push': [
    { t: 'Get an address', d: 'The phone gets a token, and your server sends pushes to it.', at: 'n-ps', sec: 12 },
    { t: 'Phone is offline', d: 'Ten messages arrive for it. The push service holds only the newest.', set: { dev: 'off' }, press: ['burst'], at: 'n-ps', sec: 11, chain: 5000 },
    { t: 'Back online', d: 'One notification shows up instead of ten.', set: { dev: 'fg' }, at: 'n-ph', chain: true },
    { t: 'Silent push', d: 'iOS allows only a few background wake-ups. The rest wait or expire.', set: { dev: 'bg', ptype: 'silent' }, at: 'n-ph', sec: 15 },
    { t: 'App removed', d: 'The old token is rejected, so your server deletes it.', set: { dev: 'fg', ptype: 'alert' }, press: ['uninst'], at: 'n-sv', sec: 12 }
  ],
  'mob-releases': [
    { t: 'Ship it', d: 'Version 4.3 waits for review, then reaches a few people at a time.', at: 'n-rv', sec: 16 },
    { t: 'It has a bug', d: 'Red squares are phones that crashed in the last day.', at: 'n-cr', sec: 12, keep: true },
    { t: 'Flip the switch', d: 'Turning the feature off remotely stops the crashes, with no new release.', set: { flag: false }, at: 'n-fl', sec: 14, keep: true },
    { t: 'Ship the fix', d: 'The next version goes through review and rolls out.', set: { bug: false }, press: ['ship'], at: 'n-st', sec: 16, keep: true },
    { t: 'Require the update', d: 'You can refuse old versions once the fix is out for everyone.', press: ['force'], at: 'n-st', keep: true }
  ],
  'mob-feed': [
    { t: 'Only what you see', d: 'Rows on screen have views. Everything else is just data.', at: 'n-ph' },
    { t: 'Scroll fast', d: 'There is less time to fetch each picture before it is on screen.', set: { speed: 12 }, at: 'n-cdn' },
    { t: 'No head start', d: 'Nothing is fetched early, so you scroll into blanks and spinners.', set: { speed: 5, pf: 0, net: '3g' }, at: 'n-api', sec: 12 },
    { t: 'Draw every row', d: 'No view is reused, so memory keeps climbing.', set: { virt: false, pf: 8, net: 'wifi', speed: 8 }, at: 'n-ph', sec: 12 }
  ]
};
