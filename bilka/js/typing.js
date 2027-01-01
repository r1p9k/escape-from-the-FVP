// Рядок літер (поточна завжди на тому самому місці) і введення з клавіатури.
import { Keyboard } from './keyboard.js';

const ROWS = ['ЙЦУКЕНГШЩЗХЇҐ', 'ФІВАПРОЛДЖЄ', 'ЯЧСМИТЬБЮ'];
const CODES = ['KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash', 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote', 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period'].map(s => s.split(' '));
const BY_CODE = {}; ROWS.forEach((r, i) => [...r].forEach((ch, j) => { BY_CODE[CODES[i][j]] = ch; }));
BY_CODE.Space = ' ';
const PAST = 7; // скільки пройдених літер ще видно

export class Typing {
  constructor(on) {
    this.on = on; this.row = document.getElementById('row'); this.active = false; this.queue = []; this.i = 0; this.idle = 0; this.misses = 0; this.tiles = []; this.p = 0;
    this.kb = new Keyboard(document.getElementById('kb'), c => this.press(c));
    addEventListener('resize', () => this.place());
    addEventListener('keydown', e => {
      if (!this.active || e.repeat || e.target.closest?.('input')) return;
      const ch = e.key.length === 1 ? e.key.toLocaleUpperCase('uk') : ''; if ((e.ctrlKey || e.metaKey || e.altKey) && ch !== 'Ґ') return; // Ґ набирають з AltGr
      const phys = BY_CODE[e.code]; if (!phys && !/\p{L}/u.test(ch)) return;
      e.preventDefault(); this.press(ch, ch === 'Ґ' ? ch : phys); // приймаємо й тоді, коли увімкнена інша розкладка
    });
  }
  get cur() { return this.queue[0]; }
  begin(deck) { this.stop(); this.deck = deck; this.word = 0; this.i = 0; this.idle = 0; this.misses = 0; this.fill(); this.active = true; this.row.classList.add('on'); this.place(true); this.kb.show(true); this.aim(); }
  stop() { this.active = false; this.queue = []; this.tiles = []; this.p = 0; this.row.replaceChildren(); this.row.classList.remove('on'); this.kb.show(false); }
  fill() { while (this.queue.length < 5) { const w = this.deck.next(); if (!w) break; this.queue.push(w); this.on.coming?.(w); this.word++; for (const c of w) { const el = document.createElement('div'); el.className = 'tile new'; const s = document.createElement('span'); s.textContent = c; if (c === ' ') s.className = 'space'; el.append(s); this.row.append(el); this.tiles.push({ el, w: this.word }); if (c === ' ') this.word++; } } }
  aim() { this.kb.target(this.cur?.[this.i]); this.row.setAttribute('aria-label', this.cur ? `${this.cur}. Натисни ${this.cur[this.i] === ' ' ? 'пробіл' : this.cur[this.i]}` : ''); }
  // Поточна літера стоїть у кільці; майбутні під'їжджають справа, пройдені меншають і тануть зліва
  place(now) {
    const W = innerWidth, S = this.tiles[0]?.el.offsetWidth || 100, X0 = W * (W < 700 ? .3 : .4), T = this.tiles, c = T[this.p]; if (now) this.row.classList.add('still');
    const left = c ? T.filter((t, i) => i > this.p && t.w === c.w).length : 0, room = (W - X0 - S / 2 - 24) / Math.max(left, 1) / S - .1, near = Math.min(.74, Math.max(.34, room));
    const size = i => (i === this.p ? 1 : i > this.p ? (T[i].w === c.w ? near : .5) : .42), gap = (a, b) => S * (T[a].w === T[b].w ? .09 : .3);
    const put = (i, x) => { const t = T[i], d = i - this.p, k = size(i); t.el.className = 'tile' + (d ? (d < 0 ? ' past' : T[i].w === c.w ? ' same' : ' next') : ' now'); t.el.style.transform = `translate(${x - S / 2}px,0) scale(${k})`; t.el.style.opacity = d === 0 ? 1 : d > 0 ? (T[i].w === c.w ? 1 : Math.max(.25, .85 - .07 * d)) : Math.max(0, .6 + d * .085); };
    let x = X0; if (c) put(this.p, x); for (let i = this.p + 1; i < T.length; i++) { x += S * (size(i - 1) + size(i)) / 2 + gap(i - 1, i); put(i, x); }
    x = X0; for (let i = this.p - 1; i >= 0; i--) { x -= S * ((i + 1 === this.p ? 1 : size(i + 1)) + size(i)) / 2 + (T[i + 1] ? gap(i, i + 1) : S * .09); put(i, x); }
    if (now) { void this.row.offsetWidth; this.row.classList.remove('still'); }
  }
  tick(dt) { this.kb.update(dt); if (this.active && !document.hidden) { const a = this.idle; this.idle += dt; if (Math.floor(a / 4) < Math.floor(this.idle / 4) && this.idle < 13) this.on.help?.(this.cur[this.i]); } }
  press(ch, phys) {
    if (!this.active) return; const want = this.cur[this.i]; if (ch === ' ' && !this.cur.includes(' ')) return; // пробіл поза реченням не помилка
    this.on.any?.();
    if (ch === want || phys === want) {
      const time = this.idle, misses = this.misses, unit = this.cur, n = unit.length; this.i++; this.idle = 0; this.misses = 0; const full = this.i === n; this.kb.hit(want, true); this.p++;
      if (full) { this.queue.shift(); this.i = 0; this.fill(); }
      while (this.p > PAST) { this.tiles.shift().el.remove(); this.p--; }
      this.place(); this.aim(); this.on.good(want, { full, n, time, misses, unit });
      if (!this.queue.length) { this.active = false; this.row.classList.remove('on'); this.on.end(); }
    } else { this.misses++; this.kb.hit(phys && phys in this.kb.keys ? phys : ch, false); this.on.bad(want); const e = this.tiles[this.p].el.firstChild; e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); }
  }
}
