// Траса: нескінченна низка гілок. Кожна гілка — консольна балка, закріплена на стовбурі:
// під вагою білки гнеться, після приземлення гойдається. CPU і шейдер рахують однаковий прогин.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, uTime, NOISE, SUN } from './common.js';

import { uBark, BARK_U, BARK_V } from './trees.js';
import { Ground, Roof, SkyRoad } from './land.js';

const TAU = Math.PI * 2;
const LOOP = 3;                 // піврозмах ділянки, де білка оббігає гілку
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- матеріали ---------- */
const BEND = { head: 'attribute vec2 aBend; uniform vec2 uQ; uniform float uTime;\n' };
function patch(mat, uQ, key, edit) {
  mat.onBeforeCompile = sh => { sh.uniforms.uQ = uQ; sh.uniforms.uTime = uTime; sh.vertexShader = BEND.head + sh.vertexShader; edit(sh); };
  mat.customProgramCacheKey = () => key;
  return mat;
}
const bendBark = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y-=dot(aBend,uQ);'); };
const bendLeaf = sh => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph=instanceMatrix[3].x*1.7+instanceMatrix[3].z*3.1+instanceMatrix[3].y*2.3;
      float gust=.6+.4*sin(uTime*.7+instanceMatrix[3].x*.25);
      transformed.y+=position.x*(sin(uTime*2.6+ph)*.16+sin(uTime*5.3+ph*2.)*.06)*gust;
      transformed.z+=position.x*sin(uTime*1.9+ph*1.3)*.14*gust;`)
    .replace('#include <project_vertex>', `vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
      mvPosition.y-=dot(aBend,uQ);
      mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`);
};

function barkMaterial(uQ) {
  return patch(new THREE.MeshStandardMaterial({ roughness: .93 }), uQ, 'bark', sh => {
    bendBark(sh); sh.uniforms.uBark = uBark;
    sh.vertexShader = 'varying vec2 vBk; varying vec3 vON,vLP; varying float vCut; attribute float aCut;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvBk=uv; vON=objectNormal; vLP=position; vCut=aCut;');
    sh.fragmentShader = `uniform sampler2D uBark; varying vec2 vBk; varying vec3 vON,vLP; varying float vCut; ${NOISE}
      float mossH(vec2 p){ return vn(p*19.)*.6+vn(p*43.)*.4; }
      ` + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec4 bt=texture2D(uBark,vBk); vec2 mp=vBk*vec2(3.4,1.7); float tint=vn(mp*.8+3.)*.6+vn(mp*2.3)*.4;
          // мох росте згори й заповзає в борозни
          float moss=smoothstep(.30,.95,vON.y+(vn(mp*vec2(.9,2.2))-.5)*1.5+(vn(mp*5.)-.5)*.5-(bt.r-.5)*.55)*smoothstep(.34,.62,vn(mp*vec2(.33,.6)+9.));
          vec3 bk=mix(vec3(.075,.044,.029),vec3(.36,.23,.142),smoothstep(.08,.95,bt.r))*(.72+.55*tint);
          bk=mix(bk,vec3(.34,.33,.25),smoothstep(.55,.8,bt.g*.6+tint*.4)*.38*bt.r);
          float mh=mossH(mp); bk=mix(bk,mix(vec3(.030,.075,.012),vec3(.25,.37,.06),smoothstep(.2,.8,mh))*(.7+.6*tint),moss*.93);
          if(thm()==42){ float sn=smoothstep(.25,.62,vON.y+(vn(mp*2.)-.5)*.6); bk=mix(bk,vec3(.80,.87,.97)*(.86+.2*mh),sn); } // узимку замість моху сніг
          float ring=.5+.5*sin(length(vBk)*90.);
          bk=mix(bk,mix(vec3(.55,.33,.16),vec3(.80,.56,.32),ring),vCut);
          diffuseColor.rgb=bk;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 gr=(bt.ba-.5)*160.*.030*(1.-moss*.75)*(1.-vCut); float hx=dot(gr,dFdx(vBk)),hy=dot(gr,dFdy(vBk));
            vec3 P=-vViewPosition; vec3 sx=dFdx(P),sy=dFdy(P);
            vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1)*faceDirection;
            vec3 nn=abs(dt)*normal-sign(dt)*(hx*r1+hy*r2); float nl=dot(nn,nn); if(nl>1e-20&&nl<1e20) normal=nn/sqrt(nl); }`);
  });
}
function leafMaterial(uQ, key = 'leaf') {
  return patch(new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide }), uQ, key, sh => {
    bendLeaf(sh);
    sh.vertexShader = 'varying vec2 vL;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvL=uv;');
    sh.fragmentShader = 'varying vec2 vL;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float vein=smoothstep(.05,.0,abs(vL.y))+.55*smoothstep(.12,.0,abs(fract(vL.x*6.-abs(vL.y)*2.2)-.5)-.02);
        diffuseColor.rgb*=.82+.3*clamp(vein,0.,1.); if(thm()==42) diffuseColor.rgb=mix(diffuseColor.rgb*.55,vec3(.78,.85,.95),.62); `)
      .replace('#include <opaque_fragment>', `
        { vec3 sv=normalize((viewMatrix*vec4(${SUN.x},${SUN.y},${SUN.z},0.)).xyz); vec3 vd=normalize(vViewPosition);
          float t=pow(max(dot(-vd,sv),0.),2.)*.9+.16; outgoingLight+=diffuseColor.rgb*vec3(1.25,1.1,.45)*t*(.55+.45*abs(dot(normal,sv))); }
        #include <opaque_fragment>`);
  });
}
const depthMat = (uQ, key, edit) => patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), uQ, key, edit);

