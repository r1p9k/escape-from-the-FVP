// Навчальна програма: 16 кроків. Кожен крок додає 2–3 літери й проходить шлях
// «літери → склади → слова». Усе, що друкує дитина, складене лише з уже знайомих літер.
export const PRESSES = 20; // натискань на рівень
const BLOCKS = ['АО', 'УИ', 'МН', 'ІЕ', 'ЛТ', 'СК', 'РВ', 'ПД', 'БГ', 'ЗЙ', 'ЖШ', 'ХЧ', 'ЯЬ', 'ЮЦ', 'ЄЇ', 'ЩФҐ'];

const WORDS = `МАМА ТАТО ЛІТО ЛИМОН МОЛОТ МІТЛА ТЕМА НОТА НОТИ ЛАМА МИЛО ТІЛО МАЛИНА ТУТ ТАМ НАМ ЛУНА МЕТА ОЛЕНА
КІТ СОН СІК МАК СЛОН КИТ ЛІС НІС СТІЛ КІНО КАСКА МАСКА МАСЛО СИН КОЛО КИЛИМ ЛИСТ ЛИСТОК МІСТО МІСТ СИЛА КОЛЕСО СКЛО КАЛИНА МИСКА НИТКА КОТИК
РАК РИС ВОВК СОВА КОРОВА РУКА ВУЛИК ВІТЕР ВЕСНА ТРАВА РАНОК СИР МОРЕ ЛЕВ КРИЛО ВІКНО СЛОВО РОСА КВІТКА МАРКА
ДІМ ДІД ПАПІР ДЕРЕВО ВОДА ПІСОК СУП ЛІД СЛІД САД ПОЛЕ ЛОПАТА ДИВО ДІТИ ПАВУК ПЕС ПАРК КОПИТО
БІЛКА ГІЛКА ДУБ ГРИБ ГРА ГОРА ГУСАК ГОЛУБ НЕБО РИБА ПИРІГ СНІГ КНИГА БАРАБАН БЕРЕГ БАНАН ГОРОД ДОРОГА
ЗИМА ЗУБ ЗАМОК КОЗА ГАЙ ЙОГУРТ ТРАМВАЙ ЗІРКА ВАЗА КРАЙ МУЗИКА БЕРЕЗА КАЗКА ЛІЙКА СІРИЙ БІЛИЙ МІЙ ТВІЙ
ЖУК ШИШКА ЖАБА КАША МИША ШАПКА ШКОЛА НОЖИК ПТАШКА КНИЖКА ШУБА ЖОЛУДІ ВЕЖА ЛОЖКА МАШИНА ГРУША
ЧАЙ ХЛІБ ХАТА ДАХ МОХ ЧАС ЧОВЕН ГОРІХ ХВІСТ РУЧКА ХМАРА СОНЕЧКО НІЧ МУХА ЧЕРЕПАХА КАЧКА ОЧІ ВЕЧІР
ЯБЛУКО ПЕНЬ КІНЬ ДЕНЬ ОСІНЬ ТІНЬ СІЛЬ ЗЕМЛЯ ЯГОДА ДИНЯ ЯЛИНКА ВЕДМІДЬ ЛЯЛЬКА ВИШНЯ БАТЬКО ПІСНЯ ДЯТЕЛ БАБУСЯ ЛОСЬ ЖОЛУДЬ
ЦУКОР КЛЮЧ ЦИРК ЮШКА САЛЮТ ПАЛЕЦЬ СОНЦЕ МІСЯЦЬ ЛЮДИ ВІВЦЯ СИНИЦЯ ЛЮБОВ ТЮЛЬПАН ПОЛУНИЦЯ ЛИСИЦЯ
ЇЖАК ЇЖА КИЇВ УКРАЇНА ЗАЄЦЬ ЄНОТ ПОЇЗД МОЇ ТВОЇ МАЄ СПІВАЄ КРАЇНА ЧИТАЄ ЗНАЄ ГАЇ
ЩУКА БОРЩ ДОЩ ПЛАЩ ЩАСТЯ ЩЕНЯ ЩОКА ФУТБОЛ ФАРБА ЖИРАФ ШАРФ ЛІФТ КОФТА ФІАЛКА ФОТО ҐУДЗИК ҐАНОК ҐАВА`.split(/\s+/);

