import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from '@react-three/drei';
import { Items, PacketLayer, PalCtx, PickCtx, RegCtx } from './items.jsx';
import { MOTION, PALETTES, reducedMotion, useTheme } from './palette.js';
import { StudioEnv } from './fx.jsx';
import { MiniatureLens } from './lens.jsx';
import { drawMat } from './devices.jsx';
import { Holding, newHold } from './hold.jsx';

const FOV = 15, ELEV = 0.72; // a long lens looking down about 41°, close to an isometric drawing
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* World extents for a canvas of the given pixel size: the floor area lesson scenes lay out on. */
export function worldSize(w, h, wide, D = 9) {
  const a = w / Math.max(1, h);
  const W = clamp(a * D * (wide ? 1.15 : 1.0), D * 0.9, D * 2.1);
  return { W, D };
}

/* Camera distance and aim point that frame the box [cx±w/2, 0..h, cz±d/2], centred in view. */
const tmpCam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500), corner = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3();
function frameBox(fit, aspect, az) {
  tmpCam.aspect = aspect;
  tmpCam.updateProjectionMatrix();
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(az) * Math.cos(ELEV));
  const aim = new THREE.Vector3(fit.cx, fit.h * 0.4, fit.cz);
  let ext = null;
  const measure = dist => {
    tmpCam.position.copy(aim).addScaledVector(dir, dist);
    tmpCam.lookAt(aim);
    tmpCam.updateMatrixWorld();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    const n = fit.pts ? fit.pts.length : 8;
    for (let i = 0; i < n; i++) {
      if (fit.pts) corner.fromArray(fit.pts[i]).project(tmpCam);
      else corner.set(fit.cx + (i & 1 ? 0.5 : -0.5) * fit.w, i & 2 ? fit.h : 0, fit.cz + (i & 4 ? 0.5 : -0.5) * fit.d).project(tmpCam);
      x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
    }
    ext = { x0, x1, y0, y1 };
    return (x1 - x0) / 2 <= 0.95 && (y1 - y0) / 2 <= 0.88;
  };
  let dist = 20;
  for (let pass = 0; pass < 3; pass++) {
    let lo = 1, hi = 300;
    for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; if (measure(mid)) hi = mid; else lo = mid; }
    dist = hi;
    measure(dist);
    const halfH = dist * Math.tan((FOV * Math.PI) / 360), halfW = halfH * aspect;
    up.set(0, 1, 0).applyQuaternion(tmpCam.quaternion);
    right.set(1, 0, 0).applyQuaternion(tmpCam.quaternion);
    aim.addScaledVector(up, ((ext.y0 + ext.y1) / 2) * halfH).addScaledVector(right, ((ext.x0 + ext.x1) / 2) * halfW);
  }
  return { dist, cx: aim.x, ty: aim.y, cz: aim.z };
}

/* What the camera should frame: the whole floor (simulations) or just the items (lessons). */
function bounds(items, W, D, mode, tight) {
  const world = { cx: 0, cz: 0, w: W, d: D, h: 2.2 };
  if (mode === 'world') return world;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = 0.6;
  const pts = tight ? [] : null, half = v => Math.round(v * 2) / 2;
  const add = (x, z, hw, hd, top) => {
    // Seen from a corner, the items themselves fill the view better than the box around them.
    if (pts) for (let i = 0; i < 8; i++) pts.push([half(x + (i & 1 ? hw : -hw)), i & 2 ? half(top) : 0, half(z + (i & 4 ? hd : -hd))]);
    x0 = Math.min(x0, x - hw); x1 = Math.max(x1, x + hw); z0 = Math.min(z0, z - hd); z1 = Math.max(z1, z + hd); y1 = Math.max(y1, top);
  };
  for (const it of items) {
    if (it.nofit) continue;
    if (it.t === 'block') add(it.p[0], it.p[2], it.s[0] / 2, it.s[2] / 2, (it.p[1] || 0) + it.s[1] + (it.device ? 1.1 : it.top != null ? 0.5 : 0));
    else if (it.t === 'ball') { const r = it.r || 0.4; add(it.p[0], it.p[2], r, r, (it.p[1] ?? r) + r + (it.top != null ? 0.5 : 0)); }
    else if (it.t === 'piece') add(it.p[0], it.p[2], it.size / 2, it.size / 2, it.size * 1.4);
    else if (it.t === 'tile') add(it.p[0], it.p[2], it.s[0] / 2, it.s[1] / 2, 0);
    else if (it.t === 'text') {
      const sz = it.size || 0.32, hw = String(it.text).length * sz * 0.3;
      const x = it.ax === 'left' ? it.p[0] + hw : it.ax === 'right' ? it.p[0] - hw : it.p[0];
      add(x, it.p[2], hw, it.flat ? sz * 0.6 : 0.1, (it.p[1] || 0) + sz);
    } else if (it.t === 'poly') it.pts.forEach(q => add(q[0], q[2], 0, 0, q[1]));
  }
  if (!isFinite(x0)) return world;
  const r = v => Math.round(v * 4) / 4;
  return { cx: r((x0 + x1) / 2), cz: r((z0 + z1) / 2), w: r(Math.max(5, x1 - x0 + 0.8)), d: r(Math.max(3.2, z1 - z0 + 0.8)), h: r(Math.min(7, y1)), pts, key: pts ? pts.join() : '' };
}

