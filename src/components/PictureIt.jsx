import { motion } from 'motion/react';
import { PICTURES } from '../content/pictures.js';
import { PICTOS } from './pictos.js';
import { Reveal, rise, spring } from './motionbits.jsx';

export const Picto = ({ n, size = 24, stroke = 1.75 }) => { const C = PICTOS[n]; return C ? <C size={size} strokeWidth={stroke} aria-hidden="true" /> : null; };

/* A tiny growth curve for a Big-O value, so "O(n log n)" can be seen as a shape. */
const CURVES = [
  [/!|\^|ⁿ/, 'M4 36H30C40 36 42 22 43 4', 'var(--red)'],
  [/³/, 'M4 36C30 36 42 26 48 4', 'var(--red)'],
  [/²|m · n/, 'M4 36C28 35 46 24 56 4', 'var(--red)'],
  [/n log n|\) log V/, 'M4 36C26 30 46 18 60 6', 'var(--gold)'],
  [/^O\(log/, 'M4 36C10 25 26 23 60 22', 'var(--c4)'],
  [/^O\(1\)/, 'M4 30H60', 'var(--c4)'],
  [/^O\(/, 'M4 36L60 12', 'var(--gold)']
];
export const isBigO = v => /^O\(/.test(v);
export function Curve({ v }) {
  const c = CURVES.find(([re]) => re.test(v));
  return (
    <svg className="curveg" viewBox="0 0 64 40" aria-hidden="true">
      <path d="M4 2V36H62" className="curveg-ax" />
      <motion.path d={c[1]} style={{ stroke: c[2] }} initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2 }} />
    </svg>
  );
}

const first = s => (s.match(/^.*?[.?!](?=\s|$)/) || [s])[0];

/* The lesson as pictures: an everyday thing next to the part of the system it stands for, then one icon per idea. */
export default function PictureIt({ id, x }) {
  const p = PICTURES[id], cost = (x.complexity || []).filter(([, v]) => isBigO(v));
  if (!p) return null;
  return (
    <section className="picture" id="picture" aria-labelledby="picture-h">
      <h2 id="picture-h">{x.tldr}</h2>
      <Reveal className="pairs" gap={0.12}>
        {p.pairs.map(([a, at, b, bt], i) => (
          <motion.figure key={i} className="pair" variants={rise}>
            <div className="pair-a"><Picto n={a} size={52} stroke={1.4} /><span>{at}</span></div>
            <motion.span className="pair-eq" aria-label="is like" initial={{ scale: 0, rotate: -90 }} whileInView={{ scale: 1, rotate: 0 }} viewport={{ once: true }} transition={{ ...spring, delay: 0.25 + i * 0.12 }}>=</motion.span>
            <div className="pair-b mat"><Picto n={b} size={52} stroke={1.4} /><span>{bt}</span></div>
          </motion.figure>
        ))}
      </Reveal>
      <Reveal as="ul" className="ideas" gap={0.08}>
        {x.ideas.map((d, i) => (
          <motion.li key={i} variants={rise}>
            <span className={'idea-ic k' + i}><Picto n={p.ideas[i]} size={26} /></span>
            <div><h3>{d.t}</h3><p>{first(d.d)}</p></div>
          </motion.li>
        ))}
      </Reveal>
      {cost.length > 0 && (
        <Reveal as="dl" className="costs" gap={0.06} aria-label="Cost">
          {cost.map(([k, v], i) => <motion.div key={i} variants={rise}><Curve v={v} /><dt>{k}</dt><dd>{v}</dd></motion.div>)}
        </Reveal>
      )}
    </section>
  );
}