// Речення для щоденного тренування після всієї програми
export const SENTENCES = `МАМА ПЕЧЕ ПИРІГ
ТАТО ЧИТАЄ КНИГУ
БІЛКА ГРИЗЕ ГОРІХ
КІТ СПИТЬ НА ЛІЖКУ
ЗАЄЦЬ ЇСТЬ МОРКВУ
ЇЖАК НЕСЕ ГРИБ
НАДВОРІ ЙДЕ ДОЩ
СВІТИТЬ СОНЕЧКО
ДІТИ ЙДУТЬ ДО ШКОЛИ
У ЛІСІ ЖИВЕ ЛОСЬ
ПТАШКИ СПІВАЮТЬ
МИ ЛЮБИМО КАЗКИ
БАБУСЯ ВАРИТЬ БОРЩ
ДЯТЕЛ СТУКАЄ
Я МАЛЮЮ ЖИРАФА
ЩЕНЯ ГРАЄТЬСЯ
ЩУКА ЖИВЕ В РІЧЦІ
НА ДЕРЕВІ СОВА
ПОЇЗД ЇДЕ ДО КИЄВА
ҐАВА СИДИТЬ НА ҐАНКУ
НА СОРОЧЦІ ҐУДЗИК
ЛІТАК ЛЕТИТЬ
ЗИМОЮ ПАДАЄ СНІГ
ВОСЕНИ ЖОВТЕ ЛИСТЯ
ЦЕ МІЙ ДРУГ
У МЕНЕ Є СОБАКА
КОРОВА ДАЄ МОЛОКО
ЖАБА СКАЧЕ ПО ТРАВІ
МИ ГРАЄМО У ФУТБОЛ
ФІАЛКА ПАХНЕ
ЦУКЕРКА СОЛОДКА
МИША ЛЮБИТЬ СИР
ВЕДМІДЬ ШУКАЄ МЕД
Я МИЮ РУКИ
МІЙ ДІМ УКРАЇНА
ДОБРИЙ РАНОК
ДЯКУЮ ТОБІ
НА НЕБІ ХМАРИ
У ЧАШЦІ ЧАЙ`.split('\n');

const SYLLABLES = (() => {
  const s = new Set(), V = [...'АОУИІЕ'];
  for (const c of 'МНЛТСКРВПДБГЗЖШЧФ') for (const v of V) s.add(c + v);
  for (const c of 'МНЛТСКРВДЗ') for (const v of 'АОУІЕ') s.add(v + c);
  for (const c of 'ЛНТДСЗРЦ') { s.add(c + 'Я'); s.add(c + 'Ю'); }
  for (const x of 'ХА ХО ХИ ХІ ХЕ АХ ОХ ЙО АЙ ОЙ ЕЙ ІЙ ИЙ ТАЙ МІЙ ЦЕ ЦІ ЦЕЙ ЯК ЯМ ЯН ЯР АТЬ ОЛЬ ИТЬ УТЬ ЕНЬ ІНЬ ОСЬ АСЬ ЕЦЬ ЮК ЮН МОЄ ТВОЄ МАЄ ДАЄ МОЇ ТВОЇ ЇМ ЇХ ЇЖ ЇЗД ЄН ЄМ ЩА ЩО ЩЕ ЩУ ЩИ ЩІ АЩ ҐА ҐУ ҐЕ'.split(' ')) s.add(x);
  for (const x of ['ТІ', 'СЕ']) s.delete(x);
  return [...s];
})();

