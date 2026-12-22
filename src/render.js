'use strict';
// ===== Рендеринг =====
const THEME = {
  fields: { sky: ['#8fb8dc', '#e9e1c4'], far: '#97a982', far2: '#b5bf9c', grass: '#6c8d3a', dirt: '#5d4a30', deep: '#3a2d1c' },
  forest: { sky: ['#7f9db2', '#d3d9cb'], far: '#56704f', far2: '#7c9172', grass: '#4d6e33', dirt: '#4a3b28', deep: '#2c2418' },
  city: { sky: ['#8f9296', '#d8ccb9'], far: '#73767c', far2: '#9a9a9a', grass: '#6b6a5b', dirt: '#55504a', deep: '#33302d' },
};
// ===== Графіка з файлів (фони, ґрунт). Поки картинка не завантажилась — малюємо як раніше =====
const ART = {};
function loadArt(name, src) { const im = new Image(); im.onload = () => { ART[name] = im; }; im.src = src; }
loadArt('sky', 'art/sky.jpg');       // небо з хмарами
loadArt('far', 'art/far.png');       // дальній план: пагорби, ліс, промзона (прозоре небо)
loadArt('near', 'art/near.png');     // ближній фон: руїни, стовпи, дерева (прозорий серпанок)
loadArt('ground', 'art/ground.png'); // ґрунт у розрізі з травою (прозорий верх)
const ART_FAR = { h: 300, base: 410, cut: 413, par: 0.15, vpar: 0.6 }; // нижче cut у far.png — туман, його не малюємо  // висота шару в одиницях світу, рядок горизонту, паралакс
const ART_NEAR = { h: 250, base: 440, par: 0.4, vpar: 0.85 };
const ART_GROUND = { k: 0.15, surf: 175, step: 6 }; // одиниць світу на піксель, рядок поверхні в ground.png, ширина смуги

// картинка, що повторюється по горизонталі з дзеркальним відбиттям (щоб не було шва)
// sh — скільки рядків картинки брати (зверху)
function drawMirrorTiles(ctx, img, vp, offset, y, w, h, sh) {
  sh = sh || img.height;
  const dh = h * sh / img.height, period = w * 2;
  let start = -(((offset % period) + period) % period);
  for (let x = start, k = 0; x < vp.w; x += w, k++) {
    if (k % 2 === 0) ctx.drawImage(img, 0, 0, img.width, sh, vp.x + x, y, w + 1, dh);
    else { ctx.save(); ctx.translate(vp.x + x + w, y); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, img.width, sh, 0, 0, w + 1, dh); ctx.restore(); }
  }
}
function drawArtBackground(ctx, vp, cx, cy, s) {
  const sky = ART.sky;
  const ks = Math.max(vp.w / sky.width, vp.h / sky.height) * 1.05;
  drawMirrorTiles(ctx, sky, vp, cx * s * 0.02, vp.y + vp.h - sky.height * ks, sky.width * ks, sky.height * ks);
  const groundY = vp.y + (BASE_G - cy) * s, mid = vp.y + vp.h * 0.5;
  // земля, якою її бачить людина (камера на рівні землі); коли камера (дрон) піднімається,
  // далекі шари опускаються стільки ж разів повільніше, скільки повільніше рухаються вбік
  const refG = vp.y + vp.h - 140 * s, dG = groundY - refG;
  // дальній план
  const kf = (ART_FAR.h / ART.far.height) * s, fy = mid + (refG - mid) * ART_FAR.vpar - 24 * s + dG * ART_FAR.par;
  const ftop = fy - ART_FAR.base * kf;
  drawMirrorTiles(ctx, ART.far, vp, cx * s * ART_FAR.par, ftop, ART.far.width * kf, ART.far.height * kf, ART_FAR.cut);
  // рівнина, що тягнеться від дальнього плану до ближнього: біля обрію світла в серпанку, ближче — темніша
  const fb = ftop + ART_FAR.cut * kf - 1;
  if (fb < vp.y + vp.h) {
    const span = Math.max(40 * s, groundY - fb);
    const gr = ctx.createLinearGradient(0, fb, 0, fb + span);
    gr.addColorStop(0, '#b6b4a3'); gr.addColorStop(0.08, '#a3a28a'); gr.addColorStop(0.35, '#87876a'); gr.addColorStop(1, '#5c5a43');
    ctx.fillStyle = gr; ctx.fillRect(vp.x, fb, vp.w, vp.y + vp.h - fb);
  }
  // ближній фон
  const kn = (ART_NEAR.h / ART.near.height) * s, ny = mid + (refG - mid) * ART_NEAR.vpar - 4 * s + dG * ART_NEAR.par;
  const ntop = ny - ART_NEAR.base * kn;
  drawMirrorTiles(ctx, ART.near, vp, cx * s * ART_NEAR.par, ntop, ART.near.width * kn, ART.near.height * kn);
  // поле між ближнім фоном і землею (видно, коли дрон високо)
  const nb = ntop + ART.near.height * kn - 1;
  if (nb < vp.y + vp.h) {
    const gr = ctx.createLinearGradient(0, nb, 0, Math.max(nb + 1, groundY));
    gr.addColorStop(0, '#3a3526'); gr.addColorStop(0.5, '#4a4630'); gr.addColorStop(1, '#3d3a27');
    ctx.fillStyle = gr; ctx.fillRect(vp.x, nb, vp.w, vp.y + vp.h - nb);
  }
}
// дальня стінка вирви: свіжий темний ґрунт від рівня країв донизу (інакше крізь яму видно тло)
function drawCraterBack(ctx, W, q) {
  const ya = gAt(W, q.a), yb = gAt(W, q.b);
  let low = -1e9; for (let x = q.a; x <= q.b; x += 8) low = Math.max(low, gAt(W, x));
  const gr = ctx.createLinearGradient(0, Math.min(ya, yb), 0, low + 4);
  gr.addColorStop(0, '#5a4130'); gr.addColorStop(0.35, '#47321f'); gr.addColorStop(1, '#2b1d12');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(q.a, ya);
  for (let x = q.a; x <= q.b; x += 7) { const t = (x - q.a) / ((q.b - q.a) || 1); ctx.lineTo(x, ya + (yb - ya) * t + 2 + hash(x * 0.37) * 5 * Math.sin(t * Math.PI)); }
  ctx.lineTo(q.b, yb);
  for (let x = q.b; x >= q.a; x -= 8) ctx.lineTo(x, gAt(W, x) + 3);
  ctx.closePath(); ctx.fill();
  // шари ґрунту на зрізі
  ctx.strokeStyle = 'rgba(30,20,12,0.35)'; ctx.lineWidth = 1.2;
  for (let k = 1; k <= 3; k++) { ctx.beginPath(); let on = false; for (let x = q.a + 6; x <= q.b - 6; x += 8) { const y = ya + (yb - ya) * ((x - q.a) / ((q.b - q.a) || 1)) + k * 9 + hash(x + k) * 3; if (y > gAt(W, x) - 2) { on = false; continue; } if (on) ctx.lineTo(x, y); else { ctx.moveTo(x, y); on = true; } } ctx.stroke(); }
}
// зона вирви (трава зірвана)
function craterAt01(CR, x) { for (const q of CR) if (x >= q.a && x <= q.b) return true; return false; }
// рваний край дерну по обидва боки вирви й темніший свіжий ґрунт біля поверхні
function drawCraterEdges(ctx, W, q) {
  ctx.fillStyle = 'rgba(40,26,16,0.35)';
  ctx.beginPath(); ctx.moveTo(q.a, gAt(W, q.a));
  for (let x = q.a; x <= q.b; x += 6) ctx.lineTo(x, gAt(W, x) - 1);
  for (let x = q.b; x >= q.a; x -= 6) ctx.lineTo(x, gAt(W, x) + 9 + hash(x * 0.7) * 6);
  ctx.closePath(); ctx.fill();
  for (const [ex, dir] of [[q.a, 1], [q.b, -1]]) {
    const g = gAt(W, ex);
    // відірваний шматок дерну: нерівний обрив, що звисає над ямою
    ctx.fillStyle = '#3b2a1a';
    ctx.beginPath(); ctx.moveTo(ex - dir * 3, g - 2);
    for (let i = 0; i <= 6; i++) { const t = i / 6; ctx.lineTo(ex + dir * (t * 11), g + 2 + Math.sin(t * Math.PI) * 6 + hash(ex + i) * 4); }
    ctx.lineTo(ex + dir * 11, g + 1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6f7a3a'; ctx.lineWidth = 1.3; ctx.beginPath(); // обірвані травинки на краю
    for (let i = 0; i < 4; i++) { const bx = ex - dir * (1 + i * 2.2); ctx.moveTo(bx, g); ctx.lineTo(bx + dir * (2 + hash(ex * 3 + i) * 3), g - 4 - hash(ex + i * 5) * 4); }
    ctx.stroke();
  }
  // грудки викинутої землі на краях
  ctx.fillStyle = '#4a3322';
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1, ex = side > 0 ? q.b + 2 + hash(q.a + i) * 26 : q.a - 2 - hash(q.b + i) * 26, g = gAt(W, ex);
    ctx.beginPath(); ctx.ellipse(ex, g - 1, 2.2 + hash(i + q.a) * 2.5, 1.6 + hash(i * 3 + q.b) * 1.5, 0, 0, 7); ctx.fill();
  }
}
// ґрунт: текстура смугами, що йдуть за рельєфом (трава завжди на поверхні)
function drawArtGround(ctx, W, x0, x1, bottom, theme) {
  const mall = !!(W.mall && ART.mground), img = mall ? ART.mground : ART.ground, G0 = mall ? MALL_GROUND : ART_GROUND, k = G0.k, step = G0.step;
  const tw = img.width * k, sw = step / k;
  x0 = Math.max(0, Math.floor(x0 / step) * step); x1 = Math.min(W.width, x1);
  // глибше за текстуру — темний ґрунт
  ctx.beginPath(); ctx.moveTo(x0, bottom);
  for (let x = x0; x <= x1 + GS; x += GS) ctx.lineTo(x, gAt(W, x) + 60);
  ctx.lineTo(x1 + GS, bottom); ctx.closePath();
  ctx.fillStyle = mall ? '#2b1f18' : '#2e2a21'; ctx.fill();
  const top = G0.surf * k, hgt = img.height * k;
  // кожна смуга нахилена під схил — край землі суцільний навіть в окопах
  const m = ctx.getTransform(), S = m.a, CR = W.craters || [];
  const BARE = mall ? MALL_BARE : 250; // рядок текстури, з якого починається бурий ґрунт (нижче трави й дерну)
  for (let x = x0; x <= x1; x += step) {
    const ya = gAt(W, x), yb = gAt(W, x + step), slope = (yb - ya) / step;
    const u = (((x % tw) + tw) % tw) / k;
    ctx.setTransform(S, S * slope, 0, S, m.e + S * x, m.f + S * ya);
    if (CR.length && craterAt01(CR, x + step / 2)) ctx.drawImage(img, u, BARE, Math.min(sw, img.width - u), img.height - BARE, 0, 0, step + 0.6, (img.height - BARE) * k); // вирвано: свіжий ґрунт на поверхні
    else ctx.drawImage(img, u, 0, Math.min(sw, img.width - u), img.height, 0, -top, step + 0.6, hgt);
  }
  ctx.setTransform(m);
  for (const q of CR) if (q.b > x0 && q.a < x1) drawCraterEdges(ctx, W, q);
  if (W.themeAt(x0) === 'city') {
    // місто: сіріший, витоптаний ґрунт
    ctx.beginPath(); ctx.moveTo(x0, bottom);
    for (let x = x0; x <= x1 + GS; x += GS) ctx.lineTo(x, gAt(W, x) - 26);
    ctx.lineTo(x1 + GS, bottom); ctx.closePath();
    ctx.fillStyle = 'rgba(95,92,86,0.38)'; ctx.fill();
  }
}

const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const FONT = (sz, w) => (w || 'bold') + ' ' + sz + 'px "Segoe UI", system-ui, sans-serif';

function layoutViews(n, w, h) {
  if (n <= 3) return Array.from({ length: n }, (_, i) => ({ x: 0, y: Math.round((i * h) / n), w, h: Math.round(h / n) }));
  // 4 — 2×2, 5–6 — 3×2, 7–8 — 4×2
  const cols = n <= 4 ? 2 : n <= 6 ? 3 : 4, rows = 2, out = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = (i / cols) | 0;
    const x0 = Math.round((c * w) / cols), x1 = Math.round(((c + 1) * w) / cols), y0 = Math.round((r * h) / rows), y1 = Math.round(((r + 1) * h) / rows);
    out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  return out;
}

function renderGame(ctx, w, h, t) {
  // екран ділиться лише між живими гравцями; боти власного вікна не мають
  // гра по мережі: у гравця — лише його вікно, у хоста — лише вікна гравців за цим ПК
  let real = NET.role === 'client' ? G.players.filter((p) => p.cid === NET.cid) : G.players.filter((p) => !p.bot && !p.remote);
  if (!real.length) real = G.players.filter((p) => !p.bot).slice(0, 1); // за хостом ніхто не грає — дивиться за першим гравцем
  const views = layoutViews(real.length, w, h);
  real.forEach((p, i) => { G._noise = 0; renderView(ctx, views[i], p, t); drawSignalNoise(ctx, views[i], G._noise); }); // дрон під землею — перешкоди в картинці
  ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  for (const v of views) ctx.strokeRect(v.x, v.y, v.w, v.h);
  // стрічка подій
  ctx.textAlign = 'center'; ctx.font = FONT(15);
  G.feed.forEach((f, i) => {
    ctx.globalAlpha = Math.min(1, f.t);
    const y = (G.opts && G.opts.controls !== false ? 84 : 22) + (G.mode !== 'escape' ? (G.opts && G.opts.controls !== false ? 66 : 38) : 0) + i * 22;
    const tw = ctx.measureText(f.text).width + 20;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(w / 2 - tw / 2, y - 15, tw, 21);
    ctx.fillStyle = f.color; ctx.fillText(f.text, w / 2, y);
  });
  ctx.globalAlpha = 1;
  if (G.mode === 'dm') drawDmBoard(ctx, w);
  else if (G.mode === 'team') { drawTeamBoard(ctx, w); drawBaseAlarm(ctx, w, h, t); }
  if (G.over && G.overT > 0.8) renderResults(ctx, w, h);
  drawNetInfo(ctx, w, h);
}

