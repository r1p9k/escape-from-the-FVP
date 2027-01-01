// Тривимірна клавіатура з прозорими руками. Показує, якою клавішею і яким пальцем друкувати
// (десятипальцевий метод: домашній ряд Ф І В А — О Л Д Ж).
import * as THREE from 'three';
import { clamp, lerp, smooth } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ROWS = [['ЙЦУКЕНГШЩЗХЇҐ', 0], ['ФІВАПРОЛДЖЄ', .25], ['ЯЧСМИТЬБЮ', .75]];
// рука 0 — ліва, 1 — права; палець 0 вказівний, 1 середній, 2 підмізинний, 3 мізинець
const FINGERS = { 'ЙФЯ': [0, 3], 'ЦІЧ': [0, 2], 'УВС': [0, 1], 'КЕАПМИ': [0, 0], 'НГРОТЬ': [1, 0], 'ШЛБ': [1, 1], 'ЩДЮ': [1, 2], 'ЗХЇҐЖЄ': [1, 3] };
export const FINGER = {}; for (const [k, f] of Object.entries(FINGERS)) for (const c of k) FINGER[c] = f; FINGER[' '] = [1, 4];
export const FINGER_NAME = ['вказівний', 'середній', 'підмізинний', 'мізинець'];

/* ---------- рука ---------- */
// Координати правої руки збігаються з клавіатурою; ліва — її дзеркало.
const TOP = .36, FT = .25; // висота клавіш, радіус пучки
const FIN = [ // суглоб, довжини фаланг, напрям розведення, товщина, домашня клавіша
  { k: V(6.5, 1.42, 3.62), l: [1.5, .98, .72], a: -.17, r: [.40, .335, .30, .25], home: V(6.25, TOP + FT, 1.32) },
  { k: V(7.36, 1.56, 3.46), l: [1.62, 1.1, .76], a: -.02, r: [.41, .345, .31, .255], home: V(7.25, TOP + FT, 1.28) },
  { k: V(8.2, 1.46, 3.62), l: [1.52, 1.0, .74], a: .13, r: [.39, .325, .295, .245], home: V(8.25, TOP + FT, 1.32) },
  { k: V(8.95, 1.22, 4.0), l: [1.24, .8, .64], a: .32, r: [.345, .285, .255, .21], home: V(9.25, TOP + FT, 1.38) },
  { k: V(6.35, .98, 5.15), l: [.95, .85, .62], a: -.62, r: [.44, .37, .335, .27], home: V(5.55, TOP + .24, 3.1), thumb: true }];
