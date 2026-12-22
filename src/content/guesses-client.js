/*
  One guess per web and mobile simulation, asked just before the most surprising step of its tour.
  step  index of that step in TOURS[lessonId]     q    what will happen when the step runs?
  a     index of the right option                 why  shown after the step has run
  after when the result can be seen, in ms of simulation time (default 4000)
  The right answers were measured by running the simulations through that step.
*/
export const GUESS_CLIENT = {
  'web-rendering': {
    step: 4, after: 10500, q: 'On slow 3G with 600 KB of JavaScript, the content shows after about 2 s. When can you click it?',
    options: ['At the same moment', 'After about 5 s', 'After about 15 s'], a: 2,
    why: 'The HTML is small and arrives early. The buttons only work once all the JavaScript is downloaded and has run.'
  },
  'web-critical-path': {
    step: 3, q: 'The slowest click took 604 ms. Now we remove the third-party tag and cut our own long work into short pieces. How long does the slowest click take?',
    options: ['Still about 600 ms', 'About 110 ms', 'About 400 ms'], a: 1,
    why: 'The click waits 50 ms at most, and the screen changes before the rest of its work is done.'
  },
  'web-loading': {
    step: 4, q: 'The first visit downloaded 432 KB. Your team ships new app code. What does a returning user download?',
    options: ['About 50 KB', 'About 430 KB again', 'Nothing, it is all in the cache'], a: 0,
    why: 'Only the HTML and the app chunk changed: 47 KB. The other files kept their names, so the cached copies are still good.'
  },
  'web-data': {
    step: 2, after: 5000, q: 'The shared cache is back on. The reader taps Like, and the server needs about 1.5 s to answer. When does the new count show?',
    options: ['When the server has answered', 'At once', 'When the page loads again'], a: 1,
    why: 'The cache adds the like first and tells the server after. If the server says no, the count goes back.'
  },
  'web-realtime': {
    step: 4, after: 10500, q: 'The connection is about to drop for 6 seconds. What happens to the events in that time?',
    options: ['They are lost', 'They show only if you reload the page', 'They arrive late, after the browser reconnects'], a: 2,
    why: 'The app tells the server which event it saw last, and the server sends the rest. A WebSocket does not do this by itself.'
  },
  'web-typeahead': {
    step: 1, q: 'A request now goes out only after a 300 ms pause in typing. How many requests does that save?',
    options: ['More than half', 'About 1 in 10', 'None, they only start later'], a: 0,
    why: 'Most keys follow each other faster than 300 ms, so one request does the work of several.'
  },
  'mob-architecture': {
    step: 3, after: 5500, q: 'The system kills the app, and the user comes back. What is in the search box?',
    options: ['Nothing, it is empty', 'The same search text as before', 'An error message'], a: 1,
    why: 'Memory is gone, but the app had copied the search text into saved state, which the system keeps.'
  },
  'mob-offline': {
    step: 3, q: 'Phone A renames Milk while Phone B changes its tick box. The last write wins. What is left after the sync?',
    options: ['Both changes', 'Neither change', 'Only one of the two changes'], a: 2,
    why: 'Each phone sends the whole item, so the later one replaces the other. Nobody is told that an edit was lost.'
  },
  'mob-network': {
    step: 4, after: 9000, q: 'A small event every 2 s is now sent on its own. How much of the time is the radio at full power?',
    options: ['Almost all the time', 'About half the time', 'Only for the moment of sending'], a: 0,
    why: 'The radio stays on for seconds after each transfer, so the next event always comes before it can sleep.'
  },
  'mob-push': {
    step: 1, q: 'The phone goes offline and your server sends ten score updates. How many wait for the phone?',
    options: ['All ten', 'None, they are lost', 'Only the newest one'], a: 2,
    why: 'They share a collapse key, so each new score replaces the one that is still waiting.'
  },
  'mob-releases': {
    step: 2, q: 'You turn the broken feature off from your server. When do the crashes stop?',
    options: ['At once, on every phone', 'Within a day, phone by phone', 'Only after a new release'], a: 1,
    why: 'Each app hears about it the next time it fetches its config. That takes hours, but no new release.'
  },
  'mob-feed': {
    step: 3, after: 12000, q: 'The feed uses 22 MB. Now every loaded row keeps its view and picture. How much after 12 s of scrolling?',
    options: ['Still about 22 MB', 'About 30 MB', 'More than 60 MB'], a: 2,
    why: 'It keeps growing, because every loaded row holds on to its view and picture. With reused views it stays near 22 MB.'
  }
};