// перешкоди в картинці дрона: чим гірший зв'язок, тим більше снігу й смуг
function drawSignalNoise(ctx, vp, k) {
  if (k <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.85, k * 0.9);
  const n = Math.floor(650 * k);
  for (let i = 0; i < n; i++) { const g = (Math.random() * 255) | 0; ctx.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')'; ctx.fillRect(vp.x + Math.random() * vp.w, vp.y + Math.random() * vp.h, 2 + Math.random() * 3, 1 + Math.random() * 2); }
  ctx.globalAlpha = Math.min(0.6, k * 0.7);
  for (let i = 0; i < 3 + k * 6; i++) { const y = vp.y + Math.random() * vp.h; ctx.fillStyle = 'rgba(200,200,200,' + (0.2 + Math.random() * 0.3) + ')'; ctx.fillRect(vp.x, y, vp.w, 1 + Math.random() * 4 * k); }
  // кольорові блоки «битої» картинки й короткі провали сигналу
  for (let i = 0; i < k * 10; i++) { ctx.globalAlpha = 0.25 + Math.random() * 0.35 * k; ctx.fillStyle = ['#3a6', '#c3c', '#38c', '#bbb'][(Math.random() * 4) | 0]; ctx.fillRect(vp.x + Math.random() * vp.w, vp.y + Math.random() * vp.h, 20 + Math.random() * 90 * k, 3 + Math.random() * 10 * k); }
  if (Math.random() < k * 0.08) { ctx.globalAlpha = 0.35 + 0.4 * k; ctx.fillStyle = '#777'; ctx.fillRect(vp.x, vp.y, vp.w, vp.h); }
  if (k > 0.5) { ctx.globalAlpha = (k - 0.5) * 1.2; ctx.fillStyle = '#111'; ctx.fillRect(vp.x, vp.y, vp.w, vp.h); }
  ctx.restore();
  ctx.fillStyle = '#ffdddd'; ctx.font = FONT(14); ctx.textAlign = 'center';
  ctx.fillText((k > 0.6 ? 'Сигнал ледь тримається ' : 'Слабкий сигнал ') + Math.round((1 - k) * 100) + '% — керування із запізненням', vp.x + vp.w / 2, vp.y + vp.h - 40);
}
function renderView(ctx, vp, p, t) {
  const W = G.W;
  const isDrone = p.role === 'drone';
  const drone = isDrone ? p.ent.drone : null;
  const human = isDrone ? null : p.ent;
  const visH = isDrone ? (p.cam.dz || 600) * (p.cam.wide ? 1.35 : 1) : 480 * (p.cam.z || 1);
  const s = Math.min(vp.h / visH, vp.w / 700);
  const viewW = vp.w / s, viewH = vp.h / s;
  const cx = clamp(p.cam.x - viewW / 2, 0, Math.max(0, W.width - viewW));
  const cy = clamp(p.cam.y - viewH / 2, -80, Math.max(BASE_G + 140, p.cam.y + viewH * 0.5 + 60) - viewH); // глибокі поверхи й вирви теж видно
  const theme = THEME[W.themeAt(cx + viewW / 2)];
  const viewer = { isDrone, drone, human };
  if (human && (p.ctrl === CONTROLLERS.kb || state === 'net')) MOUSE_VIEW = { vp, cx, cy, s, h: human };

  ctx.save();
  ctx.beginPath(); ctx.rect(vp.x, vp.y, vp.w, vp.h); ctx.clip();
  // небо
  if (W.mall) drawMallSky(ctx, vp, cx, cy, s, t);
  else if (ART.sky && ART.far && ART.near) drawArtBackground(ctx, vp, cx, cy, s);
  else {
    const sky = ctx.createLinearGradient(0, vp.y, 0, vp.y + vp.h);
    sky.addColorStop(0, theme.sky[0]); sky.addColorStop(1, theme.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    drawFar(ctx, vp, cx, cy, s, theme, W);
  }

  let shk = 0;
  for (const q of G.parts) {
    if (q.type !== 'shake') continue;
    const prox = Math.max(0, 1 - Math.hypot(q.x - p.cam.x, q.y - p.cam.y) / 900);
    if (prox > 0) shk += Math.max(0, q.amp * (0.35 + prox) - (q.max - q.life) * 0.7);
  }
  shk = Math.min(1.6, shk);
  const sk = shk * shk, nt = performance.now() / 1000;
  const shx = sk * 7.5 * (Math.sin(nt * 51) * 0.55 + Math.sin(nt * 33 + 1.7) * 0.45), shy = sk * 6 * (Math.sin(nt * 46 + 0.6) * 0.55 + Math.sin(nt * 29 + 2.9) * 0.45);
  ctx.save();
  ctx.translate(vp.x - cx * s + shx, vp.y - cy * s + shy);
  ctx.scale(s, s);
  const x0 = cx - 120, x1 = cx + viewW + 120;
  const inX = (a, b) => b >= x0 && a <= x1;
  if (W.mall) MALL_VIEW = [x0, x1];

  for (const b of W.backs) if (inX(b.x, b.x + b.w)) { if (b.ruined) { drawRuinPile(ctx, b); continue; } drawBack(ctx, b); if (b.net) drawNet(ctx, b.x + 8, b.y + 6, b.w - 16, Math.min(b.h - 12, 2 * (b.fh || FLOOR_H)), b.x, true); }
  for (const tr of W.trees) if (inX(tr.x - 60, tr.x + 60)) drawTrunk(ctx, tr);
  for (const d of W.decor) if (d.type === 'road' && inX(d.x, d.x + d.w)) drawDecor(ctx, d, W);
  const netHidden = (sp) => sp.net && isDrone && !droneHovering(drone, sp.x, sp.y - 10);
  for (const sp of W.hides) if (sp.type !== 'pipe' && inX(sp.x - 40, sp.x + 40) && !netHidden(sp)) drawHideBack(ctx, sp);
  drawGround(ctx, W, x0, x1, cy + viewH + 20, theme);
  if (W.mall) { drawMallFloor(ctx, W, x0, x1); drawMallDecor(ctx, W, x0, x1, t); } else drawGrassTufts(ctx, W, x0, x1);
  for (const r of W.rocks || []) if (inX(r.a - 20, r.b + 20)) drawRock(ctx, r, W);
  const knowP = (sp) => tunnelKnown(sp, p, isDrone, drone);
  for (const sp of W.pipes) if (inX(sp.x0, sp.x1)) drawTunnel(ctx, sp, W, x0, x1, knowP(sp));
  for (const sp of W.hides) if (sp.type !== 'pipe' && inX(sp.x - 40, sp.x + 40) && !netHidden(sp)) { drawHideFront(ctx, sp); if (sp.net) drawNet(ctx, sp.x - 30, sp.y - (sp.type === 'bunker' ? 36 : 16), 60, sp.type === 'bunker' ? 36 : 16, sp.x); }
  for (const d of W.decor) if (d.type !== 'road' && inX(d.x - 20, d.x + 80)) drawDecor(ctx, d, W);
  for (const pd of W.pads) if (inX(pd.x - 60, pd.x + 60)) drawPad(ctx, pd, t);
  if (G.mode === 'team') for (const o of G.objs) if (inX(o.x - 220, o.x + 220)) drawObjFlag(ctx, o, t);
  for (const sd of solidsNear(W, x0, x1)) drawSolid(ctx, sd, t);
  if (W.mall) { drawMallRails(ctx, W, x0, x1); drawEscalators(ctx, W, x0, x1, t); }
  for (const l of W.ladders) if (inX(l.x - 15, l.x + 15) && !(l.sp && !knowP(l.sp))) drawLadder(ctx, l); // драбина в невідомому лазі не видна
  for (const s of W.shops) if (!s.b.ruined && inX(s.b.x - 20, s.b.x + s.b.w + 20)) drawGarage(ctx, s);
  for (const s of W.shops) if (!s.b.ruined && inX(s.x - 40, s.x + 40)) drawShop(ctx, s, human);
  for (const d of W.ditches) if (inX(d.a - 20, d.b + 20)) drawDitch(ctx, d, W);
  for (const pk of W.pickups) if (!pk.taken && inX(pk.x - 20, pk.x + 20)) drawPickup(ctx, pk, t, human);
  const npr = human && !human.dead && !human.carry ? nearProp(human) : null;
  for (const pr of W.props) if (inX(pr.x - 20, pr.x + 20)) drawProp(ctx, pr.type, pr.x, pr.y, 0, pr === npr);
  for (const v of W.vehicles) if (inX(v.x - 60, v.x + 60)) {
    drawVehicle(ctx, v, t);
    if (v.garT > 0) { const y = v.y - VEH[v.type].h - 34; ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(v.x - 34, y, 68, 6); ctx.fillStyle = '#c9a36a'; ctx.fillRect(v.x - 34, y, 68 * Math.min(1, v.garT / GARAGE_T), 6); ctx.font = FONT(10, '700'); ctx.textAlign = 'center'; ctx.fillText(v.garNeed === 'cage' ? 'МАНГАЛ' : 'КОВШ', v.x, y - 4); }
  }
  for (const mi of G.mines) if (inX(mi.x - 10, mi.x + 10)) drawMine(ctx, mi, t);

  // люди
  for (const h of G.humans) {
    if (!inX(h.x - 40, h.x + 40) || h.saved) continue;
    if (h.hidden) {
      if (h.hideAnim) drawHideAnim(ctx, h, t);          // заповзає в нору / заходить у бліндаж
      else if (h.peek && (!isDrone || humanVisibleToDrone(h, drone))) drawPeek(ctx, h, !isDrone);
      else if (G.mode === 'team' ? allyP(h.player, p) : !isDrone) drawHiddenMark(ctx, h, t); // свої бачать, де він сидить
      continue;
    }
    if (isDrone && !allyP(h.player, p) && !humanVisibleToDrone(h, drone)) continue;
    // під землею: невідомий хід — не видно, хто там; відомий — видно своїх і тих, кого бачать свої
    if (!isDrone && buried(h) && !allyP(h.player, p) && h !== human && G.mode === 'team') {
      const hp = pipeAt(W, h.x, h.y);
      if (hp && (!knowP(hp) || !G.humans.some((o) => !o.dead && allyP(o.player, p) && (pipeAt(W, o.x, o.y) === hp || lineOfSight(W, o.x, o.y - 40, h.x, h.y - 20))))) continue;
    }
    if (h.vehicle) continue; // малюється разом із технікою нижче
    if (!h.dead && !h.hideAnim && !h.digging && !(h.digT > 0) && !h.meleeT && h.stance !== 'prone' && !h.carry && !(h.rollT > 0) && !(h.flipT > 0)) drawShovelBack(ctx, h); // лопата за спиною (видно, що вона є)
    if (h.hideAnim && !h.dead) drawHideAnim(ctx, h, t);
    else if (!h.dead && (h.rollT > 0 || h.flipT > 0)) { // кувирок / сальто: повний оберт навколо центру тіла
      const roll = h.rollT > 0, k = roll ? 1 - h.rollT / ROLL_T : 1 - h.flipT / FLIP_T, cy = h.y - (roll ? 13 : 28);
      ctx.save(); ctx.translate(h.x, cy); ctx.rotate((roll ? h.rollDir : h.flipDir) * k * Math.PI * 2); ctx.translate(-h.x, -cy);
      drawHuman(ctx, Object.assign({}, h, { stance: roll ? 'crouch' : 'crouch', aiming: false, vx: 0 }), t, 1);
      ctx.restore();
    } else drawHuman(ctx, h, t, 1);
    if ((h.digging || h.digT > 0) && !h.dead && !h.meleeT) drawShovel(ctx, h, t);
    if (!h.dead && h.digMode && h === human) drawDigAngle(ctx, h); // лопата: куди піде смуга
    if (h.throwSel === 'bazooka' && !h.dead && !h.hidden && !h.hideAnim) { // базука на плечі — по куту прицілу
      const a = aimWorld(h), sx = h.x, sy = h.y - HUMAN_DIM[h.stance].h * 0.78 - trenchLift(h);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(a); ctx.fillStyle = '#4a5530'; ctx.fillRect(-16, -3.5, 36, 7); ctx.fillStyle = '#2a301c'; ctx.fillRect(18, -4.5, 4, 9); ctx.fillRect(-18, -4.5, 3, 9); ctx.restore();
      if (h.bzCharge > 0) { const k = Math.min(1, h.bzCharge / BAZ_CHARGE); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(h.x - 20, sy - 30, 40, 5); ctx.fillStyle = k > 0.85 ? '#ff5a3a' : '#f2c94c'; ctx.fillRect(h.x - 20, sy - 30, 40 * k, 5); }
    }
  }
  for (const m of W.mounts) if (inX(m.x - 40, m.x + 40)) drawMount(ctx, m);
  for (const th of G.throws) if (inX(th.x - 20, th.x + 20)) drawThrow(ctx, th, t);
  if (G.fires) for (const f of G.fires) if (inX(f.x - f.w, f.x + f.w)) drawFire(ctx, f, t);
  if (G.ugvs) for (const u of G.ugvs) if (inX(u.x - 40, u.x + 40)) drawUgv(ctx, u, t);
  for (const v of W.vehicles) {
    if (v.dead || !inX(v.x - 60, v.x + 60)) continue;
    for (const o of [v.driver, v.gunner]) if (o && !(o === v.driver && v.type === 'car') && (!isDrone || humanVisibleToDrone(o, drone))) drawRider(ctx, v, o); // у машині з дахом водія не видно
  }
  for (const ab of G.airBonuses || []) if (ab.active && inX(ab.x - 30, ab.x + 30)) drawAirBonus(ctx, ab, t);
  // дрони
  for (const d of G.drones) {
    if (!inX(d.x - 30, d.x + 30)) continue;
    if (!isDrone && !allyP(d.player, p) && !droneSeenBy(d, human, true)) {
      if (droneSeenBy(d, human)) drawDetected(ctx, d, t); // видно лише на детекторі
      continue;
    }
    drawDrone(ctx, d, t);
  }
  if (!isDrone && human && !human.dead && !human.saved) drawSoundDirs(ctx, human, t);
  if (isDrone && drone && drone.sig != null && drone.sig < 0.97) G._noise = Math.min(0.82, (1 - drone.sig) * 1.17); else G._noise = 0;
  // кулі
  ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (const b of G.bullets) { ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012); }
  ctx.stroke();
  for (const r of G.rockets || []) {
    const a = Math.atan2(r.vy, r.vx);
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(a);
    ctx.fillStyle = '#ffb04a'; ctx.beginPath(); ctx.moveTo(-9, -2.5); ctx.lineTo(-17 - Math.random() * 6, 0); ctx.lineTo(-9, 2.5); ctx.fill();
    ctx.fillStyle = '#4d5a2a'; ctx.fillRect(-9, -2.5, 14, 5); ctx.fillStyle = '#2a2f1a'; ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(10, 0); ctx.lineTo(5, 3); ctx.fill();
    ctx.restore();
  }
  for (const c of G.charges || []) if (Math.floor(t * (c.t > 1 ? 4 : 10)) % 2 === 0) { ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.arc(c.x, c.y - 8, 4, 0, 7); ctx.fill(); }
  for (const bm of G.bombs) {
    const sn = bm.type === 'frag' || bm.type === 'fire' || bm.type === 'bomb' ? 'bomb' : bm.type === 'mine' ? 'mine' : 'smoke';
    ctx.save(); ctx.translate(bm.x, bm.y); ctx.rotate(bm.type === 'frag' ? Math.atan2(bm.vy, bm.vx) - Math.PI / 2 : 0);
    const ok = ispCenter(ctx, sn, bm.type === 'mine' ? 12 : undefined);
    if (ok && bm.type === 'fire') { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(220,60,20,0.55)'; ctx.fillRect(-10, -14, 20, 28); }
    ctx.restore();
    if (ok) continue;
    ctx.fillStyle = bm.type === 'frag' ? '#3b3b2a' : bm.type === 'fire' ? '#a8321e' : bm.type === 'mine' ? '#4d5a2a' : '#9a9a9a';
    ctx.beginPath(); ctx.ellipse(bm.x, bm.y, 3.5, 5, Math.atan2(bm.vy, bm.vx) - Math.PI / 2, 0, 7); ctx.fill();
  }
  if (!isDrone) for (const h of G.humans) {
    if (!h.aiming || h.dead || h.saved || (h.hidden && !h.peek)) continue;
    if (h.vehicle && h.seat !== 'gunner') continue;
    if (h.throwSel === 'bazooka') {
      if (h.bzPoint && h.bzMark) { // точка прильоту: хрестик і дуга ракети
        const m = h.bzMark, s = rocketSolve(h, m.x, m.y), p = handPos(h);
        ctx.strokeStyle = h.player.color; ctx.globalAlpha = 0.75; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath();
        let x = p.x, y = p.y, vx = Math.cos(s.a) * s.v, vy = Math.sin(s.a) * s.v; ctx.moveTo(x, y);
        for (let i = 0; i < 160 && dist(x, y, m.x, m.y) > 12; i++) { vy += ROCKET_G / 60; x += vx / 60; y += vy / 60; ctx.lineTo(x, y); }
        ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ff5a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, 10, 0, 7); ctx.moveTo(m.x - 15, m.y); ctx.lineTo(m.x + 15, m.y); ctx.moveTo(m.x, m.y - 15); ctx.lineTo(m.x, m.y + 15); ctx.stroke();
      }
      continue;
    }
    if (h.grenAim && (h.throwSel === 'mine' || h.throwSel === 'bomb')) continue;
    if (h.grenAim) {
      // граната: пунктирна дуга до місця падіння
      const pts = grenadePath(h);
      ctx.strokeStyle = h.player.color; ctx.globalAlpha = 0.8; ctx.lineWidth = 2.2; ctx.setLineDash([5, 6]);
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
      ctx.setLineDash([]);
      const e = pts[pts.length - 1];
      ctx.beginPath(); ctx.arc(e.x, e.y - 2, 7, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }
    let mx, my;
    if (h.peek) { const m = burrowMuzzle(h); mx = m.x; my = m.y; }
    else if (h.mount) { const m = mountMuzzle(h); mx = m.x; my = m.y; }
    else if (h.carry || !h.weapon) { const m = handPos(h); mx = m.x; my = m.y; }
    else if (h.vehicle) { const T = VEH[h.vehicle.type]; mx = h.vehicle.x - h.vehicle.dir * T.len * 0.15; my = h.vehicle.y - T.h - 14; }
    else { const m = muzzle(h); mx = m.x; my = m.y; }
    const a = aimWorld(h), L = h.vehicle ? WEAPONS.mg.range : h.mount ? WEAPONS.mrifle.range : h.carry || !h.weapon ? 120 : WEAPONS[h.weapon.type].range;
    ctx.strokeStyle = h.player.color; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a) * L, my + Math.sin(a) * L); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  drawParticles(ctx, x0, x1);
  // передній план — крони, кущі
  for (const tr of W.trees) if (inX(tr.x - 60, tr.x + 60)) drawCanopy(ctx, tr, isDrone ? 0.95 : 0.8);
  for (const b of W.bushes) if (inX(b.x - 10, b.x + b.w + 10)) drawBush(ctx, b, isDrone ? 0.97 : 0.78);
  // димові завіси — поверх усього
  for (const sm of G.smokes) {
    if (!inX(sm.x - sm.r * 1.4, sm.x + sm.r * 1.4)) continue;
    if (SMK.light.length) { drawSmokeScreen(ctx, sm, t); continue; }
    const k = Math.min(1, sm.t / 2, (sm.max - sm.t) * 2 + 0.3);
    for (let i = 0; i < 9; i++) {
      const a = sm.seed + i * 1.7, wob = Math.sin(t * 0.7 + i) * 8;
      const px = sm.x + Math.cos(a) * sm.r * 0.55 + wob, py = sm.y + Math.sin(a * 1.3) * 28 - i * 2;
      ctx.fillStyle = 'rgba(214,214,208,' + 0.55 * k + ')';
      ctx.beginPath(); ctx.arc(px, py, sm.r * (0.38 + 0.12 * Math.sin(a * 3)), 0, 7); ctx.fill();
    }
  }
  // РЕБ
  for (const r of G.rebs) {
    if (!inX(r.x - r.r, r.x + r.r)) continue;
    ctx.strokeStyle = 'rgba(187,134,252,' + (0.25 + 0.2 * Math.sin(t * 10)) + ')';
    ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (1 - 0.04 * Math.sin(t * 4)), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(187,134,252,0.06)'; ctx.fill();
  }
  if (isDrone && drone && drone.y - DRONE_R > gAt(W, drone.x) + 2) {
    // під землею: над поверхнею — темна земля, видно лише порожнину навколо
    ctx.fillStyle = '#0d0b08';
    ctx.beginPath(); ctx.moveTo(x0, cy - 400);
    for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, gAt(W, x) - 1);
    ctx.lineTo(x1, cy - 400); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  if (W.mall && !(isDrone && drone && drone.y > gAt(W, drone.x) + 2)) drawMallSnow(ctx, vp, cx, cy, s, t, 1);
  const toScreen = (x, y) => ({ x: vp.x + (x - cx) * s, y: vp.y + (y - cy) * s });
  if (isDrone) drawDroneHud(ctx, vp, p, toScreen, t, s);
  else drawHumanHud(ctx, vp, p, t);
  ctx.restore();
}

// ---------- Фон ----------
function drawFar(ctx, vp, cx, cy, s, theme, W) {
  const th = W.themeAt(cx);
  const par = 0.3;
  const baseY = vp.y + (BASE_G - 60 - cy) * s * 0.75 + vp.h * 0.08;
  ctx.fillStyle = theme.far2;
  ctx.beginPath(); ctx.moveTo(vp.x, vp.y + vp.h);
  for (let sx = 0; sx <= vp.w + 10; sx += 10) {
    const wx = cx * par * 0.6 + sx / s;
    ctx.lineTo(vp.x + sx, baseY - 50 * s - (Math.sin(wx * 0.004) * 30 + Math.sin(wx * 0.011) * 12) * s);
  }
  ctx.lineTo(vp.x + vp.w, vp.y + vp.h); ctx.fill();
  ctx.fillStyle = theme.far;
  ctx.beginPath(); ctx.moveTo(vp.x, vp.y + vp.h);
  for (let sx = 0; sx <= vp.w + 8; sx += 8) {
    const wx = cx * par + sx / s;
    let hh;
    if (th === 'city') { const b = Math.floor(wx / 70); hh = 30 + hash(b) * 110 * (hash(b * 3.1) < 0.2 ? 0.3 : 1); }
    else if (th === 'forest') hh = 50 + Math.abs(Math.sin(wx * 0.05)) * 18 + hash(Math.floor(wx / 23)) * 14;
    else hh = 20 + Math.sin(wx * 0.006) * 14 + (hash(Math.floor(wx / 180)) < 0.25 ? 26 + Math.abs(Math.sin(wx * 0.06)) * 10 : 0);
    ctx.lineTo(vp.x + sx, baseY - hh * s);
  }
  ctx.lineTo(vp.x + vp.w, vp.y + vp.h); ctx.fill();
}

// кущики трави й бур'яну вздовж поверхні (спрайти Gemini); над ямами й отворами — немає
function drawGrassTufts(ctx, W, x0, x1) {
  if (!ISP.parts.grass1) return;
  for (let x = Math.floor(x0 / 23) * 23; x < x1; x += 23) {
    const hx = hash(x * 0.37 + 11);
    if (hx < 0.25) continue;
    const gx = x + (hash(x + 3) - 0.5) * 14, g = gAt(W, gx);
    if (W.craters && W.craters.length && craterAt01(W.craters, gx)) continue; // у вирві трави немає
    if (!dirtAt(W, gx, g + 4) || !dirtAt(W, gx - 5, g + 4) || !dirtAt(W, gx + 5, g + 4)) continue;
    const s = 9 + hash(x + 7) * 9;
    ctx.save(); ctx.translate(gx, g + 3); ispRect(ctx, 'grass' + (1 + Math.floor(hash(x + 19) * 6)), -s / 2, -1, s, 1, false, hash(x + 5) < 0.5 ? -1 : 1); ctx.restore();
  }
}
function drawGround(ctx, W, x0, x1, bottom, theme) {
  for (const q of W.craters || []) if (q.b > x0 && q.a < x1) drawCraterBack(ctx, W, q);
  if (ART.ground) { drawArtGround(ctx, W, x0, x1, bottom, theme); return; }
  x0 = Math.max(0, Math.floor(x0 / GS) * GS); x1 = Math.min(W.width, x1);
  ctx.beginPath(); ctx.moveTo(x0, bottom);
  for (let x = x0; x <= x1 + GS; x += GS) ctx.lineTo(x, gAt(W, x));
  ctx.lineTo(x1 + GS, bottom); ctx.closePath();
  const gr = ctx.createLinearGradient(0, BASE_G - 60, 0, BASE_G + 200);
  gr.addColorStop(0, theme.dirt); gr.addColorStop(1, theme.deep);
  ctx.fillStyle = gr; ctx.fill();
  const CR = W.craters || [];
  ctx.beginPath();
  let pen = false;
  for (let x = x0; x <= x1 + GS; x += GS) { if (CR.length && craterAt01(CR, x)) { pen = false; continue; } if (pen) ctx.lineTo(x, gAt(W, x) + 2); else { ctx.moveTo(x, gAt(W, x) + 2); pen = true; } }
  ctx.strokeStyle = theme.grass; ctx.lineWidth = 7; ctx.stroke();
  // травинки
  ctx.strokeStyle = theme.grass; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let x = x0; x <= x1; x += 9) {
    if (CR.length && craterAt01(CR, x)) continue;
    const hh = 3 + hash(x) * 7, y = gAt(W, x);
    ctx.moveTo(x, y); ctx.lineTo(x + hash(x + 1) * 4 - 2, y - hh);
  }
  ctx.stroke();
}

