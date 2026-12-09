import { useEffect, useMemo, useState } from 'react';
import { App as Reg } from '../registry.js';
import { TRACKS } from '../App.jsx';
import { hasWebGL, useDone, useMode } from '../store.js';
import Stage3D from '../three/Stage3D.jsx';
import { heroScene } from '../three/scenes-dsa.js';
import { FlatFig } from './FramePlayer.jsx';
import { motion } from 'motion/react';
import { CountUp, Reveal, Ring, rise, spring, stagger } from './motionbits.jsx';
import { Icon } from './icons.jsx';
import { EXTRA } from '../content/index.js';

const HEAD = 'Learn algorithms and system design by watching them run';
const HOW = [
  ['play', 'Watch it run', 'Every algorithm plays step by step in 3D while its pseudocode lights up line by line.'],
  ['flask', 'Break it yourself', 'Change the input, kill a server, flood a queue, cut the network, and see what happens.'],
  ['bulb', 'Read it plainly', 'Each lesson comes with an everyday analogy, the big ideas and a guide to the colours.'],
  ['quiz', 'Check yourself', 'A four-question quiz ends every lesson, with an explanation for each answer.']
];

function Hero() {
  const H = Reg.hero;
  const mode = useMode();
  const [frames, setFrames] = useState(() => H.frames());
  const [i, setI] = useState(() => (Reg.reduced ? Math.floor(frames.length * 0.45) : 0));
  useEffect(() => {
    if (Reg.reduced) return;
    if (i < frames.length - 1) { const t = setTimeout(() => setI(i + 1), i ? 150 : 600); return () => clearTimeout(t); }
    const t = setTimeout(() => { setFrames(H.frames()); setI(0); }, 2400);
    return () => clearTimeout(t);
  }, [i, frames, H]);
  const f = frames[i];
  const build = useMemo(() => (W, D) => heroScene({ s: f.s, W, D, fi: i, frames }), [f, i, frames]);
  return (
    <motion.section className="hero-stage" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.35 }}>
      {hasWebGL && mode === 'webgl'
        ? <Stage3D build={build} sway height={330} label="Quick sort sorting a row of bars in 3D" />
        : <FlatFig height={280} alt="Quick sort sorting a row of bars" render={(W, Hh) => H.draw(f.s, W, Hh)} />}
      <p className="cap" aria-live="off"><span className="live-dot" />Quick sort, live: {f.msg}</p>
    </motion.section>
  );
}

export default function Home() {
  const done = useDone();
  const nq = Object.values(EXTRA).reduce((a, x) => a + ((x.quiz && x.quiz.length) || 0), 0);
  const stats = [
    [Reg.lessons.length, 'lessons in ' + TRACKS.length + ' tracks'],
    [Reg.lessons.filter(l => l.viz && l.viz.kind === 'sim').length, 'live simulations'],
    ...(nq ? [[nq, 'quiz questions']] : []),
    [done.size, 'learned so far']
  ];  return (
    <div className="home">
      <section className="hero">
        <div className="aurora" aria-hidden="true"><i /><i /><i /></div>
        <motion.div variants={stagger(0.05)} initial="hidden" animate="show">
          <motion.p variants={rise} className="kicker">Algorithms and systems, in three dimensions</motion.p>
          <h1 className="hero-h" aria-label={HEAD}>
            {HEAD.split(' ').map((w, i) => (
              <motion.span key={i} aria-hidden="true" variants={{ hidden: { opacity: 0, y: 24, filter: 'blur(6px)' }, show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: spring } }}>
                {w === 'watching' ? <em>{w}</em> : w}{' '}
              </motion.span>
            ))}
          </h1>
          <motion.p variants={rise}>{Reg.lessons.length} lessons across algorithms, backend system design, frontend system design and mobile apps. Every algorithm plays step by step in 3D, its pseudocode lighting up as it goes; every design topic is a live simulation with glowing requests you can follow and break: kill a server, cut the network, take a phone offline.</motion.p>
        </motion.div>
        <motion.div className="cta" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.6 }}>
          <motion.a className="btn" href="#big-o" whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}>Start with Big-O</motion.a>
          <motion.a className="btn ghost" href="#request-journey" whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}>Start with system design</motion.a>
          {Reg.byId['web-rendering'] && <motion.a className="btn ghost" href="#web-rendering" whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}>Frontend and mobile</motion.a>}
        </motion.div>
      </section>
      <Hero />
      <Reveal className="stats-row" gap={0.08}>
        {stats.map(([n, t], i) => (
          <motion.div key={i} variants={rise} className="stat"><b><CountUp to={n} /></b><span>{t}</span></motion.div>
        ))}
      </Reveal>
      <Reveal as="section" className="how" gap={0.1} aria-label="How each lesson works">
        {HOW.map(([ic, t, d], i) => (
          <motion.article key={i} variants={rise} whileHover={{ y: -5 }} transition={spring} className="how-card">
            <span className="how-ic"><Icon n={ic} /></span>
            <h3>{t}</h3>
            <p>{d}</p>
          </motion.article>
        ))}
      </Reveal>
      <div className="lines">
        {TRACKS.map(t => {
          const ls = Reg.lessons.filter(l => l.track === t.id);
          const n = ls.filter(l => done.has(l.id)).length;
          return (
            <section key={t.id} className="line" style={{ '--lc': t.color }}>
              <div className="line-head">
                <Ring value={n / ls.length} size={58} stroke={6} color={t.color}><b>{n}</b></Ring>
                <div><h2>{t.name}</h2><p className="count">{ls.length} lessons, {n} learned</p></div>
              </div>
              <Reveal as="ol" className="route" gap={0.04} amount={0.05}>{ls.map((l, i) => (
                <motion.li key={l.id} variants={rise} className={done.has(l.id) ? 'done' : ''}>
                  <motion.a href={'#' + l.id} whileHover={{ x: 6 }} transition={spring}>
                    <span className="route-n">{String(i + 1).padStart(2, '0')}</span>
                    <b>{l.title}</b><span>{l.blurb}</span>
                  </motion.a>
                </motion.li>
              ))}</Reveal>
            </section>
          );
        })}
      </div>
    </div>
  );
}