// Сусідні завдання стоять в один ряд, тож разом вони не мають утворити негарного слова
const BAD = /ХУ[ЙЇЯЄІ]|ПІЗД|[ЇЄЙ]Б|БЛЯ|СУК[АИІ]|СУЧК|ДУП|ЖОП|СРА|СРІ|СРУ|ПОПА|ПОПУ|ПОПИ|КАКА|КАКИ|ПІСЯ|ПИСЬ|ПІСЬ|СІСЬ|СІСЯ|СИСЬ|СІСІ|ЦИЦ|ГІВН|ГОВН|ГАМН|ЛОХ|ДУР[АНЕИ]|ТУПИ|ЧМО|МАНД|ХЕР|СЕКС|ТРАХ|ПУК[АИ]|КАЛ(?!И)|УБИ|ВБИ|СМЕРТ|ШЛЮХ|ПЕДІ|МУДА|МУДИ/;
export const isBad = s => BAD.test(s);

const has = (w, set) => [...w].every(c => set.includes(c));
export const LEVELS = [];
{
  let known = '';
  BLOCKS.forEach((fresh, b) => {
    known += fresh; const add = (kind, pool, extra = {}) => LEVELS.push({ id: `${b + 1}${kind[0]}`, n: LEVELS.length + 1, block: b, kind, fresh, known, pool, ...extra });
    add('letters', [...known]);
    if (b > 1) add('syllables', SYLLABLES.filter(w => has(w, known) && !isBad(w)));
    if (b > 3) add('words', WORDS.filter(w => has(w, known) && !isBad(w)));
    if (b % 4 === 3) add('review', [...known, ...SYLLABLES.filter(w => has(w, known) && !isBad(w)), ...(b > 3 ? WORDS.filter(w => has(w, known) && !isBad(w)) : [])]);
  });
}
export const KIND = { letters: 'Нові літери', syllables: 'Склади', words: 'Слова', review: 'Повторення', drill: 'Тренування', daily: 'Щоденне тренування' };
export const ALPHABET = [...'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ'];

/* ---------- що дитина вміє: статистика по кожній літері ---------- */
// letters[ч] = {n: натискань, e: помилок, t: звичний час, w: вага — наскільки часто треба повторювати}
export const freshProgress = () => ({ v: 1, stars: {}, letters: {}, avg: 0, acorns: 0, daily: { n: 0, last: '' } });
export function record(p, ch, sec, errors) {
  const L = p.letters[ch] ||= { n: 0, e: 0, t: 0, w: 0 }, t = Math.min(sec, 15), slow = t > Math.max(1.8, 1.7 * (p.avg || 2.4));
  L.n++; L.e += errors; L.t = L.t ? L.t * .7 + t * .3 : t; if (!errors) p.avg = p.avg ? p.avg * .92 + Math.min(t, 6) * .08 : Math.min(t, 6);
  L.w = Math.max(0, Math.min(6, L.w + (slow ? 1.6 : -.6) + (errors ? 1.8 : 0))); return slow || errors > 0;
}
export function merge(a, b) { // прогрес із двох пристроїв: беремо краще, нічого не губимо
  const o = freshProgress(); for (const s of [a, b]) if (s) { for (const k in s.stars || {}) o.stars[k] = Math.max(o.stars[k] || 0, s.stars[k]); for (const k in s.letters || {}) if (!o.letters[k] || s.letters[k].n > o.letters[k].n) o.letters[k] = { ...s.letters[k] }; o.acorns = Math.max(o.acorns, s.acorns || 0); if (s.avg) o.avg = s.avg; }
  for (const s of [a, b]) if (s?.daily) o.daily = { n: Math.max(o.daily.n, s.daily.n || 0), last: [o.daily.last, s.daily.last || ''].sort()[1] };
  return o;
}
export const nextLevel = p => LEVELS.find(l => !p.stars[l.id]) || daily(p);

