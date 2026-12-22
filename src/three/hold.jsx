import { createContext, useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/*
  Lets the reader take hold of things on the stage.

  An item with `grab: true` follows the pointer by itself while it is held (it lifts, leans into the
  move and drops back onto the mat). With `grab: 'model'` the stage only reports the pointer and the
  lesson's own model places everything. Either way the stage calls
    onHold({ phase: 'start' | 'move' | 'end' | 'cancel', id, x, z, up, W, D })
  where x and z are where the item's centre would be on the floor and `up` is how far the pointer has
  gone up the screen since the start, in world units. The handler may return [x, z] to keep the item on
  a rail (a row, a ring). Every drag needs a second way to do the same thing: a tap, a button or a field.

  Fingers: a sideways pull, or a short press first, picks a thing up. A quick swipe up or down still
  scrolls the page, even when it starts on top of something that can be held.
*/
export const HoldCtx = createContext(null);

const MOUSE_SLOP = 4, TOUCH_SLOP = 9, PRESS_MS = 170;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), foot = new THREE.Vector3();
const limit = (v, m) => Math.max(-m, Math.min(m, v));

/* What the pieces read every frame: which one is held and where it should be. */
export const newHold = () => ({ k: null, id: null, x: 0, z: 0, fresh: true, quiet: false, tip: () => {} });

export function Holding({ hold, onHold, dims, controls, onBusy, children }) {
  const { camera, gl } = useThree();
  const cb = useRef({});
  cb.current = { onHold: onHold || (() => {}), onBusy };
  const live = useRef(null); // the press in progress

  const api = useMemo(() => {
    const floor = (cx, cy, y) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2);
      ray.setFromCamera(ndc, camera);
      plane.constant = -y;
      return ray.ray.intersectPlane(plane, hit);
    };
    const tell = (phase, p) => {
      const { W, D } = dims.current;
      const at = cb.current.onHold({ phase, id: p.id, x: p.x, z: p.z, up: p.up, W, D });
      if (p.self) { hold.x = at ? at[0] : p.x; hold.z = at ? at[1] : p.z; }
    };
    const place = p => {
      const { W, D } = dims.current, f = floor(p.cx, p.cy, p.y);
      if (f) { p.x = limit(f.x + p.ox, W / 2); p.z = limit(f.z + p.oz, D / 2); }
      // One pixel in world units at the distance of the piece, corrected for looking down at it.
      const h = gl.domElement.clientHeight || 1, dist = camera.position.distanceTo(foot.set(p.x, p.y, p.z));
      p.up = ((p.y0 - p.cy) * 2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / h / 0.75;
    };
    const begin = p => {
      p.on = true;
      hold.fresh = false; hold.quiet = true;
      hold.tip(null);
      cb.current.onBusy(true);
      document.body.classList.add('holding');
      if (p.self) { hold.x = p.x; hold.z = p.z; hold.k = p.k; }
      hold.id = p.id;
      tell('start', p);
    };
    const finish = phase => {
      const p = live.current;
      if (!p) return;
      live.current = null;
      clearTimeout(p.timer); cancelAnimationFrame(p.raf);
      window.removeEventListener('pointermove', p.move);
      window.removeEventListener('pointerup', p.up_);
      window.removeEventListener('pointercancel', p.stop);
      window.removeEventListener('keydown', p.key);
      document.body.classList.remove('holding');
      if (p.on) {
        if (phase === 'end') place(p);
        hold.k = null; hold.id = null;
        tell(phase, p);
        cb.current.onBusy(false);
      }
      const c = p.ctl;
      if (c) setTimeout(() => { c.enabled = true; }, 0); // after the camera controls have seen the pointer go up
    };
    return {
      hold,
      blocks: () => { const p = live.current; return !!(p && (p.on || p.armed)); },
      finish,
      press(e, it, group) {
        const ne = e.nativeEvent;
        if (live.current || (ne.pointerType === 'mouse' && (ne.button !== 0 || ne.ctrlKey))) return; // ctrl and click opens the menu on a Mac
        e.stopPropagation();
        hold.quiet = false;
        const f = floor(ne.clientX, ne.clientY, e.point.y), o = group.position;
        if (!f) return;
        const touch = ne.pointerType !== 'mouse';
        const p = { id: it.pid ?? it.k, k: it.k, self: it.grab === true, pointer: ne.pointerId, y: e.point.y, ox: o.x - f.x, oz: o.z - f.z, x: o.x, z: o.z, up: 0, cx: ne.clientX, cy: ne.clientY, x0: ne.clientX, y0: ne.clientY, on: false, armed: false, raf: 0, ctl: controls.current };
        if (p.ctl) p.ctl.enabled = false;
        p.move = ev => {
          if (ev.pointerId !== p.pointer) return;
          if (!touch && !(ev.buttons & 1)) { finish('end'); return; } // let go outside the window
          p.cx = ev.clientX; p.cy = ev.clientY;
          const dx = Math.abs(p.cx - p.x0), dy = Math.abs(p.cy - p.y0);
          if (!p.on) {
            if (Math.hypot(dx, dy) < (touch ? TOUCH_SLOP : MOUSE_SLOP)) return;
            if (touch && !p.armed && dy > dx) { finish('end'); return; } // a swipe up or down: let the page scroll
            begin(p);
          }
          if (!p.raf) p.raf = requestAnimationFrame(() => { p.raf = 0; if (live.current === p) { place(p); tell('move', p); } });
        };
        p.up_ = ev => { if (ev.pointerId === p.pointer) { p.cx = ev.clientX; p.cy = ev.clientY; finish('end'); } };
        p.stop = ev => { if (ev.pointerId === p.pointer) finish('cancel'); };
        p.key = ev => { if (ev.key === 'Escape' && p.on) { ev.preventDefault(); finish('cancel'); } };
        window.addEventListener('pointermove', p.move);
        window.addEventListener('pointerup', p.up_);
        window.addEventListener('pointercancel', p.stop);
        window.addEventListener('keydown', p.key);
        if (touch) p.timer = setTimeout(() => { p.armed = true; }, PRESS_MS);
        live.current = p;
      }
    };
  }, [camera, gl, hold, dims, controls]);

  useEffect(() => {
    const el = gl.domElement;
    const keep = e => { if (api.blocks() && e.cancelable) e.preventDefault(); }; // hold the page still while something is held
    const menu = e => { if (api.blocks()) e.preventDefault(); };
    el.addEventListener('touchmove', keep, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => { el.removeEventListener('touchmove', keep); el.removeEventListener('contextmenu', menu); api.finish('cancel'); };
  }, [api, gl]);

  return <HoldCtx.Provider value={api}>{children}</HoldCtx.Provider>;
}
