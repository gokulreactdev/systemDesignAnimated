import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import Stage3D from '../three/Stage3D.jsx';
import { DSA3D } from '../three/scenes-dsa.js';
import { hasWebGL, setMode, useMode } from '../store.js';
import { motion } from 'motion/react';
import { spring } from './motionbits.jsx';
import { App as Reg } from '../registry.js';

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
    return { data, frames, err: false, pseudo: ps };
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

  const rebuild = useCallback((nv, no, play) => {
    const r = compute(v, nv, no);
    setRun(r);
    setI(0);
    setPlaying(!!play && !r.err);
  }, [v]);

  useEffect(() => {
    if (!playing) return;
    if (i >= frames.length - 1) { setPlaying(false); return; }
    // Hold the first frame a little longer so the starting state can be seen before it changes.
    const wait = i === 0 ? Math.max(1100, DELAYS[speed - 1]) : DELAYS[speed - 1];
    const t = setTimeout(() => setI(j => Math.min(frames.length - 1, j + 1)), wait);
    return () => clearTimeout(t);
  }, [playing, i, frames, speed]);

  const togglePlay = useCallback(() => {
    if (err) return;
    setPlaying(p => {
      if (!p && i >= frames.length - 1) setI(0);
      return !p;
    });
  }, [err, i, frames.length]);
  const stepBy = useCallback(d => { setPlaying(false); setI(j => Math.max(0, Math.min(frames.length - 1, j + d))); }, [frames.length]);

  useEffect(() => {
    const onKey = e => {
      if (!host.current || !document.body.contains(host.current)) return;
      if (e.target.matches('input[type=text],input[type=search],select,textarea')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
      else if (e.key === ' ' && !e.target.matches('button,input')) { e.preventDefault(); togglePlay(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stepBy, togglePlay]);

  const build3d = useMemo(() => (W, D) => (f.s ? scene({ s: f.s, d: data, opts, W, D, fi: i, frames }) : { items: [], hud: [] }), [f, data, opts, i, frames, scene]);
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
            ? <Stage3D build={build3d} height={height} label={v.alt || 'Animation'} />
            : <FlatFig height={v.height || 360} alt={v.alt || 'Animation'} render={f.s ? (W, H) => v.draw(f.s, W, H, data, opts) : null} />}
        </div>
        <p className={'cap big' + (err ? ' err' : '')} aria-live="polite">
          <motion.span key={i + ':' + (f.msg || '')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>{f.msg || ''}</motion.span>
        </p>
        <div className="ctrls">
          <div className="transport">
            <PlayButton playing={playing} className={!playing && i === 0 && !err ? 'beckon' : ''} onClick={togglePlay} />
            <button type="button" className="ib" aria-label="Back to start" onClick={() => { setPlaying(false); setI(0); }}><Icon n="reset" /></button>
            <button type="button" className="ib" aria-label="Previous step" onClick={() => stepBy(-1)}><Icon n="prev" /></button>
            <button type="button" className="ib" aria-label="Next step" onClick={() => stepBy(1)}><Icon n="next" /></button>
            <span className="ruler"><input type="range" min="0" max={frames.length - 1} value={i} aria-label="Step" style={{ '--k': frames.length > 1 ? i / (frames.length - 1) : 1 }} onChange={e => { setPlaying(false); setI(+e.target.value); }} /></span>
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
