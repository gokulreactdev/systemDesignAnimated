/* Beginner-friendly extras for the mobile app system design lessons, part 1: plain strings only. */
export default {
  'mob-architecture': {
    tldr: 'Split the app into layers: the screen draws state, a ViewModel holds it, a repository fetches it, and the local database is the one source of truth. Events go up, state comes down.',
    analogy: 'Think of a restaurant. Diners (the screen) only order and eat. The waiter (ViewModel) remembers the table. The kitchen (repository) cooks from the pantry (database), and a supplier (server) restocks the pantry.',
    ideas: [
      { t: 'Events up, state down', d: 'The screen never changes data itself. It sends events such as "refresh" and redraws whenever new state arrives. One path for changes makes bugs easy to trace.' },
      { t: 'One source of truth', d: 'The local database owns the data. The network only refreshes the database, and the database pushes changes to the screen, so the app still works offline.' },
      { t: 'Rotation versus process death', d: 'On Android a rotation rebuilds the screen but keeps the ViewModel. When the OS kills a background app, all memory is gone on both Android and iOS.' },
      { t: 'Saved state for small things', d: 'The OS keeps a small bundle for you across process death: query text, selected tab, an item ID. Keep it tiny; the data itself belongs in the database.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are events and requests going out: a tap, a load, a GET to the server.' },
      { c: 'slate', t: 'Slate blue balls are state and data coming back toward the screen.' },
      { c: 'gold', t: 'Gold balls are writes: saving server data to the database, or the query to saved state.' },
      { c: 'muted', t: 'The shaded area is the app process. Everything inside it lives in memory and dies when the process is killed.' }
    ],
    walk: [
      'The screen opens and sends an open event to the ViewModel, which asks the repository.',
      'The repository reads the local database, and the list appears at once from disk.',
      'At the same time it fetches from the server and saves the answer into the database.',
      'The database emits the change, and the new version flows up to the screen.',
      'Rotate: the ViewModel answers from memory, with no database read and no network call.',
      'Kill the process: only the database and saved state survive, and the screen is rebuilt from them.'
    ],
    try: [
      'Press Rotate screen twice. Network calls and DB reads do not move. Then pick "the screen object" and rotate again: both counters go up.',
      'Untick Save query in saved state, then press Kill app process. The search text comes back empty and State lost goes up.',
      'Untick Network on and press Tap refresh. The fetch fails, but the screen keeps showing the database version.'
    ],
    complexity: [
      ['Saved state size', 'keep under about 50 KB'],
      ['Rotation with a ViewModel', '0 extra reads or calls'],
      ['Repositories', 'one per kind of data'],
      ['Process death', 'memory lost, disk kept']
    ],
    pitfalls: [
      'Putting fetching, caching and drawing in one Activity or view controller. It loses state on every rebuild and cannot be tested.',
      'Showing network results directly on screen. Write them to the database first, so there is one source of truth and offline still works.',
      'Saving big objects such as lists or images in saved state. Save an ID and reload the rest from the database.'
    ],
    quiz: [
      { q: 'On Android, what survives a screen rotation but not process death?', options: ['The local database', 'A ViewModel', 'Saved state', 'The server copy'], a: 1, why: 'A ViewModel outlives the rebuilt screen during a configuration change, but it lives in memory, so process death destroys it.' },
      { q: 'In unidirectional data flow, how does a tap change what is on screen?', options: ['The view edits the data directly', 'The server pushes new pixels', 'The tap is sent up as an event and new state flows back down', 'The database redraws the view'], a: 2, why: 'Events go up to the state holder; it updates state, and the UI redraws from that state.' },
      { q: 'Why should the repository save network results into the database first?', options: ['The database is the single source of truth, so the UI and offline mode see the same data', 'Databases are faster than memory', 'The network cannot return JSON', 'It saves battery on every tap'], a: 0, why: 'The UI observes the database. Writing there first keeps one source of truth and makes offline reads work.' },
      { q: 'What should you put in saved state such as SavedStateHandle or @SceneStorage?', options: ['The whole list of results', 'Downloaded images', 'The login password', 'Small values such as the query text or an item ID'], a: 3, why: 'Saved state is small and serialized. Store just enough to reload the rest from the database.' }
    ]
  },

  'mob-offline': {
    tldr: 'An offline-first app saves every edit to its local database at once and queues it in an outbox. A sync job sends the outbox when there is a network and pulls changes, and a policy settles conflicting edits.',
    analogy: 'It is like writing cheques in a notebook while on a hike. You note each one right away, and when you reach town you hand the stack to the bank, which sorts out anything that clashes with what your partner spent.',
    ideas: [
      { t: 'Write locally first', d: 'The edit goes into the phone database immediately, so the screen updates with no waiting and works with no signal.' },
      { t: 'The outbox', d: 'Each edit is also stored as a change record. A sync job sends these in batches and deletes them only after the server confirms.' },
      { t: 'Conflicts', d: 'Two edits conflict when both started from the same version of an item. The server needs a rule to decide what survives.' },
      { t: 'Choose a policy per data type', d: 'Last write wins is simple but drops edits. Merge per field keeps edits to different fields. Notes may need to ask the user or use CRDTs.' }
    ],
    read: [
      { c: 'red', t: 'Red balls carry changes from a phone to the server, or a request to pull what changed.' },
      { c: 'slate', t: 'Slate blue balls are acknowledgements from the server. Only then does the phone clear those outbox entries.' },
      { c: 'gold', t: 'Gold balls carry changes down to the other phone. Gold rows and gold cubes are edits still waiting in an outbox.' },
      { c: 'red', t: 'A red dashed link means that phone is offline. A red flash on a server row marks a conflict.' }
    ],
    walk: [
      'A phone edits an item: the row changes at once and turns gold because it is pending.',
      'The phone pushes its outbox to the server as a batch of changes.',
      'The server applies them, raises the revision, and sends an ack back.',
      'The server sends the change down to the other phone, which updates its list.',
      'While a phone is offline its outbox grows; on reconnect it pushes, then pulls everything it missed.',
      'If both phones edited the same item, the policy decides which edit survives.'
    ],
    try: [
      'Tick Phone A offline and wait about 15 seconds. Watch its outbox grow and the "Items that differ" count rise, then untick it and time the catch-up.',
      'With Last write wins, press Both edit Milk a few times. Edits lost goes up. Switch to Merge per field and repeat: the rename and the tick both survive.',
      'Choose Server wins, take Phone B offline, edit on both, then reconnect B. Its late edits are rejected and it takes the server copy.'
    ],
    complexity: [
      ['Local edit latency', 'a few ms, no network'],
      ['Outbox entry', 'deleted only after the server ack'],
      ['Server work per change', 'apply once per change ID'],
      ['Conflict', 'two edits from the same base version']
    ],
    pitfalls: [
      'Using phone clocks for last write wins. Clocks drift by minutes; use server revisions or hybrid logical clocks.',
      'Deleting rows locally without a tombstone. The other device never hears about the delete and brings the item back.',
      'Retrying a batch without change IDs. If the ack was lost, the server applies the same edits twice.'
    ],
    quiz: [
      { q: 'Phone A renames an item while Phone B ticks it, both from the same version. Which policy keeps both edits?', options: ['Last write wins', 'Server wins', 'Merge per field', 'Delete both'], a: 2, why: 'With a version per field, the title edit and the done edit touch different fields, so both are kept.' },
      { q: 'The server applied a batch but the ack was lost, so the phone sends it again. What prevents double application?', options: ['A unique ID on every change that the server remembers', 'Sending it more slowly', 'Turning off the outbox', 'Using a bigger batch'], a: 0, why: 'The server records change IDs it has applied and skips repeats, so a resend is harmless.' },
      { q: 'Why is last write wins risky with device timestamps?', options: ['It never converges', 'It needs a CRDT library', 'It only works on Wi-Fi', 'Phone clocks can be wrong, so the wrong edit may win, and the losing edit is dropped silently'], a: 3, why: 'Clock skew can make an older edit look newer, and the overwritten edit is lost without telling anyone.' },
      { q: 'What does the outbox hold?', options: ['Messages from other users', 'Local changes that the server has not confirmed yet', 'Images waiting to download', 'Crash reports'], a: 1, why: 'Each local edit is queued as a change record until the server acknowledges it.' }
    ]
  },

  'mob-network': {
    tldr: 'Mobile networks drop packets and stall. Give every call a timeout, retry with exponential backoff and jitter, use idempotency keys so retries are safe, batch background traffic, and cache images.',
    analogy: 'It is like calling a busy shop on a bad line. If the call drops you wait a bit longer each time before redialling, and you quote your order number so they do not make your order twice.',
    ideas: [
      { t: 'Timeouts', d: 'A request with no deadline can hang forever. A timeout turns silence into a failure you can handle, but it does not prove the server did nothing.' },
      { t: 'Backoff with jitter', d: 'Wait longer after each failure, and pick a random wait up to that limit, so thousands of phones do not retry in the same instant.' },
      { t: 'Idempotency keys', d: 'Send one unique key per payment and reuse it on every retry. The server replays its saved answer instead of charging again.' },
      { t: 'Batch for the battery', d: 'The radio stays at high power for seconds after each transfer. Sending small requests together lets it sleep in between.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests going out: payments, image loads and cache lookups.' },
      { c: 'slate', t: 'Slate blue balls are responses coming back, labelled paid, replayed, memory or disk.' },
      { c: 'gold', t: 'Gold balls are batched analytics events. Gold image tiles on the phone came from the network.' },
      { c: 'red', t: 'Red balls with an outline were lost, timed out or had no signal. The radio block glows red at high power.' }
    ],
    walk: [
      'The app sends a payment through the mobile network to the API server.',
      'Sometimes the request or the reply is lost, and the timeout fires.',
      'The app waits with backoff and tries again with the same idempotency key.',
      'The server sees the key, replays its answer, and counts a duplicate prevented.',
      'Images check memory first, then disk, and only then the CDN.',
      'Analytics wait in a queue and ride along with the next request.'
    ],
    try: [
      'Choose Slow 3G, untick Idempotency keys and press Pay now every few seconds. Double charges soon rises. Tick keys again and Duplicates prevented rises instead.',
      'Choose Flapping and untick Jitter. Watch the server load chart spike when the signal returns. Tick Jitter to flatten it.',
      'On 4G, untick Batch analytics and watch Radio on climb toward 100%. Untick Image cache and watch Data used grow fast.'
    ],
    complexity: [
      ['Backoff waits', '0.5, 1, 2, 4 s, capped'],
      ['Retry attempts', '3 to 5, at one layer only'],
      ['LTE radio tail', 'about 10 s per transfer'],
      ['Idempotency key', 'one per operation, kept 24 h or more']
    ],
    pitfalls: [
      'Creating a new idempotency key on each retry. Then every retry looks like a new payment.',
      'Retrying at several layers. Three layers that each retry 3 times turn one failure into 27 requests.',
      'Sending each analytics event on its own. Each one wakes the radio and pays the full tail of battery.'
    ],
    quiz: [
      { q: 'Why does batching small requests save battery on cellular?', options: ['Each transfer keeps the radio at high power for a tail of seconds, so fewer transfers mean less radio time', 'Batches are compressed by the radio', 'The CPU is faster with batches', 'Batches skip TLS'], a: 0, why: 'The radio stays at high power after each transfer. Grouping transfers lets it reach low power between them.' },
      { q: 'In what order does a good image loader look for an image?', options: ['Network, disk, memory', 'Disk, network, memory', 'Only the network', 'Memory, then disk, then network'], a: 3, why: 'Memory is fastest, disk is next, and the network is slowest and costs data and battery.' },
      { q: 'Why add jitter to exponential backoff?', options: ['To make each request smaller', 'To spread out retries from many clients so they do not hit the server at once', 'To encrypt the request', 'To skip the timeout'], a: 1, why: 'Without randomness, clients that failed together retry together and create a spike just as the server recovers.' },
      { q: 'A payment request times out. What is true?', options: ['The server definitely did not charge', 'The card is blocked', 'The server may have charged, so a retry must reuse the same idempotency key', 'The app should create a new key and try again'], a: 2, why: 'A timeout only means no reply arrived. The work may be done, so the retry must be recognisable as the same operation.' }
    ]
  }
};
