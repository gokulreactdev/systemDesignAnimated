import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { App as Reg } from '../registry.js';
import { TRACKS } from '../App.jsx';
import { hasWebGL, useDone } from '../store.js';
import { PICTURES } from '../content/pictures.js';
import Stage3D from '../three/Stage3D.jsx';
import { compute, initOpts, initVals } from './FramePlayer.jsx';
import { Picto } from './PictureIt.jsx';
import { Reveal, Ring, rise, stagger } from './motionbits.jsx';
import { Icon } from './icons.jsx';
import Film from './Film.jsx';

/* The first system design simulation, running by itself until somebody taps one of its parts. */
function HeroStage() {
  const l = Reg.byId['request-journey'];
  const [sim] = useState(() => {
    let press = () => {};
    const s = l.viz.mount({ say() {}, controls(_, fn) { press = fn; }, get() {}, set() {}, setOptions() {} });
    return { s, press: (k, v) => press(k, v) };
  });
  useEffect(() => {
    let raf = 0, last = 0, t = 0, n = 0;
    const frame = ts => {
      const dt = Math.min(50, ts - (last || ts));
      last = ts;
      sim.s.tick(dt);
      t += dt;
      if (t > 13000 && !sim.mine) { t = 0; n++; sim.press('dns', n % 2 === 1); sim.press('cache', n % 2 === 1); sim.press('go', true); } // alternate a warm and a cold trip
      raf = requestAnimationFrame(frame);
    };
    if (!Reg.reduced) raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sim]);
  const build = useMemo(() => (W, D) => {
    const sc = sim.s.scene(W, D), can = new Map((sim.s.hands && !Reg.reduced ? sim.s.hands() : []).map(h => [h.id, h.do]));
    return { ...sc, items: sc.items.map(it => (can.has(it.pid) ? { ...it, pick: true, tip: can.get(it.pid) } : it)) };
  }, [sim]);
  const tap = id => { sim.mine = true; sim.s.click(id); };
  const packets = useMemo(() => (W, D) => sim.s.packets(W, D), [sim]);
  return <Stage3D build={build} packets={packets} onPick={tap} live sway depth={7} az={0.42} height={520} label="A web request travelling from a browser through DNS, a CDN, a load balancer and an app server to a cache and a database" />;
}

/* Thumbnail of a lesson: a real frame of the algorithm, which plays while you point at it, or the parts of the system in a row. */
function Thumb({ l, play }) {
  const v = l.viz;
  const run = useMemo(() => (v.kind === 'frames' ? compute(v, initVals(v), initOpts(v)) : null), [v]);
  const rest = run ? Math.floor(run.frames.length * 0.42) : 0;
  const [i, setI] = useState(rest);
  const svg = useRef();
  const [box, setBox] = useState(null);
  useLayoutEffect(() => { // zoom in on what is drawn
    if (!svg.current) return;
    const b = svg.current.getBBox();
    if (b.width > 20) setBox(`${b.x - 6} ${b.y - 6} ${b.width + 12} ${b.height + 12}`);
  }, []);
  useEffect(() => {
    if (!run || !play || Reg.reduced) { setI(rest); return; }
    const t = setInterval(() => setI(j => (j + 1) % run.frames.length), 260);
    return () => clearInterval(t);
  }, [play, run, rest]);
  if (run) {
    const f = run.frames[i], W = 460, H = v.height || 340;
    let html = '';
    try { html = f.s ? v.draw(f.s, W, H, run.data, initOpts(v)) : ''; } catch (e) { console.error(e); }
    return <svg ref={svg} className="thumb-svg" viewBox={box || `0 0 ${W} ${H}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  const ic = PICTURES[l.id].pairs.map(p => p[2]);
  return (
    <span className="thumb-row" aria-hidden="true">
      {ic.map((n, k) => <span key={k} className={'thumb-ic k' + k}><Picto n={n} size={30} stroke={1.6} /></span>)}
    </span>
  );
}

function Card({ l, n, done }) {
  const [hot, setHot] = useState(false);
  return (
    <motion.li variants={rise} className="lcard">
      <a href={'#' + l.id} onPointerEnter={e => e.pointerType === 'mouse' && setHot(true)} onPointerLeave={() => setHot(false)} onFocus={() => setHot(true)} onBlur={() => setHot(false)}>
        <span className="thumb mat"><Thumb l={l} play={hot} />{done && <span className="lcard-ok"><Icon n="check" /></span>}</span>
        <span className="lcard-t"><i>{n}</i>{l.title}</span>
      </a>
    </motion.li>
  );
}

export default function Home() {
  const done = useDone();
  return (
    <div className="home">
      <section className="hero">
        <motion.div className="hero-t" variants={stagger(0.07)} initial="hidden" animate="show">
          <motion.h1 variants={rise}>See how software works</motion.h1>
          <motion.p variants={rise}>{Reg.lessons.length} moving models of algorithms and system design. Drag the parts, break things, and guess what happens next.</motion.p>
          <motion.div variants={rise} className="cta">
            <a className="btn" href="#request-journey"><Icon n="play" />Follow a web request</a>
            <a className="btn ghost" href="#sorting">Sort some numbers</a>
          </motion.div>
        </motion.div>
        {hasWebGL && <div className="hero-stage"><HeroStage /></div>}
      </section>
      <Film />
      <div>
        {TRACKS.map(t => {
          const ls = Reg.lessons.filter(l => l.track === t.id), n = ls.filter(l => done.has(l.id)).length;
          return (
            <section key={t.id} className="track" aria-labelledby={'t-' + t.id}>
              <div className="track-h">
                <h2 id={'t-' + t.id}>{t.name}</h2>
                <Ring value={n / ls.length} size={44} stroke={5} color="var(--accent-ink)"><b>{n}</b></Ring>
                <span className="track-n">of {ls.length} learned</span>
              </div>
              <Reveal as="ol" className="lcards" gap={0.04} amount={0.05}>{ls.map((l, i) => <Card key={l.id} l={l} n={i + 1} done={done.has(l.id)} />)}</Reveal>
            </section>
          );
        })}
      </div>
    </div>
  );
}