/* ---------- листок дуба ---------- */
export const leafGeometry = (() => {
  const n = 14, w = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; if (t < .12) return .016; const k = (t - .12) / .88; return .016 + .36 * Math.pow(Math.sin(Math.PI * Math.pow(k, .8)), .75) * (.56 + .44 * Math.pow(Math.abs(Math.sin(k * Math.PI * 3.5 + .35)), .8)); }), pos = [], uv = [], idx = [];
  w.forEach((hw, i) => {
    const t = i / (w.length - 1), y = -.28 * t * t;
    for (const s of [-1, 0, 1]) { pos.push(t + (s ? .05 * hw / .3 : 0), y + Math.abs(s) * hw * .35, s * hw); uv.push(t, s * hw * 2); }
    if (i) for (let k = 0; k < 2; k++) { const a = (i - 1) * 3 + k, b = a + 3; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
})();
export const LEAF_COLORS = ['#4f8f1f', '#6aa524', '#7fb02a', '#3f7f22', '#a9b82a', '#d6a51f', '#e58a1c', '#5b9a22'].map(c => new THREE.Color(c));

/* ---------- жолудь ---------- */
export function makeAcorn(gold = true) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0, -.17], [.012, -.155], [.03, -.14], [.075, -.09], [.095, -.02], [.09, .05], [0, .06]].map(p => new THREE.Vector2(...p)), 24),
    new THREE.MeshStandardMaterial({ color: gold ? '#ffb020' : '#b8752c', roughness: .28, metalness: .25, emissive: '#ff9500', emissiveIntensity: gold ? .75 : 0 }));
  const cap = new THREE.Mesh(new THREE.LatheGeometry([[.1, .025], [.115, .045], [.105, .09], [.06, .13], [.015, .145], [.012, .2], [0, .2]].map(p => new THREE.Vector2(...p)), 24),
    new THREE.MeshStandardMaterial({ color: '#7a4a22', roughness: .9 }));
  g.add(body, cap); return g;
}

