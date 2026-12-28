// Білка. Форма: набір м'яких об'ємів зливається (SDF) в один меш і чіпляється до кісток.
// Хутро: десятки оболонок поверх меша. Рух: IK для лап, пружинний ланцюг для хвоста.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, uTime } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const PEL = 0, SPI = 1, CHE = 2, HEAD = 3, EAR = 4, FORE = 6, HIND = 12, TAIL = 18, NT = 9;
const SEG = .125;
const bind = []; // опорні точки кісток
bind[PEL] = V(-.27, .29, 0); bind[SPI] = V(-.08, .32, 0); bind[CHE] = V(.12, .31, 0); bind[HEAD] = V(.30, .46, 0);
const J = { // суглоби
  ear: s => [V(.375, .665, s * .092), V(.345, .815, s * .135)],
  fore: s => [V(.15, .27, s * .095), V(.075, .138, s * .138), V(.17, .045, s * .11), V(.24, .024, s * .11)],
  hind: s => [V(-.27, .27, s * .11), V(-.13, .175, s * .16), V(-.33, .075, s * .15), V(-.13, .026, s * .15)],
};
const SIDE = [-1, 1];
SIDE.forEach((s, k) => { bind[EAR + k] = J.ear(s)[0]; for (let i = 0; i < 3; i++) { bind[FORE + k * 3 + i] = J.fore(s)[i]; bind[HIND + k * 3 + i] = J.hind(s)[i]; } });
for (let i = 0; i < NT; i++) bind[TAIL + i] = V(-.42 - SEG * i, .33, 0);

/* ---------- форма ---------- */
function prims() {
  const P = [], cap = (b, A, B, ra, rb) => P.push({ b, A, B, ra, rb, d: V().subVectors(B, A), l2: A.distanceToSquared(B) }), ell = (b, c, r) => P.push({ b, c, r });
  ell(PEL, V(-.27, .29, 0), V(.21, .185, .16)); ell(SPI, V(-.08, .32, 0), V(.2, .16, .14)); ell(CHE, V(.12, .315, 0), V(.165, .15, .125));
  cap(CHE, V(.16, .37, 0), V(.25, .44, 0), .115, .11); cap(HEAD, V(.29, .46, 0), V(.38, .53, 0), .108, .118);
  ell(HEAD, V(.425, .56, 0), V(.182, .168, .168)); cap(HEAD, V(.50, .515, 0), V(.602, .492, 0), .088, .052);
  SIDE.forEach((s, k) => {
    ell(HEAD, V(.475, .498, s * .082), V(.088, .074, .072)); ell(HEAD, V(.598, .478, s * .022), V(.036, .032, .032));
    cap(EAR + k, ...J.ear(s), .052, .014);
    const f = J.fore(s), h = J.hind(s), a = FORE + k * 3, b = HIND + k * 3;
    cap(a, f[0], f[1], .062, .042); cap(a + 1, f[1], f[2], .038, .026); cap(a + 2, f[2], f[3], .028, .025);
    cap(b, h[0], h[1], .125, .072); cap(b + 1, h[1], h[2], .056, .032); cap(b + 2, h[2], h[3], .032, .028);
  });
  const tr = [.045, .06, .078, .09, .096, .096, .09, .078, .055, .02];
  for (let i = 0; i < NT; i++) cap(TAIL + i, bind[TAIL + i], V(-.42 - SEG * (i + 1), .33, 0), tr[i], tr[i + 1]);
  return P;
}
function dist(q, x, y, z) {
  if (q.c) { const X = x - q.c.x, Y = y - q.c.y, Z = z - q.c.z, r = q.r, k0 = Math.hypot(X / r.x, Y / r.y, Z / r.z), k1 = Math.hypot(X / (r.x * r.x), Y / (r.y * r.y), Z / (r.z * r.z)); return k1 < 1e-6 ? -r.z : k0 * (k0 - 1) / k1; }
  const X = x - q.A.x, Y = y - q.A.y, Z = z - q.A.z, t = clamp((X * q.d.x + Y * q.d.y + Z * q.d.z) / q.l2);
  return Math.hypot(X - q.d.x * t, Y - q.d.y * t, Z - q.d.z * t) - lerp(q.ra, q.rb, t);
}
const LEN = []; LEN[PEL] = .05; LEN[SPI] = .046; LEN[CHE] = .044; LEN[HEAD] = .024; LEN[4] = LEN[5] = .022;
for (const b of [FORE, HIND]) for (const k of [0, 3]) { LEN[b + k] = b === HIND ? .042 : .026; LEN[b + k + 1] = .013; LEN[b + k + 2] = .007; }
for (let i = 0; i < NT; i++) LEN[TAIL + i] = [.07, .11, .135, .15, .155, .155, .15, .14, .13][i];
const EYE = [V(.525, .588, -.125), V(.525, .588, .125)];

