'use strict';
// ===== Точка входу: лобі (HTML, мишка), цикл, пауза =====
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const lobbyEl = document.getElementById('lobby');
let VW = 0, VH = 0;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  VW = window.innerWidth; VH = window.innerHeight;
  canvas.width = Math.round(VW * dpr); canvas.height = Math.round(VH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let state = 'lobby';
let paused = false;

const LOC_INFO = {
  fields: 'Відкриті поля, лісосмуги, окопи, тюки сіна',
  forest: 'Багато дерев і кущів, бліндажі, колоди',
  city: 'Руїни з поверхами, завали, каналізація',
  mixed: 'Поля → ліс → місто на одній мапі',
  mall: 'Зимовий вечір: величезний ТРЦ, скляний атріум, ескалатори, підземний паркінг',
};
const ACTION_NAMES = [
  ['left', 'right', 'up', 'down', 'Рух'], ['sprint', 'Прискорення'], ['interact', 'Дія'], ['dig', 'Копати'],
  ['fire', 'Вогонь'], ['special', 'Спец'], ['aim', 'Позиція / огляд'], ['drop', 'Викласти'], ['build', 'Двері з фанери'], ['roll', 'Кувирок'],
];

// налаштування, що запам'ятовуються між запусками (якщо браузер дозволяє)
function loadPref(k, def) { try { const v = localStorage.getItem('fpv.' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
function savePref(k, v) { try { localStorage.setItem('fpv.' + k, JSON.stringify(v)); } catch (e) { /* без збереження */ } }

const Lobby = {
  slots: [],
  loc: 0,
  len: loadPref('len', 0),           // довжина мапи (індекс у MAP_LENGTHS)
  controls: loadPref('controls', true), // рядок керування згори під час гри
  mode: loadPref('mode', 'escape'),     // 'escape' — втеча до укриття, 'dm' — дезматч на рахунок
  dmMin: loadPref('dmMin', 10),         // тривалість дезматчу, хв
  menuFor: -1, // індекс картки з відкритим меню вибору керування
  status() {
    const n = this.slots.length;
    const hu = this.slots.filter((s) => s.role === 'human').length;
    if (!this.slots.some((s) => !s.bot)) return { ok: false, text: 'Додайте хоча б одного живого гравця' };
    if (this.mode === 'team') return { ok: true, text: 'Усе готово! Решту заповнять боти: у кожній команді щонайменше ' + TEAM_HUMANS + ' людини й ' + TEAM_DRONES + ' дрони' };
    if (n < 2) return { ok: false, text: 'Потрібно щонайменше 2 учасники — додайте гравця або бота' };
    if (hu < 1) return { ok: false, text: 'Потрібна хоча б одна людина' };
    if (hu === n) return { ok: false, text: 'Потрібен хоча б один дрон' };
    return { ok: true, text: 'Усе готово — можна починати!' };
  },
  renumber() {
    let pn = 0, bn = 0;
    this.slots.forEach((s, i) => { s.name = s.bot ? 'Бот ' + ++bn : 'Гравець ' + ++pn; s.color = PLAYER_COLORS[i]; });
  },
  autoRole() {
    const hu = this.slots.filter((s) => s.role === 'human').length;
    return this.slots.length === 0 ? 'human' : hu > this.slots.length - hu ? 'drone' : 'human';
  },
  add(scheme) {
    if (this.slots.length >= 8) return;
    const bot = scheme === 'bot';
    this.slots.push({ scheme: bot ? 'bot' + Math.random() : scheme, bot, role: this.autoRole(), level: 1, team: this.slots.length % 2 });
    this.renumber(); this.menuFor = -1; Sfx.click();
  },
};

function keyHtml(c) {
  return ACTION_NAMES.map((a) => {
    const name = a[a.length - 1];
    const keys = a.slice(0, -1).map((k) => '<kbd>' + c.label(k) + '</kbd>').join('');
    return name + ' ' + keys;
  }).join(' · ');
}

function renderLobbyDOM() {
  if (NET.role === 'client') { lobbyEl.innerHTML = netWaitHtml(); menuMount(); return; }
  const L = Lobby, st = L.status();
  const used = new Set(L.slots.map((s) => s.scheme));
  let cards = '';
  const nCards = Math.max(4, Math.min(8, L.slots.length + 1));
  for (let i = 0; i < nCards; i++) {
    const s = L.slots[i];
    if (!s) {
      if (i === L.slots.length) {
        cards += '<div class="card add-card">' +
          '<button class="add" data-act="add" data-scheme="kb"' + (used.has('kb') ? ' disabled title="Клавіатура вже зайнята"' : '') + '><b>⌨️</b>Гравець<small>клавіатура</small></button>' +
          '<button class="add" data-act="add" data-scheme="bot"><b>🤖</b>Бот<small>комп\'ютер</small></button></div>';
      } else cards += '<div class="card empty"></div>';
      continue;
    }
    const c = s.bot ? null : s.remote ? { name: '🌐 По мережі' + (s.pname ? ': ' + s.pname : ''), label: (a) => codeLabel(KB_SCHEMES.kb.keys[a][0]) } : CONTROLLERS[s.scheme];
    const role = '<div class="seg">' +
      '<button data-act="role" data-i="' + i + '" data-v="human" class="' + (s.role === 'human' ? 'on' : '') + '">🏃 Людина</button>' +
      '<button data-act="role" data-i="' + i + '" data-v="drone" class="' + (s.role === 'drone' ? 'on' : '') + '">🛸 FPV-дрон</button></div>';
    const extra = s.bot
      ? '<div class="seg small">' + BOT_LEVELS.map((lv, k) => '<button data-act="level" data-i="' + i + '" data-v="' + k + '" class="' + (s.level === k ? 'on' : '') + '">' + lv.name + '</button>').join('') + '</div>'
      : '<div class="keys">' + keyHtml(c) + '</div>';
    const teamSeg = L.mode === 'team' ? '<div class="seg small">' + TEAMS.map((tm, k) => '<button data-act="team" data-i="' + i + '" data-v="' + k + '" style="--tc:' + tm.col + '" class="team ' + ((s.team || 0) === k ? 'on' : '') + '">🚩 ' + tm.name + '</button>').join('') + '</div>' : '';
    cards += '<div class="card filled" style="--pc:' + (L.mode === 'team' ? TEAMS[s.team || 0].col : s.color) + '">' +
      '<button class="x" title="Прибрати" data-act="remove" data-i="' + i + '">✕</button>' +
      '<div class="name">' + s.name + '</div><div class="sub">' + (s.bot ? 'Комп\'ютер' : c.name) + '</div>' +
      role + teamSeg + extra + '</div>';
  }
  const locs = LOCATIONS.map((l, k) => '<button class="loc ' + (L.loc === k ? 'on' : '') + '" data-act="loc" data-v="' + k + '"><b>' + l.name.replace(/ \(.*\)/, '') + '</b><span>' + LOC_INFO[l.id] + '</span></button>').join('');
  const keyRows = [
    ['Рух', '<kbd>A</kbd><kbd>D</kbd> або <kbd>←</kbd><kbd>→</kbd>'],
    ['Вгору: стрибок, драбина, підвестися', '<kbd>W</kbd> або <kbd>↑</kbd>'],
    ['Вниз: присісти, лягти; на бігу — кидок', '<kbd>S</kbd> або <kbd>↓</kbd>'],
    ['Прискорення / форсаж', '<kbd>Shift</kbd>'],
    ['Позиція для стрільби (тримати) / огляд дрона', '<kbd>Пробіл</kbd>'], ['Миша (людина): ПКМ — позиція, курсор — приціл, ЛКМ — вогонь', '<kbd>ПКМ</kbd><kbd>ЛКМ</kbd>'],
    ['Вогонь / підрив дрона / удар', '<kbd>F</kbd> або <kbd>J</kbd>'],
    ['Дія: сісти, підібрати, сховатися / тип скиду', '<kbd>E</kbd>'],
    ['Копати (зі Shift — протитанковий рів)', '<kbd>R</kbd>'],
    ['Спец: РЕБ / скид з дрона', '<kbd>Q</kbd>'],
    ['1 — викинути каністру / покласти предмет, 2 — аптечка (5 с), 3 — граната / коктейль Молотова в руку (кидок — кнопкою пострілу; 1 — назад до зброї)', '<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd>'],
  ].map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('');

  lobbyEl.innerHTML = menuMusicBtn() + '<div class="wrap">' +
    '<header><div class="scene-slot"></div><h1>ВТЕЧА ВІД FPV</h1><p>Людина біжить до укриття, дрон не дає їй утекти. За цим ПК — один гравець на клавіатурі, решта — боти або друзі по мережі.</p></header>' +
    '<h2>Гра по мережі</h2>' + netLobbyHtml() +
    '<h2>Учасники</h2><div class="slots">' + cards + '</div>' +
    '<h2>Локація</h2><div class="locs">' + locs + '</div>' +
    '<h2>Режим гри</h2><div class="opts">' +
    '<div class="opt"><span>Режим</span><div class="seg">' +
    '<button data-act="mode" data-v="escape" class="' + (L.mode === 'escape' ? 'on' : '') + '">🏃 Втеча</button>' +
    '<button data-act="mode" data-v="dm" class="' + (L.mode === 'dm' ? 'on' : '') + '">⚔️ Дезматч</button>' +
    '<button data-act="mode" data-v="team" class="' + (L.mode === 'team' ? 'on' : '') + '">🚩 Команди</button></div>' +
    '<small>' + (L.mode === 'team'
      ? 'Сині зліва, жовті справа, у кожній команді — люди й дрони. Будівлю чи бліндаж захоплює людина: 15 с усередині без ворогів (двоє — удвічі швидше). Захоплене дає прапор, відновлення, точку злету дронів і очки. Захопив ворожу базу — перемога, інакше за рахунком'
      : L.mode === 'dm'
      ? 'Безліміт дронів і життів, гра на рахунок: збитий дрон +1, укриття +3 (і знову зі старту), дронщику +3 за вбивство'
      : 'Добігти до укриття. У людини 3 життя, відновлення там, де натягнула маскувальну сітку. Дронів безліміт') + '</small></div>' +
    (L.mode !== 'escape' ? '<div class="opt"><span>Тривалість гри</span><div class="seg">' + [5, 10, 15, 20, 30].map((m) => '<button data-act="dmMin" data-v="' + m + '" class="' + (L.dmMin === m ? 'on' : '') + '">' + m + ' хв</button>').join('') + '</div></div>' : '') +
    '</div>' +
    '<h2>Налаштування</h2><div class="opts">' +
    '<div class="opt"><span>Довжина мапи</span><div class="seg">' + MAP_LENGTHS.map((m, k) => '<button data-act="len" data-v="' + k + '" class="' + (L.len === k ? 'on' : '') + '">' + m.name + ' · ' + (m.width / 10 / 1000).toFixed(1) + ' км</button>').join('') + '</div>' +
    '<small>На дуже довгій мапі в одній зі схованок захований бонус «Альоша»</small></div>' +
    '<div class="opt"><span>Підказки керування згори під час гри</span><div class="seg">' +
    '<button data-act="controls" data-v="1" class="' + (L.controls ? 'on' : '') + '">Показувати</button>' +
    '<button data-act="controls" data-v="0" class="' + (!L.controls ? 'on' : '') + '">Сховати</button></div></div></div>' +
    '<div class="start-row"><button class="start" data-act="start"' + (st.ok ? '' : ' disabled') + '>ПОЧАТИ ГРУ</button>' +
    '<span class="status ' + (st.ok ? 'ok' : '') + '">' + st.text + '</span></div>' +
    '<h2>Як грати</h2><div class="help">' +
    '<section><h3>🏃 Людина — добігти до укриття праворуч</h3><ul>' +
    '<li><b>Рух</b>: біг; <b>↑</b> — стрибок, залізти на уступ чи драбину; <b>↓</b> — присісти, ще раз — лягти й повзти</li>' +
    '<li><b>↓ на бігу</b> — різкий кидок на землю, щоб ухилитися від дрона</li>' +
    '<li><b>Прискорення</b> — кілька секунд швидкого бігу</li>' +
    '<li><b>Дія</b> — сісти в техніку (потрібне пальне), підібрати, сховатися в бліндаж / нору / тунель</li>' +
    '<li><b>Тунелі</b> — вириті ходи під землею: йдеш зігнувшись, виходи — похилі спуски або лази з драбиною. <b>Вгору</b> біля виходу — підніматися, нагорі <b>Дія</b> — вилізти</li>' +
    '<li><b>Лопата</b> («ЛОП») — 50 м копання (повільно): <b>Дія</b> на вільній землі — викопати спуск; у тунелі на краю <b>Вниз + вбік</b> — копати далі, <b>Вгору</b> — новий вихід. Скінчилася лопата в кінці галереї — вихід докопується сам (якщо нагорі стіна чи будівля — тунель іде далі, поки не мине її)</li>' +
    '<li>Вибухи дронів <b>пробивають стіни й перекриття</b></li>' +
    '<li><b>З нори й бліндажа можна стріляти</b>: тримай <b>Позицію</b> — визирнеш з отвору чи бійниці. Сектор обмежений: з нори вниз не стріляєш, з бійниці — лише вузький сектор майже горизонтально. З окопу — тільки вгору через бруствер. Після пострілу дрон тебе бачить, а вибух біля отвору б\'є сильніше</li>' +
    '<li><b>Удар</b>: впритул до «ждуна» чи дрона, що підлетів, <b>Вогонь</b> без позиції — збити його ударом</li>' +
    '<li><b>Вогонь</b> одразу — з руки: ствол сам наводиться на найближчий дрон, але розкид великий, а на бігу — шалений. <b>Позиція</b> (тримати) — зупинитися й цілитися точно: ↑↓ кут, ←→ бік, <b>Вогонь</b> — стріляти. Або мишею: ПКМ — позиція, приціл за курсором, ЛКМ — постріл. З далекобійної зброї камера відходить (снайперка — найдалі)</li>' +
    '<li><b>Гранати</b> (2 на старті, знахідка «ГРН» — ще 2, до 4): клавіша <b>3</b> — кинути вперед-угору, з <b>Позицією</b> — під обраним кутом. Вибух через 2,2 с; дрон ближче 7 м — збитий. Свої теж страждають</li>' +
    '<li><b>Речі побуту</b> в будівлях — банки з огірками, стільці, табурети, каструлі, цегла, праски, телевізори. <b>Дія</b> — взяти в руки, <b>Вогонь</b> — кинути (з <b>Позицією</b> — під кутом), <b>1</b> — покласти. Влучання збиває дрон. Кидок — до ~30 м, угору ~10–15 м: найкраще з вікон і з даху</li>' +
    '<li><b>Укріплення</b> будівлі після маскувальної сітки: біля вікна чи пролому <b>Дія</b> — забити фанерою (8 листів на будівлю; вибух її вибиває), <b>Позиція + Дія</b> біля вікна чи виходу — станковий кулемет (до 3 на будівлю, 150 набоїв; охоронці теж ставлять і стріляють). <b>Дія</b> біля кулемета — стати за нього, ↑↓ — кут, <b>Вогонь</b> — стріляти, <b>Дія</b> — відійти</li>' +
    '<li><b>Спец</b> — РЕБ, глушить дрони поруч на 5 с. Не частіше разу на 2 хв, заряди трапляються рідко</li>' +
    '<li><b>Зброя</b> трапляється рідко й з невеликим запасом набоїв. З порожніми руками її підбирають автоматично</li>' +
    '<li><b>Магазин і перезарядка</b>: автомат — 9 набоїв у магазині (2,2 с), дробовик — 2 (1,8 с), кулемет — 25 (3,5 с). Порожній магазин перезаряджається сам; <b>Вогонь</b> без позиції — перезарядити раніше</li>' +
    '<li><b>Розкид куль</b>: стоячи влучити важко, сидячи — точніше, лежачи — найточніше. Часта стрільба збільшує розкид</li>' +
    '<li><b>Дрон за стінами не видно</b> — лише дуги з того боку, звідки чути дзижчання (приблизно). «Ждуна» в кущах не видно зовсім</li>' +
    '<li><b>Рюкзак</b> — 4 місця: аптечки, заряди РЕБ, детектор. Загиблий втрачає рюкзак і зброю — їх може підібрати інший («РЮК»)</li>' +
    '<li><b>Детектор дронів</b> («ДЕТ», рідкісний): показує дрони ближче 65 м крізь стіни й «ждунів» у кущах, з відстанню й напрямком</li>' +
    '<li><b>Знахідки</b> час від часу з\'являються попереду й зникають за 45 с (блимають перед зникненням)</li>' +
    '<li><b>Каністра</b> займає руки — стріляти не можна, поки не викинеш її клавішею <b>1</b>. <b>2</b> — аптечка: 5 с не рухатися, +45 здоров\'я (до 2 шт.)</li>' +
    '<li>З верхнього поверху будинків можна вилізти драбиною <b>на дах</b></li>' +
    '<li><b>Міна</b> спрацьовує ближче 3 м навіть під тим, хто стрибає низько, і ранить до 6 м. Її можна підірвати пострілом</li>' +
    '<li><b>Бронежилет</b> (знахідка «БР»): вибухи шкодять утричі менше, рятує від прямого влучання дрона — крім влучання в голову. Від міни — лише 15 HP замість 50</li>' +
    '<li><b>«Альоша»</b>: збий або переживи 6 дронів — <b>Позиція + Спец</b> вмикає режим на 10 с: вибухи не шкодять, зброя сама наводиться на дрони, кожен постріл — збитий дрон</li>' +
    '<li>Укриття руйнуються від вибухів: бліндажі, нори, тюки сіна, колоди, блоки, кущі</li>' +
    '<li><b>Маскувальна сітка</b> (3 шт.): <b>Позиція + Дія</b> біля входу в бліндаж чи нору або в будівлі. Дрон бачить такий вхід, лише коли зависає поруч. Там же — точка відновлення</li>' +
    '<li><b>3 життя</b>: після смерті через 3 с людина повертається туди, де востаннє натягнула сітку (або на старт)</li>' +
    '<li>Дерева, кущі, окопи, руїни й дим ховають від дрона. 3 с на відкритому — дрон бачить стрілку</li></ul></section>' +
    '<section><h3>🚩 Команда проти команди</h3><ul>' +
    '<li>Сині стартують зліва, жовті справа. Бази — великі будівлі. У кожній команді щонайменше 4 людини й 3 дрони — кого бракує, доповнюють боти</li>' +
    '<li>Дрони полюють лише на ворожих людей, кулі й кинуті речі не зачіпають своїх дронів. Вибухи шкодять усім</li>' +
    '<li><b>Захоплення</b>: будівля, бліндаж або база — 15 с усередині без живих ворогів (двоє — удвічі швидше). Якщо там є обидві команди, захоплення стоїть; вийшли — прогрес втрачено</li>' +
    '<li>Захоплений об\'єкт: прапор команди, точка відновлення людей, точка злету дронів (на даху чи біля бліндажа), +1 очко щодесять секунд. Сітку, фанеру й гвинтівки там ставить лише власник</li>' +
    '<li><b>Людина бере дрон</b>: у своїй будівлі, бліндажі чи на базі клавіша <b>1</b> — керувати дроном, що злітає звідти (тіло лишається на місці й уразливе). Після вибуху дрона або знову <b>1</b> — назад до людини</li>' +
    '<li><b>Підвіз</b>: НРК самі їдуть через усю мапу до своєї бази й везуть дрони (+6) і зброю. Зброя, набої, гранати й аптечки є лише на базах. Кожен дрон береться із запасу команди (🛸 на табло); знищені НРК (вибухи, кулі, міни) — запас тане, і без нього дрони не злітають</li>' +
    '<li><b>Стрільба по ворогах</b>: кулі влучають у ворожих людей — двох влучань з автомата досить. <b>Охорона</b>: у щойно захопленому об’єкті з’являються 2 боти, які ходять лише всередині й не відроджуються. <b>Тривога</b>: ворог захоплює базу — банер на всіх екранах, усі боти йдуть туди. Підземні ходи теж мають прапори; НРК їздять лише від захоплених об’єктів</li>' +
    '<li><b>Рукопашна</b>: впритул до ворожої людини <b>Вогонь</b> без позиції — удар (кулак 20, приклад 35, річ у руках 30). Ворога відкидає й перериває, що він робив. Перемога в рукопашній — +3</li>' +
    '<li><b>Дрон проти дрона</b>: таран ворожого дрона — вибух збиває ворожі дрони поруч</li>' +
    '<li><b>Гранати</b> (3 на старті): клавіша 3. Граната, що впала біля входу в бліндаж, нору чи тунель, залітає всередину — тим, хто там, кінець</li>' +
    '<li><b>Обвал</b>: коли від будівлі лишається менше чверті, вона падає — прапор зникає, під руїнами виникає бліндаж із тунелем (звідти теж злітають дрони). Поки будівля стоїть, власник латає її фанерою скільки завгодно</li>' +
    '<li>Перемога — захопити ворожу базу, інакше за рахунком наприкінці часу</li></ul></section>' +
    '<section><h3>🛸 FPV-дрон — не дати людині втекти</h3><ul>' +
    '<li><b>Рух</b> — політ у будь-який бік, <b>Прискорення</b> — форсаж (швидше сідає АКБ)</li>' +
    '<li><b>Вогонь</b> — підрив (камікадзе). Удар об людину чи техніку — теж вибух</li>' +
    '<li><b>4 місця для скидів</b>: граната, дим, міна або запальний (горить кілька секунд) — будь-що в будь-якому місці. Обирайте, поки дрон чекає на старт: ←→ місце, ↓ тип</li>' +
    '<li><b>Спец</b> — скинути, <b>Дія</b> — змінити тип. Граната вибухає при падінні. Міна лежить на землі: зупиняє техніку, людині без броні — мінус половина здоров\'я</li>' +
    '<li>Дим у схованці: якщо людина не вилізе за 3 с, швидко втрачає здоров\'я. На відкритому — отруєння після 20 с</li>' +
    '<li><b>Точки старту</b>: 2, 3 або 4 залежно від довжини мапи. Після вибуху (і поки дрон стоїть на старті) видно <b>схему місцевості</b> — <b>Дія</b> / <b>Позиція</b> обирають точку злету. Точки ближче 50 м до людей недоступні. Новий дрон — через 2 с</li>' +
    '<li><b>Позиція</b> біля землі — посадка («ждун»: АКБ не сідає), ще раз або ↑ — зліт. Що вище дрон, то далі видно (камера сама відходить); Позиція високо — ще ширше. Відстань до людей — грубо, сотнями метрів. Під землею видно лише порожнину</li>' +
    '<li><b>Ждун у кущах</b> невидимий для людей і ботів (крім детектора). Людина не бачить дрон крізь стіни, лише чує, звідки він летить</li>' +
    '<li>Можна залітати в будівлі через вікна, двері й проломи — так видно людей усередині</li>' +
    '<li><b>Бонуси в повітрі</b> (кружечки): ЦІЛЬ — автозахоплення людини поруч, дрон летить сам навіть під РЕБом; БРОНЯ — 10 влучань, щоб збити; ×2 — подвійна швидкість на 25 с; АКБ — запасна батарея; +СКИД — поповнити скиди гранатами. Бонуси з\'являються в різних місцях і за 25–45 с зникають</li></ul></section>' +
    '<section class="wide"><h3>⌨️ Клавіші</h3><table><tr><th>Дія</th><th>Клавіша</th></tr>' + keyRows + '</table>' +
    '<p class="keys">Одна клавіатура — один гравець; решта — боти або друзі по мережі. Цілитися: тримайте Пробіл, кут — W/S, бік — A/D, стріляти — F. Esc — пауза, Enter у лобі — почати.</p></section>' +
    '</div><p class="credit">Музика: ' + menuMusic.credit + '</p></div>';
  menuMount();
}
function menuMount() { const slot = lobbyEl.querySelector('.scene-slot'); if (slot) slot.appendChild(menuCanvas()); }

lobbyEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  Sfx.unlock();
  const L = Lobby, i = +b.dataset.i, act = b.dataset.act;
  if (act === 'scrolldown') { lobbyEl.scrollTo({ top: window.innerHeight * 0.7, behavior: 'smooth' }); return; }
  if (act === 'music') { menuMusicToggle(); b.outerHTML = menuMusicBtn(); return; }
  if (netLobbyClick(act)) return;
  if (act === 'menu') L.menuFor = i;
  else if (act === 'cancel') L.menuFor = -1;
  else if (act === 'add') L.add(b.dataset.scheme);
  else if (act === 'remove') { L.slots.splice(i, 1); L.renumber(); }
  else if (act === 'role') L.slots[i].role = b.dataset.v;
  else if (act === 'level') L.slots[i].level = +b.dataset.v;
  else if (act === 'team') L.slots[i].team = +b.dataset.v;
  else if (act === 'loc') L.loc = +b.dataset.v;
  else if (act === 'len') { L.len = +b.dataset.v; savePref('len', L.len); }
  else if (act === 'mode') { L.mode = b.dataset.v; savePref('mode', L.mode); }
  else if (act === 'dmMin') { L.dmMin = +b.dataset.v; savePref('dmMin', L.dmMin); }
  else if (act === 'controls') { L.controls = b.dataset.v === '1'; savePref('controls', L.controls); }
  else if (act === 'start') { startGame(); return; }
  Sfx.click();
  renderLobbyDOM();
  netLobbyChanged();
});
lobbyEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'netCode') { e.stopPropagation(); netLobbyClick('netjoin'); } });

