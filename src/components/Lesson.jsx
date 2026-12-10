import { Component, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Quiz, ReadMore, TryList } from './Explain.jsx';
import PictureIt from './PictureIt.jsx';
import { TOURS } from '../content/tours.js';
import { extraFor } from '../content/index.js';
import { codeFor } from '../content/code.js';
import CodeTabs from './CodeTabs.jsx';
import { Icon } from './icons.jsx';
import { spring } from './motionbits.jsx';
import { App as Reg } from '../registry.js';
import { progress, useDone } from '../store.js';
import { TRACKS } from '../App.jsx';
import FramePlayer from './FramePlayer.jsx';
import SimPlayer from './SimPlayer.jsx';

function CustomViz({ v }) {
  const host = useRef();
  useEffect(() => {
    const el = host.current;
    const stop = v.mount(el);
    return () => { if (typeof stop === 'function') stop(); el.innerHTML = ''; };
  }, [v]);
  return <div ref={host} />;
}

class Guard extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(e) { console.error(e); }
  render() {
    if (this.state.err) return <p className="cap err">This animation failed to start: {String(this.state.err.message || this.state.err)}</p>;
    return this.props.children;
  }
}

/* Jump links to the lesson's sections; the highlight follows the section in view. */
function SecNav({ secs }) {
  const [cur, setCur] = useState(secs[0][0]);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let on = secs[0][0];
      if (window.scrollY > 40) for (const [id] of secs) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.35) on = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) on = secs[secs.length - 1][0];
      setCur(on);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [secs]);
  return (
    <nav className="secnav" aria-label="Lesson sections">
      {secs.map(([id, label, icon]) => (
        <a key={id} href={'#' + id} className={cur === id ? 'on' : ''} onClick={e => { e.preventDefault(); const el = document.getElementById(id); if (!el) return; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: Reg.reduced ? 'auto' : 'smooth', block: 'start' }); }}>
          <Icon n={icon} />{label}
          {cur === id && <motion.span layoutId="secnav-u" className="secnav-u" transition={spring} />}
        </a>
      ))}
    </nav>
  );
}

export default function Lesson({ l }) {
  const done = useDone();
  const order = TRACKS.flatMap(t => Reg.lessons.filter(x => x.track === t.id));
  const k = order.indexOf(l), prev = order[k - 1], next = order[k + 1];
  const track = TRACKS.find(t => t.id === l.track);
  const trackLs = Reg.lessons.filter(x => x.track === l.track);
  const on = done.has(l.id);
  const v = l.viz;
  const x = extraFor(l.id);
  const tries = v.kind === 'frames' || !TOURS[l.id]; // without a guided tour, the experiments come right after the pictures
  const [secs] = useState(() => [['watch', 'Watch', 'play'], x && ['picture', 'Picture it', 'picture'], l.code && ['code', 'Code', 'code'], x && x.quiz && ['quiz', 'Quiz', 'quiz'], ['deep', 'Notes', 'book']].filter(Boolean));
  return (
    <article className={'lesson t-' + l.track}>
      <header className="lhead">
        <div className="lhead-t">
          <p className="meta">{track.name} <b>{trackLs.indexOf(l) + 1}/{trackLs.length}</b></p>
          <h1>{l.title}</h1>
        </div>
        <SecNav secs={secs} />
        <motion.button type="button" className={'btn ' + (on ? 'on' : 'ghost')} aria-pressed={on} onClick={() => progress.toggle(l.id)} whileTap={{ scale: 0.95 }}>
          <Icon n="check" />{on ? 'Learned' : 'Mark as learned'}
        </motion.button>
      </header>
      <section className="viz-host" id="watch" aria-label="Animation">
        <Guard>
          {v.kind === 'frames' ? <FramePlayer l={l} v={v} /> : v.kind === 'sim' ? <SimPlayer l={l} v={v} /> : <CustomViz v={v} />}
        </Guard>
      </section>
      {x && <PictureIt id={l.id} x={x} />}
      {tries && x && x.try && x.try.length > 0 && <TryList id={l.id} items={x.try} />}
      {l.code && <CodeTabs key={'code-' + l.id} id={l.id} title={l.code.title} versions={codeFor(l)} />}
      {x && x.quiz && x.quiz.length > 0 && <Quiz key={l.id} id={l.id} quiz={x.quiz} />}
      <ReadMore l={l} x={x} tries={!tries} />
      <nav className="pager" aria-label="Lesson navigation">
        {prev && <a href={'#' + prev.id}><span>Previous</span><b>{prev.title}</b></a>}
        {next && <a className="nx" href={'#' + next.id}><span>Next</span><b>{next.title}</b></a>}
      </nav>
    </article>
  );
}