FIN.forEach(f => { f.d = V(Math.sin(f.a), f.thumb ? -.04 : -.06, -Math.cos(f.a)).normalize(); f.up = f.thumb ? V(-.55, .84, 0).normalize() : V(0, 1, 0); f.tr = V(); });
const PALM = [[V(7.95, .92, 6.9), V(6.6, 1.3, 4.0), .62, .43], [V(7.95, .95, 6.9), V(7.4, 1.42, 3.85), .64, .44], [V(7.95, .92, 6.9), V(8.15, 1.32, 4.0), .62, .42], [V(8.05, .85, 6.9), V(8.85, 1.08, 4.35), .58, .38], [V(7.6, .8, 6.7), V(6.45, .95, 5.2), .56, .45], [V(8.0, .92, 6.8), V(8.5, .8, 11), .66, .8]];
const seg = (p, a, b, ra, rb) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, X = p[0] - a.x, Y = p[1] - a.y, Z = p[2] - a.z, t = clamp((X * dx + Y * dy + Z * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(X - dx * t, Y - dy * t, Z - dz * t) - lerp(ra, rb, t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

function handGeometry() {
  const joints = FIN.map(f => { const o = [f.k.clone()]; f.l.forEach(l => o.push(o.at(-1).clone().addScaledVector(f.d, l))); return o; });
  const fd = (p, i) => { let d = 9; for (let j = 0; j < 3; j++) d = Math.min(d, seg(p, joints[i][j], joints[i][j + 1], FIN[i].r[j], FIN[i].r[j + 1])); return d; };
  const pd = p => { let d = 9; for (const [a, b, ra, rb] of PALM) d = smin(d, seg(p, a, b, ra, rb), .5); return d; };
  const f = p => { const P = pd(p); let d = P; for (let i = 0; i < 5; i++) d = Math.min(d, smin(P, fd(p, i), i === 4 ? .5 : .32)); return d; };
  const h = .105, lo = [4.1, -.05, -.35], n = [64, 25, 100], N = n[0] * n[1] * n[2], F = new Float32Array(N), at = (i, j, k) => i + n[0] * (j + n[1] * k);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[at(i, j, k)] = f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  const id = new Int32Array(N).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const g = o => F[at(i + (o & 1), j + (o >> 1 & 1), k + (o >> 2 & 1))];
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const u = g(a), v = g(a | b); if (u < 0 !== v < 0) { const t = u / (u - v); c++; x += (a & 1) + (b === 1 ? t : 0); y += (a >> 1 & 1) + (b === 2 ? t : 0); z += (a >> 2 & 1) + (b === 4 ? t : 0); } }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h); }
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const nor = [], si = [], sw = [], hot = [], thumb = [], nail = [], e = .02, q = V(), t = V();
  for (let v = 0; v < pos.length / 3; v++) {
    const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], g = [0, 1, 2].map(a => { const u = [...p], w = [...p]; u[a] += e; w[a] -= e; return f(u) - f(w); }), l = Math.hypot(...g) || 1; nor.push(g[0] / l, g[1] / l, g[2] / l);
    let b = 0, bd = 9; for (let i = 0; i < 5; i++) { const d = fd(p, i); if (d < bd) { bd = d; b = i; } }
    const I = FIN[b], s = q.set(...p).sub(I.k).dot(I.d), w = .3, on = smooth(-.45, .35, s), a1 = smooth(I.l[0] - w, I.l[0] + w, s), a2 = smooth(I.l[0] + I.l[1] - w * .85, I.l[0] + I.l[1] + w * .85, s), B = 1 + b * 3;
    si.push(0, B, B + 1, B + 2); sw.push(1 - on, on * (1 - a1), on * a1 * (1 - a2), on * a1 * a2);
    const L = I.l[0] + I.l[1] + I.l[2], k = smooth(-.1, I.l[0] * 1.1, s); hot.push(...[0, 1, 2, 3].map(i => (i === b ? k : 0))); thumb.push(b === 4 ? k : 0);
    t.set(...p).sub(I.k).addScaledVector(I.d, -(L - .02)); const u = t.dot(I.up), along = t.dot(I.d), side = Math.sqrt(Math.max(0, t.lengthSq() - u * u - along * along)); nail.push(u > .05 ? 1 - Math.hypot(along / (I.r[3] * 1.15), side / (I.r[3] * .8)) : -1);
  }
  const G = new THREE.BufferGeometry(), a = (k, d, s) => G.setAttribute(k, new THREE.Float32BufferAttribute(d, s)); a('position', pos, 3); a('normal', nor, 3); a('skinWeight', sw, 4); a('aHot', hot, 4); a('aNail', nail, 1); a('aThumb', thumb, 1); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setIndex(idx); return G;
}

const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V();
const frame = (d, up, q) => { Z.copy(d).negate(); X.crossVectors(up, Z).normalize(); Y.crossVectors(Z, X); return q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };

