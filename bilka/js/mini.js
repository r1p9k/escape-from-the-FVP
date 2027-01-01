// Мініігри на галявині: зібрати ягоди, прогнати змійок, наловити жолудів. Керування — стрілки або палець/миша.
import * as THREE from 'three';
import { clamp, lerp, damp, rng, uTime } from './common.js';
import { Kit, G } from './kit.js';
import { groundMesh } from './land.js';
import { plants, grove, blobs, meadow } from './flora.js';
import { MAT } from './tex.js';
import { makeAcorn } from './route.js';
import { makeSnake, makeBasket, makeGoal } from './friends.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z0 = 400, UP = V(0, 1, 0), TIME = 35;
export const GAMES = [
  { id: 'berries', title: 'Ягідна галявина', how: 'Бігай стрілками й збирай ягоди, поки не сховалися. Золота ягода втікає верхи на жуку: за неї три очки!', res: n => `Зібрано очок: ${n}`, thing: 'ягід' },
  { id: 'snakes', title: 'Змійки, киш!', how: 'Змійки повзуть до твого дупла. Підбігай до них стрілками, і вони втечуть!', res: n => `Прогнано змійок: ${n}` },
  { id: 'basket', title: 'Жолудевий дощ', how: 'Бігай ліворуч і праворуч та лови жолуді в кошик. Від шишок тікай!', res: n => `Зловлено: ${n}` }];
const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
const hill = (x, z) => { const q = Math.hypot(x / 1.5, z - Z0 + .5), e = clamp((q - 7.5) / 9); return e * e * 1.6 + (z > Z0 + 5 ? -.03 * (z - Z0 - 5) ** 2 : 0); };

