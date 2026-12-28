// Рядок завдань (читаємо зліва направо), розкладка, клавіатура-підказка.
const ROWS = ['ЙЦУКЕНГШЩЗХЇ', 'ФІВАПРОЛДЖЄ', 'ЯЧСМИТЬБЮҐ'];
const CODES = ['KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight', 'KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote', 'KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Backslash'].map(s => s.split(' '));
const BY_CODE = {}; ROWS.forEach((r, i) => [...r].forEach((ch, j) => { BY_CODE[CODES[i][j]] = ch; }));
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };

export class Typing {
  constructor(on) {
    this.on = on; this.row = document.getElementById('row'); this.kb = document.getElementById('kb'); this.active = false; this.queue = []; this.i = 0; this.idle = 0; this.misses = 0;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.kb.innerHTML = ROWS.map(r => `<div>${[...r].map(c => `<button type="button" tabindex="-1" data-c="${c}">${c}</button>`).join('')}</div>`).join('');
    this.kb.addEventListener('pointerdown', e => { const c = e.target.dataset?.c; if (c) { e.preventDefault(); this.press(c); } });
    addEventListener('keydown', e => {
      if (!this.active || e.repeat || e.target.closest?.('input')) return;
      const ch = e.key.length === 1 ? e.key.toLocaleUpperCase('uk') : ''; if ((e.ctrlKey || e.metaKey || e.altKey) && ch !== 'Ґ') return; // Ґ набирають з AltGr
      const phys = BY_CODE[e.code]; if (!phys && !/\p{L}/u.test(ch)) return;
      e.preventDefault(); this.press(ch, ch === 'Ґ' ? ch : phys); // приймаємо й тоді, коли увімкнена інша розкладка
    });
  }
  begin(deck) { this.deck = deck; this.queue = []; this.fill(); this.active = true; this.show(); }
  stop() { this.active = false; this.queue = []; this.row.replaceChildren(); this.kb.classList.remove('on'); }
  fill() { while (this.queue.length < 4) { const w = this.deck.next(); if (!w) break; this.queue.push(w); } }
  get cur() { return this.queue[0]; }
  show(slide) {
    this.i = 0; this.idle = 0; this.misses = 0; this.word = null;
    this.row.replaceChildren(...this.queue.map((w, k) => { const g = el('div', k ? 'word next' : 'word'); g.style.setProperty('--n', Math.max(w.length, 1)); if (k) g.setAttribute('aria-hidden', 'true'); g.append(...[...w].map(c => el('span', '', c))); if (!k) this.word = g; return g; }));
    if (slide) { this.row.classList.remove('slide'); void this.row.offsetWidth; this.row.classList.add('slide'); }
    this.mark();
  }
  mark() {
    if (!this.word) return; [...this.word.children].forEach((e, k) => { e.className = k < this.i ? 'ok' : k === this.i ? 'now' : ''; });
    this.kb.classList.toggle('on', this.active && (this.touch || this.idle > 5));
    for (const b of this.kb.querySelectorAll('button')) b.classList.toggle('hit', b.dataset.c === this.cur?.[this.i] && (!this.touch || this.idle > 2.5 || this.misses > 0));
  }
  tick(dt) { if (!this.active || document.hidden) return; const a = this.idle; this.idle += dt; if ((a <= 5 && this.idle > 5) || (a <= 2.5 && this.idle > 2.5)) this.mark(); }
  press(ch, phys) {
    if (!this.active) return; const want = this.cur[this.i]; this.on.any?.();
    if (ch === want || phys === want) {
      const time = this.idle, misses = this.misses; this.i++; this.idle = 0; this.misses = 0; const n = this.cur.length, full = this.i === n; this.mark();
      this.on.good(want, { full, n, time, misses });
      if (full) { this.queue.shift(); this.fill(); if (this.queue.length) this.show(true); else { this.active = false; this.kb.classList.remove('on'); this.on.end(); } }
    } else { this.misses++; this.on.bad(want); const e = this.word.children[this.i]; e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); this.mark(); }
  }
}