class Hand {
  constructor(geo, mirror) {
    const g = this.g = new THREE.Group(); if (mirror) { g.scale.x = -1; g.position.x = 9.5; } this.mirror = mirror; this.off = V(); this.uHot = { value: new THREE.Vector4() }; this.uThumb = { value: 0 };
    this.bones = [new THREE.Bone()]; g.add(this.bones[0]);
    FIN.forEach(f => { const p = f.k.clone(); for (let j = 0; j < 3; j++) { const b = new THREE.Bone(); b.position.copy(p); frame(f.d, f.up, b.quaternion); g.add(b); this.bones.push(b); p.addScaledVector(f.d, f.l[j]); } });
    // кістки задано в просторі руки, тож зворотні матриці теж беремо в ньому
    const skel = new THREE.Skeleton(this.bones, this.bones.map(b => { b.updateMatrix(); return b.matrix.clone().invert(); }));
    const skin = mat => { const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; g.add(m); m.bind(skel, new THREE.Matrix4()); m.bindMode = 'detached'; return m; };
    const vs = `attribute vec4 aHot; attribute float aNail; uniform vec4 uHot; uniform float uThumb; attribute float aThumb; varying vec3 vN,vV; varying float vH,vNail; varying float vZ;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv=viewMatrix*vec4(transformed,1.); vN=normalize(mat3(viewMatrix)*objectNormal); vV=-mv.xyz; vH=dot(aHot,uHot)+aThumb*uThumb; vNail=aNail; vZ=position.z; gl_Position=projectionMatrix*mv; }`;
    const pre = skin(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }', uniforms: { uHot: this.uHot, uThumb: this.uThumb }, transparent: true, colorWrite: false, side: THREE.DoubleSide })); pre.renderOrder = 5; pre.castShadow = true;
    const m = skin(new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { uHot: this.uHot, uThumb: this.uThumb }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fragmentShader: `varying vec3 vN,vV; varying float vH,vNail,vZ;
      void main(){ vec3 n=normalize(vN),v=normalize(vV); if(dot(n,v)<0.) n=-n; float f=pow(1.-max(dot(n,v),0.),1.7), key=max(dot(n,normalize(vec3(-.35,.75,.55))),0.), sp=pow(max(dot(reflect(-normalize(vec3(-.35,.75,.55)),n),v),0.),60.);
        float hot=clamp(vH,0.,1.), nail=smoothstep(.0,.16,vNail);
        vec3 c=mix(vec3(.36,.56,.74),vec3(.72,.86,.96),key); c=mix(c,vec3(1.,.50,.14),hot*.9); c=mix(c,vec3(1.),nail*.55); c=mix(c,vec3(.97,.99,1.),smoothstep(.35,.95,f)*.8);
        float a=mix(.30,.92,f)+hot*.16+nail*.12+sp*.18; gl_FragColor=vec4(c+sp*.3,clamp(a,0.,.94)*smoothstep(8.6,6.2,vZ)); }` })); m.renderOrder = 6;
    this.tips = FIN.map(f => f.home.clone()); this.aim = null; this.hot = [0, 0, 0, 0]; this.dip = 0;
  }
  // target — точка клавіші у просторі клавіатури, bob — висота пальця над нею
  update(dt, finger, target, bob, calm) {
    const k = 1 - Math.exp(-(calm ? 60 : 13) * dt), t = V(); let want = V();
    if (target) { t.copy(target); if (this.mirror) t.x = 9.5 - t.x; const h = FIN[finger].home; want.set((t.x - h.x) * .62, 0, (t.z - h.z) * .6); want.y = Math.min(want.length() * .12, .35); }
    this.off.lerp(want, k); this.bones[0].position.copy(this.off);
    FIN.forEach((f, i) => {
      const goal = V(); if (target && i === finger) { goal.copy(t); goal.y = TOP + FT + bob; const d = Math.hypot(this.tips[i].x - t.x, this.tips[i].z - t.z); goal.y += Math.min(d * .7, .55); }
      else { goal.copy(f.home).addScaledVector(this.off, i === 4 ? .35 : .5); goal.y = f.home.y + Math.min(this.off.length() * .35, .4); }
      const T = this.tips[i]; T.x = lerp(T.x, goal.x, k); T.z = lerp(T.z, goal.z, k); T.y = lerp(T.y, goal.y, 1 - Math.exp(-24 * dt)); this.pose(f, i, T);
      if (i < 4) this.hot[i] = lerp(this.hot[i], target && i === finger ? 1 : 0, 1 - Math.exp(-10 * dt));
    });
    this.uHot.value.set(...this.hot); this.uThumb.value = lerp(this.uThumb.value, target && finger === 4 ? 1 : 0, 1 - Math.exp(-10 * dt));
  }
  pose(f, i, T) { // остання фаланга дивиться вниз на клавішу, дві перші знаходимо за теоремою косинусів
    const K = f.k.clone().add(this.off), flat = V(T.x - K.x, 0, T.z - K.z).normalize(), e = flat.clone().multiplyScalar(f.thumb ? .93 : .62).add(V(0, f.thumb ? -.36 : -.78, 0)).normalize();
    let far = K.distanceTo(T), all = f.l[0] + f.l[1] + f.l[2]; if (far > all * .8) e.lerp(T.clone().sub(K).normalize(), smooth(all * .8, all * .98, far)).normalize();
    const W = T.clone().addScaledVector(e, -f.l[2]), D = W.clone().sub(K), d = clamp(D.length(), .3, f.l[0] + f.l[1] - .01); D.normalize(); const c = clamp((f.l[0] ** 2 + d * d - f.l[1] ** 2) / (2 * f.l[0] * d), -1, 1), pole = f.up.clone().addScaledVector(D, -f.up.dot(D)).normalize();
    const E = K.clone().addScaledVector(D, f.l[0] * c).addScaledVector(pole, f.l[0] * Math.sqrt(1 - c * c)), W2 = K.clone().addScaledVector(D, d), P = [K, E, W2, W2.clone().addScaledVector(e, f.l[2])];
    for (let j = 0; j < 3; j++) { const b = this.bones[1 + i * 3 + j]; b.position.copy(P[j]); frame(P[j + 1].clone().sub(P[j]).normalize(), pole, b.quaternion); }
  }
}

