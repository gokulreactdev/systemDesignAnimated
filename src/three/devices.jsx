import { memo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Line, RoundedBox, Text } from '@react-three/drei';
import * as THREE from 'three';
import fontUrl from '@fontsource/inter/files/inter-latin-600-normal.woff?url';
import { MOTION } from './palette.js';

/*
  The moulded objects that stand on a simulation's plinths, so a database looks like a database and a
  phone like a phone. Each is about 0.9 wide and 0.85 tall, sits on y = 0 and has one small moving part.
*/

/* What to draw for a node, from its label. The first match wins. */
const RULES = [
  [/queue/i, null],
  [/auth/i, 'lock'],
  [/payment/i, 'card'],
  [/order|catalog|store$/i, 'parcel'],
  [/apns|fcm|push/i, 'mail'],
  [/crash/i, 'beacon'],
  [/config|review/i, 'flag'],
  [/users?$|team|producer|paris|tokyo|paulo|sydney/i, 'people'],
  [/phone|^app$/i, 'phone'],
  [/cdn|edge|dns|network/i, 'globe'],
  [/cache|saved state|counter/i, 'chip'],
  [/database|\bdb\b/i, 'drum'],
  [/balancer|gateway|limiter|repository|viewmodel/i, 'router'],
  [/consumer|worker|build|parser|thread|render|cssom/i, 'gear'],
  [/browser|client|post card|writer|reader|screen|search box|badge|sidebar/i, 'laptop']
];
export function shapeFor(label) {
  for (const [re, s] of RULES) if (re.test(label)) return s;
  return 'server';
}

const P = ({ c, r = 0.45, e }) => <meshStandardMaterial color={c} roughness={r} emissive={e ? c : '#000000'} emissiveIntensity={e || 0} />;
const Box = ({ a, p, c, rad = 0.03, rot, e }) => <RoundedBox args={a} radius={Math.min(rad, a[0] / 2.1, a[1] / 2.1, a[2] / 2.1)} smoothness={2} position={p} rotation={rot} castShadow><P c={c} e={e} /></RoundedBox>;
const Cyl = ({ r, r2, h, p, c, rot, n = 28, e }) => <mesh position={p} rotation={rot} castShadow><cylinderGeometry args={[r, r2 ?? r, h, n]} /><P c={c} e={e} /></mesh>;
const Ball = ({ r, p, c, e }) => <mesh position={p} castShadow><sphereGeometry args={[r, 24, 18]} /><P c={c} e={e} /></mesh>;

/* Runs `fn(object, time)` every frame unless the reader prefers reduced motion or the part is stopped. */
function useSpin(fn, on) {
  const ref = useRef();
  useFrame(({ clock }) => { if (on && ref.current && !MOTION.reduced) fn(ref.current, clock.elapsedTime); });
  return ref;
}

function Server({ q, on }) {
  const leds = useSpin((g, t) => g.children.forEach((m, i) => { m.visible = Math.sin(t * (4 + i * 1.3) + i * 2) > -0.4; }), on);
  return (
    <>
      {[0, 1, 2].map(i => <Box key={i} a={[0.82, 0.23, 0.58]} p={[0, 0.125 + i * 0.26, 0]} c={i === 1 ? q.shell2 : q.shell} rad={0.05} />)}
      {[0, 1, 2].map(i => <Box key={'v' + i} a={[0.34, 0.05, 0.02]} p={[0.17, 0.125 + i * 0.26, 0.292]} c={q.slot} rad={0.01} />)}
      <group ref={leds}>{[0, 1, 2, 3, 4, 5].map(i => (
        <mesh key={i} position={[-0.31 + (i % 2) * 0.1, 0.125 + Math.floor(i / 2) * 0.26, 0.295]}><sphereGeometry args={[0.03, 10, 8]} /><P c={on ? (i % 2 ? q.gold : q.mint) : q.slot} e={on ? 0.9 : 0} /></mesh>
      ))}</group>
    </>
  );
}