function buildGeometry() {
  const P = prims(), K = .042, h = .0165, lo = [-1.63, -.03, -.33], n = [142, 54, 41], N = n[0] * n[1] * n[2];
  const f = (x, y, z) => { let d = 9; for (const q of P) { const e = dist(q, x, y, z); if (e > d + K) continue; const k = Math.max(K - Math.abs(d - e), 0) / K; d = Math.min(d, e) - k * k * K * .25; } return d; };
  const F = new Float32Array(N), at = (i, j, k) => i + n[0] * (j + n[1] * k);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  // surface nets
  const id = new Int32Array(N).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const g = o => F[at(i + (o & 1), j + (o >> 1 & 1), k + (o >> 2 & 1))];
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const u = g(a), v = g(a | b); if (u < 0 !== v < 0) { const t = u / (u - v); c++; x += (a & 1) + (b === 1 ? t : 0); y += (a >> 1 & 1) + (b === 2 ? t : 0); z += (a >> 2 & 1) + (b === 4 ? t : 0); } }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h); }
  }
  const quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const vn = pos.length / 3, nor = [], col = [], si = [], sw = [], len = [], c = new THREE.Color();
  const rust = new THREE.Color('#d2591f'), dark = new THREE.Color('#8f3512'), cream = new THREE.Color('#fff4e2'), glow = new THREE.Color('#f08a35'), paw = new THREE.Color('#6e2b12'), blush = new THREE.Color('#f2946a'), inner = new THREE.Color('#e9a184'), e = .006;
  for (let v = 0; v < vn; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], g = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); nor.push(g.x, g.y, g.z);
    const best = new Map(); for (const q of P) { const d = Math.max(dist(q, x, y, z), 0); if (d < (best.get(q.b) ?? 9)) best.set(q.b, d); }
    // тулуб — одна група з м'яким переходом між кістками вздовж спини; кінцівки не тягнуть його за собою
    const key = d => Math.pow(d + .02, -3.2), trunk = [...best].filter(([b]) => b <= CHE).map(([b, d]) => [b, Math.pow(d + .06, -2.6)]), td = Math.min(...trunk.map(([b]) => best.get(b))), tk = key(td) * 1.6, ts = trunk.reduce((a, q) => a + q[1], 0);
    const w = [...trunk.map(([b, k]) => [b, k / ts * tk]), ...[...best].filter(([b]) => b > CHE).map(([b, d]) => [b, key(d) * (b >= FORE && b < TAIL && b % 3 ? smooth(.008, .035, td) + 1e-4 : 1)])].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, b) => a + b[1], 0); let L = 0;
    for (const [b, k] of w) { si.push(b); sw.push(k / sum); L += LEN[b] * k / sum; }
    const B = w[0][0];
    c.copy(rust).lerp(dark, smooth(.35, .95, g.y) * .55);
    const inside = B >= FORE && B < TAIL ? smooth(.1, .6, -g.z * Math.sign(z)) : 1;
    if (B <= CHE || (B >= FORE && B < TAIL && B % 3 === 0)) c.lerp(cream, Math.max(smooth(-.30, -.52, g.y) * inside, B === CHE ? smooth(.30, .55, g.x) * smooth(.47, .40, y) : 0));
    if (B === HEAD) {
      const ed = Math.min(...EYE.map(q => Math.hypot(x - q.x, y - q.y, z - q.z)));
      c.lerp(cream, Math.max(smooth(.522, .492, y + Math.abs(z) * .12) * smooth(.36, .42, x), smooth(-.2, -.5, g.y))); // щічки й підборіддя
      c.lerp(dark, .35 * smooth(.05, .0, Math.abs(z)) * smooth(.60, .68, y)); // темніша смужка на маківці
      c.lerp(blush, .5 * smooth(.075, .02, Math.hypot(x - .492, y - .512, Math.abs(z) - .15))); c.lerp(cream, smooth(.082, .066, ed) * .85);
      L = Math.max(.0075, L * (smooth(.63, .48, x) * .8 + .2)); L = Math.min(L, lerp(.006, .03, smooth(.052, .11, ed)));
    }
    if (B === 4 || B === 5) { const t = smooth(.70, .82, y), front = smooth(.1, .6, g.x); L = lerp(.016, .105, t * t) * (1 - front * .6 * (1 - t)); c.lerp(dark, .25 + t * .6); c.lerp(inner, front * (1 - t) * .85); }
    if (B >= TAIL) { c.copy(dark).lerp(glow, .22 + .62 * (B - TAIL) / NT + Math.abs(g.z) * .16); if (B > TAIL + 6) c.lerp(cream, .11 * (B - TAIL - 6)); }
    if (B >= FORE && B < TAIL && B % 3) c.lerp(paw, B % 3 === 2 ? .85 : .4 * smooth(.16, .06, y));
    col.push(c.r, c.g, c.b); len.push(L);
  }
  const G = new THREE.BufferGeometry(), a = (k, d, s) => G.setAttribute(k, new THREE.Float32BufferAttribute(d, s));
  a('position', pos, 3); a('normal', nor, 3); a('color', col, 3); a('skinWeight', sw, 4); a('aLen', len, 1); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setIndex(idx); return G;
}

