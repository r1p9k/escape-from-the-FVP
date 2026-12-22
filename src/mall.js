'use strict';
// ===== Локація «Торговий центр»: зимовий вечір, засніжена парковка й величезний ТРЦ «Зорепад» =====
// ТЦ — ряд секцій (супермаркет, галереї, атріум, кіно, паркінг). Кожна секція — звичайна будівля (W.backs),
// тож захоплення, сітки, фанера, проломи й обвал працюють як завжди; нове — висота поверху (b.fh), скло й ескалатори.
// Під усім ТЦ — підземний паркінг (hides 'pipe' з garage), тобто окремий нижній маршрут для людей і дронів.
const MALL_FH = 150;                  // висота поверху ТЦ
const MALL_DOOR = 92;                 // висота проходів між секціями
const GAR_H = 100, GAR_DEPTH = 134;   // підземний паркінг: висота й глибина підлоги
const ESC_RUN = 230, ESC_V = 70;      // довжина ескалатора по горизонталі, швидкість стрічки
const MALL_SEC = {
  market: { name: 'супермаркет', acc: 'супермаркет', floors: ['market', 'market'] },
  gallery: { name: 'галерея', acc: 'галерею', floors: ['fashion', 'toys', 'food'] },
  gallery2: { name: 'галерея', acc: 'галерею', floors: ['toys', 'fashion', 'food'] },
  atrium: { name: 'атріум', acc: 'атріум', floors: ['atrium', 'atrium', 'atrium'] },
  cinema: { name: 'кінотеатр', acc: 'кінотеатр', floors: ['food', 'cinema', 'cinema'] },
  deck: { name: 'паркінг', acc: 'паркінг', floors: ['park', 'park'] },
};
const MALL_PLAN = [
  ['market', 'gallery', 'atrium', 'gallery2', 'cinema', 'deck'],
  ['market', 'gallery', 'atrium', 'gallery2', 'cinema', 'atrium', 'gallery', 'deck'],
  ['market', 'gallery', 'atrium', 'gallery2', 'cinema', 'gallery', 'atrium', 'gallery2', 'market', 'cinema', 'deck'],
];

LOCATIONS.push({ id: 'mall', name: 'Торговий центр' });
FEATURES.mall = { pcar: 3.2, pvan: 1.2, fir: 2, lamp: 1.4, vehicle: 1, block: 0.6, sewer: 0.5, cache: 0.9 };
Object.assign(SOLID_HP, { pcar: 3, pvan: 4, planter: 3, bench: 2, gifts: 1, carts: 2 });

F.pcar = (W, x) => {
  const n = RND() < 0.35 ? 2 : 1;
  for (let i = 0; i < n; i++) addSolid(W, { type: 'pcar', x: x + i * 128, y: gAt(W, x + i * 128 + 54) - 42, w: 108, h: 46 });
  if (RND() < 0.5) W.mdec.push({ n: 'lamp', x: x - 24 });
  return n * 128;
};
F.pvan = (W, x) => { addSolid(W, { type: 'pvan', x, y: gAt(W, x + 60) - 54, w: 122, h: 58 }); return 130; };
F.lamp = (W, x) => { W.mdec.push({ n: 'lamp', x }); if (RND() < 0.6) addSolid(W, { type: 'bench', x: x + 30, y: gAt(W, x + 55) - 24, w: 50, h: 26 }); return 90; };
F.fir = (W, x) => {
  const w = rand(200, 380);
  for (let tx = x + 20; tx < x + w; tx += rand(46, 74)) W.trees.push({ x: tx, h: rand(120, 200), r: 34, kind: 'fir', seed: RND() });
  W.covers.push({ type: 'trees', x, w, y: minGround(W, x, x + w) - 200, h: 215 });
  return w;
};

