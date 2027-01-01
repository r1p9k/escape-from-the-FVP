// Конструктор простих речей: шматки з кольором зливаються в одну геометрію, тож малюються одним викликом.
import * as THREE from 'three';
import { uTheme, uDim } from './themes.js';
import { NOISE, SKY, uTime } from './common.js';
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color(), T = new THREE.Vector3();
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 20, 14), low: new THREE.SphereGeometry(1, 10, 8), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 14), tor: new THREE.TorusGeometry(1, .22, 8, 20),
  roof: (() => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); g.rotateY(Math.PI / 2); return g; })(), // двосхилий дах уздовж X
  gable: (() => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(0, 1); const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -.5); return g; })(), // причілок до глядача
};
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.x = []; this.i = []; this.cx = 0; }
  // форма, колір, місце, розмір, поворот, світіння
  add(geo, col, p, s = 1, r = [0, 0, 0], glow = 0) {
    M.compose(P.set(...p), Q.setFromEuler(E.set(...r)), typeof s === 'number' ? S.setScalar(s) : S.set(...s)); N3.getNormalMatrix(M); C.set(col); const o = this.p.length / 3, a = geo.attributes.position, b = geo.attributes.normal;
    for (let i = 0; i < a.count; i++) { T.fromBufferAttribute(a, i).applyMatrix4(M); this.p.push(T.x, T.y, T.z); T.fromBufferAttribute(b, i).applyMatrix3(N3).normalize(); this.n.push(T.x, T.y, T.z); this.c.push(C.r, C.g, C.b); this.g.push(glow); this.x.push(this.cx); }
    if (geo.index) for (const k of geo.index.array) this.i.push(o + k); else for (let i = 0; i < a.count; i++) this.i.push(o + i); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aGlow', this.g, 1); f('aX', this.x, 1); g.setIndex(this.i); return g; }
  // предмет переднього плану: звичайне світло й тіні
  mesh(rough = .8) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough });
    m.onBeforeCompile = sh => { sh.vertexShader = 'attribute float aGlow; varying float vG;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aGlow;'); sh.fragmentShader = 'varying float vG;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vG;\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'kit';
    const o = new THREE.Mesh(this.geometry(), m); o.castShadow = o.receiveShadow = true; return o;
  }
  // нескінченне тло: групи з однаковим cx загортаються навколо камери
  backdrop(WRAP) {
    const o = new THREE.Mesh(this.geometry(), new THREE.ShaderMaterial({ uniforms: { uTime, fogDensity: uTheme, uDim }, vertexColors: true,
      vertexShader: `attribute float aGlow,aX; varying vec3 vRel,vN,vC,vW; varying float vG; ${WRAP} void main(){ vec3 w=position; w.x+=wrapX(aX)-aX; vN=normal; vC=color; vG=aGlow; vW=position; vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform vec3 uDim; uniform float uTime; varying vec3 vRel,vN,vC,vW; varying float vG; ${NOISE}${SKY}
        void main(){ vec3 n=normalize(vN); float key=max(dot(n,normalize(vec3(-.45,.5,.7))),0.),up=n.y*.5+.5;
          float d=vn(vW.xy*1.7+vW.z)*.6+vn(vW.xy*vec2(7.,5.)+vW.z*3.)*.4; vec3 c=vC*(.80+.36*d)*(vec3(.42,.48,.56)*(.6+.6*up)+key*vec3(1.05,.88,.66));
          c+=vC*pow(1.-abs(dot(n,normalize(vRel))),3.)*max(dot(n,SUN)+.3,0.)*vec3(1.,.66,.35)*.5;
          c=applyFog(c*(uDim*1.5),vRel); c=mix(c,vC*vG*(.9+.1*sin(uTime*1.3+vW.x*2.)),min(vG,1.)*exp(-length(vRel)*.012)); gl_FragColor=vec4(c,1.); }` }));
    o.frustumCulled = false; return o;
  }
}
