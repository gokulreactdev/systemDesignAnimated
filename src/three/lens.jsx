import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FOCUS } from './devices.jsx';
import { MOTION } from './palette.js';

/*
  The miniature lens: the stage photographed like a model on a table with a macro lens.
  Everything inside the lesson's own box (the models, their plates, the packets) stays in
  focus; the mat in front of it and behind it and the bench around it fall out of focus
  with distance, the shallow depth of field that makes a real scene read as a miniature.
  A light grade then adds a little saturation, contrast and warmth, a vignette and a fixed grain.

  It takes over drawing the canvas: the scene goes into a multisampled target with a depth
  texture, is blurred in two passes (across, then down) and is graded onto the screen.
*/

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/* One direction of a gaussian whose radius grows as a pixel's depth leaves the focus range. */
const BLUR_F = /* glsl */`
  #include <packing>
  uniform sampler2D tColor, tDepth;
  uniform vec2 uDir, uTexel;
  uniform float uNear, uFar, uFocusNear, uFocusFar, uFall, uBlur;
  varying vec2 vUv;
  float viewDepth(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
  float radius(vec2 uv) {
    float z = viewDepth(uv);
    float out_ = max(uFocusNear - z, z - uFocusFar);
    return uBlur * smoothstep(0.0, uFall, out_);
  }
  void main() {
    vec4 c = texture2D(tColor, vUv);
    float r = radius(vUv);
    if (r < 0.2) { gl_FragColor = c; return; }
    vec2 st = uDir * uTexel * r * 0.5;
    vec4 acc = c;
    float wsum = 1.0;
    for (int i = 1; i <= 6; i++) {
      float fi = float(i), w = exp(-0.5 * fi * fi / 4.0);
      vec2 a = vUv + st * fi, b = vUv - st * fi;
      // Only gather from pixels that are at least as blurred, so sharp models never bleed into the blur.
      float wa = w * step(r * 0.6, radius(a)), wb = w * step(r * 0.6, radius(b));
      acc += texture2D(tColor, a) * wa + texture2D(tColor, b) * wb;
      wsum += wa + wb;
    }
    gl_FragColor = acc / wsum;
  }
`;

/* Linear to sRGB, then the grade, so its numbers mean what they would in a photo editor. */
const GRADE_F = /* glsl */`
  uniform sampler2D tColor;
  uniform float uSat, uContrast, uWarm, uVignette, uGrain, uAspect, uSpotK, uSpotR;
  uniform vec2 uRes, uSpot;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
  void main() {
    vec3 c = toSRGB(clamp(texture2D(tColor, vUv).rgb, 0.0, 1.0));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSat);
    c = (c - 0.5) * uContrast + 0.5;
    // Isolate: while the reader looks inside one model, everything around it steps back.
    float away = smoothstep(uSpotR, uSpotR * 2.2, length((vUv - uSpot) * vec2(uAspect, 1.0))) * uSpotK;
    c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), away * 0.55) * (1.0 - away * 0.32);
    c += vec3(uWarm, uWarm * 0.35, -uWarm);
    vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
    c *= 1.0 - uVignette * smoothstep(0.35, 1.05, length(q) * 1.25);
    c += (hash(floor(vUv * uRes)) - 0.5) * uGrain;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }
`;

const corner = new THREE.Vector3(), spotScale = new THREE.Vector3();

