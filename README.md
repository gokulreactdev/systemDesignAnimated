# Moving Parts 3D

**[Open the live demo](https://movingparts.netlify.app/)** · free, no sign-up, works on phones

![The home page: a web request travelling between 3D models of a browser, DNS, servers, a cache and a database on a green cutting mat](docs/home.jpg)

An animated study site for algorithms and system design. Every lesson is a small 3D model on a cutting mat. Algorithms play step by step with their pseudocode lighting up. Design topics are live simulations with a guided tour that works the controls for you, until you take over and break things yourself.

You can put your hands on the models: drag a bar in the sorting lesson, a town on Dijkstra's map or a server around the hash ring, tap a server to crash it, and the lesson recalculates as you go. "Quiz me" pauses an algorithm and asks what it will do next, and each simulation asks for a guess before its most surprising step. Nothing depends on dragging: every lesson also works with taps, buttons and text fields.

**38 lessons in four tracks**

| Track | Lessons |
| --- | --- |
| Data structures and algorithms | Big-O, two pointers, sliding window, binary search, sorting, linked lists, stacks and queues, hash tables, BSTs, heaps, BFS/DFS, Dijkstra, dynamic programming, backtracking |
| System design | Request journey, load balancing, caching, CDNs, replication, consistent hashing, message queues, rate limiting, CAP, circuit breakers, URL shortener case study, estimation |
| Frontend system design | Rendering (CSR, SSR, SSG, streaming), critical rendering path and Core Web Vitals, bundles and caching, client data caching, real-time updates, autocomplete case study |
| Mobile app system design | App architecture, offline-first sync, flaky networks, push notifications, releases and rollouts, infinite feed case study |

Pictures come first. Almost every lesson opens on its 3D stage (with a flat 2D version), and big-O and estimation open on an interactive chart and calculator. Next come three "this is like that" picture pairs and a four-question quiz. The written notes, things to try, reference table and practice questions are folded away at the end. Most lessons also have a code example, with JavaScript shown first. Progress is saved in the browser.

### Code languages

- Algorithms and backend system design: JavaScript, Python and Java
- Frontend system design: JavaScript
- Mobile: JavaScript plus Kotlin or Swift; the push notification example, which runs on a server, has JavaScript, Python and Java

![Quick sort on the 3D stage, with the matching line of pseudocode highlighted](docs/sorting.jpg)

## Stack

- React 19 and Vite
- three.js through React Three Fiber and drei for the 3D stages
- Motion for interface animation, Lucide for icons
- Self-hosted fonts from Fontsource; the built site makes no requests to other hosts

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
npm run preview    # serve the built site
npm run check      # run every simulation, guided tour, tap, drag and quiz question headlessly and validate the output
npm run icons      # rebuild the icon imports after changing src/content/pictures.js
```

The build uses relative paths (`base: './'`), so `dist/` can be hosted from any folder or static host. Pushing to `main` runs the checks and publishes the site to GitHub Pages (`.github/workflows/deploy.yml`).

## Project layout

```
src/
  main.jsx              entry: fonts, styles, lesson modules
  App.jsx               tracks, sidebar, routing (URL hash)
  registry.js           shared lesson registry, HTML escaper, code highlighter, control builders
  store.js              learned lessons and 3D/flat preference (localStorage)
  components/           home and lesson pages, players, picture section, quiz, notes
  three/                3D stage and mat, animated objects (devices.jsx), scene items, colours, algorithm scenes
  lessons/
    dsa.js              algorithm lessons (step-by-step frames)
    sd.js               backend system design simulations
    web-*.js, mob-*.js  frontend and mobile simulations (loaded automatically)
    simkit.js           shared simulation toolkit: clock, packets, 2D boxes, 3D nodes
  content/tours.js      the guided tour of each simulation
  content/guesses-*.js  the guess each simulation asks for before a surprising step
  content/predict.js    "Quiz me" questions for the algorithm lessons
  content/pictures.js   picture pairs and icons for each lesson
  content/*-extra.js    short explainers and quizzes, keyed by lesson id
  content/code/         code examples in other languages, named <lesson id>.<extension>
scripts/check-sims.mjs     headless checker for all simulations: controls, tours, taps, drags and guesses
scripts/check-hands.mjs    the same for taps and drags in the algorithm lessons (src/three/hands-dsa.js)
scripts/check-predict.mjs  answers every quiz question a second way (src/content/predict.js)
scripts/make-pictos.mjs writes src/components/pictos.js
```

## Adding a lesson

1. Add a lesson object with `App.add({ id, track, title, blurb, viz, body, table, practice, code })` in the matching file under `src/lessons/`. For a live simulation, use `kind: 'sim'` with a `mount(api)` that returns `tick`, `draw`, `stats`, `scene` and `packets`, and wrap it with `sim3d()` from `simkit.js`.
2. Add its explainer and quiz to a `src/content/*-extra.js` file under the same id, and its picture pairs to `src/content/pictures.js` (then run `npm run icons`).
3. For a live simulation, add a tour to `src/content/tours.js`. `node scripts/check-sims.mjs <lesson id> --tour` prints what the simulation does at each step. Return `hands()` (what can be tapped now), `click(id)` and, for items marked `grab`, `drag(...)` so readers can work the model, and add a guess to `src/content/guesses-*.js`.
4. For more code languages, add files such as `src/content/code/<lesson id>.js` or `.java` (`.py`, `.kt` and `.swift` also work). Each one becomes a tab.
5. Run `npm run check` and `npm run build`.

Packet colours follow one convention across simulations: red for a request going out, blue for a response coming back, gold for a third kind such as a pushed event, and red with an outline for a failure.

## Contributing

Corrections, bug reports and new lessons are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

- The idea of guided, isometric system diagrams was inspired by [Designed to Scale](https://designed-to-scale.vercel.app/).
- Icons by [Lucide](https://lucide.dev). Fonts are Inter, Rubik and JetBrains Mono, under the SIL Open Font License.

## License

[MIT](LICENSE)
