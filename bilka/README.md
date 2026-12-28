# Білка на гілці

Клавіатурний тренажер для дітей: https://r1p9k.github.io/escape-from-the-FVP/bilka/

Окрема гра, з «Втечею від FPV» спільного коду не має.

- `index.html`, `js/` — гра; `js/program.js` — навчальна програма (літери, склади, слова, рівні)
- `lib/` — three.js 0.170.0 (ліцензія MIT)
- `server/` — вхід і прогрес гравців, Cloudflare Worker `bilka`. Оновити: `cd server && npx wrangler deploy`. Перевірити: `node server/test.mjs https://bilka.romaniv.workers.dev` (створює тестового гравця)
