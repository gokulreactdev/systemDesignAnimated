/* Beginner-friendly extras for the frontend lessons on rendering, the critical path and loading: plain strings only. */
export default {
  'web-rendering': {
    tldr: 'Rendering strategy decides where HTML is built: in the browser, on a server per request, or once at build time. That sets how fast content appears, how fresh it is, and what the server pays.',
    analogy: 'CSR is a flat-pack kit you assemble at home. SSR is a meal cooked to order. SSG is a sandwich made this morning and kept in the fridge. Streaming brings the starter while the main course cooks.',
    ideas: [
      { t: 'CSR: the browser does the work', d: 'The server sends an empty page. The browser downloads JavaScript, runs it, fetches data, then renders. Cheap to host, but the screen is blank for a while.' },
      { t: 'SSR: fresh HTML per request', d: 'The server fetches data and renders full HTML every time. Content shows fast once it arrives, but the first byte waits for the slowest data call.' },
      { t: 'SSG: rendered once, served from a CDN', d: 'Pages are built ahead of time and served as files. Fastest and cheapest per view, but the data is only as fresh as the last build.' },
      { t: 'Hydration', d: 'Server-made HTML has no behaviour until the JavaScript loads and attaches event handlers. Until then the page is visible but clicks do nothing.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests: the browser asking for HTML, JavaScript or data, and the app server querying the API.' },
      { c: 'slate', t: 'Slate balls are responses: HTML, the JS bundle, JSON or a late streamed chunk. A slate Screen box means content is visible; its label says if it is clickable.' },
      { c: 'gold', t: 'Gold balls are build-time traffic when you press Rebuild. A gold Screen box means only a loading skeleton is showing.' },
      { c: 'muted', t: 'A dim Screen box is a blank page. Dim boxes such as App server under SSG are not used by that strategy.' }
    ],
    walk: [
      'The browser opens a connection and asks for the page.',
      'With CSR, an empty HTML file comes back from the CDN, then the bundle, then the browser calls the API for data.',
      'With SSR, the app server waits for the API and renders before sending anything, so the first byte is late.',
      'With SSG, the CDN answers at once with HTML made at build time; the Build step box shows how old it is.',
      'With streaming, the shell arrives first and the slow section follows later in the same response.',
      'Finally the JS hydrates the page and the Screen label changes to clickable.'
    ],
    try: [
      'Compare all four strategies with the default settings and read the list at the bottom of the panel: SSG paints first, CSR last.',
      'Set API latency to 1500 ms with SSR. TTFB turns poor. Switch to Streaming SSR and watch the skeleton appear long before the data.',
      'Choose Slow 3G and a 600 KB bundle. Every strategy waits seconds for hydration, which shows why JavaScript size matters everywhere.',
      'Pick SSG, then press Rebuild static pages and watch the gold build traffic. The data age resets to just now.'
    ],
    complexity: [
      ['Good TTFB', '0.8 s or less'],
      ['Good FCP', '1.8 s or less'],
      ['Good LCP', '2.5 s or less (poor above 4 s)'],
      ['Server renders per view', 'CSR 0, SSR 1, SSG 0, streaming 1']
    ],
    pitfalls: [
      'Treating visible as ready. A server-rendered page can look done while clicks do nothing until hydration ends.',
      'Rendering at the edge while the database sits in one region. Each query then travels further, and the page gets slower.',
      'Picking one strategy for the whole site. Most products mix them per route: static marketing pages, streamed search, client-rendered dashboards.'
    ],
    quiz: [
      { q: 'Why is the screen blank for a long time with client-side rendering on a slow phone?', options: ['The CDN is slow', 'The JS bundle must download and run, then fetch data, before anything renders', 'The server renders too much', 'CSS is missing'], a: 1, why: 'CSR chains three steps in a row: empty HTML, then the bundle, then the API call.' },
      { q: 'What makes TTFB slow in classic SSR?', options: ['Hydration', 'Image size', 'The server waits for data and rendering before sending the first byte', 'Browser caching'], a: 2, why: 'Nothing is sent until the whole page is rendered, so the slowest data call is inside the first byte.' },
      { q: 'What is the main downside of static generation?', options: ['Data is only as fresh as the last build', 'High server CPU per request', 'It cannot use a CDN', 'It needs no JavaScript'], a: 0, why: 'Pages are rendered ahead of time, so changes appear only after a rebuild or revalidation.' },
      { q: 'What does streaming SSR send first?', options: ['The full page after all data loads', 'Only JSON', 'Nothing until hydration', 'The shell, with slow sections streamed later'], a: 3, why: 'The shell is flushed at once and suspended sections arrive later as HTML chunks.' }
    ]
  },

  'web-critical-path': {
    tldr: 'Before the first frame, the browser must parse HTML, load blocking CSS and scripts, then lay out and paint. LCP, CLS and INP measure how fast, how stable and how responsive that feels.',
    analogy: 'It is like setting up a shop window. You need the floor plan (HTML) and the style guide (CSS) before arranging anything, and if one worker blocks the door (a long task), customers wait.',
    ideas: [
      { t: 'CSS blocks rendering', d: 'The browser will not paint until it has the stylesheets in the head. Inlining the CSS for the first screen removes that wait.' },
      { t: 'Plain scripts block parsing', d: 'A script without defer or async stops the HTML parser until it downloads and runs. defer runs it after parsing instead.' },
      { t: 'Reserve space for late content', d: 'An image without width and height has no box until it loads, then pushes the text down. That jump counts toward CLS.' },
      { t: 'Short tasks keep input fast', d: 'Any task over 50 ms makes clicks wait. Splitting work and yielding lets the browser paint the response sooner, lowering INP.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests for files. A red-outlined box is the bottleneck right now, such as the parser paused by a script.' },
      { c: 'slate', t: 'Slate balls are files arriving: HTML, CSS, app.js, the image and the font. The slate bar on the screen is the header.' },
      { c: 'gold', t: 'Gold balls are user clicks and the paint after them. The gold block on the screen is the hero image, the LCP element.' },
      { c: 'muted', t: 'Grey text lines use the fallback font; dark lines use the web font. Lines flash red when the layout shifts.' }
    ],
    walk: [
      'The parser requests the page, then the stylesheet and app.js it finds in the head.',
      'With a plain script, the parser box says paused by script until app.js downloads and runs.',
      'The Render box waits for the CSSOM, then draws the first frame on the screen.',
      'The hero image and the web font arrive and repaint the screen; without a size, the text jumps down.',
      'The user clicks three times. Each click waits for the main thread, runs the handler, then paints.',
      'The panel adds up LCP, CLS and INP and colours them good, needs work or poor.'
    ],
    try: [
      'Switch the script to defer. FCP improves, but CLS appears: the earlier paint shows text before the image arrives. Then tick Image has width and height.',
      'Choose Hero image: CSS background with Slow 4G and see LCP turn poor. Then pick img + preload.',
      'Untick the third-party tag and tick Yield to the browser. INP drops from about 600 ms to under 200 ms.',
      'Try font-display swap and then optional, and compare text visibility and CLS.'
    ],
    complexity: [
      ['LCP good / poor', '2.5 s / 4 s'],
      ['INP good / poor', '200 ms / 500 ms'],
      ['CLS good / poor', '0.1 / 0.25'],
      ['Long task', 'over 50 ms']
    ],
    pitfalls: [
      'Lazy-loading the hero image or setting it as a CSS background. The browser finds it late and LCP suffers.',
      'Judging only by lab tests on a fast laptop. The official scores use the 75th percentile of real visits, mostly on phones.',
      'Fixing INP only in your own code while a third-party tag still runs long tasks. Load such tags later or off the main thread.'
    ],
    quiz: [
      { q: 'Which Core Web Vital replaced First Input Delay in 2024?', options: ['LCP', 'INP', 'CLS', 'TTFB'], a: 1, why: 'Interaction to Next Paint became a Core Web Vital in 2024 and measures the full delay of interactions, not just the first.' },
      { q: 'What does defer do to a script?', options: ['Downloads in parallel and runs after parsing, in order', 'Blocks the parser', 'Runs before the CSS loads', 'Skips the script'], a: 0, why: 'Deferred scripts never block the parser and keep document order.' },
      { q: 'Which fix prevents an image from shifting text when it loads?', options: ['Preloading the font', 'Using async', 'Setting width and height or aspect-ratio', 'Inlining CSS'], a: 2, why: 'With a size, the browser reserves the box before the image arrives, so nothing moves.' },
      { q: 'A click waits 300 ms behind a long task. What helps most?', options: ['A bigger image', 'More CSS', 'Removing width and height', 'Breaking long tasks up and yielding to the browser'], a: 3, why: 'Input delay is time waiting for the main thread; shorter tasks let the click run sooner.' }
    ]
  },

  'web-loading': {
    tldr: 'Fast loading means fewer bytes, fewer requests in a chain, and reusing files across visits. Splitting, compression and hashed file names with long cache lifetimes handle each part.',
    analogy: 'Hashed file names are like dated milk cartons. If the date on the carton matches, you never need to check with the shop, and a new batch always gets a new date.',
    ideas: [
      { t: 'Split by route and by change rate', d: 'Vendor code changes rarely, app code often. Separate chunks mean a deploy only invalidates what changed.' },
      { t: 'Lazy load what is not needed now', d: 'Routes the user has not opened do not need to download. Load them on demand or prefetch them when idle.' },
      { t: 'Hash names, cache for a year', d: 'A content hash in the file name lets assets be cached as immutable. Only the HTML is revalidated on each visit.' },
      { t: 'Compress text', d: 'gzip shrinks JavaScript and CSS to about a third; Brotli is usually a bit smaller again. Images and fonts are already compressed.' }
    ],
    read: [
      { c: 'red', t: 'Red balls are requests going to the CDN. A red bar or red ball means a stale cached file was used: old code with new HTML.' },
      { c: 'slate', t: 'Slate balls and bars are bytes downloaded from the network. Longer bars mean more time on the wire.' },
      { c: 'gold', t: 'Gold balls and bars are files served straight from the browser cache, with no network trip.' },
      { c: 'muted', t: 'Grey bars are 304 Not Modified answers: a round trip with no body. The thin line before a bar is waiting for the first byte.' }
    ],
    walk: [
      'The browser connects and fetches the HTML.',
      'The HTML names the CSS, the image and the scripts, so those start together and share the bandwidth.',
      'The font starts only after the CSS arrives, unless it is preloaded.',
      'Scripts run one by one on the main thread, shown as purple blocks in the last row.',
      'The page is ready, and the panel shows bytes, requests and cache hits.',
      'Then the user opens Settings; with lazy routes its chunk loads now, in gold or slate.'
    ],
    try: [
      'Turn on Brotli on a 4G phone and watch downloaded bytes and the waterfall shrink.',
      'Switch Visit to Repeat after a deploy. With one big bundle the whole file downloads again; with split chunks only app.js does.',
      'Choose Caching: plain names, cache 10 min, then Repeat after a deploy. The red ball shows new HTML running old JavaScript.',
      'Pick Split + lazy routes without preload, then tick Preload font and route chunk and compare the ready time.'
    ],
    complexity: [
      ['Hashed assets', 'Cache-Control: max-age=31536000, immutable'],
      ['HTML', 'Cache-Control: no-cache (304 when unchanged)'],
      ['gzip on JavaScript', 'about a third of the original size'],
      ['Brotli vs gzip', 'usually 15 to 20 percent smaller']
    ],
    pitfalls: [
      'Caching files with plain names for a long time. After a deploy users can mix new HTML with old JavaScript and the page breaks.',
      'Deleting old hashed chunks right after a deploy. Users with an open tab then fail to lazy-load the chunks their page expects.',
      'Splitting so much that the page waits on a chain of small requests. Preload what the current route needs.'
    ],
    quiz: [
      { q: 'Why can a hashed file like app.8c41.js be cached for a year?', options: ['Browsers ignore its headers', 'Its name changes whenever its content changes', 'It is always small', 'CDNs never expire it'], a: 1, why: 'A new version gets a new URL, so the old cached copy is never wrong for its URL.' },
      { q: 'Which file should usually be revalidated on every visit?', options: ['The HTML page', 'The vendor chunk', 'The font', 'The hero image'], a: 0, why: 'The HTML names the current hashed files, so it must stay fresh; a 304 makes the check cheap.' },
      { q: 'After a small code change, what does splitting vendor and app code save?', options: ['Nothing', 'Compression time', 'Returning users only download the changed app chunk', 'The HTML request'], a: 2, why: 'The vendor chunk keeps its hash and stays cached; only the changed chunk is new.' },
      { q: 'What problem does preloading a lazy route chunk solve?', options: ['Layout shift', 'Large images', 'Cache invalidation', 'A request chain where the chunk waits for app.js to run'], a: 3, why: 'Without a hint the chunk is discovered only after the main script executes, adding a round trip in series.' }
    ]
  }
};
