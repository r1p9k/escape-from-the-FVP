// Опора для бігу не на гілці: земля з потічками, дахи міста й «небесна дорога» літачка.
// Мають той самий набір дій, що й гілка в route.js, тому рухи білки однакові всюди.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, uTime, NOISE } from './common.js';
import { Kit, G } from './kit.js';
const TAU = Math.PI * 2, W = 190, w = k => TAU * k / W;
// рельєф повторюється з тим самим періодом, що й тло: хати й тини завжди стоять на землі
export const landY = x => .45 * Math.sin(w(3) * x) + .25 * Math.sin(w(7) * x + 1) + .07 * Math.sin(w(19) * x);
export const landH = (x, z) => landY(x) + (z > 0 ? -.045 * z * z : .016 * -z + .55 * Math.sin(w(5) * x + z * .13) * smooth(4, 20, -z));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });
groundMat.onBeforeCompile = sh => {
  sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
  sh.fragmentShader = `varying vec3 vW; ${NOISE}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float a=vn(vW.xz*.35)*.6+vn(vW.xz*1.3)*.4, b=vn(vW.xz*vec2(9.,5.))*.6+vn(vW.xz*vec2(23.,13.))*.4; int t=thm();
      vec3 g=mix(vec3(.070,.120,.022),vec3(.30,.36,.075),a*.75+b*.35); if(t==14) g=mix(g,vec3(.36,.30,.11),a*.5); if(t==35) g*=vec3(.75,.95,1.05);
      vec3 dirt=mix(vec3(.17,.105,.060),vec3(.46,.32,.19),b*.7+a*.3); float wd=t==14?1.05:.48; float pz=abs(vW.z+sin(vW.x*.3)*.12)+(b-.5)*.5+(a-.5)*.4;
      diffuseColor.rgb=mix(dirt,g,smoothstep(wd-.2,wd+.25,pz)); }`);
};
const waterMat = new THREE.MeshStandardMaterial({ color: '#3d7f93', roughness: .12, metalness: .35, transparent: true, opacity: .88 });
waterMat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
  sh.fragmentShader = `varying vec3 vW; uniform float uTime; ${NOISE}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float f=vn(vec2(vW.x*3.,vW.z*1.2-uTime*1.6))*.6+vn(vec2(vW.x*7.,vW.z*3.-uTime*2.6))*.4; diffuseColor.rgb=mix(diffuseColor.rgb*.55,vec3(.75,.93,.95),smoothstep(.56,.74,f)*.75); }`); };

/* травинки й квіти одним набором; колір на кожну */
const blade = (() => { const p = [], n = [], R = rng(3); for (let k = 0; k < 7; k++) { const a = R() * TAU, h = R.range(.5, 1), l = R.range(.1, .34), x = R.range(-.16, .16), z = R.range(-.12, .12), dx = Math.cos(a) * .03, dz = Math.sin(a) * .03; p.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + Math.sin(a) * l, h, z + Math.cos(a) * l); for (let i = 0; i < 3; i++) n.push(0, 1, .25); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; })();
const flower = new Kit(); flower.add(G.cyl, '#3f7a24', [0, .5, 0], [.012, 1, .012]); for (let i = 0; i < 6; i++) flower.add(G.low, '#ffffff', [Math.cos(i / 6 * TAU) * .09, 1, Math.sin(i / 6 * TAU) * .09], [.055, .02, .055]); flower.add(G.low, '#ffcf3a', [0, 1.02, 0], [.05, .035, .05]); const flowerGeo = flower.geometry();
const sway = (mat, key) => { mat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = 'uniform float uTime; varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vH=position.y; transformed.x+=position.y*position.y*(.10*sin(uTime*1.7+instanceMatrix[3].x*.9+instanceMatrix[3].z)+.03*sin(uTime*4.1+instanceMatrix[3].x*3.));`);
  sh.fragmentShader = 'varying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.62+.6*clamp(vH,0.,1.);').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(-.15,1.,.45,0.)).xyz); vec3 nonPerturbedNormal=normal;'); }; mat.customProgramCacheKey = () => key; return mat; };
const bladeMat = sway(new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }), 'blade'), flowerMat = sway(new THREE.MeshStandardMaterial({ roughness: .7, vertexColors: true }), 'flower');

