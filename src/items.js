'use strict';
// ===== Предмети побуту, кидки, гранати, укріплення будівель =====
// Предмети лежать на поверхах і дахах будівель. Їх беруть у руки («Дія») і кидають («Вогонь»),
// зокрема з вікон і з даху по дронах. Гранати — окремо (клавіша 3).
// Після маскувальної сітки в будівлі можна забивати фанерою вікна й діри та ставити станкові гвинтівки.

const PROP_TYPES = {
  jar: { name: 'Банка з огірками', spd: 600, breaks: true },
  chair: { name: 'Стілець', spd: 470, breaks: false },
  stool: { name: 'Табурет', spd: 520, breaks: false },
  pot: { name: 'Каструля', spd: 560, breaks: false },
  brick: { name: 'Цегла', spd: 580, breaks: false },
  tv: { name: 'Старий телевізор', spd: 420, breaks: true },
  iron: { name: 'Праска', spd: 580, breaks: false },
};
const THROW_G = 1100;        // кинуті речі падають трохи м'якше, ніж люди стрибають (кидок ~30 м, угору ~15 м)
const GRENADE_SPD = 600, GRENADE_FUSE = 2.2, GRENADES_START = 2, GRENADES_MAX = 4;
const GRENADE_POWER = 70, GRENADE_R = 85, GRENADE_DRONE_R = 70; // дрон ближче 7 м від вибуху гранати — збито
const PLY_PER_NET = 8;       // листів фанери на будівлю після сітки
const PLY_TIME = 1.2, MOUNT_TIME = 2.5, MOUNTS_PER_BLD = 3, MOUNT_AMMO = 150;
const BT = 14;               // товщина стін будівлі (як у world.js)
WEAPONS.mrifle = { name: 'Станковий кулемет', ammo: MOUNT_AMMO, mag: MOUNT_AMMO, reload: 0, rate: 0.1, speed: 1900, range: 620, spread: 0.012, pellets: 1, dmg: 55 };
AIM_SECTOR.mount = [-0.7, 0.4];
STANCE_ACC.mount = 'станкова — дуже точно';

