// Озвучка: спершу власні записи з цього пристрою (rec.html), далі готові voice/<коди літер>.mp3. Немає запису — просто тиша.
import { all } from './recs.js';
const file = t => 'voice/' + [...t].map(c => c.charCodeAt(0).toString(16)).join('-') + '.mp3';
export class Voice {
  constructor(sound) { this.s = sound; this.cache = new Map(); this.turn = 0; this.mine = all().catch(() => new Map()); this.own = new Set(); this.mine.then(m => { for (const k of m.keys()) this.own.add(k); }); this.list = fetch('own.json').then(r => (r.ok ? r.json() : [])).then(a => a.forEach(t => this.own.add(t))).catch(() => {}); }
  load(t) { // стислі дані тягнемо одразу, розпаковуємо, коли є звуковий контекст
    if (!this.cache.has(t)) this.cache.set(t, this.mine.then(m => m.get(t)?.slice(0) || fetch(file(t)).then(r => (r.ok ? r.arrayBuffer() : null))).catch(() => { this.cache.delete(t); return null; }));
    return this.cache.get(t);
  }
  async clip(t) { const d = await this.load(t); if (!d || !this.s.ac) return null; if (d instanceof AudioBuffer) return d; const b = await this.s.ac.decodeAudioData(d.slice(0)); this.cache.set(t, Promise.resolve(b)); return b; }
  out() { // стискач піднімає тихі місця, тож голос чути поверх звуків гри
    if (this.o) return this.o; const a = this.s.ac, c = a.createDynamicsCompressor(), f = a.createBiquadFilter(), g = a.createGain(); c.threshold.value = -26; c.ratio.value = 5; c.attack.value = .004; c.release.value = .16; f.type = 'highshelf'; f.frequency.value = 2400; f.gain.value = 4; g.gain.value = 1.9; f.connect(c).connect(g).connect(a.destination); return this.o = f;
  }
  stop() { this.turn++; const o = this.now; this.now = null; if (o) { const t = this.s.ac.currentTime; o.g.gain.setTargetAtTime(0, t, .02); o.n.stop(t + .1); } }
  // нова фраза перериває попередню; якщо запис довантажився запізно, не вимовляємо
  async say(...list) {
    this.stop(); const a = this.s.ac, me = this.turn; if (!this.s.on || !a) return;
    for (const t of list) { const t0 = performance.now(), b = await this.clip(t).catch(() => null); if (me !== this.turn || !this.s.on) return; if (!b || (list.length === 1 && performance.now() - t0 > 900)) continue;
      const n = a.createBufferSource(), g = a.createGain(); n.buffer = b; n.playbackRate.value = this.own.has(t) ? 1 : 1.07; g.gain.value = 1.5; n.connect(g).connect(this.out()); this.now = { n, g }; this.last = t; this.s.duck(b.duration);
      await new Promise(ok => { n.onended = ok; n.start(); }); if (me !== this.turn) return; if (list.length > 1) await new Promise(ok => setTimeout(ok, 260)); }
  }
}
