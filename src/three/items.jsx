import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Billboard, Line, RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';
import fontUrl from '@fontsource/inter/files/inter-latin-600-normal.woff?url';
import { BRIGHT, EMPH, MOTION } from './palette.js';
import { Device, shapeFor } from './devices.jsx';
import { HoldCtx } from './hold.jsx';
import { ContactShadow, Halo, PacketFx, fxOf, hoverColor, themeOf, useBlendColors } from './fx.jsx';

/*
  Declarative scene items. A lesson scene returns plain objects such as
    { t: 'block', k: 'cell-3', p: [x, y, z], s: [w, h, d], c: 'cmp', label: '42' }
  and these components glide each keyed item from where it was to where it should be,
  so stepping through an algorithm animates by itself.
*/
export const FONT = fontUrl;
export const PalCtx = createContext(null);
export const RegCtx = createContext(null);
export const PickCtx = createContext(null);

/*
  The bundled Inter file only covers Latin. Troika would fetch a fallback font from a CDN
  for any other glyph, so 3D text is mapped onto characters the font has.
*/
const SUBS = { '\u2192': '->', '\u2190': '<-', '\u2194': '<->', '\u221E': 'inf', '\u2264': '<=', '\u2265': '>=', '\u2248': '~', '\u2260': '!=', '\u2208': 'in' };
const OK = /[\u0000-\u00FF\u0131\u0152\u0153\u02C6\u02DA\u02DC\u2000-\u206F\u20AC\u2122\u2191\u2193\u2212\u2215]/;
export const tx = v => {
  let o = '';
  for (const ch of String(v)) o += OK.test(ch) ? ch : SUBS[ch] ?? '?';
  return o;
};

