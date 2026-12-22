import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import Stage3D from '../three/Stage3D.jsx';
import { DSA3D } from '../three/scenes-dsa.js';
import { hasWebGL, setMode, store, useMode } from '../store.js';
import { motion } from 'motion/react';
import { spring } from './motionbits.jsx';
import { App as Reg } from '../registry.js';
import { HANDS } from '../three/hands-dsa.js';
import { PREDICT } from '../content/predict.js';
import { Ask, HandsBar } from './Hands.jsx';

const DELAYS = [1800, 1300, 950, 700, 480, 320, 200, 110, 50];

export function Legend({ items }) {
  if (!items || !items.length) return null;
  return <div className="legend mat">{items.map(([c, t], i) => <span key={i}><i style={{ background: c }} />{t}</span>)}</div>;
}

export function ModeToggle({ mode, has3d }) {
  if (!has3d) return null;
  return (
    <div className="mode" role="group" aria-label="Drawing style">
      {[['webgl', '3D'], ['flat', 'Flat']].map(([m, t]) => {
        const on = m === 'webgl' ? mode === 'webgl' : mode !== 'webgl';
        return (
          <button key={m} type="button" aria-pressed={on} onClick={() => setMode(m)}>
            {on && <motion.span layoutId="mode-pill" className="mode-pill" transition={spring} />}
            <span>{t}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PlayButton({ playing, onClick, className = '' }) {
  return (
    <motion.button type="button" className={'ib play ' + className} aria-label={playing ? 'Pause' : 'Play'} onClick={onClick} whileTap={{ scale: 0.9 }}>
        <motion.span key={playing ? 'pa' : 'pl'} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.12 }}><Icon n={playing ? 'pause' : 'play'} /></motion.span>
    </motion.button>
  );
}

/* The 2D drawing: the lesson's own SVG renderer, sized to its box. */
export function FlatFig({ height, alt, render, onPointerDown }) {
  const fig = useRef();
  const [sz, setSz] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = fig.current.querySelector('svg'); // the drawing area, below the stage bar
    const ro = new ResizeObserver(([e]) => setSz({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  let html = '';
  if (sz.w && render) { try { html = render(sz.w, sz.h); } catch (e) { console.error(e); } }
  return (
    <div className="fig mat" ref={fig} style={{ minHeight: height }}>
      <svg role="img" aria-label={alt} dangerouslySetInnerHTML={{ __html: html }} onPointerDown={onPointerDown} />
    </div>
  );
}

export const initVals = v => Object.fromEntries((v.fields || []).map(f => [f.id, f.value]));
export const initOpts = v => Object.fromEntries((v.options || []).map(o => [o.id, o.value]));

export function compute(v, vals, opts) {
  try {
    const data = v.parse(vals, opts);
    let frames = v.frames(data, opts);
    if (frames.length > 6000) frames = frames.slice(0, 6000);
    if (!frames.length) frames = [{ s: null, msg: 'Nothing to show.' }];
    const ps = typeof v.pseudo === 'function' ? v.pseudo(data, opts) : v.pseudo || [];
    return { data, frames, err: false, pseudo: ps, vals };
  } catch (e) {
    return { data: null, frames: [{ s: null, msg: e.message }], err: true, pseudo: typeof v.pseudo === 'function' ? [] : v.pseudo || [] };
  }
}

export default function FramePlayer({ l, v }) {
  const mode = useMode();
  const scene = DSA3D[l.id];
  const use3d = hasWebGL && scene && mode === 'webgl';
  const [vals, setVals] = useState(() => initVals(v));
  const [opts, setOpts] = useState(() => initOpts(v));
  const [run, setRun] = useState(() => compute(v, initVals(v), initOpts(v)));
  const [i, setI] = useState(0);
  // Lessons start playing as soon as they open (unless the reader prefers reduced motion).
  const [playing, setPlaying] = useState(() => !Reg.reduced && !run.err);
  const [speed, setSpeed] = useState(v.speed || 5);
  const host = useRef();
  const { frames, data, err, pseudo } = run;
  const f = frames[Math.min(i, frames.length - 1)];

  // Quiz mode: before a step that has a question, stop and ask what will happen.
  const [quiz, setQuiz] = useState(() => store.get('mp-quiz', false));
  const [ask, setAsk] = useState(null); // { q, options, a, at: step, play: carry on afterwards, picked }
  const [score, setScore] = useState([0, 0]);
  // Hands on the stage: what the reader is doing right now, and what the caption says about it.
  const hands = use3d ? HANDS[l.id] : null;
  const [note, setNote] = useState('');
  const [held, setHeld] = useState(null);
  const [mem] = useState(() => ({}));

  const rebuild = useCallback((nv, no, play) => {
    const r = compute(v, nv, no);
    setRun(r);
    setI(0);
    setAsk(null);
    setNote('');
    mem.sel = null;
    setPlaying(!!play && !r.err);
  }, [v, mem]);

  const question = useCallback(j => {
    if (!quiz || j >= frames.length - 1 || !PREDICT[l.id]) return null;
    try { return PREDICT[l.id]({ frames, i: j, data, opts }); } catch (e) { console.error(e); return null; }
  }, [quiz, frames, data, opts, l.id]);
  /* Move on to the next step, or ask about it first. */
  const forward = useCallback(play => {
    const q = question(i);
    setNote('');
    if (q) { setPlaying(false); setAsk({ ...q, at: i, play }); }
    else setI(j => Math.min(frames.length - 1, j + 1));
  }, [question, i, frames.length]);
  const answer = useCallback(id => {
    if (!ask || ask.picked != null) return;
    setAsk({ ...ask, picked: id });
    setScore(([a, b]) => [a + (id === ask.a ? 1 : 0), b + 1]);
  }, [ask]);
  const afterAsk = useCallback(() => {
    if (!ask) return;
    setAsk(null);
    setI(Math.min(frames.length - 1, ask.at + 1));
    setPlaying(ask.play);
  }, [ask, frames.length]);
  useEffect(() => { // show the verdict for a moment, then the step itself
    if (!ask || ask.picked == null) return;
    const t = setTimeout(afterAsk, ask.picked === ask.a ? 1100 : 2400);
    return () => clearTimeout(t);
  }, [ask, afterAsk]);

  useEffect(() => {
    if (!playing) return;
    if (i >= frames.length - 1) { setPlaying(false); return; }
    // Hold the first frame a little longer so the starting state can be seen before it changes.
    const wait = i === 0 ? Math.max(1100, DELAYS[speed - 1]) : DELAYS[speed - 1];
    const t = setTimeout(() => forward(true), wait);
    return () => clearTimeout(t);
  }, [playing, i, frames, speed, forward]);

  const togglePlay = useCallback(() => {
    if (err) return;
    setNote('');
    if (ask) { setAsk(null); setI(j => Math.min(frames.length - 1, j + 1)); setPlaying(true); return; } // play means "just show me"
    setPlaying(p => {
      if (!p && i >= frames.length - 1) setI(0);
      return !p;
    });
  }, [err, i, frames.length, ask]);
  const seek = useCallback(j => { setPlaying(false); setAsk(null); setNote(''); setI(Math.max(0, Math.min(frames.length - 1, j))); }, [frames.length]);
  const stepBy = useCallback(d => {
    if (d > 0 && !ask) { setPlaying(false); forward(false); } else seek(i + d);
  }, [seek, forward, ask, i]);

  useEffect(() => {
    const onKey = e => {
      if (!host.current || !document.body.contains(host.current)) return;
      if (e.target.matches('input,select,textarea') || document.body.classList.contains('holding')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
      else if (e.key === ' ' && !e.target.matches('button,a,summary')) { e.preventDefault(); togglePlay(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stepBy, togglePlay]);

  /* Turn what a hand did (see hands-dsa.js) into new input, a new step or a caption. */
  const apply = (r, phase) => {
    if (!r) return;
    if (r.i != null) { seek(r.i); return; }
    setNote(r.say || '');
    setHeld(r.held || null);
    if (!r.vals) { if (phase === 'tap') setPlaying(false); return; } // hold still, so the words can be read and the second piece tapped
    const nv = { ...run.vals, ...r.vals }, no = { ...opts, ...r.opts }, run2 = compute(v, nv, no);
    if (run2.err) { setNote(run2.frames[0].msg); return; }
    if (r.seed) run2.frames.seed = r.seed;
    let start = r.show === 'last' && phase === 'move' ? run2.frames.length - 1 : 0;
    if (r.after) {
      const old = compute(v, { ...nv, ...r.after }, no).frames;
      while (start < run2.frames.length - 1 && old[start] && old[start].msg === run2.frames[start].msg) start++;
      start = Math.min(run2.frames.length - 1, start + (r.skip || 0));
    }
    if (r.opts) { mem.opts = mem.opts || opts; setOpts(no); }
    setVals(nv);
    setRun(run2);
    setI(start);
    setAsk(null);
    if (phase !== 'move') setPlaying(!Reg.reduced);
  };
  const ctx = { vals: run.vals, opts, data, frames, i, s: f.s, mem };
  const tap = id => {
    if (ask) { const o = ask.options.find(x => 'ask:' + x.id === id); if (o) answer(o.id); return; }
    if (hands && hands.tap && f.s) apply(hands.tap(id, ctx), 'tap');
  };
  const hold = e => {
    if (!hands || !hands.hold) return null;
    if (e.phase === 'start') { mem.back = { vals, run, i }; setPlaying(false); setAsk(null); }
    if (e.phase === 'cancel') { const b = mem.back; setVals(b.vals); setRun(b.run); setI(b.i); setNote(''); setHeld(null); return null; }
    const r = hands.hold(e, ctx);
    apply(r, e.phase === 'end' ? 'end' : 'move');
    return r && r.at;
  };
  const changed = (v.fields || []).some(fd => vals[fd.id] !== fd.value) || vals.map != null;

  const build3d = useMemo(() => (W, D) => {
    if (!f.s) return { items: [], hud: [] };
    const out = scene({ s: f.s, d: data, opts, W, D, fi: i, frames, held });
    if (ask) { // the possible answers glow and can be tapped
      const at = new Map(ask.options.filter(o => o.at).map(o => [o.at, o]));
      return { ...out, items: out.items.map(it => { const o = at.get(it.k); return o && ask.picked == null ? { ...it, pick: true, pid: 'ask:' + o.id, ask: true, tip: o.label } : it; }) };
    }
    if (!hands) return out;
    const c = { data, frames, i, s: f.s };
    return { ...out, items: out.items.map(it => { const p = hands.part(it, c); return !p ? it : mem.sel === (p.pid ?? it.k) ? { ...it, ...p, ask: true, c: 'act', glow: true } : { ...it, ...p }; }) };
  }, [f, data, opts, i, frames, scene, ask, hands, held, mem, note]); // eslint-disable-line react-hooks/exhaustive-deps
  const extra = v.extra && f.s ? v.extra(f.s, data, opts) : '';
  const height = v.height3d || Math.max(380, (v.height || 360) + 40);

  return (
    <div className="viz" ref={host}>
      <div className="stagecol">
        <div className="stagewrap">
          <div className="stagebar">
            <span className="live">Step {i + 1} of {frames.length}</span>
            <ModeToggle mode={mode} has3d={hasWebGL && !!scene} />
          </div>
          {use3d
            ? <Stage3D build={build3d} onPick={tap} onHold={hands && hands.hold && !ask ? hold : undefined} height={height} label={v.alt || 'Animation'} />
            : <FlatFig height={v.height || 360} alt={v.alt || 'Animation'} render={f.s ? (W, H) => v.draw(f.s, W, H, data, opts) : null} />}
        </div>
        <p className="sr" role="status">{ask && ask.play && ask.picked == null ? ask.q : ''}</p>
        {ask
          ? <Ask key={'ask' + ask.at} {...ask} onPick={answer} onSkip={afterAsk} tapToo={use3d && ask.options.some(o => o.at)} focus={!ask.play} then='[aria-label="Next step"]' />
          : <p className={'cap big' + (err ? ' err' : '')} aria-live={playing || held ? 'off' : 'polite'}>
            <motion.span key={i + ':' + (note || f.msg || '')} initial={{ opacity: 0, y: held ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: held ? 0.05 : 0.2 }}>{note || f.msg || ''}</motion.span>
          </p>}
        <HandsBar hint={hands && hands.hint}>
          {changed && <button type="button" className="btn ghost sm" onClick={() => { const o = mem.opts || opts; mem.opts = null; setOpts(o); setVals(initVals(v)); rebuild(initVals(v), o, !Reg.reduced); }}><Icon n="reset" />Reset example</button>}
          {PREDICT[l.id] && (
            <button type="button" className={'btn sm quizme' + (quiz ? '' : ' ghost')} aria-pressed={quiz} onClick={() => { const on = !quiz; setQuiz(on); store.set('mp-quiz', on); setAsk(null); setScore([0, 0]); if (on && i >= frames.length - 1) setI(0); if (on && !err) setPlaying(!Reg.reduced); }}>
              <Icon n="quiz" />{quiz ? (score[1] ? `${score[0]} of ${score[1]} right` : 'Quiz on') : 'Quiz me'}
            </button>
          )}
        </HandsBar>
        <div className="ctrls">
          <div className="transport">
            <PlayButton playing={playing} className={!playing && i === 0 && !err ? 'beckon' : ''} onClick={togglePlay} />
            <button type="button" className="ib" aria-label="Back to start" onClick={() => seek(0)}><Icon n="reset" /></button>
            <button type="button" className="ib" aria-label="Previous step" onClick={() => stepBy(-1)}><Icon n="prev" /></button>
            <button type="button" className="ib" aria-label="Next step" onClick={() => stepBy(1)}><Icon n="next" /></button>
            <span className="ruler"><input type="range" min="0" max={frames.length - 1} value={i} aria-label="Step" style={{ '--k': frames.length > 1 ? i / (frames.length - 1) : 1 }} onChange={e => seek(+e.target.value)} /></span>
            <label className="speed">Speed <input type="range" min="1" max="9" value={speed} aria-label="Speed" onChange={e => setSpeed(+e.target.value)} /></label>
          </div>
          <form className="inputs" onSubmit={e => { e.preventDefault(); rebuild(vals, opts, true); }}>
            {(v.options || []).map(o => (
              <label key={o.id}>{o.label}
                <select value={opts[o.id]} onChange={e => {
                  const no = { ...opts, [o.id]: e.target.value };
                  setOpts(no);
                  if (v.onOption) v.onOption(o.id, e.target.value, host.current);
                  rebuild(vals, no, !Reg.reduced);
                }}>{o.choices.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}</select>
              </label>
            ))}
            {(v.fields || []).map(fd => (
              <label key={fd.id}>{fd.label}
                <input type="text" value={vals[fd.id]} style={{ width: (fd.w || 12) + 'em' }} spellCheck="false" autoComplete="off"
                  onChange={e => setVals(o => ({ ...o, [fd.id]: e.target.value }))} />
              </label>
            ))}
            <button type="submit" className="btn ghost">Run</button>
            {v.random && <button type="button" className="btn ghost" onClick={() => {
              const r = v.random(opts);
              const nv = { ...vals };
              Object.keys(nv).forEach(k => { if (r[k] != null) nv[k] = r[k]; });
              setVals(nv);
              rebuild(nv, opts, true);
            }}>Random</button>}
          </form>
        </div>
      </div>
      <div className="side-panel">
        {v.pseudo && (
          <div className="live-panel">
            <h3>{v.pseudoTitle || 'Pseudocode'}</h3>
            <ol className="pseudo">{pseudo.map((line, k) => (
              <li key={k} className={k === f.line ? 'on' : ''}>
                {k === f.line && <motion.span layoutId="pseudo-hl" className="pseudo-hl" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
                <span className="pseudo-t">{line.replace(/\s{2,}#/, '  #')}</span>
              </li>
            ))}</ol>
          </div>
        )}
        <div className="extra" dangerouslySetInnerHTML={{ __html: extra }} />
        <Legend items={v.legend} />
      </div>
    </div>
  );
}
