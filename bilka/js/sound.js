// Усі звуки синтезуються на льоту, файлів немає.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
export class Sound {
  constructor() { this.on = true; this.k = 0; }
  wake() { if (!this.ac) { try { this.ac = new AudioContext(); } catch { return; } const a = this.ac; this.out = a.createGain(); this.out.gain.value = .5; this.out.connect(a.destination);
    this.buf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = this.buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } this.ac.resume().catch(() => {}); }
  tone(f, len, vol, type = 'sine', to = f, at = 0) { if (!this.on || !this.ac) return; const a = this.ac, t = a.currentTime + at, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + .02); }
  noise(f, len, vol, q = 1, to = f, soft = .01) { if (!this.on || !this.ac) return; const a = this.ac, t = a.currentTime, s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.buf; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * .4, len + .05); }
  duck(sec) { const g = this.out.gain, t = this.ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(.2, t, .03); g.setTargetAtTime(.5, t + sec, .15); } // поки звучить голос, решта тихіша
  key() { const f = 392 * 2 ** (SCALE[this.k++ % 5] / 12); this.tone(f, .5, .16); this.tone(f * 3.01, .18, .04); }
  bad() { this.tone(180, .16, .10, 'triangle', 130); }
  step() { this.noise(900 + Math.random() * 700, .05, .10, 2.5); }
  jump() { this.noise(500, .4, .12, .8, 1700, .1); }
  land(p) { this.tone(120, .16, .22 * p, 'sine', 60); this.noise(3200, .45, .12 * p, .6, 1800, .02); }
  acorn() { [7, 12, 16].forEach((n, i) => this.tone(523 * 2 ** (n / 12), .45, .11, 'sine', 523 * 2 ** (n / 12), i * .06)); }
}