function drawBack(ctx, b) {
  if (b.mall) { drawMallBack(ctx, b); return; }
  ctx.fillStyle = ispPattern(ctx, 't_interior') || '#5a5550'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = b.y + 12; y < b.y + b.h; y += 12) { ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); }
  ctx.stroke();
  // пробоїни
  for (let i = 0; i < 4; i++) {
    const hx = b.x + 20 + hash(b.seed * 100 + i) * (b.w - 60), hy = b.y + 15 + hash(b.seed * 50 + i) * (b.h - 60);
    ctx.fillStyle = 'rgba(160,170,180,0.55)';
    ctx.beginPath(); ctx.ellipse(hx, hy, 14 + hash(i + b.seed) * 14, 10 + hash(i * 7 + b.seed) * 10, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(b.x, b.y, b.w, b.h);
}

// дерево зі спрайта: увесь стовбур і крона — позаду людей; крона ще раз (напівпрозора) — попереду
function treeSpr(tr) { return tr.kind === 'fir' ? 'fir' : tr.kind === 'poplar' ? 'poplar' : hash(tr.seed * 77) < 0.16 ? 'deadtree' : hash(tr.seed * 31) < 0.5 ? 'oak1' : 'oak2'; }
function treeDraw(ctx, tr, crownOnly, a) {
  const n = treeSpr(tr), P = ISP.parts[n];
  if (!P) return false;
  const d = P.d, sw = d.r[2] - d.r[0], sh = d.r[3] - d.r[1], H = tr.h * (n === 'poplar' ? 1.25 : 1.12), W = H * sw / sh;
  const dir = hash(tr.seed * 5) < 0.5 ? -1 : 1, y0 = tr.y + 3 - H;
  ctx.save();
  if (crownOnly) { ctx.globalAlpha = a; ctx.beginPath(); ctx.rect(tr.x - W, y0 - 10, W * 2, H * (n === 'poplar' ? 0.72 : 0.56)); ctx.clip(); }
  ispRect(ctx, n, tr.x - W / 2, y0, W, H, true, dir);
  ctx.restore();
  return true;
}
function drawTrunk(ctx, tr) {
  if (treeDraw(ctx, tr, false)) return;
  ctx.fillStyle = '#4b4134';
  const tw = tr.kind === 'poplar' ? 6 : 9;
  ctx.fillRect(tr.x - tw / 2, tr.y - tr.h * 0.75, tw, tr.h * 0.75);
}
function drawCanopy(ctx, tr, a) {
  if (treeDraw(ctx, tr, true, a)) return;
  ctx.globalAlpha = a;
  const y = tr.y - tr.h;
  if (tr.kind === 'poplar') {
    ctx.fillStyle = '#5a6143';
    ctx.beginPath(); ctx.ellipse(tr.x, y + tr.h * 0.35, tr.r * 0.55, tr.h * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    // одна форма з кількох кіл — без темних накладань при прозорості
    ctx.fillStyle = '#61684a';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const ox = (hash(tr.seed * 10 + i) - 0.5) * tr.r * 1.6, oy = (hash(tr.seed * 20 + i) - 0.5) * tr.r * 0.9, rr = tr.r * (0.7 + hash(i + tr.seed) * 0.4);
      ctx.moveTo(tr.x + ox + rr, y + tr.r + oy); ctx.arc(tr.x + ox, y + tr.r + oy, rr, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(160,160,118,0.3)';
    ctx.beginPath(); ctx.arc(tr.x - tr.r * 0.3, y + tr.r * 0.7, tr.r * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawFire(ctx, f, t) {
  const k = Math.min(1, f.t / 1.5, (f.max - f.t) * 4 + 0.3), half = f.w / 2, n = Math.max(5, Math.round(f.w / 9));
  ctx.save();
  const glow = ctx.createRadialGradient(f.x, f.y - 6, 4, f.x, f.y - 6, half + 30);
  glow.addColorStop(0, 'rgba(255,150,50,' + (0.35 * k) + ')'); glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow; ctx.fillRect(f.x - half - 30, f.y - half - 40, f.w + 60, half + 60);
  ctx.fillStyle = 'rgba(60,30,15,' + (0.55 * k) + ')'; ctx.fillRect(f.x - half, f.y - 2, f.w, 4); // обвуглена земля
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, x = f.x - half + u * f.w, edge = Math.sin(u * Math.PI);
    const ph = f.seed + i * 2.3, hgt = (10 + 22 * edge * (0.6 + 0.4 * Math.sin(t * 9 + ph))) * k, sw = Math.sin(t * 7 + ph * 1.7) * 3;
    ctx.fillStyle = 'rgba(255,90,20,0.55)';
    ctx.beginPath(); ctx.moveTo(x - 6, f.y); ctx.quadraticCurveTo(x - 4 + sw, f.y - hgt * 0.6, x + sw * 1.6, f.y - hgt); ctx.quadraticCurveTo(x + 4 + sw, f.y - hgt * 0.6, x + 6, f.y); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,80,0.6)';
    ctx.beginPath(); ctx.moveTo(x - 3, f.y); ctx.quadraticCurveTo(x - 2 + sw, f.y - hgt * 0.35, x + sw, f.y - hgt * 0.6); ctx.quadraticCurveTo(x + 2 + sw, f.y - hgt * 0.35, x + 3, f.y); ctx.fill();
  }
  ctx.restore();
}
function drawBush(ctx, b, a) {
  if (b.burnt) { // згорілий кущ — чорні гілки
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#2a241c'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) { const x = b.x + b.w * (0.15 + 0.7 * hash(b.seed + i)); ctx.beginPath(); ctx.moveTo(x, b.y + 2); ctx.lineTo(x + (hash(b.seed * 3 + i) - 0.5) * 10, b.y - b.h * (0.4 + 0.5 * hash(b.seed + i * 7))); ctx.stroke(); }
    ctx.restore(); return;
  }
  const bn = ['bush1', 'bush2', 'bush3'][Math.floor(hash(b.seed * 13) * 3)];
  if (ISP.parts[bn]) {
    const P = ISP.parts[bn], d = P.d, w = b.w * 1.2, h = w * (d.r[3] - d.r[1]) / (d.r[2] - d.r[0]);
    ctx.save(); ctx.globalAlpha = a; ispRect(ctx, bn, b.x + b.w / 2 - w / 2, b.y + 3 - Math.max(h, b.h * 0.9), w, Math.max(h, b.h * 0.9), true, hash(b.seed) < 0.5 ? -1 : 1); ctx.restore();
    return;
  }
  ctx.globalAlpha = a;
  ctx.fillStyle = '#676c4b';
  const n = Math.max(2, Math.round(b.w / 28));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const bx = b.x + (i + 0.5) * (b.w / n), r = b.h * (0.45 + hash(b.seed * 9 + i) * 0.25);
    ctx.moveTo(bx + r, b.y - r * 0.8); ctx.arc(bx, b.y - r * 0.8, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawHideBack(ctx, sp) {
  if (sp.ruined) {
    ctx.fillStyle = sp.type === 'bunker' ? '#4a3c29' : '#5e4b31';
    ctx.beginPath(); ctx.moveTo(sp.x - 40, sp.y + 2);
    for (let i = 0; i <= 8; i++) ctx.lineTo(sp.x - 40 + i * 10, sp.y - (sp.type === 'bunker' ? 14 : 8) * Math.sin((i / 8) * Math.PI) - hash(sp.x + i) * 6);
    ctx.closePath(); ctx.fill();
    return;
  }
  if (sp.type === 'bunker' && ispRect(ctx, 'bunker', sp.x - 52, sp.y + 3, 104, 1, false, sp.x % 2 > 1 ? -1 : 1)) return;
  if (sp.type === 'bunker') {
    ctx.fillStyle = '#5b4a32';
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 46, 26, 0, Math.PI, 0); ctx.fill();
  } else if (sp.type === 'burrow') {
    ctx.fillStyle = '#6b5638';
    ctx.beginPath(); ctx.ellipse(sp.x + 22, sp.y, 20, 9, 0, Math.PI, 0); ctx.fill();
  }
}
function drawHideFront(ctx, sp) {
  if (sp.ruined) {
    ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 4;
    if (sp.type === 'bunker') for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(sp.x - 26 + i * 18, sp.y - 4 - hash(sp.x + i * 3) * 10); ctx.lineTo(sp.x - 8 + i * 18, sp.y - 12 + hash(sp.x + i) * 8); ctx.stroke();
    }
    return;
  }
  if (sp.type === 'bunker' && ISP.parts.bunker) return; // вхід — на спрайті
  if (sp.type === 'bunker') {
    ctx.fillStyle = '#1b1510'; ctx.fillRect(sp.x - 15, sp.y - 26, 30, 26);
    ctx.fillStyle = '#6e5233';
    ctx.fillRect(sp.x - 20, sp.y - 30, 40, 6);
    ctx.fillRect(sp.x - 20, sp.y - 26, 5, 26); ctx.fillRect(sp.x + 15, sp.y - 26, 5, 26);
  } else if (sp.type === 'burrow') {
    drawBurrowCut(ctx, sp);
    ctx.fillStyle = '#140f0a';
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y - 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
}
// нора в розрізі: похилий лаз від отвору й лежачий хід під землею (у бік, де немає каменю)
const BUR = { slope: 22, len: 66, floor: 34, h: 20 };
function burrowDir(sp) {
  if (sp.bd == null) { const d = sp.dir || 1, side = (k) => rockIn(Math.min(sp.x, sp.x + k * 90), Math.max(sp.x, sp.x + k * 90)); sp.bd = side(d) && !side(-d) ? -d : d; }
  return sp.bd;
}
function burrowPath(sp) {
  const d = burrowDir(sp);
  return [[sp.x - d * 6, sp.y - 2], [sp.x + d * BUR.slope, sp.y + BUR.floor - 8], [sp.x + d * (BUR.slope + BUR.len - 30), sp.y + BUR.floor - 8]];
}
function drawBurrowCut(ctx, sp) {
  const d = burrowDir(sp), x = sp.x, y = sp.y, F = y + BUR.floor, T = F - BUR.h, e = x + d * (BUR.slope + BUR.len);
  ctx.save();
  ctx.fillStyle = '#21180f'; ctx.strokeStyle = '#4a3622'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - d * 12, y);                       // отвір
  ctx.lineTo(x + d * 10, y);
  ctx.lineTo(x + d * (BUR.slope + 8), T);          // стеля лазу
  ctx.lineTo(e - d * 8, T);
  ctx.quadraticCurveTo(e, T, e, T + BUR.h / 2);    // заокруглений кінець
  ctx.quadraticCurveTo(e, F, e - d * 8, F);
  ctx.lineTo(x + d * (BUR.slope - 6), F);          // підлога
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // підстилка й кріплення стелі
  ctx.fillStyle = '#7a6332'; ctx.fillRect(Math.min(x + d * (BUR.slope + 4), e - d * 6), F - 3, Math.abs(e - x - d * (BUR.slope + 4)) - 6, 3);
  ctx.fillStyle = '#6b4e2e';
  for (let i = 0; i < 3; i++) { const px = x + d * (BUR.slope + 14 + i * 18); ctx.fillRect(px - 1.5, T, 3, BUR.h - 3); }
  ctx.fillRect(Math.min(x + d * (BUR.slope + 8), e - d * 6), T, Math.abs(e - x - d * (BUR.slope + 8)) - 4, 3);
  ctx.restore();
}
// тунель у розрізі: виритий окоп під землею з кріпленням або бетонний колектор
// камінь у ґрунті (видно в розрізі), кілька каменів визирають на поверхню
function drawRock(ctx, r, W) {
  const bn = 'boulder' + (1 + Math.floor(r.seed * 3) % 3);
  if (ISP.parts[bn]) {
    const g = gAt(W, (r.a + r.b) / 2);
    ispRect(ctx, bn, r.a - 6, g + r.top - 4, r.b - r.a + 12, r.h + 8, true, r.seed > 0.5 ? -1 : 1);
    for (let i = 0; i < 3; i++) {
      const x = r.a + (r.b - r.a) * (0.2 + 0.3 * i) + Math.sin(r.seed * 9 + i) * 6, y = gAt(W, x), s = 9 + ((r.seed * 13 + i * 3) % 4) * 1.5;
      ctx.save(); ctx.translate(x, y + 2); ispRect(ctx, 'peb' + (1 + (i + Math.floor(r.seed * 10)) % 5), -s / 2, -1, s, 1); ctx.restore();
    }
    return;
  }
  const n = 14, cx = (r.a + r.b) / 2, rx = (r.b - r.a) / 2;
  const g = gAt(W, cx), cy = g + r.top + r.h / 2, ry = r.h / 2;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, k = 0.86 + 0.1 * Math.sin(r.seed * 50 + i * 1.1) + 0.04 * Math.sin(i * 3.3 + r.seed * 20);
    pts.push({ x: cx + Math.cos(a) * rx * k, y: Math.max(g + 3, cy + Math.sin(a) * ry * k) });
  }
  ctx.fillStyle = '#5d5f5c'; ctx.strokeStyle = '#2b2c2a'; ctx.lineWidth = 2;
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#7b7d79'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx - rx * 0.5, cy - ry * 0.2); ctx.lineTo(cx - rx * 0.1, cy + ry * 0.1); ctx.lineTo(cx + rx * 0.3, cy - ry * 0.25);
  ctx.moveTo(cx + rx * 0.1, cy + ry * 0.45); ctx.lineTo(cx + rx * 0.45, cy + ry * 0.2); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const x = r.a + (r.b - r.a) * (0.2 + 0.3 * i) + Math.sin(r.seed * 9 + i) * 6, y = gAt(W, x), s = 5 + ((r.seed * 13 + i * 3) % 4);
    ctx.fillStyle = '#6e706c'; ctx.strokeStyle = '#2b2c2a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y + 1, s * 1.4, s, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
// тунель — порожнина в землі: малюється за тими самими проміжками, що й фізика
// чи знає глядач планування ходу: люди — якщо хтось зі своїх туди заходив; дрон — лише якщо сам залітав
function tunnelKnown(sp, p, isDrone, drone) {
  if (sp.garage) return true; // підземний паркінг ТЦ видно всім
  if (isDrone) return !!(drone && pipeAt(G.W, drone.x, drone.y + DRONE_R - 2) === sp) || !!(p.knownPipes && p.knownPipes.has(sp));
  return !!(sp.known && sp.known[sideKey(p)]);
}
// невідомий хід: видно лише входи (отвори в землі)
function drawTunnelMouths(ctx, sp, W, lo, hi) {
  const cave = sp.style === 'sewer' ? '#1c1e20' : '#1d1610', iv = [];
  for (let x = lo; x <= hi; x += 3) {
    iv.length = 0; pipeSpans(W, sp, x + 1.5, iv, false);
    const g = gAt(W, x + 1.5);
    for (const [t, b] of iv) {
      if (t > g + 1 || b < g) continue; // закрито землею
      const d = Math.min(b, g + 22) - g;
      ctx.fillStyle = cave; ctx.fillRect(x, g - 1, 3.5, Math.min(d, 12) + 1);
      if (d > 12) { ctx.globalAlpha = 0.55; ctx.fillRect(x, g + 11, 3.5, d - 11); ctx.globalAlpha = 1; }
    }
  }
}
function drawTunnel(ctx, sp, W, x0, x1, known) {
  const sewer = sp.style === 'sewer', H = tunH(sp);
  const cave = sewer ? '#1c1e20' : '#1d1610';
  const lo = Math.floor(Math.max(sp.x0, x0) / 3) * 3, hi = Math.min(sp.x1, x1), iv = [];
  if (!known) {
    drawTunnelMouths(ctx, sp, W, lo, hi);
    for (const e of sp.exits) {
      if (e.kind === 'shaft') { ctx.fillStyle = sewer ? '#5c5e60' : '#6b4a2b'; ctx.fillRect(e.tx - 17, e.ty - 3, 6, 6); ctx.fillRect(e.tx + 11, e.ty - 3, 6, 6); }
      else if (exitDone(e)) { ctx.fillStyle = '#5a4630'; ctx.beginPath(); ctx.ellipse(e.tx + e.dir * 18, e.ty, 14, 5, 0, Math.PI, 0); ctx.fill(); }
    }
    return;
  }
  ctx.fillStyle = cave;
  ctx.beginPath();
  for (let x = lo; x <= hi; x += 3) {
    iv.length = 0; pipeSpans(W, sp, x + 1.5, iv, false);
    const g = gAt(W, x + 1.5);
    for (const [t, b] of iv) { const top = Math.max(t, g - 1); if (b > top) ctx.rect(x, top, 3.5, b - top + 2); }
  }
  ctx.fill();
  if (sp.garage) drawGarageHall(ctx, sp, lo, hi);
  const fl = (x) => tunFloor(W, sp, x), br = (x) => sp.breaks && sp.breaks.some((q) => x >= q.a - 2 && x <= q.b + 2);
  const ga = Math.max(sp.a, lo), gb = Math.min(sp.b, hi);
  // стеля й підлога галереї
  ctx.strokeStyle = sewer ? '#7a7c7d' : '#120d08'; ctx.lineWidth = sewer ? 4 : 3;
  ctx.beginPath();
  for (let x = ga; x <= gb; x += 6) { if (br(x) || fl(x) - H < gAt(W, x) + 2) { ctx.moveTo(x + 6, fl(x + 6) - H); continue; } ctx.lineTo(x, fl(x) - H); } // відкрита частина (біля поверхні) — без стелі
  ctx.stroke();
  ctx.strokeStyle = sewer ? '#3d4a46' : '#4a3825'; ctx.lineWidth = sewer ? 6 : 4;
  ctx.beginPath(); for (let x = ga; x <= gb; x += 6) ctx.lineTo(x, fl(x) + 1); ctx.stroke();
  if (sp.path) { // круті ділянки — вирізані сходинки
    ctx.fillStyle = '#5a4630';
    for (let x = Math.ceil(ga / 8) * 8; x < gb - 8; x += 8) { const a = fl(x), b2 = fl(x + 8); if (Math.abs(b2 - a) > 3.5) ctx.fillRect(x, Math.min(a, b2) - 1, 8, 3); }
  }
  if (!sewer) {
    // дерев'яне кріплення: стояк і балка під стелею
    for (let x = Math.ceil((sp.a + 18) / 58) * 58; x < sp.b - 10; x += 58) {
      if (x < lo - 20 || x > hi + 20 || br(x) || sp.exits.some((e) => Math.abs(e.tx - x) < 16)) continue;
      const f = fl(x);
      ctx.fillStyle = '#5e4227'; ctx.fillRect(x - 2, f - H + 2, 4, H - 1);
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 12, f - H + 1, 24, 4);
    }
  }
  for (const e of sp.exits) {
    if (e.kind === 'shaft') {
      // оголовок лазу: рама (у колекторі — люк)
      if (sewer) { ctx.fillStyle = '#5c5e60'; ctx.fillRect(e.tx - 17, e.ty - 3, 6, 5); ctx.fillRect(e.tx + 11, e.ty - 3, 6, 5); }
      else { ctx.fillStyle = '#6b4a2b'; ctx.fillRect(e.tx - 17, e.ty - 3, 6, 6); ctx.fillRect(e.tx + 11, e.ty - 3, 6, 6); }
      continue;
    }
    // крутий спуск: сходинки, вирізані в ґрунті
    ctx.fillStyle = '#4a3825';
    const n = Math.max(2, Math.floor(e.len / 9));
    for (let i = 1; i < n; i++) { const p = tunExitPos(e, i / n); ctx.fillRect(Math.min(p.x, p.x - e.dir * 6), p.y - 1, 6, 3); }
    // відвал викопаного ґрунту біля входу
    ctx.fillStyle = '#5a4630';
    ctx.beginPath(); ctx.ellipse(e.tx + e.dir * 18, e.ty, 14, 5, 0, Math.PI, 0); ctx.fill();
  }
  // дерев'яне перекриття захопленого ходу
  if (sp.wood) {
    for (let x = Math.floor(ga / 12) * 12; x < gb; x += 12) {
      const xa = Math.max(x, ga), xb = Math.min(x + 12, gb);
      if (xb <= xa || br((xa + xb) / 2)) continue;
      const f = fl((xa + xb) / 2);
      ctx.fillStyle = (x / 12) % 2 ? '#7a5532' : '#6b4a2b'; ctx.fillRect(xa, f - H - 1, xb - xa, 5);
      ctx.fillStyle = '#3e2a17'; ctx.fillRect(xb - 1, f - H - 1, 1, 5);
    }
  }
  // завали: купа ґрунту, рвані краї перекриття
  for (const q of sp.breaks || []) {
    const H2 = H * q.fill;
    if (H2 > 0.5) {
      ctx.fillStyle = '#5a4630';
      ctx.beginPath(); ctx.moveTo(q.a - 4, fl(q.a));
      for (let x = q.a; x <= q.b; x += 5) ctx.lineTo(x, fl(x) - H2 + (hash(Math.round(x) + 3) - 0.5) * 4);
      ctx.lineTo(q.b + 4, fl(q.b)); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3e3020';
      for (let x = q.a + 4; x < q.b - 2; x += 9) ctx.fillRect(x, fl(x) - H2 + 3 + hash(Math.round(x)) * 6, 4, 3);
    }
    ctx.fillStyle = '#2a2016';
    for (const [ex, s] of [[q.a, -1], [q.b, 1]]) {
      const g = gAt(W, ex), f = fl(ex);
      ctx.beginPath(); ctx.moveTo(ex, g); ctx.lineTo(ex + s * 7, g); ctx.lineTo(ex + s * 3, f - H + 4); ctx.lineTo(ex, f - H); ctx.closePath(); ctx.fill();
    }
  }
}
function drawDecor(ctx, d, W) {
  const y = gAt(W, d.x + (d.w || 30) / 2);
  if (d.type === 'road') {
    ctx.fillStyle = '#3f3d3a';
    ctx.beginPath();
    for (let x = d.x; x <= d.x + d.w; x += GS) ctx.lineTo(x, gAt(W, x) - 1);
    for (let x = d.x + d.w; x >= d.x; x -= GS) ctx.lineTo(x, gAt(W, x) + 7);
    ctx.fill();
  } else if (d.type === 'sandbags') {
    ctx.fillStyle = '#9c8a62';
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) {
      ctx.beginPath(); ctx.ellipse(d.x + 8 + i * 15 + r * 7, y - 6 - r * 10, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (d.type === 'crate') {
    ctx.fillStyle = '#6e5a3a'; ctx.fillRect(d.x, y - 16, 22, 16);
    ctx.strokeStyle = '#4a3b24'; ctx.lineWidth = 2; ctx.strokeRect(d.x, y - 16, 22, 16);
  }
}
function drawPad(ctx, pad, t) {
  ctx.fillStyle = '#444'; ctx.fillRect(pad.x - 40, pad.y - 6, 80, 8);
  ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pad.x, pad.y - 2, 9, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#ddd'; ctx.font = FONT(11); ctx.textAlign = 'center';
  ctx.fillText('СТАРТ ДРОНІВ №' + pad.n, pad.x, pad.y - 16);
  ctx.fillStyle = Math.sin(t * 6) > 0 ? '#f33' : '#600';
  ctx.fillRect(pad.x - 40, pad.y - 10, 5, 5); ctx.fillRect(pad.x + 35, pad.y - 10, 5, 5);
}

// контур шматка з рваними краями там, де його вибило вибухом
function brokenPath(ctx, s) {
  const D = 6, st = 5;
  const tooth = (i, k) => hash(s.x * 0.37 + s.y * 0.71 + i * 1.3 + k) * D;
  ctx.beginPath(); ctx.moveTo(s.x, s.y);
  if (s.bt) for (let x = s.x, i = 0; x < s.x + s.w; x += st, i++) ctx.lineTo(x, s.y + tooth(i, 1));
  ctx.lineTo(s.x + s.w, s.y);
  if (s.br) for (let y = s.y, i = 0; y < s.y + s.h; y += st, i++) ctx.lineTo(s.x + s.w - tooth(i, 2), y);
  ctx.lineTo(s.x + s.w, s.y + s.h);
  if (s.bb) for (let x = s.x + s.w, i = 0; x > s.x; x -= st, i++) ctx.lineTo(x, s.y + s.h - tooth(i, 3));
  ctx.lineTo(s.x, s.y + s.h);
  if (s.bl) for (let y = s.y + s.h, i = 0; y > s.y; y -= st, i++) ctx.lineTo(s.x + tooth(i, 4), y);
  ctx.closePath();
}
function drawSolid(ctx, s, t) {
  if (!(s.bt || s.bb || s.bl || s.br)) { drawSolidBody(ctx, s, t); return; }
  ctx.save(); brokenPath(ctx, s); ctx.clip();
  drawSolidBody(ctx, s, t);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; brokenPath(ctx, s); ctx.stroke();
  ctx.restore();
}
// спрайти перешкод і текстури будівель (аркуші Gemini)
const SOLID_SPR = { hay: 'hay', log: 'logs', block: 'jersey', wreck: 'wreck', rubble: 'rubble', plywood: 'plywood' };
const SOLID_TEX = { wall: ['t_brick', 0.12], floor: ['t_slab', 0], roof: ['t_concrete', 0.1], shelter: ['t_concrete', 0] };
function drawSolidBody(ctx, s, t) {
  if (s.bld && s.bld.mall && drawMallSolid(ctx, s)) return;
  if (SOLID_SPR[s.type] && ispRect(ctx, SOLID_SPR[s.type], s.x, s.y, s.w, s.h, true, s.type === 'plywood' ? 1 : (hash(s.x) > 0.5 ? 1 : -1))) return;
  const tx = SOLID_TEX[s.type], pat = tx && ispPattern(ctx, tx[0]);
  if (pat && s.type !== 'shelter') {
    ctx.fillStyle = pat; ctx.fillRect(s.x, s.y, s.w, s.h);
    if (tx[1]) { ctx.fillStyle = 'rgba(0,0,0,' + tx[1] + ')'; ctx.fillRect(s.x, s.y, s.w, s.h); }
    if (s.type === 'floor') { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(s.x, s.y + s.h - 2, s.w, 2); }
    return;
  }
  switch (s.type) {
    case 'hay':
      ctx.fillStyle = '#c9a74b';
      roundRect(ctx, s.x, s.y, s.w, s.h, 14); ctx.fill();
      ctx.strokeStyle = '#a58637'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(s.x + 4, s.y + i * s.h / 4); ctx.lineTo(s.x + s.w - 4, s.y + i * s.h / 4); ctx.stroke(); }
      break;
    case 'log':
      ctx.fillStyle = '#6b4e2e'; roundRect(ctx, s.x, s.y, s.w, s.h, 10); ctx.fill();
      ctx.fillStyle = '#a07a4a'; ctx.beginPath(); ctx.ellipse(s.x + s.w - 5, s.y + s.h / 2, 5, s.h / 2 - 1, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'wreck':
      ctx.fillStyle = '#4b3b30'; roundRect(ctx, s.x, s.y + 12, s.w, s.h - 12, 4); ctx.fill();
      ctx.fillStyle = '#3d302a'; roundRect(ctx, s.x + 16, s.y, s.w - 36, 16, 4); ctx.fill();
      ctx.fillStyle = '#1d1d1d'; ctx.beginPath(); ctx.arc(s.x + 18, s.y + s.h - 4, 9, 0, 7); ctx.arc(s.x + s.w - 18, s.y + s.h - 4, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a4a22'; ctx.fillRect(s.x + 30, s.y + 18, 20, 6);
      break;
    case 'sandbag': {
      // бруствер вогневої позиції: мішки з піском у два ряди
      const rows = Math.max(1, Math.round(s.h / 9));
      for (let r = 0; r < rows; r++) for (let i = 0; i * 9 < s.w - 2; i++) {
        const bx = s.x + 4 + i * 9 + (r % 2) * 4, by = s.y + s.h - 5 - r * 8;
        if (bx > s.x + s.w - 3) continue;
        ctx.fillStyle = r % 2 ? '#a8956a' : '#9c8a62'; ctx.strokeStyle = '#6e6044'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(bx, by, 5.5, 4.2, 0, 0, 7); ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'bridge': {
      // переправа: дошки на колодах, поручні
      ctx.fillStyle = '#7a5532'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = '#5e4227'; for (let x = s.x + 2; x < s.x + s.w; x += 9) ctx.fillRect(x, s.y, 1.5, s.h);
      ctx.fillStyle = '#4a3420'; ctx.fillRect(s.x, s.y + s.h - 2, s.w, 2);
      ctx.strokeStyle = '#5e4227'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x + 4, s.y - 14); ctx.lineTo(s.x + s.w - 4, s.y - 14);
      for (let x = s.x + 6; x < s.x + s.w; x += 30) { ctx.moveTo(x, s.y); ctx.lineTo(x, s.y - 14); }
      ctx.stroke();
      break;
    }
    case 'block':
      ctx.fillStyle = '#9a9890'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = '#6d6b65'; ctx.lineWidth = 2; ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      break;
    case 'rubble':
      ctx.fillStyle = '#7b736a';
      ctx.beginPath(); ctx.moveTo(s.x, s.y + s.h);
      ctx.lineTo(s.x + 4, s.y + 6); ctx.lineTo(s.x + s.w * 0.3, s.y); ctx.lineTo(s.x + s.w * 0.7, s.y + 3); ctx.lineTo(s.x + s.w - 3, s.y + 5); ctx.lineTo(s.x + s.w, s.y + s.h);
      ctx.fill();
      ctx.fillStyle = '#5f5850';
      for (let i = 0; i < 4; i++) ctx.fillRect(s.x + hash(s.x + i) * (s.w - 14), s.y + 6 + hash(s.y + i) * (s.h - 10), 12, 6);
      break;
    case 'wall':
      ctx.fillStyle = '#8a6b56'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      for (let y = s.y; y < s.y + s.h; y += 8) ctx.fillRect(s.x, y, s.w, 1);
      break;
    case 'floor':
      ctx.fillStyle = '#8e8a83'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = '#6a665f'; ctx.fillRect(s.x, s.y + s.h - 3, s.w, 3);
      break;
    case 'roof':
      ctx.fillStyle = '#6e6a63'; ctx.fillRect(s.x, s.y, s.w, s.h);
      break;
    case 'shelter': {
      ctx.fillStyle = (tx && ispPattern(ctx, 't_concrete')) || '#9d9d96'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = '#85857e';
      for (let x = s.x; x < s.x + s.w; x += 40) ctx.fillRect(x, s.y, 2, s.h);
      ctx.fillStyle = '#6d6d66'; ctx.fillRect(s.x - 10, s.y - 12, s.w + 20, 14);
      // двері
      const dx = s.x - 36;
      ctx.fillStyle = '#2f4a2f'; ctx.fillRect(dx, s.y + s.h - 76, 36, 76);
      ctx.fillStyle = '#5c7f5c'; ctx.fillRect(dx + 4, s.y + s.h - 72, 28, 68);
      ctx.fillStyle = '#6d6d66'; ctx.fillRect(dx - 4, s.y + s.h - 84, 44, 10);
      ctx.fillStyle = Math.sin(t * 4) > 0 ? '#7f7' : '#3a3';
      ctx.beginPath(); ctx.arc(dx + 18, s.y + s.h - 92, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = FONT(20); ctx.textAlign = 'center';
      ctx.fillText('УКРИТТЯ', s.x + s.w / 2, s.y + 40);
      ctx.font = FONT(13); ctx.fillText('вхід ←', s.x + s.w / 2, s.y + 62);
      break;
    }
    case 'plywood': {
      ctx.fillStyle = '#c9a36a'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = 'rgba(120,80,30,0.35)';
      if (s.w >= s.h) for (let y = s.y + 3; y < s.y + s.h - 1; y += 4) ctx.fillRect(s.x, y, s.w, 1);
      else for (let x = s.x + 3; x < s.x + s.w - 1; x += 4) ctx.fillRect(x, s.y, 1, s.h);
      ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 1.5; ctx.strokeRect(s.x + 0.75, s.y + 0.75, s.w - 1.5, s.h - 1.5);
      ctx.fillStyle = '#4a4a4a';
      for (const [nx, ny] of [[s.x + 2, s.y + 2], [s.x + s.w - 4, s.y + 2], [s.x + 2, s.y + s.h - 4], [s.x + s.w - 4, s.y + s.h - 4]]) ctx.fillRect(nx, ny, 2, 2);
      break;
    }
    default:
      ctx.fillStyle = '#777'; ctx.fillRect(s.x, s.y, s.w, s.h);
  }
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// верстат майстерні: стіл, лещата, інструменти; поруч — заготовки мангала й тарана
function drawShop(ctx, s, human) {
  const x = s.x, y = s.y;
  ctx.fillStyle = '#5b4630'; ctx.fillRect(x - 24, y - 22, 48, 5); ctx.fillRect(x - 21, y - 17, 4, 17); ctx.fillRect(x + 17, y - 17, 4, 17);
  ctx.fillStyle = '#3e3f41'; ctx.fillRect(x - 18, y - 29, 10, 7); ctx.fillRect(x - 15, y - 33, 4, 4);
  ctx.strokeStyle = '#8a8c8f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 2, y - 23); ctx.lineTo(x + 12, y - 30); ctx.moveTo(x + 8, y - 23); ctx.lineTo(x + 16, y - 26); ctx.stroke();
  if (human && Math.abs(human.x - x) < 70 && Math.abs(human.y - y) < 40) {
    ctx.fillStyle = '#ffd88a'; ctx.font = FONT(10, '700'); ctx.textAlign = 'center'; ctx.fillText('МАЙСТЕРНЯ', x, y - 40);
  }
}
// протитанковий рів: кілки на дні
function drawDitch(ctx, d, W) {
  const yb = d.g + DITCH_D;
  ctx.fillStyle = 'rgba(20,14,8,0.35)'; ctx.fillRect(d.a + 8, d.g + 10, d.b - d.a - 16, DITCH_D - 10);
  ctx.fillStyle = '#5a4630'; ctx.strokeStyle = '#2a1f14'; ctx.lineWidth = 1;
  for (let x = d.a + 16; x < d.b - 12; x += 15) {
    ctx.beginPath(); ctx.moveTo(x - 4, yb); ctx.lineTo(x + (hash(x) - 0.5) * 4, yb - 16 - hash(x + 1) * 8); ctx.lineTo(x + 4, yb); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
function drawKitIcon(ctx, kit, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = '#d9dadb'; ctx.lineWidth = 1.5; ctx.beginPath();
  if (kit === 'cage') { ctx.moveTo(x - 5, y + 3); ctx.lineTo(x - 3, y - 4); ctx.lineTo(x + 3, y - 4); ctx.lineTo(x + 5, y + 3); ctx.moveTo(x - 1, y - 4); ctx.lineTo(x - 1, y + 3); ctx.moveTo(x + 2, y - 4); ctx.lineTo(x + 2, y + 3); }
  else { ctx.moveTo(x + 3, y - 5); ctx.lineTo(x + 3, y + 5); ctx.moveTo(x - 4, y - 2); ctx.lineTo(x + 3, y - 2); ctx.moveTo(x - 4, y + 2); ctx.lineTo(x + 3, y + 2); }
  ctx.stroke();
}
function drawLadder(ctx, l) {
  ctx.strokeStyle = '#b08850'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(l.x - 9, l.top - 6); ctx.lineTo(l.x - 9, l.bottom); ctx.moveTo(l.x + 9, l.top - 6); ctx.lineTo(l.x + 9, l.bottom);
  for (let y = l.bottom - 10; y > l.top - 4; y -= 14) { ctx.moveTo(l.x - 9, y); ctx.lineTo(l.x + 9, y); }
  ctx.stroke();
}
const PICKUP_STYLE = { bomb: ['#8a2a1e', 'ФУГ'], bazooka: ['#4a5a2a', 'БЗК'], rifle: ['#3b4a2f', 'АК'], shotgun: ['#5a3d24', 'ДР'], smg: ['#3b4a2f', 'ПП'], sniper: ['#36402c', 'СН'], mg: ['#3b4a2f', 'КЛ'], reb: ['#5b3b8a', 'РЕБ'], medkit: ['#e8e8e8', '+'], fuel: ['#a8322d', 'ПАЛ'], armor: ['#4a5568', 'БР'], detector: ['#22625c', 'ДЕТ'], pack: ['#6b5a3a', 'РЮК'], shovel: ['#7a5a32', 'ЛОП'], grenade: ['#4d5a2a', 'ГРН'], molotov: ['#8a3a1a', 'МОЛ'], gasmask: ['#3f5552', 'ПРГ'], ammo: ['#6b5d2a', 'НАБ'] };
// маскувальна сітка: зелено-коричнева сітка з «листям»
function drawNet(ctx, x, y, w, h, seed, light) {
  ctx.save();
  ctx.globalAlpha = light ? 0.55 : 0.9;
  ctx.strokeStyle = '#4b5a2c'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i <= w; i += 7) { ctx.moveTo(x + i, y); ctx.lineTo(x + i - 6, y + h); }
  for (let i = 0; i <= w; i += 7) { ctx.moveTo(x + i, y); ctx.lineTo(x + i + 6, y + h); }
  ctx.stroke();
  const n = Math.max(6, (w * h) / 90);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#6b5a35' : i % 3 === 1 ? '#3f5225' : '#58693a';
    ctx.fillRect(x + hash(seed + i * 1.3) * w - 3, y + hash(seed + i * 2.7) * h - 2, 6, 4);
  }
  ctx.restore();
}
// дрон, якого видно лише детектором
function drawDetected(ctx, d, t) {
  ctx.save(); ctx.globalAlpha = 0.45; drawDrone(ctx, d, t); ctx.restore();
  const r = 15 + (t * 30) % 12;
  ctx.strokeStyle = '#5ad1c4'; ctx.lineWidth = 2; ctx.globalAlpha = 1 - ((t * 30) % 12) / 14;
  ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
}
// звідки чути дрон, якого не видно (приблизно)
function drawSoundDirs(ctx, h, t) {
  const e = humanEye(h);
  for (const d of G.drones) {
    if (d.landed || droneSeenBy(d, h)) continue;
    const dd = dist(d.x, d.y, e.x, e.y);
    if (dd > 900) continue;
    if (d.sndSeed == null) d.sndSeed = Math.random() * 10;
    const a = Math.atan2(d.y - e.y, d.x - e.x) + Math.sin(t * 0.8 + d.sndSeed) * 0.3; // неточно
    const k = 1 - dd / 900, r = 58;
    ctx.strokeStyle = 'rgba(255,110,110,' + (0.25 + 0.65 * k) + ')';
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 3 - i * 0.6;
      ctx.beginPath(); ctx.arc(e.x, e.y, r + i * 9, a - 0.3 + i * 0.05, a + 0.3 - i * 0.05); ctx.stroke();
    }
  }
}
function drawAirBonus(ctx, b, t) {
  if (b.life < 5 && (t * 6 | 0) % 2) return; // скоро зникне — блимає
  const A = AIR_BONUS[b.type], y = b.y + Math.sin(t * 2 + b.seed) * 5, r = 11 + Math.sin(t * 5 + b.seed) * 1.5;
  ctx.fillStyle = A.color; ctx.globalAlpha = 0.25;
  ctx.beginPath(); ctx.arc(b.x, y, r + 7, 0, 7); ctx.fill();
  ctx.globalAlpha = 1; ctx.strokeStyle = A.color; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(b.x, y, r, 0, 7); ctx.stroke();
  const as = { lock: ['lockcam', 15], armor: ['cage', 20], battery: ['battery', 15], ammo: ['crate', 14] }[b.type];
  if (as && ISP.parts[as[0]]) { ctx.save(); ctx.translate(b.x, y); ispCenter(ctx, as[0], as[1]); ctx.restore(); return; }
  ctx.fillStyle = A.color; ctx.font = FONT(9); ctx.textAlign = 'center';
  ctx.fillText(A.short, b.x, y + 3);
}
function drawMine(ctx, m, t) {
  if (ISP.parts.mine) {
    ctx.save(); ctx.translate(m.x, m.y + 1); ispCenter(ctx, 'mine', 15); ctx.restore();
    if (m.arm <= 0 && Math.sin(t * 5 + m.seed) > 0.85) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(m.x - 1, m.y - 9, 2, 2); }
    return;
  }
  ctx.fillStyle = '#3f4a25';
  ctx.beginPath(); ctx.ellipse(m.x, m.y - 2, 7, 3.2, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#2b3318'; ctx.fillRect(m.x - 2, m.y - 6, 4, 3);
  if (m.arm <= 0 && Math.sin(t * 5 + m.seed) > 0.85) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(m.x - 1, m.y - 7, 2, 2); }
}
// людина заповзає в нору / заходить у бліндаж (або вилазить назад)
function drawHideAnim(ctx, h, t) {
  const a = h.hideAnim, sp = a.sp;
  const k = clamp(a.t / a.dur, 0, 1), p = a.dir === 'in' ? k : 1 - k; // p: 0 — назовні, 1 — всередині
  const fake = Object.assign({}, h, { hidden: { type: 'pipe' }, dead: false, aiming: false, alT: 0 });
  if (sp.type === 'burrow') {
    const P = burrowPath(sp), d = burrowDir(sp);
    const pts = a.dir === 'in' ? [[a.fx, sp.y]].concat(P) : [[sp.x - d * 30, sp.y]].concat(P);
    // довжина ламаної й точка на ній
    const seg = []; let tot = 0;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); tot += l; }
    let s = p * tot, i = 0;
    while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; }
    const q = seg[i] ? clamp(s / seg[i], 0, 1) : 1, A = pts[i], B = pts[i + 1];
    const x = lerp(A[0], B[0], q), y = lerp(A[1], B[1], q), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
    const trav = a.dir === 'in' ? ang : ang + Math.PI, fwd = Math.cos(trav) >= 0 ? 1 : -1; // головою вперед
    ctx.save();
    ctx.translate(x, y + 8); ctx.rotate(fwd > 0 ? trav : trav - Math.PI); ctx.scale(fwd, 1);
    fake.x = 0; fake.y = 0; fake.facing = 1; fake.stance = 'prone'; fake.vx = 60; fake.anim = t * 6;
    drawHuman(ctx, fake, t, 1);
    ctx.restore();
  } else {
    const from = a.dir === 'in' ? a.fx : sp.x + (a.facing || 1) * 26;
    fake.hidden = null; fake.stance = 'crouch'; fake.vx = 90; fake.anim = t * 9;
    fake.x = lerp(from, sp.x, Math.min(1, p * 1.5)); fake.y = sp.y;
    fake.facing = (Math.sign(sp.x - from) || 1) * (a.dir === 'in' ? 1 : -1);
    drawHuman(ctx, fake, t, 1 - Math.max(0, (p - 0.45) / 0.55));
  }
}
// де сидить схована людина — бачать лише люди (не дрон)
function drawHiddenMark(ctx, h, t) {
  const sp = h.hidden;
  if (sp.type === 'pipe') { drawHuman(ctx, h, t, 0.9); if (h.digT > 0) drawShovel(ctx, h, t); return; }
  if (sp.type === 'burrow') {
    const P = burrowPath(sp), d = burrowDir(sp);
    const fake = Object.assign({}, h, { hidden: { type: 'pipe' }, dead: false, aiming: false, alT: 0, vx: 0, stance: 'prone', facing: -d, anim: 0, x: P[2][0], y: sp.y + BUR.floor - 1 });
    drawHuman(ctx, fake, t, 0.95);
    ctx.fillStyle = h.player.color; ctx.font = FONT(10); ctx.textAlign = 'center';
    ctx.fillText(h.player.name, sp.x, sp.y - 10);
    return;
  }
  const y = sp.y - 16;
  ctx.fillStyle = h.player.color; ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.arc(sp.x, y, 7, Math.PI, 0); ctx.fill();
  const blink = Math.sin(t * 1.7 + sp.x) > 0.96;
  if (!blink) { ctx.fillStyle = '#fff'; ctx.fillRect(sp.x - 4, y + 1, 2.5, 2.5); ctx.fillRect(sp.x + 1.5, y + 1, 2.5, 2.5); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = h.player.color; ctx.font = FONT(10); ctx.textAlign = 'center';
  ctx.fillText(h.player.name, sp.x, y - 12);
}
// визирає з нори: голова й ствол над отвором
function drawPeek(ctx, h, label) {
  const sp = h.hidden, bunker = sp.type === 'bunker', x = sp.x, y = sp.y - (bunker ? 16 : 7);
  if (sp.type === 'burrow') { drawBurrowPeek(ctx, h, label); return; }
  if (h.weapon) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(aimWorld(h));
    ctx.fillStyle = '#222'; ctx.fillRect(2, -1.5, h.weapon.type === 'shotgun' ? 20 : 24, 3.5);
    ctx.restore();
  }
  ctx.fillStyle = '#d9b48f'; ctx.beginPath(); ctx.arc(x - h.facing * 2, y - 3, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a5a32'; ctx.beginPath(); ctx.arc(x - h.facing * 2, y - 4, 7, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (bunker) { ctx.fillStyle = '#6e5233'; ctx.fillRect(sp.x - 20, sp.y - 30, 40, 6); } // перекриття над бійницею
  else { ctx.fillStyle = '#140f0a'; ctx.beginPath(); ctx.ellipse(x, sp.y - 1, 16, 5, 0, 0, Math.PI); ctx.fill(); }
  if (label) { ctx.fillStyle = h.player.color; ctx.font = FONT(10); ctx.textAlign = 'center'; ctx.fillText(h.player.name, x, y - 16); }
}
// у норі (лежачий хід) цілиться лежачи на похилому вході: голова й зброя біля отвору, тіло — углиб, над землю не вилазить
function drawBurrowPeek(ctx, h, label) {
  const sp = h.hidden, d = burrowDir(sp);
  const mx = sp.x - d * 6, my = sp.y - 2, bx = sp.x + d * BUR.slope, by = sp.y + BUR.floor - 8;
  const L = Math.hypot(bx - mx, by - my), ux = (bx - mx) / L, uy = (by - my) / L; // углиб
  const px = mx + ux * 22, py = my + uy * 22;
  const trav = Math.atan2(-uy, -ux), fwd = Math.cos(trav) >= 0 ? 1 : -1, rot = fwd > 0 ? trav : trav - Math.PI; // обличчям назовні
  const aw = aimWorld(h), lx = Math.cos(aw - rot) * fwd, ly = Math.sin(aw - rot);
  const fake = Object.assign({}, h, { player: Object.assign({}, h.player, { name: '' }), hidden: null, dead: false, alT: 0, x: 0, y: 0, facing: 1, stance: 'prone', vx: 0, aiming: !!h.weapon, aimA: Math.atan2(ly, lx) });
  ctx.save(); ctx.translate(px, py + 8); ctx.rotate(rot); ctx.scale(fwd, 1);
  drawHuman(ctx, fake, 0, 1);
  ctx.restore();
  if (label) { ctx.fillStyle = h.player.color; ctx.font = FONT(10); ctx.textAlign = 'center'; ctx.fillText(h.player.name, mx, my - 14); }
}
// предмет побуту; (x, y) — середина низу
function drawProp(ctx, type, x, y, rot, label) {
  ctx.save(); ctx.translate(x, y); if (rot) { ctx.translate(0, -6); ctx.rotate(rot); ctx.translate(0, 6); }
  switch (type) {
    case 'jar':
      ctx.fillStyle = 'rgba(190,220,190,0.75)'; roundRect(ctx, -4.5, -12, 9, 12, 2); ctx.fill();
      ctx.fillStyle = '#4e7d2c'; ctx.fillRect(-3, -9, 2, 7); ctx.fillRect(0, -10, 2.5, 8); ctx.fillStyle = '#6a9a3a'; ctx.fillRect(-1, -6, 2, 5);
      ctx.fillStyle = '#c9a227'; ctx.fillRect(-4.5, -14, 9, 2.5);
      break;
    case 'chair':
      ctx.strokeStyle = '#7a4f2a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-7, -11); ctx.lineTo(7, -11); ctx.lineTo(7, 0); ctx.moveTo(7, -11); ctx.lineTo(7, -24); ctx.stroke();
      ctx.fillStyle = '#93623a'; ctx.fillRect(-8, -13, 16, 3); ctx.fillRect(5, -24, 4, 9);
      break;
    case 'stool':
      ctx.strokeStyle = '#7a4f2a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-3, -12); ctx.moveTo(5, 0); ctx.lineTo(3, -12); ctx.stroke();
      ctx.fillStyle = '#a06c40'; ctx.fillRect(-7, -14, 14, 3);
      break;
    case 'pot':
      ctx.fillStyle = '#8f969c'; roundRect(ctx, -7, -10, 14, 10, 2); ctx.fill();
      ctx.fillStyle = '#6c7378'; ctx.fillRect(-9, -9, 3, 2); ctx.fillRect(6, -9, 3, 2); ctx.fillRect(-7.5, -11, 15, 2);
      break;
    case 'brick':
      ctx.fillStyle = '#a24f34'; ctx.fillRect(-6, -6, 12, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-6, -1.5, 12, 1.5);
      break;
    case 'tv':
      ctx.fillStyle = '#3b3530'; roundRect(ctx, -9, -15, 18, 14, 2); ctx.fill();
      ctx.fillStyle = '#6f8a8c'; roundRect(ctx, -7, -13, 11, 10, 2); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillRect(-6, -1, 3, 1); ctx.fillRect(3, -1, 3, 1); ctx.fillStyle = '#b9a07a'; ctx.fillRect(5, -12, 2, 2);
      break;
    case 'iron':
      ctx.fillStyle = '#5a6f8a'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(3, -6); ctx.lineTo(-4, -6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(-2, -9); ctx.lineTo(3, -9); ctx.lineTo(3, -6); ctx.stroke();
      break;
  }
  ctx.restore();
  if (label) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = FONT(9); ctx.textAlign = 'center'; ctx.fillText(PROP_TYPES[type].name, x, y - 28); }
}
function drawThrow(ctx, th, t) {
  if (th.kind === 'molotov') {
    ctx.save(); ctx.translate(th.x, th.y); ctx.rotate(th.rot);
    ctx.fillStyle = 'rgba(120,160,90,0.9)'; roundRect(ctx, -3, -4, 6, 9, 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,120,40,0.85)'; ctx.fillRect(-2.5, 0, 5, 4.5);
    ctx.fillStyle = '#556b3a'; ctx.fillRect(-1.3, -8, 2.6, 4.5);
    ctx.fillStyle = '#e6dcc0'; ctx.fillRect(-1, -10, 2, 2.5);
    ctx.restore();
    const fl = 3 + Math.sin(t * 40 + th.x) * 1.2;
    ctx.fillStyle = 'rgba(255,170,60,0.9)'; ctx.beginPath(); ctx.arc(th.x - Math.sin(th.rot) * 10, th.y - Math.cos(th.rot) * 10, fl, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,170,0.9)'; ctx.beginPath(); ctx.arc(th.x - Math.sin(th.rot) * 10, th.y - Math.cos(th.rot) * 10, fl * 0.45, 0, 7); ctx.fill();
    return;
  }
  if (th.kind === 'prop') { ctx.save(); ctx.translate(th.x, th.y); ctx.rotate(th.rot); drawProp(ctx, th.type, 0, 6, 0); ctx.restore(); return; }
  ctx.save(); ctx.translate(th.x, th.y); ctx.rotate(th.rot);
  if (ispCenter(ctx, 'grenade')) ctx.restore(); else {
  ctx.fillStyle = '#3d4a22'; ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 4.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#999'; ctx.fillRect(-1, -6.5, 2, 2.5);
  ctx.restore(); }
  if (th.fuse < 0.8 && (t * 12 | 0) % 2) { ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(th.x, th.y - 9, 2, 0, 7); ctx.fill(); }
}
// станковий кулемет на тринозі біля вікна чи виходу
function drawMount(ctx, m) {
  const px = m.x, py = m.y - (m.gy || 38), a = m.user ? aimWorld(m.user) : m.dir > 0 ? 0.05 : Math.PI - 0.05;
  ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, py + 4); ctx.lineTo(px - 9, m.y); ctx.moveTo(px, py + 4); ctx.lineTo(px + 9, m.y); ctx.moveTo(px, py + 4); ctx.lineTo(px + m.dir * 3, m.y); ctx.stroke();
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  if (Math.cos(a) < 0) ctx.scale(1, -1); // ліворуч — не догори дриґом
  ctx.translate(-16, 0);
  if (!ispAlong(ctx, 'pkm', 44)) {
    ctx.translate(16, 0);
    ctx.fillStyle = '#5a3d24'; ctx.fillRect(-14, -2, 12, 5);
    ctx.fillStyle = '#1e1e1e'; ctx.fillRect(-3, -2, 30, 3.5); ctx.fillRect(4, -6, 9, 3);
  }
  ctx.restore();
  ctx.fillStyle = '#3a3a3a'; ctx.beginPath(); ctx.arc(px, py + 2, 2.5, 0, 7); ctx.fill();
}
// схема місцевості для вибору точки злету
function drawLaunchMap(ctx, vw, vh, dp, c, t) {
  const W = G.W, mx = 24, mw = vw - 48, mh = 70, my = vh - mh - 22;
  panel(ctx, mx - 10, my - 22, mw + 20, mh + 30);
  ctx.textAlign = 'left'; ctx.font = FONT(12, '600'); ctx.fillStyle = '#f2c94c';
  ctx.fillText('СХЕМА МІСЦЕВОСТІ — точка злету', mx, my - 7);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ccc'; ctx.font = FONT(11);
  ctx.fillText('[' + c.label('interact') + '] наступна  [' + c.label('aim') + '] попередня', mx + mw, my - 7);
  const sx = (x) => mx + (x / W.width) * mw, base = my + mh - 16, sy = (y) => base - (BASE_G - y) * 0.11;
  // рельєф
  ctx.fillStyle = '#5b5a40'; ctx.beginPath(); ctx.moveTo(mx, my + mh);
  for (let i = 0; i <= 160; i++) { const x = (W.width * i) / 160; ctx.lineTo(sx(x), sy(gAt(W, x))); }
  ctx.lineTo(mx + mw, my + mh); ctx.closePath(); ctx.fill();
  for (const cv of W.covers) {
    if (cv.type === 'trees') { ctx.fillStyle = '#3f6a32'; ctx.fillRect(sx(cv.x), sy(gAt(W, cv.x)) - 7, Math.max(2, sx(cv.x + cv.w) - sx(cv.x)), 6); }
    else if (cv.type === 'trench') { ctx.fillStyle = '#2a2418'; ctx.fillRect(sx(cv.x), sy(cv.y) + 1, Math.max(2, sx(cv.x + cv.w) - sx(cv.x)), 3); }
  }
  for (const b of W.backs) { if (b.ruined) continue; ctx.fillStyle = '#8c7d6c'; ctx.fillRect(sx(b.x), sy(b.y), Math.max(2, sx(b.x + b.w) - sx(b.x)), sy(b.y + b.h) - sy(b.y)); }
  ctx.textAlign = 'center'; ctx.font = FONT(9);
  if (G.mode === 'team') {
    // прапори об'єктів у кольорах команд
    for (const o of G.objs) {
      const fx = sx(o.x), fy = sy(o.kind === 'bld' || (o.kind === 'base' && o.ref) ? o.ref.y : gAt(W, o.x)) - 2;
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 12); ctx.stroke();
      ctx.fillStyle = o.owner >= 0 ? TEAMS[o.owner].col : '#888'; ctx.fillRect(fx, fy - 12, 7, 5);
      if (o.kind === 'base') { ctx.fillStyle = TEAMS[o.team].col; ctx.fillText('БАЗА ' + TEAMS[o.team].short, fx, fy + 12); }
    }
    for (const u of G.ugvs) { ctx.fillStyle = TEAMS[u.team].col; ctx.fillRect(sx(u.x) - 3, sy(u.y) - 6, 6, 5); }
  } else {
    ctx.fillStyle = '#9d9d96'; const shx = sx(W.shelter.x + 36);
    ctx.fillRect(shx, sy(W.shelter.y) - 12, Math.max(4, sx(W.shelter.x + 356) - shx), 12);
    ctx.fillStyle = '#9f9'; ctx.fillText('УКРИТТЯ', shx + 8, sy(W.shelter.y) - 16);
    ctx.fillStyle = '#ddd'; ctx.fillText('СТАРТ ЛЮДЕЙ', sx(W.start.x) + 34, sy(gAt(W, W.start.x)) + 13);
  }
  // точки злету
  padsOf(dp).forEach((p, i) => {
    const x = sx(p.x), y = sy(p.y) - 10, ok = padOk(dp, i), sel = p === curPad(dp);
    if (sel) { ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 10 + Math.sin(t * 5) * 1.5, 0, 7); ctx.stroke(); }
    ctx.fillStyle = !ok ? '#555' : sel ? '#f2c94c' : '#56ccf2';
    ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = FONT(10); ctx.fillText(String(i + 1), x, y + 3.5);
    if (!ok) { ctx.fillStyle = '#ff7a7a'; ctx.font = FONT(9); ctx.fillText('люди поруч', Math.max(x, mx + 22), y - 13); }
    else if (sel) { ctx.fillStyle = '#f2c94c'; ctx.font = FONT(9); ctx.fillText('злет тут', Math.max(x, mx + 18), y - 13); }
  });
  ctx.textAlign = 'left';
}
// купа руїн на місці зруйнованої будівлі
function drawRuinPile(ctx, b) {
  const g = b.y + b.h;
  ctx.fillStyle = '#6d5a4a';
  ctx.beginPath(); ctx.moveTo(b.x - 10, g + 2);
  for (let i = 0; i <= 12; i++) ctx.lineTo(b.x - 10 + ((b.w + 20) * i) / 12, g - 6 - Math.sin((i / 12) * Math.PI) * 26 - hash(b.x + i * 7) * 12);
  ctx.lineTo(b.x + b.w + 10, g + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a6b56';
  for (let i = 0; i < 9; i++) ctx.fillRect(b.x + hash(b.x + i * 3) * b.w, g - 8 - hash(b.x - i) * 22, 10 + hash(i + b.x) * 14, 6);
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const x = b.x + 30 + i * (b.w - 60) / 2; ctx.beginPath(); ctx.moveTo(x, g - 4); ctx.lineTo(x + 18 - hash(x) * 36, g - 40 - hash(x + 1) * 20); ctx.stroke(); }
}
// НРК з підвозом: гусениці, корпус, ящики, антена
function drawUgv(ctx, u, t) {
  const col = TEAMS[u.team].col;
  ctx.save(); ctx.translate(u.x, u.y); ctx.rotate(u.ang); ctx.scale(u.dir, 1);
  ctx.fillStyle = '#26281f'; roundRect(ctx, -24, -9, 48, 9, 4); ctx.fill();
  ctx.fillStyle = '#4a4d40';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-18 + i * 9, -4.5, 3.2, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#4b5320'; ctx.fillRect(-20, -19, 40, 10);
  ctx.fillStyle = col; ctx.fillRect(-20, -12, 40, 3);
  ctx.fillStyle = '#7a5a32'; ctx.fillRect(-16, -27, 12, 8); ctx.fillRect(-2, -26, 11, 7);
  ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(14, -19); ctx.lineTo(16, -34); ctx.stroke();
  ctx.fillStyle = Math.sin(t * 5) > 0 ? col : '#333'; ctx.beginPath(); ctx.arc(16, -35, 2, 0, 7); ctx.fill();
  ctx.restore();
  ctx.fillStyle = col; ctx.font = FONT(10); ctx.textAlign = 'center'; ctx.fillText('НРК ' + TEAMS[u.team].short, u.x, u.y - 42);
  if (u.hp < UGV_HP) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(u.x - 16, u.y - 52, 32, 4); ctx.fillStyle = '#6fcf97'; ctx.fillRect(u.x - 16, u.y - 52, 32 * Math.max(0, u.hp) / UGV_HP, 4); }
}
// напрямок риття біля вибою: пунктирна стрілка й кут у градусах
function drawDigAngle(ctx, h) {
  let a = h.digA || 0; const vert = Math.abs(a) > DIG_MAX + 0.01, f = h.facing, x0 = h.x + f * (vert ? 6 : 12), y0 = h.y - (vert ? (a > 0 ? 2 : 30) : 10), L = vert ? 40 : 46;
  if (vert) a = a > 0 ? Math.PI / 2 : -Math.PI / 2;
  const dx = vert ? 0 : Math.cos(a) * f, dy = Math.sin(a);
  ctx.save(); ctx.strokeStyle = 'rgba(255,214,120,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * L, y0 + dy * L); ctx.stroke(); ctx.setLineDash([]);
  const ex = x0 + dx * L, ey = y0 + dy * L, ang = Math.atan2(dy, dx);
  ctx.fillStyle = 'rgba(255,214,120,0.95)'; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - Math.cos(ang - 0.4) * 9, ey - Math.sin(ang - 0.4) * 9); ctx.lineTo(ex - Math.cos(ang + 0.4) * 9, ey - Math.sin(ang + 0.4) * 9); ctx.closePath(); ctx.fill();
  const deg = Math.round(-a * 180 / Math.PI);
  ctx.font = FONT(10); ctx.textAlign = 'center'; ctx.fillText(vert ? (a > 0 ? 'лаз униз' : 'лаз угору') : (deg > 0 ? '+' : '') + deg + '°', ex + f * 14, ey - 6);
  ctx.restore();
}
// лопата за спиною: держак над плечем, полотно біля пояса
function drawShovelBack(ctx, h) {
  const crouch = h.stance === 'crouch', y = h.y - (crouch ? 20 : 30);
  ctx.save(); ctx.translate(h.x - h.facing * 7, y); ctx.scale(h.facing, 1); ctx.rotate(-1.95);
  ctx.translate(-14, 0);
  if (!ispAlong(ctx, 'shovelS', 30)) {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, 0); ctx.stroke();
    ctx.fillStyle = '#7d8388'; ctx.beginPath(); ctx.moveTo(20, -4); ctx.lineTo(28, -2.5); ctx.lineTo(28, 2.5); ctx.lineTo(20, 4); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// лопата в руках, коли людина копає
function drawShovel(ctx, h, t) {
  const a = 0.9 + Math.sin(t * 12) * 0.45;
  ctx.save(); ctx.translate(h.x + h.facing * 6, h.y - 22); ctx.scale(h.facing, 1); ctx.rotate(a);
  ctx.translate(-6, 0); if (ispAlong(ctx, 'shovelS', 34)) { ctx.restore(); return; } ctx.translate(6, 0);
  ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(18, 0); ctx.stroke();
  ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.moveTo(18, -5); ctx.lineTo(28, -3); ctx.lineTo(28, 3); ctx.lineTo(18, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// бокс для обладнання техніки: смугаста розмітка на підлозі першого поверху
function drawGarage(ctx, s) {
  const b = s.b, y = b.y + b.h, x0 = b.x + 16, x1 = b.x + b.w - 16;
  ctx.save();
  for (let x = x0; x < x1; x += 12) { ctx.fillStyle = ((x - x0) / 12) % 2 < 1 ? '#d9b23a' : '#222'; ctx.fillRect(x, y - 3, Math.min(12, x1 - x), 3); }
  ctx.fillStyle = 'rgba(217,178,58,0.85)'; ctx.fillRect(x0, y - 60, 2, 57); ctx.fillRect(x1 - 2, y - 60, 2, 57);
  ctx.font = FONT(10); ctx.textAlign = 'center'; ctx.fillStyle = '#d9b23a'; ctx.fillText('БОКС', (x0 + x1) / 2, y - 72);
  ctx.restore();
}
function drawPickup(ctx, pk, t, human) {
  if (pk.life != null && pk.life < 8 && (t * 5 | 0) % 2) return; // скоро зникне — блимає
  const [col, txt] = PICKUP_STYLE[pk.type];
  const y = pk.y - 14 + Math.sin(t * 3 + pk.x) * 2;
  ctx.fillStyle = 'rgba(255,240,150,0.25)'; ctx.beginPath(); ctx.arc(pk.x, y, 18, 0, 7); ctx.fill();
  const icon = { rifle: ['rifle', 30], shotgun: ['shotgun', 30], grenade: ['grenade', 9], smg: ['rifle', 23], sniper: ['rifle', 38], mg: ['pkm', 34] }[pk.type];
  const PK_SPR = { medkit: 15, reb: 22, fuel: 13, armor: 15, detector: 12, pack: 16, gasmask: 15, ammo: 15 };
  if (!icon && PK_SPR[pk.type] && ISP.parts[pk.type]) {
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(30,30,24,0.45)'; ctx.beginPath(); ctx.ellipse(pk.x, y + 7, 13, 3.5, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(pk.x, y); ispCenter(ctx, pk.type, PK_SPR[pk.type]); ctx.restore();
    if (human && Math.abs(human.x - pk.x) < 80) { ctx.fillStyle = '#fff'; ctx.font = FONT(11, '600'); ctx.fillText(PICKUP_NAMES[pk.type], pk.x, y - 14); }
    return;
  }
  if (icon && ISP.parts[icon[0]]) {
    // знахідка зі спрайтом: сам предмет на світлій підкладці
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(30,30,24,0.55)'; roundRect(ctx, pk.x - 18, y - 9, 36, 18, 5); ctx.fill();
    ctx.save(); ctx.translate(pk.x, y);
    if (icon[0] === 'grenade') { ispCenter(ctx, 'grenade', 8); ctx.translate(-1, 0); ctx.rotate(0.3); ispCenter(ctx, 'grenade', 8); }
    else { ctx.translate(-15, -1); ispAlong(ctx, icon[0], 30); }
    ctx.restore();
  } else {
  ctx.fillStyle = col; roundRect(ctx, pk.x - 14, y - 9, 28, 18, 4); ctx.fill();
  ctx.fillStyle = pk.type === 'medkit' ? '#d22' : '#fff'; ctx.font = FONT(pk.type === 'medkit' ? 16 : 10); ctx.textAlign = 'center';
  ctx.fillText(txt, pk.x, y + (pk.type === 'medkit' ? 6 : 4));
  }
  if (human && Math.abs(human.x - pk.x) < 80) {
    ctx.fillStyle = '#fff'; ctx.font = FONT(11, '600');
    ctx.fillText(PICKUP_NAMES[pk.type], pk.x, y - 14);
  }
}

// ---------- Техніка ----------
function vehFrame(ctx, v) {
  const T = VEH[v.type];
  ctx.translate(v.x, v.y + (v.susp || 0) * 0.5); ctx.rotate(v.ang); ctx.scale(v.dir, 1);
  if (v.air) { ctx.translate(0, -T.h / 2); ctx.rotate(v.tilt || 0); ctx.translate(0, T.h / 2); }
  else if (v.tilt) { const px = v.tilt < 0 ? -T.len / 2 + 11 : T.len / 2 - 11; ctx.translate(px, 0); ctx.rotate(v.tilt); ctx.translate(-px, 0); }
}
// мангал — металева сітка над технікою; таран — сталева балка спереду
function drawVehKit(ctx, v, L, H) {
  if (v.ram) {
    ctx.fillStyle = '#3a3b3d'; ctx.strokeStyle = '#1c1c1d'; ctx.lineWidth = 1.2;
    ctx.fillRect(L / 2 - 2, -H * 0.55, 8, H * 0.45); ctx.strokeRect(L / 2 - 2, -H * 0.55, 8, H * 0.45);
    ctx.fillRect(L / 2 - 8, -H * 0.42, 8, 4); ctx.fillRect(L / 2 - 8, -H * 0.22, 8, 4);
    ctx.fillStyle = '#8a8c8f'; for (const y of [-H * 0.48, -H * 0.3, -H * 0.15]) { ctx.beginPath(); ctx.arc(L / 2 + 2, y, 1.2, 0, 7); ctx.fill(); }
  }
  if (v.cageHp > 0) {
    const top = -H - 14 + (v.type === 'moto' || v.type === 'quad' ? 6 : 0), x0 = -L / 2 + 2, x1 = L / 2 - 2;
    ctx.strokeStyle = v.cageHp > 1 ? '#4a4c4e' : '#6b5a4a'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x0, -H * 0.4); ctx.lineTo(x0 + 6, top); ctx.lineTo(x1 - 6, top); ctx.lineTo(x1, -H * 0.4);
    for (let x = x0 + 6; x <= x1 - 6; x += 9) { ctx.moveTo(x, top); ctx.lineTo(x + 5, top - 7); }
    ctx.moveTo(x0 + 11, top - 7); ctx.lineTo(x1 - 1, top - 7);
    for (let x = x0 + 8; x < x1 - 4; x += 12) { ctx.moveTo(x, top); ctx.lineTo(x, -H * 0.4); }
    ctx.stroke();
  }
}
function drawVehicle(ctx, v, t) {
  const T = VEH[v.type];
  ctx.save();
  vehFrame(ctx, v);
  const L = T.len, H = T.h;
  if (ispRect(ctx, (v.dead ? 'vd_' : 'v_') + v.type, -L / 2 - 4, 1, L + 8, 1)) {
    if (!v.dead) drawVehKit(ctx, v, L, H);
    if (v.hasMG && !v.dead) {
      // кулемет на турелі; повертається за прицілом кулеметника
      const gp = T.gun || [-L * 0.15, -H - 15], g = v.gunner;
      const la = g ? (v.dir > 0 ? aimWorld(g) - v.ang : Math.PI - aimWorld(g) + v.ang) : 0;
      ctx.fillStyle = '#222'; ctx.fillRect(gp[0] - 2.5, gp[1] + 2, 5, -gp[1] - H * 0.55);
      ctx.save(); ctx.translate(gp[0], gp[1]); ctx.rotate(la); if (Math.cos(la) < 0) ctx.scale(1, -1); ctx.translate(-8, 0); ispAlong(ctx, 'pkm', 38); ctx.restore();
    }
    ctx.restore();
    if (v.dead && v.burn > 0 && Math.random() < 0.6) { ctx.fillStyle = 'rgba(255,' + (100 + Math.random() * 100 | 0) + ',30,0.8)'; ctx.beginPath(); ctx.arc(v.x + rand(-15, 15), v.y - T.h + rand(-6, 6), rand(4, 9), 0, 7); ctx.fill(); }
    return;
  }
  const body = v.dead ? '#2b2522' : { moto: '#8a2a2a', quad: '#3d6b3a', buggy: '#b07a2a', car: '#55606b' }[v.type];
  const wheel = (x, r) => { ctx.fillStyle = '#151515'; ctx.beginPath(); ctx.arc(x, -r, r, 0, 7); ctx.fill(); ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(x, -r, r * 0.4, 0, 7); ctx.fill(); };
  ctx.fillStyle = body;
  if (v.type === 'moto') {
    wheel(-L / 2 + 11, 11); wheel(L / 2 - 11, 11);
    ctx.fillRect(-L / 2 + 10, -24, L - 22, 9);
    ctx.fillRect(L / 2 - 16, -32, 4, 14);
    ctx.fillStyle = '#222'; ctx.fillRect(-12, -28, 20, 5);
  } else if (v.type === 'quad') {
    ctx.fillRect(-L / 2 + 4, -26, L - 8, 12);
    ctx.fillStyle = '#222'; ctx.fillRect(-10, -31, 20, 6);
    wheel(-L / 2 + 13, 12); wheel(L / 2 - 13, 12);
  } else if (v.type === 'buggy') {
    ctx.fillRect(-L / 2, -22, L, 10);
    ctx.strokeStyle = v.dead ? '#222' : '#333'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-L / 2 + 10, -20); ctx.lineTo(-10, -H); ctx.lineTo(18, -H); ctx.lineTo(L / 2 - 6, -20); ctx.stroke();
    wheel(-L / 2 + 14, 13); wheel(L / 2 - 14, 13);
  } else {
    roundRect(ctx, -L / 2, -H + 16, L, H - 26, 5); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-L / 2 + 14, -H + 17); ctx.lineTo(-L / 2 + 26, -H); ctx.lineTo(L / 2 - 30, -H); ctx.lineTo(L / 2 - 14, -H + 17); ctx.fill();
    if (!v.dead) { ctx.fillStyle = '#9fc3d6'; ctx.fillRect(L / 2 - 36, -H + 3, 16, 12); ctx.fillRect(-L / 2 + 28, -H + 3, 26, 12); }
    wheel(-L / 2 + 18, 12); wheel(L / 2 - 18, 12);
  }
  if (v.hasMG && !v.dead) {
    ctx.fillStyle = '#222';
    ctx.fillRect(-L * 0.15 - 3, -H - 14, 6, 14);
    ctx.save(); ctx.translate(-L * 0.15 - 8, -H - 15);
    if (!ispAlong(ctx, 'pkm', 38)) ctx.fillRect(8, -1, 30, 4);
    ctx.restore();
  }
  ctx.restore();
  if (v.dead && v.burn > 0 && Math.random() < 0.6) {
    ctx.fillStyle = 'rgba(255,' + (100 + Math.random() * 100 | 0) + ',30,0.8)';
    ctx.beginPath(); ctx.arc(v.x + rand(-15, 15), v.y - T.h + rand(-6, 6), rand(4, 9), 0, 7); ctx.fill();
  }
}
// людина й вершник — у src/human.js