function Drum({ q, on }) {
  const ring = useSpin((m, t) => { m.position.y = 0.13 + ((t * 0.35) % 1) * 0.54; }, on);
  return (
    <>
      {[0, 1, 2].map(i => <Cyl key={i} r={0.39} h={0.23} p={[0, 0.125 + i * 0.26, 0]} c={i === 1 ? q.violet2 : q.violet} n={40} />)}
      {[0, 1].map(i => <Cyl key={'g' + i} r={0.35} h={0.04} p={[0, 0.255 + i * 0.26, 0]} c={q.slot} n={32} />)}
      <mesh ref={ring} position={[0, 0.4, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.395, 0.016, 8, 48]} /><P c={on ? q.gold : q.slot} e={on ? 0.8 : 0} /></mesh>
    </>
  );
}

/* Lines of "content" that keep scrolling up a laptop or phone display. */
function Display({ w, h, q, on, rows = 4 }) {
  const ref = useSpin((g, t) => g.children.forEach((m, i) => {
    const k = (i / rows + t * 0.12) % 1;
    m.position.y = (k - 0.5) * h * 0.82;
    m.scale.y = Math.min(1, k * 8, (1 - k) * 8) + 0.001;
  }), on);
  return (
    <>
      <mesh><planeGeometry args={[w, h]} /><meshBasicMaterial color={on ? q.screen : q.slot} toneMapped={false} /></mesh>
      {on && <group ref={ref} position={[0, 0, 0.006]}>{Array.from({ length: rows }, (_, i) => (
        <mesh key={i} position={[-w * (i % 2 ? 0.12 : 0.02), (i / rows - 0.38) * h * 0.82, 0]}><planeGeometry args={[w * (i % 2 ? 0.56 : 0.78), h * 0.1]} /><meshBasicMaterial color={[q.gold, '#ffffff', q.red, '#ffffff'][i % 4]} toneMapped={false} /></mesh>
      ))}</group>}
    </>
  );
}

function Laptop({ q, on }) {
  return (
    <>
      <Box a={[0.98, 0.07, 0.58]} p={[0, 0.036, 0.06]} c={q.shell} rad={0.03} />
      <Box a={[0.78, 0.012, 0.26]} p={[0, 0.075, 0]} c={q.slot} rad={0.005} />
      <group position={[0, 0.07, -0.22]} rotation={[-0.26, 0, 0]}>
        <Box a={[0.98, 0.66, 0.05]} p={[0, 0.33, 0]} c={q.shell} rad={0.03} />
        <group position={[0, 0.33, 0.028]}><Display w={0.88} h={0.55} q={q} on={on} /></group>
      </group>
    </>
  );
}

function Phone({ q, on }) {
  return (
    <group position={[0, 0.02, 0]} rotation={[-0.22, 0, 0]}>
      <Box a={[0.48, 0.86, 0.08]} p={[0, 0.43, 0]} c={q.dark} rad={0.04} />
      <group position={[0, 0.43, 0.043]}><Display w={0.41} h={0.74} q={q} on={on} rows={5} /></group>
    </group>
  );
}

function Globe({ q, on }) {
  const ref = useSpin((g, t) => { g.rotation.y = t * 0.6; }, on);
  return (
    <>
      <Cyl r={0.2} r2={0.26} h={0.08} p={[0, 0.04, 0]} c={q.shell} />
      <group ref={ref} position={[0, 0.48, 0]}>
        <Ball r={0.37} p={[0, 0, 0]} c={q.teal} />
        {[0, Math.PI / 3, (2 * Math.PI) / 3].map(a => <mesh key={a} rotation={[0, a, 0]}><torusGeometry args={[0.374, 0.012, 6, 48]} /><P c="#ffffff" /></mesh>)}
        {[-0.18, 0.18].map(y => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[Math.sqrt(0.374 ** 2 - y * y), 0.012, 6, 48]} /><P c="#ffffff" /></mesh>)}
      </group>
    </>
  );
}

