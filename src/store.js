import { useSyncExternalStore } from 'react';

export const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};

/* Learned lessons, shared by the sidebar, home page and lesson header. */
let done = new Set(store.get('mp-done', []));
const subs = new Set();
export const progress = {
  has: id => done.has(id),
  toggle(id) {
    done = new Set(done);
    if (done.has(id)) done.delete(id); else done.add(id);
    store.set('mp-done', [...done]);
    subs.forEach(f => f());
  }
};
export const useDone = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => done);

/* 3D or flat drawing, remembered across lessons. */
let mode = store.get('mp-mode', 'webgl');
const msubs = new Set();
export const setMode = m => { mode = m; store.set('mp-mode', m); msubs.forEach(f => f()); };
export const useMode = () => useSyncExternalStore(f => { msubs.add(f); return () => msubs.delete(f); }, () => mode);

export const hasWebGL = (() => {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
})();
