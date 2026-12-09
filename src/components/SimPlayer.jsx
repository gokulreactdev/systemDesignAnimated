import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import Stage3D from '../three/Stage3D.jsx';
import { App as Reg, esc } from '../registry.js';
import { hasWebGL, useMode } from '../store.js';
import { Legend, ModeToggle } from './FramePlayer.jsx';
import { AnimatePresence, motion } from 'motion/react';

/*
  Runs a system design simulation. The simulation itself (lessons/sd.js) is plain JS:
  it ticks a clock, describes its nodes and packets, and renders its controls as HTML.
  This player owns the clock loop and shows the result either in 3D or as the flat SVG.
*/
export default function SimPlayer({ v }) {
  const mode = useMode();
  const [simRef] = useState(() => ({ current: null }));
  const [gen, setGen] = useState(0);
  const has3d = hasWebGL && !!v.scene3d;
  const use3d = has3d && mode === 'webgl';
  const [running, setRunning] = useState(!Reg.reduced);
  const [spd, setSpd] = useState(1);
  const box = useRef(), cap = useRef(), stats = useRef(), svg = useRef(), fig = useRef();
  const st = useRef({ running, spd, use3d });
  st.current = { running, spd, use3d };

  useEffect(() => {
    let handler = null;
    const say = (t, bad) => {
      const c = cap.current;
      if (!c) return;
      c.textContent = t;
      c.classList.toggle('err', !!bad);
      c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
    };
    const api = {
      say,
      controls(html, fn) { box.current.innerHTML = html; handler = fn; },
      get(k) {
        const el = box.current.querySelector(`[data-k="${k}"]`);
        if (!el) return undefined;
        if (el.type === 'checkbox') return el.checked;
        if (el.type === 'range') return +el.value;
        return el.value;
      },
      set(k, val) {
        const el = box.current.querySelector(`[data-k="${k}"]`);
        if (!el) return;
        if (el.type === 'checkbox') el.checked = !!val; else el.value = val;
      },
      setOptions(k, items, val) {
        const el = box.current.querySelector(`[data-k="${k}"]`);
        if (el) { el.innerHTML = items.map(([a, b]) => `<option value="${esc(a)}">${esc(b)}</option>`).join(''); if (val != null) el.value = val; }
      }
    };
    const b = box.current;
    const fire = (el, val) => { if (handler && el.dataset.k) handler(el.dataset.k, val, el); statT = 1e9; };
    const onInput = e => {
      const el = e.target;
      if (el.type === 'range') {
        const o = b.querySelector(`[data-out="${el.dataset.k}"]`);
        if (o) o.textContent = el.value + (el.dataset.unit || '');
        fire(el, +el.value);
      }
    };
    const onChange = e => {
      const el = e.target;
      if (el.type === 'checkbox') fire(el, el.checked);
      else if (el.tagName === 'SELECT') fire(el, el.value);
    };
    const onClick = e => { const bt = e.target.closest('button[data-k]'); if (bt) fire(bt, true); };
    const onKey = e => { if (e.key === 'Enter' && e.target.matches('input[type=text]')) { e.preventDefault(); fire(e.target, 'enter'); } };
    b.addEventListener('input', onInput);
    b.addEventListener('change', onChange);
    b.addEventListener('click', onClick);
    b.addEventListener('keydown', onKey);

    say(v.intro + (Reg.reduced ? ' Press play to start the simulation.' : ''));
    simRef.current = v.mount(api);
    let raf = 0, last = 0, statT = 1e9;
    const frame = ts => {
      const dt = Math.min(50, ts - (last || ts));
      last = ts;
      const sim = simRef.current, s = st.current;
      if (s.running && sim) sim.tick(dt * s.spd);
      if (!s.use3d && sim && svg.current && fig.current) {
        const W = fig.current.clientWidth, H = fig.current.clientHeight;
        if (W) svg.current.innerHTML = sim.draw(W, H);
      }
      statT += dt;
      if (statT > 250 && sim && stats.current) { statT = 0; stats.current.innerHTML = sim.stats(); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      b.removeEventListener('input', onInput);
      b.removeEventListener('change', onChange);
      b.removeEventListener('click', onClick);
      b.removeEventListener('keydown', onKey);
      b.innerHTML = '';
      simRef.current = null;
    };
  }, [v, gen, simRef]);

  const build = useMemo(() => (W, D) => (simRef.current && simRef.current.scene ? simRef.current.scene(W, D) : { items: [] }), [simRef]);
  const packets = useMemo(() => (W, D) => (simRef.current && simRef.current.packets ? simRef.current.packets(W, D) : []), [simRef]);
  const pick = id => { if (simRef.current && simRef.current.click) simRef.current.click(id); };
  const height = v.height3d || Math.max(420, (v.height || 400) + 30);

  return (
    <div className="viz sim">
      <div className="stagecol">
        <div className="stagebar">
          <span className="stepn live"><i className={running ? 'beat' : ''} />{running ? 'Live simulation' : 'Paused'}</span>
          <ModeToggle mode={mode} has3d={has3d} />
        </div>
        {use3d
          ? <Stage3D key={'s' + gen} build={build} packets={packets} live depth={7} onPick={pick} height={height} label={v.alt || 'Simulation'} />
          : (
            <div className="fig" ref={fig} style={{ minHeight: v.height || 400 }}>
              <svg ref={svg} role="img" aria-label={v.alt || 'Simulation'} onPointerDown={e => { const g = e.target.closest('[data-id]'); if (g) pick(g.dataset.id); }} />
            </div>
          )}
        <p className="cap" ref={cap} aria-live="polite" />
        <div className="ctrls">
          <div className="inputs simc" ref={box} />
          <div className="transport">
            <motion.button type="button" className="ib play" aria-label={running ? 'Pause' : 'Play'} onClick={() => setRunning(r => !r)} whileTap={{ scale: 0.88 }} whileHover={{ scale: 1.06 }}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={running ? 'pa' : 'pl'} initial={{ scale: 0.4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ duration: 0.15 }}><Icon n={running ? 'pause' : 'play'} /></motion.span>
              </AnimatePresence>
            </motion.button>
            <label className="speed">Speed <select value={spd} aria-label="Simulation speed" onChange={e => setSpd(+e.target.value)}>
              <option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option>
            </select></label>
            <button type="button" className="btn ghost" onClick={() => setGen(g => g + 1)}>Reset</button>
          </div>
        </div>
      </div>
      <div className="side-panel"><h3>{v.panel || 'Live numbers'}</h3><div className="stats" ref={stats} /><Legend items={v.legend} /></div>
    </div>
  );
}
