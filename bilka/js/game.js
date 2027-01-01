// Хід гри: вхід → «сьогодні вчимо» → рівень на 20 натискань → «ми вивчили» → наступний рівень.
import { LEVELS, KIND, PRESSES, ALPHABET, Deck, record, nextLevel, unlocked, drill, daily, today } from './program.js';
import { Store } from './store.js';
import { Typing } from './typing.js';
import { CHAPTERS, place } from './story.js';
import { GAMES } from './mini.js';

const ALL = new URLSearchParams(location.search).has('all'); // ?all — для дорослих: усі рівні й ігри відкрито

const $ = id => document.getElementById(id);
const NOTE = { letters: 'Натискай літеру, яку бачиш. Нові літери траплятимуться частіше.', syllables: 'Читай склад зліва направо й друкуй літеру за літерою.', words: 'Тепер справжні слова. Прочитай і надрукуй.', review: 'Згадаємо все, що вже вивчили.', drill: 'Ці літери ще не даються. Трохи потренуємо їх, і можна йти далі.', daily: 'Літери, слова й речення. Пробіл натискай великим пальцем.' };
const TITLE = { letters: ['Сьогодні вчимо', 'Ми вивчили'], review: ['Повторюємо', 'Ми повторили'], drill: ['Потренуймо', 'Тепер виходить!'], daily: ['Сьогодні тренуємо', 'Тренування зроблено!'] };
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;

