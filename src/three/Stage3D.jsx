import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Grid, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { Items, PacketLayer, PalCtx, PickCtx, RegCtx } from './items.jsx';
import { MOTION, PALETTES, reducedMotion, useTheme } from './palette.js';
import { FloorFx, Motes, StudioEnv } from './fx.jsx';

const FOV = 35, ELEV = 0.95; // camera elevation above the floor, radians (about 54°)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* World extents for a canvas of the given pixel size: the floor area lesson scenes lay out on. */
export function worldSize(w, h, wide, D = 9) {
  const a = w / Math.max(1, h);
  const W = clamp(a * D * (wide ? 1.15 : 1.0), D * 0.9, D * 2.1);
  return { W, D };
}

/* Camera distance and aim point that frame the box [cx±w/2, 0..h, cz±d/2], centred in view. */
const tmpCam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500), corner = new THREE.Vector3(), up = new THREE.Vector3(), right = new THREE.Vector3();
function frameBox(fit, aspect) {
  tmpCam.aspect = aspect;
  tmpCam.updateProjectionMatrix();
  const dir = new THREE.Vector3(0, Math.sin(ELEV), Math.cos(ELEV));
  const aim = new THREE.Vector3(fit.cx, fit.h * 0.4, fit.cz);
  let ext = null;
  const measure = dist => {
    tmpCam.position.copy(aim).addScaledVector(dir, dist);
    tmpCam.lookAt(aim);
    tmpCam.updateMatrixWorld();
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < 8; i++) {
      corner.set(fit.cx + (i & 1 ? 0.5 : -0.5) * fit.w, i & 2 ? fit.h : 0, fit.cz + (i & 4 ? 0.5 : -0.5) * fit.d).project(tmpCam);
      x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
    }
    ext = { x0, x1, y0, y1 };
    return (x1 - x0) / 2 <= 0.92 && (y1 - y0) / 2 <= 0.86;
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
function bounds(items, W, D, mode) {
  const world = { cx: 0, cz: 0, w: W, d: D, h: 2.2 };
  if (mode === 'world') return world;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = 0.6;
  const add = (x, z, hw, hd, top) => {
    x0 = Math.min(x0, x - hw); x1 = Math.max(x1, x + hw); z0 = Math.min(z0, z - hd); z1 = Math.max(z1, z + hd); y1 = Math.max(y1, top);
  };
  for (const it of items) {
    if (it.nofit) continue;
    if (it.t === 'block') add(it.p[0], it.p[2], it.s[0] / 2, it.s[2] / 2, (it.p[1] || 0) + it.s[1] + (it.top != null ? 0.5 : 0));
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
  return { cx: r((x0 + x1) / 2), cz: r((z0 + z1) / 2), w: r(Math.max(5, x1 - x0 + 0.8)), d: r(Math.max(3.2, z1 - z0 + 0.8)), h: r(Math.min(7, y1)) };
}

/*
  On first mount the camera flies in: it starts further out, higher and swung to one side,
  and eases into the fitted framing over INTRO seconds. The flight only starts once the
  stage is on screen, is skipped with reduced motion, and stops if the reader grabs the view.
*/
const INTRO = 1.2, INTRO_DIST = 0.6, INTRO_ELEV = 0.26, INTRO_AZ = 0.5;
const easeOut = t => 1 - Math.pow(1 - t, 3);

const tgt = new THREE.Vector3();
function CameraRig({ fit, sway, controls, resetKey, seen }) {
  const { camera, size, scene } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const goal = useMemo(() => frameBox(fit, aspect), [fit.w, fit.d, fit.h, fit.cx, fit.cz, aspect]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = useRef(null), dir = useRef(new THREE.Vector3());
  const intro = useRef(MOTION.reduced ? null : { t: 0 }), hooked = useRef(null), extra = useRef(0);
  const setDir = (az, el = ELEV) => dir.current.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const place = () => {
    const c = cur.current, dist = c.dist * (1 + extra.current);
    tgt.set(c.cx, c.ty, c.cz);
    camera.position.copy(tgt).addScaledVector(dir.current, dist);
    camera.lookAt(tgt);
    if (scene.fog) { scene.fog.near = dist * 1.25; scene.fog.far = dist * 3.2; }
    const ctl = controls.current;
    if (ctl) { ctl.target.copy(tgt); ctl.update(); }
  };
  useLayoutEffect(() => {
    camera.fov = FOV; camera.near = 0.1; camera.far = 400; camera.updateProjectionMatrix();
    cur.current = { ...goal };
    if (resetKey) intro.current = null; // "Reset view" goes straight to the framing
    if (intro.current) { extra.current = INTRO_DIST; setDir(INTRO_AZ, ELEV + INTRO_ELEV); }
    else { extra.current = 0; setDir(0); }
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
    const baseAz = sway ? Math.sin(clock.elapsedTime * 0.18) * 0.32 : 0;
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

function Ground({ pal, dark, fit, motion }) {
  return (
    <>
      <FloorFx dark={dark} cx={fit.cx} cz={fit.cz} radius={Math.max(fit.w, fit.d) * 0.7 + 2.5} />
      {motion && <Motes dark={dark} cx={fit.cx} cz={fit.cz} w={fit.w} d={fit.d} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color={pal.floor} roughness={1} />
      </mesh>
      <Grid position={[0, 0.001, 0]} args={[60, 60]} cellSize={0.5} sectionSize={2.5} cellThickness={0.6} sectionThickness={1}
        cellColor={pal.grid} sectionColor={pal.gridStrong} fadeDistance={34} fadeStrength={1.6} infiniteGrid followCamera={false} />
    </>
  );
}

const coarse = () => window.matchMedia && matchMedia('(pointer: coarse)').matches;

/*
  The 3D stage. `build(W, D)` returns { items, hud } in world units: the floor spans
  x in [-W/2, W/2] and z in [-D/2, D/2] (z grows toward the viewer).
  `live` re-runs build about 15 times a second (simulations); `packets(W, D)` is read every frame.
*/
export default function Stage3D({ build, packets, live, onPick, sway, height = 380, label, wide = true, fitMode = 'items', depth = 9 }) {
  const theme = useTheme();
  const pal = PALETTES[theme];
  const wrap = useRef();
  const [px, setPx] = useState({ w: 0, h: 0 });
  const [, setBeat] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [moved, setMoved] = useState(false);
  const reg = useMemo(() => new Map(), []);
  const controls = useRef();
  const canRotate = useMemo(() => !coarse() && !sway, [sway]);
  const seen = useRef(false);
  const [motion, setMotion] = useState(() => !MOTION.reduced);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)'), f = () => setMotion(!mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);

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
  const fit = bounds(out.items, W, D, fitMode);
  const dims = useRef({ W, D });
  dims.current = { W, D };
  const getPackets = useMemo(() => (packets ? () => packets(dims.current.W, dims.current.D) : null), [packets]);

  return (
    <div className="stage3d">
      <div className="canvas-wrap" ref={wrap} style={{ "--h": height + "px" }} aria-label={label} role="img">
        {px.w > 0 && (
          <Canvas shadows dpr={[1, 2]} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: FOV, position: [0, 10, 12] }}
            onPointerMissed={() => {}} frameloop="always">
            <PalCtx.Provider value={pal}>
              <RegCtx.Provider value={reg}>
                <PickCtx.Provider value={onPick || null}>
                  <color attach="background" args={[pal.bg]} />
                  <CameraRig fit={fit} sway={sway && !reducedMotion()} controls={controls} resetKey={resetKey} seen={seen} />
                  <fog attach="fog" args={[pal.fog, 30, 80]} />
                  <ambientLight intensity={theme === 'dark' ? 0.55 : 0.9} />
                  <hemisphereLight args={[theme === 'dark' ? '#b8d6e6' : '#ffffff', pal.floor, theme === 'dark' ? 0.55 : 0.6]} />
                  <directionalLight position={[5, 13, 8]} intensity={theme === 'dark' ? 1.5 : 1.7} castShadow
                    shadow-mapSize={[2048, 2048]} shadow-intensity={0.6} shadow-bias={-0.0004} shadow-normalBias={0.02}
                    shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-camera-far={40} />
                  <directionalLight position={[-6, 5, -4]} intensity={0.35} />
                  <StudioEnv dark={theme === 'dark'} />
                  <Ground pal={pal} dark={theme === 'dark'} fit={fit} motion={motion} />
                  <Suspense fallback={null}>
                    <Items items={out.items} />
                    {getPackets && <PacketLayer get={getPackets} />}
                  </Suspense>
                  {canRotate && (
                    <OrbitControls ref={controls} makeDefault enableZoom={false} enablePan={false} enableDamping dampingFactor={0.12}
                      minPolarAngle={0.25} maxPolarAngle={1.2} minAzimuthAngle={-0.95} maxAzimuthAngle={0.95} rotateSpeed={0.55}
                      onStart={() => setMoved(true)} />
                  )}
                  <EffectComposer multisampling={4} enableNormalPass={false}>
                    <Bloom intensity={theme === 'dark' ? 0.9 : 0.45} luminanceThreshold={0.92} luminanceSmoothing={0.2} mipmapBlur />
                  </EffectComposer>
                </PickCtx.Provider>
              </RegCtx.Provider>
            </PalCtx.Provider>
          </Canvas>
        )}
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