// ---------- Предмети в руках ----------
function nearProp(h) {
  let best = null, bd = 28;
  for (const p of G.W.props) {
    if (Math.abs(p.y - h.y) > 12) continue;
    const d = Math.abs(p.x - h.x);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function takeProp(h, p) {
  G.W.props = G.W.props.filter((x) => x !== p);
  h.carry = p.type; h.aiming = false;
  feed(h.player.name + ' взяв: ' + PROP_TYPES[p.type].name.toLowerCase(), '#ddd');
  Sfx.click();
}
function dropCarry(h) {
  if (!h.carry) return;
  const x = clamp(h.x + h.facing * 14, 20, G.W.width - 20);
  G.W.props.push({ type: h.carry, x, y: landSurface(x, h.y - 30) });
  h.carry = null;
}
function throwAngle(h) { return h.aiming ? aimWorld(h) : h.facing > 0 ? -0.55 : Math.PI + 0.55; }
function handPos(h) { return { x: h.x + h.facing * 8, y: h.y - HUMAN_DIM[h.stance].h * 0.82 - trenchLift(h) }; }
// чи можна зараз цілитися гранатою (затиснута кнопка гранати)
function canGrenAim(h) { return !!h.throwSel && throwCount(h, h.throwSel) > 0 && !h.carry && !h.canister && !h.mount && !h.vehicle; }
// що можна кинути: граната, коктейль Молотова
const THROW_KINDS = ['grenade', 'molotov', 'bazooka', 'mine', 'bomb'];
function throwCount(h, k) { return k === 'grenade' ? h.grenades : k === 'molotov' ? h.molotovs || 0 : k === 'bazooka' ? h.rockets || 0 : k === 'mine' ? h.mines || 0 : k === 'bomb' ? h.bombs || 0 : 0; }
const HAND_NAMES = { grenade: 'Граната', molotov: 'Коктейль Молотова', bazooka: 'Базука', mine: 'Міна', bomb: 'Фугас' };
function nextThrow(h, cur, skipNull) {
  const order = [null, ...THROW_KINDS];
  for (let k = 1; k <= order.length; k++) { const t = order[(order.indexOf(cur) + k) % order.length]; if (t === null ? !skipNull : throwCount(h, t) > 0) return t; }
  return null;
}
function cycleThrow(h) {
  const was = h.throwSel; h.throwSel = nextThrow(h, h.throwSel, false);
  if (h.throwSel && !was) h.aimA = -0.55; // типовий кут кидка
  const L = (a) => h.player.ctrl.label(a);
  if (h.throwSel === 'bazooka') { h.aimA = -0.35; tipOnce(h, 'Базука: тримай ' + L('fire') + ' — сила, відпусти — постріл; ' + L('aim') + ' — кут; ' + L('build') + ' — точка прильоту (' + L('aim') + '+стрілки — навести, ' + L('fire') + ' — постріл)'); }
  else if (h.throwSel === 'bomb') tipOnce(h, 'Фугас: у тунелі ' + L('fire') + ' — закласти (' + BOMB_SET_T + ' с); вибух через ' + BOMB_TIME + ' с або ' + L('special') + ' — підірвати. Тікай подалі!');
  else if (h.throwSel === 'mine') tipOnce(h, 'Міна: ' + L('fire') + ' — закласти попереду (' + MINE_PLACE_T + ' с), ' + L('slot1') + ' — зброя');
  else if (h.throwSel) tipOnce(h, HAND_NAMES[h.throwSel] + ' в руці: ' + L('fire') + ' — кинути (без прицілу — якнайдалі), ' + L('aim') + ' — під кутом, ' + L('slot1') + ' — зброя');
  else if (!was && !throwCount(h, 'grenade') && !throwCount(h, 'molotov')) tipOnce(h, 'Гранат і коктейлів немає');
}
// вогонь із предметом у руці
function handItemFire(h, c, dt) {
  if (h.throwSel === 'bazooka') { bazookaInput(h, c, dt); return; }
  if (h.throwSel === 'mine') { startPlaceMine(h); h.fireLock = true; return; }
  if (h.throwSel === 'bomb') { startPlantBomb(h); h.fireLock = true; return; }
  if (!h.aiming) h.aimA = -Math.PI / 4; // не цілячись — під 45°, найдальша траєкторія
  throwSelected(h); h.fireLock = true;
}
// ---------- Базука: кут і сила (тримати — сила, відпустити — постріл) або точка прильоту ----------
const ROCKET_MAX = 3, ROCKET_G = 520, ROCKET_V0 = 280, ROCKET_V1 = 980, BAZ_CHARGE = 1.3;
function bazookaInput(h, c, dt) {
  if (h.rocketCd > 0) h.rocketCd -= dt;
  if (!(h.rockets > 0) || h.hidden || h.vehicle) { h.bzCharge = 0; return; }
  if (h.bzPoint && h.aiming) { // точка прильоту: ракета сама летить туди
    if (c.pressed('fire') && !(h.rocketCd > 0) && !h.fireLock) { const s = rocketSolve(h, h.bzMark.x, h.bzMark.y); fireRocket(h, s.a, s.v); }
    return;
  }
  if (c.held('fire') && !h.fireLock && !(h.rocketCd > 0)) {
    h.bzCharge = (h.bzCharge || 0) + dt;
    if (h.bzCharge >= BAZ_CHARGE) bazookaRelease(h, c);
  } else if (h.bzCharge > 0) bazookaRelease(h, c);
}
function bazookaRelease(h, c) {
  const k = clamp(h.bzCharge / BAZ_CHARGE, 0, 1);
  h.bzCharge = 0;
  if (!h.aiming && c.cur.aimAngle !== undefined) setAimWorld(h, c.cur.aimAngle);
  fireRocket(h, aimWorld(h), ROCKET_V0 + (ROCKET_V1 - ROCKET_V0) * k);
}
// маркер точки прильоту: стрілки рухають його (людина стоїть)
function bazookaMarker(h, c, dt) {
  if (!h.bzMark) h.bzMark = { x: h.x + h.facing * 320, off: 0 };
  const mx = (c.held('right') ? 1 : 0) - (c.held('left') ? 1 : 0), my = (c.held('down') ? 1 : 0) - (c.held('up') ? 1 : 0);
  h.bzMark.x = clamp(h.bzMark.x + mx * 420 * dt, h.x - 1400, h.x + 1400);
  h.bzMark.off = clamp((h.bzMark.off || 0) + my * 260 * dt, -600, 0); // ↑ — вище над землею (вікно, дрон), ↓ — назад до землі
  h.bzMark.y = landSurface(h.bzMark.x, G.W.ground ? gAt(G.W, h.bzMark.x) - 40 : h.y) - 2 + h.bzMark.off; // маркер іде по рельєфу
  h.facing = h.bzMark.x >= h.x ? 1 : -1;
  setAimWorld(h, rocketSolve(h, h.bzMark.x, h.bzMark.y).a);
}
// кут і швидкість, щоб влучити в точку (низька дуга; не дістає — 45° на повну)
function rocketSolve(h, tx, ty) {
  const p = handPos(h), dx = tx - p.x, dy = p.y - ty, g = ROCKET_G, X = Math.abs(dx);
  for (let v = 380; v <= ROCKET_V1; v += 40) {
    const disc = v * v * v * v - g * (g * X * X + 2 * dy * v * v);
    if (disc < 0) continue;
    const th = Math.atan((v * v - Math.sqrt(disc)) / (g * X || 1));
    return { a: dx >= 0 ? -th : Math.PI + th, v };
  }
  return { a: dx >= 0 ? -Math.PI / 4 : Math.PI + Math.PI / 4, v: ROCKET_V1 };
}
function fireRocket(h, ang, spd) {
  if (!(h.rockets > 0)) return;
  const p = handPos(h);
  h.rockets--; h.rocketCd = 1.1; h.fireLock = true; h.reveal = 2;
  (G.rockets || (G.rockets = [])).push({ x: p.x + Math.cos(ang) * 20, y: p.y + Math.sin(ang) * 20, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, owner: h, t: 0 });
  for (let i = 0; i < 8; i++) G.parts.push({ type: 'smoke', x: p.x - Math.cos(ang) * 22, y: p.y - Math.sin(ang) * 22, vx: -Math.cos(ang) * rand(60, 160) + rand(-30, 30), vy: -Math.sin(ang) * rand(60, 160) + rand(-30, 10), life: 1.2, max: 1.2, size: rand(8, 14), light: true });
  Sfx.noise_(0.45, 0.4, 500, 'lowpass');
  if (!h.rockets) { h.throwSel = nextThrow(h, 'bazooka', true); h.bzPoint = false; }
}
function updateRockets(dt) {
  if (!G.rockets || !G.rockets.length) return;
  const W = G.W;
  for (const r of G.rockets) {
    r.t += dt;
    r.vy += ROCKET_G * dt;
    const steps = Math.max(1, Math.ceil(Math.hypot(r.vx, r.vy) * dt / 6));
    let hit = null, hd = null;
    for (let s = 0; s < steps && !hit; s++) {
      r.x += r.vx * dt / steps; r.y += r.vy * dt / steps;
      if (r.x < 0 || r.x > W.width || r.t > 9) { r.dead = true; break; }
      if (pointSolid(W, r.x, r.y, solidsNear(W, r.x - 4, r.x + 4)) || dirtNormal(W, r.x, r.y, 2)) { hit = 'wall'; break; }
      for (const d of G.drones) if (!d.dead && dist(r.x, r.y, d.x, d.y) < DRONE_R + 5 && !ally(r.owner, d)) { hit = 'drone'; hd = d; break; }
      if (!hit) for (const h of G.humans) {
        if (h.dead || h.saved || covered(h) || (h === r.owner && r.t < 0.25)) continue;
        if (rectDist(r.x, r.y, humanRect(h)) < 3) { hit = 'h'; break; }
      }
      if (!hit) for (const v of W.vehicles) if (!v.dead && rectDist(r.x, r.y, vehRect(v)) < 2) { hit = 'v'; break; }
      if (!hit && G.ugvs) for (const u of G.ugvs) if (!u.dead && rectDist(r.x, r.y, ugvRect(u)) < 2) { hit = 'u'; break; }
    }
    if (RND() < 0.8) G.parts.push({ type: 'smoke', x: r.x - r.vx * 0.02, y: r.y - r.vy * 0.02, vx: rand(-10, 10), vy: rand(-20, 0), life: 0.9, max: 0.9, size: rand(5, 9), light: true });
    if (!hit) continue;
    r.dead = true;
    G.blastBy = r.owner ? r.owner.player : null;
    SND_SRC = { x: r.x, y: r.y };
    if (hd) shootDownDrone(hd, r.owner);
    explosion(r.x, r.y, 85, 95);
    G.blastBy = null;
  }
  G.rockets = G.rockets.filter((r) => !r.dead);
}
// ---------- Міни: розмінувати (у рюкзак) і закласти ----------
const DEMINE_T = 4, MINE_PLACE_T = 2.5;
function nearMine(h) {
  if (h.vehicle || h.hidden || !h.onGround) return null;
  return G.mines.find((m) => m.arm <= 0 && Math.abs(m.x - h.x) < MINE_TRIGGER + 32 && Math.abs(m.y - h.y) < 26) || null;
}
function startDemine(h, mi) {
  if (packUsed(h) >= PACK_CAP) { tipOnce(h, 'Рюкзак повний — міну нікуди покласти'); return; }
  h.working = { kind: 'demine', t: 0, dur: DEMINE_T * (h.stance === 'stand' ? 1.5 : 1), mine: mi }; h.vx = 0;
  feed(h.player.name + ' розміновує…', '#c9a227');
}
function startPlaceMine(h) {
  if (!(h.mines > 0) || !h.onGround || h.hidden || h.vehicle || h.working) return;
  const x = clamp(h.x + h.facing * (MINE_TRIGGER + 16), 20, G.W.width - 20);
  if (pipeAt(G.W, x, h.y) && !pipeAt(G.W, x, gAt(G.W, x))) { /* у тунелі — на підлогу тунелю */ }
  h.working = { kind: 'mineset', t: 0, dur: MINE_PLACE_T, x, y: landSurface(x, h.y - 20) }; h.vx = 0;
}
function throwSelected(h) { if (h.throwSel === 'molotov') throwMolotov(h, aimWorld(h)); else throwGrenade(h, aimWorld(h)); }
// коктейль Молотова: розбивається об будь-що й розливає вогонь
const MOLOTOV_MAX = 3, FIRE_T = 7, FIRE_DPS = 22;
function throwMolotov(h, ang) {
  if (!(h.molotovs > 0)) { tipOnce(h, 'Коктейлів немає'); return; }
  if (h.canister || h.carry) { tipOnce(h, 'Руки зайняті'); return; }
  if (h.grenadeCd > 0) return;
  const a = ang != null ? ang : throwAngle(h), p = handPos(h);
  h.molotovs--; h.grenadeCd = 0.8;
  G.throws.push({ kind: 'molotov', x: p.x, y: p.y, vx: Math.cos(a) * GRENADE_SPD + h.vx * 0.3, vy: Math.sin(a) * GRENADE_SPD, rot: 0, spin: rand(-12, 12), owner: h });
  feed(h.player.name + ': коктейль Молотова!', '#ff8a3a');
  Sfx.click();
}
// вогонь на землі: смуга полум'я, що пече всіх, хто в ній (людей, техніку)
// де може горіти трава: поверхня, не голий ґрунт вирви, не рів, не під землею
function grassAt(x) {
  const W = G.W;
  if (x < 20 || x > W.width - 20) return false;
  if ((W.craters || []).some((q) => x > q.a && x < q.b)) return false;
  if (W.ditches.some((d) => x > d.a - 6 && x < d.b + 6)) return false;
  if (W.decor.some((d) => d.type === 'road' && x > d.x && x < d.x + d.w)) return false;
  return true;
}
const FIRE_SPREAD = 0.3, FIRE_GEN = 7, FIRE_MAX = 40; // шанс за с на кожен бік, скільки «перескоків», ліміт вогнищ
function startFire(x, y, w, t, player, gen) {
  const W = G.W, gy = landSurface(x, y - 6);
  (G.fires || (G.fires = [])).push({ x, y: gy, w, t, max: t, player, seed: Math.random() * 100, gen: gen || 0 });
  for (let i = 0; i < 16; i++) G.parts.push({ type: 'spark', x: x + rand(-w / 2, w / 2), y: gy - rand(0, 20), vx: rand(-120, 120), vy: rand(-260, -60), life: rand(0.3, 0.7), max: 0.7 });
  Sfx.noise_(0.5, 0.3, 700, 'lowpass');
  // кущі в полум'ї згоряють
  for (const b of W.bushes) if (b.x < x + w / 2 && b.x + b.w > x - w / 2 && Math.abs((b.y || gy) - gy) < 40) b.burnt = true;
}
function updateFires(dt) {
  if (!G.fires || !G.fires.length) return;
  const born = [];
  for (const f of G.fires) {
    f.t -= dt;
    const k = Math.min(1, f.t / 1.5), half = f.w / 2;
    // суха трава поруч займається — вогонь повзе далі (на поверхні, не в ямі)
    const surf = Math.abs(f.y - gAt(G.W, f.x)) < 8;
    if (surf && f.gen < FIRE_GEN && f.t > 1.5 && G.fires.length + born.length < FIRE_MAX) for (const s of [-1, 1]) {
      if (RND() > dt * FIRE_SPREAD) continue;
      const nx = f.x + s * (half + rand(20, 45));
      if (!grassAt(nx) || G.fires.concat(born).some((o) => Math.abs(o.x - nx) < o.w / 2 + 18)) continue;
      born.push({ x: nx, y: gAt(G.W, nx), w: rand(50, 75), t: rand(4, 7), player: f.player, gen: f.gen + 1 });
    }
    // дрон низько над полум'ям — займається й вибухає
    for (const d of G.drones.slice()) {
      if (d.dead || Math.abs(d.x - f.x) > half + 6 || d.y < f.y - 55 || d.y > f.y + 10) { if (d.fireT) d.fireT = Math.max(0, d.fireT - dt); continue; }
      d.fireT = (d.fireT || 0) + dt * k;
      if (d.fireT > 0.5) { feed(d.player.name + ': дрон загорівся й вибухнув', '#ff7a2a'); d.fireT = 0; explodeDrone(d); }
    }
    if (RND() < dt * 10 * k) G.parts.push({ type: 'smoke', x: f.x + rand(-half, half), y: f.y - 20, vx: rand(-10, 10), vy: rand(-45, -20), life: 2.2, max: 2.2, size: rand(10, 18) });
    for (const h of G.humans) {
      if (h.dead || h.saved || h.vehicle || h.hidden || h.onLadder) continue;
      if (h.x < f.x - half - 6 || h.x > f.x + half + 6 || h.y < f.y - 30 || h.y > f.y + 12) continue;
      G.blastBy = f.player; hurt(h, FIRE_DPS * dt * (0.4 + 0.6 * k), 'fire'); G.blastBy = null;
      h.burnT = 0.6;
      if (!h.fireMsg || G.time - h.fireMsg > 3) { h.fireMsg = G.time; feed(h.player.name + ' горить!', '#ff7a2a'); }
    }
    for (const v of G.W.vehicles) {
      if (v.dead || Math.abs(v.x - f.x) > half + VEH[v.type].len / 2 - 10 || Math.abs(v.y - f.y) > 30) continue;
      v.burn = (v.burn || 0) + dt;
      if (v.burn > 4) { const occ = [v.driver, v.gunner].filter(Boolean); destroyVehicle(v); occ.forEach((o) => hurt(o, 40, 'blast')); feed(VEH[v.type].name + ' згоріла', '#ff7a2a'); }
    }
  }
  for (const n of born) startFire(n.x, n.y, n.w, n.t, n.player, n.gen);
  G.fires = G.fires.filter((f) => f.t > 0);
}
// вибух збиває полум'я поруч: від вогнища лишаються краї
function douseFires(x, y, radius) {
  if (!G.fires || !G.fires.length) return;
  const R0 = radius * 0.7, out = [];
  for (const f of G.fires) {
    const a = f.x - f.w / 2, b = f.x + f.w / 2;
    if (Math.abs(f.y - y) > radius || b < x - R0 || a > x + R0) { out.push(f); continue; }
    if (x - R0 - a > 20) out.push(Object.assign({}, f, { x: (a + x - R0) / 2, w: x - R0 - a }));
    if (b - (x + R0) > 20) out.push(Object.assign({}, f, { x: (x + R0 + b) / 2, w: b - (x + R0), seed: f.seed + 7 }));
    for (let i = 0; i < 6; i++) G.parts.push({ type: 'smoke', x: rand(Math.max(a, x - R0), Math.min(b, x + R0)), y: f.y - 10, vx: rand(-30, 30), vy: rand(-60, -20), life: 1.6, max: 1.6, size: rand(12, 20), light: true });
  }
  G.fires = out;
}
// куди полетить граната: точки дуги (та сама фізика, що й у кидка)
function grenadePath(h) {
  const a = aimWorld(h), p = handPos(h), W = G.W, pts = [{ x: p.x, y: p.y }];
  let x = p.x, y = p.y, vx = Math.cos(a) * GRENADE_SPD + h.vx * 0.3, vy = Math.sin(a) * GRENADE_SPD;
  const dt = 1 / 60;
  for (let i = 0; i < 150; i++) {
    vy += THROW_G * dt; vx *= Math.exp(-0.15 * dt);
    const nx = x + vx * dt, ny = y + vy * dt;
    if (nx < 5 || nx > W.width - 5 || pointSolid(W, nx, ny, solidsNear(W, nx - 4, nx + 4))) { pts.push({ x, y, end: true }); return pts; }
    x = nx; y = ny; if (i % 2) pts.push({ x, y });
  }
  pts.push({ x, y }); return pts;
}
function throwCarry(h) {
  const T = PROP_TYPES[h.carry], a = throwAngle(h), p = handPos(h);
  G.throws.push({ kind: 'prop', type: h.carry, x: p.x, y: p.y, vx: Math.cos(a) * T.spd + h.vx * 0.3, vy: Math.sin(a) * T.spd, rot: 0, spin: rand(-12, 12), owner: h });
  h.carry = null; h.fireCd = 0.35;
  Sfx.noise_(0.12, 0.08, 900, 'bandpass');
}
function throwGrenade(h, ang) {
  if (h.grenades <= 0) { tipOnce(h, 'Гранат немає'); return; }
  if (h.canister || h.carry) { tipOnce(h, 'Руки зайняті'); return; }
  if (h.grenadeCd > 0) return;
  const a = ang != null ? ang : throwAngle(h), p = handPos(h);
  h.grenades--; h.grenadeCd = 0.8;
  G.throws.push({ kind: 'grenade', x: p.x, y: p.y, vx: Math.cos(a) * GRENADE_SPD + h.vx * 0.3, vy: Math.sin(a) * GRENADE_SPD, rot: 0, spin: rand(-10, 10), fuse: GRENADE_FUSE, owner: h });
  feed(h.player.name + ': граната!', '#c9a227');
  Sfx.click();
}
// вхід у схованку біля точки (бліндаж, нора, вихід тунелю)
function hideAtPoint(x, y) {
  for (const sp of G.W.hides) {
    if (sp.ruined) continue;
    if (sp.type === 'pipe') continue; // у тунель граната залітає сама — він порожній простір
    if (dist(x, y, sp.x, sp.y - 5) < 24) return { sp, x: sp.x, y: sp.y, name: sp.type === 'bunker' ? 'бліндаж' : 'нору' };
  }
  return null;
}
// вибух гранати всередині схованки: тим, хто там, — дуже погано; схованка пошкоджена
function grenadeInside(th) {
  const it = th.inside, sp = it.sp;
  explosionFx(it.x, it.y - 6, 45, 45);
  Sfx.boom(false);
  G.blastBy = th.owner ? th.owner.player : null;
  for (const h of G.humans) {
    if (h.dead || h.hidden !== sp) continue;
    hurt(h, 120, 'blast');
  }
  G.blastBy = null;
  if (sp.hp) { sp.hp--; if (sp.hp <= 0) ruinHide(sp); }
}
function grenadeBlast(th) {
  if (th.inside) { grenadeInside(th); return; }
  const x = th.x, y = th.y;
  G.blastBy = th.owner ? th.owner.player : null;
  explosion(x, y, GRENADE_POWER, GRENADE_R);
  G.blastBy = null;
  for (const d of G.drones.slice()) {
    if (dist(x, y, d.x, d.y) > GRENADE_DRONE_R || ally(th.owner, d)) continue;
    if (d.hp > 3) d.hp -= 3; else shootDownDrone(d, th.owner);
  }
}
// влучання предметом у дрон: збиває (броньований — втрачає 2 «життя»)
function propHitsDrone(th, d) {
  if (d.hp > 2) { d.hp -= 2; Sfx.tone(900, 0.05, 0.08); }
  else { feed(th.owner.player.name + ' збив дрон: ' + PROP_TYPES[th.type].name.toLowerCase() + '!', '#56ccf2'); shootDownDrone(d, th.owner); }
}
function breakProp(th) {
  const col = th.type === 'jar' ? ['#9fc98a', '#5f8f3a', '#d8e6c8'] : ['#333', '#6a6a6a', '#9ad'];
  for (let i = 0; i < 10; i++) G.parts.push({ type: 'debris', x: th.x, y: th.y - 3, vx: rand(-160, 160), vy: rand(-220, -40), life: rand(0.5, 0.9), max: 0.9, col: pick(col) });
  Sfx.noise_(0.15, 0.12, 3000, 'highpass');
}
function updateThrows(dt) {
  const W = G.W;
  for (let i = G.throws.length - 1; i >= 0; i--) {
    const th = G.throws[i];
    if (th.kind === 'grenade' && (th.fuse -= dt) <= 0) { G.throws.splice(i, 1); grenadeBlast(th); continue; }
    if (th.kind === 'molotov' && th.smash) { G.throws.splice(i, 1); breakProp({ type: 'jar', x: th.x, y: th.y }); startFire(th.x, th.y, 80, FIRE_T, th.owner && th.owner.player); continue; }
    if (th.kind === 'molotov' && th.age > 0.12) for (const o of G.humans) if (!o.dead && o !== th.owner && !o.vehicle && !o.hidden && rectDist(th.x, th.y, humanRect(o)) < 3) th.smash = true;
    // граната, що котиться чи падає біля входу в схованку, залітає всередину
    th.age = (th.age || 0) + dt;
    if (th.kind === 'grenade' && !th.inside && Math.hypot(th.vx, th.vy) < 380 && th.age > 0.35) {
      const into = hideAtPoint(th.x, th.y);
      if (into) {
        th.inside = into; th.rest = true; th.x = into.x; th.y = into.y;
        feed('Граната залетіла в ' + into.name + '!', '#c9a227');
      }
    }
    if (th.rest) continue;
    th.vy += THROW_G * dt; th.vx *= Math.exp(-0.15 * dt); th.rot += th.spin * dt;
    const steps = Math.max(1, Math.ceil((Math.hypot(th.vx, th.vy) * dt) / 5));
    let gone = false;
    for (let s = 0; s < steps && !gone; s++) {
      const px = th.x, py = th.y;
      th.x += (th.vx * dt) / steps; th.y += (th.vy * dt) / steps;
      if (th.x < 5 || th.x > W.width - 5) { gone = true; break; }
      if (!th.hitDrone) for (const d of G.drones) {
        if (dist(th.x, th.y, d.x, d.y) > DRONE_R + 6 || ally(th.owner, d)) continue;
        th.hitDrone = true;
        if (th.kind === 'molotov') { th.smash = true; if (d.hp > 1) d.hp--; else shootDownDrone(d, th.owner); }
        else if (th.kind === 'grenade') { th.vx *= 0.3; th.vy = Math.abs(th.vy) * 0.2; }
        else { propHitsDrone(th, d); th.vx *= -0.3; th.vy = 60; }
        break;
      }
      const list = solidsNear(W, th.x - 4, th.x + 4);
      if (!pointSolid(W, th.x, th.y, list)) continue;
      // удар об поверхню
      const hitX = pointSolid(W, th.x, py, list), hitY = pointSolid(W, px, th.y, list);
      th.x = px; th.y = py;
      if (th.kind === 'molotov') { th.smash = true; break; }
      if (th.kind === 'prop') {
        if (PROP_TYPES[th.type].breaks) breakProp(th);
        else { W.props.push({ type: th.type, x: th.x, y: landSurface(th.x, th.y - 4) }); Sfx.tone(160, 0.05, 0.08); }
        gone = true; break;
      }
      // граната відскакує й котиться
      if (hitY || !hitX) { th.vy = -th.vy * 0.3; th.vx *= 0.6; } else th.vx = -th.vx * 0.4;
      if (Math.hypot(th.vx, th.vy) < 50) { th.rest = true; th.y = landSurface(th.x, th.y - 4) - 3; }
      break;
    }
    if (gone) G.throws.splice(i, 1);
  }
}

// ---------- Укріплення будівлі ----------
function bldUnder(h) {
  const b = buildingAt(h.x, h.y);
  if (b) return b;
  // на даху — і в стрибку над ним (до ~1,5 висоти стрибка)
  for (const x of G.W.backs) if (!x.ruined && h.x > x.x && h.x < x.x + x.w && h.y < x.y - 14 + 5 && h.y > x.y - 14 - 140) return x;
  return null;
}
function uncovered(lo, hi, segs, min) {
  segs.sort((a, b) => a[0] - b[0]);
  const out = [];
  let cur = lo;
  for (const [a, b] of segs) {
    if (b <= cur) continue;
    if (a > cur) out.push([cur, Math.min(a, hi)]);
    cur = Math.max(cur, b);
    if (cur >= hi) break;
  }
  if (cur < hi) out.push([cur, hi]);
  return out.filter(([a, b]) => b - a >= min);
}
// отвори будівлі: вікна й діри в бічних стінах, проломи в даху й перекриттях
function bldGaps(b) {
  const W = G.W, g = b.y + b.h, FH = b.fh || FLOOR_H, list = solidsNear(W, b.x - 2, b.x + b.w + 2), gaps = [];
  for (const side of [-1, 1]) {
    const wx = side < 0 ? b.x : b.x + b.w - BT, cx = wx + BT / 2;
    for (let k = 0; k < b.floors; k++) {
      const yb = g - k * FH, top = yb - FH;
      const segs = list.filter((s) => !s.thin && s.x <= cx && s.x + s.w >= cx && s.y < yb && s.y + s.h > top).map((s) => [s.y, s.y + s.h]);
      for (const [y0, y1] of uncovered(top, yb, segs, 12)) gaps.push({ kind: 'side', side, x: wx, y: y0, w: BT, h: y1 - y0, k, door: k === 0 && y1 >= yb - 1 });
    }
  }
  const ry = b.y - 7;
  const rsegs = list.filter((s) => !s.thin && s.y <= ry && s.y + s.h >= ry).map((s) => [s.x, s.x + s.w]);
  for (const [x0, x1] of uncovered(b.x, b.x + b.w, rsegs, 12)) gaps.push({ kind: 'roof', x: x0, y: b.y - 14, w: x1 - x0, h: 14 });
  for (let k = 1; k < b.floors; k++) {
    const y = g - k * FH;
    const fsegs = list.filter((s) => s.y <= y + 5 && s.y + s.h >= y + 5).map((s) => [s.x, s.x + s.w]);
    for (const [x0, x1] of uncovered(b.x + BT, b.x + b.w - BT, fsegs, 12)) if (!b.open || !b.open.some((o) => o.k === k && x0 > o.a - 12 && x1 < o.b + 12)) gaps.push({ kind: 'floor', x: x0, y, w: x1 - x0, h: 10, k });
  }
  return gaps;
}
// отвір, до якого людина дотягується (для фанери — без дверей першого поверху)
function nearGap(h, b, mount) {
  let best = null, bd = 1e9;
  for (const gp of bldGaps(b)) {
    let d = 1e9;
    if (gp.kind === 'side') {
      // дверний отвір першого поверху — фанерні двері (людина пройде, дрон ні)
      // вікно з вогневою позицією не забиваємо — гвинтівка стріляє крізь нього
      if (!mount && G.W.mounts.some((m) => Math.abs(m.x - (gp.x + BT / 2)) < 30 && m.y > gp.y && m.y - 40 < gp.y + gp.h)) continue;
      const dx = Math.abs(h.x - (gp.x + BT / 2));
      if (dx < 40 && gp.y < h.y - 4 && gp.y + gp.h > h.y - 60) d = dx;
    } else if (mount) continue;
    else {
      const inX = (m) => h.x > gp.x - m && h.x < gp.x + gp.w + m;
      const dx = Math.max(0, gp.x - h.x, h.x - gp.x - gp.w);
      if (gp.kind === 'roof') {
        if ((Math.abs(h.y - gp.y) < 6 && inX(30)) || (Math.abs(h.y - (b.y + (b.fh || FLOOR_H))) < 6 && inX(10))) d = dx + 5;
      } else if ((Math.abs(h.y - gp.y) < 6 && inX(30)) || (Math.abs(h.y - (gp.y + (b.fh || FLOOR_H))) < 6 && inX(10))) d = dx + 5;
    }
    if (d < bd) { bd = d; best = gp; }
  }
  return best;
}
function fortTarget(h) {
  const b = bldUnder(h);
  if (!b) return null;
  // командний режим: латає власник (без сітки), інакше — після сітки
  if (isTeam() ? !hideOwnedBy(b, h.player.team) : !b.net) return null;
  const gp = nearGap(h, b, false);
  return gp ? { b, gp } : null;
}
function mountTarget(h) {
  const b = buildingAt(h.x, h.y);
  if (!b || !h.onGround) return null;
  if (isTeam() && !hideOwnedBy(b, h.player.team)) return null;
  const gp = nearGap(h, b, true);
  if (!gp) return null;
  const sill = h.y - (gp.y + gp.h); // висота підвіконня над підлогою
  if (gp.y > h.y - 30 || sill > 58) return { b, gp, bad: 'Отвір зависоко для кулемета' };
  const gy = Math.max(38, Math.min(sill + 10, 64)); // кулемет — трохи вище підвіконня
  if ((b.mounts || 0) >= MOUNTS_PER_BLD) return { b, gp, bad: 'У будівлі вже ' + MOUNTS_PER_BLD + ' вогневі позиції' };
  const x = gp.side < 0 ? gp.x + BT + 12 : gp.x - 12;
  if (G.W.mounts.some((m) => Math.abs(m.x - x) < 30 && Math.abs(m.y - h.y) < 20) || G.humans.some((o) => o !== h && o.working && o.working.kind === 'mount' && Math.abs(o.working.x - x) < 30 && Math.abs(o.working.y - h.y) < 20)) return { b, gp, bad: 'Тут уже є вогнева позиція' };
  return { b, gp, x, gy };
}
// латати можна скільки завгодно; великий пролом — частинами по 120 px біля людини
function startPly(h, t) {
  const gp = t.gp;
  let seg = { x: gp.x, y: gp.y, w: gp.w, h: gp.h };
  if (gp.kind !== 'side' && gp.w > 120) seg = { x: clamp(h.x - 60, gp.x, gp.x + gp.w - 120), y: gp.y, w: 120, h: gp.h };
  h.working = { kind: 'ply', t: 0, dur: PLY_TIME, b: t.b, gp, seg };
  h.vx = 0;
}
function startMount(h, t) {
  if (t.bad) { tipOnce(h, t.bad); return; }
  h.working = { kind: 'mount', t: 0, dur: MOUNT_TIME, b: t.b, gp: t.gp, x: t.x, y: h.y, gy: t.gy };
  h.vx = 0;
}
function tickWork(h, c, dt) {
  const D = h.working, W = G.W;
  if (c.axisX || c.pressed('up') || (c.pressed('down') && D.kind !== 'down') || c.pressed('fire')) { h.working = null; tipOnce(h, 'Роботу перервано'); return; }
  D.t += dt; h.anim += dt * 6;
  if (D.kind === 'down') {
    h.digT = 0.2; digDirt(h.x + D.dir * 12, h.y);
    if (D.t >= D.dur) { h.working = null; buildDigDown(h, D); Sfx.click(); }
    return;
  }
  if (D.kind === 'bombset') { h.vx = 0; if (D.t < D.dur) return; h.working = null; plantCharge(h); Sfx.click(); return; }
  if (D.kind === 'demine' || D.kind === 'mineset') {
    h.vx = 0;
    if (D.kind === 'demine' && !G.mines.includes(D.mine)) { h.working = null; return; } // уже вибухнула чи забрали
    if (D.t < D.dur) return;
    h.working = null;
    if (D.kind === 'demine') {
      G.mines = G.mines.filter((m) => m !== D.mine);
      h.mines = (h.mines || 0) + 1;
      feed(h.player.name + ' розмінував міну — вона в рюкзаку (' + h.mines + ')', '#c9a227');
    } else if (h.mines > 0) {
      h.mines--;
      G.mines.push({ x: D.x, y: D.y + 3, arm: 3, seed: Math.random() * 10, player: h.player, hand: true });
      feed(h.player.name + ' заклав міну', '#c9a227');
      if (!h.mines) h.throwSel = nextThrow(h, 'mine', true);
    }
    Sfx.click();
    return;
  }
  if (D.kind === 'kit' || D.kind === 'ditch' || D.kind === 'bridge' || D.kind === 'fill') {
    h.digT = D.kind === 'kit' ? 0 : 0.2;
    if (D.kind !== 'kit') digDirt(h.x + h.facing * 14, h.y);
    else if (RND() < dt * 8) G.parts.push({ type: 'spark', x: D.v.x + rand(-20, 20), y: D.v.y - 20, vx: rand(-60, 60), vy: rand(-90, -20), life: 0.25, max: 0.25 });
    if (D.t < D.dur) return;
    h.working = null;
    if (D.kind === 'kit') {
      if (D.v.dead || !h.kit) return;
      if (D.kit === 'cage') D.v.cageHp = 3; else D.v.ram = true;
      h.kit = null;
      feed(h.player.name + ' встановив на ' + VEH[D.v.type].name.toLowerCase() + ': ' + KIT_NAMES[D.kit], '#c9a36a');
    } else if (D.kind === 'ditch') buildDitch(h, D);
    else if (D.kind === 'fill') fillDitch(h, D.d);
    else if (!bridgeOk(D.d)) buildBridge(h, D.d);
    Sfx.click();
    return;
  }
  if (D.kind === 'tdoor') {
    if (RND() < dt * 6) Sfx.tone(520, 0.03, 0.06);
    if (D.t >= D.dur) { h.working = null; buildTunnelDoor(h, D); Sfx.click(); }
    return;
  }
  if (D.kind === 'fort') {
    h.digT = 0.2;
    digDirt(h.x + h.facing * 12, h.y);
    if (D.t >= D.dur) { h.working = null; buildFort(h, D); }
    return;
  }
  if (RND() < dt * 6) Sfx.tone(D.kind === 'ply' ? 520 : 300, 0.03, 0.06);
  if (D.t < D.dur) return;
  h.working = null;
  const gp = D.gp;
  if (D.kind === 'ply') {
    // отвір міг змінитися (вибух) — перевіряємо, що він ще є
    if (!bldGaps(D.b).some((x) => x.kind === gp.kind && Math.abs(x.x - gp.x) < 3 && Math.abs(x.y - gp.y) < 3)) return;
    const sg = D.seg || gp;
    addSolid(W, { type: 'plywood', x: sg.x, y: sg.y, w: sg.w, h: sg.h, hp: gp.door ? 2 : 1, thin: gp.kind === 'floor', door: !!gp.door, bld: D.b });
    buildBuckets(W);
    feed(h.player.name + (gp.door ? ' поставив фанерні двері — людина пройде, дрон ні' : ' залатав ' + (gp.kind === 'side' ? 'вікно' : 'пролом') + ' фанерою'), '#c9a36a');
  } else {
    if ((D.b.mounts || 0) >= MOUNTS_PER_BLD || W.mounts.some((m) => Math.abs(m.x - D.x) < 30 && Math.abs(m.y - D.y) < 20)) return;
    W.mounts.push({ x: D.x, y: D.y, dir: gp.side, ammo: MOUNT_AMMO, b: D.b, user: null, gy: D.gy || 38 });
    D.b.mounts = (D.b.mounts || 0) + 1;
    feed(h.player.name + (gp.door ? ' поставив станковий кулемет на виході' : ' поставив станковий кулемет у вікні'), '#c9a36a');
  }
  Sfx.click();
}
// ---------- Вогнева позиція: окопчик із бруствером із мішків ----------
// Відносно безпечна від піхоти: тіло нижче землі, спереду мішки; цілячись, людина стає на сходинку й стріляє через бруствер.
const FORT_W = 56, FORT_D = 26, FORT_BAG = 15, FORT_TIME = 4;
function canFortHere(h) {
  const W = G.W, x = h.x;
  if (h.vehicle || h.hidden || !h.onGround || h.canister || h.carry || h.mount) return false;
  if (Math.abs(h.y - gAt(W, x)) > 3 || x < 120 || x > W.width - 120) return false;
  if (Math.abs(gAt(W, x - 30) - gAt(W, x + 30)) > 14) return false; // надто крутий схил
  if (W.pipes.some((sp) => x > sp.x0 - 40 && x < sp.x1 + 40)) return false; // над тунелем — ні
  if (rockIn(x - 40, x + 40)) return false;
  if (W.hides.some((sp) => sp.type !== 'pipe' && Math.abs(sp.x - x) < 70)) return false;
  if (W.covers.some((c) => c.type === 'trench' && x > c.x - 50 && x < c.x + c.w + 50)) return false;
  if (W.vehicles.some((v) => Math.abs(v.x - x) < 80)) return false;
  if (W.pads.some((p) => Math.abs(p.x - x) < 60) || (W.shelter && Math.abs(W.shelter.x - x) < 160)) return false;
  return !solidsNear(W, x - 50, x + 50).some((s) => s.x < x + 44 && s.x + s.w > x - 44 && s.y < h.y + 2 && s.y + s.h > h.y - 60);
}
function startFort(h) {
  h.working = { kind: 'fort', t: 0, dur: FORT_TIME, x: h.x, dir: h.facing };
  h.vx = 0;
}
function buildFort(h, D) {
  const W = G.W, x = D.x, dir = D.dir, x0 = x - FORT_W / 2, x1 = x + FORT_W / 2, rim = minGround(W, x0, x1);
  // рівне дно на FORT_D нижче найвищої точки: пригнутий повністю за бруствером
  for (let i = Math.max(0, Math.floor(x0 / GS)); i <= Math.min(W.ground.length - 1, Math.ceil(x1 / GS)); i++) {
    const e = Math.min(i * GS - x0, x1 - i * GS);
    W.ground[i] = Math.max(W.ground[i], rim + FORT_D * clamp(e / 12, 0, 1));
  }
  W.solids.push({ type: 'sandbag', x: dir > 0 ? x1 - 4 : x0 - 14, y: rim - FORT_BAG, w: 18, h: FORT_BAG + 8, hp: 3, fort: true });
  W.covers.push({ type: 'trench', x: x0 + 4, w: FORT_W - 8, y: rim - FORT_BAG, h: FORT_BAG + FORT_D + 4, fort: true });
  (W.forts || (W.forts = [])).push({ x, dir });
  buildBuckets(W); cavDirty(W);
  for (const pk of W.pickups) if (pk.x > x0 - 4 && pk.x < x1 + 4) pk.y = surfaceY(W, pk.x);
  for (const pr of W.props) if (pr.x > x0 - 4 && pr.x < x1 + 4) pr.y = surfaceY(W, pr.x);
  for (const mi of G.mines) if (mi.x > x0 - 4 && mi.x < x1 + 4) mi.y = gAt(W, mi.x);
  for (const o of G.humans) if (!o.vehicle && !o.hidden && o.x > x0 - 4 && o.x < x1 + 4 && o.onGround) o.onGround = false; // осідають у яму
  feed(h.player.name + ' облаштував вогневу позицію', '#c9a36a');
}
function nearMount(h) {
  for (const m of G.W.mounts) if (!m.user && Math.abs(m.x - h.x) < 24 && Math.abs(m.y - h.y) < 12) return m;
  return null;
}
function useMount(h, m) {
  m.user = h; h.mount = m; h.x = m.x; h.y = m.y; h.facing = m.dir; h.aimA = -0.1; h.stance = 'stand';
  if (h.carry) dropCarry(h);
  Sfx.click();
}
function leaveMount(h) {
  if (h.mount) h.mount.user = null;
  h.mount = null; h.aiming = false;
}
function mountMuzzle(h) {
  const m = h.mount, a = aimWorld(h);
  return { x: m.x + Math.cos(a) * 22, y: m.y - (m.gy || 38) + Math.sin(a) * 22 };
}
function humanOnMount(h, c, dt) {
  const m = h.mount;
  h.x = m.x; h.y = m.y; h.vx = 0; h.vy = 0; h.stance = 'stand'; h.onGround = true; h.aiming = true;
  if (c.cur.aimAngle !== undefined) setAimWorld(h, c.cur.aimAngle);
  else h.aimA += ((c.held('down') ? 1 : 0) - (c.held('up') ? 1 : 0)) * 1.2 * dt;
  h.facing = m.dir;
  h.aimA = clamp(h.aimA, AIM_SECTOR.mount[0], AIM_SECTOR.mount[1]);
  backpackInput(h, c);
  if (c.pressed('special')) activateReb(h);
  if (c.held('fire') && h.fireCd <= 0) {
    if (m.ammo > 0) { const mz = mountMuzzle(h); fireWeapon(h, mz.x, mz.y, 'mrifle', aimWorld(h), false, 'mount'); h.fireCd = WEAPONS.mrifle.rate; m.ammo--; }
    else if (c.pressed('fire')) tipOnce(h, 'Набої кулемета скінчилися');
  }
  if (c.pressed('interact') || c.axisX === -m.dir) leaveMount(h);
  checkShelter(h);
}
// вибух ламає станкові гвинтівки поруч (фанеру ламає damageCovers через hp)
function damageFort(x, y, power) {
  const W = G.W, r = power >= 100 ? 50 : 36;
  W.mounts = W.mounts.filter((m) => {
    if (dist(x, y, m.x, m.y - 30) > r) return true;
    if (m.user) leaveMount(m.user);
    if (m.b) m.b.mounts = Math.max(0, (m.b.mounts || 1) - 1);
    for (let i = 0; i < 8; i++) G.parts.push({ type: 'debris', x: m.x, y: m.y - 30, vx: rand(-200, 200), vy: rand(-300, -50), life: rand(0.6, 1.1), max: 1.1, col: '#333' });
    feed('Станковий кулемет знищено', '#f2994a');
    return false;
  });
}

// ---------- Рукопашний бій ----------
// «Вогонь» без позиції впритул до ворожої людини чи дрона — удар (кулак, приклад або річ у руках)
const MELEE_REACH = 40, MELEE_CD = 0.6, MELEE_T = 0.36;
const MELEE_DMG = { shovel: 45, prop: 30 }; // лопата в кожного — нею й б'ються
function meleeTarget(h) {
  if (h.dead || h.hidden || h.vehicle || h.mount || h.canister) return null;
  let best = null, bd = MELEE_REACH;
  for (const o of G.humans) {
    if (o === h || o.dead || o.saved || covered(o) || o.vehicle || !isTeam() || allyP(o.player, h.player)) continue;
    const dx = Math.abs(o.x - h.x);
    if (dx < bd && Math.abs(o.y - h.y) < 30) { bd = dx; best = { kind: 'h', o }; }
  }
  if (best) return best;
  const hy = h.y - HUMAN_DIM[h.stance].h * 0.6;
  for (const d of G.drones) {
    if (ally(d, h)) continue;
    const dd = Math.min(dist(h.x + h.facing * 12, hy, d.x, d.y), dist(h.x + h.facing * 14, h.y - 8, d.x, d.y));
    if (dd < 30 + DRONE_R && dd < bd + DRONE_R) { bd = dd - DRONE_R; best = { kind: 'd', o: d }; }
  }
  return best;
}
// замах: удар влучає на середині руху (meleeHit), щоб анімація й шкода збігалися
function melee(h, t) {
  h.meleeCd = MELEE_CD; h.meleeT = MELEE_T; h.healT = 0;
  h.facing = Math.sign(t.o.x - h.x) || h.facing;
  h.meleePend = t; h.meleeHow = h.carry ? 'prop' : 'shovel';
  Sfx.noise_(0.12, 0.12, 900, 'bandpass'); // свист замаху
}
function meleeHit(h) {
  const t = h.meleePend; h.meleePend = null;
  const o = t.o, how = h.meleeHow || 'shovel';
  if (h.dead || o.dead || (t.kind === 'h' && (o.saved || o.vehicle || covered(o))) || (t.kind === 'd' && !G.drones.includes(o))) return;
  const hy = h.y - HUMAN_DIM[h.stance].h * 0.6;
  if (Math.abs(o.x - h.x) > MELEE_REACH + 14 || Math.abs((t.kind === 'd' ? o.y : o.y - 25) - hy) > 50) return; // відскочив — замах у повітря
  if (t.kind === 'd') {
    if (o.hp > 2) { o.hp -= 2; Sfx.tone(900, 0.05, 0.08); }
    else { feed(h.player.name + ' збив дрон ударом!', '#56ccf2'); shootDownDrone(o, h); }
  } else {
    o.lastHitBy = h.player;
    hurt(o, MELEE_DMG[how], 'melee');
    // відкидає й перериває те, що ворог робив
    o.vx = h.facing * 260; if (o.onGround) { o.vy = -140; o.onGround = false; }
    o.healT = 0; o.working = null; o.digging = null; o.aiming = false; o.climb = null; o.onLadder = false;
    if (o.mount) leaveMount(o);
    if (o.carry && Math.random() < 0.5) dropCarry(o);
  }
  const px = o.x - h.facing * 6, py = t.kind === 'd' ? o.y : o.y - 30;
  for (let i = 0; i < 8; i++) G.parts.push({ type: 'spark', x: px, y: py, vx: h.facing * rand(40, 200), vy: rand(-160, 30), life: 0.3, max: 0.3 });
  if (t.kind === 'h') for (let i = 0; i < 7; i++) G.parts.push({ type: 'debris', x: px, y: py, vx: h.facing * rand(30, 170), vy: rand(-200, -20), life: rand(0.4, 0.7), max: 0.7, col: '#8a1d16' });
  G.parts.push({ type: 'ring', x: px, y: py, life: 0.18, max: 0.18, size: 18 });
  if (how === 'shovel') Sfx.tone(240, 0.07, 0.18, 'square'); // дзвін лопати
  Sfx.noise_(0.09, 0.2, 500, 'lowpass');
  // крихка річ розбивається об ворога
  if (how === 'prop' && h.carry && PROP_TYPES[h.carry].breaks) { breakProp({ type: h.carry, x: h.x + h.facing * 14, y: h.y - 40 }); h.carry = null; }
}
