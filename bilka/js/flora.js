// Трави, квіти, кущі й дерева: відскановані рослини, зняті на картки разом із нахилом поверхні,
// тому світло кожної місцевості лягає на них по-справжньому.
import * as THREE from 'three';
import { rng, uTime, NOISE, SKY, DAPPLE } from './common.js';
import { uTheme, uDim } from './themes.js';
import { uPlant, uPlantN, uTree, uTreeN, uTuft, uTuftN } from './tex.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// номер картки: [колонка, ряд, ширина відносно висоти рослини]
export const PL = { grass: 0, grass2: 1, tall: 2, seed: 3, fern: 4, dand: 5, pink: 6, nettle: 7, dand2: 8, orange: 9, reed: 10, dock: 11 };
const cross = (() => { const p = [], u = [], i = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + .25, c = Math.cos(a) * .5, s = Math.sin(a) * .5, o = k * 4; p.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); u.push(0, 0, 1, 0, 1, 1, 0, 1); i.push(o, o + 1, o + 2, o, o + 2, o + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(12).fill([0, 1, .2]).flat(), 3)); g.setIndex(i); return g; })();
const plantMat = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide, alphaTest: .42, alphaToCoverage: true });
plantMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTime, uPlant, uPlantN });
  sh.vertexShader = 'uniform float uTime; attribute float aCell; varying vec3 vP; varying vec2 vG;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 o=instanceMatrix[3].xyz; float y=position.y; transformed.x+=y*y*(.11*sin(uTime*1.5+o.x*.7+o.z*.5)+.035*sin(uTime*4.3+o.x*3.)); vG=o.xz; vP=vec3((uv.x+mod(aCell,4.))*.25,1.-(floor(aCell*.25)+1.-uv.y)/3.,uv.y); }`);
  sh.fragmentShader = `uniform sampler2D uPlant,uPlantN; varying vec3 vP; varying vec2 vG; ${NOISE}${DAPPLE}\n` + sh.fragmentShader.replace('#include <color_fragment>', `vec4 pt=texture2D(uPlant,vP.xy); float pg=smoothstep(1.,1.25,pt.g/max(pt.r,.004)); diffuseColor.a=pt.a;
    { vec3 k=diffuseColor.rgb; int th=thm(); vec3 g=pt.rgb*vec3(1.5,2.1,1.0)*dapple(vG); if(th==14) g*=vec3(1.3,1.,.8); if(th==35) g*=vec3(.7,.95,1.1); diffuseColor.rgb=mix(pt.rgb*1.35,g*k,max(pg,.25))*mix(.22,1.05,smoothstep(0.,.36,vP.z)); }`)
    .replace('#include <normal_fragment_begin>', 'vec3 pn=texture2D(uPlantN,vP.xy).xyz*2.-1.; vec3 normal=normalize((viewMatrix*vec4(-.1,1.,.5,0.)).xyz+vec3(pn.xy,0.)*1.2); vec3 nonPerturbedNormal=normal;')
    .replace('#include <opaque_fragment>', `{ vec3 sv=normalize((viewMatrix*vec4(SUN,0.)).xyz); outgoingLight+=diffuseColor.rgb*vec3(1.2,1.1,.5)*(pow(max(dot(-normalize(vViewPosition),sv),0.),3.)*1.1+.12)*pg; }\n#include <opaque_fragment>`); };
