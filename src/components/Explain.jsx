import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Icon } from './icons.jsx';
import { Burst, Reveal, Ring, rise, slideIn, spring } from './motionbits.jsx';
import { progress, store, useDone } from '../store.js';

const COL = { red: 'var(--red)', gold: 'var(--gold)', slate: 'var(--slate)', ink: 'var(--ink)', muted: 'var(--muted)' };

/* "In plain words": the lesson boiled down for a beginner, from src/content/*-extra.js. */
export function Simply({ id, x }) {
  return (
    <section className="simply" id="simply" aria-labelledby="simply-h">
      <Reveal className="sec-head">
        <motion.p variants={rise} className="eyebrow"><Icon n="bulb" />In plain words</motion.p>
        <motion.h2 variants={rise} id="simply-h">{x.tldr}</motion.h2>
      </Reveal>

      <div className="simply-grid">
        <div className="simply-main">
          <motion.blockquote className="analogy" initial={{ opacity: 0, scale: 0.97 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, amount: 0.5 }} transition={spring}>
            <span className="analogy-tag">Think of it like this</span>
            <p>{x.analogy}</p>
          </motion.blockquote>

          <h3 className="mini-h">The big ideas</h3>
          <Reveal className="ideas" gap={0.09}>
            {x.ideas.map((d, i) => (
              <motion.article key={i} className="idea" variants={rise} whileHover={{ y: -4 }} transition={spring}>
                <span className="idea-n">{i + 1}</span>
                <h4>{d.t}</h4>
                <p>{d.d}</p>
              </motion.article>
            ))}
          </Reveal>

          {x.walk && x.walk.length > 0 && (
            <>
              <h3 className="mini-h">What you are watching</h3>
              <Reveal as="ol" className="walk" gap={0.1}>
                {x.walk.map((w, i) => (
                  <motion.li key={i} variants={slideIn}><span className="walk-dot">{i + 1}</span><p>{w}</p></motion.li>
                ))}
              </Reveal>
            </>
          )}
        </div>

        <aside className="simply-side">
          {x.read && x.read.length > 0 && (
            <Reveal className="card read" gap={0.08}>
              <h3 className="mini-h"><Icon n="eye" />How to read the animation</h3>
              {x.read.map((r, i) => (
                <motion.p key={i} variants={rise} className="read-row">
                  <i className="chip" style={{ '--c': COL[r.c] || 'var(--ink)' }} />{r.t}
                </motion.p>
              ))}
            </Reveal>
          )}
          {x.try && x.try.length > 0 && <TryList id={id} items={x.try} />}
          {x.complexity && x.complexity.length > 0 && (
            <Reveal className="card" gap={0.06}>
              <h3 className="mini-h"><Icon n="spark" />Numbers to remember</h3>
              <dl className="cx">
                {x.complexity.map(([k, v], i) => (
                  <motion.div key={i} variants={rise}><dt>{k}</dt><dd>{v}</dd></motion.div>
                ))}
              </dl>
            </Reveal>
          )}
          {x.pitfalls && x.pitfalls.length > 0 && (
            <Reveal className="card pit" gap={0.08}>
              <h3 className="mini-h"><Icon n="warn" />Common mistakes</h3>
              {x.pitfalls.map((p, i) => <motion.p key={i} variants={rise}>{p}</motion.p>)}
            </Reveal>
          )}
        </aside>
      </div>
    </section>
  );
}

/* Experiments to run on the animation above; ticks are remembered per lesson. */
function TryList({ id, items }) {
  const [on, setOn] = useState(() => new Set(store.get('mp-try-' + id, [])));
  const flip = i => setOn(s => {
    const n = new Set(s);
    if (n.has(i)) n.delete(i); else n.add(i);
    store.set('mp-try-' + id, [...n]);
    return n;
  });
  return (
    <Reveal className="card try" gap={0.08}>
      <h3 className="mini-h"><Icon n="flask" />Try this on the animation</h3>
      <ul>
        {items.map((t, i) => (
          <motion.li key={i} variants={rise}>
            <button type="button" className={'tick' + (on.has(i) ? ' on' : '')} aria-pressed={on.has(i)} onClick={() => flip(i)}>
              <span className="box">
                <AnimatePresence>{on.has(i) && <motion.span key="c" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={spring}><Icon n="check" /></motion.span>}</AnimatePresence>
              </span>
              <span>{t}</span>
            </button>
          </motion.li>
        ))}
      </ul>
      <p className="note">{on.size} of {items.length} tried. Scroll up to the stage and give it a go.</p>
    </Reveal>
  );
}

