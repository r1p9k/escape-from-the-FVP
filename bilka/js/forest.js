// Тло: небо з Карпатами, нескінченний ліс, промені, пилок, листопад, бризки часток.
// Дерева не перестворюються: шейдер «загортає» їх навколо камери з періодом W.
import * as THREE from 'three';
import { rng, uTime, NOISE, SKY, SUN, clamp } from './common.js';
import { leafGeometry, LEAF_COLORS } from './route.js';

const W = 190;
const WRAP = `float wrapX(float x){ return mod(x-cameraPosition.x+${W / 2}.,${W}.)-${W / 2}.+cameraPosition.x; }`;
const inst = (g, name, arr, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(arr), n));

function clumpTexture() { // жмут листя; червоний канал — світлість, альфа — форма
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'), R = rng(5); x.scale(2, 2);
  for (let i = 0; i < 900; i++) {
    const a = R() * 6.283, d = Math.pow(R(), .62) * 222, px = 256 + Math.cos(a) * d, py = 256 + Math.sin(a) * d * .9, s = R.range(8, 17), v = Math.round(clamp(.42 + i / 900 * .5 + R.range(-.16, .1)) * 255);
    x.save(); x.translate(px, py); x.rotate(R() * 6.283); x.fillStyle = `rgb(${v},${v},${v})`;
    x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(-s * .2, -s * .75, s, 0); x.quadraticCurveTo(-s * .2, s * .75, -s, 0); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.16)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

function softTexture() { // м'яка розмита пляма листя для переднього плану
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), R = rng(8);
  for (let i = 0; i < 46; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 74, r = R.range(22, 46), px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.42)'); g.addColorStop(.5, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
  return new THREE.CanvasTexture(c);
}