/* ---------- синичка ---------- */
function makeBird() {
  const g = new THREE.Group(), ball = (col, x, y, z, sx, sy, sz, r = .8) => {
    const m = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ color: col, roughness: r })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m; };
  g.add(ball('#f2c91d', 0, .2, 0, .17, .165, .15), ball('#5d7f86', -.05, .235, 0, .165, .14, .145), ball('#20262b', .13, .17, 0, .05, .11, .03));
  const tail = ball('#3a5560', -.27, .2, 0, .15, .022, .045); tail.rotation.z = -.35; g.add(tail);
  for (const s of [-1, 1]) { const w = ball('#48707c', -.06, .235, s * .125, .15, .085, .035); w.rotation.z = -.25; g.add(w);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .09), new THREE.MeshStandardMaterial({ color: '#4a4038' })); leg.position.set(.01, .035, s * .05); g.add(leg); }
  const head = new THREE.Group(); head.position.set(.09, .37, 0);
  head.add(ball('#1a2025', 0, 0, 0, .115, .108, .108, .5));
  for (const s of [-1, 1]) head.add(ball('#ffffff', .03, -.02, s * .068, .06, .05, .045), ball('#05070a', .072, .03, s * .075, .02, .02, .02, .1), ball('#ffffff', .085, .04, s * .083, .006, .006, .006, .1));
  const beak = new THREE.Mesh(new THREE.ConeGeometry(.025, .08, 10), new THREE.MeshStandardMaterial({ color: '#3b3630' })); beak.rotation.z = -Math.PI / 2; beak.position.set(.135, 0, 0); head.add(beak);
  g.add(head); g.userData.head = head; return g;
}
const ballGeo = new THREE.SphereGeometry(1, 24, 18);

/* ---------- геометрія кори ---------- */
class Bark {
  constructor() { this.p = []; this.n = []; this.uv = []; this.b = []; this.c = []; this.i = []; }
  // труба вздовж точок pts[{c:Vector3,r}], bend(point) → [ліво, право]
  tube(pts, seg, bend, rough = .07, seed = 0) {
    const base = this.p.length / 3, up = V(0, 0, 1), T = V(), A = V(), B = V(), N = V(), S = V(), reps = Math.max(1, Math.round(TAU * Math.max(...pts.map(q => q.r)) * .85 / BARK_V)); let len = 0;
    const bump = (a, l) => rough * (Math.sin(a * 5 + l * .9 + seed) * .5 + Math.sin(a * 3 - l * 1.7 + seed * 2) * .4 + Math.sin(a * 8 + l * 2.6) * .25), e = .01;
    pts.forEach((q, k) => {
      const p0 = pts[Math.max(k - 1, 0)], p1 = pts[Math.min(k + 1, pts.length - 1)]; T.subVectors(p1.c, p0.c); const slope = (p1.r - p0.r) / Math.max(T.length(), 1e-4); T.normalize();
      if (k) len += q.c.distanceTo(pts[k - 1].c);
      A.crossVectors(T, Math.abs(T.z) > .95 ? V(1, 0, 0) : up).normalize(); B.crossVectors(A, T).normalize();
      const bn = bend(q.c);
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * TAU, h = bump(a, len), rr = q.r * (1 + h), da = (bump(a + e, len) - h) / e, dl = q.r * (bump(a, len + e) - h) / e + slope;
        N.copy(A).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); S.copy(A).multiplyScalar(-Math.sin(a)).addScaledVector(B, Math.cos(a));
        this.p.push(q.c.x + N.x * rr, q.c.y + N.y * rr, q.c.z + N.z * rr); N.addScaledVector(S, -da).addScaledVector(T, -clamp(dl, -1, 1)).normalize(); this.n.push(N.x, N.y, N.z);
        this.uv.push(len / BARK_U + seed * .37, j / seg * reps + .06 * Math.sin(len * .8 + seed)); this.b.push(bn[0], bn[1]); this.c.push(0);
        if (k && j < seg) { const o = base + (k - 1) * (seg + 1) + j, u = o + seg + 1; this.i.push(o, u, o + 1, o + 1, u, u + 1); }
      }
    });
  }
  disc(c, nrm, r, bend) { // світлий зріз пенька
    const base = this.p.length / 3, A = V(1, 0, 0).cross(nrm).normalize(), B = nrm.clone().cross(A), bn = bend(c);
    const put = (x, y) => { this.p.push(c.x + A.x * x + B.x * y, c.y + A.y * x + B.y * y, c.z + A.z * x + B.z * y); this.n.push(nrm.x, nrm.y, nrm.z); this.uv.push(x, y); this.b.push(...bn); this.c.push(1); };
    put(0, 0); for (let j = 0; j <= 20; j++) put(Math.cos(j / 20 * TAU) * r, Math.sin(j / 20 * TAU) * r);
    for (let j = 1; j <= 20; j++) this.i.push(base, base + j, base + j + 1);
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.uv, 2); f('aBend', this.b, 2); f('aCut', this.c, 1); g.setIndex(this.i); return g;
  }
}

