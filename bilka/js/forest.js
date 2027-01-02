// Тло: небо з Карпатами, нескінченний ліс, промені, пилок, листопад, бризки часток.
// Дерева не перестворюються: шейдер «загортає» їх навколо камери з періодом W.
import * as THREE from 'three';
import { rng, uTime, NOISE, SKY, SUN, clamp } from './common.js';
import { leafGeometry, LEAF_COLORS } from './route.js';
import { buildTrees, uOff } from './trees.js';
import { uTheme } from './themes.js';

const W = 190;
const WRAP = `float wrapX(float x){ return mod(x-cameraPosition.x+${W / 2}.,${W}.)-${W / 2}.+cameraPosition.x; }`;
const inst = (g, name, arr, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(arr), n));

export class Forest {
  constructor(scene) {
    this.scene = scene; this.fall = true; const R = rng(42);
    this.sky(); this.trees = buildTrees(scene, W, WRAP, inst); this.rays(R); this.motes(); this.snowfall(); this.leaves(); this.sparks();
  }
  sky() {
    const m = this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { uTime, fogDensity: uTheme },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
      fragmentShader: `varying vec3 d; uniform float uTime; ${NOISE}${SKY}
        float ridge(float x){ return vn(vec2(x,1.))*.6+vn(vec2(x*2.3,5.))*.26+vn(vec2(x*5.7,9.))*.1+vn(vec2(x*17.,3.))*.03; }
        void main(){ vec3 v=normalize(d); vec3 c=skyCol(v); float s=max(dot(v,SUN),0.);
          c+=vec3(1.,.86,.55)*(smoothstep(.9975,.9988,s)*2.2+pow(s,220.)*.9);
          vec2 cp=v.xz/(v.y+.18)*1.4+vec2(uTime*.006,0.); float cl=vn(cp)*.55+vn(cp*2.3)*.3+vn(cp*5.)*.15;
          c=mix(c,vec3(1.,.92,.80)*mix(PL[thm()+4],PL[thm()+5],pow(s,4.))*1.15+pow(s,8.)*.4,smoothstep(.52,.85,cl)*.65*smoothstep(.03,.22,v.y));
          float az=atan(v.x,-v.z);
          for(int i=0;i<4;i++){ float f=float(i); float h=ridge(az*(2.4+f*1.3)+cameraPosition.x*(.0006+f*.0011)+f*17.)*(.23-f*.035)-.015-f*.045;
            float m=smoothstep(h+.0022,h-.0022,v.y);
            vec3 rc=mix(vec3(.36,.60,.66),vec3(.10,.30,.25),f/3.); rc=mix(skyCol(vec3(v.x,max(v.y,0.),v.z)),rc,.34+f*.17);
            rc*=mix(PL[thm()+4],PL[thm()+5],pow(s,3.))*1.05; rc+=vec3(.9,.6,.3)*pow(s,9.)*.10; rc=mix(rc,skyCol(v),smoothstep(h,h-.16,v.y)*.75);
            c=mix(c,rc,m); }
          if(thm()==35||thm()==28){ vec2 sp=vec2(az*60.,v.y*70.); float h=h21(floor(sp)); c+=vec3(.9,.95,1.)*step(.985,h)*smoothstep(.35,.0,length(fract(sp)-.5))*smoothstep(.05,.3,v.y)*(.6+.4*sin(uTime*2.+h*900.))*1.6; } // зорі
          gl_FragColor=vec4(c,1.); }`
    }));
    m.frustumCulled = false; m.renderOrder = -10; this.scene.add(m);
  }
  rays(R) {
    const n = 16, p = [], g = new THREE.InstancedBufferGeometry(), pg = new THREE.PlaneGeometry(1, 1); g.index = pg.index; g.attributes.position = pg.attributes.position; g.attributes.uv = pg.attributes.uv;
    for (let i = 0; i < n; i++) p.push(i / n * W + R() * 8, R.range(.8, 2.6), -R.range(3, 15), R() * 6.28); inst(g, 'aP', p, 4); g.instanceCount = n;
    const m = this.beams = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime, uOff }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aP; varying vec2 vU; varying float vA; uniform float uTime; uniform vec3 uOff; ${WRAP} void main(){ vU=uv; float y=position.y*26.; vA=.5+.5*sin(uTime*.35+aP.w); gl_Position=projectionMatrix*viewMatrix*vec4(wrapX(aP.x)+position.x*aP.y+y*.55,y+1.,aP.z+uOff.z,1.); }`,
      fragmentShader: 'varying vec2 vU; varying float vA; void main(){ float e=sin(vU.x*3.1416); gl_FragColor=vec4(vec3(1.,.80,.45)*e*e*smoothstep(0.,.6,vU.y)*smoothstep(1.,.8,vU.y)*(.028+.06*vA),1.); }' }));
    m.frustumCulled = false; m.renderOrder = 10; this.scene.add(m);
  }
  motes() {
    const n = 260, R = rng(9), p = []; for (let i = 0; i < n; i++) p.push(R() * 30, R() * 12, R() * 16);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.moteU = { uTime, uH: { value: 800 } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime,uH; varying float vA; void main(){ vec3 o=vec3(15.,6.,15.); vec3 q=position+vec3(sin(uTime*.4+position.y*3.)*.6-uTime*.25,sin(uTime*.3+position.x)*.5+uTime*.08,sin(uTime*.35+position.z)*.5);
        vec3 c=cameraPosition; vec3 w=vec3(mod(q.x-c.x,30.)-15.+c.x,mod(q.y-c.y,12.)-6.+c.y,c.z-1.5-mod(q.z,16.)); vec4 v=viewMatrix*vec4(w,1.); vA=(.35+.65*pow(.5+.5*sin(uTime*1.7+position.x*9.),3.))*smoothstep(1.,3.,-v.z); gl_PointSize=uH*(fract(position.x*3.)>.8?.10:.045)/-v.z*(.5+fract(position.x*7.)); gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); gl_FragColor=vec4(vec3(1.,.80,.30)*(a*a*1.3+pow(a,9.)*3.)*vA,1.); }' }));
    m.frustumCulled = false; m.renderOrder = 11; this.scene.add(m);
  }
  snowfall() {
    const n = 900, R = rng(19), p = []; for (let i = 0; i < n; i++) p.push(R() * 30, R() * 14, R() * 18);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const m = this.snow = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.moteU, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime,uH; varying float vA; void main(){ vec3 q=position+vec3(sin(uTime*.7+position.y*3.)*.5-uTime*.5,-uTime*(.7+fract(position.x*3.)*.6),cos(uTime*.5+position.x)*.4);
        vec3 c=cameraPosition; vec3 w=vec3(mod(q.x-c.x,30.)-15.+c.x,mod(q.y-c.y,14.)-7.+c.y,c.z-2.-mod(q.z,18.)); vec4 v=viewMatrix*vec4(w,1.); vA=smoothstep(1.5,4.,-v.z); gl_PointSize=uH*.05/-v.z*(.5+fract(position.z*7.)); gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.92,.96,1.),smoothstep(1.,.3,d)*vA*.8); }' }));
    m.frustumCulled = false; m.renderOrder = 11; m.visible = false; this.scene.add(m);
  }
  leaves() { // листопад зі справжньою фізикою: опір повітря, планерування, пориви
    const n = this.nl = 110, R = this.R = rng(77);
    const im = this.lm = new THREE.InstancedMesh(leafGeometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .6, emissive: '#5a2a00', emissiveIntensity: .35 }), n);
    im.frustumCulled = false; im.castShadow = true; this.ls = [];
    for (let i = 0; i < n; i++) { this.ls.push({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), r: new THREE.Euler(R() * 6, R() * 6, R() * 6), w: R.range(1.5, 4), s: R.range(.17, .3), t: R() * 9, on: false }); im.setColorAt(i, LEAF_COLORS[4 + i % 3]); }
    this.li = 0; this.scene.add(im); this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.S = new THREE.Vector3();
  }
  dropLeaf(p, v) { const l = this.ls[this.li++ % this.nl]; l.p.copy(p); l.v.copy(v); l.on = true; }
  burst(p, n, power) { const R = this.R, q = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { q.set(R.range(-.9, .9), R.range(-.5, .3), R.range(-.6, .6)).add(p); v.set(R.range(-1, 1.4), R.range(.2, 1.3), R.range(-1, 1)).multiplyScalar(power); this.dropLeaf(q, v); } }
  sparks() {
    const n = this.ns = 220, g = this.sg = new THREE.BufferGeometry(); this.sp = [];
    for (const [k, c] of [['position', 3], ['aC', 4], ['aZ', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * c), c).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n; i++) this.sp.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, c: new THREE.Color(), z: 0, g: 0 });
    this.si = 0;
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.moteU, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 aC; attribute float aZ; uniform float uH; varying vec4 vC; void main(){ vC=aC; vec4 v=viewMatrix*vec4(position,1.); gl_PointSize=uH*aZ/-v.z; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC.rgb,vC.a*smoothstep(1.,.35,d)); }' }));
    m.frustumCulled = false; m.renderOrder = 12; this.scene.add(m);
  }
  spark(p, n, { color = '#ffcf5a', power = 2, size = .09, life = .7, grav = 5, glow = 2, base = null } = {}) {
    const R = this.R; for (let i = 0; i < n; i++) { const s = this.sp[this.si++ % this.ns]; s.p.copy(p); const a = R() * 6.283, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), k = power * R.range(.4, 1);
      s.v.set(Math.cos(a) * q * k, u * k + power * .3, Math.sin(a) * q * k); if (base) s.v.add(base); s.life = s.max = life * R.range(.6, 1.2); s.c.set(color).multiplyScalar(glow); s.z = size * R.range(.5, 1.2); s.g = grav; }
  }
  update(dt, cam, wind) {
    const R = this.R, t = uTime.value;
    if (this.fall && R() < dt * 2.2) this.dropLeaf(new THREE.Vector3(cam.x + R.range(-7, 14), cam.y + R.range(4, 6), R.range(-5, 1.6)), new THREE.Vector3(R.range(-1, 0), -.5, 0));
    this.ls.forEach((l, i) => {
      if (l.on) { l.t += dt; const fl = Math.sin(l.t * l.w * 1.7);
        l.v.x += (-.7 + fl * 1.1 + wind * .12 - l.v.x) * 2 * dt; l.v.z += (Math.cos(l.t * l.w) * .6 - l.v.z) * 2 * dt; l.v.y += (-1.05 + Math.abs(fl) * .7 - l.v.y) * 2.6 * dt;
        l.p.addScaledVector(l.v, dt); l.r.x += l.w * dt; l.r.y += l.v.x * dt * 1.4; l.r.z = fl * .8; if (l.p.y < cam.y - 9) l.on = false; }
      this.M.compose(l.p, this.Q.setFromEuler(l.r), this.S.setScalar(l.on ? l.s : 0)); this.lm.setMatrixAt(i, this.M);
    });
    this.lm.instanceMatrix.needsUpdate = true;
    const { position: P, aC: C, aZ: Z } = this.sg.attributes;
    this.sp.forEach((s, i) => { if (s.life > 0) { s.life -= dt; s.v.y -= s.g * dt; s.v.multiplyScalar(1 - 1.6 * dt); s.p.addScaledVector(s.v, dt); }
      const k = clamp(s.life / s.max); P.setXYZ(i, s.p.x, s.p.y, s.p.z); C.setXYZW(i, s.c.r, s.c.g, s.c.b, k); Z.setX(i, s.life > 0 ? s.z * (.4 + .6 * k) : 0); });
    P.needsUpdate = C.needsUpdate = Z.needsUpdate = true;
  }
}
