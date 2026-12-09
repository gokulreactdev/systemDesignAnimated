import { useEffect, useState } from 'react';

/* Colour roles used by every 3D scene. Lesson scenes name a role ("cmp", "done", ...)
   and the stage resolves it for the current theme. */
export const PALETTES = {
  dark: {
    bg: '#0a1115', floor: '#0e171c', grid: '#1b2a32', gridStrong: '#25404d', fog: '#0a1115',
    ink: '#eef3f5', muted: '#8ea3ae', on: '#0b1317', line: '#56788a',
    node: '#24343d', nodeHi: '#2e4552', def: '#5b7686', dim: '#18242b', win: '#2f4a59', panel: '#16232a',
    cmp: '#ff5d50', act: '#f5b83d', done: '#4fb0de', piv: '#eef3f5',
    red: '#ff5d50', slate: '#4fb0de', gold: '#f5b83d', c3: '#b79cec', c4: '#5cc9c1', c5: '#d6a776',
    glass: '#9fd4ee',
    mote: '#9fd4ee', spot: '#17323d', glint: '#5f8fa3', hover: '#7cc8ec'
  },
  light: {
    bg: '#eef3f6', floor: '#e6edf1', grid: '#d3dfe5', gridStrong: '#b9cbd4', fog: '#eef3f6',
    ink: '#121a1f', muted: '#56656e', on: '#ffffff', line: '#9db1bc',
    node: '#ffffff', nodeHi: '#f4f8fa', def: '#9fb5c1', dim: '#dbe5ea', win: '#c9dce6', panel: '#f3f7f9',
    cmp: '#e3120b', act: '#e39b00', done: '#2e6f8e', piv: '#121a1f',
    red: '#e3120b', slate: '#2e6f8e', gold: '#e39b00', c3: '#7c4dbd', c4: '#1d8a86', c5: '#8a5a2b',
    glass: '#5aa6cf',
    mote: '#4f8fae', spot: '#ffffff', glint: '#8fb0c0', hover: '#2e8fc0'
  }
};

/* Strength of the ambient effects per theme. Dark scenes add light (additive blending);
   light scenes tint (normal blending), so the numbers differ. */
export const FX = {
  dark: { additive: true, pulse: 0.32, emph: 0.1, hover: 0.07, halo: 0.6, trail: 0.55, ripple: 0.6, mote: 0.45, motes: 48, spot: 0.9, glint: 0.55, env: 0.45 },
  light: { additive: false, pulse: 0.16, emph: 0.05, hover: 0.06, halo: 0.4, trail: 0.4, ripple: 0.45, mote: 0.32, motes: 40, spot: 0.4, glint: 0.4, env: 0.18 }
};

/* Roles that mark "the thing being worked on right now"; the stage draws attention to them. */
export const EMPH = new Set(['cmp', 'act']);

/* Roles drawn as bright fills get dark ("on") text on top of them. */
export const BRIGHT = new Set(['cmp', 'act', 'done', 'piv', 'red', 'slate', 'gold', 'c3', 'c4', 'c5']);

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