// ---------- Дрон ----------
function drawDrone(ctx, d, t) {
  if (d.speedT > 0 && !d.landed) { ctx.strokeStyle = 'rgba(242,201,76,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.vx * 0.06, d.y - d.vy * 0.06); ctx.stroke(); }
  ctx.save();
  ctx.translate(d.x, d.y); ctx.rotate(d.tilt);
  if (d.hp > 1 && !ISP.parts.cage) { ctx.strokeStyle = '#9fb4d0'; ctx.lineWidth = 2; roundRect(ctx, -9, -7, 18, 14, 3); ctx.stroke(); }
  if (d.lockOn) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.stroke(); }
  // спрайт із Gemini: у польоті — розмиті лопаті, на землі — зупинені; броня — клітка; без заряду — голий
  if (Math.abs(d.vx) > 25) d.face = Math.sign(d.vx);
  const sn = d.landed ? 'land' : d.hp > 1 ? 'cage' : d.payload ? 'fly' : 'bare';
  if (ISP.parts[sn]) {
    ctx.save(); ctx.translate(0, -1);
    if (!d.landed) ctx.globalAlpha = 0.92 + 0.08 * Math.sin(d.spin * 3);
    ispCenter(ctx, sn, 40, d.face || 1);
    ctx.restore();
    ctx.fillStyle = d.player.color; ctx.fillRect(-5, -6.5, 10, 2); // смужка кольору гравця
    ctx.fillStyle = Math.sin(t * 14) > 0 ? '#f22' : '#600';
    ctx.beginPath(); ctx.arc(4.8 * (d.face || 1), -0.2, 0.9, 0, 7); ctx.fill();
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#222';
  ctx.fillRect(-14, -2, 28, 4);
  ctx.fillStyle = '#333'; roundRect(ctx, -6, -5, 12, 9, 2); ctx.fill();
  ctx.fillStyle = d.player.color; ctx.fillRect(-6, -5, 12, 3);
  ctx.fillStyle = '#6a5a3a'; ctx.fillRect(-4, 4, 8, 6); // заряд
  if (d.landed) {
    ctx.fillStyle = '#555';
    for (const px of [-13, 13]) ctx.fillRect(px - 8, -5, 16, 1.6);
  } else {
    const blur = 0.35 + 0.25 * Math.sin(d.spin);
    ctx.fillStyle = 'rgba(200,200,200,' + blur + ')';
    for (const px of [-13, 13]) { ctx.beginPath(); ctx.ellipse(px, -4, 9, 2.2, 0, 0, 7); ctx.fill(); }
  }
  ctx.fillStyle = Math.sin(t * 14) > 0 ? '#f22' : '#400';
  ctx.beginPath(); ctx.arc(5, 0, 1.6, 0, 7); ctx.fill();
  ctx.restore();
}

// вибух на землі — ті самі кадри відео, що й у заставці (стовп ґрунту, хмара), з плавним змішуванням кадрів
const GBOOM = { c: null };
function drawGameBoom(ctx, p) {
  const BS = typeof MENU_SHEETS !== 'undefined' ? MENU_SHEETS.boom : null;
  if (!BS || !BS.frames) return;
  const u = 1 - p.life / p.max, n = BS.frames.length, ph = Math.min(n - 1.001, Math.pow(Math.max(0, u), BS.pow || 0.77) * (n - 1)), i0 = Math.floor(ph), q = ph - i0;
  const hh = (110 * p.size) / (BS.vid || 1), k2 = hh / BS.fh, f0 = BS.frames[i0], f1 = BS.frames[i0 + 1] || f0;
  const RS = 2, dw = Math.max(1, Math.ceil(f0.width * k2)), dh = Math.max(1, Math.ceil(hh));
  if (!GBOOM.c) GBOOM.c = document.createElement('canvas');
  const oc = GBOOM.c; if (oc.width < dw * RS || oc.height < dh * RS) { oc.width = Math.max(oc.width, dw * RS); oc.height = Math.max(oc.height, dh * RS); }
  const ox = oc.getContext('2d'); ox.setTransform(1, 0, 0, 1, 0, 0); ox.globalCompositeOperation = 'source-over'; ox.globalAlpha = 1; ox.clearRect(0, 0, dw * RS + 2, dh * RS + 2);
  ox.imageSmoothingQuality = 'high'; ox.globalCompositeOperation = 'lighter';
  ox.globalAlpha = 1 - q; ox.drawImage(f0, 0, 0, dw * RS, dh * RS);
  if (q > 0.002) { ox.globalAlpha = q; ox.drawImage(f1, 0, 0, dw * RS, dh * RS); }
  const v = Math.min(1, (1 - u) / 0.4), fade = v * v * (3 - 2 * v); // хмара тане плавно
  ctx.save(); ctx.globalAlpha *= fade; ctx.translate(p.x, p.y + 12 * p.size); if (p.flip) ctx.scale(-1, 1);
  ctx.drawImage(oc, 0, 0, dw * RS, dh * RS, -f0.ax * k2, -hh, dw, dh);
  ctx.restore();
}
function drawParticles(ctx, x0, x1) {
  for (const p of G.parts) {
    if (p.x < x0 || p.x > x1) continue;
    const k = p.life / p.max;
    switch (p.type) {
      case 'fire': ctx.fillStyle = 'rgba(255,' + (120 + 120 * k | 0) + ',40,' + k + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + k), 0, 7); ctx.fill(); break;
      case 'smoke': if (SMK.light.length) { drawSmokeParticle(ctx, p, k); break; } ctx.fillStyle = p.light ? 'rgba(205,205,200,' + 0.6 * k + ')' : 'rgba(70,70,70,' + 0.45 * k + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2 - k), 0, 7); ctx.fill(); break;
      case 'dust': ctx.fillStyle = 'rgba(160,140,100,' + 0.4 * k + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2 - k), 0, 7); ctx.fill(); break;
      case 'debris': ctx.fillStyle = p.col || '#3a3026'; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); break;
      case 'spark': ctx.fillStyle = '#ffd25a'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); break;
      case 'flash': ctx.fillStyle = 'rgba(255,230,120,0.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); break;
      case 'boom': drawGameBoom(ctx, p); break;
      case 'gflash': { const a = Math.pow(k, 1.5) * 0.45, r = p.size * (1.3 - k * 0.6), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, 'rgba(255,240,205,' + a + ')'); g.addColorStop(0.5, 'rgba(255,170,80,' + a * 0.6 + ')'); g.addColorStop(1, 'rgba(255,120,50,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); break; }
      case 'aflash': { const a = Math.pow(k, 1.6), r = p.size * (0.2 + (1 - k) * 1.1), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, 'rgba(255,245,210,' + a + ')'); g.addColorStop(0.5, 'rgba(255,170,70,' + a * 0.7 + ')'); g.addColorStop(1, 'rgba(255,110,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); break; }
      case 'ring': ctx.strokeStyle = 'rgba(255,220,150,' + k + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k * 0.7), 0, 7); ctx.stroke(); break;
      case 'tracer': ctx.strokeStyle = 'rgba(255,225,120,' + k + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke(); break;
      case 'leaf': ctx.fillStyle = 'rgba(70,100,40,' + Math.min(1, k * 2) + ')'; ctx.fillRect(p.x - 2, p.y - 1.5, 4, 3); break;
      case 'gun': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = '#222'; ctx.fillRect(-10, -2, 20, 4); ctx.restore(); break;
      case 'gib': drawGib(ctx, p); break;
    }
  }
}

