// Спільне: випадковість, шум, небо й туман (єдина функція неба для купола і для туману,
// тому далекі дерева розчиняються в ньому без шва).
import * as THREE from 'three';
import { PALETTE } from './themes.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = list => list[Math.floor(f() * list.length)];
  return f;
}

export const SUN = new THREE.Vector3(0.5, 0.3, -0.72).normalize();   // видиме сонце, світить у спину білці
export const uTime = { value: 0 };

const v3 = v => `vec3(${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)})`;

export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 g2(vec2 i){return vec2(h21(i),h21(i+71.7))*2.-1.;}
float vn(vec2 p){p=mat2(.8,.6,-.6,.8)*p;vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  float n=mix(mix(dot(g2(i),f),dot(g2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g2(i+vec2(0,1)),f-vec2(0,1)),dot(g2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);
  return clamp(.5+n*.95,0.,1.);}
// для розтягнутих візерунків кори: сітка не повертається, щоб волокна йшли вздовж
float vs(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  float n=mix(mix(dot(g2(i),f),dot(g2(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g2(i+vec2(0,1)),f-vec2(0,1)),dot(g2(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);
  return clamp(.5+n*.95,0.,1.);}
`;

// плями світла крізь крони: однакові для землі й трави
export const DAPPLE = 'float dapple(vec2 p){ float a=vn(p*vec2(.16,.24)+3.)*.65+vn(p*vec2(.55,.8))*.35; return mix(.50,1.28,smoothstep(.36,.60,a)); }\n';

export const SKY = /* glsl */`
const vec3 SUN=${v3(SUN)};
${PALETTE}
uniform float fogDensity; // номер місцевості: цю змінну three.js сам роздає всім матеріалам із туманом
int thm(){ return int(fogDensity+.5)*7; }
vec3 skyCol(vec3 d){
  int k=thm(); float s=max(dot(d,SUN),0.);
  vec3 c=mix(PL[k],PL[k+1],smoothstep(-.02,.30,d.y));
  c=mix(c,PL[k+2],smoothstep(.22,.95,d.y));
  c=mix(c,PL[k+3],smoothstep(.04,-.42,d.y));
  c*=mix(PL[k+4],PL[k+5],pow(s,3.)); // світло лишається тільки з боку сонця: глибина темніша
  return c+PL[k+6]*(pow(s,9.)*.31+pow(s,40.));
}
vec3 applyFog(vec3 c,vec3 rel){
  float D=length(rel);
  int q=thm(); float f=1.-exp(-pow(D*(q==7||q==14?.0108:.0145),1.7));
  float low=smoothstep(-2.,-15.,rel.y+cameraPosition.y)*.6*smoothstep(4.,18.,D);
  c=mix(c,skyCol(rel/max(D,.001)),clamp(f+low*(1.-f),0.,1.));
  return (c.r>=0.&&c.g>=0.&&c.b>=0.)?min(c,vec3(40.)):vec3(.1); // жоден зламаний піксель не потрапляє у світіння
}
`;

// Підміняємо стандартний туман three.js на наш, з кольором неба
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vRel;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvRel=transpose(mat3(viewMatrix))*mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vRel;\n${SKY}\n#endif`;
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=applyFog(gl_FragColor.rgb,vRel);\n#endif';