// ---- Побудова ----
function mallSection(W, kind, x, w, g, prev, next) {
  const S = MALL_SEC[kind], floors = S.floors.length, fh = MALL_FH, T = 14, roofY = g - floors * fh;
  const b = { x, y: roofY, w, h: g - roofY, seed: RND(), floors, fh, mall: kind, name: S.name, acc: S.acc, open: [] };
  W.backs.push(b);
  const s0 = W.solids.length, x1 = x + w;
  // бічні стіни: до сусідньої секції — прохід, назовні — двері внизу та скло вище
  for (const [wx, nb] of [[x, prev], [x1 - T, next]]) for (let k = 0; k < floors; k++) {
    const top = g - (k + 1) * fh, bot = g - k * fh;
    if (k === 0 || (nb && k < MALL_SEC[nb].floors.length)) addSolid(W, { type: 'wall', x: wx, y: top, w: T, h: fh - MALL_DOOR });
    else if (kind === 'deck') addSolid(W, { type: 'wall', x: wx, y: bot - 34, w: T, h: 34 });
    else {
      addSolid(W, { type: 'wall', x: wx, y: top, w: T, h: 18 });
      addSolid(W, { type: 'glass', x: wx + 4, y: top + 18, w: 6, h: fh - 34 });
      addSolid(W, { type: 'wall', x: wx, y: bot - 16, w: T, h: 16 });
    }
  }
  const cx = x + w / 2, esc = (xa, ya, xb, yb) => W.escs.push({ x0: xa, y0: ya, x1: xb, y1: yb, b });
  // перекриття з отворами: в атріумі — на всю середину, в галереях — під ескалатор
  for (let k = 1; k < floors; k++) {
    const y = g - k * fh;
    let a, c;
    if (kind === 'atrium') { const e = k === 1 ? w * 0.28 : w * 0.28 - ESC_RUN; a = x + e; c = x1 - e; }
    else if (kind === 'deck' || kind === 'market') { a = x1 - 130 - ESC_RUN; c = a + ESC_RUN + 16; }
    else { a = cx + (k === 1 ? -330 : 90); c = a + ESC_RUN + 16; }
    b.open.push({ k, a, b: c });
    addSolid(W, { type: 'floor', thin: true, x: x + T, y, w: a - x - T, h: 10 });
    addSolid(W, { type: 'floor', thin: true, x: c, y, w: x1 - T - c, h: 10 });
    if (kind === 'atrium') { esc(a, y, a + ESC_RUN, y + fh); esc(c - ESC_RUN, y + fh, c, y); }
    else if (k === 1) esc(a, y, a + ESC_RUN, y + fh);
    else esc(c - ESC_RUN, y + fh, c, y);
  }
  // дах: в атріумі — скляний ліхтар із шибок
  if (kind === 'atrium') {
    const e = w * 0.2;
    addSolid(W, { type: 'roof', x, y: roofY - 14, w: e, h: 14 });
    addSolid(W, { type: 'roof', x: x1 - e, y: roofY - 14, w: e, h: 14 });
    const n = Math.round((w - 2 * e) / 90), pw = (w - 2 * e) / n;
    for (let i = 0; i < n; i++) if (RND() > 0.12) addSolid(W, { type: 'glass', x: x + e + i * pw, y: roofY - 11, w: pw, h: 6 });
    b.sky = [x + e, x1 - e, pw];
  } else addSolid(W, { type: 'roof', x, y: roofY - 14, w, h: 14 });
  // службові драбини біля лівого краю, остання — на дах
  for (let k = 0; k < floors; k++) W.ladders.push({ x: x + 46 + (k % 2) * 40, top: k === floors - 1 ? roofY - 14 : g - (k + 1) * fh, bottom: g - k * fh, roof: k === floors - 1 || undefined });
  W.covers.push({ type: 'ruin', x: x + T, w: w - 2 * T, y: roofY, h: g - roofY + 6 });
  // меблі: низькі, через них перестрибують; не під ескалатором і не в проході
  const clear = (px, pw, k) => (!k || !b.open.some((o) => o.k === k && px + pw > o.a - 20 && px < o.b + 20)) &&
    !W.escs.some((e) => e.b === b && Math.abs(Math.max(e.y0, e.y1) - (g - k * fh)) < 5 && px + pw > e.x0 - 30 && px < e.x1 + 50) &&
    !W.ladders.some((l) => l.x > px - 30 && l.x < px + pw + 30 && l.x > x && l.x < x1);
  const FUR = { market: ['carts', 'gifts', 'carts'], deck: ['pcar', 'pcar', 'carts'], cinema: ['bench', 'planter'], atrium: ['planter', 'bench', 'gifts'], gallery: ['bench', 'planter', 'gifts'], gallery2: ['planter', 'bench', 'gifts'] };
  const DIM = { carts: [62, 34], gifts: [54, 38], pcar: [108, 42], bench: [52, 24], planter: [52, 40] };
  for (let k = 0; k < floors; k++) {
    const y = g - k * fh;
    let last = -1e9;
    for (let px = x + 130 + rand(0, 60); px < x1 - 130; px += rand(150, 280)) {
      const t = pick(FUR[kind]), D = DIM[t];
      if (px - last < 150 || !clear(px, D[0], k) || (kind === 'atrium' && !k && Math.abs(px + 26 - cx) < 190)) continue;
      addSolid(W, { type: t, x: px, y: y - D[1], w: D[0], h: D[1] + (k ? 0 : 3), hp: SOLID_HP[t] });
      last = px;
    }
    const free = (m) => { for (let i = 0; i < 20; i++) { const px = rand(x + 60, x1 - 60); if (clear(px - m, m * 2, k) && !W.solids.slice(s0).some((s) => !s.thin && s.y < y - 2 && s.y + s.h > y - 20 && px > s.x - 14 && px < s.x + s.w + 14)) return px; } return null; };
    for (let i = randi(1, 3); i > 0; i--) { const px = free(6); if (px != null) W.props.push({ type: weighted(PROP_KINDS), x: px, y }); }
    const wp = free(10); if (wp != null) W.pickups.push({ type: RND() < 0.55 ? weaponType() : pickupType(), x: wp, y });
    if (kind !== 'deck' && kind !== 'market' && kind !== 'atrium') { const q = free(20); if (q != null) W.mdec.push({ n: 'palm', x: q, y, b }); }
  }
  if (kind === 'atrium') {
    W.mdec.push({ n: 'tree', x: cx, y: g, b });
    for (const d of [-1, 1]) W.mdec.push({ n: 'palm', x: cx + d * w * 0.4, y: g, b });
  }
  if (kind === 'gallery') W.mdec.push({ n: 'kiosk', x: cx + 230, y: g, b });
  if (kind === 'deck') W.shops.push({ x: x + w * 0.35, y: g, b });
  for (let i = s0; i < W.solids.length; i++) if (!SOLID_HP[W.solids[i].type]) W.solids[i].bld = b;
  b.area0 = W.solids.slice(s0).reduce((a, s) => a + (s.bld ? s.w * s.h : 0), 0);
  return b;
}
function buildMall(W) {
  W.escs = []; W.mdec = [];
  const plan = MALL_PLAN[W.lenId === 'huge' ? 2 : W.lenId === 'long' ? 1 : 0];
  const AT = 1500, tot = W.width * 0.46, na = plan.filter((k) => k === 'atrium').length;
  const sw = (tot - na * AT) / (plan.length - na), x0 = Math.round((W.width - tot) / 2 / GS) * GS;
  const g = flatten(W, x0 - 560, x0 + tot + 560, BASE_G);
  let x = x0;
  plan.forEach((k, i) => { const w = k === 'atrium' ? AT : sw; mallSection(W, k, x, w, g, plan[i - 1], plan[i + 1]); x += w; });
  W.mall = { x0, x1: x, g };
  // площа перед входами: фонтан і ліхтарі
  for (const [fx, d] of [[x0 - 410, -1], [x + 410, 1]]) {
    W.mdec.push({ n: 'fountain', x: fx }, { n: 'lamp', x: fx - 110 }, { n: 'lamp', x: fx + 80 });
    if (W.team || d < 0) W.pickups.push({ type: pickupType(), x: fx + d * 90 });
  }
  // підземний паркінг: рампи з вулиці, лази з драбинами до секцій
  const a = x0 - 180, b = x + 180, f = g + GAR_DEPTH;
  const exits = [{ x: a + 6, dir: -1, kind: 'ramp' }, { x: b - 6, dir: 1, kind: 'ramp' }];
  W.backs.filter((q) => q.mall && q.mall !== 'atrium').forEach((q, i) => { if (i % 2 === 0) exits.push({ x: Math.round(q.x + 116), dir: 1, kind: 'shaft' }); });
  W.hides.push({ type: 'pipe', style: 'sewer', garage: true, a, b, depth: GAR_DEPTH, hh: GAR_H, tall: true, path: [[a, f], [b, f]], exits });
}

