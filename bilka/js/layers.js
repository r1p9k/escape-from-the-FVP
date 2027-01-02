// Глибина лісу, прорахована у Blender (tex-src/forest.py): кілька безшовних смуг на справжній відстані одна за одною.
// Між ними живі туман і промені, тож тло рухається, хоч світло в ньому вже «запечене».
import * as THREE from 'three';
import { uTime, NOISE } from './common.js';
const load = f => { const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; /* крони продовжуються вгору */ t.anisotropy = 4; const i = new Image(); t.wait = new Promise((ok, no) => { i.onload = () => { t.image = i; t.needsUpdate = true; ok(); }; i.onerror = () => no(new Error(f)); }); t.wait.catch(() => {}); i.src = `tex/${f}.webp`; return t; };
// [z, ширина одного повтору, висота, низ, сила туману перед смугою]
const SET = { far: [-46, 104, 41.6, -15.5, .55], mid: [-27, 70, 25.45, -9.9, .42], near: [-14, 50, 15.6, -6.6, .16] };
const TONE = { forest: { top: [.05, .17, .18], low: [.09, .32, .31], sun: [1.0, .56, .17], mist: [.16, .42, .40], gain: 1.12 }, winter: { base: [.07, .13, .27], top: [.13, .16, .36], low: [.42, .40, .58], sun: [1.0, .60, .42], mist: [.34, .44, .66], gain: 1.0, glow: .4, tint: [.66, .78, 1.02] },
  night: { tex: 'forest', lift: 3.4, back: 4, top: [.03, .045, .15], low: [.10, .14, .30], sun: [.55, .66, 1.0], mist: [.17, .24, .44], gain: 1.0, tint: [.62, .80, 1.45] },
  day: { tex: 'forest', lift: 3.4, back: 6, open: 1, top: [0, 0, 0], low: [0, 0, 0], sun: [1.0, .80, .42], mist: [.62, .62, .40], gain: 1.9, tint: [1.15, 1.0, .72] } };
const tex = {};
export function layers(name) {
  const T = TONE[name], [lift, back, tint] = [T.lift || 0, T.back || 0, T.tint || [1, 1, 1]], v3 = a => `vec3(${a.map(x => x.toFixed(3)).join()})`, out = [];
  const plane = (z, h, y, order, uniforms, frag, blend) => {
    const g = new THREE.PlaneGeometry(1, 1), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime, ...uniforms }, transparent: true, depthWrite: false, blending: blend || THREE.NormalBlending,
      // смуга тримається камери, а візерунок ковзає справжньою відстанню; по висоті камера майже не зсуває тло
      vertexShader: `varying vec2 u; varying float wx; void main(){ u=vec2(uv.x,uv.y*2.6-1.); vec3 w=vec3(cameraPosition.x+position.x*${(-z * 5 + 60).toFixed(1)},${y.toFixed(2)}+(uv.y*2.6-1.)*${h.toFixed(2)}+(cameraPosition.y-1.5)*.86,${z.toFixed(1)}); wx=w.x; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec2 u; varying float wx; uniform float uTime; ${NOISE}${frag}` }));
    m.frustumCulled = false; m.renderOrder = order; out.push(m); };
  if (!T.open) plane(-60, 60, 10, -9, {}, `void main(){ float y=u.y*60.+10.; vec3 c=mix(${v3(T.low)},${v3(T.top)},smoothstep(-6.,26.,y)); float x=(u.x-.56)*360.; c+=${v3(T.sun)}*(exp(-(x*x*.0016+(y-13.)*(y-13.)*.006))*${(T.glow || .03).toFixed(2)}+exp(-(x*x*.0002+(y-10.)*(y-10.)*.0016))*.03); gl_FragColor=vec4(c,1.); }`);
  let o = -8; for (const k of ['far', 'mid', 'near']) { const [z0, w, h, y0, fog] = SET[k], z = z0 - back, y = y0 + lift, t = tex[(T.tex || name) + k] ||= load(`${T.tex || name}-${k}`);
    (layers.wait ||= []).push(t.wait);
    plane(z, h, y, o++, { t: { value: t } }, `uniform sampler2D t; void main(){ vec2 q=vec2(wx/${w.toFixed(1)},max(u.y,.002)); q.x+=sin(uTime*.8+wx*.35+u.y*9.)*.00045*smoothstep(.45,.95,min(u.y,1.)); vec4 c=texture2D(t,q,-.4); if(c.a<.01) discard; c.rgb*=${v3(tint)}*mix(.35,1.,smoothstep(-.02,.30,u.y)); ${k === 'near' ? `c=mix(vec4(${v3(T.base || [.004, .016, .011])},1.),c,smoothstep(.01,.13,u.y));` : ''} gl_FragColor=vec4(c.rgb*${T.gain.toFixed(2)},c.a); }`);
    plane(z + 2.5, h, y, o++, {}, `void main(){ float n=vn(vec2(wx*.045-uTime*.02,u.y*3.2))*.6+vn(vec2(wx*.11+uTime*.03,u.y*7.+uTime*.01))*.4; float a=smoothstep(.30,.85,n)*smoothstep(.0,.16,u.y)*smoothstep(.62,.2,u.y)*${fog.toFixed(2)}; gl_FragColor=vec4(${v3(T.mist)},a); }`);
  }
  // косі промені крізь крони
  plane(-20, 34, -9 + lift, -4, {}, `void main(){ float y=u.y*34.-9., x=wx*.9-y*.55; float b=vn(vec2(x*.16,uTime*.035))*.6+vn(vec2(x*.47,uTime*.06+4.))*.4; float a=smoothstep(.50,.82,b)*smoothstep(-7.,7.,y)*smoothstep(25.,15.,y); gl_FragColor=vec4(${v3(T.sun)}*a*.26,1.); }`, THREE.AdditiveBlending);
  return out;
}
export const preload = name => { for (const k in SET) tex[name + k] ||= load(`${name}-${k}`); }; // наперед, щоб картина не з'являлась порожньою