/*
  On first mount the camera flies in: it starts further out, higher and swung to one side,
  and eases into the fitted framing over INTRO seconds. The flight only starts once the
  stage is on screen, is skipped with reduced motion, and stops if the reader grabs the view.
*/
const INTRO = 1.2, INTRO_DIST = 0.6, INTRO_ELEV = 0.26, INTRO_AZ = 0.5;
const easeOut = t => 1 - Math.pow(1 - t, 3);

const tgt = new THREE.Vector3();
function CameraRig({ fit, az, sway, controls, resetKey, seen }) {
  const { camera, size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const goal = useMemo(() => frameBox(fit, aspect, az), [az, fit.key, fit.w, fit.d, fit.h, fit.cx, fit.cz, aspect]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = useRef(null), dir = useRef(new THREE.Vector3());
  const intro = useRef(MOTION.reduced ? null : { t: 0 }), hooked = useRef(null), extra = useRef(0);
  const setDir = (az, el = ELEV) => dir.current.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const place = () => {
    const c = cur.current, dist = c.dist * (1 + extra.current);
    tgt.set(c.cx, c.ty, c.cz);
    camera.position.copy(tgt).addScaledVector(dir.current, dist);
    camera.lookAt(tgt);
    const ctl = controls.current;
    if (ctl) { ctl.target.copy(tgt); ctl.update(); }
  };
  useLayoutEffect(() => {
    camera.fov = FOV; camera.near = 0.1; camera.far = 400; camera.updateProjectionMatrix();
    cur.current = { ...goal };
    if (resetKey) intro.current = null; // "Reset view" goes straight to the framing
    if (intro.current) { extra.current = INTRO_DIST; setDir(az + INTRO_AZ, ELEV + INTRO_ELEV); }
    else { extra.current = 0; setDir(az); }
    place();
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }, dt) => {
    const c = cur.current, k = 1 - Math.exp(-dt * 3.5);
    let moving = false;
    for (const key of ['dist', 'cx', 'cz', 'ty']) {
      const dd = goal[key] - c[key];
      if (Math.abs(dd) > 1e-3) { c[key] += dd * k; moving = true; }
    }
    const ctl = controls.current;
    if (ctl && hooked.current !== ctl) { // the reader taking hold of the view ends the fly-in
      hooked.current = ctl;
      ctl.addEventListener('start', () => { intro.current = null; });
    }
    const baseAz = az + (sway ? Math.sin(clock.elapsedTime * 0.18) * 0.2 : 0);
    const fly = intro.current;
    if (fly && MOTION.reduced) intro.current = null;
    else if (fly) {
      if (seen.current) fly.t += Math.min(dt, 0.25); // a slow device still lands within a few frames
      const e = easeOut(Math.min(1, fly.t / INTRO)), r = 1 - e;
      setDir(baseAz + INTRO_AZ * r, ELEV + INTRO_ELEV * r);
      extra.current = INTRO_DIST * r;
      place();
      if (e >= 1) intro.current = null;
      return;
    }
    if (extra.current > 1e-4) { extra.current *= Math.exp(-dt * 4); moving = true; } // fly-in cut short: ease the rest of the zoom
    if (sway) { setDir(baseAz); moving = true; }
    else if (ctl) {
      tgt.set(c.cx, c.ty, c.cz);
      if (ctl.target.distanceToSquared(tgt) > 1e-6) moving = true; // controls not aimed yet
      else dir.current.subVectors(camera.position, ctl.target).normalize();
    }
    if (moving) place();
  });
  return null;
}

/* The mat grows to hold the biggest scene so far and never shrinks, so it does not resize while a lesson plays. */
function Mat({ pal, fit }) {
  const big = useRef({ x: 0, z: 0 });
  const b = big.current;
  b.x = Math.max(b.x, Math.abs(fit.cx) + fit.w / 2);
  b.z = Math.max(b.z, Math.abs(fit.cz) + fit.d / 2);
  const w = Math.ceil(b.x * 2 + 1.7), d = Math.ceil(b.z * 2 + 1.7);
  const geo = useMemo(() => {
    const s = new THREE.Shape(), r = 0.35, x = w / 2, y = d / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
    s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
    return new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 8 });
  }, [w, d]);
  const tex = useMemo(() => { const t = drawMat(w, d, pal); t.repeat.set(1 / w, 1 / d); t.offset.set(0.5, 0.5); return t; }, [w, d, pal]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <>
      <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.163, 0]} receiveShadow castShadow>
        <meshStandardMaterial key={tex.uuid} attach="material-0" map={tex} roughness={0.95} />
        <meshStandardMaterial attach="material-1" color={pal.matEdge} roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.17, 0]} receiveShadow><planeGeometry args={[160, 160]} /><shadowMaterial opacity={0.28} /></mesh>
    </>
  );
}