// ---- Скло: б'ється від куль, вибухів і швидкого дрона ----
function breakGlass(s) {
  if (s.dead) return;
  const W = G.W;
  s.dead = true;
  const n = Math.min(26, 6 + (s.w + s.h) / 8);
  for (let i = 0; i < n; i++) G.parts.push({ type: 'debris', x: s.x + rand(0, s.w), y: s.y + rand(0, s.h), vx: rand(-90, 90), vy: rand(-120, 60), life: rand(0.7, 1.3), max: 1.3, col: pick(['#cfe9f7', '#a9d3ea', '#eaf7ff']) });
  const s0 = SND_SRC; SND_SRC = { x: s.x + s.w / 2, y: s.y + s.h / 2 };
  Sfx.noise_(0.35, 0.3, 5200, 'highpass'); Sfx.tone(2600, 0.08, 0.05, 'triangle'); Sfx.tone(3400, 0.12, 0.03, 'triangle');
  SND_SRC = s0;
  W.solids = W.solids.filter((q) => q !== s);
  buildBuckets(W);
}
function glassAt(list, x, y) { for (const s of list) if (s.type === 'glass' && !s.dead && x >= s.x - 3 && x <= s.x + s.w + 3 && y >= s.y - 3 && y <= s.y + s.h + 3) return s; return null; } // запас 3: крок кулі більший за товщину шибки
function shatterNear(x, y, r) {
  if (!G.W.mall) return;
  for (const s of solidsNear(G.W, x - r, x + r)) if (s.type === 'glass' && !s.dead && rectDist(x, y, s) < r) breakGlass(s);
}

