// Гравець і прогрес. Копія завжди лежить у браузері; якщо є спільна база — синхронізується між пристроями.
// Пароль ніде не зберігається: у базі лише його відбиток (PBKDF2 із сіллю).
import { freshProgress, merge } from './program.js';
const get = k => { try { return JSON.parse(localStorage.getItem('bilka.' + k)); } catch { return null; } };
const put = (k, v) => { try { v === null ? localStorage.removeItem('bilka.' + k) : localStorage.setItem('bilka.' + k, JSON.stringify(v)); } catch { /* сховище недоступне */ } };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), enc = s => new TextEncoder().encode(s);
const norm = s => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('uk');
const playerId = async name => hex(await crypto.subtle.digest('SHA-256', enc('bilka:' + norm(name)))).slice(0, 32);
async function fingerprint(pass, salt) { const k = await crypto.subtle.importKey('raw', enc(pass), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc(salt), iterations: 150000 }, k, 256)); }
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

// Окремий сайт має власний сервер; на сторінці claude.ai працює вбудована база
const API = document.querySelector('meta[name=bilka-api]')?.content;
async function call(path, body) { const r = await limit(fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), 12000); return r.json(); }

export class Store {
  constructor() {
    this.me = get('me'); this.p = merge(null, get('p.' + (this.me?.id || 'guest'))); if (!this.me) this.p.acorns = Math.max(this.p.acorns, +get('acorns') || 0); this.busy = Promise.resolve(); this.synced = null; this.onsync = () => {};
    this.db = (async () => { try { return await self.claude?.use?.('db') ?? null; } catch { return null; } })();
  }
  async read(id) { const db = await limit(this.db, 12000); if (!db) throw new Error('offline'); const s = await limit(db.doc('players/' + id).get(), 12000); if (!s.exists && s.metadata?.fromCache) throw new Error('offline'); return s.exists ? s.data() : null; }
  async write(id, data) { const db = await this.db; await limit(db.doc('players/' + id).set(data), 12000); }
  // → 'ok' | 'none' (такого гравця немає) | 'wrong' (пароль не той) | 'offline'
  async login(name, pass, create) {
    try {
      if (API) {
        const id = await playerId(name), base = create && !this.me ? this.p : freshProgress(), a = await call('login', { name, create, progress: base, key: await fingerprint(pass, 'bilka:' + id) });
        if (a.r !== 'ok') return ['none', 'wrong', 'taken', 'wait'].includes(a.r) ? a.r : 'offline';
        this.enter(id, a.name, merge(get('p.' + id), a.progress), a.token); if (create) put('p.guest', null); else this.save(); return 'ok';
      }
      const id = await playerId(name), doc = await this.read(id);
      if (!doc) { if (!create) return 'none';
        const salt = hex(crypto.getRandomValues(new Uint8Array(12))), base = this.me ? freshProgress() : this.p; // перший гравець забирає те, що встиг без входу
        const d = { name: name.trim().slice(0, 24), salt, hash: await fingerprint(pass, salt), progress: base }; await this.write(id, d); this.enter(id, d.name, base); put('p.guest', null); return 'ok'; }
      if (create) return 'taken';
      if (await fingerprint(pass, doc.salt) !== doc.hash) return 'wrong';
      this.enter(id, doc.name, merge(get('p.' + id), doc.progress)); this.save(); return 'ok';
    } catch { return 'offline'; }
  }
  enter(id, name, p, token) { this.me = token ? { id, name, token } : { id, name }; this.p = merge(null, p); this.synced = true; put('me', this.me); put('p.' + id, this.p); }
  logout() { if (API && this.me?.token) call('logout', { name: this.me.name, token: this.me.token }).catch(() => {}); this.me = null; put('me', null); this.p = merge(null, get('p.guest')); this.synced = null; }
  save() { // записи йдуть по одному; перед кожним зливаємо з тим, що встиг зберегти інший пристрій
    put('p.' + (this.me?.id || 'guest'), this.p); if (!this.me) return this.busy; const { id, name, token } = this.me;
    return this.busy = this.busy.then(async () => { try { let m;
      if (API) { const a = await call('save', { name, token, progress: this.p }); if (a.r !== 'ok') throw new Error(a.r); m = a.progress; }
      else { const doc = await this.read(id); if (!doc || this.me?.id !== id) return; m = merge(doc.progress, this.p); await this.write(id, { ...doc, progress: m }); } if (this.me?.id === id) { Object.assign(this.p.stars, m.stars); this.p.acorns = Math.max(this.p.acorns, m.acorns); for (const k in m.letters) if (!(this.p.letters[k]?.n >= m.letters[k].n)) this.p.letters[k] = m.letters[k]; put('p.' + id, this.p); } this.synced = true; } catch { this.synced = false; } this.onsync(); });
  }
}