const coarse = () => window.matchMedia && matchMedia('(pointer: coarse)').matches;

/*
  The 3D stage. `build(W, D)` returns { items, hud } in world units: the floor spans
  x in [-W/2, W/2] and z in [-D/2, D/2] (z grows toward the viewer).
  `live` re-runs build about 15 times a second (simulations); `packets(W, D)` is read every frame.
  Items marked `pick` call onPick(id) when tapped, and items marked `grab` can be dragged: see hold.jsx for onHold.
  An item's `tip` is the name tag shown beside the pointer while it is over that item.
*/
export default function Stage3D({ build, packets, live, onPick, onHold, sway, height = 380, label, wide = true, fitMode = 'items', depth = 9, az = 0.2, lens = true }) {
  const theme = useTheme();
  const pal = PALETTES[theme];
  const wrap = useRef();
  const [px, setPx] = useState({ w: 0, h: 0 });
  const [, setBeat] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [moved, setMoved] = useState(false);
  const turn = useRef(null); // where the camera was when the reader began to turn it
  const reg = useMemo(() => new Map(), []);
  const controls = useRef();
  const canRotate = useMemo(() => !coarse() && !sway, [sway]);
  const seen = useRef(false);
  const [hold] = useState(newHold);
  const [busy, setBusy] = useState(false);
  const tag = useRef(), held = useRef(null);
  hold.tip = text => { const el = tag.current; if (!el) return; el.textContent = text || ''; el.classList.toggle('on', !!text); };

  useLayoutEffect(() => {
    const el = wrap.current;
    const ro = new ResizeObserver(() => setPx({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setPx({ w: el.clientWidth, h: el.clientHeight });
    // The camera fly-in waits until the stage is actually on screen.
    let io = null;
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { seen.current = true; io.disconnect(); } }, { threshold: 0.25 });
      io.observe(el);
    } else seen.current = true;
    return () => { ro.disconnect(); if (io) io.disconnect(); };
  }, []);
  // The canvas library measures itself on window resize/scroll; make sure that happens once it mounts.
  const mounted = px.w > 0;
  useEffect(() => {
    if (!mounted) return;
    const ts = [0, 120, 600].map(ms => setTimeout(() => window.dispatchEvent(new Event('resize')), ms));
    return () => ts.forEach(clearTimeout);
  }, [mounted]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setBeat(b => b + 1), 66);
    return () => clearInterval(t);
  }, [live]);

  const { W, D } = worldSize(px.w || 800, px.h || height, wide, depth);
  let out = { items: [], hud: [] };
  if (px.w) {
    try { out = build(W, D) || out; } catch (e) { console.error(e); out = { items: [], hud: ['Scene error: ' + e.message] }; }
  }
  const free = bounds(out.items, W, D, fitMode, live);
  if (!busy) held.current = free;
  const fit = held.current; // the camera stays put while something is in hand, and reframes after it is let go
  const dims = useRef({ W, D });
  dims.current = { W, D };
  const onHand = useMemo(() => (onHold ? e => { const at = onHold(e); if (live) setBeat(b => b + 1); return at; } : null), [onHold, live]);
  const follow = e => {
    if (!tag.current || e.pointerType !== 'mouse') return;
    const r = wrap.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    tag.current.style.transform = `translate(${Math.min(x + 14, r.width - tag.current.offsetWidth - 8)}px, ${Math.max(6, y - 38)}px)`;
  };
  const getPackets = useMemo(() => (packets ? () => packets(dims.current.W, dims.current.D) : null), [packets]);

  return (
    <div className="stage3d">
      <div className="canvas-wrap" ref={wrap} style={{ '--h': height + 'px' }} onPointerMove={follow}>
        {px.w > 0 && (
          <div className="canvas-in" role="img" aria-label={label}><Canvas flat shadows dpr={[1, 2]} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: FOV, position: [0, 10, 12] }}
            onPointerMissed={() => {}} frameloop="always">
            <PalCtx.Provider value={pal}>
              <RegCtx.Provider value={reg}>
                <PickCtx.Provider value={onPick || null}>
                  <color attach="background" args={[pal.bench]} />
                  <CameraRig fit={fit} az={az} sway={sway && !reducedMotion()} controls={controls} resetKey={resetKey} seen={seen} />
                  <ambientLight intensity={1.05} />
                  <hemisphereLight args={['#fff8ee', '#9fd0bd', 0.75]} />
                  {/* A warm sun low on the left, so every model throws a longer, softer shadow across the mat. */}
                  <directionalLight position={[-11, 10, 5]} intensity={1.9} color="#fff1dc" castShadow
                    shadow-mapSize={[2048, 2048]} shadow-intensity={0.55} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-radius={5}
                    shadow-camera-left={-15} shadow-camera-right={15} shadow-camera-top={13} shadow-camera-bottom={-13} shadow-camera-far={44} />
                  <StudioEnv dark={theme === 'dark'} />
                  <Mat pal={pal} fit={fit} />
                  <Suspense fallback={null}>
                    <Holding hold={hold} onHold={onHand} dims={dims} controls={controls} onBusy={setBusy}><Items items={out.items} /></Holding>
                    {getPackets && <PacketLayer get={getPackets} />}
                  </Suspense>
                  {lens && <MiniatureLens fit={fit} {...(theme === 'dark' ? { vignette: 0.12, contrast: 1.02, sat: 1.14 } : {})} />}
                  {canRotate && (
                    <OrbitControls ref={controls} makeDefault enableZoom={false} enablePan={false} enableDamping dampingFactor={0.12}
                      minPolarAngle={0.25} maxPolarAngle={1.2} minAzimuthAngle={az - 0.95} maxAzimuthAngle={az + 0.95} rotateSpeed={0.55}
                      onStart={() => { const c = controls.current; turn.current = c && [c.getAzimuthalAngle(), c.getPolarAngle(), c.getDistance()]; }}
                      onEnd={() => { const c = controls.current, t = turn.current; if (c && t && (Math.abs(c.getAzimuthalAngle() - t[0]) + Math.abs(c.getPolarAngle() - t[1]) > 0.02 || Math.abs(c.getDistance() - t[2]) > 0.1)) setMoved(true); }} />
                  )}
                </PickCtx.Provider>
              </RegCtx.Provider>
            </PalCtx.Provider>
          </Canvas></div>
        )}
        <span className="stage-tip" ref={tag} aria-hidden="true" />
        {canRotate && moved && (
          <button type="button" className="view-reset" onClick={() => { setResetKey(k => k + 1); setMoved(false); }}>Reset view</button>
        )}
        {canRotate && !moved && <span className="drag-hint" aria-hidden="true">Drag to rotate</span>}
      </div>
      {out.hud && out.hud.length > 0 && (
        <div className="hud">{out.hud.map((h, i) => {
          const o = typeof h === 'string' ? { text: h } : h;
          return <span key={i} className={o.c ? 'hud-' + o.c : ''}>{o.text}</span>;
        })}</div>
      )}
    </div>
  );
}
