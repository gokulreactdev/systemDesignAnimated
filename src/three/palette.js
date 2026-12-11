import { useEffect, useState } from 'react';

/* Colour roles used by every 3D scene. Lesson scenes name a role ("cmp", "done", ...)
   and the stage resolves it for the current theme. */
/* Everything stands on a green cutting mat in both themes; only the bench around it and the depth of the green change. */
const PARTS = {
  ink: '#ffffff', muted: '#b9dccd', on: '#0f211c', line: '#8fcab4', print: '#bfe8d6',
  node: '#f6f3ec', nodeHi: '#ffffff', def: '#e5d6b6', win: '#2b9277', glass: '#d5fff0',
  cmp: '#ff5341', act: '#ffcb2e', done: '#4aa3ff', piv: '#ffffff',
  red: '#ff5341', slate: '#4aa3ff', gold: '#ffcb2e', c3: '#a98bff', c4: '#2fd0bd', c5: '#ff9a52', hover: '#fff3c4'
};
export const PALETTES = {
  light: { ...PARTS, bench: '#e6e0d2', mat: '#0b6a52', matEdge: '#0c5443', bg: '#0f5f4c', grid: '#1f7d66', gridStrong: '#3f9a82', dim: '#0b4d3d', panel: '#0c4d3d' },
  dark: { ...PARTS, bench: '#0b1713', mat: '#0c4a3b', matEdge: '#07332a', bg: '#083b2f', grid: '#1a6150', gridStrong: '#2e7c69', dim: '#0a3a2f', panel: '#072f26' }
};

/* Strength of the halos, trails and ripples per theme. */
export const FX = {
  dark: { additive: false, pulse: 0.2, emph: 0.06, hover: 0.1, halo: 0.75, trail: 0.6, ripple: 0.7, env: 0.3 },
  light: { additive: false, pulse: 0.2, emph: 0.06, hover: 0.1, halo: 0.75, trail: 0.6, ripple: 0.7, env: 0.35 }
};

/* Roles that mark "the thing being worked on right now"; the stage draws attention to them. */
export const EMPH = new Set(['cmp', 'act']);

/* Roles drawn as light fills get dark ("on") text on top of them. */
export const BRIGHT = new Set(['node', 'nodeHi', 'def', 'cmp', 'act', 'done', 'piv', 'red', 'slate', 'gold', 'c3', 'c4', 'c5']);

function current() {
  const t = document.documentElement.dataset.theme;
  if (t === 'dark' || t === 'light') return t;
  return window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function useTheme() {
  const [theme, setTheme] = useState(current);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: light)');
    const update = () => setTheme(current());
    mq.addEventListener('change', update);
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { mq.removeEventListener('change', update); mo.disconnect(); };
  }, []);
  return theme;
}

export const reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Live copy of the reduced-motion preference, cheap enough to read every frame. */
export const MOTION = { reduced: false };
if (typeof window !== 'undefined' && window.matchMedia) {
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  MOTION.reduced = mq.matches;
  mq.addEventListener('change', e => { MOTION.reduced = e.matches; });
}
