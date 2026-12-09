import { Component, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Simply, Quiz } from './Explain.jsx';
import { extraFor } from '../content/index.js';
import { Icon } from './icons.jsx';
import { rise, spring, stagger } from './motionbits.jsx';
import { App as Reg, hl } from '../registry.js';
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

function CopyBtn({ text }) {
  const [t, setT] = useState('Copy');
  return (
    <button type="button" className="btn ghost" onClick={() => navigator.clipboard.writeText(text).then(() => { setT('Copied'); setTimeout(() => setT('Copy'), 1500); }, () => setT('Copy blocked'))}>{t}</button>
  );
}

/* Sticky jump bar for the lesson's sections; the underline follows the section in view. */
function SecNav({ secs }) {
  const [cur, setCur] = useState(secs[0][0]);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      let on = secs[0][0];
      for (const [id] of secs) {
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
        <a key={id} href={'#' + id} className={cur === id ? 'on' : ''} onClick={e => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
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
  const [secs] = useState(() => [['watch', 'Watch it', 'play'], x && ['simply', 'In plain words', 'bulb'], ['deep', 'Deep dive', 'route'], l.code && ['code', 'Code', 'spark'], x && x.quiz && ['quiz', 'Quiz', 'quiz']].filter(Boolean));
  return (
    <article className={'lesson t-' + l.track}>
      <motion.header className="lhead" variants={stagger(0.06)} initial="hidden" animate="show">
        <div>
          <motion.p variants={rise} className="meta"><span className="trackdot" />{track.name}, lesson {trackLs.indexOf(l) + 1} of {trackLs.length}</motion.p>
          <motion.h1 variants={rise}>{l.title}</motion.h1>
          <motion.p variants={rise} className="blurb">{l.blurb}</motion.p>
        </div>
        <motion.div variants={rise}>
          <motion.button type="button" className={'btn ' + (on ? 'on' : 'ghost')} aria-pressed={on} onClick={() => progress.toggle(l.id)} whileTap={{ scale: 0.95 }}>
            {on && <Icon n="check" />}{on ? 'Learned' : 'Mark as learned'}
          </motion.button>
        </motion.div>
      </motion.header>
      <SecNav secs={secs} />
      <motion.section className="viz-host" id="watch" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.12 }}>
        <Guard>
          {v.kind === 'frames' ? <FramePlayer l={l} v={v} /> : v.kind === 'sim' ? <SimPlayer l={l} v={v} /> : <CustomViz v={v} />}
        </Guard>
      </motion.section>
      {x && <Simply id={l.id} x={x} />}
      <div className="cols" id="deep">
        <section className="prose" dangerouslySetInnerHTML={{ __html: l.body }} />
        <aside className="facts">
          {l.table && (
            <section>
              <h3>{l.table.title}</h3>
              <div className="tblw"><table>
                <thead><tr>{l.table.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
                <tbody>{l.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j && l.table.mono !== false ? 'mono' : ''}>{c}</td>)}</tr>)}</tbody>
              </table></div>
            </section>
          )}
          {l.practice && (
            <section>
              <h3>{l.practice.title || 'Practice'}</h3>
              <ol className="practice">{l.practice.items.map((p, i) => <li key={i}>{p}</li>)}</ol>
            </section>
          )}
        </aside>
      </div>
      {l.code && (
        <section className="codeblk" id="code">
          <div className="codehead"><h2>{l.code.title || 'Code'}</h2><CopyBtn text={l.code.src.trim()} /></div>
          <pre><code dangerouslySetInnerHTML={{ __html: hl(l.code.src.trim()) }} /></pre>
        </section>
      )}
      {x && x.quiz && x.quiz.length > 0 && <Quiz key={l.id} id={l.id} quiz={x.quiz} />}
      <nav className="pager" aria-label="Lesson navigation">
        {prev && <a href={'#' + prev.id}><span>Previous</span><b>{prev.title}</b></a>}
        {next && <a className="nx" href={'#' + next.id}><span>Next</span><b>{next.title}</b></a>}
      </nav>
    </article>
  );
}
