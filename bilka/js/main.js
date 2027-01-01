import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, smooth, damp, uTime, SUN } from './common.js';
import { Route, makeAcorn } from './route.js';
import { Forest } from './forest.js';
import { Squirrel } from './squirrel.js';
import { Game } from './game.js';
import { Sound } from './sound.js';
import { Voice } from './voice.js';
import { LIGHT, uTheme, uDim } from './themes.js';
import { uOff } from './trees.js';
import { Scenery } from './scenery.js';
import { Friends } from './friends.js';
import { Mini } from './mini.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, store = { get(k) { try { return localStorage.getItem('bilka.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('bilka.' + k, v); } catch { /* приватний режим */ } } };

/* ---------- сцена ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2('#cde0c0', 0); // density тут — номер місцевості, туман рахує common.js
const cam = new THREE.PerspectiveCamera(38, 1, .1, 900);
const hemi = new THREE.HemisphereLight('#e4ebe2', '#77703f', 1.6); scene.add(hemi); uDim.value = new THREE.Vector3(...LIGHT[0].dim);
const key = new THREE.DirectionalLight('#ffe2b0', 3.1), KEY = V(-4.5, 9, 6.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .022;
Object.assign(key.shadow.camera, { left: -12, right: 12, top: 10, bottom: -9, near: 1, far: 30 }); scene.add(key, key.target);
const rim = new THREE.DirectionalLight('#ffb765', 2.6); scene.add(rim, rim.target);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .32, .75, .92); composer.addPass(new RenderPass(scene, cam)); composer.addPass(bloom); composer.addPass(new OutputPass());

const route = new Route(scene), forest = new Forest(scene), scenery = new Scenery(scene), friends = new Friends(scene), sq = new Squirrel(scene, 24), sound = new Sound(), voice = new Voice(sound);

let band = { mid: 0, size: 1 }, pr = Math.min(devicePixelRatio || 1, 1.75), shells = 24;
function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); forest.moteU.uH.value = h * pr * 1.45;
  const a = $('panT').offsetHeight, b = h - $('panB').offsetHeight; band = { mid: (a + b) / 2, size: Math.max(.08, (b - a) / h) }; } // смуга між літерами й клавіатурою
addEventListener('resize', resize);

/* ---------- стан бігу ---------- */
const G = 17, first = route.list[0];
const st = { s: first.xt + 1.6, v: 0, goal: first.xt + 1.6, br: first, mode: 'run', h: 0, hv: 0, hop: 0, jumps: 0, rest: 9, air: null, pos: V(), vel: V(), wantHop: 0, card: false };
const acorn = makeAcorn(); acorn.visible = false; scene.add(acorn); let acornState = null;
const nut = makeAcorn(false); scene.add(nut);
/* ---------- місцевість ---------- */
const OFF = [[0, 0, 0], [0, 0, -13], [0, 0, -27], [0, -21, -4], [0, 0, 0], [0, 0, -7], [0, 0, 0]]; // куди відсунуто ліс
function look(t, off = OFF[t]) {
  const L = LIGHT[t]; uTheme.value = scene.fog.density = t; uDim.value.set(...L.dim); uOff.value.set(...off); hemi.color.set(L.h[0]); hemi.groundColor.set(L.h[1]); hemi.intensity = L.h[2]; key.color.set(L.k[0]); key.intensity = L.k[1]; rim.color.set(L.r[0]); rim.intensity = L.r[1]; renderer.toneMappingExposure = L.exp;
  forest.trees.forEach(m => { m.visible = t !== 4; }); forest.beams.visible = t < 2 || t === 6; forest.snow.visible = t === 6; forest.fall = t < 3; scenery.show(t);
}
const world = { theme: 0, friends: [] };
function veil() { const f = $('fade'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on'))); } // перехід між картинами крізь темряву
function enter(theme, pals) {
  friends.hideGoal(); if (theme !== world.theme) { veil(); world.theme = theme; route.reset(theme); const b = route.list[0]; Object.assign(st, { s: b.xt + 1.6, goal: b.xt + 1.6, v: 0, br: b, mode: 'run', h: 0, hv: 0, hop: 0, prep: 0, wantHop: 0, air: null }); st.footBr = null; acornState = null; camS.init = false; sq.S.started = false; }
  world.friends = pals; look(theme); friends.set(pals, theme === 3);
}
function goalAt(kind) { const b = st.br, x = clamp(st.s + (kind === 'cloud' ? -3.2 : kind === 'hedgehog' ? -2.5 : -3.1), b.a + 1, b.b - 1.3), p = b.surface(x, 0, V()); if (kind === 'cloud') p.y -= .3; else if (b.flat) p.z -= world.theme === 4 ? .15 : 1.1; return p; }
const mini = new Mini({ scene, sq, cam, forest, sound, hud: (n, k) => { $('mN').textContent = n; $('bar').style.width = k * 100 + '%'; }, over: n => game.miniDone(n) });
const camS = { pos: V(), look: V(), v: V(), side: 0, kick: 0, sit: 1, init: false };

const game = new Game({
  say: (...t) => voice.say(...t), hush: () => voice.stop(), fetch: t => voice.load(t),
  wake: () => sound.wake(), card: on => { st.card = on; },
  press(full, n) {
    sound.key(); st.rest = 0; sq.perk();
    st.goal = route.safeGoal(Math.min(Math.max(st.goal, st.s) + (n === 1 ? 4 : 3.1), st.s + 15)); route.ensure(st.goal); if (full) st.wantHop = Math.min(st.wantHop + 1, 3);
  },
  miss() { sound.bad(); sq.oops(); },
  enter, voice,
goal(kind) { st.wantHop = 0; friends.showGoal(kind, goalAt(kind)); friends.goal.userData.kind = kind; },
  mini(id) { world.mini = true; veil(); friends.hideGoal(); friends.set([], false); look(1, [0, 0, 400 - 9]); scenery.show(0); sq.S.started = false; sq.feet.forEach(f => { f.px = null; }); mini.start(id); },
  miniStop() { if (!world.mini) return; world.mini = false; mini.stop(); veil(); look(world.theme); friends.set(world.friends, world.theme === 3); sq.S.started = false; sq.feet.forEach(f => { f.px = null; }); camS.init = false; },
  celebrate() { sound.acorn(); sq.perk(); sq.act.k = 'look'; sq.act.t = 9; for (let i = 0; i < 3; i++) forest.burst(st.pos.clone().add(V(i - 1, 1.6, -.4)), 12, 1.6); forest.spark(st.pos.clone().add(V(0, .9, 0)), 60, { power: 4.5, size: .1, glow: 2.4, life: 1.3 }); },
}), typing = game.typing;

/* точка траси під білкою: положення, нормаль */
const nA = V(), pA = V(), pB = V();
function surf(br, x, lat, out, n) { const X = clamp(x, br.a - 1, br.b + 1); br.surface(X, br.theta(X) + lat / br.r(X), out, n); return out; }

// зміна напрямку тіла на поштовху й посадці розтягується на чверть секунди
const qNow = new THREE.Quaternion(), qOld = new THREE.Quaternion(), basis = new THREE.Matrix4(); let turnT = 1;
function turn() { qOld.copy(qNow); turnT = 0; }
function takeoff() {
  const br = st.br, nx = route.next(br); if (!nx) return; const x0 = st.s, x1 = nx.a + .9, D = x1 - x0, v = Math.max(st.v, 7);
  const T = clamp(D / v, .62, .84), from = surf(br, x0, 0, V()), to = surf(nx, x1, 0, V()); from.addScaledVector(V(0, 1, 0), st.h);
  st.air = { t: 0, T, from, to, x0, x1, vy: (to.y - from.y + .5 * G * T * T) / T, nx, flip: ++st.jumps % 2 === 0 }; st.mode = 'air'; st.h = 0; st.hv = 0; st.hop = 0;
  turn(); if (st.wantHop) { st.wantHop--; const u = .5, t = T * u; acornState = { s: lerp(x0, x1, u) + .3, t: 0, got: false, at: V(lerp(x0, x1, u) + .3, from.y + st.air.vy * t - .5 * G * t * t + .42, lerp(from.z, to.z, u)) }; }
  br.hit(x0, 1.5); sound.jump(); forest.burst(from, 7, 1.6);
}
function land() {
  const a = st.air, vy = a.vy - G * a.T; st.br = a.nx; st.s = a.x1; st.v = (a.x1 - a.x0) / a.T; st.goal = Math.max(st.goal, st.s + 1.4); st.mode = 'run'; st.air = null; turn();
  st.br.hit(st.s, Math.abs(vy) * .30); sq.land(vy); sound.land(1); if (!calm) camS.kick = 1; forest.burst(a.to, 16, 2.2); forest.spark(a.to, 14, { color: '#c9a273', power: 1.5, size: .12, glow: .8, grav: 2 });
}
function prepHop() { st.prep = .001; st.wantHop--; } // коротке присідання перед поштовхом
function startHop() { // стрибок за жолудем: траєкторія балістична, жолудь висить у її вершині
  st.prep = 0; turn(); const v0 = 5.0, up = v0 / G; st.hv = v0; st.h = .001; st.hop = 1; st.hopT = 0; st.hopDur = 2 * up; st.hopV = clamp(st.v, 4.5, 8.5); st.goal = route.safeGoal(Math.max(st.goal, st.s + st.hopV * 2 * up + .5));
  acornState = { s: st.s + st.hopV * up + .34, t: 0, got: false }; sound.jump(); st.br.hit(st.s, .5);
}
function advance(dt) {
  if (st.mode === 'air') { const a = st.air; a.t += dt; if (a.t >= a.T) land(); return; }
  const dist = st.goal - st.s; let want = dist > .02 ? Math.min(13.5, Math.sqrt(2 * 13 * dist)) : 0;
  for (const l of st.br.loops) if (st.s < l.x + 2) want = Math.min(want, Math.sqrt(7 * 7 + 2 * 22 * Math.max(0, l.x - 2.3 - st.s))); // перед витком навколо гілки пригальмовує if (st.h > 0) { want = st.hopV; st.v = st.hopV; }
  st.v += clamp((want - st.v) * 9, -34, 30) * dt; if (want === 0 && st.v < .25) st.v = 0; st.s += st.v * dt;
  if (st.h > 0) { st.hopT += dt; st.hv -= G * dt; st.h += st.hv * dt; if (st.h <= 0) { turn(); sq.land(st.hv * .8); st.br.hit(st.s, 1); sound.land(.45); forest.spark(st.pos, 6, { color: '#c9a273', power: 1, size: .09, glow: .8, grav: 2 }); st.h = 0; st.hv = 0; st.hop = 0; } }
  else if (st.prep) { st.prep += dt; if (st.prep > .085) startHop(); }
  else if (st.wantHop && st.v > 2.5 && route.hopRoom(st.br, st.s, clamp(st.v, 4.5, 8.5) * .6 + st.v * .1 + .2)) prepHop();
  if (st.s >= st.br.b - .55) { st.prep = 0; takeoff(); }
}

/* ---------- кадр ---------- */
const fwd = V(1, 0, 0), up = V(0, 1, 0), tmp = V();
function pose(dt) {
  if (world.theme === 3) { // у літачку: білка сидить за кермом, летить увесь літачок
    const prev = st.pos.clone(); surf(st.br, st.s, 0, st.pos); st.pos.y += st.h; st.vel.subVectors(st.pos, prev).divideScalar(Math.max(dt, 1e-3)); if (st.vel.length() > 60) st.vel.set(0, 0, 0); fwd.set(1, clamp(st.vel.y * .04, -.25, .25), Math.sin(uTime.value * .8) * .06).normalize(); up.set(0, 1, Math.sin(uTime.value * 1.3) * .08).normalize();
    sq.update(dt, { v: 0, air: 0, airT: 0, vel: st.vel, flip: 0, crouch: 0, s: 0, pos: st.pos, fwd, up, sitOK: true, camYaw: -Math.PI / 2, ground: (x, lat, out, n) => { n?.copy(up); return out.copy(st.pos).add(V(x, 0, lat)); } }); sq.holdNut(nut); return;
  }
  const c = { v: st.v, air: 0, airT: 0, vel: st.vel, flip: 0, crouch: 0 }, prev = st.pos.clone();
  if (st.mode === 'air') {
    const a = st.air, u = a.t / a.T; c.air = 1; c.airT = u; c.big = true; surf(a.nx, a.x1, 0, pB);
    st.s = lerp(a.x0, a.x1, u); st.pos.set(st.s, a.from.y + a.vy * a.t - .5 * G * a.t * a.t + (pB.y - a.to.y) * u * u, lerp(a.from.z, a.to.z, u));
    fwd.set((a.x1 - a.x0) / a.T, (a.vy - G * a.t) * lerp(.85, .55, u), (a.to.z - a.from.z) / a.T).normalize(); up.set(0, 1, 0);
    if (a.flip && !calm) c.flip = smooth(.08, .88, u) * Math.PI * 2; c.v = 0;
    const near = u > .5 ? a.nx : st.br, off = 0; c.ground = (x, lat, out, n) => surf(near, st.s + x + off, lat, out, n);
  } else {
    surf(st.br, st.s, 0, st.pos, up); surf(st.br, st.s + .22, 0, pA); surf(st.br, st.s - .22, 0, pB); fwd.subVectors(pA, pB).normalize(); 
    st.pos.addScaledVector(up, st.h); if (st.h > 0) { c.air = 1; c.airT = clamp(st.hopT / st.hopDur); fwd.addScaledVector(up, clamp(st.hv / 9, -.5, .55) * .8).normalize(); }
    else if (st.br.b - .55 - st.s < 1.1 && st.v > 3) c.crouch = 1 - (st.br.b - .55 - st.s) / 1.1;
    else if (st.prep) c.crouch = Math.sin(Math.PI / 2 * clamp(st.prep / .085));
    c.ground = (x, lat, out, n) => surf(st.br, st.s + x, lat, out, n);
    if (st.h === 0) c.frameAt = d => { const x = clamp(st.s + d, st.br.a - .8, st.br.b + .8), f = { pos: V(), up: V(), fwd: V() }; surf(st.br, x, 0, f.pos, f.up); surf(st.br, x + .12, 0, pA); surf(st.br, x - .12, 0, pB); f.fwd.subVectors(pA, pB).normalize(); return f; };
  }
  c.s = st.s; c.jumped = st.br !== st.footBr; st.footBr = st.br;
  turnT += dt; tmp.crossVectors(fwd, up).normalize(); up.crossVectors(tmp, fwd); qNow.setFromRotationMatrix(basis.makeBasis(fwd, up, tmp));
  const tk = 1 - smooth(0, .24, turnT); if (tk > 0) { qNow.slerp(qOld, tk); fwd.set(1, 0, 0).applyQuaternion(qNow); up.set(0, 1, 0).applyQuaternion(qNow); }
  st.vel.subVectors(st.pos, prev).divideScalar(Math.max(dt, 1e-3)); if (st.vel.length() > 60) st.vel.set(0, 0, 0);
  c.pos = st.pos; c.fwd = fwd; c.up = up; c.sitOK = st.mode === 'run' && st.v < .4 && st.rest > .45 && st.h === 0;
  tmp.crossVectors(fwd, up); const dx = cam.position.x - st.pos.x, dz = cam.position.z - st.pos.z; c.camYaw = -Math.atan2(dx * tmp.x + dz * tmp.z, dx * fwd.x + dz * fwd.z);
  const near = st.br; c.collide = near.flat ? (p, r) => { p.y = Math.max(p.y, near.y(p.x) - Math.abs(p.z) * (world.theme === 4 ? .7 : 0) + r); } : (p, r) => { if (p.x < near.a - .5 || p.x > near.b + .5) return; const cy = near.y(p.x), cz = near.z(p.x), y = p.y - cy, z = p.z - cz, R = near.r(p.x) + r, l = Math.hypot(y, z); if (l < R && l > 1e-4) { p.y = cy + y / l * R; p.z = cz + z / l * R; } };
  const steps = sq.update(dt, c); sq.holdNut(nut);
  for (const p of steps) { if (steps.indexOf(p) === 0) sound.step(); st.br.hit(st.s, .09); if (st.v > 5) forest.spark(p, 1, { color: '#b9946a', power: .8, size: .07, glow: .7, grav: 2.5, life: .4 }); }
}
function acornTick(dt) {
  const a = acornState; if (!a) { acorn.visible = false; return; } a.t += dt;
  if (!a.got) { if (a.at) acorn.position.copy(a.at); else { surf(route.at(a.s), a.s, 0, pA, nA); acorn.position.copy(pA).addScaledVector(nA, .5 * 25 / G + .52); } acorn.visible = true; acorn.scale.setScalar(smooth(0, .16, a.t) * 1.45); acorn.rotation.set(.25, a.t * 6, .2);
    if (sq.headPos.distanceTo(acorn.position) < .42 || st.s > a.s) { a.got = true; a.t = 0; game.addAcorn(); sound.acorn();
      forest.spark(acorn.position, 26, { power: 3, size: .1, glow: 2.6, base: V(st.v * .7, 0, 0) }); } }
  else { tmp.set(.32, -.02, 0).applyQuaternion(sq.bones[3].quaternion).add(sq.headPos); acorn.position.addScaledVector(st.vel, dt).lerp(tmp, 1 - Math.exp(-30 * dt)); acorn.scale.setScalar(Math.max(0, 1.2 - a.t * 8)); if (a.t > .2) acornState = null; }
}
function camera(dt) {
  const portrait = clamp(1.25 / cam.aspect, 1, 2.1), sp = clamp(st.v / 13), idle = camS.sit = damp(camS.sit, st.rest > 1.2 && st.v < .5 ? 1 : 0, st.rest > 1.2 ? 1.1 : 3.2, dt), e = idle * idle * (3 - 2 * idle), t = uTime.value;
  const wide = cam.aspect > 1.05, cd = camS.card = damp(camS.card || 0, st.card ? 1 : 0, 3.5, dt);
  const br = st.br, th = st.mode === 'run' ? br.theta(Math.min(st.s + .9, br.b)) : 0, under = (1 - Math.cos(th)) / 2, cy = st.mode === 'run' ? br.y(st.s) + .42 : st.pos.y;
  const offx = lerp(-1.9 - sp * .5, 2.0 + Math.sin(t * .23) * .5, e), offy = lerp(1.15 - under * .95, .55, e), offz = lerp(10.6 + sp * 1.9 + under * .4, 8.6, e) * lerp(1, clamp(.36 / band.size, 1, 1.8), camS.up || 0);
  const look = V(st.pos.x + lerp(1.0 + sp * .7, .08, e) / portrait ** 2, lerp(cy, st.pos.y, .45) + lerp(.78, .86, e) - under * 1.15, lerp(st.pos.z * .4, st.pos.z, e)), pos = V(st.pos.x + offx * lerp(1, .8, portrait - 1), cy + offy, offz * lerp(1, portrait, .55));
  if (wide) { look.x += cd * 1.05; pos.x += cd * .5; } else look.y -= cd * 1.5 * portrait / 1.5; look.y += (1 - cd) * .25;
  if (!camS.init) { camS.init = true; camS.pos.copy(pos); camS.look.copy(look); }
  // по X тримаємось щільно, по висоті — м'яко, щоб стрибки читались
  const base = V(st.mode === 'air' ? (st.air.x1 - st.air.x0) / st.air.T : st.v, 0, 0).multiplyScalar(dt * .82); camS.pos.add(base); camS.look.add(base);
  camS.pos.set(damp(camS.pos.x, pos.x, 4.2, dt), damp(camS.pos.y, pos.y, 3, dt), damp(camS.pos.z, pos.z, 3, dt)); camS.look.set(damp(camS.look.x, look.x, 6, dt), damp(camS.look.y, look.y, 4.2, dt), damp(camS.look.z, look.z, 4, dt));
  camS.kick = damp(camS.kick, 0, 7, dt); cam.position.copy(camS.pos); cam.position.y += Math.sin(t * 38) * .035 * camS.kick - camS.kick * .06 + Math.sin(t * .8) * .03; cam.lookAt(camS.look);
  const f = 38 + (calm ? 0 : sp * 7) - e * 3; cam.fov = f;
  // під час друку білка біжить посередині вільної смуги
  camS.up = damp(camS.up || 0, st.card ? 0 : 1, 3.5, dt); const w = innerWidth, h = innerHeight; cam.setViewOffset(w, h, 0, camS.up * (h / 2 - band.mid + h * .022), w, h);
}
function update(dt) {
  uTime.value += dt; if (mini.on) { mini.update(dt); typing.tick(dt); forest.update(dt, cam.position, 0); lights(mini.pos); return; } st.rest += st.v < .4 ? dt : 0; typing.tick(dt);
  const n = Math.max(1, Math.ceil(dt / .009)), h = dt / n; for (let i = 0; i < n; i++) { advance(h); for (const b of route.list) b.step(h, st.mode === 'run' && b === st.br && st.h === 0 ? st.s : null); }
  route.ensure(st.s); pose(dt); acornTick(dt); for (const b of route.list) if (Math.abs(b.xt - st.s) < 40) b.animate(dt, st.s);
  if (friends.goal && st.v > .05 && st.mode === 'run') friends.goal.position.copy(goalAt(friends.goal.userData.kind)); camera(dt); friends.update(dt, st, route, surf, mini.on); forest.update(dt, cam.position, st.v); lights(st.pos);
}
function lights(p) {
  key.position.copy(p).add(KEY); key.position.x += 1.5; key.target.position.copy(p); key.target.position.x += 1.5; rim.position.copy(p).addScaledVector(SUN, 10); rim.target.position.copy(p);
}
const draw = () => { composer.render(); typing.kb.draw(); };

/* ---------- керування ---------- */
$('snd').addEventListener('click', e => { sound.on = !sound.on; sound.wake(); if (!sound.on) voice.stop(); store.set('snd', +sound.on); e.currentTarget.setAttribute('aria-pressed', sound.on); e.currentTarget.blur(); });
sound.on = store.get('snd') !== '0'; $('snd').setAttribute('aria-pressed', sound.on);
resize(); update(1 / 60); draw(); document.body.classList.add('ready');

// Якщо пристрій не встигає, поступово зменшуємо роздільність і густоту хутра
let last = 0, acc = 0, cnt = 0, manual = false;
function loop(t) {
  if (manual) return; requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; update(clamp(raw, .001, .05)); draw();
  if (raw < .25) { acc += raw; if (++cnt === 50) { const ms = acc / cnt * 1000; acc = cnt = 0; if (ms > 23 && (pr > .8 || shells > 12)) { pr = Math.max(.75, pr * .84); shells = Math.max(11, shells - 3); sq.setShells(shells); resize(); typing.kb.fit(Math.max(1, Math.min(typing.kb.pr, pr))); } } }
}
requestAnimationFrame(t => { last = t; loop(t); });
self.bilka = { mini, friends, world, enter, look, st, typing, game, route, cam, camS, sq, sound, voice, update, draw, stop() { manual = true; } }; // для налагодження
