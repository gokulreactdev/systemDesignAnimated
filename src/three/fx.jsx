import { memo, useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { FX, MOTION, PALETTES } from './palette.js';
import { HoldCtx } from './hold.jsx';

/*
  Visual polish for the 3D stage: floor halos under the items being worked on, packet
  trails and arrival ripples, and a studio environment built from light panels. Everything here is drawn
  behind text (negative renderOrder, no depth writes) so it never covers a label, and
  everything that moves for its own sake stops when the reader prefers reduced motion.
*/

export const damp = (dt, rate) => 1 - Math.exp(-dt * rate);
export const themeOf = pal => (pal === PALETTES.light ? 'light' : 'dark');
export const fxOf = pal => FX[themeOf(pal)];
const noRay = () => null;

const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
/* Additive glow in the dark theme, ordinary alpha tint in the light one. */
const blendOpts = additive => ({
  transparent: true, depthWrite: false, toneMapped: false,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  defines: additive ? { ADDITIVE: '' } : {}
});
const EMIT = /* glsl */`
  #ifdef ADDITIVE
    gl_FragColor = vec4(col * a, 1.0);
  #else
    gl_FragColor = vec4(col, a);
  #endif
`;

/* ---------- text and line colours that blend instead of snapping ---------- */

/* Returns stable THREE.Color objects (one per entry) that ease toward the given colours. */
export function useBlendColors(targets) {
  const cur = useRef(null), goal = useRef(null);
  if (!cur.current) {
    cur.current = targets.map(t => new THREE.Color(t ?? '#000'));
    goal.current = targets.map(() => new THREE.Color());
  }
  for (let i = 0; i < targets.length; i++) goal.current[i].set(targets[i] ?? '#000');
  useFrame((_, dt) => {
    const k = MOTION.reduced ? 1 : damp(dt, 10);
    for (let i = 0; i < cur.current.length; i++) {
      const c = cur.current[i], g = goal.current[i];
      if (c.equals(g)) continue;
      if (Math.abs(c.r - g.r) + Math.abs(c.g - g.g) + Math.abs(c.b - g.b) < 0.002) c.copy(g);
      else c.lerp(g, k);
    }
  });
  return cur.current;
}

/* ---------- floor halo under emphasised items ---------- */

const HALO_V = /* glsl */`
  uniform vec2 uSize;
  varying vec2 vP;
  void main() {
    vP = (uv - 0.5) * uSize;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const HALO_F = /* glsl */`
  uniform vec3 uColor;
  uniform vec2 uHalf;
  uniform float uR, uPad, uAlpha;
  varying vec2 vP;
  void main() {
    vec2 q = abs(vP) - uHalf + uR;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uR;
    float outside = 1.0 - clamp(d / uPad, 0.0, 1.0);
    float a = d < 0.0 ? 0.5 : outside * outside * (0.75 + 0.25 * exp(-d * d / (uPad * uPad * 0.02)));
    a *= uAlpha;
    vec3 col = uColor;
    ${EMIT}
    ${OUT}
  }
`;
const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/*
  A soft glow on the floor under an item, shaped like its footprint (rounded box or disc).
  `src` is the item's material ref (the glow follows its blended colour), `group` its
  moving group: the halo stays on the floor even when the item is lifted.
*/
const HOVER = {};
export const hoverColor = pal => HOVER[pal.hover] || (HOVER[pal.hover] = new THREE.Color(pal.hover));

export function Halo({ pal, w, d, round, on, src, group, hov, beckon, ask }) {
  const holding = useContext(HoldCtx);
  const theme = themeOf(pal), fx = FX[theme];
  const pad = Math.min(0.42, Math.max(0.22, Math.max(w, d) * 0.5));
  const mesh = useRef(), a = useRef(0);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    ...blendOpts(fx.additive),
    uniforms: { uColor: { value: new THREE.Color() }, uHalf: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uR: { value: 0 }, uPad: { value: 0.2 }, uAlpha: { value: 0 } },
    vertexShader: HALO_V, fragmentShader: HALO_F
  }), [fx.additive]);
  useEffect(() => () => mat.dispose(), [mat]);
  const u = mat.uniforms;
  u.uHalf.value.set(w / 2, d / 2);
  u.uSize.value.set(w + pad * 2, d + pad * 2);
  u.uR.value = Math.min(round, w / 2, d / 2);
  u.uPad.value = pad;
  useFrame(({ clock }, dt) => {
    const m = mesh.current, g = group.current;
    if (!m || !g) return;
    // Things that can be tapped or held glow softly in turn until the reader touches one; answers to a question keep glowing.
    const calling = !on && (ask || (beckon && holding && holding.hold.fresh)), t = clock.elapsedTime;
    const hovered = !on && hov && hov.current, want = on || hovered || calling;
    a.current += ((want ? 1 : 0) - a.current) * damp(dt, hovered ? 14 : 7);
    if (!want && a.current < 0.01) { m.visible = false; return; }
    m.visible = true;
    const wave = Math.max(0, Math.sin(t * 2.2 - g.position.x * 0.35)), still = MOTION.reduced;
    const pulse = hovered ? 1 : on ? (still ? 1 : 0.8 + 0.2 * Math.sin(t * 3.1)) : still ? (ask ? 0.9 : 0.45) : ask ? 0.55 + 0.45 * wave : 0.7 * wave * wave;
    u.uAlpha.value = a.current * fx.halo * pulse;
    if (hovered || calling) u.uColor.value.copy(hoverColor(pal));
    else if (on && src.current) u.uColor.value.copy(src.current.color);
    const s = Math.max(0.05, g.scale.y);
    m.position.y = (0.004 - g.position.y) / s;
  });
  return <mesh ref={mesh} geometry={PLANE} material={mat} scale={[w + pad * 2, 1, d + pad * 2]} renderOrder={-2} raycast={noRay} visible={false} />;
}
/* ---------- contact shadow: the soft dark patch right under a piece ---------- */

/*
  Real objects on a table sit in a little pool of shade where light cannot reach. Every piece
  gets one, shaped like its footprint. It stays on the surface the piece rests on when the piece
  hops, and grows wider and fainter the higher the piece goes, so a hop reads as height.
*/
let aoTex = null;
function contactTexture() {
  if (aoTex) return aoTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  aoTex = new THREE.CanvasTexture(c);
  return aoTex;
}
export function ContactShadow({ w, d, group, base = 0, bottom = 0, strength = 0.5 }) {
  const mesh = useRef();
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: contactTexture(), transparent: true, depthWrite: false, color: '#000000', opacity: strength, polygonOffset: true, polygonOffsetFactor: -1 }), [strength]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(() => {
    const m = mesh.current, g = group.current;
    if (!m || !g) return;
    const s = Math.max(0.05, g.scale.y), lift = Math.max(0, g.position.y + bottom * s - base);
    const k = Math.max(0, 1 - lift / 1.4);
    m.visible = k > 0.02 && g.scale.x > 0.05;
    m.position.y = (base + 0.006 - g.position.y) / s;
    const grow = 1 + lift * 0.45;
    m.scale.set((w * 1.45 * grow) / g.scale.x, 1, (d * 1.45 * grow) / g.scale.z);
    mat.opacity = strength * k * k;
  });
  return <mesh ref={mesh} geometry={PLANE} material={mat} renderOrder={-3} raycast={noRay} />;
}

/* ---------- studio lighting for reflections (local light panels only, no files) ---------- */

export const StudioEnv = memo(function StudioEnv({ dark }) {
  const fx = FX[dark ? 'dark' : 'light'];
  return (
    <Environment resolution={64} frames={1} environmentIntensity={fx.env}>
      <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 8, 2]} rotation-x={Math.PI / 2} scale={[12, 8, 1]} />
      <Lightformer form="rect" intensity={1.1} color="#ffffff" position={[-8, 3, 4]} rotation-y={Math.PI / 2.4} scale={[10, 2, 1]} />
      <Lightformer form="rect" intensity={0.8} color="#fff4e6" position={[8, 2.5, -3]} rotation-y={-Math.PI / 2.2} scale={[8, 1.5, 1]} />
      <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[0, 3, -9]} scale={4} />
    </Environment>
  );
});

/* ---------- packets: pooled spheres, comet trails and arrival ripples ---------- */

const TRAIL_V = /* glsl */`
  attribute vec3 aCol;
  attribute float aA, aS;
  varying vec3 vCol;
  varying float vA, vS;
  void main() {
    vCol = aCol; vA = aA; vS = aS;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;
const TRAIL_F = /* glsl */`
  varying vec3 vCol;
  varying float vA, vS;
  void main() {
    float a = vA * (1.0 - vS * vS);
    vec3 col = vCol;
    ${EMIT}
    ${OUT}
  }
`;
/* A ripple is a rounded-box outline that grows out from the edge of the node the packet
   reached (or from a point, for packets dropped in flight). */
const RIP_V = /* glsl */`
  uniform float uGrow;
  attribute vec3 aInst;
  attribute vec3 aHalf;
  attribute vec3 aCol;
  varying vec2 vP;
  varying vec3 vHalf, vCol;
  varying float vAge;
  void main() {
    vAge = aInst.z; vCol = aCol; vHalf = aHalf;
    if (aInst.z >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    vP = position.xy * (aHalf.xy + uGrow);
    vec3 p = vec3(aInst.x + vP.x, 0.012, aInst.y - vP.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const RIP_F = /* glsl */`
  uniform float uAlpha, uGrow;
  varying vec2 vP;
  varying vec3 vHalf, vCol;
  varying float vAge;
  void main() {
    vec2 q = abs(vP) - vHalf.xy + vHalf.z;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vHalf.z;
    if (sd < 0.0) discard;
    float e = 1.0 - pow(1.0 - vAge, 3.0);
    float rr = mix(0.03, uGrow * 0.85, e);
    float wd = mix(0.07, 0.025, e);
    float ring = 1.0 - smoothstep(0.0, wd, abs(sd - rr));
    float fill = (1.0 - smoothstep(0.0, rr, sd)) * 0.2;
    float a = (ring + fill) * pow(1.0 - vAge, 1.5) * uAlpha;
    vec3 col = vCol;
    ${EMIT}
    ${OUT}
  }
`;

const SEG = 12, TLEN = 1.15, THW = 0.1, RMAX = 32, RDUR = 0.7, RGROW = 0.55;

/*
  Packets arrive as a plain array every frame with no ids, so each one is matched to the
  nearest packet of the previous frame to give it a stable track (for its trail). A track
  with no match this frame means its packet arrived or was dropped: that spawns a ripple.
  All buffers are allocated once; update() allocates nothing.
*/
export class PacketFx {
  constructor(max) {
    this.max = max;
    const sphere = new THREE.SphereGeometry(0.15, 20, 14);
    const sm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.8, roughness: 0.3, toneMapped: false });
    sm.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
    };
    sm.customProgramCacheKey = () => 'packet-emissive-by-instance-colour';
    this.spheres = new THREE.InstancedMesh(sphere, sm, max);
    this.spheres.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.spheres.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.spheres.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.spheres.count = 0;
    this.spheres.castShadow = true;
    this.spheres.frustumCulled = false;
    this.spheres.raycast = noRay;
    this.mtx = new THREE.Matrix4();

    // tracks
    this.alive = new Uint8Array(max);
    this.hist = new Float32Array(max * SEG * 3);
    this.tcol = new Float32Array(max * 3);
    this.claimed = new Uint8Array(max);
    this.trackOf = new Int16Array(max);
    this.acc = 0;

    // trail ribbons: SEG points per track, two vertices per point
    const nv = max * SEG * 2;
    this.tPos = new Float32Array(nv * 3);
    this.tCol = new Float32Array(nv * 3);
    this.tA = new Float32Array(nv);
    const side = new Float32Array(nv);
    for (let i = 0; i < nv; i++) side[i] = i & 1 ? 1 : -1;
    const idx = new Uint16Array(max * (SEG - 1) * 6);
    let o = 0;
    for (let t = 0; t < max; t++) for (let i = 0; i < SEG - 1; i++) {
      const v = (t * SEG + i) * 2;
      idx[o++] = v; idx[o++] = v + 1; idx[o++] = v + 2;
      idx[o++] = v + 1; idx[o++] = v + 3; idx[o++] = v + 2;
    }
    const tg = new THREE.BufferGeometry();
    tg.setIndex(new THREE.BufferAttribute(idx, 1));
    this.aPos = new THREE.BufferAttribute(this.tPos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.tCol, 3).setUsage(THREE.DynamicDrawUsage);
    this.aA = new THREE.BufferAttribute(this.tA, 1).setUsage(THREE.DynamicDrawUsage);
    tg.setAttribute('position', this.aPos);
    tg.setAttribute('aCol', this.aCol);
    tg.setAttribute('aA', this.aA);
    tg.setAttribute('aS', new THREE.BufferAttribute(side, 1));
    this.trails = new THREE.Mesh(tg, null);
    this.trails.frustumCulled = false;
    this.trails.renderOrder = -1;
    this.trails.raycast = noRay;

    // ripples
    this.rInst = new Float32Array(RMAX * 3);
    this.rHalf = new Float32Array(RMAX * 3);
    this.rCol = new Float32Array(RMAX * 3);
    for (let i = 0; i < RMAX; i++) this.rInst[i * 3 + 2] = 1;
    this.foot = new Float32Array(5);
    this.rNext = 0;
    this.rLive = 0;
    const pg = new THREE.PlaneGeometry(2, 2);
    const rg = new THREE.InstancedBufferGeometry();
    rg.setIndex(pg.index);
    rg.setAttribute('position', pg.attributes.position);
    this.aInst = new THREE.InstancedBufferAttribute(this.rInst, 3).setUsage(THREE.DynamicDrawUsage);
    this.aHalf = new THREE.InstancedBufferAttribute(this.rHalf, 3).setUsage(THREE.DynamicDrawUsage);
    rg.setAttribute('aHalf', this.aHalf);
    this.aRCol = new THREE.InstancedBufferAttribute(this.rCol, 3).setUsage(THREE.DynamicDrawUsage);
    rg.setAttribute('aInst', this.aInst);
    rg.setAttribute('aCol', this.aRCol);
    rg.instanceCount = RMAX;
    this.ripples = new THREE.Mesh(rg, null);
    this.ripples.frustumCulled = false;
    this.ripples.renderOrder = -2;
    this.ripples.raycast = noRay;
    this.setTheme('dark');
  }

  setTheme(theme) {
    const fx = FX[theme];
    if (this.theme === theme) return;
    this.theme = theme;
    if (this.trails.material) this.trails.material.dispose();
    if (this.ripples.material) this.ripples.material.dispose();
    this.trails.material = new THREE.ShaderMaterial({ ...blendOpts(fx.additive), vertexShader: TRAIL_V, fragmentShader: TRAIL_F, side: THREE.DoubleSide });
    this.ripples.material = new THREE.ShaderMaterial({ ...blendOpts(fx.additive), uniforms: { uAlpha: { value: fx.ripple }, uGrow: { value: RGROW } }, vertexShader: RIP_V, fragmentShader: RIP_F });
    this.trailA = fx.trail;
  }

  /* findFoot(x, z, out) may fill out = [cx, cz, halfW, halfD, round] with the footprint of
     the node under (x, z) and return true; otherwise the ripple grows from a point. */
  ripple(x, z, t, findFoot) {
    const i = this.rNext, f = this.foot;
    this.rNext = (i + 1) % RMAX;
    if (findFoot && findFoot(x, z, f)) {
      this.rInst[i * 3] = f[0]; this.rInst[i * 3 + 1] = f[1];
      this.rHalf[i * 3] = f[2]; this.rHalf[i * 3 + 1] = f[3]; this.rHalf[i * 3 + 2] = f[4];
    } else {
      this.rInst[i * 3] = x; this.rInst[i * 3 + 1] = z;
      this.rHalf[i * 3] = this.rHalf[i * 3 + 1] = this.rHalf[i * 3 + 2] = 0.08;
    }
    this.rInst[i * 3 + 2] = 0;
    this.aHalf.needsUpdate = true;
    this.rCol[i * 3] = this.tcol[t * 3]; this.rCol[i * 3 + 1] = this.tcol[t * 3 + 1]; this.rCol[i * 3 + 2] = this.tcol[t * 3 + 2];
    this.aRCol.needsUpdate = true;
  }

  /* ps: [{ p: [x, y, z], c }], colOf(c) -> THREE.Color, cam: the camera. */
  update(ps, dt, cam, colOf, findFoot) {
    const max = this.max, n = Math.min(ps.length, max), H = this.hist;
    const reduced = MOTION.reduced, smooth = dt < 0.1;
    // 1. pooled spheres
    const sp = this.spheres;
    for (let j = 0; j < n; j++) {
      const p = ps[j].p;
      this.mtx.makeTranslation(p[0], p[1], p[2]);
      sp.setMatrixAt(j, this.mtx);
      sp.setColorAt(j, colOf(ps[j].c));
    }
    sp.count = n;
    sp.instanceMatrix.needsUpdate = true;
    if (sp.instanceColor) sp.instanceColor.needsUpdate = true;

    // 2. match packets to last frame's tracks
    const thr = Math.min(2.2, Math.max(0.3, dt * 30)), thr2 = thr * thr;
    this.claimed.fill(0, 0, n);
    for (let t = 0; t < max; t++) {
      if (!this.alive[t]) continue;
      const b = t * SEG * 3, hx = H[b], hy = H[b + 1], hz = H[b + 2];
      let best = -1, bd = thr2;
      for (let j = 0; j < n; j++) {
        if (this.claimed[j]) continue;
        const p = ps[j].p, dx = p[0] - hx, dy = p[1] - hy, dz = p[2] - hz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bd) { bd = d2; best = j; }
      }
      if (best < 0) {
        this.alive[t] = 0;
        if (smooth && !reduced) this.ripple(hx, hz, t, findFoot);
      } else {
        this.claimed[best] = 1;
        this.trackOf[best] = t;
      }
    }
    let free = 0;
    for (let j = 0; j < n; j++) {
      if (this.claimed[j]) continue;
      while (free < max && this.alive[free]) free++;
      if (free >= max) { this.trackOf[j] = -1; continue; }
      const t = free, p = ps[j].p, b = t * SEG * 3;
      this.alive[t] = 1;
      for (let i = 0; i < SEG; i++) { H[b + i * 3] = p[0]; H[b + i * 3 + 1] = p[1]; H[b + i * 3 + 2] = p[2]; }
      this.trackOf[j] = t;
    }

    // 3. push history (a new sample every 1/60 s, the newest one follows the packet)
    this.acc += dt;
    const shift = this.acc >= 1 / 60;
    if (shift) this.acc = Math.min(this.acc - 1 / 60, 1 / 60);
    for (let j = 0; j < n; j++) {
      const t = this.trackOf[j];
      if (t < 0) continue;
      const b = t * SEG * 3, p = ps[j].p;
      if (shift) H.copyWithin(b + 3, b, b + (SEG - 1) * 3);
      H[b] = p[0]; H[b + 1] = p[1]; H[b + 2] = p[2];
      const c = colOf(ps[j].c);
      this.tcol[t * 3] = c.r; this.tcol[t * 3 + 1] = c.g; this.tcol[t * 3 + 2] = c.b;
    }

    // 4. trail ribbons: width and opacity taper with distance behind the packet
    const P = this.tPos, C = this.tCol, A = this.tA, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, A0 = this.trailA;
    for (let t = 0; t < max; t++) {
      const v0 = t * SEG * 2;
      if (!this.alive[t] || !smooth) { A.fill(0, v0, v0 + SEG * 2); continue; }
      const b = t * SEG * 3, r = this.tcol[t * 3], g = this.tcol[t * 3 + 1], bl = this.tcol[t * 3 + 2];
      let cum = 0;
      for (let i = 0; i < SEG; i++) {
        const o = b + i * 3, x = H[o], y = H[o + 1], z = H[o + 2];
        if (i > 0) { const dx = x - H[o - 3], dy = y - H[o - 2], dz = z - H[o - 1]; cum += Math.sqrt(dx * dx + dy * dy + dz * dz); }
        const wgt = Math.max(0, 1 - cum / TLEN);
        const pi = i > 0 ? o - 3 : o, ni = i < SEG - 1 ? o + 3 : o;
        const tx = H[pi] - H[ni], ty = H[pi + 1] - H[ni + 1], tz = H[pi + 2] - H[ni + 2];
        const vx = cx - x, vy = cy - y, vz = cz - z;
        let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
        const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
        const f = sl > 1e-6 ? (THW * wgt) / sl : 0;
        sx *= f; sy *= f; sz *= f;
        const v = v0 + i * 2, q = v * 3;
        P[q] = x - sx; P[q + 1] = y - sy; P[q + 2] = z - sz;
        P[q + 3] = x + sx; P[q + 4] = y + sy; P[q + 5] = z + sz;
        C[q] = r; C[q + 1] = g; C[q + 2] = bl; C[q + 3] = r; C[q + 4] = g; C[q + 5] = bl;
        const a = sl > 1e-6 ? A0 * wgt * wgt : 0;
        A[v] = a; A[v + 1] = a;
      }
    }
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aA.needsUpdate = true;

    // 5. ripples age
    let live = 0;
    for (let i = 0; i < RMAX; i++) {
      const o = i * 3 + 2;
      if (this.rInst[o] < 1) { this.rInst[o] = Math.min(1, this.rInst[o] + dt / RDUR); live++; }
    }
    if (live || this.rLive) this.aInst.needsUpdate = true;
    this.rLive = live;
    this.ripples.visible = live > 0;
  }

  dispose() {
    this.spheres.geometry.dispose(); this.spheres.material.dispose(); this.spheres.dispose();
    this.trails.geometry.dispose(); this.trails.material.dispose();
    this.ripples.geometry.dispose(); this.ripples.material.dispose();
  }
}
