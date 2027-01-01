// Власні записи голосу: IndexedDB цього браузера. Ключ — текст великими літерами, значення — WAV.
const open = () => new Promise((ok, no) => { const r = indexedDB.open('bilka-voice', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('c', mode), r = f(t.objectStore('c')); t.oncomplete = () => { d.close(); ok(r?.result); }; t.onerror = () => no(t.error); }); };
export const put = (k, v) => run('readwrite', s => s.put(v, k));
export const del = k => run('readwrite', s => s.delete(k));
export async function all() { const d = await open(); return new Promise((ok, no) => { const m = new Map(), t = d.transaction('c'), c = t.objectStore('c').openCursor(); c.onsuccess = () => { const q = c.result; if (q) { m.set(q.key, q.value); q.continue(); } }; t.oncomplete = () => { d.close(); ok(m); }; t.onerror = () => no(t.error); }); }
