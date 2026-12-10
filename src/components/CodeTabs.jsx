import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { hl } from '../registry.js';
import { store } from '../store.js';
import { spring } from './motionbits.jsx';

export const LANGS = { js: 'JavaScript', py: 'Python', java: 'Java', kotlin: 'Kotlin', swift: 'Swift' };
const ORDER = Object.keys(LANGS);
const KEY = 'mp-lang';

function CopyBtn({ text }) {
  const [t, setT] = useState('Copy');
  return (
    <button type="button" className="btn ghost" onClick={() => navigator.clipboard.writeText(text).then(() => { setT('Copied'); setTimeout(() => setT('Copy'), 1500); }, () => setT('Copy blocked'))}>{t}</button>
  );
}

/* One code example in several languages. The reader's last choice is remembered across lessons;
   JavaScript is the default. `versions` is a list of { lang, src }. */
export default function CodeTabs({ id, title, versions }) {
  const list = [...versions].sort((a, b) => ORDER.indexOf(a.lang) - ORDER.indexOf(b.lang));
  const [pref, setPref] = useState(() => store.get(KEY, 'js'));
  const cur = list.find(v => v.lang === pref) || list[0];
  const tabs = useRef([]);
  const pick = lang => { setPref(lang); store.set(KEY, lang); };
  const onKey = (e, i) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const j = (i + d + list.length) % list.length;
    pick(list[j].lang);
    tabs.current[j]?.focus();
  };
  const src = cur.src.trim();
  return (
    <section className="codeblk" id="code">
      <div className="codehead">
        <h2>{title || 'Code'}</h2>
        <CopyBtn text={src} />
      </div>
      {list.length > 1 && (
        <div className="langtabs" role="tablist" aria-label="Code language">
          {list.map((v, i) => {
            const on = v === cur;
            return (
              <button key={v.lang} ref={el => (tabs.current[i] = el)} type="button" role="tab" id={`tab-${id}-${v.lang}`}
                aria-selected={on} aria-controls={`code-${id}`} tabIndex={on ? 0 : -1}
                onClick={() => pick(v.lang)} onKeyDown={e => onKey(e, i)}>
                {on && <motion.span layoutId="lang-pill" className="lang-pill" transition={spring} />}
                <span>{LANGS[v.lang] || v.lang}</span>
              </button>
            );
          })}
        </div>
      )}
      <pre id={`code-${id}`} role={list.length > 1 ? 'tabpanel' : undefined} aria-labelledby={list.length > 1 ? `tab-${id}-${cur.lang}` : undefined} tabIndex={0}>
        <code key={cur.lang} dangerouslySetInnerHTML={{ __html: hl(src, cur.lang) }} />
      </pre>
    </section>
  );
}
