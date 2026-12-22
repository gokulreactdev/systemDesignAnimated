import { useLayoutEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Icon } from './icons.jsx';
import { spring } from './motionbits.jsx';

/* One line under the stage: what the reader can do with their hands, and the same actions as real buttons. */
export function HandsBar({ hint, actions, onAct, children }) {
  return (
    <div className="handsbar">
      {hint && <p className="hands-hint"><Icon n="hand" />{hint}</p>}
      {actions && actions.length > 0 && (
        <div className="hands-acts" role="group" aria-label="Things to do on the stage">
          {actions.map(a => <button key={a.id} type="button" className="btn ghost sm" onClick={() => onAct(a.id)}>{a.do}</button>)}
        </div>
      )}
      {children && <div className="hands-more">{children}</div>}
    </div>
  );
}

/* A question about what happens next. The answers are buttons; on the stage the matching pieces can be tapped too.
   `focus` moves the keyboard here when the reader asked for the question; when it closes, a keyboard that was inside
   goes on to the control that `then` selects. */
export function Ask({ q, options, a, picked, onPick, onSkip, tapToo, focus, then }) {
  const box = useRef(), line = useRef();
  useLayoutEffect(() => {
    const el = box.current, home = el.closest('.viz');
    if (focus) line.current.focus({ preventScroll: true });
    return () => {
      if (!el.contains(document.activeElement)) return;
      setTimeout(() => { const n = home && home.querySelector(then); if (n && document.activeElement === document.body) n.focus({ preventScroll: true }); }, 0);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const done = picked != null, right = done && picked === a, best = options.find(o => o.id === a);
  return (
    <motion.div className="ask" ref={box} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
      <p className="ask-q" ref={line} tabIndex={-1}>{q}{tapToo && !done && <span className="ask-tap"> Tap it on the model, or choose:</span>}</p>
      <div className="ask-opts">
        {options.map(o => {
          const cls = !done ? '' : o.id === a ? ' ok' : o.id === picked ? ' bad' : ' off';
          return (
            <motion.button key={o.id} type="button" className={'ask-opt' + cls} aria-disabled={done} onClick={() => !done && onPick(o.id)}
              animate={{ scale: done && o.id === a ? 1.05 : 1 }} transition={spring}>{cls === ' ok' && <Icon n="check" />}{cls === ' bad' && <Icon n="x" />}{o.label}</motion.button>
          );
        })}
        {!done && <button type="button" className="linkbtn" onClick={onSkip}>Just show me</button>}
      </div>
      <p className="ask-v" role="status">{!done ? '' : right ? 'Right. Watch it happen.' : `Not this time. It is: ${best.label}`}</p>
    </motion.div>
  );
}
