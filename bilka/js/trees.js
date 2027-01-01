// Дерева. Кора — одна безшовна текстура (висота + її нахил), порахована один раз при запуску.
// Дерева тла мають справжні розгалуження; листя росте гілочками вздовж них, а світло рахується
// для всієї крони разом, тому вона не розпадається на окремі кулі.
import * as THREE from 'three';
import { uTheme, uDim } from './themes.js';
import { rng, uTime, NOISE, SKY, clamp, lerp, smooth } from './common.js';

const TAU = Math.PI * 2;
export const BARK_U = 3.4, BARK_V = 1.7; // розмір одного повтору кори: вздовж і навколо

/* ---------- кора ---------- */
function perlin(seed) { // періодичний градієнтний шум
  const R = rng(seed), P = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i; i--) { const j = Math.floor(R() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
  const G = P.map((_, i) => [Math.cos(i / 256 * TAU), Math.sin(i / 256 * TAU)]), q = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y, nx, ny) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, m = (v, n) => ((v % n) + n) % n;
    const g = (i, j) => { const h = G[P[(P[m(X + i, nx) & 255] + m(Y + j, ny)) & 255]]; return h[0] * (a - i) + h[1] * (b - j); }, u = q(a), v = q(b);
    return lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v) * 1.5; };
}
export const uBark = { value: (() => {
  const W = 1024, H = 512, h = new Float32Array(W * H), n = perlin(3), d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / H + .035 * n(u * 4, j / H * 3, 4, 3) + .014 * n(u * 11 + 5, j / H * 7, 11, 7);
    // борозни кількох розмірів одна в одній: рівних розмитих ділянок не лишається
    const a = smooth(.0, .34, Math.abs(n(u * 3, v * 9, 3, 9))), b = smooth(0, .36, Math.abs(n(u * 6, v * 20, 6, 20))), c = smooth(0, .4, Math.abs(n(u * 14, v * 46, 14, 46))), f = n(u * 40, v * 120, 40, 120) * .5 + .5;
    h[j * W + i] = .44 * a + .27 * b * (.45 + .55 * a) + .17 * c * (.5 + .5 * b) + .12 * f;
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const at = (x, y) => h[((y + H) % H) * W + (x + W) % W], k = (j * W + i) * 4, du = (at(i + 1, j) - at(i - 1, j)) * W / 2, dv = (at(i, j + 1) - at(i, j - 1)) * H / 2;
    d[k] = clamp(at(i, j)) * 255; d[k + 1] = clamp(.5 + .5 * n(i / W * 5, j / H * 4, 5, 4) + .3 * n(i / W * 13, j / H * 11, 13, 11)) * 255; d[k + 2] = clamp(.5 + du / 160) * 255; d[k + 3] = clamp(.5 + dv / 160) * 255;
  }
  const t = new THREE.DataTexture(d, W, H); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
})() };

