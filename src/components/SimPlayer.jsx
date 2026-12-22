import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Icon } from './icons.jsx';
import Stage3D from '../three/Stage3D.jsx';
import { App as Reg, esc } from '../registry.js';
import { hasWebGL, useMode } from '../store.js';
import { TOURS } from '../content/tours.js';
import { Legend, ModeToggle, PlayButton } from './FramePlayer.jsx';
import { Ask, HandsBar } from './Hands.jsx';

const GUESS = Object.assign({}, ...Object.values(import.meta.glob('../content/guesses-*.js', { eager: true })).flatMap(m => Object.values(m)));

/*
  Runs a live simulation. The simulation itself (src/lessons) is plain JS: it ticks a clock, describes
  its nodes and packets, and renders its controls as HTML. This player owns the clock, shows the result
  in 3D or as the flat SVG, and plays the lesson's guided tour by working those same controls.
  A simulation may also offer: hands() -> [{ id, do }], the things that can be tapped right now (id is the
  pid of a scene item, click(id) does it), drag(id, phase, x, z, W, D) for items marked `grab`, and a `hint`.
  Before its most surprising step the tour asks for a guess (src/content/guesses-*.js).
*/
const FADE = { initial: { opacity: 0, x: 16 }, animate: { opacity: 1, x: 0 }, transition: { duration: 0.18 } };

