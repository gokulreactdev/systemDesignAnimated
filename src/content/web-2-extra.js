/* Beginner-friendly extras for the frontend lessons on client data, real-time updates and autocomplete: plain strings only. */
export default {
  'web-data': {
    tldr: 'Keep one shared copy of server data per key in the browser. Show it at once, refresh it quietly when it gets old, send one request when many components ask, and undo a failed optimistic write.',
    analogy: 'It is like a family fridge note with the shopping list. Everyone reads the same note instead of each person phoning the shop, and someone checks with the shop now and then to keep the note up to date.',
    ideas: [
      { t: 'One key, one request', d: 'Components ask the cache for a key such as post 42. If a request for that key is already running, they wait on it instead of sending another.' },
      { t: 'Stale-while-revalidate', d: 'Old data is shown immediately, and a fresh copy is fetched in the background. The user sees something now and the right thing a moment later.' },
      { t: 'Stale time', d: 'While data is younger than the stale time it counts as fresh, and remounting a component sends no request at all.' },
      { t: 'Optimistic update', d: 'Change the cached value first, send the write after. If the server says no, put the old value back and tell the user.' }
    ],
    read: [
      { c: 'red', t: 'Red dots are GET requests going out, and a red 500 dot is a write the server rejected.' },
      { c: 'slate', t: 'Slate dots are data coming back or served from the cache. The slate bar on the cache shows how much fresh time is left.' },
      { c: 'gold', t: 'Gold dots are the like being written to the server.' },
      { c: 'muted', t: 'A dimmed component is still loading. A red outline means it just rolled back.' }
    ],
    walk: [
      'All three components mount at once, and the cache sends a single GET for the post.',
      'The answer lands in the cache and is passed to every component.',
      'Every few seconds a component remounts. While the data is fresh it reads the cache and nothing goes to the server.',
      'Once the data is stale, the component still shows the cached copy at once while the cache refetches in the background.',
      'Pressing Like changes the number everywhere straight away, then sends the write. A rejection rolls all three back together.'
    ],
    try: [
      'Untick Shared query cache and press Open page (mount all 3). Three identical GETs go out instead of one.',
      'Set Stale time to 0 and click a component. It shows data instantly but also triggers a background refetch every time.',
      'Set Server rejects writes to 80% and press Like the post a few times. Watch the count jump up, then roll back, and the Rollbacks number climb.',
      'Press Clear cache, then click a component. It shows a loading state again because nothing is cached.'
    ],
    complexity: [
      ['Requests for N components on one key', '1 with a cache, N without'],
      ['Time to show cached data', 'same frame, about 0 ms'],
      ['Common stale time', '0 s for live data, minutes for rarely changing data'],
      ['Optimistic write feedback', 'instant, versus one full round trip']
    ],
    pitfalls: [
      'Letting an older refetch overwrite an optimistic value. Cancel refetches in flight for that key before applying the optimistic change.',
      'Using optimistic updates for payments or bookings. Show a pending state there, because taking back a shown success misleads the user.',
      'Forgetting to invalidate after a write. Lists and detail views then show different values for the same item.'
    ],
    quiz: [
      { q: 'Three components mount at the same moment and all need the current user. What does a query cache do?', options: ['Sends three requests and keeps the last answer', 'Sends one request and shares the answer with all three', 'Sends no request until one component finishes', 'Sends one request per component but caches them separately'], a: 1, why: 'Request de-duplication: one request per key is in flight, and every subscriber gets the same result.' },
      { q: 'Data is older than its stale time when a component mounts. With stale-while-revalidate, what does the user see?', options: ['A spinner until new data arrives', 'An error', 'The cached data at once, then fresh data after a background refetch', 'Nothing until they reload'], a: 2, why: 'The cached copy is shown immediately and replaced quietly when the background request returns.' },
      { q: 'An optimistic like fails with a 500. What should happen?', options: ['Keep the new count and retry forever', 'Restore the previous value and tell the user', 'Reload the page', 'Ignore it, the next refetch will fix it silently'], a: 1, why: 'Roll back to the snapshot so every component agrees again, and show that the action failed.' },
      { q: 'Which write is a poor fit for an optimistic update?', options: ['Starring a repository', 'Renaming a list', 'Paying for an order', 'Toggling dark mode'], a: 2, why: 'Payments can fail for many reasons and showing success first would mislead. Wait for the server and show a pending state.' }
    ]
  },

  'web-realtime': {
    tldr: 'To show server news quickly you can poll on a timer, hold a request open until news arrives, stream events one way with SSE, or open a two-way WebSocket. Each needs a plan for reconnecting.',
    analogy: 'Short polling is asking "are we there yet?" every few minutes. Long polling is asking once and the driver answers only when you arrive. SSE is the driver announcing each town. A WebSocket is a phone call both can talk on.',
    ideas: [
      { t: 'Short polling wastes requests', d: 'A GET on a timer is simple, but most answers are empty when events are rare, and an event waits up to a full interval.' },
      { t: 'Long polling waits on the server', d: 'The server holds the request until there is news, answers, and the browser asks again. Delay is about one trip.' },
      { t: 'SSE streams one way', d: 'One HTTP response stays open and the server writes events into it. The browser reconnects by itself and sends Last-Event-ID.' },
      { t: 'WebSockets go both ways', d: 'After one upgrade request, either side sends small frames at any time. Reconnect, backoff and resume are up to your code.' }
    ],
    read: [
      { c: 'red', t: 'Red dots are HTTP requests from the browser. Red dots that vanish halfway are attempts that failed while the network was down.' },
      { c: 'slate', t: 'Slate dots are HTTP responses, including empty ones. A thick slate line means a long-lived connection is open.' },
      { c: 'gold', t: 'Gold dots are events pushed by the server, or frames on the socket. Gold squares in the server log are events not yet on screen.' },
      { c: 'muted', t: 'The grey text under the line says which way data can flow with the current method.' }
    ],
    walk: [
      'The server creates events at the rate you set, and each one appears as a gold square in its log.',
      'With short polling, the browser sends a GET every few seconds and often gets back an empty answer.',
      'With long polling, the server holds the request and answers as soon as an event appears.',
      'With SSE or a WebSocket, one connection stays open and each event is pushed as a small gold dot.',
      'When the connection drops, the browser retries, then catches up on the events it missed.'
    ],
    try: [
      'Keep Short polling, set Events / min to 6, and watch Empty responses climb while Avg delay stays above a second.',
      'Switch Method to Server-sent events and compare Requests / min and Header overhead with polling.',
      'Choose WebSocket, press Drop connection, and watch the retry delay grow before it reconnects and resumes.',
      'Press Send a message with SSE, then with WebSocket. SSE needs a separate POST; the socket sends a frame.'
    ],
    complexity: [
      ['Short polling delay', 'about half the poll interval plus a trip'],
      ['SSE connections on HTTP/1.1', 'about 6 per browser and domain, across all tabs'],
      ['WebSocket frame overhead', '2 to 14 bytes'],
      ['Reconnect backoff', '1, 2, 4 s and so on, capped, with random jitter']
    ],
    pitfalls: [
      'Reconnecting every client at the same moment after a server restart. Add random jitter to the backoff so the load spreads out.',
      'Losing events during a reconnect. Track the last event ID and ask the server to replay everything after it.',
      'Choosing a WebSocket for a one-way feed. SSE is plain HTTP, reconnects on its own, and is easier to run.'
    ],
    quiz: [
      { q: 'Which method lets the browser and server both send messages over one connection?', options: ['Short polling', 'Long polling', 'Server-sent events', 'WebSocket'], a: 3, why: 'A WebSocket is a two-way channel after the upgrade. SSE only carries data from server to browser.' },
      { q: 'After an SSE connection drops, how does the server know which events the browser missed?', options: ['It guesses from the time', 'The browser sends the Last-Event-ID header on reconnect', 'The browser reloads the page', 'It cannot know'], a: 1, why: 'EventSource remembers the last id field it received and sends it when it reconnects, so the server can replay the gap.' },
      { q: 'Why add jitter to reconnect backoff?', options: ['To make reconnects faster', 'So thousands of clients do not reconnect in the same second', 'Because browsers require it', 'To save bytes'], a: 1, why: 'Without randomness, every client retries on the same schedule and hits the server in synchronised waves.' },
      { q: 'Updates arrive about once a minute and a few seconds of delay is fine. What is the simplest good choice?', options: ['WebSocket', 'Short polling', 'Long polling with a 1 s timeout', 'A new SSE connection per event'], a: 1, why: 'For rare updates, a plain GET on a timer is easy to build, cache and scale.' }
    ]
  },

  'web-typeahead': {
    tldr: 'A search box that suggests as you type should wait for a pause before asking, cancel or ignore old requests so the list matches the box, cache answers by query, and work from the keyboard.',
    analogy: 'It is like a waiter taking an order. A good one waits until you finish the sentence, forgets the half-orders you changed your mind about, and remembers what you asked for last time.',
    ideas: [
      { t: 'Debounce', d: 'Wait until the user stops typing for about 150 to 300 ms before sending. Most keystrokes never become requests.' },
      { t: 'Out-of-order responses', d: 'A slow answer for an older query can arrive after a fast answer for a newer one and overwrite it. The list then lies.' },
      { t: 'Abort or ignore', d: 'Abort the previous request with an AbortController, or number requests and render only the latest one.' },
      { t: 'Cache and minimum length', d: 'Remember results per query text, and skip one-letter queries that match almost everything.' }
    ],
    read: [
      { c: 'red', t: 'Red dots are search requests labelled with the query. A red dot marked abort is a request that was cancelled.' },
      { c: 'slate', t: 'Slate dots are results coming back from the search API.' },
      { c: 'gold', t: 'A gold dot means the results came from the client cache. The gold bar under the box is the debounce timer.' },
      { c: 'red', t: 'A red outline around the results list means it shows results for a different query than the box.' }
    ],
    walk: [
      'The user types a word letter by letter, and each keystroke can send a request.',
      'The server answers in a random time, so answers can come back in a different order.',
      'When an old answer lands after a newer one, the list shows results for the wrong query and turns red.',
      'With debounce, the gold bar fills while the user types and a request goes out only after a pause.',
      'With the cache on, typing a word again shows its results at once with a gold dot and no request.'
    ],
    try: [
      'Leave every option off and watch Wrong results shown climb as answers arrive out of order.',
      'Set Stale responses to Abort old requests. Old requests turn into abort dots and wrong results stop.',
      'Move Debounce to 300 ms and compare Requests sent with Requests saved, and see Avg time to results rise a little.',
      'Tick Cache results by query and set Minimum length to 2, then watch Cache hits grow when a word repeats.'
    ],
    complexity: [
      ['Good debounce', '150 to 300 ms'],
      ['Requests for an 11-letter query', '11 without debounce, often 2 or 3 with it'],
      ['Target time to suggestions', 'about 100 to 200 ms after the user pauses'],
      ['Minimum query length', 'usually 2 or 3 characters']
    ],
    pitfalls: [
      'Relying on debounce alone. A pause in the middle of a word still sends two requests that can come back in the wrong order.',
      'Moving keyboard focus into the list. Keep focus in the input and point aria-activedescendant at the highlighted option.',
      'Letting a late response reopen the list after the box was cleared. Abort or ignore it.'
    ],
    quiz: [
      { q: 'The user types "re" then "react". The "re" response arrives last. What goes wrong without any handling?', options: ['Nothing, the browser sorts responses', 'The list shows results for "re" while the box says "react"', 'The request for "react" fails', 'The page reloads'], a: 1, why: 'Responses are rendered in arrival order, so the stale "re" results overwrite the correct ones.' },
      { q: 'What does calling abort() on an AbortController do to a fetch that uses its signal?', options: ['Pauses it', 'Makes the fetch promise reject with an AbortError', 'Retries it', 'Lets it finish and hides the result'], a: 1, why: 'The fetch rejects with an error named AbortError, which you catch and ignore. Create a new controller for the next request.' },
      { q: 'What does a 250 ms debounce mean for a search box?', options: ['Send a request every 250 ms while typing', 'Send a request only after 250 ms with no new keystrokes', 'Cache results for 250 ms', 'Time out requests after 250 ms'], a: 1, why: 'Each keystroke restarts the timer, so only the pause at the end sends a request.' },
      { q: 'In the ARIA combobox pattern, where does keyboard focus stay while the user arrows through suggestions?', options: ['On each option in turn', 'On the input, with aria-activedescendant naming the highlighted option', 'On the listbox', 'On the page body'], a: 1, why: 'Focus stays in the input so typing keeps working, and aria-activedescendant tells screen readers which option is highlighted.' }
    ]
  }
};
