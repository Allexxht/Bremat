# BREMAT – Valk robot heti karbantartási lap

Online heti ellenőrzőlap a Valk Welding / Panasonic TAWERS TM-2000 hegesztőrobothoz.
Minden hétfőn a gépkezelő tabletről vagy telefonról kitölti. A beküldött lapok
archiválódnak, hét szerint visszakereshetők, és látszik, ha egy hét kimaradt.

A BREMAT saját, önálló eszköze. **Nincs köze az AndonWork (munkakövetés) rendszerhez**:
külön repó, saját Cloudflare Worker (`https://brematkozpont.alexbremat.workers.dev`).
Az adatok a Worker saját D1 adatbázisában (`bremat`) vannak. 2026. december előtt Netlify volt.

## Mit tud

- **Új heti lap:** útvonal szerint: elöl, aztán hátul leállított robottal, végül bekapcsolva.
  Minden feladatnál látszik, hogy csak szemrevételezés vagy beavatkozás, milyen gyakori, mi kell
  hozzá, és mi a teendő, ha nincs rendben; lenyitható **Bővebben** rész a kézikönyv ábráival.
  Forrás: Valk kézikönyv 6.6 (heti) és 6.5 (napi), Panasonic robotkar-, vezérlő- és
  pozicionálókézikönyv. Soronként *Rendben* / *Beavatkozás kellett* / *Nem csináltam meg* –
  az utóbbi kettőhöz kötelező megjegyzés. A lap tetején: „Mit vigyél magaddal ezen a héten”.
  A ritkább (havi, éves stb.) feladatok csak akkor jelennek meg, amikor esedékesek.
  Ha a tablet menet közben újratölt, a félig kitöltött lap megmarad az eszközön.
- **Áttekintés:** kitöltötték-e az aktuális hetet; esedékes és lejárt ritkább feladatok;
  elmaradt feladatok az okkal; nyitott továbbjelzések, kimaradt hetek. Külön fülön az
  **Ütemezés**: minden ritkább feladat, mikor volt utoljára, mikor esedékes legközelebb.
- **Archívum:** hetenként minden lap, kimaradt hét pirossal. Keresés, év szerinti szűrés,
  CSV-letöltés (Excelben megnyitható, tételenként külön oszlopokkal).
- **Lap megtekintése:** teljes tartalom, nyomtatás / mentés PDF-be, műszakvezetői jóváhagyás.
- **Lap törlése:** az Archívumban a sor végén, vagy a lap oldalán, a törlő nevével. A lap eltűnik az archívumból és az
  ütemezésből, de nem vész el nyomtalanul: a tárolóban a `deleted/` alá kerül (Cloudflare → **D1** →
  `bremat` → `blobs` tábla, `ns = 'km-checks'`), onnan tévedés esetén előkereshető.
- **Nem szerkeszthető:** beküldés után a lapot nem lehet módosítani.
  A jóváhagyás is csak egyszer írható be (két eszközről egyszerre sem).

## Felépítés

| Fájl | Mi ez |
|---|---|
| `public/index.html` | **BREMAT Központ** – a kezdőlap: menü, Munkanapló és Valk lap fül, projektek. |
| `public/valk/index.html` | A heti lap felülete (HTML + CSS + JS, nincs build lépés), a `/valk/` címen. Az elején van a `CONFIG`. |
| `lib/kozpont-core.mjs`, `lib/projektek.mjs` | A Központ szerveroldala (`/api/kozpont`): a projektkörök listája, csak kóddal. |
| `public/tasks.js` | A feladatok listája (gyakoriság, útvonal, szerszámok, leírások) – ezt a szerver is használja. |
| `worker/index.mjs` | Cloudflare Worker: az `/api/km`, `/api/naplo`, `/api/kozpont` végpontok; minden más a `public/`-ból jön. |
| `lib/d1-store.mjs` | A D1 tároló (egy `blobs` tábla, `ns` oszlop: `km-checks`, `naplo`, `kozpont`). |
| `public/img/` | A kézikönyvből vágott ábrák a Bővebben részekhez. |
| `lib/km-core.mjs` | A szerveroldali logika: kódellenőrzés, a beküldött lap teljes újraellenőrzése, jóváhagyás egyszer. Tárolófüggetlen, ezért tesztelhető. |
| `tests/km-core.test.mjs` | Egységtesztek: `npm test`. |
| `wrangler.toml`, `public/_headers` | Cloudflare beállítás: a `public/` mappa, a Worker, a D1 kötés, biztonsági fejlécek. |
| `public/naplo/index.html` | **Munkanapló** – külön oldal (`/naplo/`), lásd lent. |
| `lib/naplo-core.mjs` | A napló szerveroldala (`/api/naplo`, D1 névtér: `naplo`). |
| `tests/naplo-core.test.mjs` | A napló tesztjei (az `npm test` ezt is futtatja). |

**DEMÓ mód:** a cím végére `?demo` (pl. `https://…/?demo`). Mintaadatokkal fut, a böngészőben
tárolva, az éles adatokhoz nem nyúl. Kipróbálásra és betanításra.

## Biztonság

- Minden olvasás és írás a `/api/km` végponton megy át, és mindegyik kérés ellenőrzi a
  **hozzáférési kódot**. A kód csak a Cloudflare titkai között van (`KM_ACCESS_CODE`),
  a repóban soha.