const damp = (dt, rate) => 1 - Math.exp(-dt * rate);
const BLACK = new THREE.Color(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vD = new THREE.Vector3(), vP = new THREE.Vector3();

function usePop(it, ref, target, reg) {
  useLayoutEffect(() => {
    const o = ref.current;
    o.position.copy(target.current);
    o.scale.setScalar(it.noPop ? 1 : 0.01);
    if (reg) reg.set(it.k, o);
    return () => { if (reg && reg.get(it.k) === o) reg.delete(it.k); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/*
  Items move on a slightly under-damped spring (a little overshoot, then settle), pop in
  with a small scale overshoot, and blend colour. `rate` sets the spring speed as it set
  the old glide speed; `snap` jumps straight to the target. With reduced motion the
  springs are critically damped (no overshoot), nothing pulses and nothing hops.

  Solid pieces (opt.solid) move like objects a hand puts on a table:
  - When a scene opens they drop onto the mat one after another, left to right, and a piece
    added later (a push, a new node) drops in from just above.
  - A piece that lands squashes a little and springs back.
  - A piece that travels sideways lifts off and steps aside as it goes, the way two cards
    are swapped by hand: one passes behind, the other in front, so they never go through each other.
  The spring runs on a base position; the hop and the side step are added on top of it.
*/
const HELD_UP = 0.42, LEAN = 0.16; // how high a held piece is lifted, and how far it may lean (about 9°)
const ZETA = 0.7, POP_W = 15, POP_ZETA = 0.55, STEP = 1 / 120;
const OPENING = 1.0, DROP_OPEN = 1.5, DROP_LATER = 0.7, HOP_MIN = 0.35;
const tmpC = new THREE.Color();
const hdist = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);
function useMotion(it, ref, target, mat, color, opt = {}) {
  const holding = useContext(HoldCtx), st = useRef(null);
  if (!st.current) st.current = { vx: 0, vy: 0, vz: 0, vs: 0, base: null, wait: 0, drop: false, trip: null, tx: 0, tz: 0, land: -1, sq: 0, sc: null, held: false, lx: 0, lz: 0 };
  useFrame(({ clock }, dt) => {
    const o = ref.current;
    if (!o) return;
    const s = st.current, T = target.current, p = o.position, reduced = MOTION.reduced, solid = opt.solid && !reduced && !it.snap;
    if (!s.base) { // first frame
      s.base = p.clone(); s.tx = T.x; s.tz = T.z; s.sc = o.scale.x;
      if (solid && !it.noPop) {
        const opening = clock.elapsedTime < OPENING;
        s.base.y += opening ? DROP_OPEN : DROP_LATER;
        s.wait = opening ? 0.06 + Math.min(1, Math.max(0, (T.x + 9) / 18)) * 0.55 : 0;
        s.drop = true;
      }
    }
    if (s.wait > 0) { // waiting for its turn to drop in: stay out of sight
      s.wait -= Math.min(dt, 0.1);
      o.scale.setScalar(0.001); s.sc = 0.001;
      p.copy(s.base);
      return;
    }
    const B = s.base;
    // Reacting to a new role: a piece that becomes the one being looked at hops, one that
    // reaches its final place settles with a small squash, and any change flashes briefly.
    if (s.c !== undefined && s.c !== it.c) {
      if (solid && EMPH.has(it.c) && !s.trip) { s.vy += 3.4; s.drop = true; }
      else if (solid && it.c === 'done') { s.land = clock.elapsedTime; s.sq = 0.1; }
      if (!reduced) s.flash = 1;
    }
    s.c = it.c;
    // A new target some way off sideways starts a trip: lift and step aside on the way there.
    if (solid && (T.x !== s.tx || T.z !== s.tz)) {
      const len = hdist(B.x, B.z, T.x, T.z);
      s.trip = len > HOP_MIN ? { len, nx: (T.z - B.z) / len, nz: -(T.x - B.x) / len } : null;
      s.tx = T.x; s.tz = T.z;
    }
    // In the reader's hand: follow the pointer, lifted and leaning into the move. Let go, it drops where it belongs.
    const hd = holding && holding.hold, held = !!(hd && hd.k != null && hd.k === it.k);
    let gx = 0, gz = 0;
    if (held) {
      const kx = damp(dt, 26), ex = hd.x - B.x, ez = hd.z - B.z;
      B.x += ex * kx; B.z += ez * kx; B.y += (T.y + HELD_UP - B.y) * damp(dt, 16);
      s.vx = s.vy = s.vz = 0; s.trip = null; s.drop = true; s.held = true;
      if (!reduced) { gx = Math.max(-LEAN, Math.min(LEAN, ez * 0.5)); gz = Math.max(-LEAN, Math.min(LEAN, -ex * 0.5)); }
    } else if (s.held) { s.held = false; s.tx = T.x; s.tz = T.z; s.trip = null; }
    if (held || Math.abs(s.lx) + Math.abs(s.lz) > 1e-4) {
      s.lx += (gx - s.lx) * damp(dt, 12); s.lz += (gz - s.lz) * damp(dt, 12);
      o.rotation.set(s.lx, 0, s.lz);
    }
    if (held) { /* placed above */ }
    else if (it.snap) { B.copy(T); s.vx = s.vy = s.vz = 0; s.trip = null; s.drop = false; }
    else {
      const dx = T.x - B.x, dy = T.y - B.y, dz = T.z - B.z;
      const err = dx * dx + dy * dy + dz * dz, vel = s.vx * s.vx + s.vy * s.vy + s.vz * s.vz;
      if (err < 1e-8 && vel < 1e-6) { if (err > 0) B.copy(T); s.vx = s.vy = s.vz = 0; s.drop = false; }
      else if (dt > 0.1) { B.lerp(T, damp(dt, it.rate || 9)); s.vx = s.vy = s.vz = 0; } // throttled tab: just glide
      else {
        const w = (it.rate || 9) * 1.3, kk = w * w, cc = 2 * (reduced ? 1 : ZETA) * w;
        const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n, floor = s.drop ? T.y : Math.min(T.y, 0), wasAbove = B.y >= floor - 1e-6;
        let x = B.x, y = B.y, z = B.z, vx = s.vx, vy = s.vy, vz = s.vz;
        for (let i = 0; i < n; i++) {
          vx += (kk * (T.x - x) - cc * vx) * h; x += vx * h;
          vy += (kk * (T.y - y) - cc * vy) * h; y += vy * h;
          vz += (kk * (T.z - z) - cc * vz) * h; z += vz * h;
        }
        if (wasAbove && y < floor) { // touched down
          if (s.drop && vy < -1.5) { s.land = clock.elapsedTime; s.sq = Math.min(0.2, -vy * 0.016); }
          y = floor; vy = 0; s.drop = false;
        }
        B.set(x, y, z); s.vx = vx; s.vy = vy; s.vz = vz;
      }
    }
    p.copy(B);
    if (s.trip) {
      const t = s.trip, left = hdist(B.x, B.z, T.x, T.z), u = Math.min(1, Math.max(0, 1 - left / t.len)), arc = 4 * u * (1 - u);
      if (left < 0.01 && Math.abs(s.vx) + Math.abs(s.vz) < 0.05) s.trip = null;
      else {
        p.y += arc * Math.min(0.5, 0.12 + t.len * 0.12);
        const side = arc * Math.min(0.42, 0.1 + t.len * 0.1);
        p.x += t.nx * side; p.z += t.nz * side;
      }
    }
    // The current piece is never quite still: it breathes up and down a little.
    if (solid && it.c === 'act') p.y += (0.5 - 0.5 * Math.cos(clock.elapsedTime * 3.2)) * 0.05;
    const hv = opt.hov, goal = (it.scale || 1) * (held ? 1.06 : hv && hv.down ? 0.95 : hv && hv.current ? 1.04 : 1), sc = s.sc;
    if (Math.abs(goal - sc) > 1e-4 || Math.abs(s.vs) > 1e-3) {
      if (reduced || dt > 0.1) { s.sc = sc + (goal - sc) * damp(dt, 8); s.vs = 0; }
      else {
        const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n;
        let v = s.vs, x = sc;
        for (let i = 0; i < n; i++) { v += (POP_W * POP_W * (goal - x) - 2 * POP_ZETA * POP_W * v) * h; x += v * h; }
        s.vs = v;
        s.sc = Math.max(0.001, x);
      }
    }
    // Squash on landing: flatter and wider for a moment, then a small rebound.
    const since = clock.elapsedTime - s.land;
    const q = s.land >= 0 && since < 0.6 ? s.sq * Math.exp(-since * 9) * Math.cos(since * 26) : 0;
    o.scale.set(s.sc * (1 + q * 0.5), s.sc * (1 - q), s.sc * (1 + q * 0.5));
    if (mat && mat.current) {
      const m = mat.current, k = damp(dt, it.rate || 9), fx = opt.fx;
      m.color.lerp(color, k);
      let e = it.glow ? opt.glow ?? 0.55 : 0;
      if (fx) {
        if (EMPH.has(it.c)) e += reduced ? fx.emph : fx.emph + fx.pulse * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.1));
      }
      if (e > 0) tmpC.copy(color).multiplyScalar(e); else tmpC.copy(BLACK);
      if (s.flash > 0.01) { const f = s.flash * 0.2; tmpC.r += f; tmpC.g += f; tmpC.b += f; s.flash *= Math.exp(-dt * 7); }
      if (fx && opt.hov && opt.hov.current) { const hc = opt.hc, f = fx.hover; tmpC.r += hc.r * f; tmpC.g += hc.g * f; tmpC.b += hc.b * f; }
      m.emissive.lerp(tmpC, Math.max(k, damp(dt, 12)));
    }
  });
}

/* Tapping and holding: a pointer cursor, a hover highlight with a name tag, a small press, and the drag itself. */
function usePick(it, hov, group) {
  const onPick = useContext(PickCtx), holding = useContext(HoldCtx);
  const tap = !!(it.pick && onPick), grab = !!(it.grab && holding);
  const active = tap || grab, cursor = grab ? 'grab' : 'pointer', tip = it.tip || '';
  const leave = () => {
    hov.down = false;
    if (hov.current) { hov.current = false; document.body.style.cursor = ''; if (holding) holding.hold.tip(null); }
  };
  useEffect(() => { if (!active) leave(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hov.current && holding) holding.hold.tip(tip); }, [tip]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => leave, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!active) return {};
  return {
    onClick: e => {
      e.stopPropagation();
      hov.down = false;
      // Turning the view or dragging a piece also ends in a click: only a still pointer is a tap.
      if (!tap || e.delta > 6 || (holding && holding.hold.quiet)) return;
      if (holding) holding.hold.fresh = false;
      onPick(it.pid ?? it.k);
    },
    onPointerDown: e => {
      hov.down = true;
      window.addEventListener('pointerup', () => { hov.down = false; }, { once: true });
      if (grab) holding.press(e, it, group.current);
      else if (holding) holding.hold.quiet = false;
    },
    onPointerOver: e => {
      e.stopPropagation();
      if (holding && holding.hold.id != null) return; // something is in hand already
      hov.current = true;
      document.body.style.cursor = cursor;
      if (holding && e.pointerType === 'mouse') holding.hold.tip(tip);
    },
    onPointerOut: leave
  };
}

/* The floor halo is mounted the first time an item is emphasised, then fades in and out. */
function useHalo(it) {
  // A node that is overloaded (the bottleneck of a simulation) glows too, in its red.
  const on = (EMPH.has(it.c) || it.hot) && it.o == null && it.halo !== false;
  const had = useRef(false);
  if (on) had.current = true;
  return [on, had.current];
}

const textColor = (pal, it, fallback) => pal[it.tc] || it.tc || (BRIGHT.has(it.c) ? pal.on : fallback || pal.ink);

/* Name plate of a simulation node. It always faces the reader and is never hidden by the objects in front of it. */
function Plate({ it, w, h, d, pal }) {
  const label = tx(it.label), sub = it.sub ? tx(it.sub) : '';
  const fs = Math.min(0.27, (w * 1.75) / Math.max(4, label.length)), sfs = Math.min(0.2, (w * 2) / Math.max(4, sub.length));
  const pw = Math.max(label.length * fs * 0.57, sub.length * sfs * 0.55) + 0.24, ph = sub ? 0.58 : 0.4;
  const bg = useMemo(() => {
    const s = new THREE.Shape(), x = pw / 2, y = ph / 2, r = 0.1;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    return new THREE.ShapeGeometry(s, 5);
  }, [pw, ph]);
  useEffect(() => () => bg.dispose(), [bg]);
  const fill = it.c === 'node' ? '#ffffff' : pal[it.c] || it.c, ink = it.down ? '#ffffff' : pal.on;
  const t = { font: FONT, color: ink, anchorX: 'center', anchorY: 'middle', renderOrder: 12, 'material-depthTest': false };
  return (
    <Billboard position={[0, h * 0.2, d / 2 + 0.1]}>
      <mesh geometry={bg} renderOrder={11}><meshBasicMaterial color={fill} depthTest={false} transparent toneMapped={false} /></mesh>
      <Text {...t} position={[0, sub ? 0.11 : 0, 0.01]} fontSize={fs}>{label}</Text>
      {sub && <Text {...t} position={[0, -0.145, 0.01]} fontSize={sfs}>{sub}</Text>}
    </Billboard>
  );
}

function Block({ it }) {
  const pal = useContext(PalCtx), reg = useContext(RegCtx), g = useRef(), hov = useRef(false), pick = usePick(it, hov, g);
  const m = useRef(), target = useRef(new THREE.Vector3());
  target.current.set(it.p[0], it.p[1] || 0, it.p[2]);
  const color = useMemo(() => new THREE.Color(pal[it.c] || it.c || pal.node), [pal, it.c]);
  usePop(it, g, target, reg);
  useLayoutEffect(() => { if (m.current) m.current.color.copy(color); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMotion(it, g, target, m, color, { glow: 0.55, hov, hc: hoverColor(pal), fx: fxOf(pal), solid: true });
  const [haloOn, haloMounted] = useHalo(it);
  const tcol = textColor(pal, it);
  const [cLabel, cSub, cFace, cTop] = useBlendColors([tcol, pal[it.stc] || (BRIGHT.has(it.c) ? pal.on : pal.muted), pal[it.fcol] || tcol, pal[it.topc] || pal.ink]);
  const [w, h, d] = it.s;
  useLayoutEffect(() => { if (g.current) g.current.userData.foot = [w, d, Math.min(0.09, w / 5, h / 3, d / 5)]; }, [w, h, d]);
  // A node in a simulation is a plinth with a name plate in front and the thing it stands for on top.
  const shape = it.device ? (it.device === true ? shapeFor(String(it.label)) : it.device) : null;
  const fs = it.fs || Math.min(0.36, h * (it.sub ? 0.36 : 0.5), (w * 1.6) / Math.max(3, String(it.label ?? '').length));
  const tfs = it.fs || Math.min(0.34, d * (it.sub ? 0.3 : 0.45), (w * 1.7) / Math.max(3, String(it.label ?? '').length));
  const sfs = Math.min(tfs * 0.78, (w * 1.75) / Math.max(3, String(it.sub ?? '').length)); // keep a long subtitle on one line
  const mat = <meshPhysicalMaterial ref={m} roughness={0.38} metalness={0.04} clearcoat={0.5} clearcoatRoughness={0.28} emissiveIntensity={1} transparent={it.o != null} opacity={it.o ?? 1} depthWrite={it.o == null} />;
  return (
    <group ref={g}>
      {shape && <group {...pick}><Device shape={shape} down={!!it.down} hot={!!it.hot} open={!!it.open} x={it.aside ? -w * 0.2 : 0} y={h} scale={Math.min(1.2, w * (it.aside ? 0.5 : 0.55))} /><Plate it={it} w={w} h={h} d={d} pal={pal} /></group>}
      {it.plain
        ? <mesh position={[0, h / 2, 0]} castShadow={!it.o} receiveShadow {...pick}><boxGeometry args={[w, h, d]} />{mat}</mesh>
        : <RoundedBox args={[w, h, d]} radius={Math.min(0.09, w / 5, h / 3, d / 5)} smoothness={3} position={[0, h / 2, 0]} castShadow={!it.o} receiveShadow {...pick}>{mat}</RoundedBox>}
      {!shape && it.label != null && it.label !== '' && (
        <Text font={FONT} rotation={it.onTop ? [-Math.PI / 2, 0, 0] : [0, 0, 0]} position={it.onTop ? [0, h + 0.012, it.sub ? -d * 0.15 : 0] : [0, it.sub ? h * 0.62 : h / 2, d / 2 + 0.012]} fontSize={it.onTop ? tfs : fs} color={cLabel} anchorX="center" anchorY="middle" maxWidth={w * 0.96} textAlign="center">{tx(it.label)}</Text>
      )}
      {!shape && it.sub && (
        <Text font={FONT} rotation={it.onTop ? [-Math.PI / 2, 0, 0] : [0, 0, 0]} position={it.onTop ? [0, h + 0.012, d * 0.22] : [0, h * 0.27, d / 2 + 0.012]} fontSize={it.onTop ? sfs : fs * 0.78} color={cSub} anchorX="center" anchorY="middle" maxWidth={w * 0.96}>{tx(it.sub)}</Text>
      )}
      {it.face != null && (
        <Text font={FONT} rotation={[-Math.PI / 2, 0, 0]} position={[0, h + 0.012, 0]} fontSize={it.ffs || Math.min(0.34, w * 0.42)} color={cFace} anchorX="center" anchorY="middle">{tx(it.face)}</Text>
      )}
      {it.top != null && (
        <Billboard position={[0, h + (it.topy || 0.3), 0]}>
          <Text font={FONT} fontSize={it.ts || 0.3} color={cTop} outlineWidth={0.05} outlineColor={pal.bg} anchorX="center" anchorY="bottom">{tx(it.top)}</Text>
        </Billboard>
      )}
      {!it.plain && it.o == null && Math.max(w, d) >= 0.3 && <ContactShadow w={w} d={d} group={g} base={it.p[1] || 0} />}
      {(haloMounted || pick.onClick) && Math.max(w, d) >= 0.3 && <Halo pal={pal} w={w} d={d} round={Math.min(0.09, w / 5, d / 5)} on={haloOn} src={m} group={g} hov={hov} beckon={!!pick.onClick && !it.calm} ask={!!it.ask} />}
    </group>
  );
}

function Ball({ it }) {
  const pal = useContext(PalCtx), reg = useContext(RegCtx), g = useRef(), hov = useRef(false), pick = usePick(it, hov, g);
  const m = useRef(), target = useRef(new THREE.Vector3());
  const r = it.r || 0.4;
  target.current.set(it.p[0], it.p[1] ?? r + 0.05, it.p[2]);
  const color = useMemo(() => new THREE.Color(pal[it.c] || it.c || pal.def), [pal, it.c]);
  usePop(it, g, target, reg);
  useLayoutEffect(() => { if (m.current) m.current.color.copy(color); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMotion(it, g, target, m, color, { glow: 0.6, hov, hc: hoverColor(pal), fx: fxOf(pal), solid: true });
  const [haloOn, haloMounted] = useHalo(it);
  const [cLabel, cTop] = useBlendColors([textColor(pal, it), pal[it.topc] || pal.ink]);
  return (
    <group ref={g}>
      <mesh castShadow receiveShadow {...pick}>
        <sphereGeometry args={[r, 40, 28]} />
        <meshPhysicalMaterial ref={m} roughness={0.26} metalness={0.05} clearcoat={1} clearcoatRoughness={0.12} emissiveIntensity={1} />
      </mesh>
      {it.label != null && (
        <Billboard>
          <Text font={FONT} position={[0, 0, r + 0.02]} fontSize={it.fs || r * 0.78} color={cLabel} anchorX="center" anchorY="middle">{tx(it.label)}</Text>
        </Billboard>
      )}
      {it.top != null && (
        <Billboard position={[0, r + 0.22, 0]}>
          <Text font={FONT} fontSize={it.ts || 0.3} color={cTop} outlineWidth={0.025} outlineColor={pal.bg} anchorX="center" anchorY="bottom">{tx(it.top)}</Text>
        </Billboard>
      )}
      {it.ring && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -(it.p[1] ?? r + 0.05) + 0.02, 0]}>
          <ringGeometry args={[r * 1.15, r * 1.32, 40]} />
          <meshBasicMaterial color={pal[it.ring] || it.ring} toneMapped={false} />
        </mesh>
      )}
      {r >= 0.15 && <ContactShadow w={r * 1.6} d={r * 1.6} group={g} bottom={-r} strength={0.45} />}
      {(haloMounted || pick.onClick) && r >= 0.15 && <Halo pal={pal} w={r * 2} d={r * 2} round={r} on={haloOn} src={m} group={g} hov={hov} beckon={!!pick.onClick && !it.calm} ask={!!it.ask} />}
    </group>
  );
}

/* A chess queen: base, body and crown, used by the N-Queens lesson. */
function Piece({ it }) {
  const pal = useContext(PalCtx), reg = useContext(RegCtx), g = useRef(), hov = useRef(false), pick = usePick(it, hov, g);
  const target = useRef(new THREE.Vector3());
  target.current.set(it.p[0], it.p[1] || 0, it.p[2]);
  const color = useMemo(() => new THREE.Color(pal[it.c] || it.c), [pal, it.c]);
  // One material shared by the four parts, so colour changes blend over the whole piece.
  const [mat] = useState(() => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.15, emissiveIntensity: 1 }));
  useEffect(() => () => mat.dispose(), [mat]);
  if (mat.transparent !== (it.o != null)) { mat.transparent = it.o != null; mat.needsUpdate = true; }
  mat.opacity = it.o ?? 1;
  const m = useMemo(() => ({ current: mat }), [mat]);
  usePop(it, g, target, reg);
  useMotion(it, g, target, m, color, { glow: 0.5, hov, hc: hoverColor(pal), fx: fxOf(pal), solid: true });
  const [haloOn, haloMounted] = useHalo(it);
  const s = it.size || 0.5;
  return (
    <group ref={g} scale={1} {...pick}>
      <mesh position={[0, s * 0.12, 0]} castShadow material={mat}><cylinderGeometry args={[s * 0.42, s * 0.5, s * 0.24, 32]} /></mesh>
      <mesh position={[0, s * 0.62, 0]} castShadow material={mat}><cylinderGeometry args={[s * 0.16, s * 0.34, s * 0.8, 32]} /></mesh>
      <mesh position={[0, s * 1.08, 0]} castShadow material={mat}><cylinderGeometry args={[s * 0.32, s * 0.16, s * 0.2, 8]} /></mesh>
      <mesh position={[0, s * 1.27, 0]} castShadow material={mat}><sphereGeometry args={[s * 0.11, 20, 14]} /></mesh>
      <ContactShadow w={s * 0.9} d={s * 0.9} group={g} base={it.p[1] || 0} strength={0.4} />
      {haloMounted && <Halo pal={pal} w={s} d={s} round={s / 2} on={haloOn} src={m} group={g} />}
    </group>
  );
}

/* A line between two keyed items (or fixed points). It follows its endpoints every frame,
   can arc upward, trims at node edges and can end in an arrowhead. */
function Link({ it }) {
  const pal = useContext(PalCtx), reg = useContext(RegCtx);
  const ref = useRef(), cone = useRef();
  const n = it.arc ? 26 : 2;
  const init = useMemo(() => Array.from({ length: n }, (_, i) => [i * 0.001, 0, 0]), [n]);
  const flat = useMemo(() => new Float32Array(n * 3), [n]);
  const col = pal[it.c] || it.c || pal.line;
  const [col0] = useState(col);
  const goal = useMemo(() => new THREE.Color(col), [col]);
  useFrame((_, dt) => {
    const line = ref.current;
    if (!line) return;
    const k = MOTION.reduced ? 1 : damp(dt, 10);
    if (line.material && !line.material.color.equals(goal)) line.material.color.lerp(goal, k);
    if (cone.current && !cone.current.material.color.equals(goal)) cone.current.material.color.lerp(goal, k);
    const end = (e, y, out) => {
      if (Array.isArray(e)) return out.set(e[0], e[1], e[2]);
      const o = reg.get(e);
      if (!o) return null;
      return out.set(o.position.x, o.position.y + y, o.position.z);
    };
    if (!end(it.from, it.ya ?? 0.35, vA) || !end(it.to, it.yb ?? it.ya ?? 0.35, vB)) { line.visible = false; if (cone.current) cone.current.visible = false; return; }
    line.visible = true;
    vD.subVectors(vB, vA);
    const len = vD.length();
    if (len < 1e-4) return;
    vD.divideScalar(len);
    const ta = Math.min(it.trimA || 0, len * 0.45), tb = Math.min(it.trimB || 0, len * 0.45);
    vA.addScaledVector(vD, ta);
    vB.addScaledVector(vD, -tb);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1);
      vP.lerpVectors(vA, vB, t);
      if (it.arc) vP.y += it.arc * 4 * t * (1 - t);
      flat[i * 3] = vP.x; flat[i * 3 + 1] = vP.y; flat[i * 3 + 2] = vP.z;
    }
    line.geometry.setPositions(flat);
    if (it.dashed) line.computeLineDistances();
    if (cone.current) {
      const c = cone.current;
      c.visible = true;
      const ex = flat[(n - 1) * 3], ey = flat[(n - 1) * 3 + 1], ez = flat[(n - 1) * 3 + 2];
      vP.set(ex - flat[(n - 2) * 3], ey - flat[(n - 2) * 3 + 1], ez - flat[(n - 2) * 3 + 2]).normalize();
      c.quaternion.setFromUnitVectors(UP, vP);
      c.position.set(ex - vP.x * 0.14, ey - vP.y * 0.14, ez - vP.z * 0.14);
    }
  });
  return (
    <>
      <Line ref={ref} points={init} color={col0} lineWidth={it.w || 2} dashed={!!it.dashed} dashSize={0.22} gapSize={0.16} transparent opacity={it.o ?? 1} />
      {it.arrow && (
        <mesh ref={cone}>
          <coneGeometry args={[0.12, 0.3, 16]} />
          <meshStandardMaterial color={col0} />
        </mesh>
      )}
    </>
  );
}

