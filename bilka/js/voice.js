// Озвучка: готові записи voice/<коди літер>.mp3 (їх створює voice/make.py). Немає файлу — просто тиша.
const file = t => 'voice/' + [...t].map(c => c.charCodeAt(0).toString(16)).join('-') + '.mp3';
export class Voice {
  constructor(sound) { this.s = sound; this.cache = new Map(); this.turn = 0; }
  load(t) { // стислі дані тягнемо одразу, розпаковуємо, коли є звуковий контекст
    if (!this.cache.has(t)) this.cache.set(t, fetch(file(t)).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => { this.cache.delete(t); return null; }));
    return this.cache.get(t);
  }
  async clip(t) { const d = await this.load(t); if (!d || !this.s.ac) return null; if (d instanceof AudioBuffer) return d; const b = await this.s.ac.decodeAudioData(d.slice(0)); this.cache.set(t, Promise.resolve(b)); return b; }
  stop() { this.turn++; const o = this.now; this.now = null; if (o) { const t = this.s.ac.currentTime; o.g.gain.setTargetAtTime(0, t, .02); o.n.stop(t + .1); } }
  // нова фраза перериває попередню; якщо запис довантажився запізно, не вимовляємо
  async say(...list) {
    this.stop(); const a = this.s.ac, me = this.turn; if (!this.s.on || !a) return;
    for (const t of list) { const t0 = performance.now(), b = await this.clip(t).catch(() => null); if (me !== this.turn || !this.s.on) return; if (!b || (list.length === 1 && performance.now() - t0 > 900)) continue;
      const n = a.createBufferSource(), g = a.createGain(); n.buffer = b; g.gain.value = 1.15; n.connect(g).connect(a.destination); this.now = { n, g }; this.last = t;
      await new Promise(ok => { n.onended = ok; n.start(); }); if (me !== this.turn) return; if (list.length > 1) await new Promise(ok => setTimeout(ok, 260)); }
  }
}
