// Білка. Форма: готовий меш на кістках. Хутро: коротке підшерстя (оболонки) й тисячі справжніх пасом.
// Рух: IK для лап, пружинний ланцюг для хвоста.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, rng, uTime } from './common.js';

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
// Тіло виліплено й затінено наперед (tex-src/squirrel.py): у кожної точки є колір, затінення, довжина й напрям шерсті, ваги кісток.
const EYE = [V(.533, .606, -.119), V(.533, .606, .119)];
const buf = await fetch('tex/squirrel.bin').then(r => { if (!r.ok) throw new Error('squirrel.bin'); return r.arrayBuffer(); });
function buildGeometry() {
  const [n, m] = new Uint32Array(buf, 0, 2); let o = 8; const take = (T, c, k = 1) => { const a = new T(buf, o, n * c); o += n * c * T.BYTES_PER_ELEMENT * k; return a; };
  const p = take(Int16Array, 4), nr = take(Int8Array, 4), cb = take(Int8Array, 4), c = take(Uint8Array, 4), si = take(Uint8Array, 4), w = take(Uint8Array, 4), l = new Uint16Array(buf, o, n); o += Math.ceil(n / 2) * 4; const idx = new Uint16Array(buf, o, m);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), comb = new Float32Array(n * 3), col = new Float32Array(n * 3), len = new Float32Array(n), ao = new Float32Array(n), C = new THREE.Color();
  for (let v = 0; v < n; v++) { for (let a = 0; a < 3; a++) { pos[v * 3 + a] = p[v * 4 + a] / 16000; nor[v * 3 + a] = nr[v * 4 + a] / 127; comb[v * 3 + a] = cb[v * 4 + a] / 127; } const k = ao[v] = .30 + .70 * Math.pow(c[v * 4 + 3] / 255, 1.3); C.setRGB(c[v * 4] / 255, c[v * 4 + 1] / 255, c[v * 4 + 2] / 255, THREE.SRGBColorSpace).multiplyScalar(k); col.set([C.r, C.g, C.b], v * 3); len[v] = l[v] / 200000; }
  const G = new THREE.BufferGeometry(), a = (k, d, s, norm) => G.setAttribute(k, new THREE.BufferAttribute(d, s, norm)); a('position', pos, 3); a('normal', nor, 3); a('aComb', comb, 3); a('color', col, 3); a('aLen', len, 1); a('skinIndex', new Uint16Array(si), 4); a('skinWeight', w, 4, true); G.setIndex(new THREE.BufferAttribute(idx, 1));
  let f = 0; while (f < m && len[idx[f]] > .002) f += 3; G.userData.fur = f; return G; // далі йдуть голі лапки
}
// Пасма: кожне росте з точки шкіри, лягає за напрямом шерсті й завжди повернуте до камери ребром
function buildLocks(G, body, tail) {
  const R = rng(5), P = G.attributes.position.array, N = G.attributes.normal.array, K = G.attributes.aComb.array, C = G.attributes.color.array, L = G.attributes.aLen.array, SI = G.attributes.skinIndex.array, W = G.attributes.skinWeight.array, I = G.index.array, tri = [[], []], sum = [0, 0], A = V(), B = V(), D = V();
  for (let t = 0; t < G.userData.fur; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3]; A.fromArray(P, a); B.fromArray(P, b).sub(A); D.fromArray(P, c).sub(A); const len = L[I[t]]; if (len < .010) continue; const g = SI[I[t] * 4] >= TAIL ? 1 : 0, ar = B.cross(D).length() * (g ? 1 : SI[I[t] * 4] === HEAD ? 2.1 : SI[I[t] * 4] === EAR || SI[I[t] * 4] === EAR + 1 ? 3.2 : 1); sum[g] += ar; tri[g].push([t, sum[g]]); }
  const n = body + tail, iP = new Float32Array(n * 3), iN = new Float32Array(n * 3), iD = new Float32Array(n * 3), iC = new Float32Array(n * 3), iL = new Float32Array(n * 4), iI = new Uint16Array(n * 4), iW = new Uint8Array(n * 4);
  for (let q = 0; q < n; q++) { const g = q * .618034 % 1 < body / n ? 0 : 1, T = tri[g], r = R() * sum[g]; let lo = 0, hi = T.length - 1; while (lo < hi) { const m = lo + hi >> 1; if (T[m][1] < r) lo = m + 1; else hi = m; } const t = T[lo][0]; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const k = [1 - u - v, u, v], ids = [I[t], I[t + 1], I[t + 2]], big = ids[k.indexOf(Math.max(...k))];
    let len = 0; for (let c = 0; c < 3; c++) { const i = ids[c], f = k[c]; len += L[i] * f; for (let a = 0; a < 3; a++) { iP[q * 3 + a] += P[i * 3 + a] * f; iN[q * 3 + a] += N[i * 3 + a] * f; iD[q * 3 + a] += K[i * 3 + a] * f; iC[q * 3 + a] += C[i * 3 + a] * f; } } const j = g ? .34 : .24; for (let a = 0; a < 3; a++) iD[q * 3 + a] += (R() - .5) * j;
    iL.set([len * R.range(.85, g ? 1.45 : 1.55), Math.min(g ? .0088 : .0085, .0022 + len * .16) * R.range(.6, 1.2), R(), g], q * 4); for (let a = 0; a < 4; a++) { iI[q * 4 + a] = SI[big * 4 + a]; iW[q * 4 + a] = W[big * 4 + a]; } }
  const H = new THREE.InstancedBufferGeometry(), at = (k, d, s, norm) => H.setAttribute(k, new THREE.InstancedBufferAttribute(d, s, norm)); H.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -.9, .4, 0, .9, .4, 0, -.55, .75, 0, .55, .75, 0, 0, 1, 0], 3)); H.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4, 4, 5, 6]);
  at('iP', iP, 3); at('normal', iN, 3); at('iD', iD, 3); at('color', iC, 3); at('iL', iL, 4); at('skinIndex', iI, 4); at('skinWeight', iW, 4, true); H.instanceCount = n; return H;
}