// ---------- HUD ----------
function bar(ctx, x, y, w, h, k, col, bg) {
  ctx.fillStyle = bg || 'rgba(0,0,0,0.55)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(k, 0, 1)), h - 2);
}
function panel(ctx, x, y, w, h) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, x, y, w, h, 6); ctx.fill(); }
function centerText(ctx, txt, x, y, sz, col) {
  ctx.font = FONT(sz); ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(txt, x + 2, y + 2);
  ctx.fillStyle = col || '#fff'; ctx.fillText(txt, x, y);
}

function drawHumanHud(ctx, vp, p, t) {
  const h = p.ent, c = p.ctrl;
  const sc = clamp(vp.h / 320, 0.75, 1.2);
  ctx.save(); ctx.translate(vp.x, vp.y); ctx.scale(sc, sc);
  const vw = vp.w / sc, vh = vp.h / sc;
  panel(ctx, 8, 8, 230, 182);
  ctx.textAlign = 'left'; ctx.font = FONT(14); ctx.fillStyle = p.color;
  ctx.fillText(p.name + ' · людина', 16, 26);
  ctx.font = FONT(12, '600');
  if (h.armor > 0) { ctx.fillStyle = '#c9d1e0'; ctx.fillText('Броня', 16, 127); bar(ctx, 66, 118, 150, 9, h.armor / 100, '#8aa4c8'); }
  else { ctx.fillStyle = '#777'; ctx.fillText('Без бронежилета', 16, 127); }
  if (h.alT > 0) { ctx.fillStyle = '#ffd75a'; ctx.fillText('АЛЬОША: ' + Math.ceil(h.alT) + ' с — автонаведення', 16, 145); }
  else if (h.alCharges > 0) { ctx.fillStyle = (t * 3 | 0) % 2 ? '#ffd75a' : '#fff'; ctx.fillText('«Альоша» готовий: [' + c.label('aim') + '+' + c.label('special') + ']', 16, 145); }
  else { ctx.fillStyle = '#aaa'; ctx.fillText('Дрони збито/пережито: ' + Math.min(h.beaten, ALIOSHA_NEED) + ' / ' + ALIOSHA_NEED, 16, 145); }
  ctx.fillStyle = '#fff';
  ctx.fillStyle = packUsed(h) >= PACK_CAP ? '#f2994a' : '#ccc';
  ctx.fillText('Рюкзак: ' + packUsed(h) + '/' + PACK_CAP + (h.cans > 0 ? '  ⛽×' + h.cans : '') + (h.mines > 0 ? '  міни×' + h.mines : '') + '   [' + c.label('drop') + '] викласти', 16, 181);
  if (h.detector) { ctx.fillStyle = '#5ad1c4'; ctx.fillText('ДЕТЕКТОР', 110, 181); }
  if (h.gasmask) { ctx.fillStyle = '#9fd3c7'; ctx.fillText('ПРОТИГАЗ', 16, 199); }
  ctx.fillStyle = '#fff';
  ctx.fillText((G.mode !== 'escape' ? 'Рахунок: ' + p.score : 'Життя: ' + '♥'.repeat(Math.max(0, h.lives)) + '♡'.repeat(Math.max(0, HUMAN_LIVES - h.lives))) + '  Сітки: ' + h.nets + '  Гранати: ' + h.grenades + ((h.molotovs || 0) ? '  Молотов: ' + h.molotovs : '') + (h.rockets ? '  Ракети: ' + h.rockets : '') + (h.bombs ? '  Фугас' : '') + ' [' + c.label('slot3') + ']' + (h.throwSel ? ' в руці: ' + HAND_NAMES[h.throwSel] + (h.throwSel === 'bazooka' ? (h.bzPoint ? ' (точка, ' + c.label('build') + ' — кут)' : ' (кут, ' + c.label('build') + ' — точка)') : '') : ''), 16, 163);
  bar(ctx, 16, 34, 194, 11, h.hp / 100, h.hp > 35 ? '#6fcf97' : '#eb5757');
  bar(ctx, 16, 49, 194, 6, h.adren ? 1 : h.stamina, h.adren ? '#ff6a4a' : h.exhausted ? '#a66' : '#f2c94c');
  if (h.adren) { ctx.fillStyle = '#ff8a6a'; ctx.font = FONT(10, '600'); ctx.textAlign = 'left'; ctx.fillText('АДРЕНАЛІН', 216, 56); }
  { const ch = myCharge(h); if (ch) { ctx.fillStyle = '#ff5a3a'; ctx.font = FONT(16, '700'); ctx.textAlign = 'center'; ctx.fillText('ФУГАС: ' + Math.ceil(ch.t) + ' с — [' + c.label('special') + '] підірвати', vw / 2, vh - 56); } }
  ctx.font = FONT(12, '600'); ctx.fillStyle = '#fff';
  let wtxt = 'Без зброї';
  if (h.vehicle && h.seat === 'gunner') {
    const v = h.vehicle, mg = v.mgMag == null ? Math.min(WEAPONS.mg.mag, v.mgAmmo) : v.mgMag;
    wtxt = v.mgReload > 0 ? 'Кулемет: перезарядка ' + v.mgReload.toFixed(1) + ' с' : 'Кулемет: ' + mg + ' / ' + (v.mgAmmo - mg);
  } else if (h.weapon) {
    const wp = h.weapon;
    if (h.reloadT > 0) { ctx.fillStyle = '#f2c94c'; wtxt = WEAPONS[wp.type].name + ': перезарядка ' + h.reloadT.toFixed(1) + ' с'; }
    else wtxt = WEAPONS[wp.type].name + ': ' + wp.mag + ' / ' + (wp.ammo - wp.mag) + (wp.mag === 0 ? ' — [' + c.label('fire') + '] перезарядити' : '');
  }
  if (h.canister) { ctx.fillStyle = '#f2994a'; wtxt = 'У руках каністра — [' + c.label('slot1') + '] викинути'; }
  if (h.carry) { ctx.fillStyle = '#c9a36a'; wtxt = 'У руках: ' + PROP_TYPES[h.carry].name.toLowerCase() + ' — [' + c.label('fire') + '] кинути'; }
  if (h.mount) { ctx.fillStyle = '#fff'; wtxt = 'Кулемет: ' + h.mount.ammo; }
  ctx.fillText(wtxt, 16, 72);
  ctx.fillStyle = h.reb > 0 && h.rebCd <= 0 ? '#bb86fc' : '#777';
  ctx.fillText('РЕБ: ' + h.reb + (h.rebCd > 0 ? ' (' + Math.ceil(h.rebCd) + ' с)' : '') + ' [' + c.label('special') + ']', 16, 90);
  ctx.fillStyle = h.medkits > 0 ? '#e8e8e8' : '#777';
  ctx.fillText('Аптечки: ' + h.medkits + ' [' + c.label('slot2') + ']', 130, 90);
  if (h.vehicle && h.seat === 'driver') {
    const v = h.vehicle, tank = VEH[v.type].tank;
    ctx.fillStyle = '#fff'; ctx.fillText('Пальне', 16, 108);
    bar(ctx, 70, 99, 150, 10, v.fuel / tank, v.fuel / tank > 0.25 ? '#f2c94c' : '#eb5757');
  } else if (h.weapon && !h.vehicle) {
    ctx.fillStyle = h.aiming ? '#6fcf97' : '#ccc';
    ctx.fillText(h.grenAim ? (h.throwSel === 'molotov' ? 'КОКТЕЙЛЬ ' : 'ГРАНАТА ') + Math.round(-h.aimA * 57) + '° — [' + c.label('fire') + '] кинути, [' + c.label('slot1') + '] зброя' : h.aiming ? 'ПОЗИЦІЯ ' + Math.round(-h.aimA * 57) + '° · ' + STANCE_ACC[h.peek ? h.hidden.type : h.stance] + (inTrench(h) ? ' · з окопу' : '') : '[' + c.label('fire') + '] — вогонь з руки (сам наводиться, на бігу — мимо)   [' + c.label('aim') + '] — позиція, точно', 16, 108);
  }
  // дим: відлік до отруєння
  if (h.hidden && h.smokeT > 0 && !h.dead) {
    const left = SMOKE_HIDE_GRACE - h.smokeT;
    if (left > 0) centerText(ctx, 'Дим у схованці: ' + Math.ceil(left) + ' с — вилазь!', vw / 2, 175, 20, '#f2994a');
    else centerText(ctx, 'ДИМ ДУШИТЬ — вилазь зі схованки!', vw / 2, 175, 20, (t * 4 | 0) % 2 ? '#eb5757' : '#fff');
  } else if (h.gasT > 0.5 && !h.dead) {
    const left = SMOKE_SAFE - h.gasT;
    if (left > 0) centerText(ctx, 'У диму: ' + Math.ceil(left) + ' с — вибирайся!', vw / 2, 175, 18, left < 6 ? '#f2994a' : '#ddd');
    else centerText(ctx, 'ОТРУЄННЯ ДИМОМ — вийди з хмари!', vw / 2, 175, 20, (t * 4 | 0) % 2 ? '#eb5757' : '#fff');
  }
  if (!h.dead && !h.saved) drawControlsBar(ctx, vw, humanControls(h, c), 246, vw - 186);
  // дистанція до укриття
  panel(ctx, vw - 178, 8, 170, 30);
  ctx.textAlign = 'right'; ctx.font = FONT(13); ctx.fillStyle = '#9f9';
  if (G.mode === 'team') {
    const tm = p.team, goal = teamGoal(h);
    ctx.fillStyle = TEAMS[tm].col;
    ctx.fillText(goal === objAt(h) ? 'Захоплюй тут!' : goal ? 'Мета: ' + goal.name + ' ' + (Math.abs(goal.x - h.x) / 10 | 0) + ' м ' + (goal.x > h.x ? '→' : '←') : 'Усе ваше!', vw - 16, 28);
    const o = objAt(h);
    if (o && !h.dead) {
      if (o.capT > 0 && o.capTeam >= 0) {
        const k = o.capT / CAP_TIME, mine = o.capTeam === tm;
        centerText(ctx, (mine ? 'ЗАХОПЛЕННЯ: ' : 'ВОРОГ ЗАХОПЛЮЄ: ') + Math.round(k * 100) + '%' + (o.n[0] && o.n[1] ? ' — тут вороги!' : ''), vw / 2, vh - 82, 20, TEAMS[o.capTeam].col);
        bar(ctx, vw / 2 - 110, vh - 72, 220, 9, k, TEAMS[o.capTeam].col);
      } else if (o.n[0] && o.n[1]) centerText(ctx, 'Тут вороги — захоплення стоїть', vw / 2, vh - 82, 18, '#f2994a');
      else if (o.owner === tm) centerText(ctx, 'Тут ваш прапор', vw / 2, vh - 82, 15, TEAMS[tm].col);
    }
  } else {
    const dleft = Math.max(0, (G.W.shelter.x - h.x) / 10) | 0;
    ctx.fillText('До укриття: ' + dleft + ' м', vw - 16, 28);
  }
  // відкрита місцевість
  if (!h.dead && !h.saved) {
    if (covered(h) || buried(h) || humanConcealed(h)) {
      ctx.textAlign = 'right'; ctx.fillStyle = '#8fd'; ctx.font = FONT(12);
      ctx.fillText(covered(h) ? 'СХОВАНИЙ' : buried(h) ? 'ПІД ЗЕМЛЕЮ' : 'МАСКУВАННЯ', vw - 16, 56);
    } else {
      const k = h.openTime / OPEN_TIME;
      bar(ctx, vw - 178, 46, 170, 8, k, k >= 1 ? '#eb5757' : '#f2994a');
      ctx.textAlign = 'right'; ctx.font = FONT(12); ctx.fillStyle = k >= 1 ? '#ff6b6b' : '#fff';
      ctx.fillText(k >= 1 ? 'ТЕБЕ ВИДНО!' : 'На відкритому', vw - 16, 70);
    }
    // дзижчання
    let md = 1e9;
    for (const d of G.drones) if (!d.landed) md = Math.min(md, dist(d.x, d.y, h.x, h.y)); // «ждун» мовчить
    if (md < 800) {
      const k = 1 - md / 800;
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,120,120,' + (0.5 + 0.5 * Math.sin(t * 20 * k + 1)) + ')';
      ctx.font = FONT(13); ctx.fillText('Чути дрон ' + '▮'.repeat(1 + Math.round(k * 4)), vw - 16, 90);
    }
    // детектор: відстань і напрямок до найближчого дрона
    if (h.detector) {
      const e = humanEye(h);
      let nd = null, bd = DETECT_R;
      for (const d of G.drones) { const dd = dist(d.x, d.y, e.x, e.y); if (dd < bd) { bd = dd; nd = d; } }
      ctx.textAlign = 'right'; ctx.font = FONT(13, '600'); ctx.fillStyle = '#5ad1c4';
      if (nd) {
        const ar = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][((Math.round(Math.atan2(nd.y - e.y, nd.x - e.x) / (Math.PI / 4)) % 8) + 8) % 8];
        ctx.fillText('ДЕТЕКТОР: ' + Math.round(bd / 10) + ' м ' + ar + (nd.landed ? ' (ждун)' : ''), vw - 16, 110);
      } else ctx.fillText('Детектор: чисто', vw - 16, 110);
    }
  }
  // підказки
  let tip = '';
  if (h.digMode) tip = 'Лопата (поки тримаєш ' + c.label('dig') + ' — копає): ' + c.label('up') + c.label('down') + ' — напрямок (круто — лаз із драбиною)   ' + c.label('left') + c.label('right') + ' — бік   відпусти — сховати';
  else if (h.vehicle) tip = h.seat === 'driver' ? '[' + c.label('left') + c.label('right') + '] їхати   [' + c.label('aim') + '] гальмо' + (h.vehicle.type === 'moto' ? '   [' + c.label('up') + '] дибки (через перешкоди)   [' + c.label('down') + '] на переднє   у повітрі ' + c.label('up') + c.label('down') + ' — обертати' : '') + (h.vehicle.hasMG && !h.vehicle.gunner ? '   [' + c.label('slot1') + '] до кулемета' : '') + '   [' + c.label('interact') + '] вийти' : '[' + c.label('up') + c.label('down') + '] кут  [' + c.label('left') + c.label('right') + '] бік  [' + c.label('fire') + '] кулемет' + (!h.vehicle.driver ? '  [' + c.label('slot1') + '] за кермо' : '') + '  [' + c.label('interact') + '] вийти';
  else if (h.mount) tip = '[' + c.label('up') + c.label('down') + '] кут  [' + c.label('fire') + '] вогонь (' + h.mount.ammo + ')  [' + c.label('interact') + '] відійти';
  else if (h.working) tip = ({ bombset: 'Закладаєш фугас… ', demine: 'Розміновуєш… ', mineset: 'Закладаєш міну… ', ply: 'Забиваєш фанерою… ', fort: 'Облаштовуєш вогневу позицію… ', kit: 'Встановлюєш обладнання… ', ditch: 'Копаєш рів… ', bridge: 'Будуєш переправу… ', fill: 'Засипаєш рів… ' }[h.working.kind] || 'Ставиш станкову гвинтівку… ') + Math.round(h.working.t / h.working.dur * 100) + '%   [' + c.label('left') + c.label('right') + '] перервати';
  else if (h.carry && !h.aiming) tip = '[' + c.label('fire') + '] кинути: ' + PROP_TYPES[h.carry].name.toLowerCase() + '  (тримай [' + c.label('aim') + '] — під кутом)   [' + c.label('slot1') + '] покласти';
  else if (h.peek) tip = '[' + c.label('up') + c.label('down') + '] кут  [' + c.label('left') + c.label('right') + '] бік  [' + c.label('fire') + '] вогонь ' + (h.hidden.type === 'bunker' ? 'з бійниці' : 'з нори');
  else if (h.digging && h.digging.kind === 'rubble') tip = 'Розкопуєш завал… ' + Math.round((1 - h.digging.br.fill) * 100) + '%   [' + c.label('left') + c.label('right') + '] перервати';
  else if (h.digging) tip = (h.digging.kind === 'patch' ? 'Латаєш перекриття… ' : 'Копаєш… ') + Math.round(h.digging.t / h.digging.dur * 100) + '%   [' + c.label('left') + c.label('right') + '] перервати';
  else if (h.hidden) tip = '[' + c.label('interact') + '] вийти з укриття';
  else if (h.aiming && h.throwSel === 'bazooka') tip = h.bzPoint ? '[' + c.label('left') + c.label('right') + c.label('up') + c.label('down') + '] навести точку прильоту  [' + c.label('fire') + '] постріл  [' + c.label('build') + '] — кут і сила' : '[' + c.label('up') + c.label('down') + '] кут  тримай [' + c.label('fire') + '] — сила, відпусти — постріл  [' + c.label('build') + '] — точка прильоту';
  else if (h.aiming) tip = '[' + c.label('up') + c.label('down') + '] кут  [' + c.label('left') + c.label('right') + '] бік  [' + c.label('fire') + '] ' + (h.carry ? 'кинути' : 'вогонь') + (h.grenades > 0 ? '  [' + c.label('slot3') + '] граната' : '');
  else if (!h.dead && !h.saved) {
    const v = nearVehicle(h), pk = nearPickup(h), sp = nearHide(h), mo = nearMount(h);
    const pr = !h.carry && !h.canister ? nearProp(h) : null, ft = fortTarget(h), mt = mountTarget(h);
    const L = (a) => '[' + c.label(a) + ']';
    const it = interactTarget(h), ik = it && it.kind;
    if (ik === 'mine') tip = L('interact') + ' розмінувати (' + DEMINE_T + ' с, міна — в рюкзак)' + (h.stance === 'stand' ? ' — краще присівши' : '');
    else if (ik === 'prop') tip = L('interact') + ' взяти: ' + PROP_TYPES[pr.type].name.toLowerCase() + ' — можна кинути в дрон';
    else if (ik === 'hide' && sp) tip = '[' + c.label('interact') + '] сховатися: ' + { bunker: 'бліндаж', burrow: 'нора', pipe: sp.style === 'sewer' ? 'каналізація' : 'тунель' }[sp.type];
    else if (mo && ik === 'mount') tip = L('interact') + ' стати за станкову гвинтівку (' + mo.ammo + ' набоїв)';
    else if (v && ik === 'vehicle') tip = '[' + c.label('interact') + '] ' + (v.hasMG && !v.gunner && (v.driver || wantsGun(h, v)) ? 'стати за кулемет' : 'сісти: ' + VEH[v.type].name + ' (пальне ' + Math.round(v.fuel / VEH[v.type].tank * 100) + '%' + (h.cans > 0 && v.fuel <= 0.5 ? ', заправить каністрою' : '') + ')' + (v.hasMG && !v.gunner ? '   ззаду — за кулемет' : ''));
    else if (pk && !canTake(h, pk)) tip = pk.type === 'pack' ? 'Рюкзак загиблого: нічого не влізе' : PICKUP_NAMES[pk.type] + ': не влізе — [' + c.label('interact') + '] замінити (старе викладеться)';
    else if (pk) tip = '[' + c.label('interact') + '] підібрати: ' + PICKUP_NAMES[pk.type] + (pk.type === 'fuel' && h.weapon ? ' (зброю не можна буде використати)' : '');
    else if (sp) tip = '[' + c.label('interact') + '] сховатися: ' + { bunker: 'бліндаж', burrow: 'нора', pipe: sp.style === 'sewer' ? 'каналізація' : 'тунель' }[sp.type];
    else if (meleeTarget(h)) tip = L('fire') + ' удар' + (meleeTarget(h).kind === 'd' ? ' по дрону' : '');
    else if (pr) tip = L('interact') + ' взяти: ' + PROP_TYPES[pr.type].name.toLowerCase() + ' — можна кинути в дрон';
    else if (ft) tip = L('build') + ' залатати фанерою' + (mt && !mt.bad ? '   ' + L('mount') + ' станковий кулемет' : '');
    else if (mt && !mt.bad) tip = L('mount') + ' поставити станковий кулемет';
    else if (pilotSpot(h)) tip = L('slot1') + ' взяти дрон (запас команди: ' + G.stock[h.player.team] + ')';
    else if (rubbleAt(h)) tip = L('dig') + ' розкопати завал (або впертися в нього)';
    else if (patchAt(h)) tip = L('dig') + ' залатати перекриття тунелю';
    else if (ladderAt(h) && !h.onLadder) tip = '[' + c.label(h.y < ladderAt(h).top + 6 ? 'down' : 'up') + '] лізти драбиною';
    else if (pipeAt(G.W, h.x, h.y)) tip = tunnelTip(h, c);
    else if (resumeDig(Object.assign({}, h, { digging: null }))) tip = L('dig') + ' копати далі';
    else if (ditchEdge(h)) tip = (bridgeSpot(h) ? L('dig') + ' збудувати переправу (' + BRIDGE_TIME + ' с)   ' + L('sprint') + '+' : '') + L('dig') + ' засипати рів (' + FILL_TIME + ' с)';
    else if (nearShop(h)) tip = 'Майстерня: техніка в боксі (перший поверх) сама отримає мангал, а потім ковш — треба постояти';
    else if (h.stance !== 'stand' && canFortHere(h)) tip = L('dig') + ' облаштувати вогневу позицію (окопчик із мішками, бруствер — у бік погляду)' + (canDitchHere(h) ? '   ' + L('sprint') + '+' + L('dig') + ' рів' : '');
    else if (canDigHere(h)) tip = L('dig') + ' лопата: копати в будь-якому напрямку' + (canFortHere(h) ? '   присівши — вогнева позиція' : '') + (canDitchHere(h) ? '   ' + L('sprint') + '+' + L('dig') + ' протитанковий рів' : '');
  }
  if (tip) {
    ctx.font = FONT(14); ctx.textAlign = 'center';
    const tw = ctx.measureText(tip).width + 24;
    panel(ctx, vw / 2 - tw / 2, vh - 40, tw, 28);
    ctx.fillStyle = '#fff'; ctx.fillText(tip, vw / 2, vh - 21);
  }
  if (h.dead && h.respawnT > 0) {
    centerText(ctx, 'ЗАГИНУВ', vw / 2, vh / 2 - 16, 34, '#eb5757');
    centerText(ctx, 'Відновлення через ' + Math.ceil(h.respawnT) + ' с — ' + (h.spawn ? 'там, де натягнув сітку' : 'зі старту'), vw / 2, vh / 2 + 20, 16, '#fff');
  } else if (h.dead) centerText(ctx, 'ЗАГИНУВ', vw / 2, vh / 2, 34, '#eb5757');
  else if (h.saved) centerText(ctx, 'У БЕЗПЕЦІ', vw / 2, vh / 2, 34, '#6fcf97');
  else if (G.time < LAUNCH_DELAY) centerText(ctx, (G.mode === 'team' ? 'Захоплюй будівлі й бліндажі (15 с усередині) ' + (p.team ? '←' : '→') : 'Біжи до укриття →') + '  дрони злітають через ' + Math.ceil(LAUNCH_DELAY - G.time), vw / 2, vh * 0.3, 18, '#fff');
  if (h.healT > 0) {
    centerText(ctx, 'Перев\'язка — не рухайся: ' + (HEAL_TIME - h.healT).toFixed(1) + ' с', vw / 2, vh * 0.32, 18, '#9c9');
    bar(ctx, vw / 2 - 100, vh * 0.32 + 12, 200, 8, h.healT / HEAL_TIME, '#6fcf97');
  }
  if (h.hurtT > 0) { ctx.fillStyle = 'rgba(200,0,0,' + h.hurtT * 0.6 + ')'; ctx.fillRect(0, 0, vw, vh); }
  ctx.restore();
}