/* Four-question check, one at a time, with instant feedback. */
const shuffle = qs => qs.map(q => {
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { ...q, options: order.map(i => q.options[i]), a: order.indexOf(q.a) };
});

export function Quiz({ id, quiz: source }) {
  const done = useDone();
  const [quiz, setQuiz] = useState(() => shuffle(source));
  const [qi, setQi] = useState(0);
  const [picks, setPicks] = useState([]);
  const [finished, setFinished] = useState(false);
  const q = quiz[qi];
  const pick = picks[qi];
  const answered = pick != null;
  const score = picks.filter((p, i) => p === quiz[i].a).length;

  const choose = k => { if (!answered) setPicks(p => { const n = [...p]; n[qi] = k; return n; }); };
  const next = () => { if (qi < quiz.length - 1) setQi(qi + 1); else setFinished(true); };
  const restart = () => { setQuiz(shuffle(source)); setPicks([]); setQi(0); setFinished(false); };
  const verdict = score === quiz.length ? 'Perfect. You have got this one.' : score >= quiz.length - 1 ? 'Nearly there. Have a look at the one you missed.' : 'Worth another look: replay the animation and read the plain-words section, then try again.';

  return (
    <section className="quiz" id="quiz" aria-labelledby="quiz-h">
      <div className="quiz-head">
        <p className="eyebrow"><Icon n="quiz" />Check yourself</p>
        <h2 id="quiz-h">Quick quiz</h2>
        <div className="qdots" aria-hidden="true">
          {quiz.map((qq, i) => (
            <motion.i key={i} className={picks[i] == null ? '' : picks[i] === qq.a ? 'ok' : 'bad'} animate={{ scale: i === qi && !finished ? 1.35 : 1 }} transition={spring} />
          ))}
        </div>
      </div>

      <div className="quiz-body">
        <AnimatePresence mode="wait" initial={false}>
          {finished ? (
            <motion.div key="end" className="qend" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={spring}>
              {score === quiz.length && <Burst />}
              <Ring value={score / quiz.length} size={110} stroke={10} color={score >= quiz.length - 1 ? 'var(--slate)' : 'var(--red)'}>
                <b>{score}/{quiz.length}</b>
              </Ring>
              <p className="qverdict">{verdict}</p>
              <div className="qbtns">
                <button type="button" className="btn ghost" onClick={restart}>Try again</button>
                {score >= quiz.length - 1 && !done.has(id) && <button type="button" className="btn" onClick={() => progress.toggle(id)}><Icon n="check" />Mark lesson as learned</button>}
                {done.has(id) && <span className="learned"><Icon n="check" />Learned</span>}
              </div>
            </motion.div>
          ) : (
            <motion.div key={qi} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.25 }}>
              <p className="qn">Question {qi + 1} of {quiz.length}</p>
              <h3 className="qq">{q.q}</h3>
              <div className="qopts" role="group" aria-label="Answers">
                {q.options.map((o, k) => {
                  const right = answered && k === q.a, wrong = answered && k === pick && k !== q.a;
                  return (
                    <motion.button key={k} type="button" className={'qopt' + (right ? ' ok' : '') + (wrong ? ' bad' : '') + (answered && !right && !wrong ? ' fade' : '')}
                      onClick={() => choose(k)} disabled={answered} aria-pressed={pick === k}
                      whileHover={answered ? undefined : { x: 4 }} whileTap={answered ? undefined : { scale: 0.98 }}
                      animate={wrong ? { x: [0, -9, 9, -6, 6, 0] } : right ? { scale: [1, 1.04, 1] } : {}} transition={{ duration: 0.4 }}>
                      <span className="qk">{String.fromCharCode(65 + k)}</span>
                      <span className="qt">{o}</span>
                      {right && <motion.span className="qi" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}><Icon n="check" /></motion.span>}
                      {wrong && <motion.span className="qi" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}><Icon n="x" /></motion.span>}
                    </motion.button>
                  );
                })}
              </div>
              <AnimatePresence>
                {answered && (
                  <motion.div className={'qwhy ' + (pick === q.a ? 'ok' : 'bad')} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <p><b>{pick === q.a ? 'Correct. ' : 'Not quite. '}</b>{q.why}</p>
                    <button type="button" className="btn" onClick={next}>{qi < quiz.length - 1 ? 'Next question' : 'See my score'}</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
