/*
  One guess per system design simulation, asked just before the most surprising step of its tour.
  step  index of that step in TOURS[lessonId]     q    what will happen when the step runs?
  a     index of the right option                 why  shown after the step has run
  after when the result can be seen, in ms of simulation time (default 4000)
  The right answers were read from the simulations themselves, not worked out on paper.
*/
export const GUESS_SD = {
  'request-journey': {
    step: 2, after: 10000, q: 'The cache forgets the product. A fast page load took 100 ms. How long will this one take?',
    options: ['About 200 ms', 'About 110 ms', 'Still 100 ms'], a: 1,
    why: 'About 111 ms. An indexed database read is quick. Most of the time goes to distance on the network.'
  },
  'load-balancing': {
    step: 2, q: 'Server 2 is about to crash. What happens to the requests it is working on?',
    options: ['The balancer moves them to another server', 'They wait until Server 2 is back', 'They fail, and the users see an error'], a: 2,
    why: 'This balancer only protects new requests. Work inside a crashed server is lost unless someone sends it again.'
  },
  caching: {
    step: 4, after: 11000, q: 'Now all 10 keys are equally popular, and the cache has 4 slots. How many requests will be hits?',
    options: ['About 40%', 'About 70%', 'About 10%'], a: 0,
    why: 'In the long run, 4 slots for 10 keys is 40%. A small cache works well only when a few keys get most of the traffic.'
  },
  cdn: {
    step: 3, q: 'A file from the Sydney edge takes 12 ms. How long will it take with the CDN off?',
    options: ['About 25 ms', 'About 100 ms', 'About 220 ms'], a: 2,
    why: 'Virginia is about 105 ms away, and the request has to go there and back. A faster server would not help: the time goes to distance.'
  },
  replication: {
    step: 2, q: 'The primary says "ok" to a write and crashes before it is copied. What happens to that write?',
    options: ['The replicas still get it, only later', 'It is lost, although the writer heard "ok"', 'The writer is told that it failed'], a: 1,
    why: 'The new primary never saw it. Asynchronous copying is fast, but a crash can lose the newest writes.'
  },
  'consistent-hashing': {
    step: 1, q: '48 keys live on 3 servers. A fourth server joins the ring. How many keys have to move?',
    options: ['12 keys', '36 keys', 'All 48 keys'], a: 0,
    why: 'Only the keys just before the new server move. With plain "hash mod N", 36 of the 48 would have moved.'
  },
  'message-queue': {
    step: 3, after: 6000, q: 'Consumer 1 is about to crash. What happens to the message it is working on?',
    options: ['It is lost with the consumer', 'The queue hands it out again later', 'The producer has to send it again'], a: 1,
    why: 'The queue never got an "ack", so after a few seconds it shows the message to the consumers again.'
  },
  'rate-limiting': {
    step: 1, q: 'The limit is 4 requests a second. The client sends 15 extra at once. What gets through?',
    options: ['All 15 of them', 'Only 4 of them', 'More than 4, but not all'], a: 2,
    why: 'Saved tokens pay for the first ones, so a short burst can go over the limit. Then the bucket is empty.'
  },
  'cap-theorem': {
    step: 2, q: 'The cable is cut, but Node A runs fine. Client 1 writes to Node A in CP mode (correct data comes first). What comes back?',
    options: ['An error', 'An "ok", as usual', 'An "ok", but only after a long wait'], a: 0,
    why: 'Node A is healthy, but it cannot copy the value to B. It refuses, so the two copies never differ.'
  },
  'circuit-breaker': {
    step: 2, after: 11000, q: 'Payments still hangs, and we add a circuit breaker. What will most shoppers at checkout get?',
    options: ['A paid order', 'A quick error', 'A long wait, then an error'], a: 1,
    why: 'A breaker cannot repair Payments. It fails fast, so Orders and the gateway stay free for people who browse.'
  },
  'url-shortener': {
    step: 1, q: 'The short link was made a moment ago. Who answers when it is opened for the first time?',
    options: ['The cache', 'The ID counter', 'The database'], a: 2,
    why: 'Making a link writes it to the database only. The cache gets its copy when someone first opens the link.'
  }
};