/* ---------- скелет ---------- */
const tmpM = new THREE.Matrix4(), bx = V(), by = V(), bz = V();
function basisQ(dir, side, out) { bx.copy(dir).normalize(); bz.copy(side).addScaledVector(bx, -side.dot(bx)).normalize(); by.crossVectors(bz, bx); return out.setFromRotationMatrix(tmpM.makeBasis(bx, by, bz)); }

export class Squirrel {
  constructor(scene, quality) {
    const geo = buildGeometry(), root = this.root = new THREE.Group(); scene.add(root);
    this.bones = bind.map(p => { const b = new THREE.Bone(); b.position.copy(p); root.add(b); return b; });
    const skel = new THREE.Skeleton(this.bones, bind.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    const base = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); base.castShadow = base.receiveShadow = true;
    const fg = this.furGeo = new THREE.InstancedBufferGeometry(); fg.setIndex(new THREE.BufferAttribute(geo.index.array.slice(0, geo.userData.fur), 1)); for (const k in geo.attributes) fg.setAttribute(k, geo.attributes[k]);
    this.uShells = { value: 1 }; this.uWind = { value: V() }; this.lockGeo = buildLocks(geo, 16000, 11000); this.setShells(quality);
    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, alphaToCoverage: true });
    fm.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uShells: this.uShells, uTime, uWind: this.uWind });
      sh.vertexShader = 'attribute float aLen; attribute vec3 aComb; uniform float uShells,uTime; uniform vec3 uWind; varying vec3 vO; varying float vH,vLen;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        vH=(float(gl_InstanceID)+1.)/uShells; vO=position; vLen=aLen; float tail=smoothstep(-.40,-.6,position.x);
        vec3 comb=aComb+.07*vec3(sin(uTime*3.+position.x*14.),sin(uTime*2.3+position.x*9.+position.z*11.),sin(uTime*2.7+position.x*12.))*(.4+tail)+uWind*tail;
        vec3 transformed=position+normalize(normal*.9+comb*vH*.95)*vH*aLen*.72;`);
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
    const lm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide }); lm.customProgramCacheKey = () => 'locks';
    lm.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime, uWind: this.uWind });
      sh.vertexShader = 'attribute vec3 iP,iD; attribute vec4 iL; uniform float uTime; uniform vec3 uWind; varying float vT,vR,vG;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        float t=position.y; vT=t; vR=iL.z; vG=iL.w; vec3 wv=.10*vec3(sin(uTime*3.+iP.x*14.+iL.z*3.),sin(uTime*2.3+iP.x*9.+iP.z*11.),sin(uTime*2.7+iP.x*12.))*(.4+iL.w)+uWind*iL.w;
        vec3 dr=normalize(iD+wv), nn=normalize(normal); float lift=mix(.62,.80,iL.w)*(.75+.5*iL.z);
        vec3 transformed=iP+iL.x*(nn*lift*t*(1.-.42*t)+dr*(t*.45+t*t*.5)); vec3 tg=nn*lift*(1.-.84*t)+dr*(.45+t);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          tg=(skinMatrix*vec4(tg,0.)).xyz;
        #endif
        { vec3 T=normalize((modelViewMatrix*vec4(tg,0.)).xyz), S=cross(T,normalize(mvPosition.xyz)); mvPosition.xyz+=S/max(length(S),.25)*position.x*iL.y; gl_Position=projectionMatrix*mvPosition; }
        vNormal=normalize(vNormal+.35*normalize((modelViewMatrix*vec4(tg,0.)).xyz));`);
      sh.fragmentShader = 'varying float vT,vR,vG;\n' + sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb*=mix(.50,1.28,pow(vT,.8))*(.78+.44*vR); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.15+vec3(.07,.026,.004),vG*vT*vT*vT);`)
        .replace('#include <opaque_fragment>', `
          { vec3 vd=normalize(vViewPosition); float rim=pow(1.-clamp(dot(normal,vd),0.,1.),2.4)*vT; outgoingLight+=diffuseColor.rgb*vec3(1.5,1.05,.6)*rim*(1.2-.5*vG); }
          #include <opaque_fragment>`);
    };
    const fur = new THREE.SkinnedMesh(fg, fm), lock = new THREE.SkinnedMesh(this.lockGeo, lm); fur.receiveShadow = true;
    for (const m of [base, fur, lock]) { m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; root.add(m); }
    this.face(geo);
    this.tail = Array.from({ length: NT + 1 }, (_, i) => ({ p: V(-.42 - SEG * i, .33, 0), v: V() }));
    this.S = { phase: 0, sit: 1, air: 0, bob: 0, bobV: 0, ear: 0, earV: 0, yaw: 0, hp: 0, ty: 0, tp: 0, look: 0, blink: 2, shake: 0, flip: 0, tilt: 0, pr: V(), started: false, flick: 1.5, t: 0 };
    this.feet = Array.from({ length: 4 }, () => ({ down: false, px: null, r0: 0, step: 1, from: 0 })); this.act = { k: 'look', t: 0, T: 2, w: 0 };
  }
  setShells(n) { const k = Math.max(5, Math.round(n * .45)); this.uShells.value = k; this.furGeo.instanceCount = k; this.lockGeo.instanceCount = Math.round(27000 * clamp(n / 24, .5, 1)); } // основу вигляду дають пасма
  face(geo) {
    const h = this.bones[HEAD], add = (g, mat, p) => { const m = new THREE.Mesh(g, mat); m.position.copy(p).sub(bind[HEAD]); h.add(m); return m; }, std = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness });
    // точка на поверхні мордочки: промінь іззовні до голови
    const sk = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), C0 = V(.50, .52, 0), on = (x, y, z, up = .001) => { const p = V(x, y, z), d = p.clone().sub(C0).normalize(); rc.set(p.clone().addScaledVector(d, .2), d.clone().negate()); const q = rc.intersectObject(sk)[0]; return q ? q.point.addScaledVector(d, up) : p; };
    const white = new THREE.MeshBasicMaterial({ color: '#ffffff' }), ball = new THREE.SphereGeometry(1, 24, 18), E = .057;
    const eyeM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .05, envMapIntensity: 1.3 }); eyeM.customProgramCacheKey = () => 'eye';
    eyeM.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vE;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=normalize(position);'); sh.fragmentShader = 'varying vec3 vE;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      vec3 e=normalize(vE); float r=length(e.yz), a=atan(e.z,e.y); float fib=.75+.25*sin(a*37.)*sin(a*13.+1.); vec3 ir=mix(vec3(.030,.008,.002),vec3(.42,.155,.030),smoothstep(.25,-.80,e.y))*fib; // райдужка світліша знизу, де світло проходить крізь око
      ir*=smoothstep(.93,.70,r); diffuseColor.rgb=mix(vec3(.002),ir,smoothstep(.50,.60,r)*step(0.,e.x)+.0);`); };
    const lidMat = new THREE.MeshStandardMaterial({ color: '#c2511c', roughness: .85, side: THREE.DoubleSide }), rimMat = std('#1d0904', .5);
    this.lids = []; this.eyes = EYE.map((e, k) => { const g = new THREE.Group(), s = SIDE[k]; g.position.copy(e).sub(bind[HEAD]); g.rotation.set(0, -s * .92, .06, 'YXZ');
      const b = new THREE.Mesh(new THREE.SphereGeometry(E, 40, 30), eyeM); b.scale.set(.78, 1.06, .98);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(E * .93, .0052, 10, 44), rimMat); rim.rotation.y = Math.PI / 2; rim.scale.set(.98, 1.07, 1); rim.position.x = .014;
      const hl = new THREE.Mesh(ball, white); hl.scale.set(.006, .0150, .0135); hl.position.set(.0410, .0245, -s * .016); const h2 = new THREE.Mesh(ball, white); h2.scale.set(.004, .0062, .0062); h2.position.set(.0420, -.021, s * .017);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(E * 1.07, 32, 14, 0, Math.PI * 2, 0, Math.PI * .5), lidMat); lid.scale.set(.84, 1.07, 1.02); const lg = new THREE.Group(); lg.add(lid); this.lids.push(lid); g.add(b, rim, hl, h2, lg); h.add(g); return g; });
    const np = on(.72, .531, 0, -.004), nose = add(ball, std('#7a2f2c', .28), np); nose.scale.set(.019, .0165, .0265); for (const s of SIDE) { const q = add(ball, std('#2a0c0a', .6), np.clone().add(V(.0135, -.0035, s * .0125))); q.scale.set(.0052, .0038, .0058); } const shine = add(ball, white, np.clone().add(V(.0135, .0095, -.006))); shine.scale.set(.0025, .0025, .0058);
    // усмішка й зубки лягають точно на мордочку
    const dark = std('#3d130b', .8), line = (pts, r = .0036) => h.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => on(...q).sub(bind[HEAD]))), 26, r, 7), dark));
    line([[.72, .512, 0], [.72, .496, 0], [.71, .478, 0]]); for (const s of SIDE) line([[.71, .478, 0], [.70, .462, s * .022], [.68, .456, s * .050], [.655, .464, s * .080], [.64, .482, s * .104]]);
    for (const s of SIDE) { const t = add(new THREE.CapsuleGeometry(.0062, .010, 4, 10), std('#fffaf0', .3), on(.70, .461, s * .0066, .0045)); t.scale.set(.6, 1, 1); t.rotation.z = -.25; }
    const wp = [], wi = []; for (const s of SIDE) for (let i = 0; i < 5; i++) { const o = on(.68, .486 + (i % 3) * .011, s * (.055 + (i > 2 ? .016 : 0)), 0).sub(bind[HEAD]), d = V(.01 - i * .016, .030 * (i - 1.8), s * (.20 - i * .008)), n = 8, b = wp.length / 3; for (let j = 0; j <= n; j++) { const t = j / n, w = .0017 * (1 - t) + .0002, p = o.clone().addScaledVector(d, t); p.y += .035 * t * (1 - t) - .022 * t * t; wp.push(p.x, p.y - w, p.z, p.x, p.y + w, p.z); if (j < n) { const q = b + j * 2; wi.push(q, q + 1, q + 3, q, q + 3, q + 2); } } }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setIndex(wi); h.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#fff1da', side: THREE.DoubleSide, transparent: true, opacity: .8 })));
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
        tgt.lerp(fore ? F(loc(cx + lerp(.235 + w, wash > eat ? .25 + pw * .02 : .27, hold), cy + lerp(-.015, wash > eat ? .15 + pw * .045 : .095 + nib * .3, hold), s * lerp(.056, wash > eat ? .06 : .034, hold))) : c.ground(-.10, s * .15, V(), nr).addScaledVector(nr, .06), sit); fp = lerp(fp, fore ? -.5 : 0, sit); }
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
  // сидячи: роззирається, вмивається, стає стовпчиком
  idle(dt, sit, c) {
    const a = this.act; a.t += dt; if (sit < .5) { a.k = 'look'; a.t = 0; a.T = 1.6; a.w = damp(a.w, 0, 14, dt); }
    else if (a.t > a.T) { const list = a.k === 'look' ? ['wash', 'tall', 'wash'] : ['look']; a.k = list[Math.floor(Math.random() * list.length)]; a.t = 0; a.w = 0; a.T = { look: 1.6 + Math.random() * 2, wash: 2.6, eat: 3.6, tall: 1.8 }[a.k]; }
    else a.w = smooth(0, .35, a.t) * smooth(a.T, a.T - .35, a.t);
    return a;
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
