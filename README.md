# Moving Parts 3D

An animated study site for algorithms and system design. Every algorithm plays step by step in 3D with its pseudocode lighting up, and every design topic is a live simulation with glowing requests you can follow and break.

**38 lessons in four tracks**

| Track | Lessons |
| --- | --- |
| Data structures and algorithms | Big-O, two pointers, sliding window, binary search, sorting, linked lists, stacks and queues, hash tables, BSTs, heaps, BFS/DFS, Dijkstra, dynamic programming, backtracking |
| System design | Request journey, load balancing, caching, CDNs, replication, consistent hashing, message queues, rate limiting, CAP, circuit breakers, URL shortener case study, estimation |
| Frontend system design | Rendering (CSR, SSR, SSG, streaming), critical rendering path and Core Web Vitals, bundles and caching, client data caching, real-time updates, autocomplete case study |
| Mobile app system design | App architecture, offline-first sync, flaky networks, push notifications, releases and rollouts, infinite feed case study |

Each lesson has a 3D stage (with a flat 2D fallback), a plain-language explainer, a written deep dive, a reference table, practice questions, and a four-question quiz. Most lessons also have a code example, with JavaScript shown first. Progress is saved in the browser.

### Code languages

- Algorithms and backend system design: JavaScript, Python and Java
- Frontend system design: JavaScript
- Mobile: JavaScript plus Kotlin or Swift; the push notification example, which runs on a server, has JavaScript, Python and Java

## Stack

- React 19 and Vite
- three.js through React Three Fiber, drei and postprocessing for the 3D stages
- Motion for interface animation
- Self-hosted fonts from Fontsource; the built site makes no requests to other hosts

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
npm run preview    # serve the built site
npm run check      # run every live simulation headlessly and validate its output
```

The build uses relative paths (`base: './'`), so `dist/` can be hosted from any folder or static host.

## Project layout

```
src/
  main.jsx              entry: fonts, styles, lesson modules
  App.jsx               tracks, sidebar, routing (URL hash), page transitions
  registry.js           shared lesson registry, HTML escaper, code highlighter, control builders
  store.js              learned lessons and 3D/flat preference (localStorage)
  components/           lesson page, players, explainer and quiz, Motion helpers
  three/                3D stage, scene items, effects, colour palettes, algorithm scenes
  lessons/
    dsa.js              algorithm lessons (step-by-step frames)
    sd.js               backend system design simulations
    web-*.js, mob-*.js  frontend and mobile simulations (loaded automatically)
    simkit.js           shared simulation toolkit: clock, packets, 2D boxes, 3D nodes
  content/*-extra.js    plain-language explainers and quizzes, keyed by lesson id
  content/code/         code examples in other languages, named <lesson id>.<extension>
scripts/check-sims.mjs  headless checker for all simulations
```

## Adding a lesson

1. Add a lesson object with `App.add({ id, track, title, blurb, viz, body, table, practice, code })` in the matching file under `src/lessons/`. For a live simulation, use `kind: 'sim'` with a `mount(api)` that returns `tick`, `draw`, `stats`, `scene` and `packets`, and wrap it with `sim3d()` from `simkit.js`.
2. Add its explainer and quiz to a `src/content/*-extra.js` file under the same id.
3. For more code languages, add files such as `src/content/code/<lesson id>.js` or `.java` (`.py`, `.kt` and `.swift` also work). Each one becomes a tab.
4. Run `npm run check` and `npm run build`.

Packet colours follow one convention across simulations: red for a request going out, slate blue for a response coming back, gold for a third kind such as a pushed event, and red with an outline for a failure.