export class Game {
  constructor(world) { // world: {press(full,n), miss(), wake(), celebrate(), card(on), say(...тексти), hush(), fetch(текст)}
    this.w = world; this.store = new Store(); this.level = null;
    this.typing = new Typing({
      any: () => world.wake(),
      good: (ch, r) => { this.done++; this.miss += r.misses; if (ch !== ' ') { const hard = record(this.store.p, ch, r.time, r.misses); if (hard) this.hard[ch] = (this.hard[ch] || 0) + 1 + r.misses; } this.bar(); if (r.full) world.say(r.unit); // літеру чуємо після натискання, склад і слово — коли прочитано до кінця
        world.press(r.full, r.n); },
      bad: () => world.miss(), coming: w => world.fetch(w), help: c => { if (c !== ' ') world.say(c); }, // довго думає — підказуємо голосом
       end: () => { this.timer = setTimeout(() => this.finish(), 1100); },
    });
    $('play').onclick = () => this.play(); $('again').onclick = () => this.intro(this.level); $('forward').onclick = () => { const g = this.game; this.game = null; g ? this.miniIntro(g) : this.intro(this.then || nextLevel(this.store.p)); };
    $('sGo').onclick = () => this.intro(this.level, true); $('mGo').onclick = () => { if (this.mOver) return this.leaveMini(); world.wake(); this.open(null); document.body.classList.add('mini'); world.mini(this.cur.id); }; $('mAgain').onclick = () => { this.miniIntro(this.cur); $('mGo').onclick(); }; $('mSkip').onclick = () => this.leaveMini();
    $('iLetters').onclick = $('dLetters').onclick = e => { const t = e.target.closest('span')?.textContent; if (t) { world.wake(); world.say(t); } };
    $('lvl').onclick = () => this.map(); $('mapClose').onclick = () => this.mapBack(); $('who').onclick = () => this.account();
    $('guest').onclick = () => this.ready(); $('logout').onclick = () => { this.store.logout(); this.score(); this.account(); };
    $('create').onclick = () => this.enter(true); $('auth').addEventListener('submit', e => { e.preventDefault(); this.enter(false); });
    for (const f of ['name', 'pass']) $(f).addEventListener('input', () => { $('create').hidden = true; $('msg2').textContent = ''; });
    addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !e.target.closest?.('input,button')) { const b = document.querySelector('.card:not([hidden]) [data-go]'); if (b) { e.preventDefault(); b.click(); } } if (e.key === 'Escape' && !$('map').hidden) this.mapBack(); });
    this.store.onsync = () => { this.score(); $('sync').textContent = this.store.synced === false ? 'Прогрес поки лише на цьому пристрої. Перевір інтернет або вийди й увійди знову.' : ''; };
    this.score(); if (this.store.me) { this.ready(); this.store.save(); } else this.account();
  }
  open(id) { clearTimeout(this.timer); if (id && id !== 'mini') this.quitMini(); for (const c of document.querySelectorAll('.card')) c.hidden = c.id !== id; document.body.classList.toggle('carded', !!id); this.w.card(!!id); if (id) $(id).querySelector('[data-go]')?.focus({ preventScroll: true }); }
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
  // нова картина починається з розповіді, далі на кожному рівні — крок історії
  intro(l, told) {
    this.typing.stop(); this.quitMini(); this.level = l; this.head(); const s = this.scene = place(l); this.w.enter(s.c.theme, s.c.friends);
    if (s.first && !told && l.kind !== 'drill') { this.open('story'); $('sKind').textContent = `Картина ${s.c.i + 1} з ${CHAPTERS.length}`; $('sTitle').textContent = s.c.title; $('sText').textContent = s.c.intro; return; }
    this.open('intro'); $('iStory').textContent = l.kind === 'drill' ? '' : s.text;
    $('iKind').textContent = `Рівень ${l.n}. ${KIND[l.kind]}`; $('iTitle').textContent = TITLE[l.kind]?.[0] || 'Читаємо з літерами'; if (l.kind === 'daily') $('iKind').textContent = `${KIND.daily}. День ${l.day}`;
    this.chips($('iLetters'), l.kind === 'review' ? LEVELS.filter(x => x.kind === 'letters' && x.block > l.block - 4 && x.block <= l.block).map(x => x.fresh).join('') : l.fresh);
    if (l.kind !== 'review') { for (const c of l.fresh) this.w.fetch(c); this.w.say(...l.fresh); }
    $('iNote').textContent = NOTE[l.kind] + (l.fresh.includes('Ґ') ? ' Літеру Ґ набирають клавішами AltGr + Г.' : '');
  }
  head() { $('lvlN').textContent = this.level.kind === 'daily' ? 'Тренування' : `Рівень ${this.level.n}`; $('bar').style.width = '0%'; }
  play() { this.w.wake(); this.w.hush(); this.done = 0; this.miss = 0; this.hard = {}; this.open(null); $('bar').style.width = '0%'; document.activeElement?.blur?.(); this.deck = new Deck(this.level, this.store.p); this.typing.begin(this.deck); }
  /* мініігри: після кожного третього рівня */
  miniIntro(g) { this.typing.stop(); this.quitMini(); this.cur = g; this.mOver = false; this.open('mini'); $('mKind').textContent = 'Перепочинок'; $('mTitle').textContent = g.title; $('mText').textContent = matchMedia('(pointer: coarse)').matches ? g.how.replace(/ стрілками/, '') + ' Веди пальцем по екрану.' : g.how; $('mGo').textContent = 'Грати'; $('mSkip').hidden = false; $('mAgain').hidden = true; }
  miniDone(n) { const p = this.store.p, got = Math.min(n, 40); p.acorns += got; this.score(); this.store.save(); document.body.classList.remove('mini'); this.mOver = true; this.open('mini'); this.w.celebrateMini?.(); $('mKind').textContent = this.cur.title; $('mTitle').textContent = n > 14 ? 'Оце спритність!' : n > 5 ? 'Чудова гра!' : 'Гарна розминка!'; $('mText').textContent = `${this.cur.res(n)}. Жолудів у скарбничку: ${got}.`; $('mGo').textContent = 'Далі'; $('mSkip').hidden = true; $('mAgain').hidden = false; }
  quitMini() { document.body.classList.remove('mini'); this.w.miniStop(); }
  leaveMini() { this.intro(this.then || nextLevel(this.store.p)); }
  bar() { $('bar').style.width = Math.min(100, this.done / (this.level.presses || PRESSES) * 100) + '%'; }
  finish() {
    const l = this.level, p = this.store.p, stars = this.miss <= 1 ? 3 : this.miss <= 5 ? 2 : 1, weak = Object.entries(this.hard).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
    // одна зірка: рівень ще не зараховано, спершу коротке тренування; після нього далі можна завжди
    const need = stars === 1 && !p.stars[l.id] && l.kind !== 'drill' && l.kind !== 'daily' && weak.length > 0;
    if (l.kind === 'daily') { const d = p.daily; if (d.last !== today()) p.daily = { n: d.n + 1, last: today() }; } else if (l.kind === 'drill') p.stars[l.id] = Math.max(p.stars[l.id] || 0, 1); else if (!need) p.stars[l.id] = Math.max(p.stars[l.id] || 0, stars);
    this.then = need ? drill(l, weak) : l.kind === 'daily' ? daily(p) : LEVELS[l.n] || daily(p); this.store.save(); this.w.celebrate(); this.open('done');
    const sc = this.scene, end = sc.last && !need && l.kind !== 'daily'; if (end) this.w.goal(sc.c.goal); $('dStory').textContent = end ? sc.c.end : ''; this.game = !need && l.kind !== 'daily' && l.n % 3 === 0 ? GAMES[(l.n / 3 - 1) % GAMES.length] : l.kind === 'daily' ? GAMES[p.daily.n % GAMES.length] : null;
    $('dTitle').textContent = need ? 'Майже вийшло!' : TITLE[l.kind]?.[1] || 'Ми прочитали';
    const used = l.kind !== 'review' ? l.fresh : [...new Set(this.deck.out.join(''))].join('');
    if (l.kind === 'syllables' || l.kind === 'words') { $('dLetters').replaceChildren(...[...new Set(this.deck.out)].slice(0, 6).map(w => { const s = document.createElement('span'); s.textContent = w; s.className = 'wide'; return s; })); } else this.chips($('dLetters'), used);
    $('dStars').querySelectorAll('path').forEach((s, i) => s.classList.toggle('on', i < stars)); $('dStars').setAttribute('aria-label', `${stars} ${plural(stars, 'зірка', 'зірки', 'зірок')} з 3`);
    $('dNote').textContent = end ? '' : need ? `Потренуймо ${weak.join(', ')}, і рівень ${l.n} буде пройдено.` : l.kind === 'daily' ? `День ${p.daily.n}. Приходь завтра!` : l.kind === 'drill' ? 'Рівень пройдено. Можна йти далі.' : weak.length ? `Ще потренуємо: ${weak.join(', ')}. ${weak.length > 1 ? 'Ці літери траплятимуться' : 'Ця літера траплятиметься'} частіше.` : 'Без вагань! Можна йти далі.';
    $('forward').textContent = need ? 'Потренувати' : l.kind === 'daily' ? 'Ще одне' : l.n < LEVELS.length ? `Рівень ${l.n + 1}` : 'Щоденне тренування'; if (this.game) $('forward').textContent = 'Перепочинок: гра!'; $('again').hidden = l.kind === 'daily' || l.kind === 'drill';
  }

  /* програма */
  map() {
    this.back = document.querySelector('.card:not([hidden])')?.id || null; if (document.body.classList.contains('mini')) { this.quitMini(); this.back = 'mini'; } if (this.back === 'map') return this.mapBack(); if (!this.back) this.typing.stop(); const p = this.store.p, cur = nextLevel(p); this.open('map');
    const rows = []; for (const l of LEVELS) { let r = rows[l.block]; if (!r) { r = rows[l.block] = document.createElement('li'); const b = document.createElement('b'); b.textContent = [...l.fresh].join(' '); const d = document.createElement('div'); r.append(b, d); }
      const b = document.createElement('button'), st = p.stars[l.id] || 0; b.type = 'button'; b.disabled = !ALL && !unlocked(p, l); b.className = l === cur ? 'cur' : ''; b.innerHTML = '<span></span><i></i>'; b.firstChild.textContent = { letters: 'Літери', syllables: 'Склади', words: 'Слова', review: 'Разом' }[l.kind]; b.lastChild.textContent = st ? '★'.repeat(st) : b.disabled ? 'потім' : 'грати'; b.setAttribute('aria-label', `Рівень ${l.n}, ${KIND[l.kind]}`); b.onclick = () => this.intro(l); r.lastChild.append(b); }
    // назва картини перед її рядами
    for (const c of [...CHAPTERS].reverse()) { const h = document.createElement('li'); h.className = 'chap'; h.textContent = `${c.i + 1}. ${c.title}`; rows.splice(c.blocks[0], 0, h); }
    if (ALL) { const r = document.createElement('li'), b = document.createElement('b'), d = document.createElement('div'); b.textContent = 'Ігри'; for (const g of GAMES) { const x = document.createElement('button'); x.type = 'button'; x.textContent = g.title; x.onclick = () => this.miniIntro(g); d.append(x); } r.append(b, d); rows.unshift(r); }
    if (cur.kind === 'daily') { const r = document.createElement('li'), b = document.createElement('b'), d = document.createElement('div'), g = document.createElement('button'); b.textContent = 'А–Я'; g.type = 'button'; g.className = 'cur'; g.textContent = 'Щоденне тренування'; g.onclick = () => this.intro(cur); d.append(g); r.append(b, d); rows.push(r); }
    $('levels').replaceChildren(...rows); this.chips($('abc'), ALPHABET.join(''), c => { const L = p.letters[c]; return !L || L.n < 4 ? 'off' : L.w > 1.5 ? 'weak' : 'ok'; }); $('levels').querySelector('.cur')?.scrollIntoView({ block: 'center' });
  }
  mapBack() { if (this.back && !['intro', 'mini', 'story'].includes(this.back)) this.open(this.back); else this.intro(this.level || nextLevel(this.store.p)); }
}
