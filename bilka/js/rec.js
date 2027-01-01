// Сторінка запису голосу: слухає мікрофон, сама ловить початок і кінець слова, зберігає в цьому браузері.
import { LEVELS, SENTENCES, ALPHABET } from './program.js';
import { put, del, all } from './recs.js';
const $ = id => document.getElementById(id), pool = k => [...new Set(LEVELS.filter(l => l.kind === k).flatMap(l => l.pool))], RATE = 24000;
const SETS = [['Літери', ALPHABET, 'Назви літеру так, як учиш дитину.'], ['Склади', pool('syllables'), 'Прочитай склад одним подихом.'], ['Слова', pool('words'), 'Прочитай слово весело й чітко.'], ['Речення', SENTENCES, 'Прочитай, як у казці.']];
let set = 0, i = 0, have = new Map(), ac, stream, node, buf = null, heard = 0, quiet = 0, src; const cur = () => SETS[set][1][i];
/* обрізання тиші, вирівнювання гучності, WAV */
export function trim(x, rate) {
  const w = Math.round(rate * .01), e = []; for (let k = 0; k + w <= x.length; k += w) { let s = 0; for (let j = 0; j < w; j++) s += x[k + j] ** 2; e.push(Math.sqrt(s / w)); }
  const top = Math.max(...e), floor = [...e].sort((a, b) => a - b)[Math.floor(e.length * .1)], th = Math.max(top * .07, floor * 2.2), a = e.findIndex(v => v > th), b = e.findLastIndex(v => v > th); if (top < .008 || a < 0) return null;
  const s = x.slice(Math.max(0, (a - 5) * w), Math.min(x.length, (b + 14) * w)), loud = e.slice(a, b + 1).filter(v => v > top * .2), rms = Math.sqrt(loud.reduce((q, v) => q + v * v, 0) / loud.length), g = Math.min(.17 / rms, 12), f = Math.min(Math.round(rate * .012), s.length >> 2); for (let k = 0; k < s.length; k++) s[k] = Math.tanh(s[k] * g * 1.05); for (let k = 0; k < f; k++) { s[k] *= k / f; s[s.length - 1 - k] *= k / f; } return s;
}
export function wav(x, rate) {
  const n = Math.floor(x.length * RATE / rate), v = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, t) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0))); str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  const r = rate / RATE; for (let k = 0; k < n; k++) { let s = 0, c = 0; for (let j = Math.floor(k * r); j < Math.max(Math.floor(k * r) + 1, Math.floor((k + 1) * r)) && j < x.length; j++) { s += x[j]; c++; } v.setInt16(44 + k * 2, Math.max(-1, Math.min(1, s / Math.max(c, 1))) * 32767, true); } return v.buffer;
}
/* архів без стиснення */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files) {
  const out = [], dir = []; let o = 0; for (const [name, data] of files) { const n = new TextEncoder().encode(name), b = new Uint8Array(data), c = crc(b), h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint32(14, c, true); h.setUint32(18, b.length, true); h.setUint32(22, b.length, true); h.setUint16(26, n.length, true);
    d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x800, true); d.setUint32(16, c, true); d.setUint32(20, b.length, true); d.setUint32(24, b.length, true); d.setUint16(28, n.length, true); d.setUint32(42, o, true); out.push(h.buffer, n, b); dir.push(d.buffer, n); o += 30 + n.length + b.length; }
  const size = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, o, true); return new Blob([...out, ...dir, e.buffer], { type: 'application/zip' });
}
function show(tip) {
  $('word').textContent = cur(); $('tip').textContent = tip || SETS[set][2]; $('play').disabled = $('del').disabled = !have.has(cur()); $('rec').textContent = buf ? 'Готово' : have.has(cur()) ? 'Перезаписати' : 'Записати'; $('rec').classList.toggle('on', !!buf);
  $('tabs').replaceChildren(...SETS.map(([n, l], k) => { const b = document.createElement('button'); b.textContent = `${n} ${l.filter(t => have.has(t)).length}/${l.length}`; b.setAttribute('aria-pressed', k === set); b.onclick = () => { cancel(); set = k; i = Math.max(0, l.findIndex(t => !have.has(t))); show(); }; return b; }));
  $('list').replaceChildren(...SETS[set][1].map((t, k) => { const b = document.createElement('button'); b.textContent = t; b.className = (have.has(t) ? 'ok' : '') + (k === i ? ' cur' : ''); b.onclick = () => { cancel(); i = k; show(); }; return b; })); $('count').textContent = `Записано всього: ${have.size}. Зелені вже готові.`; $('zip').disabled = !have.size;
}
async function mic() {
  ac ||= new AudioContext(); await ac.resume(); if (stream) return; stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false } }); node = ac.createScriptProcessor(2048, 1, 1); ac.createMediaStreamSource(stream).connect(node); node.connect(ac.destination);
  node.onaudioprocess = e => { const x = e.inputBuffer.getChannelData(0); let s = 0; for (const v of x) s += v * v; s = Math.sqrt(s / x.length); $('lv').firstChild.style.width = Math.min(100, s * 500) + '%'; if (!buf) return; buf.push(new Float32Array(x)); const d = x.length / ac.sampleRate; if (s > .02) { heard += d; quiet = 0; } else if (heard > .06) quiet += d; if (quiet > (set === 3 ? .9 : .6) || buf.length * d > 9) done(); };
}
function cancel() { buf = null; }
async function done() {
  const parts = buf; buf = null; if (!parts) return; const x = new Float32Array(parts.length * 2048); parts.forEach((p, k) => x.set(p, k * 2048)); const s = trim(x, ac.sampleRate); if (!s) return show('Нічого не чути. Підійди ближче до мікрофона й спробуй ще.');
  const t = cur(), w = wav(s, ac.sampleRate); await put(t, w); have.set(t, w); if ($('auto').checked) { await play(); if (i < SETS[set][1].length - 1) i++; } show();
}
async function play() { const w = have.get(cur()); if (!w) return; ac ||= new AudioContext(); await ac.resume(); const b = await ac.decodeAudioData(w.slice(0)); try { src?.stop(); } catch { /* уже скінчилось */ } src = ac.createBufferSource(); src.buffer = b; src.connect(ac.destination); await new Promise(ok => { src.onended = ok; src.start(); }); }
$('rec').onclick = async () => { if (buf) return done(); try { await mic(); } catch { return show('Браузер не дав доступу до мікрофона. Дозволь його в налаштуваннях сторінки.'); } try { src?.stop(); } catch { /* тихо */ } heard = quiet = 0; buf = []; show('Говори…'); };
$('prev').onclick = () => { cancel(); i = Math.max(0, i - 1); show(); }; $('next').onclick = () => { cancel(); i = Math.min(SETS[set][1].length - 1, i + 1); show(); }; $('play').onclick = play; $('del').onclick = async () => { await del(cur()); have.delete(cur()); show(); };
$('zip').onclick = () => { const name = t => [...t].map(c => c.charCodeAt(0).toString(16)).join('-'), a = document.createElement('a'); a.href = URL.createObjectURL(zip([...have].map(([t, w]) => [name(t) + '.wav', w]))); a.download = 'bilka-golos.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); document.activeElement?.blur(); $('rec').click(); } });
all().then(m => { have = m; i = Math.max(0, ALPHABET.findIndex(t => !have.has(t))); show(); }, () => show());