class Flat { // спільне для рівних опор
  constructor(scene, index, a, b) { this.scene = scene; this.index = index; this.a = a; this.b = b; this.len = b - a; this.half = this.len / 2; this.xt = a + this.half; this.loops = []; this.flat = true; this.group = new THREE.Group(); scene.add(this.group); this.own = []; }
  z() { return 0; } r() { return .5; } theta() { return 0; }
  surface(x, th, out, nrm) { if (nrm) nrm.set((this.y(x - .1) - this.y(x + .1)) / .2, 1, 0).normalize(); return out.set(x, this.y(x), th * .5); }
  hit() {} step() {} animate() {}
  dispose() { this.scene.remove(this.group); for (const o of this.own) { o.geometry?.dispose(); o.dispose?.(); if (o.userData?.mat) o.material.dispose(); } }
}
export function groundMesh(h, x0, x1, step, rows) { // сітка за функцією висоти
  const n = Math.round((x1 - x0) / step), p = [], nn = [], idx = [], e = .15; for (let i = 0; i <= n; i++) for (const z of rows) { const x = lerp(x0, x1, i / n); p.push(x, h(x, z), z); const a = (h(x - e, z) - h(x + e, z)) / (2 * e), b = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b); nn.push(a / l, 1 / l, b / l); }
  const m = rows.length; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const o = i * m + j; idx.push(o, o + m, o + 1, o + 1, o + m, o + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setIndex(idx); const o = new THREE.Mesh(g, groundMat); o.receiveShadow = true; o.frustumCulled = false; return o;
}
export function plants(list, kind) { // list: [x,y,z,розмір,колір]
  const m = new THREE.InstancedMesh(kind === 'flower' ? flowerGeo : blade, kind === 'flower' ? flowerMat : bladeMat, list.length), M = new THREE.Matrix4(), C = new THREE.Color(), q = new THREE.Quaternion(), R = rng(list.length); list.forEach(([x, y, z, s, c], i) => { M.compose(V(x, y, z), q.setFromAxisAngle(V(0, 1, 0), R() * 6), V(s, s, s)); m.setMatrixAt(i, M); m.setColorAt(i, C.set(c).multiplyScalar(R.range(.75, 1.2))); }); m.frustumCulled = false; m.receiveShadow = true; return m;
}
const GRASS = ['#7fa52c', '#95b53a', '#5f8f26', '#b3b646', '#86a83a'], PETAL = ['#fff6e8', '#ffb3c8', '#b7a0ff', '#ffd75a', '#8fc7ff', '#ff8f7a'];
export class Ground extends Flat {
  constructor(scene, index, a, gapL, gapR, theme) {
    super(scene, index, a, a + 30); const R = rng(index * 977 + 3), cl = a - gapL / 2, cr = this.b + gapR / 2;
    const dip = (x, z) => { const q = Math.sin(z * .25) * 1.1; return 1.5 * (smooth(2.5, 1, Math.abs(x - cl - q)) + smooth(2.5, 1, Math.abs(x - cr - q))); }; this.h = (x, z) => landH(x, z) - dip(x, z); this.y = x => landY(x);
    const rows = [12, 9, 7, 5.5, 4.5, 3.6, 2.8, 2.1, 1.5, 1, .5, 0, -.5, -1, -1.6, -2.3, -3.1, -4, -5, -6.5, -8.5, -11, -14, -18, -23, -29, -37, -48, -64, -90], g = groundMesh(this.h, cl, cr, .5, rows);
    const wy = landY(cr) - .62, wg = new THREE.PlaneGeometry(6.4, 110, 1, 40); wg.rotateX(-Math.PI / 2); const wp = wg.attributes.position; for (let i = 0; i < wp.count; i++) { const z = wp.getZ(i) - 42; wp.setXYZ(i, cr + wp.getX(i) + Math.sin(z * .25) * 1.1, landH(cr, z) - .62, z); } wg.computeVertexNormals(); const water = new THREE.Mesh(wg, waterMat); water.frustumCulled = false;
    const bl = [], fl = []; for (let i = 0; i < 1500; i++) { const near = i < 900, z = near ? R.range(-4.5, 3.4) : -R.range(4.5, 24), x = R.range(cl, cr); if (Math.abs(z) < (theme === 2 ? 1.25 : .62) || dip(x, z) > .5) continue; const s = (z > 0 ? R.range(.14, .30) : R.range(.28, .62)) * (near ? 1 : 1.5); bl.push([x, this.h(x, z) - .02, z, s, R.pick(GRASS)]); if (R() < (theme === 1 ? .24 : .08)) fl.push([x + .1, this.h(x, z) - .02, z, s * 1.05, R.pick(PETAL)]); }
    const A = plants(bl, 'blade'), B = plants(fl, 'flower'); this.group.add(g, water, A, B); this.own.push(g, water, A, B); this.own.splice(2, 2, { dispose: () => { A.dispose(); B.dispose(); } });
  }
}
/* дах довгого міського будинку */
const ROOFS = ['#a8492c', '#8f3f2b', '#4f6b6a', '#9a5a30', '#7a3a35'], WALLS = ['#d9b88a', '#c98f7a', '#b9c0a0', '#a9b4c4', '#e0cba0'];
const tileMat = new THREE.MeshStandardMaterial({ roughness: .75, vertexColors: true });
tileMat.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vW; attribute float aGlow; varying float vG;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vG=aGlow;');
  sh.fragmentShader = `varying vec3 vW; varying float vG; ${NOISE}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    if(vG<-.5){ float row=vW.z*3.4, r=floor(row), u=vW.x*3.2+mod(r,2.)*.5; float e=abs(fract(u)-.5)*2., t=fract(row*sign(vW.z)); diffuseColor.rgb*=(.62+.5*h21(vec2(floor(u),r)))*mix(.55,1.1,smoothstep(0.,.35,t))*mix(1.,.6,smoothstep(.75,1.,e)); }`).replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*max(vG,0.)*1.5;\n#include <opaque_fragment>'); };