/*
  `fit` is the box the camera frames ({cx, cz, w, d, h}); its depth range is the focus range.
  `blur` is the strongest blur in CSS pixels, reached `fall` world units outside that range.
*/
export function MiniatureLens({ fit, blur = 7, fall = 2.2, sat = 1.1, contrast = 1.05, warm = 0.012, vignette = 0.22, grain = 0.018 }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const res = useMemo(() => {
    const scene0 = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    const a = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const b = a.clone();
    const blurMat = dir => new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, tDepth: { value: scene0.depthTexture }, uDir: { value: new THREE.Vector2(...dir) }, uTexel: { value: new THREE.Vector2() },
        uNear: { value: 0.1 }, uFar: { value: 400 }, uFocusNear: { value: 0 }, uFocusFar: { value: 1e4 }, uFall: { value: fall }, uBlur: { value: blur } },
      vertexShader: VERT, fragmentShader: BLUR_F, depthTest: false, depthWrite: false
    });
    const h = blurMat([1, 0]), v = blurMat([0, 1]);
    h.uniforms.tColor.value = scene0.texture;
    v.uniforms.tColor.value = a.texture;
    const grade = new THREE.ShaderMaterial({
      uniforms: { tColor: { value: b.texture }, uSat: { value: sat }, uContrast: { value: contrast }, uWarm: { value: warm }, uVignette: { value: vignette }, uGrain: { value: grain }, uAspect: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) }, uSpot: { value: new THREE.Vector2(0.5, 0.5) }, uSpotR: { value: 0.2 }, uSpotK: { value: 0 } },
      vertexShader: VERT, fragmentShader: GRADE_F, depthTest: false, depthWrite: false
    });
    return { scene0, a, b, h, v, grade, quad: new FullScreenQuad(null) };
  }, [gl]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => {
    const { scene0, a, b, h, v, grade, quad } = res;
    scene0.depthTexture.dispose(); [scene0, a, b, h, v, grade, quad].forEach(x => x.dispose());
  }, [res]);

  const dpr = viewport.dpr;
  useEffect(() => {
    const W = Math.max(1, Math.round(size.width * dpr)), H = Math.max(1, Math.round(size.height * dpr));
    [res.scene0, res.a, res.b].forEach(t => t.setSize(W, H));
    for (const m of [res.h, res.v]) { m.uniforms.uTexel.value.set(1 / W, 1 / H); m.uniforms.uBlur.value = blur * dpr; m.uniforms.uFall.value = fall; }
    const g = res.grade.uniforms;
    g.uSat.value = sat; g.uContrast.value = contrast; g.uWarm.value = warm; g.uVignette.value = vignette; g.uGrain.value = grain;
    g.uAspect.value = size.width / Math.max(1, size.height);
    g.uRes.value.set(W, H);
  }, [res, size.width, size.height, dpr, blur, fall, sat, contrast, warm, vignette, grain]);

  useFrame((_, dt) => {
    // The focus range is the depth of the lesson's box as the camera sees it right now (it may be orbiting).
    let zn = Infinity, zf = 0;
    camera.updateMatrixWorld();
    for (let i = 0; i < 8; i++) {
      corner.set(fit.cx + (i & 1 ? 0.5 : -0.5) * fit.w, i & 2 ? fit.h : 0, fit.cz + (i & 4 ? 0.5 : -0.5) * fit.d).applyMatrix4(camera.matrixWorldInverse);
      zn = Math.min(zn, -corner.z); zf = Math.max(zf, -corner.z);
    }
    for (const m of [res.h, res.v]) {
      const u = m.uniforms;
      u.uNear.value = camera.near; u.uFar.value = camera.far; u.uFocusNear.value = zn - 0.3; u.uFocusFar.value = zf + 0.3;
    }
    // Spotlight the model being looked inside, if it stands on this stage.
    const f = FOCUS.obj, g = res.grade.uniforms;
    let root = f;
    while (root && root.parent) root = root.parent;
    const want = f && root === scene ? 1 : 0;
    if (want) {
      // The model is about one unit across at its own scale; size the light to fit it and its callouts.
      const size = spotScale.setFromMatrixScale(f.matrixWorld).x;
      f.getWorldPosition(corner); corner.y += 0.5 * size;
      const dist = camera.position.distanceTo(corner);
      corner.project(camera);
      g.uSpot.value.set(corner.x * 0.5 + 0.5, corner.y * 0.5 + 0.5);
      g.uSpotR.value = Math.min(0.35, (1.1 * size) / (2 * dist * Math.tan((camera.fov * Math.PI) / 360)));
    }
    g.uSpotK.value += (want - g.uSpotK.value) * (MOTION.reduced ? 1 : 1 - Math.exp(-dt * (want ? 6 : 9)));
    const { quad } = res;
    gl.setRenderTarget(res.scene0); gl.clear(); gl.render(scene, camera);
    gl.setRenderTarget(res.a); quad.material = res.h; quad.render(gl);
    gl.setRenderTarget(res.b); quad.material = res.v; quad.render(gl);
    gl.setRenderTarget(null); quad.material = res.grade; quad.render(gl);
  }, 1);
  return null;
}