export class Forest {
  constructor(scene) {
    this.scene = scene; const R = rng(42), clump = { value: clumpTexture() };
    this.sky(); this.trees(R, clump); this.foreground(R, clump); this.rays(R); this.motes(); this.leaves(); this.sparks();
  }
  sky() {
    const m = this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { uTime },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
      fragmentShader: `varying vec3 d; uniform float uTime; ${NOISE}${SKY}
        float ridge(float x){ return vn(vec2(x,1.))*.6+vn(vec2(x*2.3,5.))*.26+vn(vec2(x*5.7,9.))*.1+vn(vec2(x*17.,3.))*.03; }
        void main(){ vec3 v=normalize(d); vec3 c=skyCol(v); float s=max(dot(v,SUN),0.);
          c+=vec3(1.,.86,.55)*(smoothstep(.9975,.9988,s)*2.2+pow(s,220.)*.9);
          vec2 cp=v.xz/(v.y+.18)*1.4+vec2(uTime*.006,0.); float cl=vn(cp)*.55+vn(cp*2.3)*.3+vn(cp*5.)*.15;
          c=mix(c,vec3(1.,.93,.80)+pow(s,8.)*.4,smoothstep(.52,.85,cl)*.65*smoothstep(.03,.22,v.y));
          float az=atan(v.x,-v.z);
          for(int i=0;i<4;i++){ float f=float(i); float h=ridge(az*(2.4+f*1.3)+cameraPosition.x*(.0006+f*.0011)+f*17.)*(.23-f*.035)-.015-f*.045;
            float m=smoothstep(h+.0022,h-.0022,v.y);
            vec3 rc=mix(vec3(.36,.60,.66),vec3(.10,.30,.25),f/3.); rc=mix(skyCol(vec3(v.x,max(v.y,0.),v.z)),rc,.34+f*.17);
            rc+=vec3(.9,.6,.3)*pow(s,6.)*.14; rc=mix(rc,skyCol(v),smoothstep(h,h-.16,v.y)*.75);
            c=mix(c,rc,m); }
          gl_FragColor=vec4(c,1.); }`
    }));
    m.frustumCulled = false; m.renderOrder = -10; this.scene.add(m);
  }
  trees(R, clump) {
    const tp = [], tr = [], cp = [], cn = [], ca = [];
    const crown = (x, y, z, rad, n, hue) => { for (let i = 0; i < n; i++) {
      const a = R() * 6.283, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), k = Math.pow(R(), .4) * rad, nx = Math.cos(a) * q, nz = Math.sin(a) * q;
      cp.push(x + nx * k * 1.15, y + u * k * .75, z + nz * k * .8, x); cn.push(nx, u, nz, hue + R.range(-.09, .09)); ca.push(R.range(.34, .60) * Math.max(rad, 2.2), R() * 6.283); } };
    for (let i = 0; i < 74; i++) {
      const u = i / 74, z = -7.5 - Math.pow(u, 1.35) * 56, x = R() * W, rad = R.range(.28, .62) * (1 + u * .4), birch = R() < .38 ? 1 : 0;
      tp.push(x, R.range(-.5, .5), z, rad); tr.push(R() * 6.28, birch);
      const hue = R() < .4 ? R.range(.55, 1) : R.range(0, .35);
      crown(x, R.range(6.5, 10), z, R.range(3.2, 4.8), 38, hue); crown(x + R.range(-3, 3), R.range(3.6, 6), z + R.range(-1, 1), R.range(1.5, 2.4), 13, hue);
    }
    for (let i = 0; i < 62; i++) { const z = -5 - R() * 40; crown(R() * W, R.range(-9.5, -5.2) - (z > -10 ? .8 : 0), z, R.range(2.2, 4.2), 32, R() < .3 ? R.range(.5, 1) : R.range(0, .3)); }
    // стовбури
    const cg = new THREE.CylinderGeometry(.75, 1.15, 1, 12, 14, true), g = new THREE.InstancedBufferGeometry(); g.index = cg.index; g.attributes.position = cg.attributes.position; g.attributes.normal = cg.attributes.normal;
    inst(g, 'aP', tp, 4); inst(g, 'aT', tr, 2); g.instanceCount = tr.length / 2;
    const tm = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime },
      vertexShader: `attribute vec4 aP; attribute vec2 aT; varying vec3 vRel,vN,vP; varying float vB; ${WRAP}
        void main(){ vec3 p=position; float y=p.y*26.-4.5; float tp=1.-smoothstep(4.,8.5,y)*.75; vec3 w=vec3(p.x*aP.w*tp,y,p.z*aP.w*tp); w.x+=sin(y*.13+aT.x)*.9+y*.03*sin(aT.x*3.); w+=vec3(wrapX(aP.x),aP.y,aP.z);
          vN=normal; vB=aT.y; vP=vec3(atan(p.x,p.z)*aP.w*1.6,y,aT.x); vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 vRel,vN,vP; varying float vB; ${NOISE}${SKY}
        void main(){ vec3 n=normalize(vN); float b=vs(vec2(vP.x*9.,vP.y*1.1+vP.z))*.65+vs(vec2(vP.x*21.,vP.y*2.7+vP.z))*.35; 
          vec3 c=mix(vec3(.045,.03,.022),vec3(.20,.135,.09),b);
          float mk=smoothstep(.64,.72,vs(vec2(vP.x*2.2,vP.y*5.+vP.z*9.)));
          c=mix(c,mix(vec3(.72,.68,.60),vec3(.05,.045,.04),mk),vB);
          float key=max(dot(n,normalize(vec3(-.45,.5,.7))),0.), rim=pow(1.-abs(dot(n,normalize(vRel))),2.5)*max(dot(n,SUN)+.35,0.);
          c=c*(vec3(.38,.50,.50)+key*vec3(1.1,.95,.7))+rim*vec3(1.,.66,.3)*.55;
          gl_FragColor=vec4(applyFog(c,vRel),1.); }` }));
    tm.frustumCulled = false; this.scene.add(tm);
    // крони
    const pg = new THREE.PlaneGeometry(2, 2), f = new THREE.InstancedBufferGeometry(); f.index = pg.index; f.attributes.position = pg.attributes.position; f.attributes.uv = pg.attributes.uv;
    const order = [...Array(cn.length / 4).keys()].sort((a, b) => cp[b * 4 + 2] - cp[a * 4 + 2]), re = (a, n) => order.flatMap(i => a.slice(i * n, i * n + n)); // спершу ближчі: менше перемальовування
    inst(f, 'aP', re(cp, 4), 4); inst(f, 'aN', re(cn, 4), 4); inst(f, 'aS', re(ca, 2), 2); f.instanceCount = order.length;
    const fm = new THREE.Mesh(f, new THREE.ShaderMaterial({ uniforms: { uTime, map: clump }, alphaToCoverage: true,
      vertexShader: `attribute vec4 aP,aN; attribute vec2 aS; uniform float uTime; varying vec2 vU; varying vec3 vRel,vN; varying float vH; ${WRAP}
        void main(){ vec3 c=aP.xyz; c.x+=wrapX(aP.w)-aP.w; float sw=sin(uTime*.9+c.x*.22+c.z*.4); c.x+=sw*.10; c.y+=sin(uTime*1.3+aS.y*5.)*.06;
          float a=aS.y+sw*.05; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          vec3 w=c+(r*q.x+u*q.y)*aS.x; vU=uv; vN=normalize(aN.xyz+(r*q.x+u*q.y)*.55); vH=aN.w; vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec3 vRel,vN; varying float vH; ${SKY}
        void main(){ vec4 t=texture2D(map,vU); float a=clamp((t.a-.42)/max(fwidth(t.a),.0001)+.5,0.,1.); if(a<.05) discard;
          vec3 n=normalize(vN); float l=dot(n,normalize(vec3(-.35,.8,.45)))*.5+.5; l=l*l*(.45+.85*t.r);
          vec3 lo=mix(vec3(.018,.075,.045),vec3(.20,.060,.012),clamp(vH,0.,1.)), hi=mix(vec3(.24,.44,.07),vec3(.98,.45,.06),clamp(vH,0.,1.));
          vec3 c=mix(lo,hi,l); float s=max(dot(normalize(vRel),SUN),0.);
          c+=hi*vec3(1.2,.95,.4)*(pow(s,3.)*.75*t.r+max(dot(n,SUN),0.)*.28);
          gl_FragColor=vec4(applyFog(c,vRel),a); }` }));
    fm.frustumCulled = false; this.scene.add(fm);
  }
  foreground(R, clump) { // розмите листя перед камерою — відчуття швидкості
    const n = 16, p = [], s = [];
    for (let i = 0; i < n; i++) { const top = i % 2; p.push(i / n * W + R() * 7, top ? R.range(2.2, 2.7) : R.range(-2.9, -2.4), R.range(3.1, 3.9), top); s.push(R.range(.7, 1.1), R() * 6.28); }
    const pg = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = pg.index; g.attributes.position = pg.attributes.position; g.attributes.uv = pg.attributes.uv; inst(g, 'aP', p, 4); inst(g, 'aS', s, 2); g.instanceCount = n;
    this.fgU = { uTime, map: { value: softTexture() }, uY: { value: 0 }, uA: { value: 1 } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.fgU, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aP; attribute vec2 aS; uniform float uTime,uY; varying vec2 vU; ${WRAP}
        void main(){ float a=aS.y+sin(uTime+aP.x)*.06; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*aS.x; vU=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(wrapX(aP.x)+q.x,aP.y+uY+q.y,aP.z,1.); }`,
      fragmentShader: `uniform sampler2D map; uniform float uA; varying vec2 vU; void main(){ float a=texture2D(map,vU).a; a=smoothstep(.1,.95,a); gl_FragColor=vec4(vec3(.022,.058,.03),a*.86*uA); }` }));
    m.frustumCulled = false; m.renderOrder = 20; this.scene.add(m);
  }
  rays(R) {
    const n = 16, p = [], g = new THREE.InstancedBufferGeometry(), pg = new THREE.PlaneGeometry(1, 1); g.index = pg.index; g.attributes.position = pg.attributes.position; g.attributes.uv = pg.attributes.uv;
    for (let i = 0; i < n; i++) p.push(i / n * W + R() * 8, R.range(.8, 2.6), -R.range(3, 15), R() * 6.28); inst(g, 'aP', p, 4); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aP; varying vec2 vU; varying float vA; uniform float uTime; ${WRAP} void main(){ vU=uv; float y=position.y*26.; vA=.5+.5*sin(uTime*.35+aP.w); gl_Position=projectionMatrix*viewMatrix*vec4(wrapX(aP.x)+position.x*aP.y+y*.55,y+1.,aP.z,1.); }`,
      fragmentShader: 'varying vec2 vU; varying float vA; void main(){ float e=sin(vU.x*3.1416); gl_FragColor=vec4(vec3(1.,.80,.45)*e*e*smoothstep(0.,.6,vU.y)*smoothstep(1.,.8,vU.y)*(.05+.10*vA),1.); }' }));
    m.frustumCulled = false; m.renderOrder = 10; this.scene.add(m);
  }
  motes() {
    const n = 260, R = rng(9), p = []; for (let i = 0; i < n; i++) p.push(R() * 30, R() * 12, R() * 16);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.moteU = { uTime, uH: { value: 800 } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.moteU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime,uH; varying float vA; void main(){ vec3 o=vec3(15.,6.,15.); vec3 q=position+vec3(sin(uTime*.4+position.y*3.)*.6-uTime*.25,sin(uTime*.3+position.x)*.5+uTime*.08,sin(uTime*.35+position.z)*.5);
        vec3 c=cameraPosition; vec3 w=vec3(mod(q.x-c.x,30.)-15.+c.x,mod(q.y-c.y,12.)-6.+c.y,c.z-1.5-mod(q.z,16.)); vec4 v=viewMatrix*vec4(w,1.); vA=(.35+.65*pow(.5+.5*sin(uTime*1.7+position.x*9.),3.))*smoothstep(1.,3.,-v.z); gl_PointSize=uH*.035/-v.z*(.5+fract(position.x*7.)); gl_Position=projectionMatrix*v; }`,
      fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); gl_FragColor=vec4(vec3(1.,.85,.45)*a*a*vA*.75,1.); }' }));
    m.frustumCulled = false; m.renderOrder = 11; this.scene.add(m);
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
    if (R() < dt * 2.2) this.dropLeaf(new THREE.Vector3(cam.x + R.range(-7, 14), cam.y + R.range(4, 6), R.range(-5, 1.6)), new THREE.Vector3(R.range(-1, 0), -.5, 0));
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
