// Хід гри: вхід → «сьогодні вчимо» → рівень на 20 натискань → «ми вивчили» → наступний рівень.
import { LEVELS, KIND, PRESSES, ALPHABET, Deck, record, nextLevel, unlocked } from './program.js';
import { Store } from './store.js';
import { Typing } from './typing.js';

const $ = id => document.getElementById(id);
const NOTE = { letters: 'Натискай літеру, яку бачиш. Нові літери траплятимуться частіше.', syllables: 'Читай склад зліва направо й друкуй літеру за літерою.', words: 'Тепер справжні слова. Прочитай і надрукуй.', review: 'Згадаємо все, що вже вивчили.' };
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;

export class Game {
  constructor(world) { // world: {press(full,n), miss(), wake(), celebrate(), card(on)}
    this.w = world; this.store = new Store(); this.level = null;
    this.typing = new Typing({
      any: () => world.wake(),
      good: (ch, r) => { this.done++; this.miss += r.misses; const hard = record(this.store.p, ch, r.time, r.misses); if (hard) this.hard[ch] = (this.hard[ch] || 0) + 1; this.bar(); world.press(r.full, r.n); },
      bad: () => world.miss(), end: () => { this.timer = setTimeout(() => this.finish(), 1100); },
    });
    $('play').onclick = () => this.play(); $('again').onclick = () => this.intro(this.level); $('forward').onclick = () => this.intro(LEVELS[this.level.n] || LEVELS.at(-1));
    $('lvl').onclick = () => this.map(); $('mapClose').onclick = () => this.mapBack(); $('who').onclick = () => this.account();
    $('guest').onclick = () => this.ready(); $('logout').onclick = () => { this.store.logout(); this.score(); this.account(); };
    $('create').onclick = () => this.enter(true); $('auth').addEventListener('submit', e => { e.preventDefault(); this.enter(false); });
    for (const f of ['name', 'pass']) $(f).addEventListener('input', () => { $('create').hidden = true; $('msg2').textContent = ''; });
    addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !e.target.closest?.('input,button')) { const b = document.querySelector('.card:not([hidden]) [data-go]'); if (b) { e.preventDefault(); b.click(); } } if (e.key === 'Escape' && !$('map').hidden) this.mapBack(); });
    this.store.onsync = () => { this.score(); $('sync').textContent = this.store.synced === false ? 'Прогрес поки лише на цьому пристрої. Перевір інтернет або вийди й увійди знову.' : ''; };
    this.score(); if (this.store.me) { this.ready(); this.store.save(); } else this.account();
  }
  open(id) { clearTimeout(this.timer); for (const c of document.querySelectorAll('.card')) c.hidden = c.id !== id; document.body.classList.toggle('carded', !!id); this.w.card(!!id); if (id) $(id).querySelector('[data-go]')?.focus({ preventScroll: true }); }
  score() { $('n').textContent = this.store.p.acorns; $('whoName').textContent = this.store.me?.name || 'Увійти'; }
  addAcorn() { this.store.p.acorns++; this.score(); const s = $('score'); s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }

  /* вхід */
  account() {
    this.typing.stop(); const me = this.store.me; this.open('login'); $('hi').textContent = me ? `Грає ${me.name}` : 'Хто грає?'; $('auth').hidden = !!me; $('logout').hidden = !me; $('guest').textContent = me ? 'Грати далі' : 'Грати без входу'; $('msg2').textContent = ''; $('create').hidden = true; $('pass').value = '';
    if (!me && !matchMedia('(pointer: coarse)').matches) $('name').focus();
  }
  async enter(create) {
    const name = $('name').value, pass = $('pass').value, say = t => { $('msg2').textContent = t; }; this.w.wake();
    if (name.trim().length < 2) return say('Напиши ім’я, хоча б 2 літери.'); if (pass.length < 4) return say('Пароль має бути хоча б із 4 знаків.');
    const bs = [$('in'), $('create'), $('guest')]; bs.forEach(b => { b.disabled = true; }); say('Шукаємо гравця…'); const r = await this.store.login(name, pass, create); bs.forEach(b => { b.disabled = false; });
    if (r === 'ok') { $('pass').value = ''; this.score(); return this.ready(); }
    $('create').hidden = r !== 'none'; $('create').textContent = `Створити гравця «${name.trim()}»`;
    say({ none: 'Такого гравця ще немає. Перевір ім’я або створи нового.', wrong: 'Пароль не підходить. Якщо граєш уперше, вибери інше ім’я: це вже зайняте.', wait: 'Забагато спроб. Зачекай хвилинку й спробуй знову.', taken: 'Такий гравець уже є. Натисни «Увійти».', offline: 'Не вдалося зв’язатися зі сховищем. Можна грати без входу: прогрес збережеться на цьому пристрої, а при створенні гравця перейде до нього.' }[r]);
  }
  ready() { this.intro(nextLevel(this.store.p)); }

  /* рівень */
  chips(box, text, cls = () => '') { box.replaceChildren(...[...text].map(c => { const s = document.createElement('span'); s.textContent = c; s.className = cls(c); return s; })); }
  intro(l) {
    this.typing.stop(); this.level = l; this.head(); this.open('intro');
    $('iKind').textContent = `Рівень ${l.n}. ${KIND[l.kind]}`; $('iTitle').textContent = l.kind === 'letters' ? 'Сьогодні вчимо' : l.kind === 'review' ? 'Повторюємо' : 'Читаємо з літерами';
    this.chips($('iLetters'), l.kind === 'review' ? LEVELS.filter(x => x.kind === 'letters' && x.block > l.block - 4 && x.block <= l.block).map(x => x.fresh).join('') : l.fresh);
    $('iNote').textContent = NOTE[l.kind] + (l.fresh.includes('Ґ') ? ' Літеру Ґ набирають клавішами AltGr + Г.' : '');
  }
  head() { $('lvlN').textContent = `Рівень ${this.level.n}`; $('bar').style.width = '0%'; }
  play() { this.w.wake(); this.done = 0; this.miss = 0; this.hard = {}; this.open(null); $('bar').style.width = '0%'; document.activeElement?.blur?.(); this.deck = new Deck(this.level, this.store.p); this.typing.begin(this.deck); }
  bar() { $('bar').style.width = Math.min(100, this.done / PRESSES * 100) + '%'; }
  finish() {
    const l = this.level, p = this.store.p, stars = this.miss <= 1 ? 3 : this.miss <= 5 ? 2 : 1; p.stars[l.id] = Math.max(p.stars[l.id] || 0, stars); this.store.save(); this.w.celebrate(); this.open('done');
    $('dTitle').textContent = l.kind === 'letters' ? 'Ми вивчили' : l.kind === 'review' ? 'Ми повторили' : 'Ми прочитали';
    const used = l.kind === 'letters' ? l.fresh : [...new Set(this.deck.out.join(''))].join(''); const weak = Object.entries(this.hard).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
    if (l.kind === 'syllables' || l.kind === 'words') { $('dLetters').replaceChildren(...[...new Set(this.deck.out)].slice(0, 6).map(w => { const s = document.createElement('span'); s.textContent = w; s.className = 'wide'; return s; })); } else this.chips($('dLetters'), used);
    $('dStars').querySelectorAll('path').forEach((s, i) => s.classList.toggle('on', i < stars)); $('dStars').setAttribute('aria-label', `${stars} ${plural(stars, 'зірка', 'зірки', 'зірок')} з 3`);
    $('dNote').textContent = weak.length ? `Ще потренуємо: ${weak.join(', ')}. ${weak.length > 1 ? 'Ці літери траплятимуться' : 'Ця літера траплятиметься'} частіше.` : 'Без вагань! Можна йти далі.';
    $('forward').textContent = l.n < LEVELS.length ? `Рівень ${l.n + 1}` : 'Ще раз останній';
  }

  /* програма */
  map() {
    this.back = document.querySelector('.card:not([hidden])')?.id || null; if (this.back === 'map') return this.mapBack(); if (!this.back) this.typing.stop(); const p = this.store.p, cur = nextLevel(p); this.open('map');
    const rows = []; for (const l of LEVELS) { let r = rows[l.block]; if (!r) { r = rows[l.block] = document.createElement('li'); const b = document.createElement('b'); b.textContent = [...l.fresh].join(' '); const d = document.createElement('div'); r.append(b, d); }
      const b = document.createElement('button'), st = p.stars[l.id] || 0; b.type = 'button'; b.disabled = !unlocked(p, l); b.className = l === cur ? 'cur' : ''; b.innerHTML = '<span></span><i></i>'; b.firstChild.textContent = { letters: 'Літери', syllables: 'Склади', words: 'Слова', review: 'Разом' }[l.kind]; b.lastChild.textContent = st ? '★'.repeat(st) : b.disabled ? 'потім' : 'грати'; b.setAttribute('aria-label', `Рівень ${l.n}, ${KIND[l.kind]}`); b.onclick = () => this.intro(l); r.lastChild.append(b); }
    $('levels').replaceChildren(...rows); this.chips($('abc'), ALPHABET.join(''), c => { const L = p.letters[c]; return !L || L.n < 4 ? 'off' : L.w > 1.5 ? 'weak' : 'ok'; }); $('levels').querySelector('.cur')?.scrollIntoView({ block: 'center' });
  }
  mapBack() { if (this.back && this.back !== 'intro') this.open(this.back); else this.intro(this.level || nextLevel(this.store.p)); }
}