/* ---------- скелет ---------- */
const tmpM = new THREE.Matrix4(), bx = V(), by = V(), bz = V();
function basisQ(dir, side, out) { bx.copy(dir).normalize(); bz.copy(side).addScaledVector(bx, -side.dot(bx)).normalize(); by.crossVectors(bz, bx); return out.setFromRotationMatrix(tmpM.makeBasis(bx, by, bz)); }

export class Squirrel {
  constructor(scene, quality) {
    const geo = buildGeometry(), root = this.root = new THREE.Group(); scene.add(root);
    this.bones = bind.map(p => { const b = new THREE.Bone(); b.position.copy(p); root.add(b); return b; });
    const skel = new THREE.Skeleton(this.bones, bind.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    const base = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }));
    base.material.color.setScalar(.8); base.castShadow = base.receiveShadow = true;
    const fg = this.furGeo = new THREE.InstancedBufferGeometry(); fg.index = geo.index; for (const k in geo.attributes) fg.setAttribute(k, geo.attributes[k]);
    this.uShells = { value: 1 }; this.uWind = { value: V() }; this.setShells(quality);
    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, alphaToCoverage: true });
    fm.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uShells: this.uShells, uTime, uWind: this.uWind });
      sh.vertexShader = 'attribute float aLen; uniform float uShells,uTime; uniform vec3 uWind; varying vec3 vO; varying float vH,vLen;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        vH=(float(gl_InstanceID)+1.)/uShells; vO=position; vLen=aLen;
        vec3 transformed=position; { float tail=smoothstep(-.40,-.6,position.x);
          vec3 comb=mix(vec3(-.95,-.12,0.),vec3(-.85,.0,0.),tail); if(position.y>.6) comb=vec3(-.25,1.,0.);
          comb+=.10*vec3(sin(uTime*3.+position.x*14.),sin(uTime*2.3+position.x*9.+position.z*11.),sin(uTime*2.7+position.x*12.))*(.4+tail)+uWind*tail;
          transformed+=normalize(normal+comb*vH*.95)*vH*aLen; }`);
      sh.fragmentShader = `varying vec3 vO; varying float vH,vLen;
        float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
        float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
        ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          if(vLen<.003) discard;
          float tl=smoothstep(.06,.13,vLen); float fr=mix(215.,150.,tl);
          float strand=vn3(vO*fr)*.74+vn3(vO*fr*.37+7.)*.26; float cut=vH*.62+.12; float w=fwidth(strand)*.9+.02;
          float al=smoothstep(cut-w,cut+w,strand); if(al<.08) discard; diffuseColor.a=al;
          float lock=vn3(vO*vec3(13.,21.,21.))*.6+vn3(vO*fr*.5)*.4; diffuseColor.rgb*=mix(.46,1.22,pow(vH,.75))*(.80+.40*lock);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.15+vec3(.10,.045,.01),tl*vH*vH);`)
        .replace('#include <opaque_fragment>', `
          { vec3 vd=normalize(vViewPosition); float rim=pow(1.-clamp(dot(normal,vd),0.,1.),2.6)*vH; outgoingLight+=diffuseColor.rgb*vec3(1.5,1.05,.6)*rim*1.1; }
          #include <opaque_fragment>`);
    };
    const fur = new THREE.SkinnedMesh(fg, fm); fur.receiveShadow = true;
    for (const m of [base, fur]) { m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; root.add(m); }
    this.face();
    this.tail = Array.from({ length: NT + 1 }, (_, i) => ({ p: V(-.42 - SEG * i, .33, 0), v: V() }));
    this.S = { phase: 0, sit: 1, air: 0, bob: 0, bobV: 0, ear: 0, earV: 0, yaw: 0, hp: 0, ty: 0, tp: 0, look: 0, blink: 2, shake: 0, flip: 0, tilt: 0, pr: V(), started: false, flick: 1.5, t: 0 };
    this.feet = Array.from({ length: 4 }, () => ({ down: false, px: null, r0: 0, step: 1, from: 0 })); this.act = { k: 'look', t: 0, T: 2, w: 0 };
  }
  setShells(n) { this.uShells.value = n; this.furGeo.instanceCount = n; }
  face() {
    const h = this.bones[HEAD], add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z).sub(bind[HEAD]); h.add(m); return m; };
    const black = new THREE.MeshStandardMaterial({ color: '#0b0504', roughness: .06 }), white = new THREE.MeshBasicMaterial({ color: '#ffffff' }), brown = new THREE.MeshStandardMaterial({ color: '#3a1608', roughness: .15 });
    const lidMat = new THREE.MeshStandardMaterial({ color: '#c2511c', roughness: .85, side: THREE.DoubleSide }), toe = new THREE.MeshStandardMaterial({ color: '#4d1f0e', roughness: .75 }), ball = new THREE.SphereGeometry(1, 18, 14);
    this.lids = []; this.eyes = EYE.map((e, k) => { const g = new THREE.Group(), s = SIDE[k]; g.position.copy(e).sub(bind[HEAD]); g.rotation.y = -s * .88; g.scale.setScalar(1.12);
      const b = new THREE.Mesh(new THREE.SphereGeometry(.05, 32, 24), black); b.scale.set(.74, 1.04, .96); const iris = new THREE.Mesh(new THREE.SphereGeometry(.0475, 28, 20), brown); iris.scale.set(.76, .96, .9); iris.position.set(.003, -.007, 0);
      const hl = new THREE.Mesh(ball, white); hl.scale.setScalar(.0118); hl.position.set(.0305, .021, -s * .012); const h2 = new THREE.Mesh(ball, white); h2.scale.setScalar(.0055); h2.position.set(.0325, -.017, s * .013);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(.0535, 28, 12, 0, Math.PI * 2, 0, Math.PI * .5), lidMat); lid.scale.set(.80, 1.05, 1.0); const lg = new THREE.Group(); lg.add(lid); this.lids.push(lid); g.add(b, iris, hl, h2, lg); h.add(g); return g; });
    const nose = add(ball, new THREE.MeshStandardMaterial({ color: '#5a2320', roughness: .3 }), .657, .506, 0); nose.scale.set(.0165, .0155, .024);
    // усмішка, зубки
    const dark = new THREE.MeshStandardMaterial({ color: '#4a1a10', roughness: .8 }), line = pts => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => V(...q).sub(bind[HEAD]))), 20, .0034, 6), dark); h.add(m); };
    line([[.669, .496, 0], [.668, .482, 0], [.663, .470, 0]]); for (const s of SIDE) line([[.663, .470, 0], [.658, .457, s * .020], [.640, .455, s * .046], [.612, .470, s * .070], [.596, .486, s * .080]]);
    for (const s of SIDE) { const t = new THREE.Mesh(new THREE.BoxGeometry(.006, .017, .0115), new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: .4 })); t.position.set(.657, .455, s * .0065).sub(bind[HEAD]); h.add(t); }
    // пальчики
    SIDE.forEach((s, k) => { for (const [bone, x, y, sp, n, r] of [[FORE + k * 3 + 2, .258, .019, .0135, 4, .0098], [HIND + k * 3 + 2, -.108, .019, .0155, 5, .0115]]) for (let i = 0; i < n; i++) {
      const o = i - (n - 1) / 2, m = new THREE.Mesh(ball, toe), z = s * (bone >= HIND ? .15 : .11) + o * sp; m.scale.set(r * 2.1, r * .95, r * .85); m.position.set(x - Math.abs(o) * .006, y, z).sub(bind[bone]); m.rotation.y = -o * .13; m.castShadow = true; this.bones[bone].add(m); } });
    const w = []; for (const s of SIDE) for (let i = 0; i < 4; i++) { const o = V(.606, .476 + i * .008, s * .052).sub(bind[HEAD]), d = V(-.02 - i * .012, .03 * (i - 1.4), s * .165); w.push(o.x, o.y, o.z, o.x + d.x * .5, o.y + d.y * .5 + .008, o.z + d.z * .5, o.x + d.x * .5, o.y + d.y * .5 + .008, o.z + d.z * .5, o.x + d.x, o.y + d.y - .006, o.z + d.z); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); h.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#fff3df', transparent: true, opacity: .55 })));
  }
  // передні лапи торкаються кори першими, задні підтягуються за ними
  land(vy) { this.S.phase = .98; this.S.bobV += vy * .2; this.S.earV -= vy * .9; }
  oops() { this.S.shake = 1; }
  perk() { this.S.earV += 2.2; }

  /* ctx: {pos, fwd, up, v, air:0|1, airT, big, flip, sitOK, ground(x,lat,out,nrm)->точка, load:V, camDir, vel} */
  update(dt, c) {
    const S = this.S, B = this.bones, T = S.t += dt, side = V().crossVectors(c.fwd, c.up).normalize(), up = V().crossVectors(side, c.fwd).normalize();
    const body = basisQ(c.fwd, side, Q()), run = clamp(c.v / 3.2);
    S.sit = damp(S.sit, c.sitOK ? 1 : 0, c.sitOK ? 6 : 15, dt); S.air = damp(S.air, c.air ? 1 : 0, c.air ? 20 : 16, dt);
    const sit = S.sit * S.sit * (3 - 2 * S.sit), A = S.air, G = run * (1 - A) * (1 - sit);
    // пружина тулуба: присідає від приземлення
    S.bobV += (-190 * S.bob - 17 * S.bobV) * dt; S.bob = clamp(S.bob + S.bobV * dt, -.13, .1);
    const stride = 1.0 + .15 * c.v; S.phase = (S.phase + c.v / stride * dt * (c.air ? 0 : 1)) % 1; const ph = S.phase * Math.PI * 2;
    // --- поза хребта у системі тіла
    const br = Math.sin(T * 3.1) * .006, flex = Math.cos(ph + 1.26) * G, crouch = c.crouch || 0;
    // розгін — тіло подається вперед, гальмування — осідає назад
    S.acc = damp(S.acc || 0, c.air ? 0 : clamp((c.v - (S.pv ?? c.v)) / Math.max(dt, 1e-3), -34, 34), 12, dt); S.pv = c.v; const acc = S.acc * (1 - sit);
    const act = this.idle(dt, sit, c), aw = act.w * sit, wash = act.k === 'wash' ? aw : 0, eat = act.k === 'eat' ? aw : 0, tall = act.k === 'tall' ? aw : 0;
    let py = .285 + G * (.012 - .034 * Math.cos(2 * ph - .9) + .02 * Math.cos(ph + 1.26)) + S.bob - crouch * .10 - Math.abs(acc) * .0012, pit = G * .20 * Math.cos(ph - 3.9) + crouch * .20 - acc * .0045, px = -.27 - flex * .04 + acc * .0016;
    let arch = -flex * .042 + G * .01, blen = .392 + flex * .05;
    py = lerp(py, .30, A); pit = lerp(pit, 0, A); blen = lerp(blen, lerp(.45, .38, c.airT || 0), A); arch = lerp(arch, lerp(-.02, .05, c.airT || 0), A);
    if (c.flip) { const tuck = Math.sin(Math.PI * clamp(c.airT)); arch += tuck * .1; blen -= tuck * .07; }
    py = lerp(py, .185 + br * .5 + S.bob * .4 + tall * .05, sit); blen += tall * .03; px = lerp(px, -.12, sit); const pPit = lerp(pit, 1.0, sit), cPit = lerp(pit * .8 - flex * .12, 1.12 + tall * .2 - wash * .12, sit), lean = lerp(pit, 1.13 + tall * .2, sit);
    // На гілці таз, груди й голова йдуть кожен за своєю точкою траси — тіло обгинає кору
    const wrap = c.frameAt ? (1 - A) * (1 - sit) : 0, fr = (ds) => { const f = c.frameAt(ds), sd = V().crossVectors(f.fwd, f.up).normalize(), u = V().crossVectors(sd, f.fwd); return { p: f.pos, f: f.fwd, u, s: sd, q: basisQ(f.fwd, sd, Q()), ds }; };
    const FP = wrap > .01 ? fr(-.2) : null, FC = FP && fr(.17), FH = FP && fr(.36);
    const bend = (f, p, x, y, z) => f ? p.lerp(f.p.clone().addScaledVector(f.f, x - f.ds).addScaledVector(f.u, y).addScaledVector(f.s, z), wrap) : p;
    const loc = (x, y, z) => c.pos.clone().addScaledVector(c.fwd, x).addScaledVector(up, y).addScaledVector(side, z);
    const zq = (a, yaw = 0, roll = 0, f = null) => (f ? Q().copy(body).slerp(f.q, wrap) : Q().copy(body)).multiply(Q().setFromEuler(new THREE.Euler(roll, yaw, a, 'YZX')));
    const cx = px + Math.cos(lean) * blen, cy = py + Math.sin(lean) * blen + .02 * (1 - sit) + br;
    const set = (i, p, q) => { B[i].position.copy(p); B[i].quaternion.copy(q); };
    let flipQ = null, flipC = null; if (c.flip) { flipQ = Q().setFromAxisAngle(side, -c.flip); flipC = loc(0, .3, 0); }
    const F = p => flipQ ? p.sub(flipC).applyQuaternion(flipQ).add(flipC) : p, FQ = q => flipQ ? q.premultiply(flipQ) : q;
    set(PEL, F(bend(FP, loc(px, py, 0), px, py, 0)), FQ(zq(pPit, 0, 0, FP)));
    // --- голова: дивиться навкруги, на глядача, хитає «ні» на помилку
    S.look -= dt; if (S.look < 0) { S.look = .7 + Math.random() * 2.2; const r = Math.random(); this.look = r; S.ty = r < .5 ? c.camYaw * .85 : (Math.random() - .5) * 2.2; S.tp = (Math.random() - .4) * .35; S.tl = (Math.random() - .5) * .4; }
    S.shake = Math.max(0, S.shake - dt * 1.8);
    S.yaw = damp(S.yaw, lerp(c.camYaw * .10, clamp(S.ty, -1.35, 1.35), sit), 11, dt); S.hp = damp(S.hp, S.tp * sit, 9, dt); S.tilt = damp(S.tilt, (S.tl || 0) * sit, 8, dt);
    const shake = Math.sin(S.shake * 24) * .5 * S.shake, chYaw = S.yaw * .3 * sit;
    set(CHE, F(bend(FC, loc(cx, cy, 0), cx, cy, 0)), FQ(zq(cPit, chYaw, 0, FC)));
    // середина спини — плавна дуга між тазом і грудьми
    const sm = B[PEL].position.clone().lerp(B[CHE].position, .49), sq0 = B[PEL].quaternion.clone().slerp(B[CHE].quaternion, .5); set(SPI, sm.add(V(0, arch + .02, 0).applyQuaternion(sq0)), sq0);
    const nk = V(.18, .15, 0).applyAxisAngle(V(0, 0, 1), cPit * lerp(1, .62, sit)).applyAxisAngle(V(0, 1, 0), chYaw);
    const nib = eat * Math.sin(T * 26) * .035 + wash * Math.sin(T * 9) * .10;
    // голова майже не хитається разом із тілом: погляд тримає ціль
    const hx = cx + nk.x + eat * .02, hy = cy + nk.y - G * .02 - wash * .03, calmHead = 1 - .75 * Math.max(wash, eat);
    set(HEAD, F(bend(FH, loc(hx, hy, nk.z), hx, hy, nk.z)), FQ(zq(lerp(pit * .22 + .02 - acc * .002, S.hp * calmHead + nib - wash * .5 - eat * .30 + tall * .12, sit) + A * (c.big ? .05 : .22 * Math.sin(Math.PI * clamp(c.airT || 0))), S.yaw * calmHead + shake + wash * Math.sin(T * 4.5) * .22, S.tilt * calmHead + wash * Math.sin(T * 4.5) * .2, FH)));
    // --- вуха
    S.earV += (-160 * (S.ear - clamp(-c.v * .035 - S.shake * .8, -.75, 0)) - 13 * S.earV) * dt; S.ear += S.earV * dt;
    SIDE.forEach((s, k) => { const o = bind[EAR + k].clone().sub(bind[HEAD]).applyQuaternion(B[HEAD].quaternion).add(B[HEAD].position); const tw = Math.pow(Math.max(0, Math.sin(T * 1.3 + k * 2.4)), 40) * .35;
      set(EAR + k, o, B[HEAD].quaternion.clone().multiply(Q().setFromEuler(new THREE.Euler(s * -S.ear * .3, 0, -S.ear * 1.0 + tw)))); });
    // --- кліпання
    S.blink -= dt; if (S.blink < -.13) S.blink = 1.5 + Math.random() * 3.5; const bl = S.blink < 0 ? Math.abs(S.blink + .065) / .065 : 1; this.lids.forEach(l => { l.rotation.z = lerp(-1.15, 1.42 + clamp(S.earV * .02, 0, .2) - S.shake * .5, bl); });
    // --- лапи
    const steps = [];
    const limb = (fore, k) => {
      const s = SIDE[k], b0 = (fore ? FORE : HIND) + k * 3, j = (fore ? J.fore : J.hind)(s), par = fore ? CHE : PEL;
      const rootP = j[0].clone().sub(bind[par]).applyQuaternion(B[par].quaternion).add(B[par].position);
      const foot = this.feet[(fore ? 0 : 2) + k], nr = V(), lat = s * (fore ? .095 : .135), home = fore ? .165 : -.17;
      const off = (fore ? .02 : .55) + (k ? .06 : 0), p = (S.phase + off) % 1, amp = fore ? .21 : .29, duty = Math.min(2 * amp / stride, .46);
      if (foot.px === null || c.jumped) foot.px = c.s + home;
      let lift = 0, roll = 0, rel = foot.px - c.s - home; const gait = c.v > 1.3 && !c.air;
      if (gait) { // опора: лапа справді стоїть у точці кори, доки тіло проходить над нею
        foot.step = 1;
        if (p < duty) { if (!foot.down) { foot.down = true; foot.px = c.s + home + Math.min(rel, amp); if (rel > amp || rel < amp - .12) foot.px = c.s + home + amp; } rel = foot.px - c.s - home; const u = clamp((p / duty - .55) / .45); roll = u * u; if (rel < -amp - .07) foot.px = c.s + home - amp - .07; }
        else { if (foot.down) { foot.down = false; foot.r0 = clamp(rel, -.42, .3); } const u = (p - duty) / (1 - duty), e = u * u * (3 - 2 * u); rel = lerp(foot.r0, amp, e); foot.px = c.s + home + rel; lift = Math.sin(Math.PI * Math.pow(u, .8)); roll = Math.pow(1 - u, 2); }
      } else if (c.air) { foot.down = false; foot.r0 = -amp; foot.px = c.s + home; foot.step = 1; }
      else { // майже стоїть: переступає по черзі, а не їде
        foot.down = true; const busy = this.feet.filter(f => f.step < 1).length;
        if (foot.step >= 1 && Math.abs(rel) > .05 && busy < 2) { foot.step = 0; foot.from = foot.px; }
        if (foot.step < 1) { foot.step = Math.min(1, foot.step + dt / .12); foot.px = lerp(foot.from, c.s + home + c.v * .05, smooth(0, 1, foot.step)); lift = Math.sin(Math.PI * foot.step) * .4; foot.down = false; }
      }
      rel = foot.px - c.s; const strike = gait && foot.down && !foot.was; foot.was = foot.down;
      const tgt = c.ground(rel, lat, V(), nr); if (strike) steps.push(tgt.clone());
      tgt.addScaledVector(nr, (fore ? .042 : .062) + lift * (fore ? .12 : .13) + roll * (fore ? .02 : .055));
      let fp = -lift * (fore ? .9 : .5) - roll * (fore ? .5 : .85);
      // у польоті: спершу витягнута, перед посадкою лапи вперед
      const at = c.airT || 0, tuck = c.flip ? Math.sin(Math.PI * clamp(at)) : 0;
      const a = fore ? V(lerp(.44, .40, at), lerp(.24, .02, at), lat * .9) : V(lerp(-.62, -.05, smooth(.25, .95, at)), lerp(.10, .03, at), lat);
      if (!c.big) { // підскок: поштовх задніми, передні тягнуться до жолудя, далі готуються до посадки
        const reach = Math.sin(Math.PI * clamp(at * 1.15)); if (fore) a.set(lerp(.33, .40, reach), lerp(lerp(.14, .02, smooth(.45, 1, at)), .40, reach), lat * lerp(1, .55, reach)); else a.set(lerp(-.60, -.10, smooth(.05, .8, at)), .02 + .13 * Math.sin(Math.PI * smooth(.1, 1, at)), lat); }
      if (tuck) a.lerp(fore ? V(.2, .2, lat * .7) : V(-.05, .14, lat), tuck);
      tgt.lerp(F(loc(a.x, a.y, a.z)), A); fp = lerp(fp, fore ? -.35 : lerp(-1.3, .1, at), A);
      if (sit > .001) { const w = Math.sin(T * 11) * .006 * sit; const pw = wash * Math.sin(T * 9 + 1), hold = Math.max(eat, wash);
        tgt.lerp(fore ? F(loc(cx + lerp(.165 + w, wash > eat ? .25 + pw * .02 : .27, hold), cy + lerp(.02, wash > eat ? .15 + pw * .045 : .095 + nib * .3, hold), s * lerp(.038, wash > eat ? .06 : .034, hold))) : c.ground(-.10, s * .15, V(), nr).addScaledVector(nr, .06), sit); fp = lerp(fp, fore ? -.5 : 0, sit); }
      // IK з двох кісток
      const l1 = j[0].distanceTo(j[1]), l2 = j[1].distanceTo(j[2]), d = V().subVectors(tgt, rootP); let D = d.length(); d.divideScalar(D || 1); const mx = (l1 + l2) * .995; const st = D > mx ? Math.min(D / mx, 1.22) : 1; D = Math.min(D, mx * st);
      const L1 = l1 * st, L2 = l2 * st, ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), pole = V().copy(c.fwd).multiplyScalar(fore ? -1 : 1).addScaledVector(side, s * (fore ? .25 + sit * .5 : .45)).addScaledVector(up, fore ? -.3 : .35); if (flipQ) pole.applyQuaternion(flipQ);
      pole.addScaledVector(d, -pole.dot(d)).normalize(); const mid = rootP.clone().addScaledVector(d, ca * L1).addScaledVector(pole, Math.sqrt(1 - ca * ca) * L1), end = rootP.clone().addScaledVector(d, D);
      const zb = V(0, 0, 1), sd = flipQ ? side.clone().applyQuaternion(flipQ) : side, q0 = V();
      const ori = (i, from, to, a, b) => set(i, from, basisQ(q0.subVectors(to, from), sd, Q()).multiply(basisQ(V().subVectors(b, a), zb, Q()).invert()));
      ori(b0, rootP, mid, j[0], j[1]); ori(b0 + 1, mid, end, j[1], j[2]); set(b0 + 2, end, FQ(zq(fp, fore ? s * sit * .6 : 0)));
    };
    for (const k of [0, 1]) { limb(true, k); limb(false, k); }
    this.tailSim(dt, c, { sit, G, A, ph, up, side, flipQ, T });
    this.headPos = B[HEAD].position; return steps;
  }
  // сидячи: роззирається, вмивається, гризе жолудь, стає стовпчиком
  idle(dt, sit, c) {
    const a = this.act; a.t += dt; if (sit < .5) { a.k = 'look'; a.t = 0; a.T = 1.6; a.w = damp(a.w, 0, 14, dt); }
    else if (a.t > a.T) { const list = a.k === 'look' ? ['wash', 'eat', 'eat', 'tall'] : ['look']; a.k = list[Math.floor(Math.random() * list.length)]; a.t = 0; a.w = 0; a.T = { look: 1.6 + Math.random() * 2, wash: 2.6, eat: 3.6, tall: 1.8 }[a.k]; }
    else a.w = smooth(0, .35, a.t) * smooth(a.T, a.T - .35, a.t);
    return a;
  }
  holdNut(nut) { // жолудь у лапках
    const a = this.act, w = a.k === 'eat' ? a.w * this.S.sit : 0, B = this.bones; nut.visible = w > .05; if (!nut.visible) return;
    nut.position.lerpVectors(B[FORE + 2].position, B[FORE + 5].position, .5).add(V(.055, .02, 0).applyQuaternion(B[HEAD].quaternion)); nut.quaternion.copy(B[HEAD].quaternion).multiply(Q().setFromEuler(new THREE.Euler(this.S.t * 1.5, 0, 1.35))); nut.scale.setScalar(.5 * w);
  }
  tailSim(dt, c, { sit, G, A, ph, up, side, flipQ, T }) {
    const N = this.tail, B = this.bones, S = this.S, anchor = V(-.15, .05, 0).applyQuaternion(B[PEL].quaternion).add(B[PEL].position);
    if (!S.started) { S.started = true; S.pr.copy(anchor); N.forEach((n, i) => n.p.copy(anchor).addScaledVector(c.fwd, -SEG * i * .3).addScaledVector(up, SEG * i)); }
    S.flick -= dt; if (S.flick < 0) { S.flick = 1.2 + Math.random() * 3; if (sit > .8) for (let i = 4; i <= NT; i++) N[i].v.addScaledVector(side, (Math.random() - .5) * 3).addScaledVector(up, 1.2); }
    const RUN = [.55, .5, .3, .1, 0, -.02, .05, .2, .38], SIT = [-.05, .45, 1.05, 1.5, 1.72, 1.8, 1.6, 1.05, .35], AIR = [.35, .35, .3, .25, .2, .2, .15, .1, .05];
    const n = Math.max(1, Math.round(dt * 150)), h = dt / n, a0 = S.pr.clone(), baseV = V().subVectors(anchor, a0).divideScalar(Math.max(dt, 1e-4)), t = V(), d = V(), old = V(), old2 = V(); S.pr.copy(anchor);
    const air = c.air ? c.vel.y : 0;
    for (let q = 1; q <= n; q++) {
      N[0].p.lerpVectors(a0, anchor, q / n); N[0].v.copy(baseV);
      for (let i = 1; i <= NT; i++) {
        const k = i - 1, a = lerp(lerp(RUN[k] + Math.sin(ph - i * .62) * .24 * G, AIR[k] - clamp(air * .05, -.5, .4), A), SIT[k] + Math.sin(T * 1.6 - i * .5) * .07, sit), yaw = Math.sin(T * 1.1 - i * .45) * .1 * sit;
        d.copy(c.fwd).multiplyScalar(-Math.cos(a)).addScaledVector(up, Math.sin(a)).addScaledVector(side, yaw).normalize(); if (flipQ) d.applyQuaternion(flipQ);
        t.copy(N[i - 1].p).addScaledVector(d, SEG); const nd = N[i], K = lerp(620, 260, i / NT), dm = lerp(30, 15, i / NT); old.copy(nd.p);
        nd.v.x += (K * (t.x - nd.p.x) - dm * (nd.v.x - N[i - 1].v.x) - 1.1 * nd.v.x) * h; nd.v.y += (K * (t.y - nd.p.y) - dm * (nd.v.y - N[i - 1].v.y) - 1.1 * nd.v.y - 5) * h; nd.v.z += (K * (t.z - nd.p.z) - dm * (nd.v.z - N[i - 1].v.z) - 1.1 * nd.v.z) * h;
        nd.p.addScaledVector(nd.v, h); 
        // суглоб хвоста не заламується: відхилення від пози обмежене
        old2.subVectors(nd.p, N[i - 1].p).normalize(); const cs = old2.dot(d), lim = .62; if (cs < lim) { old2.addScaledVector(d, -cs); if (old2.lengthSq() < 1e-6) old2.copy(up); old2.normalize().multiplyScalar(Math.sqrt(1 - lim * lim)).addScaledVector(d, lim); }
        d.copy(old2).setLength(SEG); nd.p.copy(N[i - 1].p).add(d); c.collide?.(nd.p, .13); nd.v.subVectors(nd.p, old).divideScalar(h);
      }
    }
    const bd = V(-1, 0, 0), zb = V(0, 0, 1), qb = basisQ(bd, zb, Q()).invert(), sd = flipQ ? side.clone().applyQuaternion(flipQ) : side;
    for (let i = 0; i < NT; i++) { B[TAIL + i].position.copy(N[i].p); B[TAIL + i].quaternion.copy(basisQ(d.subVectors(N[i + 1].p, N[i].p), sd, Q())).multiply(qb); }
  }
}
