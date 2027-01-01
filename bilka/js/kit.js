// Конструктор речей: шматки з кольором і матеріалом зливаються в одну геометрію, тож малюються одним викликом.
import * as THREE from 'three';
import { uDim } from './themes.js';
import { uMat, uMatN, MATS } from './tex.js';
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color(), T = new THREE.Vector3(), V2 = (x, y) => new THREE.Vector2(x, y);
export const uCam = { value: new THREE.Vector3() }; // справжня камера: у проході тіней cameraPosition належить світлу
const prism = turn => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); if (turn) g.rotateY(Math.PI / 2); return g; };
// солом'яна стріха: м'яка опукла форма зі схилами на всі чотири боки й товстим закругленим краєм
const thatch = () => { const n = 40, m = 28, p = [], i = []; const h = (u, v) => { const a = Math.abs(v), b = Math.max(0, (Math.abs(u) - .42) / .58), q = Math.pow(Math.pow(a, 2.6) + Math.pow(b, 2.6), 1 / 2.6); return 1 - Math.pow(q, 1.12); };
  for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) { const U = a / n * 2 - 1, W = b / m * 2 - 1, u = Math.sign(U) * Math.min(1, Math.abs(U) * 1.09), v = Math.sign(W) * Math.min(1, Math.abs(W) * 1.12), ex = Math.max(0, Math.abs(U) * 1.09 - 1) / .09, ez = Math.max(0, Math.abs(W) * 1.12 - 1) / .12, e = Math.max(ex, ez); p.push((u * (1 - .07 * (ex * ex))) * .5, h(u, v) - .17 * Math.sqrt(e) + .006 * Math.sin(u * 40), (v * (1 - .16 * (ez * ez))) * .5); if (a && b) { const o = a * (m + 1) + b, k = o - m - 1; i.push(k - 1, k, o - 1, k, o, o - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return g; };
const lathe = (pts, n = 18) => new THREE.LatheGeometry(pts.map(q => V2(...q)), n);
const sunflower = () => { const p = [], i = []; for (let r = 0; r < 2; r++) for (let k = 0; k < 15; k++) { const a = (k + r * .5) / 15 * 6.283, c = Math.cos(a), s = Math.sin(a), o = p.length / 3, L = r ? .86 : 1, w = .13, z = r * .03; p.push(c * .3, s * .3, z, c * .68 - s * w, s * .68 + c * w, z + .07, c * L, s * L, z - .04, c * .68 + s * w, s * .68 - c * w, z + .07); i.push(o, o + 3, o + 1, o + 1, o + 3, o + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return g; };
const leaf = () => { const n = 16, p = [], i = []; for (let k = 0; k <= n; k++) { const t = k / n, j = Math.max(0, (t - .1) / .9), w = .02 + .36 * Math.pow(Math.sin(Math.PI * Math.pow(j, .8)), .75) * (.6 + .4 * Math.abs(Math.sin(j * 11 + .35))); for (const s of [-1, 0, 1]) p.push(t, -.16 * t * t + Math.abs(s) * w * .3, s * w); if (k) for (let q = 0; q < 2; q++) { const a = (k - 1) * 3 + q, b = a + 3; i.push(a, a + 1, b, a + 1, b + 1, b); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return g; };
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1), wall: new THREE.BoxGeometry(1, 1, 1, 6, 10, 2), ball: new THREE.SphereGeometry(1, 24, 16), low: new THREE.SphereGeometry(1, 10, 8), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 14), tor: new THREE.TorusGeometry(1, .22, 10, 24), roof: prism(true), gable: prism(false), thatch: thatch(), sun: sunflower(), leaf: leaf(),
  pot: lathe([[0, 0], [.55, 0], [.62, .05], [.95, .42], [.98, .62], [.7, .88], [.55, .98], [.6, 1.12], [.72, 1.2], [.66, 1.2], [.5, 1.02]]), stack: lathe([[0, 0], [.9, 0], [1, .12], [.98, .4], [.8, .72], [.45, .95], [.16, 1.05], [.05, 1.16], [0, 1.18]], 26), cap: lathe([[0, 0], [.5, .02], [.92, -.06], [1, 0], [.96, .2], [.72, .52], [.38, .7], [0, .76]], 26),
};
const head = 'attribute float aGlow,aO; attribute vec2 aM; attribute vec3 aL,aN; varying vec4 vK; varying float vMs; varying vec3 vL,vN3;\n', pass = '#include <begin_vertex>\nvK=vec4(aGlow,aO,aM.x,0.); vMs=aM.y; vL=aL; vN3=aN;';
function shade(sh, dim) { // матеріал і потертість, нахил, світіння
  Object.assign(sh.uniforms, { uMat, uMatN, uDim }); sh.fragmentShader = `varying vec4 vK; varying float vMs; varying vec3 vL,vN3; uniform vec3 uDim; ${MATS} vec2 kux,kuy; vec4 knm;\n` + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      knm=vec4(.5,.5,.8,0.); if(vK.z>-.5){ vec3 a=abs(vN3),q=vL*vMs,X=dFdx(q),Y=dFdy(q); vec2 uv; if(a.y>a.x&&a.y>a.z){ uv=q.xz; kux=X.xz; kuy=Y.xz; } else if(a.x>a.z){ uv=q.zy; kux=X.zy; kuy=Y.zy; } else { uv=q.xy; kux=X.xy; kuy=Y.xy; }
        float l=floor(vK.z+.5); vec3 t=textureGrad(uMat,vec3(uv,l),kux,kuy).rgb; knm=vec4(textureGrad(uMatN,vec3(uv,l),kux,kuy).rgb,1.); diffuseColor.rgb*=min(t/MEAN[int(l)],vec3(3.)); }
      diffuseColor.rgb*=mix(vec3(.42,.40,.46),vec3(1.),vK.y)*mix(.55,1.,vK.y)${dim ? '*min(uDim*1.7,vec3(1.))' : ''};`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(knm.a>.5) roughnessFactor=clamp(knm.b*1.05,.3,1.);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(knm.a>.5) normal=bumpN(normal,-vViewPosition,kux,kuy,(knm.rg*2.-1.)*1.15*faceDirection);')
    .replace('#include <opaque_fragment>', '{ float gw=min(vK.x,1.)*.9; outgoingLight=mix(outgoingLight,vColor.rgb*vK.x*mix(1.15,2.2,smoothstep(1.,1.5,vK.x)),gw); }\n#include <opaque_fragment>');
}
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.x = []; this.i = []; this.o = []; this.mm = []; this.l = []; this.ln = []; this.cx = 0; this.k = 0; this.ao = null; this.mat(); }
  mat(id = -1, size = 1) { this.m = id; this.ms = 1 / size; return this; } // матеріал наступних шматків і розмір одного повтору
  // форма, колір, місце, розмір, поворот, світіння
  add(geo, col, p, s = 1, r = [0, 0, 0], glow = 0) {
    M.compose(P.set(...p), Q.setFromEuler(E.set(...r)), typeof s === 'number' ? S.setScalar(s) : S.set(...s)); N3.getNormalMatrix(M); C.set(col); const o = this.p.length / 3, a = geo.attributes.position, b = geo.attributes.normal, sh = (this.k++ * .37) % 7;
    for (let i = 0; i < a.count; i++) { T.fromBufferAttribute(a, i); this.l.push(T.x * S.x + sh, T.y * S.y + sh * 1.7, T.z * S.z + sh); T.applyMatrix4(M); this.p.push(T.x, T.y, T.z); this.o.push(this.ao ? this.ao(T.x, T.y, T.z) : 1); T.fromBufferAttribute(b, i); this.ln.push(T.x, T.y, T.z); T.applyMatrix3(N3).normalize(); this.n.push(T.x, T.y, T.z); this.c.push(C.r, C.g, C.b); this.g.push(glow); this.x.push(this.cx); this.mm.push(this.m, this.ms); }
    if (geo.index) for (const k of geo.index.array) this.i.push(o + k); else for (let i = 0; i < a.count; i++) this.i.push(o + i); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aGlow', this.g, 1); f('aO', this.o, 1); f('aM', this.mm, 2); f('aL', this.l, 3); f('aN', this.ln, 3); f('aX', this.x, 1); g.setIndex(this.i); return g; }
  // предмет переднього плану
  mesh(rough = .8) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { sh.vertexShader = head + sh.vertexShader.replace('#include <begin_vertex>', pass); shade(sh); }; m.customProgramCacheKey = () => 'kit';
    const o = new THREE.Mesh(this.geometry(), m); o.castShadow = o.receiveShadow = true; return o;
  }
  // нескінченне тло: групи з однаковим cx загортаються навколо камери; світло й тіні такі самі, як на передньому плані
  backdrop(W) {
    const wrap = `transformed.x+=mod(aX-uCam.x+${W / 2}.,${W}.)-${W / 2}.+uCam.x-aX;`, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }), d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { sh.uniforms.uCam = uCam; sh.vertexShader = 'attribute float aX; uniform vec3 uCam;\n' + head + sh.vertexShader.replace('#include <begin_vertex>', pass + wrap); shade(sh, true); }; m.customProgramCacheKey = () => 'kitwrap';
    d.onBeforeCompile = sh => { sh.uniforms.uCam = uCam; sh.vertexShader = 'attribute float aX; uniform vec3 uCam;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + wrap); }; d.customProgramCacheKey = () => 'kitwrapd';
    const o = new THREE.Mesh(this.geometry(), m); o.customDepthMaterial = d; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o;
  }
}