/* ---------- гілка ---------- */
class Branch {
  constructor(scene, index, a) {
    const R = this.R = rng(index * 7919 + 17);
    this.index = index; this.scene = scene;
    this.a = a; this.len = index ? R.range(25, 32) : 29; this.b = a + this.len;
    this.half = this.len / 2; this.xt = a + this.half;
    this.y0 = index ? R.range(-.2, 1.7) : .8; this.ph = R() * 9; this.zAmp = R.range(.25, .6);
    this.q = new THREE.Vector2(); this.qv = new THREE.Vector2(); this.uQ = { value: this.q };
    // місця, де доводиться оббігати гілку
    this.loops = [];
    const sides = index % 3 === 2 ? [-1, 1] : [index % 2 ? -1 : 1];
    for (const s of sides) this.loops.push({ x: this.xt + s * R.range(5.8, 6.8), dir: R() < .5 ? 1 : -1, kind: (index + (s > 0 ? 0 : 1)) % 2 ? 'stump' : 'bird' });
    this.build();
  }
  cx(x) { const u = (x - this.xt) / this.half; return u; }
  weight(x) { const u = this.cx(x); return u * u; }
  bendPair(x) { const u = this.cx(x), w = Math.min(u * u, 1.6); return u < 0 ? [w, 0] : [0, w]; }
  baseY(x) { const u = this.cx(x); return this.y0 - 1.15 * u * u + .2 * Math.sin(x * .55 + this.ph) + .07 * Math.sin(x * 1.3 + this.ph * 2); }
  z(x) { return this.zAmp * Math.sin(x * .32 + this.ph); }
  y(x) { const w = this.weight(x); return this.baseY(x) - w * (x < this.xt ? this.q.x : this.q.y); }
  r(x) { const u = Math.abs(this.cx(x)); return lerp(.5, .23, Math.pow(Math.min(u, 1), 1.15)) + .018 * Math.sin(x * 2.1 + this.ph); }
  theta(x) { let t = 0; for (const l of this.loops) { const k = clamp((x - l.x + LOOP) / (2 * LOOP)); t += l.dir * TAU * (k * k * k * (k * (k * 6 - 15) + 10)); } return t; }
  // точка на поверхні: th — кут від верху
  surface(x, th, out, nrm) {
    const c = Math.cos(th), s = Math.sin(th), r = this.r(x);
    if (nrm) nrm.set(0, c, s);
    return out.set(x, this.y(x) + c * r, this.z(x) + s * r);
  }
  hit(x, impulse) { const w = this.weight(x); this.qv[x < this.xt ? 'x' : 'y'] += impulse * w; }
  step(dt, loadX) {
    for (const k of ['x', 'y']) {
      const on = loadX != null && (k === 'x') === (loadX < this.xt), w0 = 7.2;
      const load = on ? .2 * Math.min(this.weight(loadX), 1) : 0;
      this.qv[k] += (w0 * w0 * (load - this.q[k]) - 2 * .13 * w0 * this.qv[k]) * dt;
      this.q[k] = clamp(this.q[k] + this.qv[k] * dt, -.7, .9);
    }
  }
  build() {
    const R = this.R, bark = new Bark(), leaves = [], bend = c => this.bendPair(c.x), g = this.group = new THREE.Group();
    const cen = x => V(x, this.baseY(x), this.z(x));
    // сама гілка, з тонкими кінчиками далі за ділянку бігу
    const pts = []; for (let x = this.a - 1.7; x <= this.b + 1.7001; x += .14) {
      const over = Math.max(this.a - x, x - this.b, 0); pts.push({ c: cen(x), r: this.r(x) * (over ? lerp(1, .1, Math.pow(over / 1.7, .8)) : 1) }); }
    bark.tube(pts, 40, bend, .055, this.ph);
    // стовбур позаду гілки
    const tr = R.range(1.0, 1.35), tz = this.z(this.xt) - tr - .22, tp = [];
    for (let y = -20; y <= 20; y += .5) tp.push({ c: V(this.xt + Math.sin(y * .16 + this.ph) * .7 - Math.sin(this.y0 * .16 + this.ph) * .7, y, tz - Math.abs(y - this.y0) * .025), r: tr * (1 - y * .012) });
    bark.tube(tp, 48, () => [0, 0], .07, this.ph + 2);
    const clear = x => this.loops.every(l => Math.abs(x - l.x) > LOOP - .2);
    const leafAt = (p, dir, size, bn) => leaves.push({ p: p.clone(), dir: dir.clone(), size, bn });
    // бічні гілочки з листям: здебільшого позаду й знизу, щоб не затуляти білку
    const twig = (x, phi, L, lean, dense = 1) => {
      const r0 = this.r(x), c = cen(x), rad = V(0, Math.cos(phi), Math.sin(phi)), out = Math.sign(x - this.xt) || 1, tp = [], n = 9, bn = this.bendPair(x);
      const dir = rad.clone().add(V(out * lean, 0, 0)).normalize(), p = c.clone().addScaledVector(rad, r0 * .6);
      for (let i = 0; i <= n; i++) { tp.push({ c: p.clone(), r: lerp(.075, .009, Math.pow(i / n, .7)) * (i ? 1 : 1.5) });
        dir.add(V(out * .05, .07 - i * .012, (R() - .5) * .22)).normalize(); p.addScaledVector(dir, L / n);
        if (i > 1) for (let k = 0; k < (i > 6 ? 6 : 4) * dense; k++) { const d = V(R() - .5, R() - .35, R() - .5).normalize().multiplyScalar(1.1).add(dir).normalize(); leafAt(p.clone().addScaledVector(d, .03), d, R.range(.24, .42), bn); } }
      bark.tube(tp, 7, () => bn, .02, x);
    };
    for (let i = 0; i < 36; i++) {
      const x = R.range(this.a + .3, this.b - .3); if (!clear(x)) continue;
      const t = i % 5; const nearTrunk = Math.abs(x - this.xt) < 1.6; if (nearTrunk && t !== 3) continue;
      if (t === 3) twig(x, R.range(2.1, 2.9), R.range(.6, 1.1), .9); else twig(x, -R.range(.95, 2.3), R.range(1.1, 2.5), R.range(.3, 1));
    }
    for (const e of [this.a - .9, this.b + .9]) for (let k = 0; k < 6; k++) twig(e + (R() - .5) * 1.2, k * 1.05 + R() * .5, R.range(.5, 1.1), 1.3);
    // великі гілки з листям вище на стовбурі: дерево має крону, а не просто стовп
    for (let k = 0; k < 7; k++) {
      const y = this.y0 + 3.3 + k * .85 + R() * .5, sd = k % 2 ? 1 : -1, p = V(this.xt + Math.sin(y * .16 + this.ph) * .7 - Math.sin(this.y0 * .16 + this.ph) * .7 + sd * tr * .5, y, tz - .2), d = V(sd, .28 + R() * .4, R.range(-.55, .12)).normalize(), L = R.range(3.4, 5.4), bp = [], m = 14;
      for (let i = 0; i <= m; i++) { bp.push({ c: p.clone(), r: lerp(.27, .02, Math.pow(i / m, .75)) * (i ? 1 : 1.3) }); d.add(V(0, R.range(-.09, .06), R.range(-.08, .08))).normalize(); p.addScaledVector(d, L / m);
        if (i > 3) { const q = p.clone(), e = V(d.x * .5 + R.range(-.7, .7), R.range(-.7, .8), R.range(-.6, .8)).normalize(), tw = []; for (let j = 0; j <= 5; j++) { tw.push({ c: q.clone(), r: lerp(.035, .007, j / 5) }); e.y += .03; e.normalize(); q.addScaledVector(e, .19); if (j > 0) for (let c = 0; c < 3; c++) { const o = V(R() - .5, R() - .4, R() - .5).normalize().add(e).normalize(); leafAt(q.clone().addScaledVector(o, .03), o, R.range(.26, .44), [0, 0]); } } bark.tube(tw, 6, () => [0, 0], .02, i); } }
      bark.tube(bp, 14, () => [0, 0], .05, k * 1.7);
    }
    // перешкоди
    this.props = [];
    for (const l of this.loops) {
      const c = cen(l.x), r = this.r(l.x), bn = this.bendPair(l.x);
      if (l.kind === 'stump') {
        const h = R.range(.75, .95), lean = V(.12, 1, .06).normalize(), sp = [];
        for (let i = 0; i <= 8; i++) sp.push({ c: c.clone().addScaledVector(lean, r * .4 + (h + r * .6) * i / 8), r: lerp(.27, .17, Math.sqrt(i / 8)) });
        bark.tube(sp, 18, () => bn, .06, l.x); bark.disc(sp[8].c.clone().addScaledVector(lean, .002), lean, .17, () => bn);
        for (let k = 0; k < 5; k++) { const d = V(R() - .3, .5, R() - .5).normalize(); leafAt(sp[7].c.clone().addScaledVector(d, .12), d, R.range(.25, .36), bn); }
        const m = new THREE.Group(); m.position.set(c.x, c.y + r, c.z);
        for (const [x, y, z, s] of [[-.3, 0, .1, .8], [-.42, -.03, -.05, .55], [.33, -.01, .1, .65], [-.24, -.06, .27, .5]]) m.add(mushroom(x, y, z, s));
        this.props.push({ o: m, x: l.x, y: m.position.y });
      } else {
        const b = makeBird(); b.position.set(c.x, c.y + r - .01, c.z); b.rotation.y = -.5 - R() * .5; b.scale.setScalar(1.25);
        this.props.push({ o: b, x: l.x, y: b.position.y, bird: true, h: 0, hv: 0, t: R() * 9, yaw: 0 });
      }
    }
    this.props.forEach(p => g.add(p.o));
    const mesh = new THREE.Mesh(bark.build(), barkMaterial(this.uQ)); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depthMat(this.uQ, 'dbark', bendBark); mesh.frustumCulled = false;
    const lg = leafGeometry.clone(), im = new THREE.InstancedMesh(lg, leafMaterial(this.uQ), leaves.length), ab = new Float32Array(leaves.length * 2);
    const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), col = new THREE.Color();
    const autumn = R();
    leaves.forEach((l, i) => {
      X.copy(l.dir).add(V(0, -.25, 0)).normalize(); Y.set(R() - .5, 1.2, R() - .1).normalize(); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X);
      M.makeBasis(X, Y, Z).scale(V(l.size, l.size, l.size)).setPosition(l.p); im.setMatrixAt(i, M); ab.set(l.bn, i * 2);
      const k = R() < .25 + autumn * .4 ? 4 + Math.floor(R() * 3) : Math.floor(R() * 5) % 4;
      im.setColorAt(i, col.copy(LEAF_COLORS[k]).multiplyScalar(R.range(.75, 1.15)));
    });
    lg.setAttribute('aBend', new THREE.InstancedBufferAttribute(ab, 2));
    im.castShadow = im.receiveShadow = true; im.customDepthMaterial = depthMat(this.uQ, 'dleaf', bendLeaf); im.frustumCulled = false;
    g.add(mesh, im); this.meshes = [mesh, im]; this.scene.add(g);
  }
  animate(dt, sx) {
    for (const p of this.props) {
      const w = this.weight(p.x) * (p.x < this.xt ? this.q.x : this.q.y); let y = p.y - w;
      if (p.bird) { // синичка підскакує, коли білка пробігає під нею
        p.t += dt; const d = sx - p.x;
        if (Math.abs(d) < 1.1 && !p.done) { p.done = true; p.hv = 3.6; }
        p.hv -= 15 * dt; p.h += p.hv * dt; if (p.h < 0) { p.h = 0; p.hv = p.hv < -1.2 ? -p.hv * .35 : 0; }
        y += p.h; const look = Math.abs(d) < 9 ? clamp(d * .3, -1.4, 1.4) : Math.sin(Math.floor(p.t * .8) * 7) * .8;
        p.yaw = lerp(p.yaw, look, 1 - Math.exp(-12 * dt)); p.o.userData.head.rotation.y = d < 0 ? Math.PI * .75 * smooth(-9, -3, d) * smooth(0, -2.5, d) + p.yaw * .3 : p.yaw * .2;
        p.o.rotation.z = p.h * .5; p.o.scale.y = 1.25 * (1 + clamp(p.hv * .03, -.12, .12));
      }
      p.o.position.y = y;
    }
  }
  dispose() {
    this.scene.remove(this.group);
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); m.dispose?.(); }
    this.props.forEach(p => p.o.traverse(o => { if (o.isMesh) { if (o.geometry !== ballGeo && o.geometry !== mushGeo[0] && o.geometry !== mushGeo[1]) o.geometry.dispose(); if (!mushMat.includes(o.material)) o.material.dispose(); } }));
  }
}

