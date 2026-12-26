/* Beginner-friendly extras for the system design lessons: plain strings only. */
export default {
  'request-journey': {
    tldr: 'Loading a page is a chain of small trips: DNS, CDN, load balancer, app server, cache and database, and each one adds time you can measure.',
    analogy: 'It is like ordering at a big restaurant: you look up the address, grab the menu at the door, a host seats you, a waiter takes the order, and the kitchen checks the fridge before going to the store.',
    ideas: [
      { t: 'DNS finds the address', d: 'Your browser turns a name like shop.example.com into an IP address. The answer is cached for its time-to-live, so most visits skip this step.' },
      { t: 'Static files go to the CDN', d: 'Images and scripts come from an edge server near you, so your own servers never see that traffic.' },
      { t: 'Stateless app servers', d: 'The balancer can send you to any app server because none of them keeps your session in memory. That makes adding servers easy.' },
      { t: 'Cache before database', d: 'The app checks an in-memory cache first. A hit takes under a millisecond; a miss means a slower database query.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests travelling outward, away from the browser and toward the data.' },
      { c: 'slate', t: 'Blue balls are answers coming back toward the browser.' },
      { c: 'ink', t: 'The link that lights up is the hop happening right now. Each hop is added to the step list with its time.' },
      { c: 'muted', t: 'Small labels under DNS and Cache show whether they are cached, warm or cold.' }
    ],
    walk: [
      'The browser first asks DNS for the IP address of the site.',
      'Next it fetches scripts and images from the nearest CDN edge.',
      'It then opens a secure connection to the balancer and sends the API request.',
      'The balancer picks an app server, which asks the cache for the product.',
      'On a miss the app queries the database, then saves the row in the cache.',
      'The response travels back, and the panel shows the total time.'
    ],
    try: [
      'Press Send request with both boxes unticked, then press it again. The second run skips DNS and the database, and the total drops from about 150 ms to about 100 ms.',
      'Untick DNS answer cached only. You will see the extra trip to DNS and roughly 40 ms added to the total.',
      'Untick Product already in cache only. Watch the app go on to the database and then write the row back into the cache.'
    ],
    complexity: [
      ['DNS lookup, uncached', '20 to 120 ms'],
      ['Cache read in memory', 'under 1 ms'],
      ['Indexed database read', '1 to 10 ms'],
      ['Round trip across an ocean', '80 to 150 ms']
    ],
    pitfalls: [
      'Listing boxes without saying why each exists. For every step, say what it saves: DNS caching saves lookups, the CDN saves bandwidth, the cache saves database reads.',
      'Keeping user sessions in app server memory. Put them in a shared store so any server can handle any request.',
      'Setting a very long DNS time-to-live right before a migration. Users keep going to the old address until it expires, so lower it in advance.'
    ],
    quiz: [
      { q: 'What does DNS do in this journey?', options: ['Encrypts the connection', 'Turns a domain name into an IP address', 'Stores product data', 'Spreads requests across servers'], a: 1, why: 'DNS is the phone book of the internet: it maps names to IP addresses.' },
      { q: 'Why is the second request in the simulation faster?', options: ['The network got faster', 'The app server restarted', 'The DNS answer and the product are now cached', 'The CDN was turned off'], a: 2, why: 'Both caches were filled by the first request, so the DNS trip and the database query are skipped.' },
      { q: 'Why should app servers be stateless?', options: ['So any server can handle any request', 'So they use less CPU', 'So they do not need a database', 'So DNS works faster'], a: 0, why: 'With no session stored locally, the balancer can route each request anywhere and you can add servers freely.' },
      { q: 'In the simulation, where do images and scripts come from?', options: ['The database', 'The app server', 'The load balancer', 'A CDN edge near the user'], a: 3, why: 'Static files are served by the nearby CDN edge, which keeps that traffic off your servers.' }
    ]
  },

  'load-balancing': {
    tldr: 'A load balancer spreads incoming requests across many identical servers, so you can add capacity by adding machines and survive one of them failing.',
    analogy: 'It is like a host at a busy restaurant seating guests across several waiters, and skipping a waiter who has gone home sick.',
    ideas: [
      { t: 'Horizontal scaling', d: 'Instead of buying one bigger machine, you add more identical servers behind one address.' },
      { t: 'Health checks', d: 'The balancer regularly checks each server. A server that fails is taken out of the pool until it recovers.' },
      { t: 'Algorithms matter', d: 'Round robin ignores load, so a slow server builds a queue. Least connections sends work to whoever is least busy.' },
      { t: 'Sticky routing has a cost', d: 'Hashing by IP keeps a user on one server, which helps local caches but can leave the load uneven.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests flowing from users to the balancer and on to a server. Red balls labelled 503 or error are failures.' },
      { c: 'slate', t: 'Blue balls are responses heading back to users.' },
      { c: 'gold', t: 'Gold cubes stacked beside a server are requests waiting in that server\'s queue.' },
      { c: 'red', t: 'A glowing red server has more than three requests queued: it is overloaded.' },
      { c: 'muted', t: 'A dark server with a dashed red link is down and gets no traffic.' }
    ],
    walk: [
      'Users send requests to one address: the balancer.',
      'The balancer picks a server using the chosen algorithm.',
      'Each server works on two requests at a time; extra ones wait in its queue.',
      'Server 4 is slower, so with round robin its gold queue keeps growing.',
      'Finished responses travel back through the balancer to the users.'
    ],
    try: [
      'Leave Round robin on and watch Server 4 pile up gold cubes. Switch to Least connections and its queue drains while p95 response time drops.',
      'Click a server to crash it. Its in-flight requests fail, and the balancer stops sending it traffic. Click it again to bring it back.',
      'Pick IP hash and raise Requests / sec. Two servers get twice the share of the others, because users are pinned by hash, not by load.',
      'Untick Server 4 is slower. Now round robin works well, because every server is equally fast.'
    ],
    complexity: [
      ['Round robin state', 'one counter'],
      ['Least connections state', 'live count per server'],
      ['Power of two choices', 'nearly as good as least connections, little shared state'],
      ['Compare algorithms by', 'p95 latency, not the average']
    ],
    pitfalls: [
      'Forgetting the balancer can fail too. Run a pair with a floating IP, or several behind DNS or anycast.',
      'Health checks that only test whether the process is alive. Check that the server can actually serve, for example reach its database.',
      'Using sticky sessions to hide state on servers. It makes deploys and scaling harder; move state to a shared store instead.'
    ],
    quiz: [
      { q: 'One server is slower than the rest. Which algorithm adapts automatically?', options: ['Round robin', 'Least connections', 'IP hash', 'Random'], a: 1, why: 'Least connections sends each request to the server with the fewest in progress, so the slow one gets less.' },
      { q: 'What happens when a health check fails?', options: ['The balancer restarts', 'All requests fail', 'The server is removed from the pool', 'Traffic doubles on that server'], a: 2, why: 'The balancer stops routing to the unhealthy server until it passes checks again.' },
      { q: 'What is a downside of IP hash routing?', options: ['Load can be uneven across servers', 'It needs a database', 'It cannot handle HTTPS', 'It is slower than DNS'], a: 0, why: 'Users are pinned by hash, so a few heavy users can overload one server.' },
      { q: 'Which statistic best shows that a slow server is hurting users?', options: ['Average response time', 'Number of servers', 'Requests per second sent', 'p95 response time'], a: 3, why: 'The slow tail shows up in the p95, while the average can hide it.' }
    ]
  },

  'caching': {
    tldr: 'A cache keeps copies of popular data in fast memory, so most reads skip the slow database; the eviction policy decides what to drop when it is full.',
    analogy: 'It is like keeping the few books you use every day on your desk instead of walking to the library each time.',
    ideas: [
      { t: 'Cache-aside', d: 'The app checks the cache first. On a miss it reads the database, then stores the result in the cache for next time.' },
      { t: 'Hit ratio', d: 'The share of reads served from the cache. Real traffic is lopsided, so a small cache can serve most requests.' },
      { t: 'Eviction policies', d: 'LRU drops what was used longest ago, LFU drops what is used least often, and FIFO drops the oldest entry whatever its use.' },
      { t: 'Cold starts hurt', d: 'An empty cache sends every request to the database, which can overload it after a flush or restart.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests: "get" to the cache, "select" to the database, and red "miss" replies from the cache.' },
      { c: 'slate', t: 'Blue balls carry data back to the app, from the cache on a hit or from the database after a miss.' },
      { c: 'gold', t: 'Gold balls labelled "set" are the app writing a value into the cache after a miss.' },
      { c: 'slate', t: 'Blocks in the cache panel are stored keys. A block that flashes was just added or hit. The rightmost one is next out.' },
      { c: 'red', t: 'Red "evicted" text names the key that was just thrown out to make room.' }
    ],
    walk: [
      'The app asks the cache for a key, such as get A.',
      'If the key is there, the cache returns it at once: a hit.',
      'If not, the cache replies miss and the app queries the database.',
      'The app then writes the value into the cache with set.',
      'When the cache is full, the policy picks a key to evict first.'
    ],
    try: [
      'Switch Traffic to All keys equally likely. The hit ratio falls toward slots divided by keys, about 40% with 4 slots and 10 keys.',
      'Press Flush cache and watch every request miss and the database queries per second jump until it warms up.',
      'Lower Cache slots to 1 or 2, then raise it to 8. More slots means more hits and fewer database queries.',
      'Switch Eviction to LFU and watch the "used" counts: popular keys stay in, rare keys get pushed out.'
    ],
    complexity: [
      ['Cache hit in the demo', 'about 1 ms'],
      ['Cache miss in the demo', 'about 15 ms'],
      ['Uniform traffic hit ratio', 'roughly slots / keys'],
      ['LRU get and put', 'O(1) with a hash map and linked list']
    ],
    pitfalls: [
      'Forgetting invalidation. When the database row changes, delete or update the cached copy, or set a TTL so stale data expires.',
      'Ignoring stampedes. When a hot key expires, thousands of requests can hit the database at once; use a lock or refresh early.',
      'Caching everything. Cache data that is read often and changes rarely, and measure the hit ratio.'
    ],
    quiz: [
      { q: 'In cache-aside, what does the app do on a cache miss?', options: ['Returns an error', 'Reads the database, then stores the value in the cache', 'Waits for the cache to fill itself', 'Flushes the cache'], a: 1, why: 'The app falls back to the database and fills the cache so the next read is a hit.' },
      { q: 'Which policy evicts the key that was used longest ago?', options: ['FIFO', 'LFU', 'Random', 'LRU'], a: 3, why: 'LRU means least recently used: the key untouched for the longest time goes first.' },
      { q: 'Why does the hit ratio drop with uniform traffic?', options: ['No small set of keys gets most requests', 'The database gets faster', 'The cache gets smaller', 'Evictions stop'], a: 0, why: 'Caches work because a few keys are popular; with equal popularity, the cache only holds a small fraction.' },
      { q: 'What can happen right after flushing a large production cache?', options: ['Nothing changes', 'Writes stop working', 'The database is flooded with misses', 'The hit ratio rises'], a: 2, why: 'Every read misses until the cache warms up, so all of them reach the database.' }
    ]
  },

  'cdn': {
    tldr: 'A CDN keeps copies of your files on edge servers around the world, so users download from nearby and your origin server sees far less traffic.',
    analogy: 'It is like a chain of local bakeries stocked from one central kitchen: you buy bread around the corner instead of travelling to the factory.',
    ideas: [
      { t: 'Distance is latency', d: 'Light in fibre covers about 200 km per millisecond. A nearby edge cuts each round trip from over 100 ms to a few.' },
      { t: 'Pull on first miss', d: 'An edge fetches a file from the origin the first time someone asks, then serves it from its own cache.' },
      { t: 'TTL controls freshness', d: 'Each cached file expires after its cache time. Longer means fewer origin trips but slower updates.' },
      { t: 'Hashed file names', d: 'Putting a content hash in the name, like app.3f9a1c.js, makes each release a new URL, so nothing needs purging.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests: from users to their edge, or from an edge to the origin on a miss.' },
      { c: 'slate', t: 'Blue balls are files served by the nearby edge.' },
      { c: 'gold', t: 'Gold balls are files coming from the origin in Virginia, which is the slow path.' },
      { c: 'slate', t: 'Small glowing cubes beside each edge count the files it has cached right now.' },
      { c: 'muted', t: 'Dim edges mean the CDN is turned off.' }
    ],
    walk: [
      'Users in Paris, Tokyo, Sao Paulo and Sydney ask for files.',
      'Each request goes to the edge in the same region.',
      'If the edge has the file, it answers right away.',
      'If not, the edge fetches it from the origin and keeps a copy.',
      'Copies expire after the edge cache time, so edges refetch now and then.'
    ],
    try: [
      'Untick CDN on. Every request now crosses to Virginia, origin load jumps, and Sydney latency climbs past 200 ms.',
      'Press Purge all edges. The cached cubes vanish and you see a burst of gold trips from the origin.',
      'Set Edge cache time to 2 s, then to 30 s. Short times cause more misses and more origin load.'
    ],
    complexity: [
      ['Edge in the same city', 'about 6 ms one way'],
      ['Sydney to Virginia', 'about 105 ms one way'],
      ['Origin load with CDN', 'about one fetch per file per edge per TTL'],
      ['Hashed JS and CSS TTL', 'up to 1 year']
    ],
    pitfalls: [
      'Caching personal or logged-in pages on the CDN. Other users could see them; only cache public content.',
      'Purging everything on each deploy. It floods the origin; use hashed file names instead.',
      'Giving HTML a long TTL. Users keep seeing the old page; give HTML short TTLs and assets long ones.'
    ],
    quiz: [
      { q: 'What happens the first time an edge is asked for a file it does not have?', options: ['It returns an error', 'It fetches the file from the origin and caches it', 'It redirects the user to another country', 'It waits for a push'], a: 1, why: 'A pull CDN fills its cache on the first miss.' },
      { q: 'Why do file names with content hashes help?', options: ['They compress better', 'They load faster over TLS', 'A new release gets a new URL, so old caches never serve it', 'They hide the origin'], a: 2, why: 'The browser and edges treat the new name as a different file, so there is nothing stale to purge.' },
      { q: 'Which content should not be cached on a CDN?', options: ['A user\'s private account page', 'Images', 'Fonts', 'Hashed JavaScript files'], a: 0, why: 'Personal data could be served to the wrong user.' },
      { q: 'What does turning off the CDN do in the simulation?', options: ['Nothing', 'Lowers origin load', 'Makes Sydney faster', 'Sends every request to the origin and raises latency'], a: 3, why: 'Without edges, every user crosses the world to Virginia.' }
    ]
  },

  'replication': {
    tldr: 'Replication keeps copies of a database on several machines, so you can spread reads and survive a crash, at the cost of lag or slower writes.',
    analogy: 'It is like a teacher writing on the main board while assistants copy it onto boards in other rooms: students in those rooms may see an older version for a moment.',
    ideas: [
      { t: 'Primary and replicas', d: 'Writes go to one primary. Replicas copy its changes and serve reads.' },
      { t: 'Async vs sync', d: 'Async says ok at once and copies later: fast, but a crash can lose recent writes. Sync waits for replicas: safe but slower.' },
      { t: 'Replication lag', d: 'A replica can be behind the primary, so a read may return an old version: a stale read.' },
      { t: 'Failover', d: 'When the primary dies, the most up-to-date replica is promoted. Writes fail until that happens.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are write and read requests. A red reply labelled stale means the reader got an old version.' },
      { c: 'gold', t: 'Gold balls labelled with a version, like v5, are changes copied from the primary to replicas.' },
      { c: 'slate', t: 'Blue balls are replies: ok after a write, a fresh version after a read, or an ack in sync mode.' },
      { c: 'gold', t: 'The gold slabs behind each database are the versions it holds; a taller stack is more up to date.' },
      { c: 'muted', t: 'A dark database is down. The blue one is the current primary.' }
    ],
    walk: [
      'The writer sends writes to the primary database.',
      'The primary stores the write and sends copies to both replicas.',
      'In async mode the writer hears ok before the replicas catch up.',
      'The reader reads from a replica, which may still be behind.',
      'If the primary crashes, the most current replica is promoted after a short pause.'
    ],
    try: [
      'Raise Replication delay to 3000 ms in async mode. The Stale reads count climbs as readers hit replicas that are behind.',
      'Press Crash primary right after a Write in async mode. After failover, the panel may show lost writes that were acknowledged but never copied.',
      'Switch to Synchronous. Writes get slower, stale reads drop, and crashing a primary loses nothing acknowledged.',
      'Click a crashed database to restart it. It copies a snapshot from the primary and rejoins as a replica.'
    ],
    complexity: [
      ['Async', 'fast writes, recent writes can be lost'],
      ['Sync', 'slow writes, no acknowledged write lost'],
      ['Semi-sync', 'wait for one replica: a middle ground'],
      ['Quorum rule', 'R + W > N means reads see the latest write (with strict quorums)']
    ],
    pitfalls: [
      'Reading your own write from a lagging replica. Read recent writes from the primary or wait for the replica to catch up.',
      'Assuming failover is instant and safe. Plan for detection time, choosing the newest replica, and stopping the old primary from coming back (split brain).',
      'Using sync replication across far regions without thinking. Every write then waits for the slowest replica.'
    ],
    quiz: [
      { q: 'In async replication, what can a primary crash cause?', options: ['Lost writes that were already acknowledged', 'Faster reads', 'No effect at all', 'Duplicate primaries forever'], a: 0, why: 'The client heard ok before the change reached any replica, so it can vanish with the primary.' },
      { q: 'What is a stale read?', options: ['A read that times out', 'A read from the primary', 'A read that returns an older version than the latest write', 'A read that is cached by the CDN'], a: 2, why: 'A lagging replica answers with data that has since been overwritten.' },
      { q: 'Which replica should be promoted during failover?', options: ['A random one', 'The one with the newest data', 'The oldest machine', 'The one with the most reads'], a: 1, why: 'Promoting the most up-to-date replica loses the fewest writes.' },
      { q: 'What is the main cost of synchronous replication?', options: ['More stale reads', 'Lost writes', 'Fewer replicas', 'Slower writes that wait for replicas'], a: 3, why: 'The primary only says ok after replicas confirm, so every write waits.' }
    ]
  },

  'consistent-hashing': {
    tldr: 'Consistent hashing places servers and keys on a ring, so adding or removing a server moves only a small slice of keys instead of almost all of them.',
    analogy: 'It is like houses on a circular road, each delivered by the next post office clockwise: open a new post office and only the houses just before it change office.',
    ideas: [
      { t: 'Sharding', d: 'Data is split across servers by a key, such as user ID, so each server holds only a slice.' },
      { t: 'Why mod N fails', d: 'With hash(key) mod N, changing N changes the answer for most keys, so almost all data must move.' },
      { t: 'The ring rule', d: 'Each key belongs to the first server clockwise. A new server only takes keys from the servers next to it. Going from 9 servers to 10 moves about a tenth of the keys.' },
      { t: 'Virtual nodes', d: 'Giving each server many points on the ring evens out the load and spreads a leaving server\'s keys across all others.' }
    ],
    read: [
      { c: 'muted', t: 'Each server has its own colour. Ring arcs and small key balls in that colour belong to that server.' },
      { c: 'red', t: 'Here colour means owner, not error: S1 starts red, S2 blue and S3 gold.' },
      { c: 'ink', t: 'Big labelled balls on the ring are servers. Smaller balls of the same colour are their extra virtual nodes.' },
      { c: 'gold', t: 'Key balls that rise and glow just changed owner after the last change.' }
    ],
    walk: [
      'Every key and every server is hashed to a point on the circle.',
      'Each key belongs to the first server point clockwise from it.',
      'The arcs show which stretch of the ring each server owns.',
      'When you add or remove a server, only keys in one stretch change owner.',
      'The panel compares this with how many keys mod N would have moved.'
    ],
    try: [
      'Press Add server and read the message: the ring moves a small share of keys, while mod N would have moved most of them.',
      'Click a server on the ring to remove it. Only its keys move, and with one point each they all land on one neighbour.',
      'Set Virtual nodes per server to 50. The keys per server even out, and a removed server\'s keys spread over all the others.'
    ],
    complexity: [
      ['Keys moved when adding a server to N', 'about 1 in N + 1'],
      ['Keys moved with mod N', 'most of them'],
      ['Lookup', 'O(log P) binary search over P ring points'],
      ['Virtual nodes in practice', 'tens to hundreds per server']
    ],
    pitfalls: [
      'Using hash mod N for a cluster that grows. Every resize reshuffles nearly all data; use a ring or fixed partitions.',
      'Using one point per server. Arcs are uneven, so some servers own far more keys; use virtual nodes.',
      'Picking a bad shard key. A celebrity user or a timestamp key can make one shard hot, and changing keys later is costly.'
    ],
    quiz: [
      { q: 'On the ring, which server owns a key?', options: ['The first server clockwise from the key', 'The server with the most keys', 'A random server', 'The server with the lowest name'], a: 0, why: 'That is the ring rule: walk clockwise until you meet a server point.' },
      { q: 'About how many keys move when you add a server to N servers?', options: ['All of them', 'About half', 'About 1 in N + 1', 'None'], a: 2, why: 'The new server only takes its own share of the ring. A tenth server takes about a tenth of the keys.' },
      { q: 'What do virtual nodes fix?', options: ['Slow hashing', 'Uneven load between servers', 'Network partitions', 'Lost writes'], a: 1, why: 'Many points per server average out the arc sizes, so shares become fairer.' },
      { q: 'Why is hash(key) mod N a problem when N changes?', options: ['Hashes get slower', 'Keys get lost', 'Servers crash', 'Most keys map to a different server'], a: 3, why: 'Changing the divisor changes the remainder for nearly every key.' }
    ]
  },

  'message-queue': {
    tldr: 'A message queue sits between services so producers can hand off work and move on, while consumers process it at their own pace and spikes are absorbed.',
    analogy: 'It is like the ticket rail in a restaurant kitchen: waiters pin orders and go back to tables, and cooks take the next ticket when they are free.',
    ideas: [
      { t: 'Decoupling', d: 'The producer does not wait for the work to finish, and the two sides can scale separately.' },
      { t: 'Absorbing spikes', d: 'A burst of work waits in the queue instead of crashing consumers.' },
      { t: 'At least once', d: 'A message is hidden while being worked on and deleted only after an ack. If no ack arrives, it is delivered again.' },
      { t: 'Capacity check', d: 'If messages arrive faster than consumers can process them, the queue grows without limit.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are new messages travelling from producers into the queue.' },
      { c: 'gold', t: 'Gold balls are messages delivered from the queue to a consumer. Gold cubes in the queue are messages waiting, front on the right.' },
      { c: 'slate', t: 'Blue balls labelled ack mean a consumer finished a message and it can be deleted.' },
      { c: 'red', t: 'A red cube in the queue is a message being retried after a missed ack.' },
      { c: 'muted', t: 'A dark consumer has crashed and restarts after 3 seconds.' }
    ],
    walk: [
      'Two producers keep adding messages to the queue.',
      'Each idle consumer takes the message at the front.',
      'A progress bar on the consumer shows the work being done.',
      'When it finishes, the consumer sends an ack and takes the next message.',
      'If no ack comes back in time, the message goes back to the front of the queue.'
    ],
    try: [
      'Press Traffic spike (+30). The queue fills up, then drains as consumers catch up, and nothing is dropped.',
      'Set Consumers to 1 and Messages in / sec to 5. Arriving beats Can process, and Oldest waiting keeps climbing.',
      'Click a busy consumer to crash it. Its message was never acked, so it reappears later and Redelivered goes up.',
      'Raise Work per message to 4 s and watch how many consumers you need to keep up.'
    ],
    complexity: [
      ['Capacity', 'consumers x (1 / seconds per message)'],
      ['Queue stays short when', 'arrival rate < capacity'],
      ['Delivery guarantee shown', 'at least once'],
      ['Ordering in Kafka', 'only within one partition']
    ],
    pitfalls: [
      'Assuming each message is processed exactly once. Make consumers idempotent, for example by recording processed message IDs.',
      'Watching only queue length. Track the age of the oldest message too, since that is what users feel.',
      'Letting a poison message retry forever. Send repeated failures to a dead-letter queue.'
    ],
    quiz: [
      { q: 'What happens to a message if its consumer crashes before acking?', options: ['It is lost', 'It becomes visible again and is redelivered', 'It goes to the producer', 'It is processed twice at once'], a: 1, why: 'Without an ack, the visibility timeout expires and the queue hands it out again.' },
      { q: 'Why must consumers be idempotent?', options: ['To run faster', 'To use less memory', 'Because the same message can be delivered more than once', 'Because producers need replies'], a: 2, why: 'At-least-once delivery means duplicates happen, so repeats must have no extra effect.' },
      { q: 'Messages arrive at 5 per second and consumers can process 3 per second. What happens?', options: ['The queue grows without limit', 'The queue stays empty', 'Producers slow down by themselves', 'Messages are processed out of thin air'], a: 0, why: 'Arrivals exceed capacity, so the backlog keeps growing until you add consumers or reduce work.' },
      { q: 'Which metric best shows users are waiting too long?', options: ['Number of producers', 'Messages produced', 'Number of acks', 'Age of the oldest message'], a: 3, why: 'The oldest message tells you how long work has been sitting unprocessed.' }
    ]
  },

  'rate-limiting': {
    tldr: 'A rate limiter caps how many requests a client can make per time period, turning away the extra with 429 Too Many Requests to protect the service.',
    analogy: 'It is like a ticket machine at a ride: tickets refill at a steady pace, you can use a few saved ones in a rush, but when they run out you wait.',
    ideas: [
      { t: 'Token bucket', d: 'Tokens refill at the limit rate up to a maximum. Each request spends one. It allows short bursts but enforces the average.' },
      { t: 'Fixed window', d: 'Count requests per calendar second. Cheap, but bursts on both sides of a boundary can let through twice the limit.' },
      { t: 'Sliding window log', d: 'Keep a timestamp per request and count the last 1000 ms exactly. Precise, but memory grows with traffic.' },
      { t: 'Reject clearly', d: 'Return 429 with a Retry-After header so well-behaved clients back off.' }
    ],
    read: [
      { c: 'red', t: 'Red balls going right are requests. Red balls labelled 429 coming back are rejections.' },
      { c: 'slate', t: 'Blue balls are allowed requests going to the API and 200 responses returning.' },
      { c: 'gold', t: 'Gold balls in the bucket are tokens; dim slots are empty. In window modes, a thin gold bar shows time passing in the current second.' },
      { c: 'slate', t: 'On the timeline, tall blue marks were allowed and short red marks were rejected, over the last 10 seconds.' },
      { c: 'red', t: 'In window modes, the usage bar turns red when the limit is reached.' }
    ],
    walk: [
      'The client sends requests to the limiter.',
      'For each one, the limiter checks the chosen algorithm.',
      'If allowed, the request passes to the API and a 200 comes back.',
      'If not, the limiter answers 429 straight away.',
      'Tokens keep refilling, so steady traffic under the limit always gets through.'
    ],
    try: [
      'Press Send a burst of 15 with Token bucket. About 8 to 10 get through using saved tokens and refills, then the rest get 429.',
      'Raise Bucket size (burst) to 20 and send a burst again. Now nearly all of it passes.',
      'Pick Fixed window and send bursts near the moment the gold bar resets. Up to twice the limit can slip through.',
      'Set Client sends / sec to 20. Over time the allowed rate settles at the limit.'
    ],
    complexity: [
      ['Token bucket memory', '2 numbers per key'],
      ['Fixed window memory', '1 counter per key'],
      ['Sliding log memory', '1 timestamp per request'],
      ['Fixed window worst case', 'up to 2x the limit at a boundary']
    ],
    pitfalls: [
      'Keeping counters in each gateway server\'s memory. With many servers, use a shared store like Redis with atomic updates.',
      'Not deciding what happens when the limiter store is down. Failing open keeps service up but unprotected; failing closed blocks everyone.',
      'Clients retrying instantly after a 429. Use exponential backoff with jitter and respect Retry-After.'
    ],
    quiz: [
      { q: 'What does a token bucket allow that a strict fixed rate does not?', options: ['Unlimited traffic', 'Short bursts up to the bucket size', 'Requests without tokens', 'Zero latency'], a: 1, why: 'Saved tokens let a burst through, then the refill rate takes over.' },
      { q: 'Which HTTP status code means the client is rate limited?', options: ['503', '404', '500', '429'], a: 3, why: '429 Too Many Requests tells the client it hit the limit.' },
      { q: 'Why can a fixed window let through twice the limit?', options: ['Bursts at the end of one window and the start of the next both count as fresh', 'It counts wrong', 'Tokens double', 'It ignores the limit'], a: 0, why: 'The counter resets at the boundary, so two full bursts can land close together.' },
      { q: 'With 50 gateway servers, where should rate limit counters live?', options: ['In each server\'s memory', 'In the client', 'In a shared store such as Redis', 'In DNS'], a: 2, why: 'A shared store gives every gateway the same view of each client\'s usage.' }
    ]
  },

  'cap-theorem': {
    tldr: 'When the network splits a distributed system, each part must choose: refuse requests to stay consistent, or keep answering with possibly old data.',
    analogy: 'It is like two bank branches whose phone line is cut: either they stop withdrawals until they can talk, or they keep serving customers and reconcile balances later.',
    ideas: [
      { t: 'Partition', d: 'Both nodes are running but cannot reach each other. In real networks this will happen sooner or later.' },
      { t: 'CP: consistency first', d: 'A node that cannot confirm it has the latest data refuses to answer. Good for money, stock and locks.' },
      { t: 'AP: availability first', d: 'Every node keeps answering, even with old data, and catches up when the network heals. Good for feeds and likes.' },
      { t: 'Eventual consistency', d: 'Once the partition heals, copies sync and converge to the same value.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests from clients. Red replies labelled error, unavailable or old are failures or stale answers.' },
      { c: 'gold', t: 'Gold balls are replication from Node A to Node B. During a partition they stop halfway.' },
      { c: 'slate', t: 'Blue balls are successful replies such as ok, ack or a fresh value.' },
      { c: 'red', t: 'The red wall labelled partition shows the cut network. Node B turns red when it holds an older value than A.' }
    ],
    walk: [
      'Client 1 writes x to Node A, and A copies it to Node B.',
      'Client 2 reads x from Node B and normally sees the latest value.',
      'When you cut the network, A and B can no longer talk.',
      'In CP mode the nodes refuse requests they cannot confirm.',
      'In AP mode they keep answering, so B may return an old value until the network heals.'
    ],
    try: [
      'Tick Cut the network, keep Consistency (CP), and press Client 1 writes. A rejects the write, and Errors goes up.',
      'Switch to Availability (AP), write, then press Client 2 reads. B answers with an old value, and Stale reads goes up.',
      'While in AP with pending writes, untick Cut the network. A syncs to B and both end up with the same x.'
    ],
    complexity: [
      ['During a partition', 'pick consistency or availability'],
      ['Without a partition (PACELC)', 'trade latency against consistency'],
      ['Good CP fits', 'payments, stock, leader election'],
      ['Good AP fits', 'feeds, like counts, shopping carts']
    ],
    pitfalls: [
      'Saying you will pick CA. Partitions cannot be ruled out in a distributed system, so the real choice is CP or AP during one.',
      'Choosing one model for the whole system. Decide per feature: payments CP, timelines AP.',
      'Forgetting the normal case. Even without partitions, waiting for distant replicas costs latency.'
    ],
    quiz: [
      { q: 'In CP mode during a partition, what does Node B do when asked to read?', options: ['Returns the latest value', 'Refuses to answer', 'Returns a random value', 'Forwards to Client 1'], a: 1, why: 'B cannot be sure it has the latest data, so it gives an error instead.' },
      { q: 'In AP mode during a partition, what can a read from Node B return?', options: ['An old value', 'Always an error', 'Nothing', 'Both values at once'], a: 0, why: 'B stays available but may not have seen A\'s newest write.' },
      { q: 'Which feature is the best fit for CP?', options: ['A social feed', 'Like counts', 'Seat reservations', 'Recommendations'], a: 2, why: 'Double booking a seat is worse than briefly refusing requests.' },
      { q: 'What happens in AP mode when the network heals?', options: ['Data is deleted', 'Both nodes stop', 'Writes are rejected', 'Nodes sync and converge on the same value'], a: 3, why: 'That catch-up is eventual consistency.' }
    ]
  },

  'circuit-breaker': {
    tldr: 'A circuit breaker stops calling a failing service for a while and fails fast instead, so one hanging service cannot tie up every thread and take the whole system down.',
    analogy: 'It is like the breaker in your home: when a circuit keeps faulting it trips and cuts power to that circuit, so the rest of the house keeps working.',
    ideas: [
      { t: 'Hanging is worse than down', d: 'A service that never answers makes callers wait for the full timeout while holding threads and connections.' },
      { t: 'Cascading failure', d: 'Stuck calls fill Orders, then the Gateway, and soon even browsing fails though Catalog is healthy.' },
      { t: 'Three states', d: 'Closed lets calls through and counts failures. Open fails instantly. Half-open lets one trial call test recovery.' },
      { t: 'Other defences', d: 'Use timeouts on every call, retries only with backoff, separate pools per dependency (bulkheads), and fallbacks.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests. Red replies labelled 503, timeout or try later are failures.' },
      { c: 'slate', t: 'Blue balls are successful replies. A blue breaker block means the breaker is closed.' },
      { c: 'red', t: 'A red breaker block means open: calls fail fast. A glowing red Gateway or Orders block is full.' },
      { c: 'gold', t: 'A gold breaker block means half-open: one trial call is testing Payments.' },
      { c: 'muted', t: 'A dark Payments block with a dashed link means it is hanging.' }
    ],
    walk: [
      'Users send browse and checkout requests through the Gateway.',
      'Every request passes Auth; browsing then goes to Catalog.',
      'Checkout goes to Orders, which calls Payments.',
      'If Payments hangs, each call waits 3.5 seconds before timing out.',
      'After three failures the breaker opens, and checkout fails at once instead of waiting.'
    ],
    try: [
      'Untick Circuit breaker on, then tick Payments is hanging. Orders and the Gateway fill up, and Browse success drops too.',
      'Turn the breaker back on with Payments still hanging. It opens after three timeouts, Failed fast climbs, and browsing recovers.',
      'Untick Payments is hanging while the breaker is open. Watch it go gold for one trial call, then back to closed.',
      'Raise Requests / sec to 8 without the breaker to see how quickly the Gateway runs out of slots.'
    ],
    complexity: [
      ['Breaker opens after', '3 failures in a row (in this demo)'],
      ['Open cool-down', '5 s, then one trial call'],
      ['Call timeout', '3.5 s (in this demo)'],
      ['Timeout rule', 'shorter than the caller\'s own deadline']
    ],
    pitfalls: [
      'Calling services with no timeout. One hung dependency can hold every thread; set timeouts everywhere.',
      'Retrying aggressively. Retries multiply load on a struggling service; use backoff, jitter and a retry budget.',
      'Splitting into microservices too early. A small team is usually better served by a modular monolith.'
    ],
    quiz: [
      { q: 'Why can a hanging service be worse than a crashed one?', options: ['It uses more disk', 'Callers wait for the timeout while holding resources', 'It sends wrong data', 'It cannot be restarted'], a: 1, why: 'A crash fails fast; a hang ties up threads and connections until the timeout.' },
      { q: 'What does an open circuit breaker do?', options: ['Fails calls instantly without calling the service', 'Sends every call through', 'Restarts the service', 'Queues calls forever'], a: 0, why: 'Open means stop calling and fail fast during the cool-down.' },
      { q: 'What happens in the half-open state?', options: ['All traffic resumes', 'The service is deleted', 'Calls are doubled', 'One trial call is let through'], a: 3, why: 'The trial decides whether the breaker closes again or reopens.' },
      { q: 'In the simulation, why does browsing fail without a breaker, even though Catalog is fine?', options: ['Catalog crashes', 'Auth rejects users', 'The Gateway fills up with stuck checkout requests', 'DNS stops working'], a: 2, why: 'Shared capacity is used up by calls waiting on Payments: a cascading failure.' }
    ]
  },

  'url-shortener': {
    tldr: 'A URL shortener maps a short code to a long link; you design it by generating unique codes, storing code to URL, and caching popular links for fast redirects.',
    analogy: 'It is like a coat check: you hand over a long coat and get a small numbered ticket, and the ticket brings back exactly that coat.',
    ideas: [
      { t: 'Counter plus base 62', d: 'Take the next unique number and write it with 0-9, a-z and A-Z. Seven characters cover about 3.5 trillion links.' },
      { t: 'Read heavy', d: 'Links are opened far more often than created, often 100 reads per write, so caching matters most.' },
      { t: 'Cache popular links', d: 'A few links get most clicks, so a small cache in front of the database serves most redirects.' },
      { t: '301 vs 302', d: 'A 301 is cached by browsers, cutting load. A 302 reaches you every time, so you can count clicks.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests: POST, next id, INSERT, GET, cache lookups and SELECT. A red miss means the cache did not have the code.' },
      { c: 'slate', t: 'Blue balls are responses: the new ID, the short link, a cache hit, or the 302 redirect.' },
      { c: 'gold', t: 'A gold ball labelled set is the app filling the cache. Gold cubes above the cache are the links it holds (up to 3).' },
      { c: 'slate', t: 'Slabs behind the database are stored rows. The newest row glows gold.' }
    ],
    walk: [
      'To shorten, the API asks the ID counter for the next number.',
      'It converts that number to base 62 to get a short code.',
      'It stores code and URL in the database and returns the short link.',
      'To open a link, the API checks the cache first.',
      'On a miss it reads the database, fills the cache, and sends a 302 redirect.'
    ],
    try: [
      'Type a long URL, press Shorten, and read the base 62 steps in the side panel.',
      'Pick the new link in Short link and press Open link twice. The first open misses the cache, the second hits.',
      'Tick Automatic clicks. Popular links stay in the 3-slot cache, and the hit ratio rises.'
    ],
    complexity: [
      ['Writes at 100M links a month', 'about 40 per second'],
      ['Reads at 100:1', 'about 4,000 per second'],
      ['Storage over 5 years', 'about 3 TB'],
      ['7 base-62 characters', 'about 3.5 trillion codes']
    ],
    pitfalls: [
      'Making the ID counter a bottleneck. Hand each API server a block of IDs at a time.',
      'Using sequential codes for private links. They are guessable; use random codes and check for collisions.',
      'Writing click analytics in the redirect path. Send clicks to a queue so redirects stay fast.'
    ],
    quiz: [
      { q: 'Why convert the counter to base 62?', options: ['To encrypt it', 'To make codes short using letters and digits', 'To make lookups faster', 'To avoid a database'], a: 1, why: 'Base 62 packs a large number into a few URL-safe characters.' },
      { q: 'Which redirect lets you count every click?', options: ['301', '200', '302', '404'], a: 2, why: 'Browsers cache a 301, so later clicks never reach you; a 302 does.' },
      { q: 'Why is a cache so effective here?', options: ['Traffic is read heavy and a few links are very popular', 'Links change often', 'Writes are frequent', 'The database is tiny'], a: 0, why: 'Most clicks go to a small set of hot links, which fit in a small cache.' },
      { q: 'What is the downside of counter-based codes?', options: ['They collide often', 'They are too long', 'They need a hash function', 'They are sequential and guessable'], a: 3, why: 'Anyone can try the next code, so private links need random codes instead.' }
    ]
  },

  'estimation': {
    tldr: 'Back-of-the-envelope estimation turns users and habits into requests per second, storage and server counts, so you know which parts of a design need scaling.',
    analogy: 'It is like planning a party: you estimate guests and how much each eats to know roughly how much food to buy, without counting every crumb.',
    ideas: [
      { t: 'Start from users', d: 'Begin with daily active users and what each one does per day.' },
      { t: 'Seconds in a day', d: 'Divide daily actions by 86,400, or about 100,000, for average per second, then multiply by 2 to 5 for the peak.' },
      { t: 'Storage formula', d: 'Writes per day times size times days kept times number of copies.' },
      { t: 'Compare with one machine', d: 'Put each number next to what one server, database or cache can do to see what you must shard, cache or replicate.' }
    ],
    read: [
      { c: 'ink', t: 'The Estimates panel shows write, read and peak QPS, storage, bandwidth and servers, and updates as you type.' },
      { c: 'muted', t: 'The line under the estimates shows every sum, so you can check the arithmetic.' },
      { c: 'muted', t: 'The latency bars use a log scale: each step to the right is about ten times slower.' }
    ],
    walk: [
      'Pick a starting example such as a microblog or a chat app.',
      'The inputs fill with daily users, reads, writes, size, retention, peak factor and copies.',
      'The calculator divides daily actions by 86,400 to get requests per second.',
      'It multiplies by the peak factor and divides by one server\'s capacity to count servers.',
      'It multiplies data per day by days kept and copies to get total storage.'
    ],
    try: [
      'Switch Start from between A microblog and A chat app. Compare the read to write ratio: about 50 to 1 versus 1 to 1.',
      'Change Peak ÷ average traffic from 3 to 5 and watch App servers at peak rise with it.',
      'Pick Photo sharing and raise Size of one write. Total storage grows straight in line with it.',
      'Change Copies of each item from 3 to 1 to see how much of the storage is replication.'
    ],
    complexity: [
      ['1 million requests a day', 'about 12 per second'],
      ['Seconds in a day', '86,400, round to 100,000'],
      ['In-memory cache node', 'about 100,000 operations per second'],
      ['99.9% availability', 'about 8.8 hours down per year']
    ],
    pitfalls: [
      'Calculating in silence. State your assumptions first and round aggressively, so the interviewer can follow.',
      'Forgetting the peak. Average traffic hides rush hours; multiply by 2 to 5.',
      'Stopping at the number. Say what it means: for example, 400,000 writes a second will not fit on one database.'
    ],
    quiz: [
      { q: 'About how many requests per second is 1 million requests a day?', options: ['1', '12', '1,000', '100,000'], a: 1, why: '1,000,000 divided by 86,400 seconds is about 12.' },
      { q: 'How do you estimate total storage?', options: ['Users times servers', 'Reads times latency', 'Writes per day times size times days kept times copies', 'Peak QPS times bandwidth'], a: 2, why: 'Daily new data, kept for the retention period, multiplied by the number of copies.' },
      { q: 'Why multiply average QPS by a peak factor?', options: ['Traffic is uneven and you must handle the busiest time', 'To account for replication', 'To convert bytes to bits', 'To include latency'], a: 0, why: 'Systems must survive rush hours, not just the daily average.' },
      { q: 'Which is slowest?', options: ['Main memory reference', 'Random SSD read', 'Round trip in one data centre', 'Round trip US to Europe'], a: 3, why: 'An ocean crossing takes about 150 ms, far slower than local reads.' }
    ]
  }
};