// ---- Ескалатори: похила стрічка; зверху на неї сходять, знизу — застрибують, [вниз] — зіскочити ----
function escY(e, x) { return lerp(e.y0, e.y1, clamp((x - e.x0) / (e.x1 - e.x0), 0, 1)); }
function rideEscalator(h, ox, prevY, dt) {
  const W = G.W, was = h.esc;
  h.esc = 0;
  if (h.player && h.player.bot) return; // боти ходять низом і драбинами
  if (h.vy < 0 || h.dropT > 0) return;
  for (let i = 0; i < W.escs.length; i++) {
    const e = W.escs[i], end = e.y0 < e.y1 ? e.x0 : e.x1;
    // зійшов з верхнього краю на поверх (на бігу теж)
    if (was === i + 1 && !e.b.ruined && (end === e.x0 ? h.x < end : h.x > end) && Math.abs(h.x - end) < 30) { h.y = Math.min(e.y0, e.y1); h.vy = 0; h.onGround = true; h.onThin = true; return; }
    if (e.b.ruined || h.x < e.x0 || h.x > e.x1) continue;
    const sy = escY(e, h.x), py = escY(e, ox), on = was === i + 1, low = Math.max(e.y0, e.y1);
    if (!on && h.wasGround && Math.abs(prevY - low) < 4) continue; // повз нижній край — просто пройти
    if (on ? prevY <= py + 5 && h.y >= sy - 14 : prevY <= py + 3 && h.y >= sy) {
      if (h.vy > 950) hurt(h, (h.vy - 950) * 0.08, 'fall');
      h.y = sy; h.vy = 0; h.onGround = true; h.onThin = true; h.esc = i + 1;
      const nx = clamp(h.x + (e.y0 < e.y1 ? -1 : 1) * ESC_V * dt, e.x0 - 1, e.x1 + 1); // стрічка їде вгору
      if (freeAt(nx, escY(e, nx), HUMAN_DIM[h.stance])) { h.x = nx; h.y = escY(e, nx); }
      return;
    }
  }
}