/* ---------- гілочка листя: 4 варіанти на одній текстурі ---------- */
function sprigTexture() { // R — світлість листка, G — відтінок, A — форма
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), R = rng(5), h = S / 2;
  const leaf = (px, py, a, s) => { const v = Math.round(255 * R.range(.55, 1)), g = Math.round(255 * R()); x.save(); x.translate(px, py); x.rotate(a); const gr = x.createLinearGradient(0, -s * .4, 0, s * .4); gr.addColorStop(0, `rgb(${v},${g},0)`); gr.addColorStop(1, `rgb(${Math.round(v * .74)},${g},0)`); x.fillStyle = gr;
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * .2, -s * .42, s * .62, -s * .36, s, 0); x.bezierCurveTo(s * .62, s * .36, s * .2, s * .42, 0, 0); x.fill(); x.restore(); };
  for (let q = 0; q < 4; q++) {
    x.save(); x.beginPath(); x.rect((q % 2) * h, (q >> 1) * h, h, h); x.clip(); x.translate((q % 2) * h + h / 2, (q >> 1) * h + h - 26);
    const stem = (px, py, a, L, n, w) => { x.strokeStyle = 'rgb(70,120,0)'; x.lineCap = 'round'; for (let i = 0; i < n; i++) { const nx = px + Math.cos(a) * L / n, ny = py + Math.sin(a) * L / n; x.lineWidth = w * (1 - i / n * .7); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; a += R.range(-.13, .13);
      if (w > 4 && i > 0 && i < n - 1) stem(px, py, a + (i % 2 ? 1 : -1) * R.range(.55, 1), L * R.range(.34, .5), 4, 3);
      if (w < 4 || i > 1) for (const s of [-1, 1]) leaf(px, py, a + s * R.range(.45, 1.15), R.range(40, 62)); } leaf(px, py, a, 58); };
    stem(0, 0, -Math.PI / 2 + R.range(-.1, .1), h * .74, 7, 6); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/* ---------- ліс тла ---------- */
export const uOff = { value: new THREE.Vector3() }; // зсув лісу: далі за галявину або вниз, під літачок
export function buildTrees(scene, W, WRAP, inst) {
  const R = rng(42), P = [], N = [], U = [], X = [], I = [], cp = [], cn = [], ca = [];
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), T = V(), A = V(), B = V(), K = V();
  const tube = (pts, seg, tx, birch) => { const base = P.length / 3, reps = Math.max(1, Math.round(TAU * pts[0].r / BARK_V * 1.5)); let len = R() * 9;
    pts.forEach((q, k) => { T.subVectors(pts[Math.min(k + 1, pts.length - 1)].c, pts[Math.max(k - 1, 0)].c).normalize(); if (k) len += q.c.distanceTo(pts[k - 1].c); A.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); B.crossVectors(T, A);
      for (let j = 0; j <= seg; j++) { const a = j / seg * TAU; K.copy(A).multiplyScalar(-Math.cos(a)).addScaledVector(B, Math.sin(a)); const r = q.r * (1 + .05 * Math.sin(a * 3 + len * .4) + .03 * Math.sin(a * 5 - len));
        P.push(q.c.x + K.x * r, q.c.y + K.y * r, q.c.z + K.z * r); N.push(K.x, K.y, K.z); U.push(len / BARK_U, j / seg * reps); X.push(tx, birch);
        if (k && j < seg) { const o = base + (k - 1) * (seg + 1) + j, u = o + seg + 1; I.push(o, o + 1, u, o + 1, u + 1, u); } } }); };
  // гілка, що звужується й вигинається вгору; повертає точки
  const limb = (from, dir, L, r0, r1, n, lift) => { const p = from.clone(), d = dir.clone().normalize(), out = [{ c: p.clone(), r: r0 }]; for (let i = 1; i <= n; i++) { d.x += R.range(-.13, .13); d.z += R.range(-.13, .13); d.y += lift; d.normalize(); p.addScaledVector(d, L / n); out.push({ c: p.clone(), r: lerp(r0, r1, Math.pow(i / n, .8)) }); } out.dir = d; return out; };
  // листок-гілочка: C — центр крони, E — її півосі; що глибше всередині, то темніше
  const sprig = (p, C, E, size, hue, tx) => { const n = V((p.x - C.x) / E.x, (p.y - C.y) / E.y, (p.z - C.z) / E.z), l = n.length() || 1; n.divideScalar(l); cp.push(p.x, p.y, p.z, tx); cn.push(n.x, n.y, n.z, hue); ca.push(size * R.range(.8, 1.2), R(), clamp(l) * .75 + .25 * clamp(.5 + n.y * .6), Math.floor(R() * 4)); };
  const gauss = s => (R() + R() + R() - 1.5) * s;
  const n = 58;
  for (let i = 0; i < n; i++) {
    const u = (i + R() * .5) / n, z = -8.5 - Math.pow(u, 1.3) * 58, x = (i * .618034 % 1) * W + R.range(-2, 2), birch = R() < .34 ? 1 : 0, big = 1 + u * .5, far = u > .45, seg = far ? 7 : 12;
    const r0 = (birch ? R.range(.24, .34) : R.range(.38, .6)) * big, hue = birch ? R.range(.35, .75) : R() < .4 ? R.range(.55, 1) : R.range(0, .3), y0 = R.range(2.6, 4.4), Hh = R.range(6.5, 9.5) * (birch ? 1.05 : 1), wide = Hh * (birch ? .36 : .52);
    const trunk = [], ph = R() * 9, lean = R.range(-.045, .045); for (let k = 0; k <= 22; k++) { const y = lerp(-26, y0 + Hh * .8, k / 22), t = clamp((y + 6) / (y0 + Hh * .8 + 6)); trunk.push({ c: V(x + Math.sin(y * .17 + ph) * .38 + lean * y, y, z + Math.cos(y * .15 + ph) * .3), r: r0 * lerp(1.12, .12, Math.pow(t, 1.35)) }); }
    tube(trunk, seg, x, birch); const at = y => { const f = clamp((y + 26) / (y0 + Hh * .8 + 26)) * 22, k = Math.min(21, Math.floor(f)); return { c: trunk[k].c.clone().lerp(trunk[k + 1].c, f - k), r: lerp(trunk[k].r, trunk[k + 1].r, f - k) }; };
    const C = at(y0 + Hh * .5).c; C.y = y0 + Hh * .46; const E = V(wide * 1.12, Hh * .62, wide), size = lerp(.95, 1.75, u), tips = [];
    const boughs = far ? 8 : 11; for (let k = 0; k < boughs; k++) {
      const f = (k + .3) / boughs, y = y0 - 1 + f * Hh * .72, s = at(y), a = k * 2.4 + R() * .7, L = wide * lerp(1.02, .45, f) * R.range(.85, 1.15), b = limb(s.c, V(Math.cos(a), lerp(.35, .9, f), Math.sin(a) * .85), L, Math.min(s.r * .62, .24 * big), .03, 6, .05); tube(b, far ? 5 : 7, x, birch);
      for (let j = 2; j <= 6; j++) tips.push([b[j].c, .55 + j * .06]);
      if (!far) for (let j = 0; j < 3; j++) { const o = b[2 + j], q = limb(o.c, V(Math.cos(a + (j % 2 ? 1 : -1) * .9), R.range(.1, .7), Math.sin(a + (j % 2 ? 1 : -1) * .9)), L * .5, o.r * .6, .014, 4, .04); tube(q, 5, x, birch); for (let m = 2; m <= 4; m++) tips.push([q[m].c, .6]); }
    }
    for (let k = 0; k < 4; k++) tips.push([at(y0 + Hh * (.45 + k * .11)).c, .7]);
    const m = Math.round(lerp(430, 170, Math.sqrt(u)) * (birch ? .72 : 1)); for (let k = 0; k < m; k++) { const [t, sp] = tips[Math.floor(R() * tips.length)]; sprig(V(t.x + gauss(sp * wide * .62), t.y + gauss(sp * 2) + .2, t.z + gauss(sp * wide * .5)), C, E, size, hue, x); }
  }
  // нижній ярус: верхівки дерев, що ростуть глибше в долині, суцільним килимом
  for (let i = 0; i < 46; i++) { const u = (i + R()) / 46, z = -8 - u * 46, x = (i * .618034 % 1) * W, w = R.range(3.2, 5.2) * (1 + u * .5), C = V(x, R.range(-11.5, -9) - u * 2, z), E = V(w, 4.2, w * .8), hue = R() < .3 ? R.range(.5, .95) : R.range(0, .3), m = Math.round(lerp(190, 110, u)); for (let k = 0; k < m; k++) { const a = R() * TAU, h = Math.pow(R(), .7), q = Math.sqrt(1 - h * h * .92) * Math.pow(R(), .3); sprig(V(x + Math.cos(a) * q * w + gauss(.7), C.y + h * 4 + gauss(1.1), z + Math.sin(a) * q * w * .8), C, E, lerp(1.1, 1.8, u), hue, x); } }

  const g = new THREE.BufferGeometry(), at = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); at('position', P, 3); at('normal', N, 3); at('uv', U, 2); at('aX', X, 2); g.setIndex(I);
  const tm = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime, uBark, fogDensity: uTheme, uDim, uOff },
    vertexShader: `uniform vec3 uOff; attribute vec2 aX; varying vec3 vRel,vN; varying vec2 vU; varying float vB,vY; ${WRAP} void main(){ vec3 w=position+uOff; w.x+=wrapX(aX.x)-aX.x; vN=normal; vB=aX.y; vU=uv; vY=w.y; vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform vec3 uDim; uniform sampler2D uBark; varying vec3 vRel,vN; varying vec2 vU; varying float vB,vY; ${NOISE}${SKY}
      void main(){ vec4 t=texture2D(uBark,vU); vec3 n=normalize(vN); vec3 s=normalize(vec3(n.z,0.,-n.x)+1e-4); n=normalize(n-s*(t.a-.5)*1.5*(1.-vB*.7)-vec3(0.,1.,0.)*(t.b-.5)*.7);
        vec3 c=mix(vec3(.040,.027,.020),vec3(.27,.175,.115),t.r)*(.75+.5*t.g);
        vec2 bp=vec2(vU.x*9.,vU.y*1.7); float mk=smoothstep(.60,.70,vn(bp*vec2(1.6,.9)+vec2(0.,vn(bp*3.)*.4)))*.9; mk=max(mk,smoothstep(.70,.78,vn(vU*vec2(46.,5.)+7.))*.7);
        c=mix(c,mix(vec3(.76,.69,.58)*(.82+.25*t.g),vec3(.06,.052,.047),mk),vB);
        float key=max(dot(n,normalize(vec3(-.45,.5,.7))),0.), rim=pow(1.-abs(dot(n,normalize(vRel))),2.5)*max(dot(n,SUN)+.35,0.);
        c=c*(vec3(.36,.46,.46)+key*vec3(1.15,.98,.72))*mix(1.,.55,smoothstep(2.5,6.,vY))+rim*vec3(1.,.66,.3)*.4;
        gl_FragColor=vec4(applyFog(c*uDim*1.1,vRel),1.); }` }));
  tm.frustumCulled = false; scene.add(tm);

  const pg = new THREE.PlaneGeometry(2, 2), f = new THREE.InstancedBufferGeometry(); f.index = pg.index; f.attributes.position = pg.attributes.position; f.attributes.uv = pg.attributes.uv;
  const order = [...Array(cn.length / 4).keys()].sort((a, b) => cp[b * 4 + 2] - cp[a * 4 + 2]), re = a => { const o = new Float32Array(a.length); order.forEach((i, k) => { for (let c = 0; c < 4; c++) o[k * 4 + c] = a[i * 4 + c]; }); return o; }; // спершу ближчі: менше перемальовування
  inst(f, 'aP', re(cp), 4); inst(f, 'aN', re(cn), 4); inst(f, 'aS', re(ca), 4); f.instanceCount = order.length;
  const fm = new THREE.Mesh(f, new THREE.ShaderMaterial({ uniforms: { uTime, fogDensity: uTheme, uDim, uOff, map: { value: sprigTexture() } }, alphaToCoverage: true, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aP,aN,aS; uniform vec3 uOff; uniform float uTime; varying vec2 vU; varying vec3 vRel,vN; varying vec3 vK; ${NOISE}${WRAP}
      void main(){ vec3 c=aP.xyz+uOff; c.x+=wrapX(aP.w)-aP.w; float sw=sin(uTime*.9+c.x*.22+c.z*.4); c.x+=sw*.09; c.y+=sin(uTime*1.3+aS.y*6.28)*.045;
        vec3 back=normalize(cameraPosition-c), n=aN.xyz, rnd=fract(aS.y*vec3(17.3,91.7,43.1))*2.-1.;
        // гілочка дивиться назовні крони й трохи звисає; площина лише частково повернута до камери
        vec3 up=normalize(n+rnd*.75+vec3(0.,-.18,0.)), f=normalize(back+rnd.zxy*.55); up=normalize(up-f*dot(up,f)+1e-4); vec3 r=cross(up,f); float a=sw*.05+(aS.y-.5)*.5; vec3 u2=up*cos(a)+r*sin(a); r=cross(u2,f);
        vec3 w=c+(r*position.x+u2*position.y)*aS.x; vU=(uv+vec2(mod(aS.w,2.),floor(aS.w*.5)))*.5;
        float big=vn(vec2(aP.x*.42+aP.z*.3,aP.y*.5))*.7+vn(vec2(aP.x*1.1,aP.y*1.2+aP.z))*.3; // світлі й тінисті місця без меж
        vN=normalize(n*.8+vec3(0.,.35,0.)+rnd*.32); vK=vec3(aN.w,aS.z,big); vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform vec3 uDim; uniform sampler2D map; varying vec2 vU; varying vec3 vRel,vN,vK; ${SKY}
      void main(){ vec4 t=texture2D(map,vU); float a=clamp((t.a-.38)/max(fwidth(t.a),.0001)+.5,0.,1.); if(a<.05) discard; t.rgb/=max(t.a,.3);
        vec3 n=normalize(vN); float sky=dot(n,normalize(vec3(-.35,.8,.45)))*.5+.5; float h=clamp(vK.x+(t.g-.5)*.22+(vK.z-.5)*.5,0.,1.), ao=mix(.30,1.,smoothstep(.15,.95,vK.y))*(.62+.76*vK.z);
        float l=(sky*.75+.18)*ao*(.45+.65*t.r);
        vec3 lo=mix(vec3(.020,.065,.034),vec3(.17,.060,.014),h), hi=mix(vec3(.23,.42,.08),vec3(.90,.43,.07),h); hi=mix(hi,vec3(.52,.50,.09),(1.-abs(h*2.-1.))*.55);
        if(thm()==42){ float sn=smoothstep(.25,.8,vN.y*.7+t.r*.5); lo=mix(lo*.6,vec3(.20,.27,.38),sn); hi=mix(hi*.5,vec3(.86,.92,1.),sn); } // сніг на гілках
        vec3 c=mix(lo,hi,l*1.15); float s=max(dot(normalize(vRel),SUN),0.);
        c+=hi*vec3(1.15,.95,.42)*(pow(s,3.)*.6*t.r*ao+max(dot(n,SUN),0.)*.22*ao);
        gl_FragColor=vec4(applyFog(c*uDim,vRel),a); }` }));
  fm.frustumCulled = false; scene.add(fm); return [tm, fm];
}
