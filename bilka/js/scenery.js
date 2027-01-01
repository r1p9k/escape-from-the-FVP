// Тло місцевостей: село, місто, хмари, святкова галявина. Кожне — один виклик малювання.
import * as THREE from 'three';
import { rng, uTime, NOISE, SKY } from './common.js';
import { uTheme } from './themes.js';
import { Kit, G } from './kit.js';
import { landH, landY } from './land.js';
const W = 190, WRAP = `float wrapX(float x){ return mod(x-cameraPosition.x+${W / 2}.,${W}.)-${W / 2}.+cameraPosition.x; }`, TAU = Math.PI * 2;

function village() {
  const k = new Kit(), R = rng(8), Y = (x, z) => landH(x, z);
  const hut = (x, z, s, i) => { k.cx = x; const y = Y(x, z) - .2, L = R.range(4.2, 5.6) * s, H = 2.1 * s, D = 3.1 * s, straw = i % 3 !== 1, rc = straw ? '#b8893f' : '#9a4a32', tr = ['#2f6fa8', '#3d8a6a', '#a8402f'][i % 3];
    k.add(G.box, '#f4ecdc', [x, y + H / 2, z], [L, H, D]); k.add(G.box, tr, [x, y + .22 * s, z], [L + .06, .44 * s, D + .06]); k.add(G.roof, rc, [x, y + H - .12, z], [L + 1, 2.3 * s, D + 1.5]); k.add(G.box, '#8a6030', [x, y + H + 2.15 * s, z], [L + 1.1, .16 * s, .3 * s]);
    k.add(G.box, '#8d5a30', [x - L * .1, y + .85 * s, z + D / 2], [.85 * s, 1.7 * s, .12]); k.add(G.box, tr, [x - L * .1, y + 1.74 * s, z + D / 2], [1.05 * s, .1, .16]);
    for (const o of [-.34, .2, .39]) { const X = x + o * L; k.add(G.box, tr, [X, y + 1.2 * s, z + D / 2], [.86 * s, .92 * s, .1]); k.add(G.box, '#ffcf70', [X, y + 1.2 * s, z + D / 2 + .05], [.62 * s, .68 * s, .08], [0, 0, 0], .95); k.add(G.box, '#fff6e6', [X, y + 1.2 * s, z + D / 2 + .1], [.05, .7 * s, .04]); k.add(G.box, '#fff6e6', [X, y + 1.2 * s, z + D / 2 + .1], [.64 * s, .05, .04]); }
    k.add(G.box, '#efe3cc', [x + L * .28, y + H + 1.9 * s, z - .2], [.55 * s, 1.5 * s, .55 * s]);
    for (let j = 0; j < 7; j++) { const X = x + L / 2 + .8 + j * .42, Z = z + D / 2 + .7 + R(), h = R.range(1.5, 2.4), y2 = Y(X, Z); k.add(G.cyl, '#4d7a2a', [X, y2 + h / 2, Z], [.035, h, .035]); k.add(G.cyl, '#f5b81e', [X, y2 + h, Z + .06], [.30, .05, .30], [1.25, 0, 0]); k.add(G.cyl, '#5a3418', [X, y2 + h, Z + .1], [.15, .06, .15], [1.25, 0, 0]); k.add(G.low, '#5d8f2c', [X + .15, y2 + h * .55, Z], [.2, .05, .1]); } };
  for (let i = 0; i < 12; i++) hut(i * W / 12 + R.range(-2, 2), -9 - (i % 3) * 5.5 - R() * 2, 1.05 + (i % 3) * .12, i);
  for (let i = 0; i < 10; i++) { const x = i * W / 10 + 6, z = -5.6 - R() * 3; k.cx = x; const y = Y(x, z); k.add(G.ball, '#c79a45', [x, y + .8, z], [1.15, 1.3, 1.1]); k.add(G.cone, '#b88a38', [x, y + 2, z], [.9, 1.2, .9]); }
  for (let i = 0; i < 4; i++) { const x = i * W / 4 + 20, z = -6.4; k.cx = x; const y = Y(x, z); k.add(G.cyl, '#8f8a80', [x, y + .5, z], [.75, 1, .75]); for (const s of [-1, 1]) k.add(G.cyl, '#7a5230', [x + s * .8, y + 1.2, z], [.07, 2.4, .07]); k.add(G.roof, '#a1502f', [x, y + 2.3, z], [2.3, .7, 1.7]); k.add(G.cyl, '#6a4526', [x, y + 1.75, z], [.09, 1.6, .09], [0, 0, Math.PI / 2]); k.add(G.cyl, '#8a6a48', [x, y + 1.15, z], [.2, .32, .2]); }
  // вітряк
  for (const x of [45, 140]) { const z = -34, y = Y(x, z); k.cx = x; k.add(G.cyl, '#8b6844', [x, y + 4, z], [1.9, 8, 1.9]); k.add(G.cone, '#6a4a30', [x, y + 9, z], [2.4, 2.4, 2.4]); for (let j = 0; j < 4; j++) k.add(G.box, '#e6d5b2', [x + Math.cos(j * TAU / 4 + .5) * 3, y + 7.4 + Math.sin(j * TAU / 4 + .5) * 3, z + 2.3], [5.4, 1.1, .1], [0, 0, j * TAU / 4 + .5]); }
  // тин уздовж дороги: кілки з лозою й глечики
  for (let i = 0; i < 24; i++) { const x0 = i * W / 24; if (i % 6 === 5) continue; for (let j = 0; j < 6; j++) { const x = x0 + j * 1.15, z = -2.9; k.cx = x; const y = Y(x, z); k.add(G.cyl, '#6f4d2e', [x, y + .55, z], [.06, 1.25 + (j % 2) * .15, .06]); for (let q = 0; q < 4; q++) k.add(G.cyl, q % 2 ? '#8d683f' : '#7b5833', [x + .55, y + .25 + q * .22, z + (q % 2 ? .05 : -.05)], [.055, 1.2, .055], [0, 0, Math.PI / 2]); if ((i * 7 + j) % 9 === 0) { k.add(G.ball, '#b4562f', [x, y + 1.3, z], [.19, .2, .19]); k.add(G.cyl, '#c96a3c', [x, y + 1.13, z], [.12, .12, .12]); } } }
  return k.backdrop(WRAP);
}
function city() {
  const k = new Kit(), R = rng(21), walls = ['#d8a878', '#c77f68', '#a9b38f', '#90a2ba', '#e0c48e', '#b98aa0', '#cfc3ae'], roofs = ['#8a3a28', '#703328', '#47605f', '#5a3a44'];
  for (const [z, n, h0, h1, s] of [[-9.5, 30, -3.2, 1.6, 1], [-19, 26, -1, 4.5, 1.15], [-33, 22, 1, 8, 1.4]]) for (let i = 0; i < n; i++) {
    const w = W / n, x = (i + .5) * w, L = w * .97, top = R.range(h0, h1), c = R.pick(walls), rc = R.pick(roofs), D = 4; k.cx = x; k.add(G.box, c, [x, top - 13, z], [L, 26, D]); k.add(G.box, '#efe0c2', [x, top - .05, z + .1], [L, .28, D]);
    const t = i % 4; if (t === 0) k.add(G.gable, rc, [x, top, z], [L, 2.8 * s, D]); else if (t === 1) { k.add(G.roof, rc, [x, top, z], [L, 2.3 * s, D + .3]); k.add(G.box, '#efe0c2', [x, top + .8, z + 1.5], [1.1, 1, .8]); k.add(G.box, '#ffc765', [x, top + .8, z + 1.95], [.6, .65, .1], [0, 0, 0], .9); } else if (t === 2) { for (let q = 0; q < 4; q++) k.add(G.box, c, [x, top + .3 + q * .55, z + D / 2 - .2], [L * (1 - q * .24), .6, .4]); k.add(G.roof, rc, [x, top, z - .4], [L, 2 * s, D - 1]); } else { k.add(G.roof, rc, [x, top, z], [L, 1.7 * s, D + .3]); k.add(G.box, '#8c5040', [x + L * .25, top + 1.6 * s, z], [.6, 1.5, .6]); }
    const cols = Math.max(2, Math.floor(L / 1.8)); for (let a = 0; a < cols; a++) for (let f = 0; f < 4; f++) { const X = x + ((a + .5) / cols - .5) * L * .9, Yy = top - 1.5 - f * 2.4, on = R() < .48; k.add(G.box, '#eadcc0', [X, Yy, z + D / 2], [1.02, 1.5, .1]); k.add(G.box, on ? R.pick(['#ffc15a', '#ffd88a', '#ffab4f']) : '#2c3c56', [X, Yy, z + D / 2 + .05], [.76, 1.22, .08], [0, 0, 0], on ? .95 : 0); }
  }
  for (const [x, z, h] of [[30, -26, 9], [95, -40, 15], [150, -27, 10]]) { k.cx = x; k.add(G.box, '#c9a982', [x, h - 16, z], [3.4, 32, 3.4]); k.add(G.cyl, '#f6e6b8', [x, h - 2, z + 1.75], [1.1, .1, 1.1], [Math.PI / 2, 0, 0], .9); k.add(G.box, '#3a2a20', [x, h - 1.65, z + 1.84], [.1, .8, .05]); k.add(G.box, '#3a2a20', [x + .25, h - 2, z + 1.84], [.6, .1, .05]); k.add(G.box, '#efe0c2', [x, h, z], [4, .4, 4]); k.add(G.ball, '#4f8378', [x, h + 1, z], [1.7, 1.7, 1.7]); k.add(G.cone, '#4f8378', [x, h + 4, z], [.5, 4, .5]); k.add(G.ball, '#ffd36a', [x, h + 6.1, z], .2, [0, 0, 0], .6); }
  return k.backdrop(WRAP);
}
function party() { // стовпчики з гірляндами, прапорці, столи з частуванням
  const k = new Kit(), cols = ['#ffd15a', '#ff8a5c', '#8fe0c8', '#ff9fc0', '#a9c4ff'], n = 20, D = W / n;
  for (let i = 0; i < n; i++) { const x = i * D, z = -2.7, x2 = x + D, y = landH(x, z), y2 = landH(x2, z); k.cx = x + D / 2; k.add(G.cyl, '#7a5230', [x, y + 1.35, z], [.07, 2.9, .07]); k.add(G.ball, '#ffd15a', [x, y + 2.9, z], .15, [0, 0, 0], 1.5);
    for (let j = 1; j < 16; j++) { const u = j / 16, X = x + D * u, Yy = (y + 2.8) * (1 - u) + (y2 + 2.8) * u - Math.sin(u * Math.PI) * .8; if (j % 2) k.add(G.ball, cols[(i + j >> 1) % 5], [X, Yy - .07, z], [.11, .14, .11], [0, 0, 0], 1.5); else k.add(G.cone, cols[(i * 3 + j) % 5], [X, Yy - .18, z], [.15, .34, .02], [Math.PI, 0, 0], .15); k.add(G.cyl, '#3a2c22', [X, Yy + .06, z], [.012, D / 16 + .05, .012], [0, 0, Math.PI / 2]); }
    if (i % 4 === 1) { const X = x + D / 2, Z = -4.2, Yy = landH(X, Z); k.add(G.cyl, '#9a6a3a', [X, Yy + .6, Z], [1.3, .14, .8]); k.add(G.cyl, '#7a5230', [X, Yy + .3, Z], [.25, .6, .25]); k.add(G.ball, '#d8402f', [X - .5, Yy + .8, Z], .16); k.add(G.ball, '#e8a51e', [X - .2, Yy + .8, Z + .2], .15); k.add(G.cyl, '#f4e3c0', [X + .45, Yy + .85, Z], [.28, .34, .28]); k.add(G.ball, '#c42a4a', [X + .45, Yy + 1.08, Z], .09); }
    if (i % 3 === 0) { const X = x + 3, Z = -6.5 - i % 5, Yy = landH(X, Z); k.add(G.cyl, '#f1e2c8', [X, Yy + .8, Z], [.5, 1.7, .5]); k.add(G.ball, i % 2 ? '#c8402e' : '#d98a2c', [X, Yy + 1.7, Z], [1.35, .85, 1.35]); k.add(G.box, '#ffcf70', [X, Yy + .95, Z + .48], [.34, .4, .1], [0, 0, 0], 1.1); for (let q = 0; q < 6; q++) k.add(G.low, '#fff4e2', [X + Math.cos(q * 1.1) * 1, Yy + 2.05, Z + Math.sin(q * 1.1) * .9], .15); } }
  return k.backdrop(WRAP);
}
function clouds() {
  const R = rng(4), p = [], g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.attributes.position = q.attributes.position;
  for (let i = 0; i < 40; i++) { const low = i % 3, z = -R.range(low ? 9 : 16, 70); p.push([R() * W, low ? R.range(-16, -6.5) + z * .05 : R.range(1, 13), z, R.range(3, 6.5) * (1 - z * .018)]); } p.sort((a, b) => a[2] - b[2]);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(p.flat()), 4)); g.instanceCount = p.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime, fogDensity: uTheme }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aP; varying vec2 u; varying vec3 vRel; varying float s; ${WRAP} void main(){ u=position.xy; s=aP.x; vec3 w=vec3(wrapX(aP.x)+position.x*aP.w*1.9,aP.y+position.y*aP.w,aP.z); vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying vec2 u; varying vec3 vRel; varying float s; uniform float uTime; ${NOISE}${SKY}
      float den(vec2 q){ float n=vn(q*1.5+s)*.5+vn(q*3.1+s*2.)*.3+vn(q*7.+s*3.+uTime*.02)*.2; float b=1.-length(vec2(q.x,q.y*1.25+(q.y<0.?q.y*.9:0.))); return b*1.25+(n-.5)*1.5; }
      void main(){ float d=den(u), a=smoothstep(.12,.55,d)*smoothstep(1.,.8,max(abs(u.x),abs(u.y))); if(a<.01) discard; float l=clamp(.55+(d-den(u+vec2(.10,.16)))*1.1+u.y*.35,0.,1.);
        vec3 c=mix(vec3(.34,.40,.64),vec3(.98,.84,.76),l); c+=vec3(.9,.45,.25)*pow(max(dot(normalize(vRel),SUN),0.),6.)*.35; gl_FragColor=vec4(mix(c,applyFog(c,vRel),.55),a*.95); }` }));
  m.frustumCulled = false; m.renderOrder = 2; return m;
}
export class Scenery { // тло будується, коли знадобиться вперше
  constructor(scene) { this.scene = scene; this.made = {}; }
  show(t) { const F = { 2: village, 3: clouds, 4: city, 5: party }[t]; for (const k in this.made) this.made[k].visible = +k === t; if (F && !this.made[t]) { this.scene.add(this.made[t] = F()); } }
}