function drawDroneHud(ctx, vp, p, toScreen, t, s) {
  const dp = p.ent, d = dp.drone, c = p.ctrl;
  const sc = clamp(vp.h / 320, 0.75, 1.2);
  // віньєтка FPV
  const g = ctx.createRadialGradient(vp.x + vp.w / 2, vp.y + vp.h / 2, Math.min(vp.w, vp.h) * 0.35, vp.x + vp.w / 2, vp.y + vp.h / 2, Math.max(vp.w, vp.h) * 0.65);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = g; ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = vp.y; y < vp.y + vp.h; y += 3) ctx.fillRect(vp.x, y, vp.w, 1);

  if (d) {
    const ds = toScreen(d.x, d.y);
    if (d.scrapes > 0.05 || d.stunT > 0) { ctx.fillStyle = d.scrapes > PROP_LIVES - 1.6 ? '#ff6a4a' : '#f2c94c'; ctx.font = FONT(12 * sc, '700'); ctx.textAlign = 'center'; const k = Math.min(PROP_LIVES, Math.ceil(d.scrapes || 0)); ctx.fillText((d.stunT > 0 ? (d.hp > 1 ? 'КЛІТКА ВДАРИЛАСЬ! ' : 'УДАР ГВИНТОМ! ') : '') + (d.hp > 1 ? '' : 'ГВИНТИ: ' + '■'.repeat(PROP_LIVES - k) + '□'.repeat(k)), vp.x + vp.w / 2, vp.y + vp.h - 62 * sc); }
    if (d.inverted && Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = '#ff6a4a'; ctx.font = FONT(13 * sc, '700'); ctx.textAlign = 'center'; ctx.fillText('⚠ ВЛУЧАННЯ — КЕРУВАННЯ НАВПАКИ', vp.x + vp.w / 2, vp.y + vp.h - 40 * sc); }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ds.x - 26, ds.y); ctx.lineTo(ds.x - 14, ds.y); ctx.moveTo(ds.x + 14, ds.y); ctx.lineTo(ds.x + 26, ds.y);
    ctx.moveTo(ds.x, ds.y - 26); ctx.lineTo(ds.x, ds.y - 14); ctx.moveTo(ds.x, ds.y + 14); ctx.lineTo(ds.x, ds.y + 26);
    ctx.stroke();
    // стрілки на людей, що довго на відкритому
    for (const h of G.humans) {
      if (h.dead || h.saved || covered(h) || buried(h) || h.openTime < OPEN_TIME || allyP(h.player, p)) continue;
      const hs = toScreen(h.x, h.y - 25);
      const m = 34;
      const onScreen = hs.x > vp.x + m && hs.x < vp.x + vp.w - m && hs.y > vp.y + m && hs.y < vp.y + vp.h - m;
      const meters = '~' + Math.max(100, Math.round(dist(d.x, d.y, h.x, h.y) / 1000) * 100); // грубо, сотнями метрів — щоб не вести просто на людину
      ctx.strokeStyle = '#ff4040'; ctx.fillStyle = '#ff4040'; ctx.lineWidth = 2;
      if (onScreen) {
        const r = 22;
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(hs.x + sx * r, hs.y + sy * r - sy * 8); ctx.lineTo(hs.x + sx * r, hs.y + sy * r); ctx.lineTo(hs.x + sx * r - sx * 8, hs.y + sy * r);
        }
        ctx.stroke();
        ctx.font = FONT(11); ctx.textAlign = 'center'; ctx.fillText(meters + ' м', hs.x, hs.y - 28);
      } else {
        const cxs = vp.x + vp.w / 2, cys = vp.y + vp.h / 2;
        const a = Math.atan2(hs.y - cys, hs.x - cxs);
        const kx = (vp.w / 2 - m) / Math.abs(Math.cos(a) || 1e-6), ky = (vp.h / 2 - m) / Math.abs(Math.sin(a) || 1e-6);
        const k = Math.min(kx, ky);
        const ax = cxs + Math.cos(a) * k, ay = cys + Math.sin(a) * k;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.font = FONT(12); ctx.textAlign = 'center';
        ctx.fillText(meters + ' м', ax - Math.cos(a) * 30, ay - Math.sin(a) * 22 + 4);
      }
    }
  }

  ctx.save(); ctx.translate(vp.x, vp.y); ctx.scale(sc, sc);
  const vw = vp.w / sc, vh = vp.h / sc;
  const prep = !d || d.onPad;
  if (!d) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, vw, vh); }
  panel(ctx, 8, 8, 290, d && (d.lock || d.hp > 1 || d.speedT > 0) ? 126 : 108);
  ctx.textAlign = 'left'; ctx.font = FONT(14); ctx.fillStyle = p.color;
  ctx.fillText(p.name + ' · FPV-дрон', 16, 26);
  ctx.font = FONT(12, '600'); ctx.fillStyle = '#fff';
  ctx.fillText('Дронів витрачено: ' + dp.used + (G.mode !== 'escape' ? '   Рахунок: ' + p.score : '') + '    Старт №' + (padsOf(dp).indexOf(curPad(dp)) + 1) + '/' + padsOf(dp).length, 16, 44);
  if (d) {
    ctx.fillText('АКБ', 16, 62); bar(ctx, 46, 53, 120, 10, d.battery / DRONE_BATTERY, d.battery > 20 ? '#6fcf97' : '#eb5757');
    ctx.fillStyle = d.landed ? '#8fd' : '#fff';
    ctx.fillText(d.landed ? (d.onPad ? 'на старті' : 'ЖДУН (АКБ не сідає)') : d.landing ? 'посадка…' : (Math.hypot(d.vx, d.vy) / 10 * 3.6 | 0) + ' км/г', 172, 62);
  }
  drawSlots(ctx, 16, 72, prep ? dp.loadout : d.slots, prep ? null : d.payload, prep ? dp.sel : -1);
  if (d && (d.lock || d.hp > 1 || d.speedT > 0)) {
    const bs = [];
    if (d.lock) bs.push(d.lockOn ? 'ЗАХОПЛЕНО' : 'автозахоплення');
    if (d.hp > 1) bs.push('броня ' + d.hp);
    if (d.speedT > 0) bs.push('×2 ' + Math.ceil(d.speedT) + ' с');
    ctx.font = FONT(12, '600'); ctx.fillStyle = '#f2c94c'; ctx.textAlign = 'left';
    ctx.fillText('Бонуси: ' + bs.join(' · '), 16, 116);
  }
  if (d && d.lockOn) centerText(ctx, 'ЗАХОПЛЕННЯ ЦІЛІ — дрон летить сам', vw / 2, vh * 0.22, 20, '#ff5a5a');
  if (d && d.landed) centerText(ctx, d.inBush ? 'ЖДУН У КУЩАХ — тебе не видно' : 'Ждун на відкритому — сядь у кущі, щоб сховатися', vw / 2, vh * 0.22 + 26, 16, d.inBush ? '#6fcf97' : '#ddd');
  if (!d) {
    if (dp.left > 0) {
      centerText(ctx, dp.noStock ? 'НЕМАЄ ДРОНІВ — чекайте НРК з підвозом' : 'НОВИЙ ДРОН ЧЕРЕЗ ' + Math.max(0, dp.timer).toFixed(1) + ' с', vw / 2, Math.max(150, vh * 0.3), 22, '#fff');
      drawPrepHelp(ctx, vw, Math.max(150, vh * 0.3) + 32, dp, c);
      drawLaunchMap(ctx, vw, vh, dp, c, t);
    } else centerText(ctx, 'ДРОНИ ЗАКІНЧИЛИСЯ', vw / 2, vh / 2, 26, '#eb5757');
  } else if (d.onPad) {
    centerText(ctx, 'НА СТАРТІ — [' + c.label('up') + '] злетіти', vw / 2, Math.max(150, vh * 0.3), 20, '#fff');
    drawPrepHelp(ctx, vw, Math.max(150, vh * 0.3) + 32, dp, c);
    drawLaunchMap(ctx, vw, vh, dp, c, t);
  } else if (d.jammed) {
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.6)';
      ctx.fillRect(Math.random() * vw, Math.random() * vh, rand(2, 30), rand(1, 4));
    }
    centerText(ctx, d.battery <= 0 ? 'АКБ РОЗРЯДЖЕНО' : 'НЕМАЄ СИГНАЛУ — РЕБ', vw / 2, vh / 2, 26, '#ff6b6b');
  } else if (d.battery < 15 && Math.sin(t * 8) > 0) centerText(ctx, 'НИЗЬКИЙ ЗАРЯД', vw / 2, 40, 16, '#ff6b6b');
  if (dp.left + (d ? 1 : 0) > 0) drawControlsBar(ctx, vw, droneControls(d, c).concat(dp.temp ? [c.label('slot1') + ' до людини'] : []), 306, vw - 8);
  ctx.restore();
}