export class Mini {
  constructor(w) { // w: {scene, sq, cam, forest, sound, hud(n, частка), over(n)}
    this.w = w; this.on = false; this.keys = new Set(); this.ray = new THREE.Raycaster(); this.ptr = null;
    addEventListener('keydown', e => { if (this.on && dirs[e.code]) { this.keys.add(e.code); this.ptr = null; e.preventDefault(); } }); addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    const aim = e => { if (!this.on || e.target.closest?.('button')) return; this.ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), w.cam); const p = V(), pl = new THREE.Plane(UP, -.1); if (this.g.id === 'basket') { pl.setComponents(0, 0, 1, -(Z0 + .6)); } if (this.ray.ray.intersectPlane(pl, p)) this.ptr = p; };
    addEventListener('pointerdown', e => { this.hold = true; aim(e); }); addEventListener('pointermove', e => { if (this.hold) aim(e); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { this.hold = false; if (this.g?.id !== 'basket') this.ptr = null; });
  }
  arena() {
    if (this.world) return; const g = this.world = new THREE.Group(), R = rng(31), rows = [14, 11, 9, 7, 5.5, 4, 2.5, 1, 0, -1, -2.5, -4, -5.5, -7, -9, -11, -14, -18, -24, -32, -45, -65].map(z => z + Z0), L = [], T = [], B = [];
    g.add(groundMesh(hill, -48, 48, 1, rows)); for (let i = 0; i < 2100; i++) { const out = i < 1500, x = R.range(-23, 23), z = Z0 + R.range(-16, 7.5), q = Math.hypot(x / 1.5, z - Z0); if (out === q < 6.3) continue; const r = R(); let k = r < .45 ? 0 : r < .8 ? 1 : r < .9 ? 2 : 3; if (R() < (out ? .1 : .16)) k = R.pick([5, 8, 9, 5]); if (!out && k > 1 && k < 5) k = 0; L.push([x, hill(x, z) - .02, z, out ? R.range(.6, 1.25) : R.range(.3, .5), k, '#ffffff']); } g.add(plants(L));
    for (let i = 0; i < 46; i++) { const a = Math.PI + (i + R()) / 46 * Math.PI, q = R.range(1, 1.5), x = Math.cos(a) * 13.5 * q, z = Z0 - 1.5 + Math.sin(a) * 8.3 * q, s = R.range(1.6, 2.9); T.push([x, hill(x, z) - .1, z, s, 7 + i % 4, R() * .6, i % 2]); B.push([x, z + .3, s * .6, s * .35, .6]); }
    for (let i = 0; i < 52; i++) { const z = Z0 - R.range(13, 40), x = (i * .618 % 1 - .5) * 88, s = R.range(8, 14); T.push([x, hill(x, z) - .3, z, s, i % 4, R() * .8, R() < .5]); B.push([x, z + .3, s * .36, s * .17, .6]); } g.add(blobs(B, hill, 400), grove(T, 400));
    const k = new Kit(); for (let i = 0; i < 12; i++) { const a = Math.PI + (i + .5) / 12 * Math.PI, x = Math.cos(a) * 11.6, z = Z0 - .6 + Math.sin(a) * 6.6, y = hill(x, z), s = R.range(.8, 1.3); k.mat(MAT.plaster, .8).add(G.pot, '#f0e2c8', [x, y - .03, z], [.19 * s, .55 * s, .19 * s]).add(G.cap, '#b8281a', [x, y + .46 * s, z], [.5 * s, .55 * s, .5 * s]); for (let j = 0; j < 7; j++) { const b = j * .9, e = j % 2 ? .2 : .34; k.mat().add(G.low, '#fff4e2', [x + Math.cos(b) * e * s, y + (j % 2 ? .83 : .72) * s, z + Math.sin(b) * e * s], [.06 * s, .03 * s, .06 * s]); } } g.add(k.mesh()); g.visible = false; this.w.scene.add(g);
  }
  berry(gold) { const g = new THREE.Group(), k = new Kit(); if (gold) { k.add(G.ball, '#3a2a6a', [0, .12, 0], [.26, .15, .19]).add(G.ball, '#1c1434', [.24, .11, 0], [.1, .09, .1]); for (const s of [-1, 1]) for (const x of [-.14, 0, .14]) k.add(G.cyl, '#1c1434', [x, .05, s * .2], [.015, .14, .015], [s * .9, 0, 0]); k.add(G.ball, '#ffc62e', [-.02, .42, 0], .2, [0, 0, 0], .9).add(G.low, '#5d9a2c', [-.02, .62, 0], [.13, .03, .13]); } else { for (let i = 0; i < 5; i++) k.add(G.low, i % 2 ? '#4f8a26' : '#6aa52e', [Math.cos(i * 1.256) * .2, .07, Math.sin(i * 1.256) * .2], [.2, .03, .1], [0, -i * 1.256, 0]); for (const [x, y, z] of [[0, .28, .05], [.13, .2, .12], [-.14, .2, .08]]) k.add(G.ball, '#e02f48', [x, y, z], [.115, .135, .115], [0, 0, 0], .25).add(G.low, '#5d9a2c', [x, y + .12, z], [.07, .02, .07]); } g.add(k.mesh(.35)); return g; }
  cone() { const k = new Kit(); for (let i = 0; i < 6; i++) k.add(G.cone, i % 2 ? '#7a5234' : '#5c3c26', [0, .22 - i * .09, 0], [.1 + Math.sin((i + 1) / 7 * 3.1) * .13, .16, .1 + Math.sin((i + 1) / 7 * 3.1) * .13]); return k.mesh(); }
  start(id) {
    this.arena(); this.g = GAMES.find(g => g.id === id); this.on = true; this.world.visible = true; this.t = TIME; this.n = 0; this.items = []; this.next = .2; this.combo = 0; this.comboT = 0; this.pos = V(0, 0, Z0 + (id === 'snakes' ? 2.2 : .6)); this.vel = V(); this.head = 0; this.dist = 0; this.stun = 0; this.keys.clear(); this.ptr = null; this.made = 0;
    if (id === 'snakes') { this.home = makeGoal('door'); this.home.position.set(0, 0, Z0 - .9); this.home.scale.setScalar(.95); this.world.add(this.home); } if (id === 'basket') { this.bin = makeBasket(); this.world.add(this.bin); } this.w.hud(0, 1);
  }
  stop() { if (!this.world) return; this.on = false; this.world.visible = false; for (const o of [...this.items.map(i => i.o), this.home, this.bin]) this.drop(o); this.items = []; this.home = this.bin = null; }
  drop(o) { if (!o) return; this.world.remove(o); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); }
  put(o, data) { this.world.add(o); this.items.push({ o, t: 0, ...data }); this.made++; }
  score(k, p, col) { const S = this.w.sound; this.combo = this.comboT > 0 ? Math.min(this.combo + 1, 9) : 0; this.comboT = 1.6; this.n += k; const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][this.combo] / 12); S.tone(f, .3, .15); S.tone(f * 1.5, .25, .08, 'sine', f * 1.5, .05); this.w.forest.spark(p, 16 + k * 8, { color: col, power: 3, size: .13, glow: 2.2, life: .6 }); this.w.hud(this.n, this.t / TIME); }
  miss(p) { this.w.sound.bad(); this.w.sq.oops(); this.combo = 0; this.w.forest.spark(p, 10, { color: '#b9946a', power: 2, size: .1, glow: .8 }); }
  spot(far = 0) { for (let i = 0; i < 20; i++) { const p = V((Math.random() * 2 - 1) * this.bx, 0, Z0 + lerp(-4.4, 3.2, Math.random())); if (p.distanceTo(this.pos) > 2 + far && this.items.every(q => q.o.position.distanceTo(p) > 1.4)) return p; } return V(0, 0, Z0 - 3); }
  update(dt) {
    const w = this.w, id = this.g.id, side = id === 'basket', t = uTime.value, live = this.t > 0; if (live) { this.t -= dt; if (this.t <= 0) { w.sound.acorn(); w.hud(this.n, 0); this.endT = .9; } else w.hud(this.n, this.t / TIME); } else if ((this.endT -= dt) <= 0) { this.on = false; w.over(this.n); return; }
    const hard = 1 - Math.max(0, this.t) / TIME; this.comboT -= dt; this.stun -= dt;
    // рух: стрілки або палець
    const d = V(); if (live && this.stun <= 0) { for (const k of this.keys) { d.x += dirs[k][0]; d.z += dirs[k][1]; } if (!this.keys.size && this.ptr) { d.subVectors(this.ptr, this.pos); d.y = 0; if (d.length() < .25) d.set(0, 0, 0); } if (side) d.z = 0; if (d.lengthSq() > 0) d.normalize(); }
    const sp = side ? 8.5 : 6.8; this.vel.x = damp(this.vel.x, d.x * sp, 9, dt); this.vel.z = damp(this.vel.z, d.z * sp, 9, dt); this.pos.addScaledVector(this.vel, dt); this.bx = clamp(8.6 * clamp(w.cam.aspect / 1.6, .42, 1), 3.4, 8.6); if (side) this.bx = Math.min(this.bx, 4.7 * w.cam.aspect);
    this.pos.x = clamp(this.pos.x, -this.bx, this.bx); this.pos.z = side ? Z0 + .6 : clamp(this.pos.z, Z0 - 4.6, Z0 + 3.5); if (this.home) { const q = V(this.pos.x, 0, this.pos.z - Z0 + .9), l = q.length(); if (l < 1.35) { q.setLength(1.35); this.pos.x = q.x; this.pos.z = q.z + Z0 - .9; } } this.pos.y = hill(this.pos.x, this.pos.z);
    const v = Math.hypot(this.vel.x, this.vel.z); this.dist += v * dt; if (v > .6) { const want = Math.atan2(-this.vel.z, this.vel.x); let a = (want - this.head + Math.PI * 3) % (Math.PI * 2) - Math.PI; if (a < -Math.PI) a += Math.PI * 2; this.head += a * (1 - Math.exp(-14 * dt)); } const f = V(Math.cos(this.head), 0, -Math.sin(this.head)), sd = V(-f.z, 0, f.x);
    const c = { v: v < .5 ? 0 : v, air: 0, airT: 0, vel: this.vel, flip: 0, crouch: 0, s: this.dist, pos: this.pos, fwd: f, up: UP, sitOK: v < .4 && !side, camYaw: 0, ground: (r, l, o, n) => { n?.set(0, 1, 0); o.copy(this.pos).addScaledVector(f, r).addScaledVector(sd, l); o.y = hill(o.x, o.z); return o; }, collide: (p, r) => { p.y = Math.max(p.y, hill(p.x, p.z) + r); } };
    const cd = V().subVectors(w.cam.position, this.pos); c.camYaw = -Math.atan2(cd.dot(sd), cd.dot(f)); const steps = w.sq.update(dt, c); if (steps.length) w.sound.step();
    // поява предметів
    if (live && (this.next -= dt) <= 0) this.spawn(id, hard);
    const mouth = V().copy(this.pos).addScaledVector(f, .3); this.items = this.items.filter(i => { i.t += dt; const keep = this[id](i, dt, mouth, live, hard); if (!keep) this.drop(i.o); return keep; });
    if (this.bin) { this.bin.position.copy(this.pos).addScaledVector(f, .16); this.bin.position.y = damp(this.bin.position.y, this.pos.y + .92 + Math.abs(Math.sin(t * 14)) * .04 * clamp(v), 20, dt); this.bin.rotation.z = -this.vel.x * .02; }
    this.camera(dt, side);
  }
  spawn(id, hard) {
    if (id === 'berries') { const run = this.made % 7 === 5; if (this.items.length < 11) { const o = this.berry(run); o.position.copy(this.spot()); o.scale.setScalar(.01); this.put(o, { life: run ? 9 : lerp(7.5, 4.6, hard), run, a: Math.random() * 6 }); } this.next = this.made < 5 ? .12 : lerp(.7, .42, hard); }
    if (id === 'snakes') { const s = Math.random() < .5 ? -1 : 1, top = Math.random() < .3, o = makeSnake([['#6fae3a', '#f0d44a'], ['#4a9ab8', '#f0e8d0'], ['#b46ac0', '#ffd0e0']][this.made % 3]), p = top ? V((Math.random() * 2 - 1) * this.bx, 0, Z0 - 6.5) : V(s * (this.bx + 2.4), 0, Z0 + lerp(-4, 3.4, Math.random())); this.put(o, { p, h: 0, trail: Array.from({ length: 13 }, () => p.clone()), sp: lerp(1.5, 2.7, hard) * (.85 + Math.random() * .3) }); this.next = lerp(2.1, 1.05, hard); }
    if (id === 'basket') { const r = Math.random(), kind = r < .09 ? 'gold' : r < .09 + lerp(.14, .28, hard) ? 'cone' : 'nut', o = kind === 'cone' ? this.cone() : makeAcorn(kind === 'gold'); o.scale.setScalar(kind === 'cone' ? 1.5 : kind === 'gold' ? 2.7 : 2.3); this.lx = clamp((this.lx || 0) + (Math.random() - .5) * 9, -this.bx, this.bx); o.position.set(this.lx, 9, Z0 + .6); this.put(o, { kind, v: 0, g: lerp(2.6, 5.4, hard), w: 2 + Math.random() * 4 }); if (kind !== 'cone') this.w.forest.burst(o.position, 1, .6); this.next = lerp(.85, .42, hard); }
  }
  berries(i, dt, m, live) {
    const o = i.o, k = Math.min(1, i.t * 4) * clamp((i.life - i.t) * 4); o.scale.setScalar(Math.max(.01, k * (1 + .06 * Math.sin(i.t * 6)) * 1.5)); if (i.run) { i.a += Math.sin(i.t * 2.3) * 2.4 * dt; const away = V().subVectors(o.position, this.pos); if (away.length() < 2.6) i.a = Math.atan2(-away.z, away.x); o.position.x += Math.cos(i.a) * 3.9 * dt; o.position.z -= Math.sin(i.a) * 3.9 * dt; if (Math.abs(o.position.x) > this.bx || o.position.z < Z0 - 4.6 || o.position.z > Z0 + 3.5) { o.position.x = clamp(o.position.x, -this.bx, this.bx); o.position.z = clamp(o.position.z, Z0 - 4.6, Z0 + 3.5); i.a += 2; } o.rotation.y = i.a; }
    if (live && Math.hypot(o.position.x - m.x, o.position.z - m.z) < .72) { this.score(i.run ? 3 : 1, o.position.clone().add(V(0, .4, 0)), i.run ? '#ffd23a' : '#ff5068'); return false; } return i.t < i.life;
  }
  snakes(i, dt, m, live) {
    const g = i.o, home = V(0, 0, Z0 - .2), to = i.flee ? V(Math.sign(i.p.x || 1) * 30, 0, i.p.z) : home, d = V().subVectors(to, i.p), L = d.length(); d.y = 0; d.normalize(); const s = i.flee ? 9 : i.sp, wob = Math.sin(i.t * (i.flee ? 13 : 5)) * .9; d.applyAxisAngle(UP, wob * (L < 2 ? .3 : 1)); i.p.addScaledVector(d, s * dt); i.p.y = hill(i.p.x, i.p.z) + .11;
    i.trail[0].copy(i.p); for (let k = 1; k < 13; k++) { const q = V().subVectors(i.trail[k], i.trail[k - 1]); if (q.length() > .21) q.setLength(.21); i.trail[k].copy(i.trail[k - 1]).add(q); i.trail[k].y = hill(i.trail[k].x, i.trail[k].z) + .1; } g.seg.forEach((q, k) => { q.scale.setScalar(1.35); q.position.copy(i.trail[k]); if (!k) { q.rotation.y = Math.atan2(-d.z, d.x); q.position.y += .07 + Math.sin(i.t * 4) * .02; } });
    if (!i.flee && live) { if (i.trail.some((q, k) => k < 8 && Math.hypot(q.x - m.x, q.z - m.z) < .62)) { i.flee = true; i.p.x ||= .01; this.score(1, i.p.clone().add(V(0, .3, 0)), '#bff07a'); this.w.sound.tone(700, .22, .07, 'sawtooth', 220); } else if (L < 1.25) { i.flee = true; this.miss(home.clone().add(V(0, .9, .3))); } }
    return Math.abs(i.p.x) < this.bx + 5 && i.t < 40;
  }
  binHit(i) { const p = i.o.position, b = this.bin.position; return Math.abs(p.x - b.x) < .72 && p.y < b.y + .5 && p.y > b.y - .25; }
  basket(i, dt, m, live) { const o = i.o; i.v = Math.min(i.v + i.g * dt * 1.4, i.g * 1.35); o.position.y -= i.v * dt; o.position.x += Math.sin(i.t * 2 + i.w) * .25 * dt; o.rotation.z += i.w * dt; o.rotation.x += i.w * .6 * dt;
    if (live && this.binHit(i)) { if (i.kind === 'cone') { this.miss(o.position.clone()); this.stun = .55; } else this.score(i.kind === 'gold' ? 3 : 1, o.position.clone(), i.kind === 'gold' ? '#ffd23a' : '#e0a050'); return false; }
    if (o.position.y < .15) { this.w.forest.spark(o.position, 5, { color: '#a88a5a', power: 1.2, size: .1, glow: .7 }); return false; } return true; }
  camera(dt, side) { const c = this.w.cam, a = c.aspect, k = clamp(1.55 / a, 1, 1.55); c.clearViewOffset(); c.fov = 42; if (side) { c.position.set(this.pos.x * .12, 4.2, Z0 + 13.2 * (a < 1 ? 1.05 : 1)); c.lookAt(this.pos.x * .12, 3.5, Z0); } else { c.position.set(this.pos.x * .18, 8.6 * k, Z0 + 11.2 * k); c.lookAt(this.pos.x * .18, 0, Z0 - .9); } c.updateProjectionMatrix(); c.updateMatrixWorld(); }
}