export class Roof extends Flat {
  constructor(scene, index, a) {
    const R = rng(index * 613 + 11); super(scene, index, a, a + R.range(24, 30)); this.y0 = R.range(-.3, .9); this.y = () => this.y0;
    const k = new Kit(), x = this.xt, L = this.len + .5, y = this.y0, rc = ROOFS[index % 5], wc = WALLS[(index * 2) % 5], tilt = .62, D = 2.9;
    for (const s of [1, -1]) k.add(G.box, rc, [x, y - .09 - Math.sin(tilt) * D / 2, s * Math.cos(tilt) * D / 2], [L, .12, D], [s * tilt, 0, 0], -1);
    for (let i = a + .2; i < this.b; i += .62) k.add(G.cyl, rc, [i, y - .07, 0], [.13, .66, .13], [0, 0, Math.PI / 2 + .03]); // гребінь
    const zf = Math.cos(tilt) * D - .25, top = y - Math.sin(tilt) * D; k.add(G.box, wc, [x, top - 12, 0], [L - .5, 24, zf * 2]); k.add(G.box, '#f0e2c4', [x, top - .1, 0], [L - .1, .24, zf * 2 + .5]);
    for (let i = a + 1.4; i < this.b - .8; i += 2.3) for (let f = 0; f < 3; f++) { const on = R() < .6; k.add(G.box, '#f3e8d2', [i, top - 1.5 - f * 2.5, zf], [1.15, 1.6, .1]); k.add(G.box, on ? '#ffc765' : '#31455c', [i, top - 1.5 - f * 2.5, zf + .04], [.9, 1.35, .1], [0, 0, 0], on ? 1 : 0); k.add(G.box, '#f3e8d2', [i, top - 1.5 - f * 2.5, zf + .1], [.07, 1.35, .05]); }
    for (let i = a + 4 + R() * 3; i < this.b - 3; i += R.range(6, 10)) { const h = R.range(1.1, 1.7); k.add(G.box, '#9c5a42', [i, y - .2 + h / 2 - .3, -1.15], [.75, h + .6, .6]); k.add(G.box, '#e8d6b6', [i, y + h - .18, -1.15], [.92, .14, .78]); k.add(G.cyl, '#7b4434', [i, y + h + .05, -1.15], [.15, .4, .15]); this.smoke = [...this.smoke || [], V(i, y + h + .3, -1.15)]; }
    for (let i = a + 2.5; i < this.b - 2; i += R.range(6, 9)) { const z = 1.35; k.add(G.box, '#f0e2c4', [i, y - .95, z], [1.1, .95, .9]); k.add(G.gable, rc, [i, y - .5, z], [1.5, .6, 1.3]); k.add(G.box, '#ffca6a', [i, y - .95, z + .45], [.7, .62, .06], [0, 0, 0], 1); k.add(G.box, '#f0e2c4', [i, y - .95, z + .49], [.06, .62, .05]); }
    const geo = k.geometry(), m = new THREE.Mesh(geo, tileMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); this.own.push(m);
    // гірлянда ліхтариків над провулком
    const q = new Kit(); for (let i = 0; i <= 9; i++) { const u = i / 9; q.add(G.low, ['#ffd36a', '#ff9a6a', '#9fe0ff'][i % 3], [this.b + .2 + u * 5, y - .6 - Math.sin(u * Math.PI) * .9, -.9], .09, [0, 0, 0], 1.6); } const l = q.mesh(); l.castShadow = false; l.userData.mat = 1; this.group.add(l); this.own.push(l);
  }
}
export class SkyRoad extends Flat { constructor(scene, index, a) { super(scene, index, a, a + 1e5); this.xt = a + 15; this.y = x => 1.2 * Math.sin(x * .11) + .5 * Math.sin(x * .27 + 1); } }