const DROP_STYLE = { frag: ['#c9a227', 'ГРАН'], smoke: ['#bdbdbd', 'ДИМ'], mine: ['#7a9a3a', 'МІНА'], fire: ['#ff7a2a', 'ВОГН'] };
// 4 місця для скидів: у польоті підсвічено обраний тип, на старті — місце, яке редагується
function drawSlots(ctx, x, y, slots, payload, sel) {
  let marked = false;
  for (let i = 0; i < 4; i++) {
    const t = slots[i], bx = x + i * 66;
    ctx.fillStyle = t ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)';
    roundRect(ctx, bx, y, 60, 26, 5); ctx.fill();
    const on = sel === i || (!marked && payload && t === payload);
    if (on) { marked = sel < 0; ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 2; roundRect(ctx, bx, y, 60, 26, 5); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.font = FONT(11);
    ctx.fillStyle = t ? DROP_STYLE[t][0] : '#666';
    ctx.fillText(t ? DROP_STYLE[t][1] : '—', bx + 30, y + 17);
  }
  ctx.textAlign = 'left';
}
function drawPrepHelp(ctx, vw, y, dp, c) {
  const pad = curPad(dp), PL = padsOf(dp);
  let near = 1e9;
  for (const h of G.humans) if (!h.dead && !h.saved) near = Math.min(near, Math.abs(h.x - pad.x));
  centerText(ctx, 'Скиди: [' + c.label('left') + c.label('right') + '] місце   [' + c.label('down') + '] змінити тип', vw / 2, y, 16, '#f2c94c');
  centerText(ctx, 'Точка старту №' + (PL.indexOf(pad) + 1) + '/' + PL.length + (pad.label ? ' (' + pad.label + ')' : '') + '   [' + c.label('interact') + '] / [' + c.label('aim') + '] інша', vw / 2, y + 26, 16, '#ddd');
}
// рядок керування згори (вимикається в лобі)
function drawControlsBar(ctx, vw, items, left, right) {
  if (!G.opts || G.opts.controls === false || !items.length) return;
  ctx.font = FONT(12, '600');
  let x0 = left, w = right - left, y = 8;
  if (w < 320) { x0 = 8; w = vw - 16; y = 160; }
  const rows = [[]]; let rw = 0;
  for (const it of items) {
    const iw = ctx.measureText(it).width + 18;
    if (rw + iw > w - 12 && rows[rows.length - 1].length) { rows.push([]); rw = 0; }
    rows[rows.length - 1].push(it); rw += iw;
  }
  panel(ctx, x0, y, w, rows.length * 18 + 8);
  ctx.textAlign = 'center'; ctx.fillStyle = '#e8e8e8';
  rows.forEach((r, i) => ctx.fillText(r.join('  ·  '), x0 + w / 2, y + 17 + i * 18));
  ctx.textAlign = 'left';
}
function tunnelTip(h, c) {
  const L = (a) => '[' + c.label(a) + ']', sp = pipeAt(G.W, h.x, h.y);
  const edge = (h.facing < 0 && h.x <= sp.a + 14) || (h.facing > 0 && h.x >= sp.b - 14);
  return L('dig') + (edge ? ' пологий вихід' : ' лаз із драбиною') + '   ' + L('down') + '+' + L('dig') + ' лаз униз   у стіну ' + L('left') + L('right') + ' — копати далі, ' + L('up') + L('down') + ' — кут   ' + L('aim') + ' вогонь   ' + L('slot3') + ' граната';
}
function humanControls(h, c) {
  const L = (a) => c.label(a);
  if (h.vehicle) return h.seat === 'driver'
    ? [L('left') + L('right') + ' їхати', L('interact') + ' вийти', L('special') + ' РЕБ']
    : [L('up') + L('down') + ' кут', L('left') + L('right') + ' бік', L('fire') + ' кулемет', L('interact') + ' вийти'];
  if (h.hidden) return h.hidden.type === 'pipe' ? [L('left') + L('right') + ' іти', L('up') + L('down') + ' вихід', L('interact') + ' вилізти нагорі'].concat(h.shovel > 0 ? [L('up') + ' новий вихід', L('down') + '+' + L('left') + L('right') + ' копати далі'] : []) : [L('interact') + '/' + L('up') + ' вилізти', L('special') + ' РЕБ'].concat(canPeek(h.hidden) && h.weapon ? [L('aim') + '+' + L('fire') + (h.hidden.type === 'bunker' ? ' стріляти з бійниці' : ' стріляти з нори')] : []).concat(h.nets > 0 && !h.hidden.net ? [L('aim') + '+' + L('interact') + ' натягнути сітку'] : []);
  const it = [L('left') + L('right') + ' рух', L('up') + ' стрибок', L('down') + ' присісти / лягти (на бігу — кидок)', L('sprint') + ' біг',
    L('aim') + ' позиція', L('fire') + ' вогонь', L('interact') + ' дія', L('dig') + ' копати', L('sprint') + '+' + L('dig') + ' рів', L('special') + ' РЕБ', L('roll') + ' кувирок', L('build') + ' двері'];
  if (h.alCharges > 0 && h.alT <= 0) it.push(L('aim') + '+' + L('special') + ' Альоша');
  if (h.nets > 0) it.push(L('aim') + '+' + L('interact') + ' сітка');
  if (h.canister) it.push(L('slot1') + ' викинути каністру');
  if (h.carry) it.push(L('fire') + ' кинути', L('slot1') + ' покласти');
  if (h.grenades > 0 || h.molotovs > 0 || h.rockets > 0 || h.mines > 0) it.push(L('slot3') + ' у руку: граната / коктейль / базука / міна (' + L('fire') + ' — кинути, вистрілити, закласти)');
  it.push(L('build') + ' фанера', L('mount') + ' станковий кулемет');
  if (pilotSpot(h)) it.push(L('slot1') + ' взяти дрон');
  it.push(L('fire') + ' впритул — удар');
  if (h.medkits > 0) it.push(L('slot2') + ' аптечка (5 с)');
  if (h.weapon) it.push(L('fire') + ' без позиції — перезарядити');
  return it;
}
function droneControls(d, c) {
  const L = (a) => c.label(a);
  if (!d || d.onPad) return [L('left') + L('right') + ' місце скиду', L('down') + ' тип скиду', L('interact') + '/' + L('aim') + ' точка старту'].concat(d ? [L('up') + ' злетіти'] : []);
  if (d.landed) return [L('aim') + '/' + L('up') + ' злетіти', L('fire') + ' підрив'];
  return [L('left') + L('right') + L('up') + L('down') + ' політ', L('sprint') + ' форсаж', L('fire') + ' підрив', L('special') + ' скид', L('interact') + ' тип скиду', L('aim') + ' посадка (біля землі) / огляд'];
}