const mushGeo = [
  new THREE.LatheGeometry([[0, .15], [.05, .145], [.1, .115], [.125, .07], [.115, .055], [.03, .07], [0, .07]].reverse().map(p => new THREE.Vector2(...p)), 20),
  new THREE.CylinderGeometry(.022, .034, .12, 10)];
const mushMat = [new THREE.MeshStandardMaterial({ color: '#d9782a', roughness: .5, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: '#f3dfbd', roughness: .8 })];
function mushroom(x, y, z, s) {
  const g = new THREE.Group(), cap = new THREE.Mesh(mushGeo[0], mushMat[0]), leg = new THREE.Mesh(mushGeo[1], mushMat[1]);
  leg.position.y = .03; cap.castShadow = true; g.add(cap, leg); g.position.set(x, y, z); g.scale.setScalar(s * 1.5); g.rotation.set(z * 1.2, x * 5, -x * .5); return g;
}

/* ---------- траса ---------- */
// вид опори в кожній місцевості: гілки, земля з потічками, дахи, небо
const KINDS = ['branch', 'ground', 'ground', 'sky', 'roof', 'ground', 'branch'];
export class Route {
  constructor(scene) { this.scene = scene; this.list = []; this.theme = 0; this.n = 0; this.ensure(0, true); }
  reset(theme) { this.list.forEach(b => b.dispose()); this.list = []; this.n = 0; this.theme = theme; this.ensure(0, true); }
  make(n, a) { const k = KINDS[this.theme], gap = i => rng(i * 31 + 5).range(4.6, 5.8); return k === 'ground' ? new Ground(this.scene, n, a, gap(n), gap(n + 1), this.theme) : k === 'roof' ? new Roof(this.scene, n, a) : k === 'sky' ? new SkyRoad(this.scene, n, a) : new Branch(this.scene, n, a); }
  ensure(s, all) {
    let last = this.list.at(-1);
    while (!last || last.b < s + 62) { const a = last ? last.b + rng(this.n * 31 + 5).range(4.6, 5.8) : -17; last = this.make(this.n++, a); this.list.push(last); if (!all) break; }
    if (this.list[0].b < s - 34) this.list.shift().dispose();
  }
  at(s) { return this.list.find(b => s <= b.b + 2.5) || this.list.at(-1); }
  next(br) { return this.list[this.list.indexOf(br) + 1]; }
  // Не даємо зупинитись у стрибку чи догори дриґом: ціль зсуваємо за небезпечну ділянку
  safeGoal(g) {
    for (const b of this.list) {
      for (const l of b.loops) if (g > l.x - LOOP + .2 && g < l.x + LOOP - .1) return l.x + LOOP;
      const n = this.next(b); if (n && g > b.b - 1.6 && g < n.a + 2.2) return n.a + 2.4;
    }
    return g;
  }
  hopRoom(br, s, d) { return s + d < br.b - 1 && s > br.a + 1 && br.loops.every(l => s + d < l.x - LOOP + .3 || s > l.x + LOOP - .4); }
}