function Chip({ q, on }) {
  const ref = useSpin((m, t) => { m.position.y = 0.5 + Math.sin(t * 2) * 0.04; }, on);
  const pins = [-0.24, -0.08, 0.08, 0.24];
  return (
    <>
      {pins.map(x => <Box key={x} a={[0.07, 0.05, 0.84]} p={[x, 0.07, 0]} c={q.gold} rad={0.01} />)}
      {pins.map(x => <Box key={'s' + x} a={[0.84, 0.05, 0.07]} p={[0, 0.07, x]} c={q.gold} rad={0.01} />)}
      <Box a={[0.68, 0.18, 0.68]} p={[0, 0.13, 0]} c={q.dark} rad={0.04} />
      <group ref={ref} position={[0, 0.5, 0]}><mesh castShadow rotation={[0, Math.PI / 4, 0]}><octahedronGeometry args={[0.2, 0]} /><P c={q.orange} e={on ? 0.35 : 0} /></mesh></group>
    </>
  );
}

function Router({ q, on }) {
  const ref = useSpin((g, t) => { const k = t % 3.6, s = Math.floor(k / 1.2), f = Math.min(1, (k % 1.2) / 0.35), e = f * f * (3 - 2 * f), at = [-0.7, 0, 0.7]; g.rotation.y = at[(s + 2) % 3] + (at[s] - at[(s + 2) % 3]) * e; }, on);
  return (
    <>
      <Cyl r={0.36} r2={0.42} h={0.18} p={[0, 0.09, 0]} c={q.shell} n={36} />
      <Cyl r={0.11} h={0.3} p={[0, 0.32, 0]} c={q.dark} />
      <group ref={ref} position={[0, 0.5, 0]}>
        <Box a={[0.6, 0.16, 0.2]} p={[0.06, 0, 0]} c={q.orange} rad={0.04} />
        <mesh position={[0.46, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow><coneGeometry args={[0.2, 0.26, 4]} /><P c={q.orange} /></mesh>
      </group>
    </>
  );
}

function Gear({ q, on }) {
  const a = useSpin((g, t) => { g.rotation.z = t * 1.1; }, on), b = useSpin((g, t) => { g.rotation.z = -t * 1.65 + 0.2; }, on);
  const wheel = (ref, r, n, p, c) => (
    <group position={p}><group ref={ref}>
      <Cyl r={r} h={0.16} p={[0, 0, 0]} c={c} rot={[Math.PI / 2, 0, 0]} n={32} />
      {Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return <Box key={i} a={[0.11, 0.13, 0.16]} p={[Math.cos(t) * (r + 0.04), Math.sin(t) * (r + 0.04), 0]} rot={[0, 0, t - Math.PI / 2]} c={c} rad={0.02} />; })}
      <Cyl r={r * 0.36} h={0.2} p={[0, 0, 0]} c={q.dark} rot={[Math.PI / 2, 0, 0]} />
    </group></group>
  );
  return <>{wheel(a, 0.29, 10, [-0.14, 0.41, 0], q.orange)}{wheel(b, 0.17, 7, [0.34, 0.3, 0.06], q.teal)}</>;
}

function People({ q, on }) {
  const ref = useSpin((g, t) => g.children.forEach((m, i) => { m.position.y = Math.max(0, Math.sin(t * 3 + i * 2.1)) * 0.07; }), on);
  return (
    <group ref={ref}>{[[-0.3, 0.05, q.teal], [0, -0.1, q.orange], [0.3, 0.08, q.violet]].map(([x, z, c], i) => (
      <group key={i} position={[x, 0, z]}>
        <Cyl r={0.09} r2={0.17} h={0.42} p={[0, 0.21, 0]} c={c} />
        <Ball r={0.14} p={[0, 0.54, 0]} c={c} />
      </group>
    ))}</group>
  );
}

