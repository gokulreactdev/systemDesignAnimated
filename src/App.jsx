import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ScrollBar, spring } from './components/motionbits.jsx';
import { App as Reg } from './registry.js';
import { useDone } from './store.js';
import { Icon } from './components/icons.jsx';
import Home from './components/Home.jsx';
import Lesson from './components/Lesson.jsx';

export const TRACKS = [
  { id: 'dsa', name: 'Data structures & algorithms', color: 'var(--red)' },
  { id: 'sd', name: 'System design', color: 'var(--slate)' },
  { id: 'web', name: 'Frontend system design', color: 'var(--c4)' },
  { id: 'mob', name: 'Mobile app system design', color: 'var(--c3)' }
];

const routeId = () => decodeURIComponent(location.hash.slice(1)) || 'home';

function Side({ cur, filter }) {
  const done = useDone();
  const f = filter.trim().toLowerCase();
  const groups = TRACKS.map(t => {
    const ls = Reg.lessons.filter(l => l.track === t.id && (!f || (l.title + ' ' + l.blurb + ' ' + (l.tags || '')).toLowerCase().includes(f)));
    if (!ls.length) return null;
    return (
      <div key={t.id} className={'g-' + t.id}>
        <h2>{t.name}</h2>
        <ol>{ls.map(l => (
          <li key={l.id}><a href={'#' + l.id} className={(done.has(l.id) ? 'done ' : '') + (cur === l.id ? 'on' : '')} aria-current={cur === l.id ? 'page' : undefined}>
            {cur === l.id && <motion.span layoutId="side-pill" className="side-pill" transition={spring} />}
            <span className="side-t">{l.title}</span>
          </a></li>
        ))}</ol>
      </div>
    );
  }).filter(Boolean);
  return (
    <nav id="side" className="side" aria-label="Lessons">
      <a href="#home" className={'home-link ' + (cur === 'home' ? 'on' : '')}>All lessons</a>
      {groups.length ? groups : <p className="empty">No lesson matches that search.</p>}
    </nav>
  );
}

export default function App() {
  const [id, setId] = useState(routeId);
  const [filter, setFilter] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const done = useDone();

  useEffect(() => {
    const on = () => { setId(routeId()); setNavOpen(false); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { document.body.classList.toggle('nav-open', navOpen); }, [navOpen]);
  useEffect(() => {
    const close = e => { if (navOpen && !e.target.closest('.side') && !e.target.closest('.top')) setNavOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [navOpen]);

  const lesson = Reg.byId[id];
  const cur = lesson ? id : 'home';
  useEffect(() => { document.title = lesson ? lesson.title + ' · Moving Parts 3D' : 'Moving Parts 3D'; }, [lesson]);

  const pct = done.size / Reg.lessons.length;
  return (
    <MotionConfig reducedMotion="user">
      <ScrollBar />
      <header className="top">
        <button className="menu" type="button" aria-label="Show lessons" aria-controls="side" aria-expanded={navOpen} onClick={() => setNavOpen(o => !o)}><Icon n="menu" /></button>
        <a href="#home" className="brand"><span className="tab" />Moving Parts<sup className="badge3d">3D</sup></a>
        <input className="search" type="search" placeholder="Search lessons" aria-label="Search lessons" autoComplete="off" value={filter}
          onChange={e => { setFilter(e.target.value); if (window.innerWidth <= 860) setNavOpen(true); }} />
        <span className="prog">
          <span className="prog-tr"><motion.i initial={false} animate={{ scaleX: pct }} transition={spring} /></span>
          {done.size} of {Reg.lessons.length} learned
        </span>
      </header>
      <div className="shell">
        <Side cur={cur} filter={filter} />
        <main id="main">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={cur} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
              {lesson ? <Lesson l={lesson} /> : <Home />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <footer className="foot">
        <div>
          <b>Moving Parts</b>
          <p>An animated 3D study guide to data structures, algorithms, and system design for backends, web frontends and mobile apps. Lessons are written for this site; problem names refer to well-known interview exercises you can find on any practice platform. Progress is saved in this browser only.</p>
        </div>
        <p>Keyboard: Space plays or pauses, ← and → step through an animation. Drag a 3D stage to look around it; switch to Flat for the 2D drawing.</p>
      </footer>
    </MotionConfig>
  );
}
