# BREMAT – projektjegyzet (rövid)

A teljes háttér a `docs/jegyzet.md`-ben van, szakaszonként. Csak azt a szakaszt olvasd el,
amelyik részhez nyúlsz (Fájlok, Feladatok, Adatmodell, Munkanapló, Központ, Nyitó animáció,
Teendőim, Napi idősáv, Kinézet, Munkamódszer, Helyi Központ, Önfrissítés, Gyártás kísérő, Robot napló, Jelentés, Termék adatlap).

## Mi ez
- A BREMAT belső eszközei egy Cloudflare Workeren (`https://brematkozpont.alexbremat.workers.dev`,
  ingyenes, D1 adatbázis; 2026. december óta, előtte Netlify `bremat-stuff` – lásd
  `docs/jegyzet.md` → Cloudflare költözés):
  - `/` – **Központ** (`public/index.html`, `/api/kozpont`): kezdőlap, menü, Munkanapló és Valk sziget,
    Robot programok (`#/teszt`), Gyártás kísérő (`#/gyartas`, `public/gyartas.js`),
    Robot napló (`#/robot`, `public/robot.js` – a robot backupjából, a Teendőim tölti fel a pendrive-ról),
    Jelentés (`#/jelentes`, `public/jelentes.js` – heti/havi összefoglaló a főnöknek, PDF, pénz nélkül),
    Termék adatlap (`#/termek`, `public/termek.js` – egy termékről minden: programok, gyártás, darab, kézi idő).
  - `/valk/` – heti karbantartási lap a Valk Welding / Panasonic TAWERS TM-2000WGH4 robothoz.
  - `/arceye/` – ARC-EYE edző (szenzorbeállítás-gyakorló, önálló oldal, adat csak a böngészőben).
  - `/naplo/` – Alex munkanaplója (Teendőim állapot, napi idősáv). Szándékosan külön a Valk laptól.
- **Semmi köze az AndonWork-höz** (`Allexxht/astro-platform-starter`): nem osztunk meg vele
  kódot, táblát, Supabase-t, oldalt, és nem hivatkozunk rá.
- **Nincs Supabase, nincs új külső szolgáltatás kérés nélkül.** Az adatok a Cloudflare D1-ben
  (`bremat`, tábla `blobs`, ns: `km-checks`, `naplo`, `kozpont`).
- A Teendőim (PowerShell asztali program) forrása: `teendoim/` (2026. november 11. óta a repóban).
- **Önfrissítés**: a Teendőim a `public/frissites/`-ből frissíti magát és a helyi Központot.
  `teendoim/` vagy `helyi/` módosítása után: `node scripts/frissites.mjs` (az `npm test` jelzi,
  ha elmaradt). Ami a main-re megy, az magától Alex gépére kerül. Részletek: `docs/jegyzet.md` → Önfrissítés.
- **Helyi Központ** (`helyi/`): a titkos Valk fájlok (STEP, PDF) csak a gépen, `localhost:47801`.
  Részletek: `docs/jegyzet.md` → Helyi Központ.

## Fájlok
- `public/tasks.js` – a feladatok katalógusa (böngésző és szerver is ezt tölti).
- `public/valk/index.html`, `public/naplo/index.html`, `public/index.html` – egyfájlos felületek, vanilla JS, nincs build.
- `worker/index.mjs` (Cloudflare Worker, `wrangler.toml`) – vékony réteg az `/api/km|naplo|kozpont`-hoz; a logika a
  `lib/*-core.mjs`-ben (tárolófüggetlen: `lib/d1-store.mjs` élesben, `memoryStore()` a tesztekhez).
- `tests/*.test.mjs` – `npm test` (a `package.json` sorolja fel a fájlokat).

## Szabályok, amiket ne szegj meg
- **Forrás minden állításnál** (Valk fejezet / napi pont, Panasonic R/V/P). Ami nem a
  kézikönyvből van, `nk` jelölést kap („Általános gyakorlat – nem a kézikönyvből”).
- **Ami a cellában nincs, az a lapon sem szerepel.**
- Feladatkör vagy ellenőrzési szabály változik → `FORM_VERSION` + 1 a `tasks.js`-ben.
  Csak szövegváltozásnál nem kell. Feladat **kulcsát ne nevezd át**.
- Az adatréteg két adapterből áll (`createApiAdapter()` éles, `createDemoAdapter()` `?demo`):
  új funkciót **mindkettőbe**.
- Beküldött lap csak a Szerkesztés gombbal (`update`) javítható: előtte másolat (`history/`), a jóváhagyás törlődik;
  törlés előtt másolat (`deleted/`, napló: `d/`).
- Hozzáférési kód: `KM_ACCESS_CODE` (napló: `NAPLO_ACCESS_CODE`, ha van); olvasói kód: `VIEWER_ACCESS_CODE` (csak néz,
  új szerveroldali műveletnél döntsd el, kell-e a `*_READABLE` listába). Titkot ne írj a repóba – **a repó nyilvános**.

## Munkamódszer
- **Előbb terv, Alex jóváhagyja. A `main`-re soha nem pusholunk és nem merge-elünk**
  (2026. november 5. óta): külön ág + PR, a merge Alexé. Minden `main`-push éles deploy (Cloudflare, ingyenes).
- Magyarul magyarázz, de a menü- és beállításneveket angolul írd.
- Módosítás után: `npm test`, majd demó módban (`/valk/?demo`, `/naplo/?demo`, `/?demo`)
  végigkattintani, telefon-szélességen is. A teljes lista: `docs/jegyzet.md` → Munkamódszer.