- A kódot egyszer kell beírni az eszközön, utána megjegyzi. Kényelmesebb, ha a linkben küldöd
  (`https://…/?kod=A-KÓD`). Az oldal a kódot megnyitáskor elmenti és azonnal kiveszi a címsorból.
  Kis- és nagybetű, kötőjel nem számít.
- **Új kód**, ha a régi illetéktelen kézbe került: Cloudflare → **Workers & Pages** → `brematkozpont` →
  **Settings** → **Variables and Secrets** → `KM_ACCESS_CODE` szerkesztése → **Deploy**.
  A régi kód ettől kezdve sehol nem működik, minden eszközön (Teendőim is) újra be kell írni.
- **Olvasói kód** a kollégáknak (2026. dec. 3.): ugyanott **Add** → Key `VIEWER_ACCESS_CODE`, típus
  **Secret**, legalább 12 betű/szám, más, mint a fő kód. Ezzel a Munkanapló, a Valk heti lap, a Robot
  programok és a Gyártás **csak nézhető**; minden mentést a szerver elutasít (403). Az Ötletek, a
  Projektek, a Teendőim állapota és a Valk fájlok nem látszanak. Törlés = nincs olvasói belépés.
- A szerver minden mezőt újraellenőriz; a böngészőben futó ellenőrzés csak kényelmi.

## Élesítés – egyszer kell megcsinálni

1. **Cloudflare Worker.** **Workers & Pages** → **Create** → **Import a repository** → ez a repó.
   A beállításokat a `wrangler.toml` adja (név, `public/`, D1 kötés). A D1 adatbázist
   (**Storage & Databases** → **D1** → `bremat`) előbb létre kell hozni, az ID-ja a `wrangler.toml`-ba kerül.
   A tábla magától létrejön. **Settings** → **Domains & Routes** → `workers.dev` → **Enable**.
2. **Hozzáférési kód.** **Settings** → **Variables and Secrets** → **Add**: Key `KM_ACCESS_CODE`,
   Value egy legalább 12 betűs/számos kód, Type **Secret** → **Deploy**.
3. **Tablet.** Nyisd meg a tableten egyszer a `https://brematkozpont.alexbremat.workers.dev/valk/?kod=A-KÓD` linket,
   majd Chrome menü (⋮) → **Add to Home screen**, hogy ikonról induljon.
4. **Robot, kezdőnap, helyi értékek** (ha kell): a `public/index.html` `CONFIG` részében
   `ROBOTS` (a robot / cella neve, több is lehet) és `START_DATE` (az első hétfő, ettől számít
   kimaradtnak egy kitöltetlen hét). A `public/tasks.js` `LOCAL` részében: huzalátmérő, a gáz
   irányértéke, a hűtő folyadéka és az üzembe helyezés napja (ettől számolja a ritkább
   feladatok első esedékességét).

## Munkanapló (`/naplo/`)

Külön oldal ugyanazon a Workeren: `https://brematkozpont.alexbremat.workers.dev/naplo/`.
A Valk heti laphoz nincs köze (nincs rá link, saját tároló), csak a belépési kód közös.

- **Bejegyzés:** nap, „Mit csináltam?”, gép / terület és idő (óra) – ez kettő nem kötelező –,
  és ki írta. A félig beírt szöveg újratöltés után is megmarad.
- **Heti nézet** hétfőtől vasárnapig, napokra bontva, napi és heti óraösszeggel; lapozás
  hétről hétre (a hét a címben: `#/het/2026-45`).
- **Keresés** minden bejegyzésben, **CSV letöltés** minden bejegyzéssel.
- **Visszakövethető:** minden bejegyzésnél ott van, ki és mikor írta. Javításkor a korábbi
  változat megmarad (Szerkesztés → Korábbi változatok), törléskor egy másolat marad a
  tárolóban (`d/<id>`).
- **Belépés:** ugyanaz a kód, mint a heti lapé (`KM_ACCESS_CODE`). Ha külön kód kell, a Cloudflare-en
  állítsd be a `NAPLO_ACCESS_CODE` titkot (legalább 12 betű/szám), és az lesz a napló kódja.
- **DEMÓ:** `/naplo/?demo`.

## Ahol az adat van – fontos

- Az adatok a **D1 adatbázisban** vannak (Cloudflare → **D1** → `bremat`, tábla `blobs`;
  `ns`: `km-checks`, `naplo`, `kozpont`). Új deploy, repó-módosítás nem érinti őket.
- **A `bremat` D1 adatbázist ne töröld**, mert vele együtt minden adat törlődik.
- Mentés: az Archívum **CSV letöltés** gombja minden lapot, minden tétellel kiad. Érdemes
  negyedévente letölteni és elrakni.

## Ha valami nem megy

- *„Hibás hozzáférési kód”*: a kódot közben lecserélték, vagy elírták. Kérd el az újat.
- *„A szerveren nincs beállítva megfelelő hozzáférési kód”*: hiányzik vagy 12 karakternél
  rövidebb a `KM_ACCESS_CODE`, vagy beállítás után elmaradt az új deploy (2. pont).
- *„Nincs kapcsolat a szerverrel”*: nincs internet. A kitöltött lap megmarad az eszközön,
  hálózat után a **Beküldés** újra megnyomható.
