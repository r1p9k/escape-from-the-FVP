// Сервер гри: вхід і прогрес. На кожного гравця — окремий Durable Object, тож дані завжди узгоджені.
// Пароль сюди не потрапляє: браузер надсилає ключ PBKDF2, а зберігається лише його хеш із сіллю.
import { DurableObject } from 'cloudflare:workers';
import { merge, LEVELS, ALPHABET } from '../js/program.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const num = (x, max) => (Number.isFinite(x) ? Math.min(max, Math.max(0, x)) : 0);
const IDS = new Set(LEVELS.map(l => l.id));
function clean(p) { // приймаємо лише відомі рівні, літери й числа
  const o = { v: 1, stars: {}, letters: {}, avg: num(p?.avg, 60), acorns: Math.floor(num(p?.acorns, 1e7)) };
  for (const [k, v] of Object.entries(p?.stars || {})) if (IDS.has(k)) o.stars[k] = Math.floor(num(v, 3));
  for (const c of ALPHABET) { const L = p?.letters?.[c]; if (L) o.letters[c] = { n: num(L.n, 1e7), e: num(L.e, 1e7), t: num(L.t, 60), w: num(L.w, 6) }; }
  const d = p?.daily; o.daily = { n: Math.floor(num(d?.n, 1e5)), last: /^\d{4}-\d\d-\d\d$/.test(d?.last || '') ? d.last : '' };
  return o;
}

export class Player extends DurableObject {
  async login(name, key, create, progress) {
    const S = this.ctx.storage, d = await S.get('player');
    if (!d) { if (!create) return { r: 'none' }; const salt = rand(12), token = rand(32); const n = { name, salt, hash: await sha(salt + key), tokens: [await sha(token)], progress: clean(progress) }; await S.put('player', n); return { r: 'ok', name, token, progress: n.progress }; }
    if (create) return { r: 'taken' };
    const f = (await S.get('fails')) || { n: 0, until: 0 }; if (f.until > Date.now()) return { r: 'wait' };
    if (!same(await sha(d.salt + key), d.hash)) { f.n++; if (f.n >= 6) f.until = Date.now() + Math.min(3600e3, 60e3 * 2 ** (f.n - 6)); await S.put('fails', f); return { r: f.until ? 'wait' : 'wrong' }; }
    await S.delete('fails'); const token = rand(32); d.tokens = [...d.tokens, await sha(token)].slice(-12); await S.put('player', d); return { r: 'ok', name: d.name, token, progress: d.progress };
  }
  async save(token, progress) {
    const h = await sha(token), d = await this.ctx.storage.get('player'); if (!d || !d.tokens.includes(h)) return { r: 'auth' };
    d.progress = merge(d.progress, clean(progress)); await this.ctx.storage.put('player', d); return { r: 'ok', progress: d.progress };
  }
  async logout(token) { const h = await sha(token), d = await this.ctx.storage.get('player'); if (d) { d.tokens = d.tokens.filter(t => t !== h); await this.ctx.storage.put('player', d); } return { r: 'ok' }; }
  // лічильник спроб з однієї адреси; живе лише в пам'яті, нічого не зберігає
  hit(limit, ms) { const now = Date.now(); this.hits = (this.hits || []).filter(t => t > now - ms); if (this.hits.length >= limit) return false; this.hits.push(now); return true; }
}

// Сама гра лежить на GitHub Pages; звертатися сюди з браузера може лише вона
export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url); if (!pathname.startsWith('/api/')) return Response.redirect(env.GAME, 302);
    const from = req.headers.get('origin'); if (from !== env.ORIGIN) return json({ r: 'origin' }, 403);
    const cors = { 'access-control-allow-origin': env.ORIGIN, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'Origin' };
    const res = req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await api(req, env, pathname);
    for (const k in cors) res.headers.set(k, cors[k]); return res;
  },
};

async function api(req, env, pathname) {
    if (req.method !== 'POST') return json({ r: 'method' }, 405);
    const text = await req.text(); if (text.length > 30000) return json({ r: 'big' }, 413);
    let b; try { b = JSON.parse(text); } catch { return json({ r: 'bad' }, 400); }
    const name = typeof b?.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : ''; if (name.length < 2 || name.length > 24) return json({ r: 'bad' }, 400);
    const at = k => env.PLAYERS.get(env.PLAYERS.idFromName(k)), player = at('p:' + name.toLocaleLowerCase('uk'));
    if (pathname === '/api/login') {
      if (!/^[0-9a-f]{64}$/.test(b.key || '')) return json({ r: 'bad' }, 400);
      const ip = at('ip:' + (await sha('bilka' + (req.headers.get('cf-connecting-ip') || '')))); if (!(await ip.hit(40, 600e3))) return json({ r: 'wait' }, 429);
      return json(await player.login(name, b.key, b.create === true, b.progress));
    }
    if (typeof b.token !== 'string' || b.token.length !== 64) return json({ r: 'auth' }, 401);
    if (pathname === '/api/save') return json(await player.save(b.token, b.progress));
    if (pathname === '/api/logout') return json(await player.logout(b.token));
    return json({ r: 'none' }, 404);
}