/* ---------- клавіатура ---------- */
function cap(w, d) { const r = .15, s = new THREE.Shape(), x = w / 2 - .06, y = d / 2 - .06; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: true, bevelThickness: .06, bevelSize: .055, bevelSegments: 4, curveSegments: 6 }); g.rotateX(-Math.PI / 2); g.translate(0, .08, 0); return g; }

export class Keyboard {
  constructor(canvas, press) {
    this.canvas = canvas; this.hands = !matchMedia('(pointer: coarse)').matches || innerWidth > 900; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.shown = false; this.k = 0; this.t = 0; this.want = null;
    const r = this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0, 0);
    const s = this.scene = new THREE.Scene(), cam = this.cam = new THREE.PerspectiveCamera(22, 3, 1, 90), sun = new THREE.DirectionalLight('#fff2dc', 2.3); s.add(new THREE.HemisphereLight('#ffffff', '#a8895e', 1.55), sun, sun.target);
    sun.position.set(1.5, 11, 6.5); sun.target.position.set(6, 0, 2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 24 }); sun.shadow.radius = 5; sun.shadow.intensity = .42; sun.shadow.normalBias = .03;
    this.keys = {}; const pz = this.pz = this.hands ? 1 : 1.35, caps = {}, mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: .55 }), blank = mat('#d9bd8f');
    const add = (ch, x, row, w = 1) => { const key = new THREE.Group(), g = caps[w] ||= cap(w * .93, pz * .93), m = new THREE.Mesh(g, ch === ' ' ? mat('#d9bd8f') : ch ? mat('#fff0d2') : blank); m.castShadow = m.receiveShadow = true; key.position.set(x, 0, row * pz); key.add(m); s.add(key); const k = { g: key, m, ch, y: 0, dip: 0, hot: 0, bad: 0 }; m.userData.k = k; if (ch) { this.keys[ch] = k; k.base = new THREE.Color(ch === ' ' ? '#d9bd8f' : '#fff0d2'); k.label = this.label(ch); key.add(k.label); } return k; };
    ROWS.forEach(([row, x0], i) => [...row].forEach((c, j) => add(c, x0 + j, i))); add('', 11.62, 1, 1.75); add('', 10.0, 2, .5 + .5); add('', 11.5, 2, 2); add(' ', 5.2, 3, 6.2);
    const base = new THREE.Mesh(cap(13.7, pz * 4.35), mat('#5a3419')); base.scale.y = .6; base.position.set(6, -.24, 1.5 * pz); base.receiveShadow = true; s.add(base);
    for (const c of 'АО') { const b = new THREE.Mesh(new THREE.CapsuleGeometry(.022, .2, 4, 8), mat('#a37c49')); b.rotation.z = Math.PI / 2; b.position.set(0, TOP + .005, .36 * pz); this.keys[c].g.add(b); }
    if (this.hands) { const g = handGeometry(); this.H = [new Hand(g, true), new Hand(g, false)]; this.H.forEach(h => s.add(h.g)); }
    const ray = new THREE.Raycaster(), p = new THREE.Vector2();
    canvas.addEventListener('pointerdown', e => { const b = canvas.getBoundingClientRect(); p.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(p, cam); const hit = ray.intersectObjects(Object.values(this.keys).map(k => k.m))[0]; if (hit) { e.preventDefault(); press(hit.object.userData.k.ch); } });
    document.fonts?.load('700 80px Andika', 'АҐ').then(() => { for (const k of Object.values(this.keys)) this.paint(k.label.material.map, k.ch); }).catch(() => {});
    new ResizeObserver(() => this.fit()).observe(canvas); this.fit();
  }
  label(ch) { const c = document.createElement('canvas'); c.width = c.height = 128; const t = new THREE.CanvasTexture(c); t.anisotropy = 8; this.paint(t, ch); const m = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: '#2e180b', depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.set(this.hands ? -.06 : 0, TOP + .004, 0); m.renderOrder = 1; return m; }
  paint(t, ch) { const c = t.image, x = c.getContext('2d'); x.clearRect(0, 0, 128, 128); x.fillStyle = '#fff'; x.font = '700 88px Andika,"Trebuchet MS",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 64, 68); t.needsUpdate = true; }
  fit(pr = this.pr || Math.min(devicePixelRatio || 1, 2)) {
    this.pr = pr; const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; this.r.setPixelRatio(pr); this.r.setSize(w, h, false);
    const c = this.cam, tilt = this.hands ? .98 : 1.18, z = this.hands ? 2.05 : 1.5 * this.pz, half = Math.tan(c.fov * Math.PI / 360), need = this.hands ? 4.95 : 4.6 * this.pz; c.aspect = w / h;
    const d = Math.max(14.6 / 2 / (half * c.aspect), need / 2 / half) + 1; c.position.set(6, Math.sin(tilt) * d, z + Math.cos(tilt) * d); c.lookAt(6, 0, z); c.updateProjectionMatrix();
  }
  show(on) { this.shown = on; this.canvas.classList.toggle('on', on); if (!on) this.want = null; }
  target(ch) { this.want = ch || null; }
  hit(ch, ok) { const k = this.keys[ch]; if (k) { k.dip = 1; if (!ok) k.bad = 1; } if (ok) { this.push = 1; this.pushed = ch; } }
  update(dt) {
    if (!this.shown && this.k < .01) return; this.k = lerp(this.k, this.shown ? 1 : 0, 1 - Math.exp(-8 * dt)); this.t += dt; const beat = this.calm ? .5 : .5 + .5 * Math.sin(this.t * 4.2);
    // після натискання палець ще мить тримає клавішу, а тоді йде до наступної
    this.push = Math.max(0, (this.push || 0) - dt * 8.5); const press = this.push > 0 && this.pushed, ch = press ? this.pushed : this.want, a = FINGER[ch], target = ch === ' ' ? V(5.55, 0, 3.1 * this.pz) : a && this.keys[ch] ? V(this.keys[ch].g.position.x + .06, 0, this.keys[ch].g.position.z + .36) : null;
    if (this.H) this.H.forEach((h, i) => h.update(dt, a?.[1], a?.[0] === i ? target : null, press ? -.13 : .16 + (this.calm ? 0 : .16 * beat), this.calm));
    for (const k of Object.values(this.keys)) {
      k.dip = Math.max(0, k.dip - dt * 6); k.bad = Math.max(0, k.bad - dt * 2.5); k.hot = lerp(k.hot, k.ch === this.want ? 1 : 0, 1 - Math.exp(-18 * dt)); k.g.position.y = -.17 * Math.sin(Math.PI * Math.min(1, k.dip)) + (this.hands ? 0 : k.hot * .1);
      if (k.hot > .004 || k.bad > 0 || k.lit) { k.lit = k.hot > .004 || k.bad > 0; const c = k.m.material; c.color.copy(k.base).lerp(ORANGE, k.hot).lerp(RED, k.bad * .7); c.emissive.set('#e2601a').multiplyScalar(k.hot * (.18 + .3 * beat)); k.label.material.color.set('#2e180b').lerp(WHITE, k.hot); const top = k.hot > .3; k.label.material.depthTest = !top; k.label.renderOrder = top ? 10 : 1; /* літеру видно й крізь палець */ }
    }
  }
  draw() { if (this.shown || this.k > .01) this.r.render(this.scene, this.cam); }
}
const ORANGE = new THREE.Color('#ee6a1c'), RED = new THREE.Color('#c9472f'), WHITE = new THREE.Color('#fff');