function Lock({ q }) {
  return (
    <>
      <mesh position={[0, 0.5, 0]} castShadow><torusGeometry args={[0.2, 0.055, 12, 28, Math.PI]} /><P c={q.shell2} /></mesh>
      <Box a={[0.62, 0.48, 0.3]} p={[0, 0.26, 0]} c={q.gold} rad={0.07} />
      <Cyl r={0.07} h={0.02} p={[0, 0.3, 0.155]} c={q.dark} rot={[Math.PI / 2, 0, 0]} />
      <Box a={[0.05, 0.16, 0.02]} p={[0, 0.22, 0.155]} c={q.dark} rad={0.008} />
    </>
  );
}

function Card({ q, on }) {
  const ref = useSpin((g, t) => { g.rotation.y = Math.sin(t * 1.2) * 0.25; }, on);
  return (
    <group ref={ref}><group position={[0, 0.36, 0]} rotation={[-0.3, 0, 0.06]}>
      <Box a={[0.94, 0.6, 0.05]} p={[0, 0, 0]} c={q.teal} rad={0.024} />
      <Box a={[0.94, 0.12, 0.054]} p={[0, 0.15, 0]} c={q.dark} rad={0.004} />
      <Box a={[0.18, 0.13, 0.062]} p={[-0.28, -0.08, 0]} c={q.gold} rad={0.01} />
    </group></group>
  );
}

function Parcel({ q, on }) {
  const ref = useSpin((g, t) => { const k = Math.max(0, Math.sin(t * 1.6)); g.position.y = 0.48 + k * 0.1; }, on);
  return (
    <>
      <Box a={[0.8, 0.46, 0.6]} p={[0, 0.23, 0]} c={q.tan} rad={0.04} />
      <Box a={[0.16, 0.47, 0.61]} p={[0, 0.235, 0]} c={q.gold} rad={0.01} />
      <group ref={ref} position={[0, 0.48, 0]}><Box a={[0.4, 0.24, 0.36]} p={[0.08, 0.12, 0]} c={q.orange} rad={0.03} /></group>
    </>
  );
}

function Mail({ q, on }) {
  const ref = useSpin((g, t) => { g.position.y = Math.sin(t * 2) * 0.05; }, on);
  return (
    <group ref={ref}><group position={[0, 0.44, 0]} rotation={[-0.25, 0, 0]}>
      <Box a={[0.92, 0.6, 0.1]} p={[0, 0, 0]} c={q.shell} rad={0.04} />
      <mesh position={[0, 0.13, 0.055]} rotation={[0, 0, Math.PI]} scale={[1, 0.62, 0.12]} castShadow><coneGeometry args={[0.5, 0.56, 3]} /><P c={q.gold} /></mesh>
      <Ball r={0.11} p={[0.42, 0.28, 0.06]} c={q.red} e={on ? 0.4 : 0} />
    </group></group>
  );
}

function Flag({ q, on }) {
  const ref = useSpin((m, t) => { m.rotation.y = Math.sin(t * 2.4) * 0.28; }, on);
  return (
    <>
      <Cyl r={0.24} r2={0.28} h={0.09} p={[-0.16, 0.045, 0]} c={q.shell} />
      <Cyl r={0.03} h={0.86} p={[-0.16, 0.46, 0]} c={q.dark} />
      <group ref={ref} position={[-0.16, 0.7, 0]}><Box a={[0.58, 0.34, 0.04]} p={[0.31, 0, 0]} c={q.orange} rad={0.018} /></group>
    </>
  );
}