/* A fixed polyline, e.g. arcs of the hash ring. */
function Poly({ it }) {
  const pal = useContext(PalCtx);
  return <Line points={it.pts} color={pal[it.c] || it.c} lineWidth={it.w || 3} transparent opacity={it.o ?? 1} />;
}

function Label({ it }) {
  const pal = useContext(PalCtx);
  const g = useRef(), target = useRef(new THREE.Vector3());
  target.current.set(it.p[0], it.p[1] ?? 0.02, it.p[2]);
  usePop(it, g, target, null);
  useMotion(it, g, target, null, null);
  const [cText] = useBlendColors([pal[it.c] || it.c || pal.ink]);
  const txt = (
    <Text font={FONT} fontSize={it.size || 0.32} color={cText} anchorX={it.ax || 'center'} anchorY={it.ay || 'middle'}
      outlineWidth={it.flat ? 0 : 0.02} outlineColor={pal.bg} maxWidth={it.mw} rotation={it.flat ? [-Math.PI / 2, 0, 0] : [0, 0, 0]}>{tx(it.text)}</Text>
  );
  return <group ref={g}>{it.bill ? <Billboard>{txt}</Billboard> : txt}</group>;
}

/* Flat coloured tile lying on the floor (ranges, highlighted rows, platforms). */
function Tile({ it }) {
  const pal = useContext(PalCtx);
  const g = useRef(), target = useRef(new THREE.Vector3()), m = useRef();
  target.current.set(it.p[0], it.p[1] ?? 0.01, it.p[2]);
  const color = useMemo(() => new THREE.Color(pal[it.c] || it.c), [pal, it.c]);
  usePop({ ...it, noPop: true }, g, target, null);
  useLayoutEffect(() => { if (m.current) m.current.color.copy(color); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMotion({ ...it, scale: 1 }, g, target, m, color, { glow: 0.5 });
  const [w, d] = it.s;
  return (
    <group ref={g}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial ref={m} transparent opacity={it.o ?? 1} roughness={0.9} emissiveIntensity={1} />
      </mesh>
    </group>
  );
}

/* A gold frame around the foot of the item the guided tour is talking about. It glides from one item to the next. */
function Marker({ it }) {
  const pal = useContext(PalCtx), reg = useContext(RegCtx), g = useRef(), was = useRef(null);
  useFrame(({ clock }, dt) => {
    const o = g.current, at = reg.get(it.at);
    o.visible = !!at;
    if (!at) return;
    const [w, d] = at.userData.foot || [1, 1], grow = MOTION.reduced ? 0.34 : 0.34 + Math.sin(clock.elapsedTime * 3.2) * 0.07;
    const k = was.current && !MOTION.reduced ? damp(dt, 8) : 1;
    was.current = it.at;
    vP.set(at.position.x, 0.025, at.position.z);
    o.position.lerp(vP, k);
    vP.set(w + grow, 1, d + grow);
    o.scale.lerp(vP, k);
  });
  return <mesh ref={g} visible={false}><boxGeometry args={[1, 0.05, 1]} /><meshBasicMaterial color={pal.gold} toneMapped={false} /></mesh>;
}

const KIND = { marker: Marker,  block: Block, ball: Ball, piece: Piece, link: Link, poly: Poly, text: Label, tile: Tile };

export function Items({ items }) {
  return items.map(it => {
    const C = KIND[it.t];
    return C ? <C key={it.k} it={it} /> : null;
  });
}

/* Moving packets in the system design simulations. They change every frame, so they are
   drawn from fixed pools (one instanced mesh for the spheres, one buffer for all trails,
   one for arrival ripples) updated imperatively instead of through React. */
const PMAX = 120, LMAX = 36;
export function PacketLayer({ get }) {
  const pal = useContext(PalCtx), reg = useContext(RegCtx);
  const { camera } = useThree();
  const fx = useMemo(() => new PacketFx(PMAX), []);
  useEffect(() => () => fx.dispose(), [fx]);
  useLayoutEffect(() => fx.setTheme(themeOf(pal)), [fx, pal]);
  const labels = useRef([]);
  const cache = useMemo(() => ({}), [pal]); // eslint-disable-line react-hooks/exhaustive-deps
  const colOf = c => cache[c] || (cache[c] = new THREE.Color(pal[c] || c));
  // The block a packet arrived at, so its ripple can grow out from that block's outline.
  const findFoot = useMemo(() => (x, z, out) => {
    for (const o of reg.values()) {
      const f = o.userData.foot;
      if (!f) continue;
      const s = o.scale.x, hw = (f[0] / 2) * s, hd = (f[1] / 2) * s;
      if (Math.abs(x - o.position.x) <= hw + 0.05 && Math.abs(z - o.position.z) <= hd + 0.05) {
        out[0] = o.position.x; out[1] = o.position.z; out[2] = hw; out[3] = hd; out[4] = f[2] * s;
        return true;
      }
    }
    return false;
  }, [reg]);
  useFrame((_, dt) => {
    const ps = get() || [];
    fx.update(ps, dt, camera, colOf, findFoot);
    let li = 0;
    for (const p of ps) {
      if (!p.label || li >= LMAX) continue;
      const t = labels.current[li++];
      if (!t) continue;
      t.visible = true;
      const lt = tx(p.label);
      if (t.text !== lt) { t.text = lt; t.sync(); }
      t.position.set(p.p[0], p.p[1] + 0.26, p.p[2]);
      t.quaternion.copy(camera.quaternion);
    }
    for (; li < LMAX; li++) if (labels.current[li]) labels.current[li].visible = false;
  });
  return (
    <>
      <primitive object={fx.spheres} />
      <primitive object={fx.trails} />
      <primitive object={fx.ripples} />
      {Array.from({ length: LMAX }, (_, i) => (
        <Text key={'l' + i} ref={el => (labels.current[i] = el)} font={FONT} fontSize={0.24} color={pal.ink} outlineWidth={0.03} outlineColor={pal.bg} anchorX="center" anchorY="bottom" visible={false}>{' '}</Text>
      ))}
    </>
  );
}