export default function SimPlayer({ l, v }) {
  const mode = useMode();
  const steps = TOURS[l.id] || [];
  const [simRef] = useState(() => ({ current: null }));
  const [gen, setGen] = useState(0);
  const has3d = hasWebGL && !!v.scene3d;
  const use3d = has3d && mode === 'webgl';
  const [running, setRunning] = useState(!Reg.reduced);
  const [spd, setSpd] = useState(1);
  const [ti, setTi] = useState(0);
  const [auto, setAuto] = useState(!Reg.reduced && steps.length > 0);
  const box = useRef(), cap = useRef(), stats = useRef(), svg = useRef(), fig = useRef(), fill = useRef();
  const [acts, setActs] = useState([]);
  const [hint, setHint] = useState('');
  // The guess: null, or { picked } while it is being asked, and the reader's answer once the step has run.
  const guess = GUESS[l.id];
  const [ask, setAsk] = useState(false);
  const [bid, setBid] = useState(null);
  const [told, setTold] = useState(false);
  const [asked, setAsked] = useState(false); // the reader pressed Next, so the question may take the focus
  const from = useRef([0, 0]);
  const touched = useRef(false); // the reader has changed something since the tour last set the stage
  const st = useRef({});
  st.current = { running, spd, use3d, ti, auto, ask, mine: bid };
  // Tour clock: `t` is the time spent on the current step, `q` holds actions still to come.
  const [tour] = useState(() => ({ t: 0, q: [], run: null }));
  const [look] = useState(() => ({ at: null }));
  look.at = steps[ti] ? steps[ti].at : null;

  useEffect(() => {
    let handler = null, statT = 1e9;
    const b = box.current;
    const say = (t, bad) => {
      const c = cap.current;
      if (!c) return;
      c.textContent = t;
      c.classList.toggle('err', !!bad);
      c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
    };
    const find = k => b.querySelector(`[data-k="${k}"]`);
    const number = el => { const o = b.querySelector(`[data-out="${el.dataset.k}"]`); if (o) o.textContent = el.value + (el.dataset.unit || ''); };
    const api = {
      say,
      controls(html, fn) { b.innerHTML = html; handler = fn; },
      get(k) {
        const el = find(k);
        if (!el) return undefined;
        if (el.type === 'checkbox') return el.checked;
        if (el.type === 'range') return +el.value;
        return el.value;
      },
      set(k, val) {
        const el = find(k);
        if (!el) return;
        if (el.type === 'checkbox') el.checked = !!val; else el.value = val;
        if (el.type === 'range') number(el);
      },
      setOptions(k, items, val) {
        const el = find(k);
        if (el) { el.innerHTML = items.map(([a, t]) => `<option value="${esc(a)}">${esc(t)}</option>`).join(''); if (val != null) el.value = val; }
      }
    };
    const fire = (el, val) => { if (handler && el.dataset.k) handler(el.dataset.k, val, el); statT = 1e9; };
    const mine = e => { if (e.isTrusted) { touched.current = true; setAuto(false); } }; // the reader took over: stop the tour
    const onInput = e => {
      const el = e.target;
      mine(e);
      if (el.type === 'range') {
        number(el);
        fire(el, +el.value);
      } else if (el.type === 'text') fire(el, el.value);
    };
    const onChange = e => {
      const el = e.target;
      mine(e);
      if (el.type === 'checkbox') fire(el, el.checked);
      else if (el.tagName === 'SELECT') fire(el, el.value);
    };
    const onClick = e => { const bt = e.target.closest('button[data-k]'); if (bt) { mine(e); fire(bt, true); } };
    const onKey = e => { if (e.key === 'Enter' && e.target.matches('input[type=text]')) { e.preventDefault(); fire(e.target, 'enter'); } };
    b.addEventListener('input', onInput);
    b.addEventListener('change', onChange);
    b.addEventListener('click', onClick);
    b.addEventListener('keydown', onKey);

    say(v.intro + (Reg.reduced ? ' Press play to start the simulation.' : ''));
    simRef.current = v.mount(api);
    touched.current = false;
    setHint(simRef.current.hint || '');

    /* Tour: work the controls the way a reader would, and light up the ones that change. */
    const glow = el => { const n = el.closest('label') || el; n.classList.remove('touched'); void n.offsetWidth; n.classList.add('touched'); };
    const setCtl = (k, val, quiet) => {
      const el = find(k);
      if (!el) return;
      if (el.type === 'checkbox') { if (el.checked === val) return; el.checked = val; el.dispatchEvent(new Event('change', { bubbles: true })); }
      else { if (el.value === String(val)) return; el.value = val; el.dispatchEvent(new Event(el.type === 'range' ? 'input' : 'change', { bubbles: true })); }
      if (!quiet) glow(el);
    };
    const act = s => {
      for (const k in s.set) setCtl(k, s.set[k]);
      if (s.click && simRef.current.click) simRef.current.click(s.click);
      for (const p of s.press || []) {
        const [k, ms] = Array.isArray(p) ? p : [p, 0];
        tour.q.push({ at: tour.t + ms, fn: () => { const el = find(k); if (el) { el.click(); glow(el); } } });
      }
    };
    tour.run = j => { tour.t = 0; tour.q = []; act(steps[j]); };
    if (steps.length) {
      // Fresh start at step j: settings of the steps before it, then any steps it continues, then the step itself.
      const j = st.current.ti;
      let r = j;
      while (r > 0 && steps[r].chain) r--;
      for (let i = 0; i < r; i++) for (const k in steps[i].set) setCtl(k, steps[i].set[k], true);
      const waits = steps.slice(r + 1, j + 1).map(s => (s.chain === true ? 3500 : s.chain));
      tour.t = -waits.reduce((a, x) => a + x, 0); tour.q = [];
      let at = tour.t;
      act(steps[r]);
      waits.forEach((ms, i) => { at += ms; tour.q.push({ at, fn: () => act(steps[r + 1 + i]) }); });
    }

    let raf = 0, last = 0;
    const frame = ts => {
      const dt = Math.min(50, ts - (last || ts));
      last = ts;
      const sim = simRef.current, s = st.current;
      if (s.running && sim) {
        sim.tick(dt * s.spd);
        tour.t += dt * s.spd;
        for (const e of tour.q.filter(x => x.at <= tour.t)) { tour.q.splice(tour.q.indexOf(e), 1); e.fn(); }
        const step = steps[s.ti], betting = guess && s.ti === guess.step && s.mine != null && s.mine >= 0;
        if (betting && tour.t > (guess.after || 4000)) setTold(true); // first watch, then hear whether the guess was right
        if (step && s.auto) {
          const k = tour.t / Math.max((step.sec || 10) * 1000, betting ? (guess.after || 4000) + 7000 : 0);
          if (fill.current) fill.current.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`;
          if (k >= 1) {
            if (s.ti < steps.length - 1) {
              const j = s.ti + 1;
              if (guess && guess.step === j && s.mine == null) { if (!s.ask) { st.current.ask = true; setAsked(false); setAsk(true); } } // wait for the guess; the simulation keeps running
              else { st.current.ti = j; setTi(j); if (touched.current && !steps[j].keep) setGen(g => g + 1); else tour.run(j); }
            }
            else { st.current.auto = false; setAuto(false); }
          }
        }
      }
      if (!s.use3d && sim && svg.current && fig.current) {
        const { width: W, height: H } = svg.current.getBoundingClientRect(); // the drawing area, below the stage bar
        if (W) svg.current.innerHTML = sim.draw(W, H);
      }
      statT += dt;
      if (statT > 250 && sim && stats.current) {
        statT = 0; stats.current.innerHTML = sim.stats();
        if (sim.hands) { const h = sim.hands(); setActs(o => (o.length === h.length && o.every((a, i) => a.id === h[i].id && a.do === h[i].do) ? o : h)); }
      }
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
  }, [v, gen, simRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (j, play = auto) => {
    if (j < 0 || j >= steps.length) return;
    setRunning(true);
    setAuto(play);
    setAsk(false);
    setTi(j);
    if (j === ti + 1 && auto === play && (!touched.current || steps[j].keep)) { st.current.ti = j; tour.run(j); } // carry on from what is on the stage
    else { st.current.ti = j; setGen(g => g + 1); }
  };
  /* "Next" stops at the guess too; picking a step from the list goes straight there. */
  const next = () => { if (guess && guess.step === ti + 1 && bid == null) { setAsked(true); setAsk(true); setRunning(true); } else goTo(ti + 1); };
  const bet = k => { setBid(k); setTold(false); goTo(guess.step); };
  const build = useMemo(() => (W, D) => {
    const sim = simRef.current, sc = sim && sim.scene ? sim.scene(W, D) : { items: [] };
    if (sim && sim.hands) {
      const can = new Map(sim.hands().map(h => [h.id, h.do]));
      sc.items = sc.items.map(it => (it.pid != null && can.has(it.pid) ? { ...it, pick: true, tip: can.get(it.pid) } : it));
    }
    return look.at ? { ...sc, items: [...sc.items, { t: 'marker', k: 'tour-marker', at: look.at }] } : sc;
  }, [simRef, look]);
  const packets = useMemo(() => (W, D) => (simRef.current && simRef.current.packets ? simRef.current.packets(W, D) : []), [simRef]);
  const pick = id => { if (simRef.current && simRef.current.click) { setAuto(false); setAsk(false); setRunning(true); touched.current = true; simRef.current.click(id); } };
  const hold = e => {
    const sim = simRef.current;
    if (!sim || !sim.drag) return null;
    if (e.phase === 'start') { from.current = [e.x, e.z]; touched.current = true; setAuto(false); setAsk(false); setRunning(true); }
    const [x, z] = e.phase === 'cancel' ? from.current : [e.x, e.z]; // Escape puts it back where it was
    return sim.drag(e.id, e.phase, x, z, e.W, e.D);
  };
  const height = v.height3d || Math.max(420, (v.height || 400) + 30);
  const step = steps[ti], last = ti === steps.length - 1;

  return (
    <div className="viz sim">
      <div className="stagecol">
        <div className="stagewrap">
          <div className="stagebar">
            <span className="live"><i className={running ? 'beat' : ''} />{running ? 'Live' : 'Paused'}</span>
            <ModeToggle mode={mode} has3d={has3d} />
          </div>
          {use3d
            ? <Stage3D key={'s' + gen} build={build} packets={packets} live wide={false} depth={8.6} az={0.42} onPick={pick} onHold={hold} height={height} label={v.alt || 'Simulation'} />
            : (
              <div className="fig mat" ref={fig} style={{ minHeight: v.height || 400 }}>
                <svg ref={svg} role="img" aria-label={v.alt || 'Simulation'} onPointerDown={e => { const g = e.target.closest('[data-id]'); if (g) pick(g.dataset.id); }} />
              </div>
            )}
        </div>
        {steps.length > 0 && (
          <ol className="tour" aria-label="Steps of the guided tour">
            {steps.map((s, i) => (
              <li key={i} className={i === ti ? 'on' : i < ti ? 'past' : ''}>
                <button type="button" onClick={() => goTo(i)} aria-current={i === ti ? 'step' : undefined}>
                  <span className="tour-tr">{i === ti ? <i key={ti} ref={fill} style={auto ? undefined : { transform: 'scaleX(1)' }} /> : null}</span>
                  <span className="tour-n">{i + 1}</span><span className="tour-t">{s.t}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
        <HandsBar hint={(use3d && hint) || (acts.length ? 'Tap the parts on the stage to change them.' : '')} actions={acts} onAct={pick} />
        <div className="ctrls">
          <div className="transport">
            <PlayButton playing={running} onClick={() => setRunning(r => !r)} />
            <button type="button" className="ib" aria-label="Restart" title="Restart" onClick={() => { setRunning(true); setAuto(!Reg.reduced && steps.length > 0); setAsk(false); setBid(null); setTi(0); st.current.ti = 0; setGen(g => g + 1); }}><Icon n="reset" /></button>
            <label className="speed"><span className="sr">Speed</span><select value={spd} aria-label="Simulation speed" onChange={e => setSpd(+e.target.value)}>
              <option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option>
            </select></label>
          </div>
          <div className="inputs simc" ref={box} />
        </div>
      </div>
      <div className="side-panel">
        <p className="sr" role="status">{ask && !asked ? guess.q : ''}</p>
        {step && ask && (
          <div className="stepcard asking">
            <p className="stepcard-n"><b>?</b> Take a guess first</p>
            <Ask q={guess.q} options={guess.options.map((label, id) => ({ id, label }))} a={guess.a} picked={null} onPick={bet} onSkip={() => bet(-1)} focus={asked} then=".stepcard-b .btn:not(.ghost)" />
          </div>
        )}
        {step && !ask && (
          <div className="stepcard">
            <div aria-live="polite">
              <motion.div key={ti} {...FADE}>
                <p className="stepcard-n"><b>{ti + 1}</b> of {steps.length}</p>
                <h2>{step.t}</h2>
                {(told || !(guess && ti === guess.step && bid != null && bid >= 0)) && <p className="stepcard-d">{step.d}</p>}
                {guess && ti === guess.step && bid != null && bid >= 0 && (
                  <p className={'bet' + (told ? (bid === guess.a ? ' ok' : ' bad') : '')}>
                    {told ? <><b>{bid === guess.a ? 'You guessed right.' : `It was: ${guess.options[guess.a]}.`}</b> {guess.why}</> : <>Your guess: <b>{guess.options[bid]}</b>. Watch.</>}
                  </p>
                )}
              </motion.div>
            </div>
            <div className="stepcard-b">
              <button type="button" className="btn ghost sq" aria-label="Previous step" disabled={ti === 0} onClick={() => goTo(ti - 1)}><Icon n="left" /></button>
              {last
                ? <button type="button" className="btn" onClick={() => goTo(0, !Reg.reduced)}><Icon n="reset" />Watch again</button>
                : <button type="button" className="btn" onClick={next}>Next<Icon n="right" /></button>}
              {!auto && !last && !Reg.reduced && <button type="button" className="linkbtn" onClick={() => goTo(ti, true)}>Resume auto-play</button>}
            </div>
          </div>
        )}
        <p className="cap" ref={cap} aria-live="off" />
        <div className="live-panel"><h3>{v.panel || 'Live numbers'}</h3><div className="stats" ref={stats} /></div>
        <Legend items={v.legend} />
      </div>
    </div>
  );
}