// ---------- Результати ----------
function renderResults(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,12,14,0.88)'; ctx.fillRect(0, 0, w, h);
  const win = G.over === 'humans', draw = G.over === 'draw', tw = G.over === 'team0' ? 0 : G.over === 'team1' ? 1 : -1;
  if (tw >= 0) centerText(ctx, TEAMS[tw].name.toUpperCase() + ' ПЕРЕМОГЛИ', w / 2, h / 2 - 90, 46, TEAMS[tw].col);
  else centerText(ctx, draw ? 'НІЧИЯ' : win ? 'ЛЮДИ ПЕРЕМОГЛИ' : 'ДРОНИ ПЕРЕМОГЛИ', w / 2, h / 2 - 90, 46, draw ? '#f2c94c' : win ? '#6fcf97' : '#eb5757');
  centerText(ctx, G.overReason, w / 2, h / 2 - 50, 20, '#fff');
  const nh = Math.max(1, G.humans.length), deaths = G.stats.deaths;
  centerText(ctx, 'Дронів витрачено: ' + G.stats.dronesUsed + '   на одну людину: ' + (G.stats.dronesUsed / nh).toFixed(1) +
    '   на одне вбивство: ' + (deaths ? (G.stats.dronesUsed / deaths).toFixed(1) : '—'), w / 2, h / 2 - 16, 16, '#ddd');
  centerText(ctx, 'Збито дронів: ' + G.stats.shotDown + '   Смертей людей: ' + deaths + '   Час: ' + fmtTime(G.time), w / 2, h / 2 + 8, 16, '#ddd');
  // рахунок гравців
  const rows = G.players.filter((p) => !p.guard).sort((x, y) => y.score - x.score);
  rows.forEach((p, i) => {
    const extra = p.role === 'human' ? '  (смертей: ' + p.ent.deaths + (p.ent.saved ? ', в укритті' : '') + ')' : '  (дронів: ' + p.ent.used + ')';
    centerText(ctx, p.name + (p.team >= 0 ? ' (' + TEAMS[p.team].name + ')' : '') + ' · ' + (p.role === 'human' ? 'людина' : 'дрон') + ' — ' + p.score + ' оч.' + extra, w / 2, h / 2 + 40 + i * 22, 15, p.color);
  });
  if (G.overT > 2) centerText(ctx, 'Клацніть або натисніть Enter — до лобі', w / 2, h / 2 + 50 + rows.length * 22 + 16, 18, '#f2c94c');
}
function fmtTime(sec) { sec = Math.max(0, Math.ceil(sec)); return ((sec / 60) | 0) + ':' + String(sec % 60).padStart(2, '0'); }
// яскрава тривога: ворог захоплює головну базу
function drawBaseAlarm(ctx, w, h, t) {
  const al = baseAlert();
  if (!al) return;
  const on = (t * 3 | 0) % 2, k = al.capT / CAP_TIME;
  ctx.save();
  ctx.strokeStyle = on ? 'rgba(255,40,40,0.85)' : 'rgba(255,200,40,0.6)'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, w - 10, h - 10);
  const txt = '⚠ ' + TEAMS[al.capTeam].name.toUpperCase() + ' ЗАХОПЛЮЮТЬ ' + al.acc.toUpperCase() + '! ' + Math.round(k * 100) + '%';
  ctx.font = FONT(26); ctx.textAlign = 'center';
  const tw = ctx.measureText(txt).width + 40, y = h * 0.42;
  ctx.fillStyle = on ? 'rgba(170,0,0,0.85)' : 'rgba(90,0,0,0.85)'; ctx.fillRect(w / 2 - tw / 2, y - 30, tw, 58);
  ctx.fillStyle = '#fff'; ctx.fillText(txt, w / 2, y + 2);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(w / 2 - tw / 2 + 10, y + 14, tw - 20, 6);
  ctx.fillStyle = TEAMS[al.capTeam].col; ctx.fillRect(w / 2 - tw / 2 + 10, y + 14, (tw - 20) * k, 6);
  ctx.restore();
}
// табло командного режиму: час, рахунок і кількість об'єктів
function drawTeamBoard(ctx, w) {
  const a = teamScore(0), b = teamScore(1);
  const txt = fmtTime(G.timeLeft) + '    Сині ' + a + ' : ' + b + ' Жовті    🚩 ' + ownedCount(0) + ' : ' + ownedCount(1) + '    🛸 ' + G.stock[0] + ' : ' + G.stock[1];
  ctx.font = FONT(16); ctx.textAlign = 'center';
  const y = G.opts && G.opts.controls !== false ? 112 : 22;
  const tw = ctx.measureText(txt).width + 28;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(w / 2 - tw / 2, y - 18, tw, 28);
  ctx.fillStyle = TEAMS[0].col; ctx.fillRect(w / 2 - tw / 2, y - 18, 5, 28);
  ctx.fillStyle = TEAMS[1].col; ctx.fillRect(w / 2 + tw / 2 - 5, y - 18, 5, 28);
  ctx.fillStyle = G.timeLeft < 30 && (G.time * 2 | 0) % 2 ? '#eb5757' : '#fff';
  ctx.fillText(txt, w / 2, y + 2);
}
// прапор над захопленим об'єктом і смуга захоплення
function drawObjFlag(ctx, o, t) {
  let x, y, hgt = 34;
  if (o.kind === 'bld') { x = o.ref.x + o.ref.w - 22; y = o.ref.y - 14; }
  else if (o.kind === 'bunker') { x = o.ref.x + 34; y = o.ref.y; hgt = 30; }
  else if (o.kind === 'tunnel') { const e = o.ref.exits[0]; x = e ? e.tx + 14 : o.x; y = e ? e.ty : gAt(G.W, o.x); hgt = 32; }
  else if (o.ref) { x = o.ref.x + o.ref.w - 30; y = o.ref.y - 14; hgt = 50; }
  else { x = o.x; y = gAt(G.W, o.x); hgt = 70; }
  if (o.owner >= 0) {
    const col = TEAMS[o.owner].col, wv = Math.sin(t * 4 + x) * 2;
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - hgt); ctx.stroke();
    const fw = o.kind === 'base' ? 34 : 22, fh = o.kind === 'base' ? 20 : 13;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - hgt); ctx.lineTo(x + fw, y - hgt + wv); ctx.lineTo(x + fw, y - hgt + fh + wv); ctx.lineTo(x, y - hgt + fh); ctx.closePath(); ctx.fill();
    if (o.kind === 'base') { ctx.fillStyle = '#fff'; ctx.font = FONT(11); ctx.textAlign = 'center'; ctx.fillText('БАЗА ' + TEAMS[o.team].name.toUpperCase(), x, y - hgt - 8); }
  }
  if (o.capT > 0 && o.capTeam >= 0) {
    const k = o.capT / CAP_TIME;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 26, y - hgt - 26, 52, 8);
    ctx.fillStyle = TEAMS[o.capTeam].col; ctx.fillRect(x - 25, y - hgt - 25, 50 * k, 6);
  }
}
// табло дезматчу: час і рахунок команд
function drawDmBoard(ctx, w) {
  const sc = teamScores();
  const txt = 'ДЕЗМАТЧ  ' + fmtTime(G.timeLeft) + '     Люди ' + sc.humans + ' : ' + sc.drones + ' Дрони';
  ctx.font = FONT(16); ctx.textAlign = 'center';
  const y = G.opts && G.opts.controls !== false ? 112 : 22;
  const tw = ctx.measureText(txt).width + 28;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(w / 2 - tw / 2, y - 18, tw, 28);
  ctx.fillStyle = G.timeLeft < 30 && (G.time * 2 | 0) % 2 ? '#eb5757' : '#f2c94c';
  ctx.fillText(txt, w / 2, y + 2);
}