function Beacon({ q, on }) {
  const ref = useSpin((g, t) => { g.rotation.y = t * 3; }, on);
  return (
    <>
      <Cyl r={0.36} r2={0.4} h={0.2} p={[0, 0.1, 0]} c={q.dark} />
      <mesh position={[0, 0.2, 0]} castShadow><sphereGeometry args={[0.3, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><P c={q.red} e={on ? 0.35 : 0} /></mesh>
      <group ref={ref} position={[0, 0.36, 0]}><Box a={[0.1, 0.12, 0.66]} p={[0, 0, 0]} c={q.gold} e={on ? 0.6 : 0} /></group>
    </>
  );
}

const SHAPES = { server: Server, drum: Drum, laptop: Laptop, phone: Phone, globe: Globe, chip: Chip, router: Router, gear: Gear, people: People, lock: Lock, card: Card, parcel: Parcel, mail: Mail, flag: Flag, beacon: Beacon };

const LIVE = {
  shell: '#f7faf8', shell2: '#cfdcd6', slot: '#1d3a33', dark: '#16302a', screen: '#1f6fe0', gold: '#ffcb2e', mint: '#49e0a0',
  red: '#ff5341', teal: '#19b5a5', orange: '#ff8a3c', violet: '#9b7bff', violet2: '#7f5cf0', tan: '#d9a066'
};
const DEAD = Object.fromEntries(Object.keys(LIVE).map(k => [k, ['slot', 'dark', 'screen'].includes(k) ? '#15332c' : '#3b5e55']));

/*
  Take it apart: an open model comes apart in layers, every part lifted in proportion to its
  height, so the layers that stand for different jobs (rack units, disk platters, a screen and
  its base) separate with air between them, the way an exploded drawing shows a machine.
  Parts that animate themselves keep animating: a part whose position changed since the last
  frame has been moved by its own animation, so the lift goes on top of that.
*/
const SPREAD = 0.95;
const upV = new THREE.Vector3(), mInv = new THREE.Matrix4(), mRel = new THREE.Matrix4(), m3 = new THREE.Matrix3(), vT = new THREE.Vector3();
function collectParts(root) {
  root.updateMatrixWorld(true);
  mInv.copy(root.matrixWorld).invert();
  const parts = [];
  root.traverse(o => {
    if (!o.isMesh || !o.parent) return;
    mRel.multiplyMatrices(mInv, o.matrixWorld);
    const h = vT.setFromMatrixPosition(mRel).y;
    // "Up" in the coordinates of the part's own parent, which may be turned or tilted.
    mRel.multiplyMatrices(mInv, o.parent.matrixWorld);
    const dir = upV.set(0, 1, 0).applyMatrix3(m3.setFromMatrix4(mRel).invert()).clone();
    parts.push({ o, h, dir, last: o.position.clone(), off: new THREE.Vector3() });
  });
  return parts;
}
const ease = t => t * t * (3 - 2 * t);

/*
  The explode amount lives in `st.k` (0 together, 1 apart). On first appearance a model starts
  apart and assembles itself, left to right across the floor, the way a scene is built up in a
  film; with reduced motion it simply appears whole.
*/
function useExplode(inner, want, shape) {
  const st = useRef(null);
  if (!st.current) st.current = { parts: null, k: MOTION.reduced ? 0 : 1, hold: null, shape };
  useFrame((_, dt) => {
    const s = st.current, root = inner.current;
    if (!root) return;
    if (s.shape !== shape) { s.parts = null; s.k = 0; s.hold = 0; s.shape = shape; }
    if (s.hold == null) { // first frame: wait our turn, by where we stand on the floor
      root.getWorldPosition(vT);
      s.hold = 0.25 + Math.min(1, Math.max(0, (vT.x + 8) / 16)) * 0.7;
    }
    s.hold = Math.max(0, s.hold - Math.min(dt, 0.1));
    s.want = want();
    const goal = s.want || s.hold > 0 ? 1 : 0;
    if (!s.parts) { if (goal === 0 && s.k === 0) return; s.parts = collectParts(root); s.fresh = true; }
    if (s.k === goal && !s.fresh) return;
    s.fresh = false;
    if (s.hold > 0) s.k = 1;
    else s.k += (goal - s.k) * (MOTION.reduced ? 1 : 1 - Math.exp(-dt * (goal ? 8 : 6)));
    if (Math.abs(goal - s.k) < 1e-3) s.k = goal;
    const e = ease(s.k) * SPREAD;
    for (const p of s.parts) {
      const pos = p.o.position;
      if (pos.equals(p.last)) pos.sub(p.off); // still where the lift left it: take the old lift off
      p.off.copy(p.dir).multiplyScalar(p.h * e);
      pos.add(p.off);
      p.last.copy(pos);
    }
  });
  return st;
}

/*
  What the layers of each model stand for, bottom to top, at the height of the part (model units).
  When the model is taken apart, each layer gets a callout: a leader line drawn out from the part
  and its name, one after another, like the labels of an exploded drawing.
*/
const LAYERS = {
  server: [[0.125, 'Disk'], [0.385, 'CPU and memory'], [0.645, 'Network card']],
  drum: [[0.125, 'Table rows'], [0.385, 'Index'], [0.645, 'Write-ahead log']],
  router: [[0.09, 'Takes requests in'], [0.32, 'Health checks'], [0.5, 'Picks the next server']],
  chip: [[0.13, 'Memory (RAM)'], [0.5, 'Hot entry']],
  lock: [[0.26, 'Checks the token'], [0.5, 'Lets the request in']],
  parcel: [[0.23, 'Stock'], [0.6, 'Next order']],
  globe: [[0.04, 'Edge server'], [0.48, 'Copies around the world']],
  beacon: [[0.1, 'Collects reports'], [0.36, 'Raises the alarm']],
  flag: [[0.045, 'Config store'], [0.7, 'Feature switch']],
  laptop: [[0.05, 'Input'], [0.42, 'Rendered page']],
  gear: [[0.3, 'Takes a job'], [0.41, 'Does the work']]
};
const CALL_X = 0.5, CALL_LEN = 0.34;
function Callouts({ shape, st }) {
  const layers = LAYERS[shape], refs = useRef([]);
  useFrame((_, dt) => {
    const s = st.current;
    if (!s) return;
    const e = ease(s.k) * SPREAD, open = s.want && s.k > 0.5; // only when asked to open, not while assembling
    refs.current.forEach((g, i) => {
      if (!g) return;
      const d = g.userData;
      // Each callout draws out a beat after the one below it, and they all fold away together.
      d.t = open ? Math.min(1, (d.t || 0) + dt / 0.28) : Math.max(0, (d.t || 0) - dt / 0.15);
      const lag = open ? Math.max(0, Math.min(1, d.t * (layers.length + 1) - i)) : d.t;
      const v = MOTION.reduced ? (open ? 1 : 0) : 1 - Math.pow(1 - lag, 3);
      g.visible = v > 0.01;
      g.scale.setScalar(Math.max(0.001, v));
      g.position.y = layers[i][0] * (1 + e);
    });
  });
  if (!layers) return null;
  const t = { font: fontUrl, fontSize: 0.22, anchorX: 'left', anchorY: 'middle', color: '#ffffff', outlineWidth: 0.03, outlineColor: '#0f211c', renderOrder: 14, 'material-depthTest': false };
  return layers.map(([, name], i) => (
    <group key={name} ref={g => { refs.current[i] = g; }} position={[CALL_X, 0, 0]} visible={false}>
      <Line points={[[-0.12, 0, 0], [CALL_LEN, 0, 0]]} color="#ffffff" lineWidth={1.5} transparent opacity={0.85} depthTest={false} renderOrder={13} />
      <mesh position={[-0.12, 0, 0]} renderOrder={13}><sphereGeometry args={[0.03, 10, 8]} /><meshBasicMaterial color="#ffcb2e" depthTest={false} toneMapped={false} /></mesh>
      <Billboard position={[CALL_LEN + 0.05, 0, 0]}><Text {...t}>{name}</Text></Billboard>
    </group>
  ));
}

/* The model the reader is looking inside, so the lens can light it and dim the rest of the stage. */
export const FOCUS = { obj: null };

/* `down` greys the object out, stops it and tips it over; `hot` makes it shake; `open` takes it apart (so does hovering it). */
export const Device = memo(function Device({ shape, down, hot, open, x = 0, y, scale = 1 }) {
  const g = useRef(), inner = useRef(), hover = useRef(false);
  useFrame(({ clock }, dt) => {
    const o = g.current, k = MOTION.reduced ? 1 : 1 - Math.exp(-dt * 7), goal = down ? 0.3 : hot && !MOTION.reduced ? Math.sin(clock.elapsedTime * 34) * 0.035 : 0;
    o.rotation.z += (goal - o.rotation.z) * (hot && !down ? 1 : k);
  });
  const st = useExplode(inner, () => open || hover.current, shape);
  const S = SHAPES[shape] || Server;
  const enter = () => { hover.current = true; FOCUS.obj = inner.current; };
  const leave = () => { hover.current = false; if (FOCUS.obj === inner.current) FOCUS.obj = null; };
  useEffect(() => { const o = inner.current; return () => { if (FOCUS.obj === o) FOCUS.obj = null; }; }, []);
  return (
    <group ref={g} position={[x, y, -0.06]} scale={scale}>
      <group ref={inner}><S q={down ? DEAD : LIVE} on={!down} /></group>
      <Callouts shape={shape} st={st} />
      {/* An unseen box around the model, opened up, so the pointer does not fall through the gaps between its layers. */}
      <mesh position={[0, 0.8, 0]} onPointerOver={enter} onPointerOut={leave}>
        <boxGeometry args={[1, 1.6, 0.9]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
});

/* The cutting mat everything stands on: printed grid, ruler edge and angle guides, drawn once per size. */
export function drawMat(w, d, pal) {
  const S = Math.min(96, 3000 / Math.max(w, d)), c = document.createElement('canvas');
  c.width = Math.round(w * S); c.height = Math.round(d * S);
  const x = c.getContext('2d'), m = 0.62 * S, W = c.width, H = c.height, cx = W / 2, cz = H / 2;
  x.fillStyle = pal.mat; x.fillRect(0, 0, W, H);
  x.save(); x.beginPath(); x.rect(m, m, W - 2 * m, H - 2 * m); x.clip();
  const lines = (step, col, lw) => {
    x.strokeStyle = col; x.lineWidth = lw; x.beginPath();
    for (let u = cx % (step * S); u < W; u += step * S) { x.moveTo(u, 0); x.lineTo(u, H); }
    for (let u = cz % (step * S); u < H; u += step * S) { x.moveTo(0, u); x.lineTo(W, u); }
    x.stroke();
  };
  lines(0.5, pal.grid, 1); lines(2.5, pal.gridStrong, 2);
  x.strokeStyle = pal.grid; x.lineWidth = 1.5; x.beginPath();
  for (const a of [Math.PI / 4, Math.PI / 3]) { x.moveTo(m, H - m); x.lineTo(m + Math.cos(a) * W * 2, H - m - Math.sin(a) * W * 2); }
  x.stroke(); x.restore();
  x.strokeStyle = pal.print; x.fillStyle = pal.print; x.lineWidth = 2.5; x.strokeRect(m, m, W - 2 * m, H - 2 * m);
  x.lineWidth = 1.5; x.font = `500 ${Math.round(0.21 * S)}px Rubik, Inter, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const u = S / 4;
  x.beginPath();
  for (let i = 1; m + i * u < W - m; i++) { const L = (i % 4 ? 0.09 : 0.17) * S, p = m + i * u; x.moveTo(p, H - m); x.lineTo(p, H - m + L); x.moveTo(p, m); x.lineTo(p, m - L); }
  for (let i = 1; m + i * u < H - m; i++) { const L = (i % 4 ? 0.09 : 0.17) * S, p = m + i * u; x.moveTo(m, p); x.lineTo(m - L, p); x.moveTo(W - m, p); x.lineTo(W - m + L, p); }
  x.stroke();
  for (let i = 1; m + i * S < W - m - S / 3; i++) x.fillText(String(i), m + i * S, H - m * 0.4);
  for (let i = 1; m + i * S < H - m - S / 3; i++) x.fillText(String(i), m * 0.36, H - m - i * S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12;
  return t;
}
