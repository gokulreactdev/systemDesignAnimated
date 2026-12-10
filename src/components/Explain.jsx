import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Icon } from './icons.jsx';
import { Burst, Reveal, Ring, rise, spring } from './motionbits.jsx';
import { isBigO } from './PictureIt.jsx';
import { progress, store, useDone } from '../store.js';

const COL = { red: 'var(--red)', gold: 'var(--gold)', slate: 'var(--slate)', ink: 'var(--ink)', muted: 'var(--muted)' };

/* Everything there is to read about a lesson, folded away under the pictures. */
export function ReadMore({ l, x, tries }) {
  const facts = ((x && x.complexity) || []).filter(([, v]) => !isBigO(v));
  return (
    <details className="more" id="deep">
      <summary><Icon n="book" /><span>Read the full notes</span><Icon n="down" className="more-v" /></summary>
      <div className="more-in">
        <div className="more-main">
          {x && <p className="analogy">{x.analogy}</p>}
          <div className="prose" dangerouslySetInnerHTML={{ __html: l.body }} />
          {x && x.walk && x.walk.length > 0 && (
            <div className="prose"><h3>What happens on the stage</h3><ol>{x.walk.map((w, i) => <li key={i}>{w}</li>)}</ol></div>
          )}
        </div>
        <aside className="facts">
          {tries && x && x.try && x.try.length > 0 && <TryList id={l.id} items={x.try} />}
          {x && x.read && x.read.length > 0 && (
            <section>
              <h3>What the colours mean</h3>
              {x.read.map((r, i) => <p key={i} className="read-row"><i className="chip" style={{ '--c': COL[r.c] || 'var(--ink)' }} />{r.t}</p>)}
            </section>
          )}
          {facts.length > 0 && (
            <section>
              <h3>Numbers to remember</h3>
              <dl className="cx">{facts.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </section>
          )}
          {x && x.pitfalls && x.pitfalls.length > 0 && (
            <section>
              <h3>Common mistakes</h3>
              <ul className="pit">{x.pitfalls.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </section>
          )}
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
    </details>
  );
}

/* Experiments to run on the animation above; ticks are remembered per lesson. */
export function TryList({ id, items }) {
  const [on, setOn] = useState(() => new Set(store.get('mp-try-' + id, [])));
  const flip = i => setOn(s => {
    const n = new Set(s);
    if (n.has(i)) n.delete(i); else n.add(i);
    store.set('mp-try-' + id, [...n]);
    return n;
  });
  return (
    <Reveal as="section" className="try" gap={0.08}>
      <h3>Try this on the stage</h3>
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
  const verdict = score === quiz.length ? 'Perfect. You have got this one.' : score >= quiz.length - 1 ? 'Nearly there. Have a look at the one you missed.' : 'Worth another look: replay the animation, then try again.';

  return (
    <section className="quiz" id="quiz" aria-labelledby="quiz-h">
      <div className="quiz-head">
        <h2 id="quiz-h">Quick quiz</h2>
        <div className="qdots" aria-hidden="true">
          {quiz.map((qq, i) => (
            <motion.i key={i} className={picks[i] == null ? '' : picks[i] === qq.a ? 'ok' : 'bad'} animate={{ scale: i === qi && !finished ? 1.35 : 1 }} transition={spring} />
          ))}
        </div>
      </div>

      <div className="quiz-body">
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
      </div>
    </section>
  );
}
