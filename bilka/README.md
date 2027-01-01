# Білка на гілці

Клавіатурний тренажер для дітей: https://r1p9k.github.io/escape-from-the-FVP/bilka/

Окрема гра, з «Втечею від FPV» спільного коду не має.

- `index.html`, `js/` — гра; `js/program.js` — навчальна програма (літери, склади, слова, рівні)
- `lib/` — three.js 0.170.0 (ліцензія MIT)
- `server/` — вхід і прогрес гравців, Cloudflare Worker `bilka`. Оновити: `cd server && npx wrangler deploy`. Перевірити: `node server/test.mjs https://bilka.romaniv.workers.dev` (створює тестового гравця)
- `voice/` — озвучка літер, складів, слів і речень; `voice-src/` — тексти з наголосами та скрипт, що її створює. Синтезатор Piper, голос [uk_UA-tetiana-high](https://huggingface.co/rhasspy/piper-voices) (Apache 2.0, дані [ukrainian-tts-datasets](https://github.com/egorsmkv/ukrainian-tts-datasets))
- `js/story.js` — сюжет: сім картин і кроки історії; `js/themes.js`, `land.js`, `scenery.js` — місцевості; `js/friends.js` — друзі й речі; `js/mini.js` — мініігри
- `rec.html` — запис власного голосу; `own.json` — список записів, зроблених живим голосом
- Перегляд для дорослих: додай `?all` до адреси, і в програмі відкриються всі рівні та ігри