// ===== Малювання =====
const MALL_STRIP = { fashion: ['mshops', 0, 498], toys: ['mshops', 508, 495], food: ['mshops', 1014, 498], market: ['mhalls', 0, 498], cinema: ['mhalls', 508, 495], park: ['mhalls', 1014, 498] };
// написи на порожніх світних панелях: частка ширини смуги, висота в одиницях гри від верху поверху
const MALL_SIGNS = {
  fashion: [48, '#6a4a1c', [0.163, 'ЛЕЛЕКА', 'ВИШИВАНКА'], [0.388, 'ПЕРЛИНА', 'ОБЕРІГ'], [0.611, 'САМОЦВІТ', 'ЗЛАТО'], [0.835, 'ЧЕРЕВИЧОК', 'ПІДБОР']],
  toys: [46, '#8a2f4a', [0.164, 'КАЗКА', 'ДЗИҐА'], [0.388, 'СТОРІНКА', 'АБЕТКА'], [0.612, 'ПІКСЕЛЬ', 'ЗАРЯД'], [0.835, 'ПАХОЩІ', 'БУЗОК']],
  food: [40, '#7a3a1c', [0.165, 'З ПЕЧІ', 'КОРЖИК'], [0.388, 'РИБКА', 'ХВИЛЯ'], [0.612, 'ФІЛІЖАНКА', "КАВ'ЯРКА"], [0.835, 'МОРОЗКО', 'ЛАСУНКА']],
  market: [48, '#2f6a3a', [0.163, 'МОЛОЧНЕ', 'НАПОЇ'], [0.389, 'ОВОЧІ', 'ФРУКТИ'], [0.611, 'БАКАЛІЯ', 'СОЛОДОЩІ']],
  cinema: [46, '#3a1f6a', [0.165, 'ЗАЛ 1', 'ЗАЛ 2'], [0.612, 'АРКАДА', 'АВТОМАТИ'], [0.835, 'ПІНБОЛ', 'ІГРОТЕКА']],
  park: [0, '#000'],
};
const MALL_PARTS = {
  tree: [280, 44, 656, 652], palm: [2028, 52, 2428, 648], fountain: [1048, 128, 1640, 648],
  kiosk: [688, 692, 1044, 1020, 1], planter: [1192, 724, 1500, 1020, 1], gifts: [1632, 748, 2012, 1024, 1], carts: [2116, 792, 2548, 1020], bench: [148, 812, 552, 1020],
  lamp: [1808, 1048, 1964, 1488], fir: [2180, 1048, 2492, 1484, 1], pvan: [928, 1152, 1632, 1484, 1], pcar: [140, 1228, 768, 1484, 1],
};
Object.assign(SOLID_SPR, { pcar: 'pcar', pvan: 'pvan', planter: 'planter', bench: 'bench', gifts: 'gifts', carts: 'carts' });
Object.assign(COVER_SOLID, { pcar: 1, pvan: 1, planter: 1, bench: 1, gifts: 1, carts: 1 });
THEME.mall = { sky: ['#2b2f63', '#e79a7c'], far: '#34406b', far2: '#58598c', grass: '#dfe9f5', dirt: '#33302f', deep: '#1a1614' };
let mallArtAsked = false;
// графіка ТЦ важча за решту — вантажиться лише тоді, коли обрано цю локацію
function mallArt() {
  if (mallArtAsked) return;
  mallArtAsked = true;
  for (const n of ['shops', 'halls', 'atrium', 'city']) loadArt('m' + n, 'art/mall/' + n + '.jpg');
  const gi = new Image(); gi.onload = () => { try { mallGroundPrep(gi); } catch (e) { console.warn('ґрунт ТЦ не підготовлено', e); } }; gi.src = 'art/mall/ground.jpg';
  const pi = new Image(); pi.onload = () => { try { for (const n in MALL_PARTS) ISP.parts[n] = mallCut(pi, MALL_PARTS[n]); } catch (e) { console.warn('предмети ТЦ не підготовлено', e); } }; pi.src = 'art/mall/props.jpg';
}
// вирізати предмет: 5-й елемент — заливка від країв (білий сніг усередині лишається), інакше — за яскравістю
function mallCut(img, r) {
  const w = r[2] - r[0], h = r[3] - r[1], c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, r[0], r[1], w, h, 0, 0, w, h);
  const id = x.getImageData(0, 0, w, h), p = id.data, L = (i) => Math.min(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
  if (r[4]) {
    const st = [], seen = new Uint8Array(w * h), add = (i) => { if (!seen[i] && L(i) > 238) { seen[i] = 1; st.push(i); } };
    for (let i = 0; i < w; i++) { add(i); add((h - 1) * w + i); }
    for (let j = 0; j < h; j++) { add(j * w); add(j * w + w - 1); }
    while (st.length) { const i = st.pop(), q = i % w; if (q) add(i - 1); if (q < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); }
    for (let i = 0; i < w * h; i++) if (seen[i]) p[i * 4 + 3] = 0; else if (L(i) > 200 && ((i % w && seen[i - 1]) || seen[i + 1] || seen[i - w] || seen[i + w])) p[i * 4 + 3] = 110;
  } else for (let i = 0; i < w * h; i++) p[i * 4 + 3] = Math.round(255 * clamp((250 - L(i)) / 40, 0, 1));
  x.putImageData(id, 0, 0);
  return { d: { r: r.slice(0, 4), w: 90, k: 1 }, img: hspShrink(c, w * 0.8, h * 0.8) };
}
const MALL_GROUND = { k: 0.15, surf: 34, step: 6 }, MALL_BARE = 212;
function mallGroundPrep(img) {
  const W = img.width, y0 = 195, h = 560;
  const c = document.createElement('canvas'); c.width = W * 2; c.height = h; // з дзеркальною половиною — без шва
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, y0, W, h, 0, 0, W, h); x.save(); x.translate(W * 2, 0); x.scale(-1, 1); x.drawImage(img, 0, y0, W, h, 0, 0, W, h); x.restore();
  const id = x.getImageData(0, 0, W * 2, 90), p = id.data;
  for (let q = 0; q < W * 2; q++) for (let y = 0; y < 90; y++) { const i = (y * W * 2 + q) * 4, l = Math.min(p[i], p[i + 1], p[i + 2]); if (l > 236) p[i + 3] = 0; else { p[i + 3] = 200; break; } }
  x.putImageData(id, 0, 0);
  ART.mground = c;
  // карниз даху зі снігом
  const r = document.createElement('canvas'); r.width = W * 2; r.height = 300;
  const z = r.getContext('2d', { willReadFrequently: true });
  z.drawImage(img, 0, 1036, W, 300, 0, 0, W, 300); z.save(); z.translate(W * 2, 0); z.scale(-1, 1); z.drawImage(img, 0, 1036, W, 300, 0, 0, W, 300); z.restore();
  const jd = z.getImageData(0, 0, W * 2, 90), u = jd.data;
  for (let q = 0; q < W * 2; q++) for (let y = 0; y < 90; y++) { const i = (y * W * 2 + q) * 4, l = Math.min(u[i], u[i + 1], u[i + 2]); if (l > 236) u[i + 3] = 0; else break; }
  z.putImageData(jd, 0, 0);
  ART.mroof = r;
}
// вечірнє місто: одна широка картина, рухається ледь помітно; нижче — сніжне поле
function drawMallSky(ctx, vp, cx, cy, s, t) {
  mallArt();
  const im = ART.mcity, groundY = vp.y + (BASE_G - cy) * s, refG = vp.y + vp.h - 140 * s;
  if (!im) { const g = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h); g.addColorStop(0, '#2b2f63'); g.addColorStop(1, '#e79a7c'); ctx.fillStyle = g; ctx.fillRect(vp.x, vp.y, vp.w, vp.h); return; }
  const H = Math.max(vp.h * 1.2, 560 * s), w = im.width * H / im.height, bot = refG + (groundY - refG) * 0.22 + 26 * s;
  drawMirrorTiles(ctx, im, vp, cx * s * 0.07, bot - H, w, H);
  if (bot < vp.y + vp.h) { const g = ctx.createLinearGradient(0, bot - 1, 0, Math.max(bot + 1, groundY)); g.addColorStop(0, '#3a4266'); g.addColorStop(1, '#8d9bc0'); ctx.fillStyle = g; ctx.fillRect(vp.x, bot - 1, vp.w, vp.y + vp.h - bot + 1); }
  drawMallSnow(ctx, vp, cx, cy, s, t, 0);
}
// снігопад: layer 0 — за будівлями, 1 — перед ними (усередині ТЦ і під землею не сніжить)
function drawMallSnow(ctx, vp, cx, cy, s, t, layer) {
  const W = G.W, n = layer ? 60 : 90, vw = vp.w / s, vh = vp.h / s, M = W.mall;
  ctx.fillStyle = layer ? 'rgba(255,255,255,0.85)' : 'rgba(230,238,255,0.5)';
  const par = layer ? 1 : 0.5, sp = layer ? 62 : 38;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const r1 = hash(i + layer * 500), r2 = hash(i * 3.7 + layer * 90), z = 0.6 + r2 * 0.9;
    const px = ((r1 * vw * 3 + Math.sin(t * 0.8 + i) * 14 - t * 16 * z - cx * par) % vw + vw) % vw, py = ((r2 * vh * 5 + t * sp * z - cy * par) % vh + vh) % vh;
    if (layer) { const wx = cx + px, wy = cy + py; if (wy > gAt(W, wx) || (wx > M.x0 && wx < M.x1 && W.backs.some((b) => b.mall && !b.ruined && wx > b.x && wx < b.x + b.w && wy > b.y - 12))) continue; }
    const rr = (layer ? 1.5 : 1.1) * z * s; ctx.moveTo(vp.x + px * s + rr, vp.y + py * s); ctx.arc(vp.x + px * s, vp.y + py * s, rr, 0, 7);
  }
  ctx.fill();
}
let MALL_VIEW = [0, 1e9]; // видимий проміжок x — щоб не малювати зайвого
function drawMallBack(ctx, b) {
  const S = MALL_SEC[b.mall], g = b.y + b.h, [v0, v1] = MALL_VIEW;
  ctx.save();
  ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
  if (b.mall === 'atrium') {
    ctx.fillStyle = '#8c7a66'; ctx.fillRect(b.x, b.y, b.w, b.h);
    const im = ART.matrium;
    if (im) {
      // середина — вітраж у рідних пропорціях; боки — дзеркально продовжені балкони
      const k = MALL_FH / 465, w = im.width * k, h = im.height * k, x = b.x + b.w / 2 - w / 2, y = g - h + 14;
      ctx.drawImage(im, x, y, w, h);
      const sw = 740, ww = sw * k;
      for (let i = 0; x - i * ww > b.x - ww; i++) for (const d of [-1, 1]) {
        const px = d < 0 ? x - (i + 1) * ww : x + w + i * ww, sx = d < 0 ? 0 : im.width - sw;
        if (i % 2) ctx.drawImage(im, sx, 0, sw, im.height, px, y, ww + 0.5, h);
        else { ctx.save(); ctx.translate(px + ww, y); ctx.scale(-1, 1); ctx.drawImage(im, sx, 0, sw, im.height, 0, 0, ww + 0.5, h); ctx.restore(); }
      }
    }
  } else for (let k = 0; k < b.floors; k++) {
    const key = S.floors[k], [an, sy, sh] = MALL_STRIP[key], im = ART[an], top = g - (k + 1) * MALL_FH, q = MALL_FH / sh, w = 2688 * q;
    if (!im) { ctx.fillStyle = '#7d6c5a'; ctx.fillRect(b.x, top, b.w, MALL_FH); continue; }
    const SG = MALL_SIGNS[key];
    for (let i = 0; i * w < b.w; i++) {
      const x = b.x + i * w, mir = i % 2 === 1;
      if (x > v1 || x + w < v0) continue;
      if (mir) { ctx.save(); ctx.translate(x + w, top); ctx.scale(-1, 1); ctx.drawImage(im, 0, sy, 2688, sh, 0, 0, w + 0.5, MALL_FH); ctx.restore(); }
      else ctx.drawImage(im, 0, sy, 2688, sh, x, top, w + 0.5, MALL_FH);
      ctx.font = FONT(8.5, '800'); ctx.textAlign = 'center'; ctx.fillStyle = SG[1];
      for (const sg of SG.slice(2)) ctx.fillText(sg[mir ? 2 : 1], x + w * (mir ? 1 - sg[0] : sg[0]), top + SG[0] + 3);
    }
  }
  // тло трохи темніше за людей і предмети
  ctx.fillStyle = b.mall === 'cinema' || b.mall === 'deck' ? 'rgba(12,8,24,0.12)' : 'rgba(28,18,44,0.24)'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.restore();
}
// підлога першого поверху: полірована плитка замість снігу (крім ям і лазів)
function drawMallFloor(ctx, W, x0, x1) {
  const a = Math.max(W.mall.x0, Math.floor(x0 / 12) * 12), b = Math.min(W.mall.x1, x1);
  for (let x = a; x < b; x += 12) {
    const y = gAt(W, x + 6), w = Math.min(12, b - x) + 0.5;
    if (Math.abs(y - W.mall.g) > 2 || !dirtAt(W, x + 6, y + 5)) continue;
    if (W.backs.some((q) => q.mall && q.ruined && x >= q.x && x < q.x + q.w)) continue;
    ctx.fillStyle = '#4c4650'; ctx.fillRect(x, y + 5, w, 13);
    ctx.fillStyle = '#d9c7ab'; ctx.fillRect(x, y - 7, w, 9);
    ctx.fillStyle = '#a58f73'; ctx.fillRect(x, y + 2, w, 3);
    if (Math.round((x - W.mall.x0) / 12) % 4 === 0) { ctx.fillStyle = 'rgba(90,70,50,0.35)'; ctx.fillRect(x, y - 7, 1, 9); }
  }
}
const MALL_DIM = { tree: [250, 404], palm: [62, 92], fountain: [150, 132], kiosk: [92, 85], lamp: [40, 113] };
function mallGlow(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}
function drawMallDecor(ctx, W, x0, x1, t) {
  for (const d of W.mdec) {
    const [w, h] = MALL_DIM[d.n];
    if (d.x + w < x0 || d.x - w > x1 || (d.b && d.b.ruined)) continue;
    const y = d.b ? d.y : gAt(W, d.x);
    ispRect(ctx, d.n, d.x - w / 2, y - h + 2, w, h, true);
    if (d.n === 'lamp') mallGlow(ctx, d.x, y - 98, 70, '255,196,110', 0.45);
    if (d.n === 'tree') {
      mallGlow(ctx, d.x, y - h + 18, 46 + Math.sin(t * 2) * 5, '255,220,120', 0.6);
      for (let i = 0; i < 46; i++) { // вогники мерехтять
        const v = hash(i * 2.3), hw = 12 + v * 100, px = d.x + (hash(i * 7.1) - 0.5) * 2 * hw * 0.85, py = y - h + 40 + v * (h - 80), k = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.9);
        ctx.fillStyle = ['rgba(255,214,120,', 'rgba(255,110,100,', 'rgba(130,200,255,'][i % 3] + (0.25 + 0.7 * k) + ')'; ctx.beginPath(); ctx.arc(px, py, 1.4 + k * 1.3, 0, 7); ctx.fill();
      }
    }
  }
  for (const b of W.backs) if (b.mall && !b.ruined && b.x < x1 && b.x + b.w > x0) drawMallSign(ctx, b, t);
}
const MALL_NAMES = { atrium: ['★ ЗОРЕПАД ★', 58, '#ffd87a', '255,190,90'], cinema: ['КІНО «СЯЙВО»', 34, '#ff8fe6', '255,90,220'], market: ['СУПЕРМАРКЕТ «КОШИК»', 26, '#9dffb0', '90,255,140'], deck: ['P  ПАРКІНГ', 30, '#9fd8ff', '90,180,255'] };
// неонова назва на даху
function drawMallSign(ctx, b, t) {
  const N = MALL_NAMES[b.mall];
  if (!N) return;
  const x = b.x + b.w / 2, y = b.y - 30;
  ctx.strokeStyle = '#3b3f4c'; ctx.lineWidth = 3; ctx.beginPath();
  for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * N[1] * 1.6, b.y - 14); ctx.lineTo(x + i * N[1] * 1.6, y); }
  ctx.moveTo(x - N[1] * 3.6, y + 3); ctx.lineTo(x + N[1] * 3.6, y + 3); ctx.stroke();
  ctx.save(); ctx.font = FONT(N[1], '900'); ctx.textAlign = 'center'; ctx.fillStyle = N[2];
  ctx.shadowColor = N[2]; ctx.shadowBlur = 18 + Math.sin(t * 3 + b.x) * 5; ctx.fillText(N[0], x, y); ctx.restore();
}
function drawEscalators(ctx, W, x0, x1, t) {
  for (const e of W.escs) {
    if (e.b.ruined || e.x1 < x0 - 30 || e.x0 > x1 + 30) continue;
    const up = e.y0 < e.y1 ? -1 : 1; // куди їде стрічка
    ctx.fillStyle = '#4a4e58'; ctx.beginPath(); ctx.moveTo(e.x0 - 8, e.y0 + 1); ctx.lineTo(e.x1 + 8, e.y1 + 1); ctx.lineTo(e.x1 + 8, Math.min(e.y1 + 20, Math.max(e.y0, e.y1) + 2)); ctx.lineTo(e.x0 - 8, Math.min(e.y0 + 20, Math.max(e.y0, e.y1) + 2)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd68a'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(e.x0, e.y0 + 9); ctx.lineTo(e.x1, e.y1 + 9); ctx.lineTo(e.x1, e.y1 + 11); ctx.lineTo(e.x0, e.y0 + 11); ctx.fill(); ctx.globalAlpha = 1;
    const st = 14, off = ((t * ESC_V * up) % st + st) % st;
    for (let x = e.x0 - st + off; x < e.x1; x += st) { const xa = Math.max(x, e.x0), xb = Math.min(x + st, e.x1); if (xb <= xa) continue; const y = Math.min(escY(e, xa), escY(e, xb)); ctx.fillStyle = '#8f96a3'; ctx.fillRect(xa, y, xb - xa, 3); ctx.fillStyle = '#5e6470'; ctx.fillRect(xa, y + 3, xb - xa, 8); }
    // скляна балюстрада й поручень
    ctx.fillStyle = 'rgba(170,215,240,0.2)'; ctx.beginPath(); ctx.moveTo(e.x0, e.y0); ctx.lineTo(e.x1, e.y1); ctx.lineTo(e.x1, e.y1 - 26); ctx.lineTo(e.x0, e.y0 - 26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#23262e'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(e.x0 - 10, e.y0 - 26); ctx.lineTo(e.x1 + 10, e.y1 - 26); ctx.stroke(); ctx.lineCap = 'butt';
  }
}
// скляні поручні вздовж отворів атріуму й галерей
function drawMallRails(ctx, W, x0, x1) {
  for (const s of W.solids) {
    if (s.type !== 'floor' || !s.bld || !s.bld.mall || s.x > x1 || s.x + s.w < x0 || s.w < 60) continue;
    const at = s.bld.mall === 'atrium', a = s.x, y = s.y;
    if (!at) continue;
    ctx.fillStyle = 'rgba(190,226,245,0.2)'; ctx.fillRect(a, y - 24, s.w, 24);
    ctx.fillStyle = '#c9a868'; ctx.fillRect(a, y - 26, s.w, 2.5);
    for (let x = a + 4; x < a + s.w; x += 46) ctx.fillRect(x, y - 24, 2, 24);
  }
}
// елементи конструкції ТЦ (свої матеріали замість цегли)
function drawMallSolid(ctx, s) {
  if (s.type === 'glass') {
    const v = s.h > s.w;
    ctx.fillStyle = 'rgba(150,205,235,0.35)'; ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; if (v) ctx.fillRect(s.x + 1, s.y, 1.2, s.h); else ctx.fillRect(s.x, s.y + 1, s.w, 1.2);
    ctx.fillStyle = '#5a6272'; if (v) { ctx.fillRect(s.x - 1, s.y + s.h / 2 - 1, s.w + 2, 2); } else { ctx.fillRect(s.x, s.y - 2, 3, s.h + 4); ctx.fillRect(s.x + s.w - 3, s.y - 2, 3, s.h + 4); }
    return true;
  }
  if (s.type === 'floor') {
    ctx.fillStyle = '#e3d3b8'; ctx.fillRect(s.x, s.y, s.w, 3);
    ctx.fillStyle = s.bld.mall === 'deck' ? '#7b7d80' : '#b59d7e'; ctx.fillRect(s.x, s.y + 3, s.w, s.h - 3);
    ctx.fillStyle = '#ffdf9a'; ctx.fillRect(s.x, s.y + s.h - 1.5, s.w, 1.5);
    return true;
  }
  if (s.type === 'wall') {
    ctx.fillStyle = s.bld.mall === 'deck' ? '#74767a' : s.bld.mall === 'cinema' ? '#4b3a74' : '#c4ae8e'; ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(s.x + 1, s.y, 2.5, s.h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(s.x + s.w - 3, s.y, 3, s.h);
    return true;
  }
  if (s.type === 'roof' && ART.mroof) {
    const im = ART.mroof, k = 0.13, tw = im.width * k, y = s.y - 7;
    for (let i = Math.floor(s.x / tw); i * tw < s.x + s.w; i++) {
      const xa = Math.max(s.x, i * tw), xb = Math.min(s.x + s.w, (i + 1) * tw);
      if (xb - xa > 0.5) ctx.drawImage(im, (xa - i * tw) / k, 0, (xb - xa) / k, im.height, xa, y, xb - xa + 0.4, im.height * k);
    }
    return true;
  }
  return false;
}
// підземний паркінг: стіна зі смуги Gemini між вирвами; обвалені місця лишаються темними
function drawGarageHall(ctx, sp, x0, x1) {
  const im = ART.mhalls, [, sy, sh] = MALL_STRIP.park, f = sp.path[0][1], H = GAR_H, w = 2688 * H / sh;
  if (!im) return;
  let a = Math.max(sp.a, x0);
  const end = Math.min(sp.b, x1), br = (sp.breaks || []).slice().sort((p, q) => p.a - q.a);
  const seg = (p, q) => {
    if (q <= p) return;
    ctx.save(); ctx.beginPath(); ctx.rect(p, f - H, q - p, H + 1); ctx.clip();
    for (let i = Math.floor((p - sp.a) / w); sp.a + i * w < q; i++) {
      const x = sp.a + i * w;
      if (i % 2) { ctx.save(); ctx.translate(x + w, 0); ctx.scale(-1, 1); ctx.drawImage(im, 0, sy, 2688, sh, 0, f - H, w + 0.5, H); ctx.restore(); } else ctx.drawImage(im, 0, sy, 2688, sh, x, f - H, w + 0.5, H);
    }
    ctx.fillStyle = 'rgba(8,10,22,0.22)'; ctx.fillRect(p, f - H, q - p, H + 1);
    ctx.restore();
  };
  for (const q of br) { seg(a, Math.min(q.a, end)); a = Math.max(a, q.b); }
  seg(a, end);
}