plantMat.customProgramCacheKey = () => 'plants';
export function plants(list) { // [x, y, z, ширина картки, рослина, відтінок]
  const g = cross.clone(), cell = new Float32Array(list.length), m = new THREE.InstancedMesh(g, plantMat, list.length), M = new THREE.Matrix4(), C = new THREE.Color(), q = new THREE.Quaternion(), R = rng(list.length + 5);
  list.sort((a, b) => b[2] - a[2]).forEach(([x, y, z, s, k, c], i) => { M.compose(V(x, y, z), q.setFromAxisAngle(V(0, 1, 0), R() * 6.28), V(s, s * R.range(.85, 1.2), s)); m.setMatrixAt(i, M); cell[i] = k; m.setColorAt(i, C.set(c || '#ffffff').multiplyScalar(R.range(.75, 1.15))); });
  g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1)); m.frustumCulled = false; m.receiveShadow = true; const d = m.dispose.bind(m); m.dispose = () => { g.dispose(); d(); }; return m;
}
const TINT = ['#f4ffd0', '#ffffff', '#dff0b0', '#fff0b8', '#e8ffc8'];
export function meadow(R, n, x0, x1, H, skip, { near = .62, flowers = .1, front = 3.4, far = 24 } = {}) { // килим трав: густіший і вищий далі від стежки
  const L = []; for (let i = 0; i < n; i++) { const a = i / n, z = a < .5 ? R.range(-4.2, front) : a < .8 ? -R.range(3, 11) : -R.range(9, far), x = R.range(x0, x1); if (Math.abs(z) < near || skip?.(x, z)) continue; const e = Math.min(1, Math.max(0, (Math.abs(z) - near) / 1.6)), s = (z > 0 ? .34 + .32 * e : .42 + .55 * e) * (a < .5 ? 1 : a < .8 ? 1.25 : 1.7) * R.range(.75, 1.25), r = R(); let k = r < .42 ? 0 : r < .74 ? 1 : r < .87 ? 2 : r < .93 ? 3 : r < .955 ? 11 : 4; if (k === 4 && e < .8) k = 0; if (R() < flowers && e > .15) k = R.pick([5, 8, 6, 9, 5, 6]); L.push([x, H(x, z) - .03 * s, z, k === 6 ? s * 1.05 : s, k, R.pick(TINT)]); } return L;
}
/* дерева й кущі тла: один виклик на місцевість */
export function grove(list, W) { // [x, y, z, розмір картки, картка, відтінок 0–1, дзеркало]; картки 0–3 листяні, 4–6 ялини, 7–10 кущі
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; list.sort((a, b) => b[2] - a[2]); const A = new Float32Array(list.flatMap(t => t.slice(0, 4))), B = new Float32Array(list.flatMap(t => [t[4], t[5], t[6] ? -1 : 1, 0]));
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime, uDim, fogDensity: uTheme, uTree, uTreeN, uTuft, uTuftN }, alphaToCoverage: true,
    vertexShader: `attribute vec4 aP,aK; uniform float uTime; varying vec2 u; varying vec3 vRel; varying vec4 k; varying float y; void main(){ float c=aK.x; bool fir=c>3.5&&c<6.5; y=position.y+.5; vec2 p=vec2(position.x*aK.z,position.y)+.5;
      u=c<3.5?vec2((p.x+mod(c,2.))*.5,1.-(floor(c*.5)+1.-p.y)/3.):fir?vec2((p.x+c-4.)*.25,p.y/3.):vec2((p.x+mod(c-7.,2.))*.5,1.-(floor((c-7.)*.5)+1.-p.y)*.5); k=vec4(aK.y,c,aK.z,fract(aP.x*.37));
      vec3 w=aP.xyz; w.x+=mod(aP.x-cameraPosition.x+${W / 2}.,${W}.)-${W / 2}.+cameraPosition.x-aP.x; vec2 s=vec2(fir?.5:1.,1.)*aP.w; w.xy+=vec2(position.x*s.x,(c>6.5?position.y+.32:y)*s.y); w.x+=y*y*sin(uTime*.8+aP.x)*.012*aP.w; vRel=w-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D uTree,uTreeN,uTuft,uTuftN; uniform vec3 uDim; uniform float uTime; varying vec2 u; varying vec3 vRel; varying vec4 k; varying float y; ${NOISE}${SKY}
      void main(){ bool tu=k.y>6.5; vec4 t=tu?texture2D(uTuft,u):texture2D(uTree,u); float a=clamp((t.a-.4)/max(fwidth(t.a),.001)+.5,0.,1.); if(a<.04) discard; vec3 m=(tu?texture2D(uTuftN,u):texture2D(uTreeN,u)).rgb;
        vec3 n=vec3((m.xy*2.-1.)*vec2(k.z,1.),0.); n.z=sqrt(max(0.,1.-dot(n.xy,n.xy))); n=normalize(n); float lf=smoothstep(.25,.55,1.-t.b/max(t.g,.004))*smoothstep(1.3,1.1,t.r/max(t.g,.004)), L=dot(t.rgb,vec3(.35,.6,.05));
        float h=clamp(k.x+(vn(u*23.)-.5)*.3+(k.w-.5)*.15,0.,1.); vec3 fol=mix(mix(vec3(.40,.90,.13),vec3(1.35,1.02,.08),smoothstep(0.,.5,h)),vec3(2.3,.62,.05),smoothstep(.5,1.,h)); if(k.y>3.5&&!tu) fol=vec3(.55,.98,.50); vec3 al=mix(t.rgb*.9,fol*L*1.3,lf); al*=.55+1.5*L/(L+.10);
        if(thm()==42) al=mix(al*.6,vec3(.40,.47,.60),smoothstep(.2,.85,n.y*.7+.35*m.b+(L-.1))*.85);
        float ao=mix(.14,1.2,smoothstep(.2,.95,m.b))*mix(.62,1.,smoothstep(.0,.6,y)), key=max(dot(n,normalize(vec3(-.5,.62,.6))),0.), s=max(dot(normalize(vRel),SUN),0.);
        vec3 c=al*ao*(vec3(.72,.86,1.)*(.55+.45*n.y)+key*vec3(2.9,2.45,1.75)); c+=al*lf*vec3(2.2,1.8,.6)*(pow(s,4.)*1.3*ao+max(dot(n,SUN),0.)*.35);
        gl_FragColor=vec4(applyFog(c*uDim*1.7,vRel),a); }` }));
  m.frustumCulled = false; return m;
}
/* м'які тіні під деревами й хатами */
export function blobs(list, H, W) { // [x, z, rx, rz, сила]
  const p = [], u = [], x = [], i = [], n = 8; for (const [X, Z, rx, rz, f] of list) { const o = p.length / 3; for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const U = a / n * 2 - 1, v = b / n * 2 - 1; p.push(X + U * rx, H(X + U * rx, Z + v * rz) + .035, Z + v * rz); u.push(U, v, f); x.push(X); if (a && b) { const k = o + a * (n + 1) + b, q = k - n - 1; i.push(q - 1, q, k - 1, q, k, k - 1); } } }
  const g = new THREE.BufferGeometry(), at = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); at('position', p, 3); at('aU', u, 3); at('aX', x, 1); g.setIndex(i);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: `attribute vec3 aU; attribute float aX; varying vec3 u; varying float d; void main(){ u=aU; vec3 w=position; w.x+=mod(aX-cameraPosition.x+${W / 2}.,${W}.)-${W / 2}.+cameraPosition.x-aX; d=length(w-cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: 'varying vec3 u; varying float d; void main(){ float r=length(u.xy); gl_FragColor=vec4(.015,.02,.012,smoothstep(1.,.1,r)*u.z*exp(-d*.018)); }' })); m.frustumCulled = false; m.renderOrder = 1; return m;
}
