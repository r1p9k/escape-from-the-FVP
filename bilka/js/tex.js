// Відскановані матеріали й рослини (Poly Haven, CC0). Текстури створюються одразу, а картинки приходять пізніше.
import * as THREE from 'three';
const img = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(f)); i.src = 'tex/' + f + '.webp'; });
const flat = (f, srgb) => { const t = new THREE.Texture(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.wait = img(f).then(i => { t.image = i; t.needsUpdate = true; }); return t; };
const S = 512, N = 16;
const layers = (f, srgb) => { // 16 безшовних клітинок одного аркуша → шари, щоб кожна повторювалась без швів
  const t = new THREE.DataArrayTexture(new Uint8Array(4 * N).fill(128), 1, 1, N); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  t.wait = img(f).then(i => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(S * S * 4 * N); for (let k = 0; k < N; k++) { x.drawImage(i, k % 4 * S, (k >> 2) * S, S, S, 0, 0, S, S); d.set(x.getImageData(0, 0, S, S).data, k * S * S * 4); } t.dispose(); t.image = { data: d, width: S, height: S, depth: N }; t.generateMipmaps = true; t.needsUpdate = true; }); return t;
};
const u = value => ({ value });
export const uMat = u(layers('mat', true)), uMatN = u(layers('mat-n')), uTree = u(flat('trees', true)), uTreeN = u(flat('trees-n')), uTuft = u(flat('tufts', true)), uTuftN = u(flat('tufts-n')), uPlant = u(flat('plants', true)), uPlantN = u(flat('plants-n'));
export const ready = Promise.all([uMat, uMatN, uTree, uTreeN, uTuft, uTuftN, uPlant, uPlantN].map(x => x.value.wait));
// шари матеріалів
export const MAT = { grass: 0, dirt: 1, leaves: 2, thatch: 3, tile: 4, tile2: 5, plaster: 6, dark: 7, wood: 8, brick: 9, snow: 10, bark: 11, stone: 12, moss: 13, mud: 14, plank: 15 };
const MEAN = [[.205, .151, .065], [.409, .228, .11], [.124, .073, .027], [.13, .094, .054], [.223, .074, .029], [.238, .064, .017], [.386, .347, .333], [.069, .047, .035], [.189, .095, .036], [.092, .048, .028], [.157, .156, .161], [.067, .055, .033], [.204, .186, .157], [.082, .063, .036], [.114, .076, .026], [.336, .196, .082]];
export const MATS = /* glsl */`uniform sampler2DArray uMat,uMatN;
const vec3 MEAN[16]=vec3[16](${MEAN.map(m => `vec3(${m.map(v => v.toFixed(3))})`).join()});
// нахил поверхні за картою нормалей без дотичних: через похідні
vec3 bumpN(vec3 n,vec3 P,vec2 ux,vec2 uy,vec2 g){ vec3 sx=dFdx(P),sy=dFdy(P),a=cross(sy,n),b=cross(n,sx); vec3 T=a*ux.x+b*uy.x,B=a*ux.y+b*uy.y; float d=max(dot(T,T),dot(B,B)); if(!(d>1e-20&&d<1e20)) return n; float s=inversesqrt(d); return normalize(T*(g.x*s)+B*(g.y*s)+n); }
`;