/* ---------- додаткові заняття ---------- */
// Після рівня на одну зірку: 12 натискань лише на літери, що не далися, впереміш зі знайомими
export const drill = (l, weak) => ({ id: l.id, n: l.n, block: l.block, kind: 'drill', fresh: weak.join(''), known: l.known, pool: [...l.known], presses: 12, of: l });
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Після 46 рівнів: щодня найслабші літери, слова з ними й два речення
export function daily(p) {
  const last = LEVELS.at(-1), hard = c => { const L = p.letters[c] || { n: 0, e: 0, t: 3, w: 1 }; return L.w * 2 + L.t + 4 * L.e / (L.n + 3) + 6 / (L.n + 2) + Math.random() * .6; };
  const weak = [...ALPHABET].sort((a, b) => hard(b) - hard(a)).slice(0, 3); for (const o of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) { const q = o.map(i => weak[i]); if (!isBad([...q, ...q].join(''))) { weak.splice(0, 3, ...q); break; } } // літери поспіль не мають складатись у грубе слово
  const plan = [...weak, ...weak], tail = () => plan.slice(-4).join('').slice(-3);
  const take = (list, n) => { const s = list.map(w => [w, weak.filter(c => w.includes(c)).length + Math.random() * .9]).sort((a, b) => b[1] - a[1]); for (const [w] of s) if (n && !plan.includes(w) && !isBad(tail() + w)) { plan.push(w); n--; } };
  take(WORDS, 4); take(SENTENCES, 2); return { id: 'daily', n: LEVELS.length + 1, block: last.block, kind: 'daily', fresh: weak.join(''), known: last.known, pool: last.pool, plan, presses: plan.join('').length, day: (p.daily?.n || 0) + (p.daily?.last === today() ? 0 : 1) };
}
export const unlocked = (p, l) => l.n <= nextLevel(p).n || !!p.stars[l.id];

/* ---------- добір завдань усередині рівня ---------- */
export class Deck {
  constructor(level, progress) {
    this.l = level; this.p = progress; this.out = []; this.total = 0; this.goal = level.presses || PRESSES;
    // знайомство: нові літери кілька разів поспіль, по черзі
    this.plan = level.kind === 'letters' ? [...level.fresh, ...level.fresh, ...(level.fresh.length < 3 ? level.fresh : '')] : [];
    if (level.kind === 'drill') this.plan = [...level.fresh]; if (level.plan) this.plan = [...level.plan];
    this.seen = {};
  }
  need(ch) { const L = this.p.letters[ch]; return 1 + (L ? L.w * 1.3 : .8) + (this.l.kind !== 'review' && this.l.fresh.includes(ch) ? 1.6 : 0); }
  weight(w) {
    let s = 0, m = 0; for (const c of w) { const k = this.need(c); s += k; m = Math.max(m, k); }
    let k = Math.pow(m * .6 + s / w.length * .4, 1.5) / (1 + 1.6 * (this.seen[w] || 0));
    if (this.l.kind === 'words' || this.l.kind === 'syllables') { if (![...w].some(c => this.l.fresh.includes(c))) k *= .25; if (w.length > 6) k *= .5; }
    if (this.l.kind === 'review' && w.length === 1) k *= 3; if (this.l.kind === 'drill' && this.l.fresh.includes(w)) return (this.out.filter(x => this.l.fresh.includes(x)).length < (this.out.length + 1) * .36 ? 60 : 3) * this.l.known.length / this.l.fresh.length; return k;
  }
  next() { // null — рівень укомплектовано
    if (this.l.plan) { const w = this.plan.shift(); if (!w) return null; this.out.push(w); this.total += w.length; return w; }
    if (this.total >= this.goal) return null;
    const left = this.goal - this.total, tail = this.out.slice(-3).join(''), ok = w => this.out.at(-1) !== w && w.length <= left + 1 && !isBad(tail + w);
    let w = this.plan.shift(); if (!w || !ok(w)) { let pool = this.l.pool.filter(x => ok(x) && !(x.length > 1 && this.out.slice(-3).includes(x))); if (!pool.length) pool = [...this.l.known].filter(ok); if (!pool.length) pool = [...this.l.known];
      const ws = pool.map(x => this.weight(x)); let r = Math.random() * ws.reduce((a, b) => a + b, 0); w = pool.at(-1); for (let i = 0; i < pool.length; i++) if ((r -= ws[i]) <= 0) { w = pool[i]; break; } }
    this.out.push(w); this.seen[w] = (this.seen[w] || 0) + 1; this.total += w.length; return w;
  }
}