function startGame() {
  if (!Lobby.status().ok) return;
  newGame(Lobby.slots, LOCATIONS[Lobby.loc].id, { len: (MAP_LENGTHS[Lobby.len] || MAP_LENGTHS[0]).id, controls: Lobby.controls, mode: Lobby.mode, dmMin: Lobby.dmMin });
  state = 'game'; paused = false;
  lobbyEl.classList.add('hidden');
  netStartHost();
}
function toLobby() {
  state = 'lobby'; paused = false;
  Sfx.setBuzz(0, 150);
  lobbyEl.classList.remove('hidden');
  renderLobbyDOM();
  netToLobby();
}
canvas.addEventListener('click', () => {
  if (state === 'game' && G.over && G.overT > 1.5) toLobby();
});

// Демо-режими для швидкої перевірки: index.html?demo, index.html?bots
if (/[?&]demo/.test(location.search)) {
  Lobby.slots = [{ scheme: 'kb', role: 'human' }, { scheme: 'bot1', bot: true, role: 'drone', level: 1 }];
  Lobby.renumber(); startGame();
} else if (/[?&]bots/.test(location.search)) {
  Lobby.slots = [{ scheme: 'kb', role: 'drone' }, { scheme: 'bot1', bot: true, role: 'human', level: 1 }, { scheme: 'bot2', bot: true, role: 'drone', level: 1 }];
  Lobby.renumber(); startGame();
} else if (/[?&]join=([A-Za-z0-9]{4,5})/.test(location.search)) {
  netJoin(location.search.match(/[?&]join=([A-Za-z0-9]{4,5})/)[1], loadPref('netName', '')); renderLobbyDOM();
} else renderLobbyDOM();
menuIntroStart();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  for (const id in CONTROLLERS) CONTROLLERS[id].poll();
  GlobalKeys.poll();
  menuMusicTick(dt);
  if (state === 'net') netClientFrame(dt, t);
  else if (state === 'lobby') {
    try { menuFrame(dt); } catch (e) { if (!MENU.errShown) { MENU.errShown = true; console.warn('заставка', e); } }
    netHostTick(dt);
    if (GlobalKeys.pressed('Enter') && !menuIntro.active && NET.role !== 'client' && !(document.activeElement && document.activeElement.tagName === 'INPUT')) startGame();
  } else {
    if (GlobalKeys.pressed('Escape') && !G.over) { paused = !paused; Sfx.setBuzz(0, 150); }
    if (!paused) {
      for (const p of G.players) if (p.bot) p.ctrl.poll(dt); else if (p.remote) p.ctrl.poll();
      NET.rec = NET.role === 'host';
      updateGame(dt);
      NET.rec = false;
    }
    netHostTick(dt);
    renderGame(ctx, VW, VH, t);
    if (paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, VW, VH);
      centerText(ctx, 'ПАУЗА', VW / 2, VH / 2 - 20, 44, '#fff');
      centerText(ctx, 'Esc — продовжити   ·   Enter — вийти в лобі', VW / 2, VH / 2 + 24, 18, '#ddd');
      if (GlobalKeys.pressed('Enter')) toLobby();
    } else if (G.over && G.overT > 1.5 && GlobalKeys.pressed('Enter')) toLobby();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// колесо миші: віддалити/наблизити камеру людини (працює, коли вона стоїть)
window.addEventListener('wheel', (e) => {
  if (state === 'net') { NET.userZ = clamp(NET.userZ + Math.sign(e.deltaY) * 0.15, 1, 2.4); e.preventDefault(); return; }
  if (typeof G === 'undefined' || !G || state !== 'game') return;
  const hs = G.players.filter((p) => p.role === 'human' && !p.bot);
  const p = hs.find((q) => !q.remote && !q.ctrl.isPad) || hs.find((q) => !q.remote);
  if (!p) return;
  p.cam.userZ = clamp((p.cam.userZ || 1) + Math.sign(e.deltaY) * 0.15, 1, 2.4);
  e.preventDefault();
}, { passive: false });
