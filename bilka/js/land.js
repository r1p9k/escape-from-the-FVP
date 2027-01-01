// Опора для бігу не на гілці: земля з потічками, дахи міста й «небесна дорога» літачка.
// Мають той самий набір дій, що й гілка в route.js, тому рухи білки однакові всюди.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, uTime, NOISE, DAPPLE } from './common.js';
import { Kit, G } from './kit.js';
import { uMat, uMatN, MATS, MAT } from './tex.js';
import { plants, meadow } from './flora.js';
const TAU = Math.PI * 2, W = 190, w = k => TAU * k / W;
// рельєф повторюється з тим самим періодом, що й тло: хати й тини завжди стоять на землі
export const landY = x => .45 * Math.sin(w(3) * x) + .25 * Math.sin(w(7) * x + 1) + .07 * Math.sin(w(19) * x);
export const landH = (x, z) => landY(x) + (z > 0 ? -.045 * z * z : .016 * -z + .55 * Math.sin(w(5) * x + z * .13) * smooth(4, 20, -z));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });
groundMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, { uMat, uMatN }); sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
  sh.fragmentShader = `varying vec3 vW; ${NOISE}${DAPPLE}${MATS}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    // дві сітки різного розміру під кутом змішано за шумом: повтору не видно
    vec2 g1=vW.xz*.42,g2=mat2(.8,.6,-.6,.8)*vW.xz*.27+.37; float ga=vn(vW.xz*.45)*.6+vn(vW.xz*1.7)*.4, gm=smoothstep(.38,.62,ga); int t=thm();
    vec3 gr=mix(texture(uMat,vec3(g1,0.)).rgb,texture(uMat,vec3(g2,0.)).rgb,gm); gr=mix(gr,vec3(dot(gr,vec3(.4,.5,.1))),.35); vec3 tint=mix(vec3(.50,1.06,.26),vec3(.95,1.34,.34),vn(vW.xz*.22+4.)); if(t==14) tint*=vec3(1.18,.98,.80); if(t==35) tint*=vec3(.62,.82,.86); gr*=tint*mix(.72,1.12,ga);
    vec3 lv=texture(uMat,vec3(vW.xz*.36+.2,2.)).rgb*1.5; float lm=smoothstep(.60,.70,vn(vW.xz*.55+9.)*.75+vn(vW.xz*3.)*.25)*.85; if(t==35) lm*=.4; gr=mix(gr,lv,lm);
    vec2 gd=vW.xz*.5; vec3 ds=texture(uMat,vec3(gd,1.)).rgb, dn=texture(uMatN,vec3(gd,1.)).rgb; float wd=t==14?1.05:.48, pz=abs(vW.z+sin(vW.x*.3)*.12)+(vn(vW.xz*5.)-.5)*.35+(ga-.5)*.5, gk=smoothstep(wd-.12,wd+.22,pz+(dot(ds,vec3(.33))-.25)*.3);
    ds*=vec3(.70,.66,.62)*mix(1.,.72,smoothstep(.28,.0,abs(abs(vW.z)-wd*.55))*.6); diffuseColor.rgb=mix(ds,gr,gk)*dapple(vW.xz); vec2 gn=mix(dn.rg,mix(texture(uMatN,vec3(g1,0.)).rg,texture(uMatN,vec3(vW.xz*.36+.2,2.)).rg,lm),gk)*2.-1.;`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bumpN(normal,-vViewPosition,dFdx(g1),dFdy(g1),gn*1.3);');
};
const waterMat = new THREE.MeshStandardMaterial({ color: '#16343a', roughness: .06, metalness: .0, transparent: true, opacity: .93, envMapIntensity: 3 });
waterMat.onBeforeCompile = sh => { sh.uniforms.uTime = uTime; sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
  sh.fragmentShader = `varying vec3 vW; uniform float uTime; ${NOISE} float wh(vec2 p){ return vn(vec2(p.x*2.6,p.y*1.3-uTime*1.3))*.6+vn(vec2(p.x*6.+2.,p.y*3.2-uTime*2.1))*.3+vn(p*9.-uTime*.9)*.1; }\n` + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>\n{ float f=wh(vW.xz); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.86,.86),smoothstep(.64,.80,f)*.35); }`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e=.04,h=wh(vW.xz); normal=normalize((viewMatrix*vec4(normalize(vec3((h-wh(vW.xz+vec2(e,0.)))*2.2,1.,(h-wh(vW.xz+vec2(0.,e)))*2.2)),0.)).xyz); }'); };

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
export class Ground extends Flat {
  constructor(scene, index, a, gapL, gapR, theme) {
    super(scene, index, a, a + 30); const R = rng(index * 977 + 3), cl = a - gapL / 2, cr = this.b + gapR / 2;
    const dip = (x, z) => { const q = Math.sin(z * .25) * 1.1; return 1.5 * (smooth(2.5, 1, Math.abs(x - cl - q)) + smooth(2.5, 1, Math.abs(x - cr - q))); }; this.h = (x, z) => landH(x, z) - dip(x, z); this.y = x => landY(x);
    const rows = [12, 9, 7, 5.5, 4.5, 3.6, 2.8, 2.1, 1.5, 1, .5, 0, -.5, -1, -1.6, -2.3, -3.1, -4, -5, -6.5, -8.5, -11, -14, -18, -23, -29, -37, -48, -64, -90], g = groundMesh(this.h, cl, cr, .5, rows);
    const wy = landY(cr) - .62, wg = new THREE.PlaneGeometry(6.4, 110, 1, 40); wg.rotateX(-Math.PI / 2); const wp = wg.attributes.position; for (let i = 0; i < wp.count; i++) { const z = wp.getZ(i) - 42; wp.setXYZ(i, cr + wp.getX(i) + Math.sin(z * .25) * 1.1, landH(cr, z) - .62, z); } wg.computeVertexNormals(); const water = new THREE.Mesh(wg, waterMat); water.frustumCulled = false;
    const A = plants(meadow(R, 1350, cl, cr, this.h, (x, z) => dip(x, z) > .55, { near: theme === 2 ? 1.2 : .6, flowers: theme === 1 ? .2 : .1, front: 6.2 })), reeds = []; for (let i = 0; i < 26; i++) { const z = R.range(-9, 2.6), q = Math.sin(z * .25) * 1.1, x = cr + q - R.range(1.5, 2.3); if (Math.abs(z) > .8) reeds.push([x, this.h(x, z) - .04, z, R.range(.5, 1), R.pick([10, 3, 7, 4]), '#ffffff']); } const B = plants(reeds);
    this.group.add(g, water, A, B); this.own.push(g, water, { dispose: () => { A.dispose(); B.dispose(); } });
  }
}
/* дах довгого міського будинку */
const ROOFS = ['#9c5a42', '#86503e', '#5d7070', '#96643f', '#7a4c44'], WALLS = ['#d9b88a', '#c98f7a', '#b9c0a0', '#a9b4c4', '#e0cba0'];
export class Roof extends Flat {
  constructor(scene, index, a) {
    const R = rng(index * 613 + 11); super(scene, index, a, a + R.range(24, 30)); this.y0 = R.range(-.3, .9); this.y = () => this.y0;
    const k = new Kit(), x = this.xt, L = this.len + .5, y = this.y0, rc = ROOFS[index % 5], wc = WALLS[(index * 2) % 5], tilt = .62, D = 2.9;
    const zf = Math.cos(tilt) * D - .25, top = y - Math.sin(tilt) * D;
    k.mat(MAT.tile, 1.5); for (const s of [1, -1]) k.add(G.box, rc, [x, y - .09 - Math.sin(tilt) * D / 2, s * Math.cos(tilt) * D / 2], [L, .12, D], [s * tilt, 0, 0]);
    k.mat(MAT.tile, 3); for (let i = a + .2; i < this.b; i += .5) k.add(G.cyl, rc, [i, y - .07, 0], [.13, .56, .13], [0, 0, Math.PI / 2 + .05]); // гребінь
    k.mat(MAT.plaster, 3); k.ao = (X, Y) => 1 - .75 * smooth(top - 1.1, top - .1, Y); k.add(G.wall, wc, [x, top - 12, 0], [L - .5, 24, zf * 2]); k.ao = null; k.add(G.box, '#e6d6b6', [x, top - .1, 0], [L - .1, .2, zf * 2 + .5]).add(G.box, '#e6d6b6', [x, top - .3, 0], [L - .3, .14, zf * 2 + .3]);
    for (let i = a + 1.4; i < this.b - .8; i += 2.3) for (let f = 0; f < 3; f++) { const on = R() < .6, Y = top - 1.6 - f * 2.5; k.mat(MAT.plaster, 2).add(G.box, '#e9dcc2', [i, Y, zf], [1.2, 1.66, .12]).add(G.box, '#e9dcc2', [i, Y - .86, zf + .06], [1.4, .1, .26]).add(G.box, '#e9dcc2', [i, Y + .9, zf + .05], [1.4, .14, .22]); k.mat().add(G.box, on ? '#ffbf5c' : '#1c2c40', [i, Y, zf + .035], [.9, 1.35, .1], [0, 0, 0], on ? 1.05 : 0); k.mat(MAT.wood, 2).add(G.box, '#dccbaa', [i, Y, zf + .1], [.07, 1.35, .05]).add(G.box, '#dccbaa', [i, Y + .2, zf + .1], [.9, .06, .05]); }
    for (let i = a + 4 + R() * 3; i < this.b - 3; i += R.range(6, 10)) { const h = R.range(1.1, 1.7); k.mat(MAT.brick, 1.3).add(G.box, '#8a4a36', [i, y - .2 + h / 2 - .3, -1.15], [.75, h + .6, .6]); k.mat(MAT.stone, 2).add(G.box, '#c9b797', [i, y + h - .18, -1.15], [.92, .14, .78]); k.mat(MAT.tile, 2).add(G.cyl, '#7b4434', [i, y + h + .05, -1.15], [.15, .4, .15]); this.smoke = [...this.smoke || [], V(i, y + h + .3, -1.15)]; }
    for (let i = a + 2.5; i < this.b - 2; i += R.range(6, 9)) { const z = 1.35; k.mat(MAT.plaster, 2).add(G.box, '#e9dcc2', [i, y - .95, z], [1.1, .95, .9]); k.mat(MAT.tile, 1.5).add(G.gable, rc, [i, y - .5, z], [1.5, .6, 1.3]); k.mat().add(G.box, '#ffc062', [i, y - .95, z + .45], [.7, .62, .06], [0, 0, 0], 1.05); k.mat(MAT.wood, 2).add(G.box, '#dccbaa', [i, y - .95, z + .49], [.06, .62, .05]).add(G.box, '#dccbaa', [i, y - 1.3, z + .5], [.9, .08, .14]); }
    const m = k.mesh(); m.frustumCulled = false; m.userData.mat = 1; this.group.add(m); this.own.push(m);
    // гірлянда ліхтариків над провулком
    const q = new Kit(); for (let i = 0; i <= 9; i++) { const u = i / 9; q.add(G.low, ['#ffd36a', '#ff9a6a', '#9fe0ff'][i % 3], [this.b + .2 + u * 5, y - .6 - Math.sin(u * Math.PI) * .9, -.9], .09, [0, 0, 0], 1.6); } const l = q.mesh(); l.castShadow = false; l.userData.mat = 1; this.group.add(l); this.own.push(l);
  }
}
export class SkyRoad extends Flat { constructor(scene, index, a) { super(scene, index, a, a + 1e5); this.xt = a + 15; this.y = x => 1.2 * Math.sin(x * .11) + .5 * Math.sin(x * .27 + 1); } }
