# BREMAT – részletes projektjegyzet

A rövid, mindig betöltött rész a gyökér `CLAUDE.md`-ben van. Ez a teljes háttér: csak akkor olvasd el az adott szakaszt, ha ahhoz a részhez nyúlsz.


## Mi ez
A BREMAT saját, belső eszköze: online heti karbantartási ellenőrzőlap a Valk Welding /
Panasonic TAWERS TM-2000WGH4 hegesztőrobothoz. A gépkezelő minden hétfőn tabletről tölti ki,
a lapok archiválódnak és visszakereshetők.

**Teljesen külön van az AndonWork (munkakövetés) terméktől** – a felhasználó kifejezett kérése.
Semmilyen kódot, táblát, Supabase projektet vagy Netlify oldalt ne ossz meg vele, és ne
hivatkozz rá. Az AndonWork a `Allexxht/astro-platform-starter` repóban él, ahhoz ebből a
projektből nem nyúlunk.

**Nincs Supabase** – a felhasználónak nem lehet több Supabase projektje. Az adatok a Netlify
oldal saját Netlify Blobs tárolójában vannak. Új külső szolgáltatást csak kérésre vezess be.

## Fájlok
- `public/tasks.js` – **a feladatok közös katalógusa**: a böngésző (`import` az
  index.html-ből) és a szerver (`lib/km-core.mjs`) is ezt tölti be, tiszta adat. Benne:
  `FORM_VERSION`, `LOCAL` (huzalátmérő, gáz irányérték, hűtőfolyadék, üzembe helyezés napja),
  `ROUTES` (A–E útvonal), `KINDS`, `WHO`, és a `TASKS` lista. Egy feladat mezői: `key`, `title`,
  `todo` (a kártya nagy betűs sora: egy rövid mondat, mit kell csinálni, legfeljebb 80 karakter,
  sima szöveg – a `tests/feladatok.test.mjs` ellenőrzi), `warn` (ha veszélyes: rövid piros
  figyelmeztetés, pl. „Előbb minden tápot kapcsolj le!”),
  `route`, `kind` (`look` = szemrevételezés, `do` = beavatkozás), `freq` (`{d}` vagy `{m}` +
  `label`), `who` (`karbantarto` / `szerviz`, üres = kezelő), `src`, `tools`, `steps`, `bad`,
  `more` és `figs` (a lenyitható „Bővebben” rész), `nk` (általános gyakorlat), `pending`
  (pontosítás alatt), `freqNote`, `extra: 'gas'`. A „Bővebben” szakaszok egy része a korábbi,
  ellenőrzött szövegből jön (`OLD` + `pick()`). Minden állítás mellett forrás (Valk fejezet /
  napi pont, Panasonic R/V/P); ami nem a kézikönyvből való, az `NK` jelölést kap („Általános
  gyakorlat – nem a kézikönyvből”). Ezt a szabályt tartsd meg: a felhasználó a gyártó
  előírását akarja, nem általános tanácsot.
- `public/valk/index.html` – a heti lap (2026. november 4. óta a `/valk/` címen; előtte a
  gyökérben volt, a régi `/#/uj`, `/#/lap/<id>` linkeket a Központ átirányítja). Egyfájlos
  felület (vanilla JS, nincs build), a feladatokat a `/tasks.js`-ből importálja (abszolút
  út, a képek is: `/img/...`). Elején a `CONFIG` (API, robotok, START_DATE). Adatréteg:
  `createApiAdapter()` (éles, `/api/km`) és `createDemoAdapter()` (`?demo`, localStorage)
  azonos interfésszel (`ping`, `list`, `get`, `submit`, `approve`, `remove`, `idleList`,
  `idleMark`, `idleUnmark`) – új funkciót mindkettőbe.
- `public/img/*.jpg` – a kézikönyv-fotókból vágott, kiegyenesített ábrák (1200 px széles,
  JPEG 80). A zárt `<details>` miatt csak lenyitáskor töltődnek. Koppintásra nagyító ablak.
- `netlify/functions/km.mjs` – Netlify Function v2 (`/api/km`, csak POST). Vékony réteg:
  a Blobs tárolót (`km-checks`, `consistency: 'strong'`) adja át a `lib/km-core.mjs`-nek.
- `lib/km-core.mjs` – a teljes szerveroldali logika, tárolófüggetlen (`memoryStore()` a
  tesztekhez). Kódellenőrzés (sha256 + `timingSafeEqual`), `validateSubmit()` minden mezőre,
  ISO hét és „ma” Europe/Budapest szerint.
- `tests/km-core.test.mjs` – `npm test` (Node 22-ben a `node --test tests/` mappát nem fogad
  el, a fájlokat kell megadni; a `package.json` mindkét tesztfájlt felsorolja).
- **Központ** (2026. november 4.): `public/index.html` (a bremat-stuff kezdőlapja),
  `netlify/functions/kozpont.mjs` (`/api/kozpont`), `lib/kozpont-core.mjs`, `lib/projektek.mjs`,
  `tests/kozpont-core.test.mjs`. Lásd lent a „Központ” részt.
- **Munkanapló** (2026. november 4., a felhasználó kérésére): `public/naplo/index.html`,
  `netlify/functions/naplo.mjs` (`/api/naplo`), `lib/naplo-core.mjs`, `tests/naplo-core.test.mjs`.
  Lásd lent a „Munkanapló” részt.

## A feladatok – 3. változat (2026. október 1.)
- A felhasználó által jóváhagyott lista. **Útvonal szerint** (hogy ne kelljen ide-oda
  szaladgálni): A = elöl, leállított robottal; B = hátul, leállított robottal; C = bekapcsolva
  hátul (ott van a bekapcsolás); D = bekapcsolva elöl; E = szerviz-emlékeztetők. Azon belül
  előbb a szemrevételezések, utána a beavatkozások.
- A cella: elöl a robot, a forgató jig (pozicionáló), a fénykapuk; hátul a robot sínje, a
  vízhűtés, a szűrők (vezérlő), a levegőegység, a gázpalack. Egy műszak, a vezérlő csak
  használatkor megy (kb. napi 4 óra) – ezért a Panasonic óraközeinél a naptár jön el előbb.
  1,0 mm-es huzal. Új gép (2026. szeptember), a garanciás szervizfeltételek nem ismertek.
- **Hetente 20 feladat** (2026. december 8. óta, `FORM_VERSION` 5); a ritkábbak (kétheti, havi, 2 havi, negyedéves, féléves, éves,
  több éves) **csak akkor kerülnek a lapra, amikor esedékesek**: utolsó elvégzés (vagy, ha még
  nem volt, `LOCAL.COMMISSIONING_DATE`) + időköz, ha ez a lap hetének vasárnapjáig eljön.
  Lejárt = a hét hétfője előtt volt esedékes. Az Áttekintés „Ütemezés” fülén mind látszik.
- **Három állapot:** Rendben / Beavatkozás kellett / Nem csináltam meg. Az utóbbi kettőhöz
  kötelező megjegyzés (mit csinált / miért maradt el) – a szerver is ellenőrzi. Az elmaradt
  nem számít elvégzésnek: a ritkább feladat a következő lapon is ott marad; minden feladatnál
  „Legutóbb elmaradt” jelzés, az Áttekintésen „Elmaradt feladatok” panel.
- „Mit vigyél magaddal”: a lapon lévő feladatok `tools` mezőiből, egyszer (lenyitható; a kártyán
  az eszközök csak a „Bővebben”-ben vannak).
- **Kitöltés: áttekintő tábla (2026. november 17., Alex kérése és választása).** A régi, fentről
  lefelé görgetett lista helyett egy tábla: négy oszlop a bejárás sorrendjében (1 elöl, 2 hátul –
  kikapcsolt robot; 3 hátul a bekapcsolás után, 4 elöl – bekapcsolt robot), felül jelölve, hol
  kikapcsolt és hol bekapcsolt a robot; a szerviz-emlékeztetők (E), ha esedékesek, ötödik sávként
  alatta. Oszlopon belül előbb a szemrevételezések (szem ikon), utána a beavatkozások (villáskulcs).
  Egy feladat = egy sor állapotpöttyel (zöld ✓ rendben, narancs ! beavatkozás, piros ✕ elmaradt,
  üres = hátravan), oszloponként számláló és sáv. Koppintásra oldalt (telefonon teljes képernyőn)
  nyílik a feladat kártyája, Előző / Következő gombbal; „Rendben” után magától jön a következő,
  az utolsó után bezárul. Esc vagy ✕ bezárja. Beküldéskor hiba: a hibás sorok pirosak, és az első
  hibás feladat kártyája nyílik meg. A „Mit vigyél magaddal” és a „Hogyan töltsd ki?” egy sorban,
  lenyitható – hogy a tábla minél feljebb legyen.
- **4. változat (2026. november 18., Alex kérése; `FORM_VERSION` = 4):**
  - **Szerviz-pozíció:** a huzaladagoló görgői, a forgács kitakarítása és a robotkar letörlése
    (`gorgo`, `adagolo`, `kar-tisztit`) a 4. oszlop (D) végére került, „Szerviz-pozícióban” alcímmel
    (`pos: 'szerviz'`, `SERVICE_POS` a `tasks.js`-ben). Ok: kikapcsolt robotnál a robot alaphelyzetben
    (home pos) áll, ott a huzaladagoló és a kar egy része nem érhető el; bekapcsolva lent, szerviz-
    pozícióba kell állítani, utána vészleállító be, a huzaladagolóhoz a robotvezérlőt is lekapcsolva
    (Panasonic R 8.7) – a robot a helyén marad. A szerviz-pozícióba állító programot Alex később elkészíti (pontosítás alatt); ha megvan, a neve a `SERVICE_POS`-ba és a lépésekbe kerül.
  - **A sín egy feladat:** a „Robot sínje” (`sin-nez`) megszűnt, a `sin` lett „Robot sínje: átnézés,
    takarítás” (átnézi, és ha kell, lesöpri). Emiatt változott a heti kör → 4. változat. A régi lapokon
    a `sin-nez` tétel a beküldéskori címével olvasható; a CSV-ben a megszűnt feladatok tételei az utolsó oszlopba kerülnek.
  - **S11:** a program nem jelez hibát, csak a referenciacsúcshoz viszi a pisztolyt – szemmel kell
    megnézni, hogy a huzalvég pontosan a csúcson áll-e (előtte huzalvágás azonos kinyúlásra).
  - **Biztonsági mentés:** Alex gyakorlata szerint: pendrive „backup” mappával, SET → Back-up → Save →
    USB → All data → „Verify?” Yes (mappát a pendanton nem kell létrehozni).
- **A kártya (2026. november 17., Alex jóváhagyta):** fent nagy betűvel a feladat neve, alatta a
  `todo` (egy mondat), ha van, a piros `warn`. Minden más – lépések, „Kell hozzá”, „Ha nincs
  rendben”, gyakoriság, a régi „Bővebben” szakaszok, képek, forrás – a lenyitható „Bővebben – ha
  nem tudod, hogyan kell” részben. A „Ha nincs rendben” tipp a „Beavatkozás kellett” megnyomására
  a megjegyzésmező fölött is megjelenik. A gondolat: a karbantartó a kisbetűs részt nem olvassa
  el; a nagy rész legyen elég, a részletek akkor kellenek, ha nem tudja, hogyan kell.
- Kivéve: füstelszívás (nem férnek hozzá, a szűrő a Valk dolga – csak megjegyzés az éves
  szerviznél). A sín feladatai `nk` (nincs rá gyártói leírás, nincs adattábla, kenőpont).
- **Ami a cellában nincs, az a lapon sem szerepel** (2026. október 1.): hegesztési fényvédő
  függöny nincs (a Valk 6.6/14 kimaradt, a feladat neve „Fénykapuk és kerítés”), ipari porszívó
  nincs (seprű, lapát, ecset). A PFA-olaj (WWPFAOIL, Valk napi B3) sem heti teendő: a
  felhasználó szerint a gépet évente kenik – az a „Huzaladagoló zsírzása” (csigahajtás, Alvania
  S2), ami más dolog, mint a PFA olaja. Ha kiderül, hogy van PFA olajtartállyal, ritkább
  szemrevételezésként visszajöhet.
- **O-gyűrűk** (Valk 6.6/5 „check O rings if necessary”, 6.8, 6.10): a pisztoly és a gyorscserélő
  csatlakozófelületén, csak levett pisztolynál látszanak – ezért nincs heti tétel rájuk; a
  „Bővebben” rész (mi ez, hol van, mikor nézd meg) a pisztolynál és az áramátadónál, a 6.10
  fotójával (`torch-orings.jpg`).
- **Pontosítás alatt** (`pending`), amíg nincs fotó/adat: a huzaladagoló fedelének nyitása,
  a gas check helye a teach pendanton, a hűtővíz-csere lépései (SMC kézikönyv).
- Gáz: van gáztesztelőjük (kézi gázáramlás-mérő), hátul tartják – a hátsó körben veszik
  magukhoz, elöl a pisztolynál mérnek vele (gas check közben). Irányérték 10–12 l/min (EWM
  ökölszabály, 10–12 × huzalátmérő), `nk`, amíg nincs hegesztési utasítás szerinti érték.
- **Ritkítás (2026. december 8., Alex kérése, `FORM_VERSION` 5):** „Jigek fröccstelenítése”
  kétheti, „Fénykapuk tisztítása” és „Vezérlő légszűrői” (szemrevételezés) havi. A Valk / Panasonic
  hetente / naponta írja – a kártya „Gyakoriság” sora (`freqNote`) ezt jelzi. A jigek feladat
  tartalmát Alex később pontosítja.

## Korábbi változatok
- **2. változat (2026. szeptember 30.)**: a Valk 6.6 heti lista szó szerinti fordítása
  (1. változat) a felhasználónak zavaros és értelmetlen volt. Most minden tétel egy konkrét,
  hétfőn elvégezhető feladat: lépések + „Ha nincs rendben”. Sorrend: A = leállított cellánál,
  B = bekapcsolás után. Forrás minden tételnél (`src`): Valk 6.6 / napi 6.5 A–C, Panasonic
  R (robotkar) / V (vezérlő).
- **Rendben** = elvégezte, a leírt rutinmunkán (tisztítás, heti áramátadó-csere) felül nem kellett
  semmi. **Beavatkozás** = ezen felül csere, javítás, utántöltés vagy hiba.
- **2026. szeptember 30., „Bővebben”:** a szöveget egy külön ellenőrző kör vetette össze a
  kézikönyv-fotókkal (~170 állítás); a talált eltérések javítva. Kiemelt tanulság: a gáz
  gyorscsatlakozója a kézikönyv képe szerint **a robotkaron, a huzaladagoló alatt** van
  (GAS/AIR felirat), nem a robot talpán, ahogy a korábbi papíros útmutató írta.
- Tudatos eltérések a Valk listától: a vezérlő **belső** kifúvatása kimaradt (lakat + kondenzátor
  kisülés kell hozzá, karbantartói munka); a „change coil inside” állapot szerinti spirálcsere
  lett; a 6 havi hűtővízcsere nem tétel, hanem külön pipa + Áttekintés-kártya.
- **Feladatváltoztatás: `FORM_VERSION` + 1 a `tasks.js`-ben** (a szerver is innen veszi).
  A szerver csak az aktuális változatot fogadja el (409 „Töltsd újra”). A 3. változattól a
  tételek kulccsal és címmel tárolódnak, így a régi lapok maguktól olvashatók; az 1–2.
  változatú lapok tételei sorszámmal (`no`) vannak, azok címei a `LEGACY_TITLES`-ben. A CSV-ben
  a régi lapok tételei az utolsó oszlopba kerülnek. Egy régebbi változatú piszkozatot a kliens
  eldob. Egy feladat kulcsát ne nevezd át (az esedékesség a kulcs szerinti előzményből jön).
  **Csak szövegváltozásnál** (cím, lépés, eszköz, „Bővebben”) nem kell a változatot emelni: a
  kulcsok és a heti feladatok köre ugyanaz, a régi lapokon a beküldéskori cím marad, az újakra
  a szerver a katalógus mostani címét írja. Emelni akkor kell, ha a heti kulcsok köre vagy az
  ellenőrzés szabálya változik.

## Adatmodell és biztonság
- Egy lap = egy blob: `check/<uuid>` kulcs, JSON: `form_version`, `check_date`, `iso_year`/`iso_week`
  (szerveren számolva), `robot`, `inspector`, `items` (3. változat: `key`, `title` – a szerver
  írja a katalógusból –, `status` = `ok`|`action`|`skip`, `note` – Rendben tételnél `null`),
  `action_count`, `skip_count`, `cooling_water_changed` (a lap dátuma, ha a „Hűtővíz cseréje”
  feladat megvolt, különben `null`), `gas_flow_lpm`, `remarks`, `parts_used`,
  `escalate`/`escalate_to`, `approved_by`/`approved_at`, `created_at`; 2026. 12. 07. óta `parts`,
  `parts_other`, és szerkesztés után `edited_by`/`edited_at`/`edit_count`.
- A szerver ellenőrzi: minden heti feladat ott van, nincs ismeretlen vagy kétszer szereplő
  kulcs, a Beavatkozáshoz és az elmaradáshoz van megjegyzés. Hogy egy ritkább feladat épp
  esedékes-e, azt nem a szerver dönti el (a kliens teszi a lapra).
- Beküldés `onlyIfNew`, jóváhagyás `onlyIfMatch` (etag) – így két eszköz egyszerre sem tud
  kétszer jóváhagyni.
- **Szerkesztés** (2026. december 7., Alex kérése; előtte a beküldött lap nem volt módosítható):
  a lap oldalán „Szerkesztés” (`#/szerk/<id>`) → ugyanaz a kitöltő, előtöltve, „Mentés” + kötelező
  „Ki módosította?” név. `update` művelet: a régi változat előbb `history/<id>/<időpont>` alá
  másolódik, majd `onlyIfMatch` írás; `id`, `created_at` marad, `edited_by`/`edited_at`/`edit_count`
  kerül rá, a jóváhagyás törlődik (újra jóvá kell hagyni). Régebbi `form_version`-ű lapnál csak az
  Összegzés (gáz, megjegyzés, alkatrész, továbbjelzés) írható át. Olvasó nem szerkeszthet.
- **Elhasznált alkatrész** (2026. december 7.): választólista a `tasks.js` `PARTS`-ból (kulcs, név,
  egység), darabszámmal (1–99), plusz „Egyéb” szövegmező. Tárolva: `parts` (`[{key, qty}]`),
  `parts_other`, és a belőlük készült `parts_used` szöveg (archívum, keresés, CSV, régi lapok).
  Régi lap szerkesztésekor a régi szöveg az „Egyéb”-be kerül. A lista bővítése nem kér `FORM_VERSION`-t;
  kulcsot ne nevezz át.
- **Törlés** (2026. október 1. óta, a felhasználó kérésére; korábban szándékosan nem volt):
  a lap oldalán „Lap törlése”, és az Archívum minden sorának végén „Törlés” (a táblázat jobb
  szélére tapadó oszlop, hogy tableten is látsszon), a törlő nevével (`delete` művelet). A lap nem vész el
  nyomtalanul: előbb `deleted/<id>` kulcsra másolódik `deleted_by`/`deleted_at`-tel
  (`onlyIfNew`, egy félbemaradt korábbi törlés másolata is jó), csak utána törlődik a
  `check/<id>`. A `list` csak a `check/` alatt keres, így a törölt lap az archívumból és az
  esedékesség-számításból is kiesik. Visszaállítás felülete nincs: tévedésnél a Netlify →
  **Blobs** → `km-checks` alatt a `deleted/` kulcsból kell kézzel visszamásolni.
- Hozzáférési kód: `KM_ACCESS_CODE` Netlify env var, normalizálva (csak betű/szám, nagybetűsítve)
  legalább 12 karakter, különben a function 500-at ad. A kliens localStorage-ban tárolja
  (`km-kod`), `?kod=` linkből átveszi és kiveszi a címsorból. `Referrer-Policy: no-referrer`.
- **„Nem üzemelt” hét** (2026. október 19., a felhasználó kérésére): ha a robot egész héten
  nem ment, a lap nélküli hét (hiányzó vagy az aktuális) az Archívum sorának végén a „Nem
  üzemelt” gombbal (az aktuális hétnél a kártyán is) megjelölhető, opcionális okkal és a jelölő
  nevével. Külön blob: `idle/<év>-<hét>-<sha256(robot) 16 hex>` (`robot`, `iso_year`,
  `iso_week`, `reason`, `marked_by`, `created_at`), `onlyIfNew` – egy hétre egy jelölés.
  Műveletek: `idle_list`, `idle_mark` (nem jövőbeli, max. ~1 éves hét; nem jelölhető, ha arra
  a hétre már van lap), `idle_unmark` (visszavonás, nyom nélkül törli – csak egy jelölés).
  A jelölt hét nem számít kimaradtnak; ha utólag mégis kitöltenek rá lapot, a lap számít
  (a kitöltésnél figyelmeztetés). A ritkább feladatok esedékessége ettől **nem** változik,
  továbbra is naptár szerint számol.
- A `list` minden lapot teljes tartalommal ad vissza (hetente egy lap, évente ~52 blob –
  sok év után is kicsi). Ha valaha lassú lenne, akkor jöhet egy összesítő index-blob.

## Munkanapló (2026. november 4.)
- A felhasználó saját naplója: melyik héten, melyik nap mit csinált, visszakövethetően.
  **Külön oldal** (`/naplo/`) ugyanazon a Netlify oldalon (bremat-stuff) – a felhasználó
  kifejezett kérése: „ne szúrjuk össze a Valk welding naplóval”. A heti lapról nincs rá link,
  és fordítva sem; saját Blobs tároló (`naplo`), saját függvény. Közös csak a kódellenőrzés és a
  dátumkezelés (a `naplo-core` a `km-core`-ból importálja). Nem külön Netlify oldal, mert az a
  fiók kreditkeretén osztozna, és a felhasználó a keret miatt aggódik.
- Bejegyzés kulcsa `e/<YYYY-MM-DD>/<uuid>` (a dátum a kulcsban, így egy hét lekéréséhez csak a
  kulcsokat listázzuk, és csak azokat olvassuk be). Mezők: `id`, `date`, `iso_year`/`iso_week`,
  `text`, `area` (gép/terület, nem kötelező), `hours` (0–24, nem kötelező), `author`,
  `created_at`, `version`, `updated_at`/`updated_by`.
- Módosítás: a régi változat `h/<uuid>/<változat>` alá kerül `onlyIfNew`-val – ez egyben zár:
  ugyanarra a változatra épülő második módosítás 409. Ha a nap változik, az új kulcsra írás után
  törlődik a régi. Törlés: `d/<uuid>` másolat, utána törlés (mint a heti lapnál).
- Műveletek: `ping`, `range` (max. 62 nap), `all` (keresés, CSV), `create`, `update`,
  `history`, `delete`. A kliens `createApiAdapter()`/`createDemoAdapter()` – új funkciót mindkettőbe.
- Kód: `NAPLO_ACCESS_CODE`, ha be van állítva, különben `KM_ACCESS_CODE`. A kliens `naplo-kod`
  localStorage kulcsot használ, és ha az nincs, a heti lap `km-kod`-ját próbálja.
- Kinézet: világos üveg, **kékeszöld** kiemelés (a heti lap piros), hogy ne lehessen
  összetéveszteni. Lásd „Kinézet: üveg réteg”.


### Szakaszok a feladat alatt (2026. december 1., Alex kérése)
- A heti nézet egy napon belül egy kártyára teszi a Teendőim szakasz-bejegyzéseit
  („Feladat · Szakasz – kész (9 p)”) és a feladat „Kész: Feladat (összesen …)” bejegyzését:
  felül a feladat (kész / folyamatban), alatta kicsiben a szakaszok idővel, mindegyik szerkeszthető.
  Csak megjelenítés (`dayEntriesHtml`), az adat nem változik; a régi bejegyzésekre is működik.
- Teendőim: új szakasz hozzáadása NEM indítja az órát; a szakaszra kattintva indul.

### Kis javítások (2026. december 3., Alex kérése)
- „Új bejegyzés” összecsukható (`details#newBox`), alapból csukva; nyitva marad, ha piszkozat van, vagy ha
  legutóbb nyitva hagytad (`naplo-uj-nyitva` localStorage). A nap „+ Bejegyzés” gombja kinyitja.
- Feladat-kártya a szakaszok nélküli „Kész: …” bejegyzésnek is: félkövér név + zöld pipa, „kész · idő”;
  folyamatban lévőnél `timelapse` ikon. Kész feladat bal csíkja zöld.
- Bal csík (`.entry::before`): a Színes üveg 26 px-es kerekítésén kilógott → beljebb (10 px), lekerekített pálca.

### „C” elrendezés (2026. december 3., Alex kérése)
- Makett: https://claude.ai/artifact/MjEGJV8YyNjKo8XfPuqom6 – Alex az A (hét-csík) és B (menetrend) összevonását kérte, a B
  oldalsó összegzője nem kell, helyette a hét száma mellé a fejlécbe (munka, túlóra, kész feladat, bejegyzés).
- Hét-csík (`.wk`, `#wkCols`): H–P mindig, szombat/vasárnap csak ha van adat; oszlop = mért munka, piros sapka = túlóra.
  Kattintás = az a nap nyílik lent (csak egy nap látszik); cím `#/nap/YYYY-MM-DD` (a statisztika is ide linkel).
  Alapból a mai nap, más héten az utolsó nap, amin volt valami.
- A nap: idősáv + **menetrend** (`schedHtml`, a „Mettől meddig” táblázat helyett): időpont, színes sín, név; az egymás utáni
  azonos szakaszok összevonva, kész feladat (`Kész:` bejegyzés neve) zöld pipa, 15:00 után „túlóra”. 14 sor fölött „Még N sor”.
  Alatta a bejegyzések kártyái. Gombok eseménye `#app.onclick`-on (a nap újrarajzolásakor sem vész el).

### Keresés a fejlécben (2026. december 3., Alex kérése)
- A lap alján lévő Keresés panel helyett nagyító gomb a fejlécben (`#srchBtn`); kattintásra a fejléc alatt kinyílik
  (`#srch`, a `#app`-on kívül, minden nézetben): gépelés közben keres, „CSV” gomb, „/” billentyű megnyitja, Esc bezárja,
  találatra kattintva a napra ugrik és bezárul. Telefonon a Központ gomb csak ikon.

### Statisztika fül (2026. december 3., Alex kérése)
- Fejlécben `Napló` / `Statisztika` (`.vtabs`). Útvonal: `#/stat[/YYYY-MM]` (Áttekintés), `#/tulora[/YYYY-MM]` (Túlóra).
- **2026. november 5-től (45. hét csütörtök) mér** – Alex kérése (`STAT_FROM`). Korábbi nap nem számít, hiányzónak sem.
- Logika: `public/naplo-stat.js` (tiszta függvények, teszt: `tests/naplo-stat.test.mjs`). A napi munka/túlóra a lap
  `tlStats`-ából jön (15:00 utáni munka = túlóra), a szerver nem változott (`time_range` 62 napos szeletekben, `all`).
- Napok állapota: `work` (≥ 1 perc mért munka vagy van bejegyzés; hétvégi munka is), `miss` (hétköznap, nem voltam bent),
  `holiday` (magyar munkaszüneti nap, húsvét számolva, dec. 24. is; áthelyezett munkanapot nem ismer), `weekend`, `future` (ma is).
- Áttekintés: mért munka, átlag/nap, „Kész:” bejegyzések száma, hiányzó napok; „Mire ment az idő” (`tlStats().by`); naptár.
- Túlóra: hónap, év (nov. 5-től), átlag; napi oszlopok; hónapok táblája; napok listája.
- **Később (csak terv)**: tarsoly. Hó végi döntés `ot/<YYYY-MM>` { month, over (pillanatkép), choice: `pay` | `bank`, at, by },
  kivett szabadnap `off/<YYYY-MM-DD>` { date, hours = 8 } – nem hiányzó nap. Tarsoly = Σ `bank` hónapok − Σ kivett szabadnap.
  Kifizetés nullázza a tarsolyt, a havi statisztika (mindig mért időből) nem változik.
## Központ (2026. november 4., 2. változat)
- A felhasználó kérése: egy hely, ahol minden megvan. **Üveghatású, letisztult, animált**
  dizájn (a felhasználónak az 1. változat – fülek, egyszerű kártyák – „büdös szar” volt).
  Felül középen cím, bal oldalt lenyitható üveg menü (Kezdőlap, Projektek, Munkanapló, Valk
  heti lap, Új heti lap, Saját oldalak, Beállítások), a cím alatt **két sziget**: Munkanapló
  és Valk heti lap, mindegyiken értesítés-jelvény. Ikonok: Lucide (`unpkg.com/lucide@0.460.0`).
  Betűk: Sora (cím) + Manrope.
- **Háttér (2026. dec. 8. óta):** a WebGL „selyemszalag” háttér kikerült – minden oldalon, világosban és sötétben is a
  Színes üveg úszó színfoltjai a háttér (lásd Kinézet → Beállítások). A régi leírás csak történetnek:
  WebGL shader (2026. november 4. óta; előtte 2D canvas – pixeles, szögletes volt), animált „selyemszalagok” (a felhasználó egy sötét, hajlított
  szalagos képet küldött mintának). **Alapból világos** (gyöngyház, halvány kék/kékeszöld/
  rózsás) – a felhasználó kérése: egyik oldal se legyen sötét, mert az üzemben nem látszik.
  A Beállításokban sötétre váltható (`kozpont-tema` = `sotet`). Teljes felbontás (max. 2× DPR), 4 mintás élsimítás (`fwidth`), 60 kép/mp, WebGL nélkül sima háttérszín,
  rejtett lapnál áll, `prefers-reduced-motion`-nál álló kép.
- **Munkanapló sziget:** a heti „Kész: …” bejegyzések száma (a Teendőimből jönnek) + a
  **Teendőim állapota** (`/api/naplo` `todo_status`): hátralévő, folyamatban (névvel, élő
  idővel a `started_at`-ból), fontos (★). Haladás-sáv: kész / (hátralévő + folyamatban).
  **Jelvény = fontos, még nem kész teendők száma** (szándékosan nem az összes hátralévő –
  az mindig ott lenne, és elveszítené a jelentését).
- **Valk sziget:** e heti lap (kitöltve / nem üzemelt / nincs kitöltve), jóváhagyásra vár,
  nyitott továbbjelzés. Jelvény = nincs kitöltve (1) + jóváhagyásra vár + nyitott továbbjelzés.
  Ha a lap nincs kitöltve, a sziget egyből a `/valk/#/uj`-ra visz.
- A Központ **nem tárol semmit**: a meglévő függvényeket hívja (`/api/naplo` `range`,
  `todo_status`; `/api/km` `list`, `idle_list`). Saját függvénye csak a `ping` és a `projects`
  (a projektkörök listája, `lib/projektek.mjs`) – a lista **csak kóddal** jön. A személyes
  oldalak (Jarvis, mellékjövedelem…) a privát Claude-oldalon vannak (Műhelyindex,
  https://claude.ai/artifact/PFjAFQubRT1fs7gy63H4aR), a menü „Saját oldalak” linkje oda visz.
- Új Claude-oldal a projektek közé: egy sor a `lib/projektek.mjs` megfelelő `items` listájába
  (a projektkör ikonja a `PICONS`-ban a `key` szerint).
- Kód: a Központ a `km-kod`-ot használja (KM_ACCESS_CODE). Ha a napló külön kódot kap, a
  napló sziget nem léptet ki, csak jelzi.
- A GitHub-repó **nyilvános** – a `lib/projektek.mjs` címei ott látszanak. Javasolt: priváttá tenni.
- Előnézet a Claude-ban (privát, mintaszámokkal, a régebbi sötét alap): https://claude.ai/artifact/KpD1RSVY3BP8a3z74ME1b5
- **3. változat (2026. november 6., Alex):** a menüben csak Kezdőlap és Beállítások (az „Oldalak” rész
  kikerült). A kezdőlapon négy sziget: Munkanapló, Valk heti lap, **Ötletek**, **Projektek** (+ Valk fájlok,
  ha be van kapcsolva). A „Saját oldalak” gomb a Projektek oldal tetején.
- **Ötletek (`#/otletek`):** Alex felírja, amit meg akar csinálni. Állapot: `nyitott`, `folyamatban`,
  `kesz` (pipa, áthúzva), `elvetve` („Nem lett belőle” + **miért**, a `reason` mezőben; a többinél
  megjegyzés). Szűrők, szerkesztés, törlés (előtte másolat `d/<id>`). Tárolás: Netlify Blobs `kozpont`
  tároló, `o/<id>` kulcs (`lib/kozpont-core.mjs`: `idea_list`, `idea_add`, `idea_update`, `idea_delete`).
  Ez az első adat, amit a Központ maga tárol. Demóban (`?demo`) memóriában, mintaötletekkel.

### Kezdőlap „Színes üveg” (2026. november 26., Alex választása a makettből)
- A szigetek helyett: **kereső** (Ctrl K; menüpontok, termékek és részek, ötletek, projektoldalak, Valk lap),
  **nagy óra** + **Műszak** widget (7:00–15:00, a Teendőimmel azonos szünetek: hátralévő idő és a következő szünet),
  **színezett widgetek** (Munkanapló, Robot programok, Valk heti lap, ARC-EYE edző, Ötletek, Projektek),
  alul **dokk** (gyorsindító, jelvényekkel). Ikonok: Material Symbols Rounded (Google Fonts), ráhúzásra kitöltődnek.
- **Widgetek** gomb → oldalpanel: mi látszódjon (widgetek, nyitó animáció, dokk). `localStorage` `kozpont-widgetek`,
  eszközönként. A nyitó animáció alapból ki van kapcsolva (be lehet kapcsolni). Ha csak egy kicsi widget marad
  (Valk vagy ARC-EYE), kitölti a sort.
- A dokk és a panel a `body`-ba kerül (`#hwLayer`), hogy a fejléc fölött legyen; nézetváltáskor a `route()` leveszi.
- A kezdőlapon `html.hw-on`: a makett színei, a felső fejléc nem látszik. (A selyemszalag-canvas 2026. dec. 8-án
  kikerült: a homályos üveg mögött minden képkockán újrarajzolt, sötét témában ettől akadt a dokk.) A logó a kereső sávban; ha a dokk ki van kapcsolva, a Beállítások a Widgetek panel „Összes beállítás” gombján és a keresőn át érhető el. **A bal oldali lenyitható menü 2026. dec. 8-án kikerült** (Alex: nincs rá szükség) – aloldalról a fejléc „Központ” gombja visz vissza.
- Az óra 5 mp-enként frissül, de csak a változott szöveget írja át; a Műszak gyűrű a helyén tölt tovább.
- Nagy képernyőn `zoom` 1,1 / 1,2 / 1,32 (1400 / 1700 / 2100 px-től) – Alex kérte, hogy minden nagyobb legyen.
- Makett: https://claude.ai/artifact/EANomSp7uc64GGX6rjAgqU

## Nyitó animáció (2026. november 5–16.)
- A Központ kezdőlapján a köszönés fölött (`#hero`, 3:1): `public/kozpont/intro.webm` (VP9 + alfa,
  1200×400, 30 kép/mp, 10 mp). Történet: a BREMAT FT3 konténer váza felépül – ahol egy vázelem a
  helyére kerül, ott hegesztés (szikra + villódzó ívfény) –, a konténer kész, a kamion tolatva
  beáll, a konténer felemelkedik és a platóra ereszkedik, a kamion jobbra elhúz. Alacsony,
  oldalsó kamera; alaplap („sziget”) nincs, a jelenet közvetlenül az oldalra épül, csak árnyék.
- A logó SVG-ben, a videó `LOGO_AT` (8,5 mp, a kamion indulása) idejétől. A videó a logó fölött
  van, így a kamion eltakarja: kicsiben, középen (`LOGO_FROM`) a plató mögül bukkan elő, betűnként
  kígyós maszk-felfedéssel (Archivo Black), felnő a helyére, körbefut a keret, végül fénycsík.
  A keret az eredeti logó arányait követi (a betűmagasságból számolva): felső vonal közvetlenül a
  betűk fölött, a jobb oldal végig lemegy, az alsó vonal ferdén a bal alsó sarokba fut.
- Alex kérései (ezekhez ne nyúlj): nincs színes „vezető fej” a betűkön, a betűk nem ugranak meg,
  nincs por, a szikra ne merev pálcika („sült krumpli”) legyen. A minta az Univerzális adapter
  bemutatójának hegesztős filmje volt.
- Lejátszás a napi első megnyitáskor, utána legfeljebb 2,5 óránként (`kozpont-intro` localStorage);
  máskor és `prefers-reduced-motion`-nál csak a kész logó. Lejátszás közben koppintásra a végére
  ugrik; kész állapotban koppintásra újraindul. Safari (nincs átlátszó WebM) és hibás videó esetén
  csak a logó-animáció megy.
- Szikrák (Blender, Geometry Nodes): minden szikra előre kisorsolt pont (születés, élettartam,
  kezdősebesség); a pályát a csomópontok számolják gravitációval, és a szikra a pályája utolsó
  ~90 ms-án húz vékony, elvékonyodó, halványuló csíkot (sárgán izzó → narancs → vörös). Külön
  render-rétegen, zajszűrés nélkül (a zajszűrő kimosná), Bloom ráfényléssel; a ráfénylés
  átlátszóságát a fényerőből számoljuk, hogy átlátszó háttéren is megmaradjon.
- A 3D jelenet programja (`build.py`, Blender 5.2) nincs a repóban: a konténer a partner rajzának
  méreteiből készült, a repó pedig nyilvános. Alex megkapta zipben (`.blend` + programok).
  Új videó a PNG-kockákból:
  `ffmpeg -framerate 30 -i f_%04d.png -c:v libvpx-vp9 -pix_fmt yuva420p -crf 30 -b:v 0 intro.webm`.

## Teendőim állapot (2026. november 4.)
- `/api/naplo` `todo_status_set` (`status`: `open`, `starred`, `doing[]` = `text`, `spent_ms`,
  `started_at`) és `todo_status`. Egy blob: `status/teendoim` (felülírja, `store.set`), a
  bejegyzések (`e/`) közé nem kerül. A Teendőim (asztali PowerShell-program, a felhasználó
  gépén, `%APPDATA%\Teendoim`) küldi, ha változott (legfeljebb 3 mp-enként), csak ha a
  naplózás be van kapcsolva. A program forrása nincs a repóban (a felhasználó gépén van,
  zipben kapja; a legutóbbi a projekt közös mappájában: `teendoim/Teendoim.zip`).
  2026. november 5.: a felhasználó egy olyan változatot küldött, amelyikből ez a küldés hiányzott –
  az idősávos változatba visszakerült.

## Napi idősáv (2026. november 5., a felhasználó kérésére)
- Cél: a naplóban látszódjon, mettől meddig mivel foglalkozott (nem csak a „Kész:” sorok).
  A felhasználó a gép mögött dolgozik, naponta többféle dolgon, egyszerre több projekten.
- A Teendőim órája küldi: `/api/naplo` `time_day_set` (`day`: `date`, `segments[]` = `name`,
  `kind` – `todo` / `activity` (állandó tevékenység, első: **„Általános”**) / `break`,
  `start`, `end` Unix ms, `end` = null, ha fut). Egy nap = egy blob `t/<YYYY-MM-DD>`, a
  program mindig a **teljes napot** küldi (felülír – ismételt küldés sem árt). Olvasás:
  `time_range` (max. 62 nap). A bejegyzések (`e/`) közé nem kerül.
- A heti nézetben naponta idősáv (min. 7–16 óra), összesítés név szerint, szünet, „nem mért
  idő” (≥ 5 perces lyuk), lenyitható „Mettől meddig” lista; a mai futó szakasz percenként frissül.
- A Teendőim oldalán (2026. november 5.): tevékenység-gombok a lista fölött („Általános”,
  „Szünet” – `kind` = `act` / `brk` a `teendok.json`-ban, sosem lesznek készek, nem számítanak a
  hátralévők közé), egy kattintás = váltás (alapból egyszerre egy óra fut, menüben kikapcsolható).
  A szakaszok helyben: `%APPDATA%\Teendoim\ido.json` (21 nap), küldés 5 mp-enként a még el nem
  küldött napokból. A tétlenségfigyelésre épül (2 perc után kérdez); szünet alatt nem kérdez, a
  „Folytatás” / „Maradjon szünet” válasz szünet-szakaszt ír. A program legutóbbi változata:
  `/mnt/project-files/teendoim/Teendoim.zip` (a projekt közös mappájában, nem a repóban).
- **Kézi javítás (2026. december 7., Alex: „felírt 40 p szünetet, elfelejtettem kinyomni”)**: a nap
  menetrendjében minden sor mellett ceruza (mit csináltam, Munka / Szünet / Nem dolgoztam, mettől–meddig,
  megjegyzés; Törlés, Visszaállít), „+ Szakasz”, a „nem mért idő” sornál „+” (kitöltés). Mivel a Teendőim a
  napot mindig egészben küldi (`t/<nap>` felülíródik), a javítás külön blob: `tx/<nap>`
  (`edits` = a Teendőim szakasza az eredeti kezdés ms-e szerint `k`, átírva vagy `del`; `adds` = kézi szakasz `id`-val).
  Logika: `public/naplo-fix.js` (`applyFix`, `fixOp(s)`; szerver és böngésző is tölti). A `time_range` már a
  javított napot adja (`fixed`, `orig`, `removed`), így a heti nézet, a statisztika és a túlóra is ezzel számol.
  Írás: `time_fix_set` (`ops[]`, egyben vagy semmi; olvasói kód 403). Üres vég a Teendőim-szakasznál = ahogy a
  Teendőim méri (futó szakasz). A Teendőim saját „ma” összesítője a javítást nem látja.

## Kinézet: üveg réteg (2026. november 4.)
- A Valk lap és a napló stílusának végén egy **„ÜVEG RÉTEG – VILÁGOS”** blokk van: világos,
  áttetsző felületek, lassan úszó halvány színfoltok (`.backdrop`), Sora/Manrope, finom
  beúszás (`#app > *`). A saját szín marad: Valk = fehér-fekete-piros, napló = kékeszöld.
  A rögzített fejléc és a Beküldés-sáv majdnem tömör (`.97`), hogy a szöveg ne lássék át.
  A működéshez nem nyúl – kinézet-változásnál ezt a blokkot szerkeszd.
- **2026. december 2. (Alex kérése): „Színes üveg”** – a Központ kezdőlapjának kinézete a
  Munkanaplón, a Valk heti lapon és a helyi Valk fájlokon (`helyi/web/index.html`) is. Mindhárom
  `<style>` végén egy **„SZÍNES ÜVEG”** blokk (felülírja az ÜVEG RÉTEG-et): négy színes, úszó-alakváltó
  folt (`.backdrop`, 4 `<i>`), áttetszőbb üveg, nagy lekerekítés, lila árnyék, lebegő fejléc kerek
  ikon-gombbal, „pop” beúszás, forgó fénykeret a kártyákon (`::after`, `--su-ang`). Ikonok: Material
  Symbols Rounded (`<span class="ms">név</span>`). A helyi oldalon az `ic()` adja; a `data-i` a régi
  Lucide-név, és ha a betűkészlet nem tölt be (nincs net), visszavált a helyi Lucide-ra. Az elrendezés nem változott.
- **Központ aloldalai** (Robot programok, Ötletek, Projektek, Beállítások; 2026. dec. 2.): `html.sg-on` (a `route()` teszi
  rá, ha nem a kezdőlap) – a kezdőlap színei, `.sg-aura` háttérfoltok, selyem-canvas áll, BREMAT logó a fejlécben.
  Az `icons()` a `<i data-lucide>` ikonokat `LMSYM` szerint Material Symbols-ra cseréli (`.ms.lc`); ami nincs benne, Lucide marad.
- **ARC-EYE edző és „Megnyitás DTPS-ben” ablak** (2026. dec. 2.): szintén világos Színes üveg (`public/arceye/index.html`
  `<style>` végén „SZÍNES ÜVEG” blokk + `.su-aura`; `helyi/web/dtps.html` `.aura` + üvegkártya). Az ARC-EYE szenzor-képernyője
  (`.ae`) és grafikonjai (`.fig`) szándékosan sötétek maradnak, mert a valódi gépen is azok.
- **Beállítások és közös megjelenés (2026. dec. 8., Alex kérése):** `public/tema.js` + `public/tema.css`, minden oldal
  (Központ, Munkanapló, Valk lap, ARC-EYE) a `<head>`-ben tölti be. A `tema.js` a `<html>`-re teszi: `data-theme`
  (light|dark), `data-betu` (normal|nagy|extra → `zoom` a body-n), `data-lap`, `.calm` (animációk ki), `.no-badge`,
  `.kompakt`. Kulcsok (csak eszközön, localStorage, olvasói nézetben is): `kozpont-tema` (vilagos|sotet|rendszer),
  `kozpont-betu`, `kozpont-mozgas`=ki, `kozpont-jelveny`=ki, `kozpont-kompakt`=1, `kozpont-kezdo` (kezdőoldal, fülenként
  egyszer ugrik oda, `sessionStorage`), `kozpont-dokk` ({sor, rejt}: dokk sorrend/elrejtés), `kozpont-widgetek`.
  **Sötét = Színes üveg sötétben** (mély indigó `#14132b`, halvány színes foltok), NEM fekete; alap a Világos (Alex: a fekete
  gyász). Új oldalnál/elemnél a sötétet is nézd meg (`?tema=sotet`); a Központé az `index.html`-ben
  (`:root:is(.hw-on,.sg-on)[data-theme="dark"]`), a többi oldalé a `tema.css`-ben. Az Alaphelyzet gomb csak a megjelenés
  kulcsait törli (belépés, név, Valk fájlok marad).
- **Egységes fejléc** (2026. dec. 8., 2. változat – Alex: „tényleg mindenhol ugyanaz a fejléc”, a régi logó „gyatra”):
  minden oldalon (Központ minden nézete, Valk lap, Munkanapló, ARC-EYE, helyi Valk fájlok) PONTOSAN ugyanaz a felső sáv:
  BREMAT logó (csak felirat, Archivo Black – 2026. dec. 9., Alex választása; a „B” ikon nem kellett) + kereső. A felirat visz a Központ kezdőlapjára; külön Központ gomb nincs (dec. 9., Alex: „semmi értelme”).
  Az oldalban csak `<header class="bh" id="bh"></header><script src="/fejlec.js"></script>` van, a tartalmat a
  `public/fejlec.js` írja be; kinézet `public/fejlec.css` (a lap `<style>`-ja után). Az oldal neve, alcíme és saját
  gombjai alatta, a `.pb` sávban (`.pb-brand`, `.bh-ico`, `.pb-t`, `.pb-act`, `.pb-row`). A Központ nézeteiben nincs `.pb`
  (ott a lap saját címe van), a Widgetek gomb a kezdőlapon az óra alatt. Kereső: a Központban `BH.wire({ index })` a
  `hwIndex`-ből (oldalak + termékek, ötletek…); máshol az oldalak listája, Enter találat nélkül → `/?q=…` (a Központ
  ott folytatja). A helyi Valk fájlokban `BH.claim()` + a saját helyi keresés (`#bhQ`, `#bhRes`). Ctrl+K mindenhol.
  Asztalon sticky, telefonon elgördül. Sötét: `html[data-theme=dark]` a fejlec.css-ben. A helyi Központ a két fájlt
  önfrissítéssel kapja. Teszt: `tests/fejlec.test.mjs`.
- **Üveg tábla** (2026. dec. 10., Alex saját mintaképe – „Lifestats” Dribbble – alapján; ez az ALAP téma):
  füstös sötét üvegtábla egy fotó előtt, bal oldalt lebegő kerek ikonsáv, belül világosabb üvegpanelek, lime gombok,
  kapszula oszlopok, hét-csík. `kozpont-tema` = `tabla` (alap) | `vilagos` (Színes üveg) | `sotet` | `rendszer`. A `tema.js`
  tablában `data-theme="dark"` + `html.tabla`, betölti a Work Sans-t, és a `kozpont-hatter` (data URL, Beállítások →
  Háttérfotó, kicsinyítve max. 1920 px JPEG, csak eszközön) lesz a `--tb-kep`; nélküle CSS „szoba” háttér. Stílus:
  `tema.css` „ÜVEG TÁBLA” blokk (közös), a Központé az `index.html` „ÜVEG TÁBLA” blokkjában.
  **Egy oldalas keret** (Alex: „ne dobjon át mindig másik oldalra”): tablában a Központ a keret – `#tbRail` (a dokk elemei,
  `dockItems()`, sorrend/elrejtés a Beállításokból; a dokk ilyenkor nincs) mindig látszik, a `#/naplo`, `#/valk`, `#/arceye`
  útvonal az oldalt iframe-ben (`#tbFrame`) a táblán belül nyitja (`EMBED`, `renderEmbed`; a belső hash vissza a címbe:
  `#/valk/uj`). Beágyazva a `tema.js` `html.beagyazva`-t tesz (fejléc, háttér rejtve), és az oldalak közti linkeket a
  felső keret hash-ére irányítja. A Központ belső linkjeit (`/naplo/…`, `/valk/…`) a `shellUrl()` írja át. Más témában
  ezek az útvonalak a valódi oldalra ugranak (régi működés). A `/_headers`: `X-Frame-Options: SAMEORIGIN` +
  `frame-ancestors 'self'` (DENY-jel a keret üres volt – dec. 10. javítás).
  **Valk fájlok** (dec. 10., Alex: „külön oldalra dob”): `#/fajlok` = a helyi `http://localhost:47801/` iframe-ben; előtte
  `no-cors` ping (`fejlec.css`), ha nem fut: üzenet + Újra. A `helyi/Kozpont.ps1` `frame-ancestors 'self' https://brematkozpont…`
  fejlécet küld (XFO helyett); beágyazva a helyi oldal `html.beagyazva` → sötét üveg, logó rejtve, a kereső marad.
  Háttér fotó nélkül: egyszerű kék (a „szoba” kék fal + barna padló Alexnek „ukrán zászló” volt).
  **Méret** (dec. 10., Alex: „tényleg nagyon nagy”): asztali gépen (>700 px) a body `zoom: var(--tbz)`; a `--tbz`-t a
  `tema.js` írja: Beállítások → Tábla mérete (`kozpont-meret`, 50–110 %, alap 80) × Betűméret (Nagy 1.12, Extra 1.24).
  Körben `--tb-gy` hely; a magasságok `100dvh / var(--tbz)`-vel számolnak. A beágyazott oldalak is kicsinyülnek
  (Chrome az iframe tartalmát is). Telefonon nincs kicsinyítés.
  **Doboz** (dec. 10., Alex: „ne keskenyebb, hanem az egész kisebb, négyzetbe lesűrítve, mint a képen”): számítógépen a
  tábla a képernyő közepén álló doboz: `--tb-h` = `min(100dvh, 100dvh/--tbz) - 2·--tb-gy` (zoom előtt) → a méret a
  magasságot is arányosan csökkenti; a `.bh` felső hézaga középre tolja. A `main#app` fix magas, BELÜL görög
  (görgetősáv nélkül, útvonalváltáskor `#app.scrollTop = 0`). Az ikonsáv a tábla bal szélére lóg (`#tbRail` left a
  `--tb-w`-ből), ezért a tábla bal belső margója 62 px, beágyazva 40 px.
  **Kézi elrendezés** (dec. 10., Alex: „teljes mértékben kedvemre … kurzorral húzni, középre illeszteni”): Beállítások →
  Elrendezés → „Tábla és sáv elrendezése” = `tbLayoutEdit()`: a `<html>`-be (nem a nagyított body-ba) tett `#tbEd` réteg,
  valódi képpontokkal. Tábla: húzás = mozgatás, 8 pötty = méretezés; sáv: húzás, alsó pötty = nagyítás (`zoom`). Illesztés
  12 px-en belül (képernyő közepe/széle 24 px, szimmetrikus szélek, tábla széle/közepe, Shift = szabadon), lime segédvonal.
  Gombok: Tábla középre, Kitölt, Sáv a tábla szélére / mellé / függőlegesen középre, Automatikus, Kész (Esc/Enter).
  Mentés: `kozpont-ablak` = `{x,y,w,h,rx,ry,rs}` a képernyő arányában → a `tema.js` `html.tb-ablak` + `--ax…--rs`; a CSS
  `fixed` helyre teszi a `.bh`-t (90 px fejléc), a `main#app`-ot és a `#tbRail`-t (`/ var(--tbz)` a zoom miatt). Ilyenkor a
  méret-csúszka („Tartalom mérete”) csak a tartalmat nagyítja. Automatikus = kulcs törlése. Telefonon nincs hatása.
  Munkanapló widget tablában: ledolgozott idő naponta (H–P) a `time_range`-ből (`tbWork`, egyszerűsített tlStats).

## Munkamódszer
- A magyarázatok magyarul szóljanak, de a menü- és beállításneveket angolul írd
  (az eszközök angol felületűek).
- **2026. november 5. óta nem megy semmi közvetlenül a `main`-re:** előbb terv, Alex jóváhagyja, a munka külön ágra és PR-ba kerül, a merge Alexé. (Korábban közvetlenül a `main`-re ment; a Netlify minden `main`-pusht azonnal kitesz.)
- **Netlify (2026. október 1. óta): külön Netlify fiók, csak ennek az oldalnak.** Az új oldal
  címe `https://bremat-stuff.netlify.app` (új fiók, saját Free kerete: 300 kredit/hó, egy éles
  deploy 15 kredit). `KM_ACCESS_CODE` ott beállítva, minden deploy contextre. A régi oldal
  (`brematkarbantartas.netlify.app`) az AndonWork-kel közös fiókban van, annak a kerete
  2026. október 1-jén elfogyott – ezt az oldalt le kell választani a repóról (**Stop builds**),
  hogy ne fogyassza az AndonWork keretét. Nyitott kérdések az átköltözéskor (2026. október 1.,
  ellenőrizd a felhasználóval): (1) a belépés az új oldalon az első próbánál „Hibás
  hozzáférési kód”-ot adott – **megoldva** (2026. október 19.: a felhasználó be van lépve, a lapok
  látszanak); (2) az új oldal **Private** volt
  (Netlify-sáv), a tablethez **Make public** kell; (3) a régi oldal **Stop builds**; (4) a #1 PR
  (`elonezet` branch, ideiglenes előnézet a régi oldalon) lezárandó merge nélkül, a branch
  törölhető. A változásokat továbbra is egy pushba gyűjtsd (minden push a `main`-re egy éles
  deploy).
- Módosítás után: `npm test`, majd DEMÓ módban (`/valk/?demo`, `/naplo/?demo`, `/?demo`) végigkattintani: új lap üresen beküldve
  (hibák jelennek meg) → kitöltés beavatkozással → újratöltés (piszkozat megmarad) → beküldés →
  jóváhagyás → áttekintés (a hét kitöltve, hűtővíz-kártya frissült) → lap törlése (eltűnik
  az archívumból). Telefon-szélességen is, és a lap alja (Továbbjelzés) a Beküldés-sáv fölé
  görgethető legyen.
- Szerveroldali változásnál a valódi functiont is érdemes helyben futtatni a
  `@netlify/blobs` `BlobsServer`-ével (a `NETLIFY_BLOBS_CONTEXT` env varral irányítva rá).

## Helyi Központ – Valk fájlok (2026. november 5.)
- Alex kérése: a Valk Welding fájljai (rajzok, STEP, PDF) egy helyen, de **titkosak, nem kerülhetnek
  fel a netre**. Ezért a fájlokat egy gépen futó kis szerver mutatja, csak `http://localhost:47801/`-on.
- `helyi/Kozpont.ps1` (PowerShell 5.1, `HttpListener`, egy példány – mutex), `helyi/Kozpont.bat`,
  `helyi/web/index.html` (a Valk fájlok oldal), `helyi/OLVASS.txt`. Csomag: `helyi/csomag.sh` →
  `helyi/dist/` (nincs a repóban): a three.js 0.160.0, occt-import-js 0.0.23 (STEP → háló, Web
  Workerben), Lucide 0.460.0 az npm-ből a `web/lib/` alá, így net nélkül is megy.
- Mappák: `%APPDATA%\BrematKozpont\beallitas.json` (`mappak`: `nev`, `ut`). Alapból
  `Asztal\Alex\manipulator` és `Asztal\Alex\Products`.
- Biztonság: Host-fejléc ellenőrzés, az API csak `X-Helyi: 1` fejléccel (idegen oldal nem tud ilyet
  küldeni CORS nélkül), a fájlok (`/f`) csak az indításonként új kulccsal (`t=`), útvonal a mappán belül
  marad, csak PDF / kép / szöveg megy „böngészőnek való” típussal, minden más nyers adat + `CSP: sandbox`.
- A Teendőim indításkor a háttérben elindítja (`-NoBrowser`), a menüjében: BREMAT Központ → Központ
  megnyitása / Valk fájlok. A BrematKozpont mappa a Teendoim mellett legyen.
- A webes Központ (`public/index.html`): `?helyi=1` → `kozpont-helyi` localStorage → „Valk fájlok”
  menüpont és sziget (link a localhostra), Beállításokban ki-be kapcsolható. A webes oldal nem kérdezi a
  helyi szervert (a böngészők a https → localhost hívást egyre inkább tiltják).
- **Valk fájlok widget (2026. dec. 10.):** a Színes üveg kezdőlapból (nov. 26.) kimaradt, csak dokk + kereső
  volt. Visszakerült widgetként (`files` a `HW_DEF`/`HW_SHELL`-ben, `loadFilesIsland`, új lapon nyílik).
  Látszik, ha `helyiOn()` ÉS `hwVis.files` (`hwOn()`); a Widgetek panelben / Beállításokban bekapcsolva a
  gép `kozpont-helyi` jelet is kap (`hwSet()`), kikapcsolva csak a widget tűnik el. Olvasói nézetben rejtve.
- **Képek átlátszón (2026. dec. 11.):** a STEP-ből készült kép eleve átlátszó, rács nélkül (`snapPng`: 1440×900-as
  render, majd `trimPng` a tényleges képpontokra vág, 6% margó, 720×450). `it.tv = 2` jelzi az új képet; a régi (szürke,
  rácsos) képek egyszer magától újra készülnek (`wantThumb`), ha nem sikerül, a régi marad (`tvTry`). „Ez legyen a kép”
  a szöget menti (`it.view`, irányvektor), a keret magától szoros. Kártyán `img.fit` = `object-fit: contain`. A `keyOut`
  (feltöltött képek, Üveg táblában) a zárt lyukakat is kiveszi (pl. küllők köze) és lágy szélt ad.
- Windows nincs a Claude-környezetben: a PowerShell részt Alex gépén kell kipróbálni. A felületet egy
  Node-os próba-szerverrel (ugyanaz az API) teszteltük Chromiumban. A csomag:
  `/mnt/project-files/kozpont/Teendoim-es-BrematKozpont.zip`.
- **2. változat (2026. november 5. délután, Alex terve):** szigetes felület, **Cella → Jig → Termék**.
  3 cella (1–2 = a robot két manipulátora, 3 = Siegmund asztal). Jig és termék: kép (magától a mappa
  legnagyobb STEP-jéből, vagy választott kép / 3D nézet), szabad Adatok (kulcs–érték, nincs előre
  megadott mező), Jegyzetek dátummal, a hozzá kötött mappa fájljai csoportosítva. Egy termék több
  jigen is lehet (`jigs` lista, hivatkozás). Felül kereső: cella, jig, termék, adat, jegyzet és fájlnév
  (a fájl a legmélyebb hozzárendelt mappa jigjéhez / termékéhez kötődik).
- Adatok: `%APPDATA%\BrematKozpont\adatok.json` (`cells`, `jigs` – `cell`, `products` – `jigs[]`;
  mindkettőben `folder` = `{ r: gyökér-id, p: relatív út }`, `img`, `thumb`, `fields[]`, `notes[]`). A böngésző a
  teljes JSON-t küldi, `X-Rev` véd az elavult felülírás ellen; napi mentés a `mentes\` alá (60 nap). Képek:
  `kepek\<id>.png`. A gyökérmappáknak állandó `id`-je van (`manipulator`, `products`), az adatok erre hivatkoznak.
- Fájlműveletek: feltöltés (`/api/upload`, ütközésnél kérdez), új mappa, átnevezés, áthelyezés (a
  hivatkozások követik), törlés **Lomtárba** (`Microsoft.VisualBasic.FileIO`).
- Teszt: a Claude-környezet Chromiumában a WebGL szoftveres (swiftshader), a shader-fordítás ott fél
  percig is fogja a lapot – valódi géppel ez nem gond. A folyamat-teszthez a WebGL-t kikapcsoltuk.
- **Adapter szint (2026. november 5., 12:40, Alex):** **Cella → Jig/ágy → Adapter → Termék**. `adapters: [{id, jig, name, folder, img, fields, notes}]`, a terméken `ads: []`. Egy adapter egy jigen, termék mindig adapteren (most nincs kivétel). A régi `p.jigs` (adapter nélkül a jigen) megmarad, a jig oldalán „Adapter nélküli termékek”; „Adapterre” átteszi. Útvonal: `#/adapter/<id>`.
- **Fájlok mappa helyett (2026. november 5., 13:25, Alex):** jig / adapter / termék a kiválasztott fájlokat köti (`files: [{r, p}]`), nem a mappát; a régi `folder` kötés megmarad, leválasztható. Feltöltés az első fájl mappájába, és magától hozzáadódik. Fejlécben „hol vagyok” sáv (szintenként szín, az aktuális kiemelve) és vissza / előre gomb.
- **Mappa feltöltés, cella kép (13:40):** „Mappa feltöltése” gomb (`webkitdirectory`) és mappák behúzása (bejárja, almappákat `/api/mkdir` `exist: true`-val hoz létre); ütközésnél egyszer kérdez. A cellának `img: {r, p}`.
- **3. cella adapter nélkül, cella kép gomb (2026. november 6., Alex):** a 3. cellában Siegmund asztal van, oda nem jön adapter: a cella `direct: true` (alapból a `c3`, a cella oldalán átkapcsolható), a jig oldalán egyből „Termékek ezen a jigen” (a termék `jigs[]`-ben). A kezdőlap cella-kártyáin kamera gomb → kép választása / feltöltése.

## Új verzió a telefonon (2026. december 21., Alex kérése)
A kezdőképernyőre tett oldal (főleg iPhone) a régi lapot a memóriában tartja; élesítés után fehér lap jött,
újra ki kellett tenni. A `public/fejlec.js` (minden oldal tölti) ezért a lap saját fájljainak (oldal, `/*.js`,
`/*.css`) ETag-jét megjegyzi, és ha ≥ 1 perc után visszatérsz az oldalra, újra megkérdezi (`cache: 'no-cache'`,
304). Változott → újratölt; ha épp egy mezőben gépelsz, csak egy „Új verzió – Frissítés” gomb jön (felül).
Látható lapon 15 percenként csak a gomb. A helyi Központban (47801) nem fut. A Cloudflare alapból
`max-age=0, must-revalidate` + ETag-et küld, a `_headers`-hez nem kellett nyúlni.

## Önfrissítés (2026. november 11., Alex kérése)
- Cél: Alexnek ne kelljen minden változásnál zipet letölteni és kicsomagolni. Egyszer még kézzel
  telepít (`Teendoim-es-BrematKozpont.zip`), utána a Teendőim magától frissül.
- A Teendőim forrása `teendoim/` (előtte csak zipben volt). Nincs benne titok: a napló kódját a
  gépen DPAPI-val titkosítva tárolja (`beallitas.json`).
- `scripts/frissites.mjs` → `public/frissites/manifest.json` (út, SHA-256, méret) és `f/<sha256>`
  (a tartalom, név = összeg; így a CDN sosem ad régit, és a Netlify nem nyúl bele, mert nem `.html`).
  Átalakítás: `.ps1` BOM-mal, `.bat` CRLF, `OLVASS.txt` BOM + CRLF. A `helyi/csomag.sh` ugyanezt
  használja, így a zipből telepített fájlok összege egyezik a manifesttel. A `tests/frissites.test.mjs`
  elbukik, ha a `public/frissites/` elavult. A three.js / occt könyvtárak nincsenek benne (csak a zipben).
- A Teendőim (`UpdPump`, a másodperces `Tick`-ből, `HttpClient` aszinkron): induláskor +20 mp, utána
  3 óránként letölti a manifestet, összeveti a helyi fájlok SHA-256-jával, a változottakat letölti és
  ellenőrzi. Csere csak akkor, ha a panel csukva van (vagy 1 perce tétlen), nincs nyitott ablak,
  húzás, szerkesztés, napló-küldés. Menü → Frissítés: „Frissítés keresése most” + utolsó frissítés.
- Csere: mentés `%APPDATA%\Teendoim\frissites\regi\`, állapot `frissites\allapot.json`
  (`phase`: proba / kesz / visszaallitva, `bad` = kihagyandó változat). `Kozpont.ps1` változásánál a
  helyi szervert `/api/stop`-pal leállítja, majd újraindítja, és 60 mp-ig nézi, válaszol-e a
  `localhost:47801`; ha nem, visszaállítja a BrematKozpont fájlokat. Ha a `Teendoim.ps1` változott:
  az ablak bezárul (a futó órák nem állnak meg: `lastSeen` friss, az új példány folytatja), a régi
  folyamat elindítja az újat `-Frissult`-tal (megvárja a mutexet), és 60 mp-ig várja, hogy az új
  `teendoim: ok`-ot írjon; ha nem, visszaállít, és a régit indítja.
- A `web/index.html` változása nem kell újraindítás (a szerver minden kérésnél lemezről olvas).
- Biztonság: HTTPS, csak a bremat-stuff oldalról, csak a manifestben felsorolt utakra
  (`Teendoim/…`, `BrematKozpont/…`, `..` tilos). Aki a main-re pushol, az kódot futtat Alex gépén –
  ezért a main-re továbbra is csak Alex szavára megy bármi.

## Teendőim: idő módosítása, gyorsítás (2026. november 13., Alex kérése)
- **Idő ± (`AdjustTime`, `AskTime`):** a lenyitott sorban „Idő:” gombok, jobb klikkre közös menü
  (`$script:timeMenu`, egy példány, a `ContextMenuOpening` adja a teendő id-ját). Az `Elapsed`-et
  állítja: ha fut az óra és a levonás több, mint az eddigi idő, a `startedAt` tolódik. A `todayMs` is
  változik (szünetnél nem); a napi idősáv (`ido.json`, napló) nem. Kész teendőn és tevékenység-gombon nincs.
- **Akadozás okai és javítás:** (1) futó óránál 5 végtelen animáció ment 60 kép/mp-vel egy átlátszó
  (`AllowsTransparency`) ablakon – a ragyogás `BlurRadius`-a is animált volt, ami minden képkockánál
  újraszámolt árnyékot jelent. Most: a ragyogás áll, a többi 20–30 kép/mp (`Forever … $fps`),
  az árnyékok `RenderingBias=Performance`. (2) Minden kattintás 2–3 `ConvertTo-Json` fájlírást
  csinált a felület szálán. Most: `SaveData` / `SegSave` / `SaveSet` csak megjelöl, a `FlushNow`
  ~0,3 mp múlva ír (kilépéskor, újraindításkor azonnal). (3) Ecsetek és ikon-alakzatok fagyasztva,
  gyorsítótárból (`Brush`, `Icon`); animált ecsethez `NewBrush`.
- PowerShell csapda itt is: függvényen belül se legyen `$c` nevű változó (a `$C` paletta!).

## Megállt az időmérés (2026. november 16., Alex kérése)
- Eddig az automatikus megállítás (2 perc tétlenség) utáni távollét „Szünet”-ként került az idősávba.
  Alex: ez többnyire nem szünet, hanem otthagyta a gépet, és elfelejtette megállítani az órát.
- A műszak szünetei: **8:00–8:15, 10:15–10:30, 12:00–12:30**, műszak vége 15:00 (`$script:breakWins`
  a Teendőimben). A távollétből ami ezekbe esik, `break` „Szünet”; a többi új fajta: `idle`
  „Megállt az időmérés” (`AwaySegs`, `AddAway`). A Szünet gombbal indított idő mindig `break`.
- Egyszeri átírás (`idleMig` a beállításokban): az `ido.json` régi, item nélküli `break` szakaszai a
  fenti szabály szerint; a megváltozott napokat a Teendőim újraküldi a naplóba (21 nap).
- Szerver: `TIME_KINDS` + `idle`. Napló oldal: az `idle` se munka, se szünet; a fejlécben „megállt: X”,
  a sávon narancs csíkos, a listában „megállt az időmérés (nem voltál a gépnél)”.

## Automatikus napló (2026. december 2., Alex kérése)
- Gond: csak a futó óra számított munkának (kedd: 2 ó 51 p, valójában 06:07–16:48), és macerás minden előtt
  órát indítani. Alex elvetette a „jelenlét = munka” számolást; azt kérte, figyelje, mit csinál.
- Teendőim (`AutoPump`, 5 mp-enként, ha a `set.auto` be van kapcsolva – alapból igen, menü: Munkanapló →
  „Automatikus napló”): ha **nem fut óra**, az elöl lévő ablakból `auto` szakasz lesz (`AutoLabel`): DTPS →
  „Robot programozás · program”, Excel/Word/PowerPoint/PDF → fájlnév, Outlook, Teams, Fájlkezelő → mappa,
  böngésző → oldal címe (e-mail címek kivágva), más program → a leírása. Váltás csak 1 perc után (`cand`),
  az utolsó szakasz 5 percen belül folytatódik. Vége = utolsó egér/billentyű; 30 mp-enként ment (`AutoMark`).
- Gép nélkül (≥ 2 perc, ugyanazon a napon; 2026-12-10 előtt 5 perc, addig a lyuk az előző ablaké lett):
  `away` „Gép nélkül” (munka), szünetidőben `break`; 5 percnél hosszabb munkaidős lyuknál visszatéréskor
  a kártyán „Hol voltál?” gombok (`ShowWhere`): Robotnál · utolsó DTPS program / Műhely / Megbeszélés / Szünet /
  Nem dolgoztam (`idle`). A megállt-óra kártyán (`ShowAway`) is ott vannak (választás = az óra megy tovább), és
  automatikus naplóval a „Folytatás” / „Maradjon megállítva” is „Gép nélkül”-t ír `idle` helyett.
- Egér-remegés szűrő (2026-12-10, Alex: műhelyben volt, mégis „böngésző” lett): a `TeendoimIdle::IdleMs()`
  (minden tétlenség-figyelés ezt használja) a `GetLastInputInfo` mellé a kurzor helyét is nézi. Valódi mozdulat:
  ≥ 20 px elmozdulás az előző valódi mozdulat helyétől, vagy bevitel mozdulatlan egérrel (billentyű/kattintás/
  görgő; 1 perc+ csend után ehhez két külön ellenőrzés kell 15 mp-en belül). A pár pixeles remegés nem számít.
  2 perc+ csend utáni visszatérés: `hiba.txt` „Gépnél: …” sor (mozdulat fajtája, kiszűrt remegések száma,
  elöl lévő program) – ebből látszik, ha valami más „ébreszti” a gépet.
- Robot teszt óra nélkül: „Robot teszt · program” (`away`) a teszt kezdetétől.
- A „ma” összegbe az `auto` és `away` is beleszámít.
- Kijelzés (2026-12-02, 2. kör, Alex: „nem írja, mit csinálok”): a nap csíkja alatt „Magától mérem: … · idő”
  (`AutoShow`), összecsukva a fülön a program neve; menü → Munkanapló alatt állapotsor (`AutoInfo`, hibát is mutat).
- Két monitor: mindig az **előtérben lévő** ablak számít (amibe utoljára kattintott / gépelt), nem ami látszik.
- Szerver: `TIME_KINDS` + `auto`, `away`; `MAX_SEGMENTS` 800. Napló: mindkettő munka; az `auto` halványabb,
  az `away` vonalkázott; az összesítés az `auto`-t programonként csoportosítja (`tlGroup`); fejlécben „ebből
  magától / gép nélkül”. Demó: a múlt heti kedd.

## Műszak vége mára, munkaidő 6–15 (2026. december 2., Alex kérése)
- Munkaidő **6:00–15:00**, ami 15 után munka, az **túlóra**. Teendőim: a nap csíkja 6-tól, `TodayOver`, a csík alatt
  „túlóra: X”. Napló: a sáv 6-tól, szaggatott vonal 15:00-nál, fejlécben „túlóra” (`SHIFT_END`, `tlStats().over`).
  Központ: `SHIFT.from` = 360.
- „⏹ Műszak vége mára” gomb a tevékenység-gombok sorában (és a menüben): leállítja az órákat, és aznap semmit nem
  figyel (`DayOff`: `AutoPump`, tétlenség/`AutoPause`, `DtpsTimePump`, elfelejtett-teszt kérdés). `set.endDay` = mai
  nap; másnap magától újra figyel, aznap a gombbal visszavonható. Kézzel indított óra ilyenkor is megy.

- 2026-12-03, 2. kör (Alex): túlóra csak **≥ 10 perc** esetén, akkor egészben (15:08 → 0, 15:50 → 50 p, 16:00 → 1 ó);
  a napló és a statisztika csak **2026. december 1-től** számol túlórát (`OT_FROM`, `otRule` a `/naplo-stat.js`-ben; Teendőim
  `TodayOver` ugyanígy, 10 perc). A gomb ideje `set.endAt` → `time_day_set` `day.shift_end` (szerver: nem kötelező, a napra kell
  esnie; visszavonáskor eltűnik). A napló (`tlStats(..., cut)`) a gomb utáni időt nem számolja munkának / túlórának; az idősávon
  piros függőleges vonal, a menetrendben halvány „műszak vége után – nem számít”.
- 2026-12-04 (Alex): „▶ Műszak kezdés” gomb (chip a Műszak vége előtt + menü). Nem kötelező: ha nincs megnyomva, minden
  mért idő számít, mint eddig. Megnyomva `set.startDay`/`set.startAt` → `day.shift_start`; a napló (`tlStats(..., cut, from)`)
  az előtte mért időt nem számolja; idősávon zöld vonal, menetrendben „műszak kezdés előtt – nem számít”. Újra kattintva
  visszavonható; másnap magától törlődik. A figyelés (automatikus napló) a gomb nélkül is megy.

## Szakaszok egy teendőn belül (2026. november 25., Alex kérése)
- Cél: egy teendőn (pl. „Robot hegesztés”) belül szakaszok saját idővel (Előkészület 5 p, Hegesztés 1 ó …),
  és a lezárt szakasz bekerül a Munkanaplóba.
- Adat a `teendok.json`-ban: `stages[]` (`id`, `name`, `spent`, `done`, `doneAt`), `stage` (a futó szakasz id-ja),
  `stageFrom` (ettől gyűjt). A szakasz ideje = `spent` + (most − max(`startedAt`, `stageFrom`)), ha a teendő fut és
  ez a kiválasztott. Megállításkor (`StopRun`) és váltáskor `StageAccrue` könyvel. A teendő összes ideje külön marad.
- Felület (`StageBar`, `StageChip`): a lenyitott sorban („Szakaszok:”) és a narancs kártyán. Kattintás = ezen dolgozom
  (ha nem fut a teendő, elindul), pipa = lezárás, pipa újra = visszavétel, jobb klikk = szakasz ideje / törlés.
  „+ Szakasz…” új nevet kér. A neveket feladatnévenként megjegyzi (`%APPDATA%\Teendoim\szakaszok.json`), a következő
  azonos nevű teendőnél halvány „+ név” gombként jönnek (egy kattintás = létrehoz és indít).
- Napló: lezáráskor `create` a meglévő sorral (`naplo.json`, offline is), szöveg „Teendő · Szakasz – kész (1 ó 2 p)”,
  `hours` = a szakasz ideje (0,01 óra pontosság). A sor kulcsa `teendőid|szakaszid` – visszavételkor törlődik.
  A teendő „Kész:” bejegyzése „Szakaszok: …” bontást kap (óra mező nélkül, hogy ne számolódjon kétszer).
- Idősáv és Központ: a futó szakasz alatt a szegmens / `doing[].text` neve „Teendő · Szakasz”. Szerver nem változott.
- 2026-11-25, 2. kör: a szakaszok **egymás alatt**, soronként (▶ név … idő ✓), alattuk a „+ név” / „+ Szakasz…” gombok.
- Szaggatás: futó óránál nincs több végtelen animáció (csillogó sáv, pulzáló pont, gyűrű) és ragyogás-effekt a narancs
  kártyán. Az átlátszó ablakot (`AllowsTransparency` + ablakárnyék) a Windows minden képkockánál egészben újra
  összerakja, ezek folyamatosan 20–30 kép/mp-vel pörgették. Most futás közben csak a másodpercenkénti óraszám változik.
- 2026-11-25, 3. kör: **a nap csíkja** a fejléc alatt (`DayPaint`): 7:00–15:00 (kitágul, ha korábban/tovább),
  halvány = eltelt, színes = a mai idősáv szakaszai, vonal = most, középen „eltelt X% · még Y”. 30 mp-enként frissül, ha nyitva.
  **Lenyitás**: nem épít újra mindent (csak új napon), nincs elmosás-effekt és soronkénti beúszás – rövid nyílás.

## Robot programok (2026. november 20.; 3. változat: november 26., Alex kérése)
- Előzmény: az 1. (verziók/körök/statisztika) és a 2. változat (részek + állapot + óra + jegyzet) Alexnek
  átláthatatlan volt. A valódi gond: több terméket tesztel, részenként külön DTPS program, verziók
  Alap → V1 → V2…, és 2 hónap után nem tudja, hol tartott, melyik a legfrissebb, melyik rész jó.
- **3. változat:** a termékek / részek / verziók **maguktól jönnek a DTPS mappából**. A Teendőim
  (`DtpsPump`, a `Tick`-ből) induláskor (+30 mp) és percenként (2026. nov. 27. óta, előtte 5 perc) beolvassa:
  `C:\robotinstallation\<installáció>\Alex\<termékmappa>\Teaching\R001_….rp4\program.rp4`
  (más mappa: `%APPDATA%\Teendoim\beallitas.json` → `dtpsDir`), és ha változott (vagy 1 órája nem
  küldött) `pt_sync`-kel elküldi a **neveket és dátumokat** (fájl nem megy fel – Alex engedte). Kód: a
  Munkanaplóé (a szerver a `NAPLO_ACCESS_CODE`-ot is elfogadja, csak ehhez). Menü: BREMAT Központ →
  Robot programok / DTPS mappa beolvasása most / állapot.
- **Installáció (2026. dec. 18.):** új installáció jött (`24-6521_261217_v_MKU_Bremat Holland_C`), a régi
  (`…_260710_v1_…`) is ott maradt, a Teendőim a régit olvasta → az új termék (Mixer) nem jelent meg.
  Azóta: ha a `dtpsDir` nincs megadva (vagy nincs meg), a `C:\robotinstallation` alatti **legújabb**
  installáció `\Alex` mappája (névben lévő dátum `ééhhnn`, egyezésnél módosítás ideje), percenként újranézve
  (`DtpsFind`/`DtpsDir`). A helyi Központ „Megnyitás DTPS-ben” ugyanígy (`DtpsGroup`, `helyi/Kozpont.ps1`).
  A menü állapotsora mutatja, melyik installációt olvassa. A termékek mappanév szerint egyeznek → az adatok megmaradnak.
- Névszabály (Alex): `R001_` + [verzió `V7_`, `V2_UJ_`, `V7-UJ_`; nincs = Alap; UJ = újraírt] + cikkszám
  (`2950_7510`) + `_RÉSZ NEVE` + `.rp4`. Termékmappa: „cikkszám - név”. A cikkszám nélküli program
  (pl. `R001_KIVETELES TOMPA.rp4`) is rész lesz. Rész kulcsa: nagybetű, `-`/szóköz → `_`.
  Legfrissebb: verziószám, aztán UJ, aztán dátum. `parseFolder`, `parseProgram` a `public/programteszt.js`-ben.
- Állapot részenként: **Tesztre vár** (új rész, vagy új verzió jelent meg a mappában) → **Javítani kell**
  („Mi a teendő?”: soronként egy pont, a verzió jelölésével) → **Kész** („Teszteltem –
  minden tökéletes”: a pontok kipipálva). Pontok pipálhatók; „Újra tesztelni” (Kész → Tesztre vár).
  A nyitott pontok új verziónál is megmaradnak („ezeket ellenőrizd a tesztnél”).
- Felület: `#/teszt` (termékek, színes sáv részenként), `#/teszt/<id>` (tábla: Rész | Legfrissebb |
  Állapot | Mi a teendő, sorrend Tesztre vár → Javítani kell → Kész; telefonon kártyasorok). Sorra
  koppintva jobbról oldalpanel: legfrissebb program, **Megnyitás DTPS-ben**, pontok, 2 gomb, korábbi
  verziók (mindegyik megnyitható), tesztek. Kezdőlap: „Robot programok” sziget.
- **Megnyitás DTPS-ben:** a gomb új lapon a `http://localhost:47801/dtps.html#t=<termékmappa>&p=<programmappa>`
  oldalt nyitja (a helyi Központ adja), az `/api/dtps`-sel (X-Helyi) indítja ugyanazt, amit a PC Tool
  „Open” gombja (Task Manager, 2026. nov. 26.):
  `DTPS3.exe "<installáció>" "<csoport>" "<termékmappa>" "<robot>" "<program>.rp4" /LANG:NLD "/C"`,
  majd a lap bezárul. Csak a DTPS mappán belüli, létező programot nyit meg, 3 mp-enként legfeljebb egyet.
  Beállítás (nem kötelező): `%APPDATA%\BrematKozpont\beallitas.json` → `dtps: { ut, exe, lang }`.
  (Navigáció, nem fetch: a https → localhost hívást a böngészők tiltják, a lapnyitást nem.)
- Tárolás: `kozpont` Blobs, `pt/<uuid>` (egy termék), `ptm` (utolsó szinkron). Műveletek: `pt_list`
  (`{ products, synced_at }`, az eltűnt mappák nélkül), `pt_sync`, `pt_op` (`id`, `op`; nincs rev-ellenőrzés,
  mert a szinkron is írja). Ami eltűnik a mappából, rejtett lesz (`gone`), az adata megmarad.
- Windows nincs a Claude-környezetben: a PowerShell részt (Teendőim, Kozpont.ps1) Alex gépén kell kipróbálni.
- **2026-11-26 délelőtt, Alex kérései:** (1) 4. állapot: **Kis finomítás** (`tweak`, narancs), az oldalpanelen
  az állapot kézzel is választható (4 gomb). (2) **Infó verziónként** (`notes[]`: `text`, `v`, `dir`, `at`): a
  legfrissebb verzióhoz írt infó annál a verziónál marad; ha átírja V1-re, az Alap infói a „Korábbi verziók”
  alatt látszanak (`notesByVersion`). (3) **Összesítő infó** a részhez (`info`, verziótól független), a panel tetején,
  mindig. Műveletek: `note_add`, `note_delete`, `info_set`, `status` (tweak is).
- **2026-11-26 délután:** **saját állapot** – Alex bármit beírhat (max. 40 betű) és színt választ hozzá
  (`status: 'custom'`, `custom: { t, c }`, a szín a `COLORS` kulcsa, nem színkód). Művelet: `status_custom`.
  Sorrendben a Javítani kell és a Kis finomítás közé kerül; az összesítő (`summary().customs`) szövegenként számolja.
  A panelen „+ Saját állapot” gomb, alatta a korábban használtak (`usedCustoms`) egy kattintással. Új verzió → Tesztre vár.
- **Jelölés** a részen (az állapottól független, `mark`: `strike` | `test` | `temp` | null; művelet `mark`):
  Kihúzva (áthúzva, halvány, a tábla aljára kerül, a számolásba nem számít – `countedParts`, `summary().struck`),
  Csak teszt (szaggatott lila keret), Ideiglenes (pontozott narancs keret). Új verziónál megmarad.
- A pontok mellett kuka gomb (`point_delete`, megerősítéssel): a véletlenül felvett pont törölhető.
- **Automatizálva** részállapot (`status: 'auto'`, türkiz): a „kész” után, a sorrend végén. `summary().done` = ok + auto.
- **Termékállapot** (`p.pstate`, művelet `pstate`, `PSTATES` / `pstateOf`, alap `idle`): Tesztelés alatt (lila, erős
  kiemelés, lista elején) → Áll (semmi extra) → Automatizált (türkiz csík, halványabb) → Munkán kívül (szürke, halvány,
  lista végén). A termék oldalán gombsor; a szinkron megtartja.
- Netlify keret (nov. 26.): éles deploy szünetel → Alex az előnézetet használja; ideiglenes szinkron:
  `DTPS-szinkron.bat` (projekt fájlok, `robot-programok/`), az előnézet `/api/kozpont`-jára küld. A Blobs tároló közös.

### Rész panel (B változat) és termék-infó (2026. november 27., Alex kérése)
- A rész jobb oldali panelje **lenyíló sorokból** áll (Alex a B makettet választotta): felül a
  legfrissebb program (DTPS + Teszt gomb), alatta sorok: Mi a teendő / Állapot / Idő / Infó /
  Előzmény, jobbra az értékük. A nyitott sorok (`openAcc`, alapból a teendő) részről részre
  megmaradnak. Alul ragadós sáv: futó óra leállítása, Minden tökéletes, Mi a teendő?.
- **Termék-infó („mi újság vele”)**: `pnote {text}` op (`p.note = {text, at}`, a régiek
  `p.note_hist`-be, max 30). Üres szöveg = törlés. A listán és a termék oldalán is írható.
  A listán a sor linkje egy `.rp-hit` réteg, hogy a gombok kattinthatók maradjanak.

### Tesztidő (2026. december 1., Alex kérése – felülírja az oldal Teszt / Javítás kint óráit)
- Fajták: **prog** = programozás nulláról (DTPS-ben az Alap / UJ program), **fix** = javítás (V2, V3…),
  **rob** = kint a robotnál. A régi `kint` / `test` bejegyzések rob-nak számítanak.
- **Teszt = 1 darab termék végighegesztve**, termékenként számozva (Teszt 1, 2…): `p.runs[]`
  (`run_start` / `run_end` / `run_delete`). A teszt ideje = DTPS közben (javítás teszt közben) + előmunka + kint.
- `run_end` szövege soronként pont: „RÉSZ: szöveg” a megnevezett részhez, a többi az alapértelmezetthez
  (a web választója, vagy a Teendőim utolsó DTPS-programja). Üres = minden tökéletes (`ok`).
- Teendőim: a „Mivel foglalkozom” alatt sáv: „Teszt indul” (az utolsó DTPS-termékre, jobb klikk: másik),
  futás közben „Teszt N vége” → ablak (pontok + előmunka). `pt_test` (szinkronkóddal is), sor: `dtps-teszt.json`.
  15 percnél hosszabb távollét után, ha előtte DTPS volt, visszakérdez és visszamenőleg indít.
  Teszt közben az automatikus szünet nem állítja meg a teendőket.
- Oldal: a termék alján „Idő és tesztek” (idősáv, 4 szám, tesztek tábla, Teszt indul / vége űrlap);
  a panelen csak a rész DTPS-ideje és a kézi javítás. Statisztika: nulláról / javítás / kint.

### Időmérés és statisztika (2026. november 27., Alex kérése)
Cél: lássa, mennyi idő ment el egy részre / termékre (főleg a programozásra), és a főnöknek összkép.
Három fajta (`TKINDS`): **prog** = programozás az irodában (a Teendőim méri), **kint** = javítás a robotnál
(pendant), **test** = teszt a robotnál. „Programozás összesen” = iroda + kint (Alex kérése: lássa a teljeset).
- **Iroda (magától):** a Teendőim 5 mp-enként nézi az előtérben lévő ablakot (`TeendoimFg`). Ha a DTPS
  (`DTPS*` folyamat) és 2 percen belül nyúlt a géphez, az ablak címéből a programot a DTPS mappa
  programneveivel egyezteti (leghosszabb egyezés; R001_ és .rp4 nélkül is), és az utolsó mozdulatig méri.
  3 perc szünet vagy másik program = új munkamenet (`cid`). Percenként `pt_time` (Munkanapló kód is jó);
  amit nem fogadott el a szerver, megőrzi: `%APPDATA%\Teendoim\dtps-ido.json` (14 napig). Menü → BREMAT
  Központ: „Programozás mérése: …” sor. Windows nélkül itt nem tesztelhető – Alex gépén kell kipróbálni.
- **Szerver:** `pt_time` → havi blob `ptt/<YYYY-MM>` ({ cid: { folder, program, from, ms } }, `mergePcTime`:
  ugyanaz a cid → a hosszabb marad). Egyetlen író, így nem ütközik a termék-dokumentummal. A `pt_list`
  az utolsó 13 hónapot `pctime` listában adja; a böngésző köti a részhez (`pcEntries`: mappa + programnév).
- **Kint / teszt (óra a panelen):** `time_start` / `time_stop` (a termékben, `p.time`, futó: `ms: null`);
  egyszerre egy óra (a másik terméké előbb leáll), 10 mp alatti = véletlen, törlődik. A teszt-órát a
  „Minden tökéletes” / „Mi a teendő?” leállítja. 30 perc után a sáv rákérdez (Még megy / leállítás egy
  korábbi időpontra: `time_stop { at }`). Egy óra legfeljebb 10 órát számít.
- **Kézi javítás:** `time_fix { kind, min (±), day? }`, `time_delete` (a Teendőim mérése nem törölhető, csak
  levonással javítható).
- **Statisztika** (`#/teszt/stat`): Hét / Hónap / Év, lapozható; KPI, halmozott oszlop (iroda / kint / teszt,
  színek validálva: #0a9bb0 / #e8631c / #5b3fd6), termék tábla, „Összkép a főnöknek” (másolás, nyomtatás).
- Amíg az éles deploy szünetel (Netlify keret), a Teendőim új kódja nem jut le Alex gépére: az irodai mérés
  a keret visszajöttével indul. A panel órái és a statisztika az előnézeten már mennek.

### Teszt szakaszai (2026. december 1., Alex kérése)
- Egy teszten belül: **Felrakás · Előkészítés (köszörülés) · Robot megy · Javítás (pendanton) · Levétel** (`PHASES` a `programteszt.js`-ben, a Teendőim `$RT_PH` ugyanez). A DTPS-ben töltött idő a teszt alatt magától „Javítás (DTPS)”, akármelyik szakasz megy.
- `run_phase {rid, k, at}` → `run.phases[{k, at}]` (időrendbe szúrja, a késve jöttet a helyére; vége után jött → eldobja). `run_start` `k`-val is indulhat.
- Ha kint nem nyomott semmit: a Teszt vége becslést kér (`run_end.est {up, prep, pend, down}` perc), a maradék „Robot megy”. Régi tesztek: `prep` = előmunka.
- `runStats` → `ph {up, prep, rob, pend, down, dtps}`, `segs` (a sávhoz), `mode` ('phases' | 'est' | 'none'). Összesítésben a pendant-javítás a javításhoz, a többi a kinti időhöz.
- **Gyorsaság** (Alex: „ne laggoljon”): a gomb lenyomásra (pointerdown / PreviewMouseLeftButtonDown) helyben átvált (`applyOp` a böngészőben, ~10 ms), a küldés a háttérben, sorban (`ptQ`, hálózati hibánál 5 mp múlva újra). A Teendőimben a sor a `dtps-teszt.json`-ban.
- A gép általában Alexszel van kint (Teendőim sáv), ha nincs: telefonon a termék oldala, ott indítani is lehet. `pt_test op:'state'` → a futó tesztek; a Teendőim percenként (teszt nélkül 2 percenként, 10 perc tétlenség után nem) lekéri: a telefonon indított tesztet átveszi, a telefonon váltott szakaszt mutatja, a telefonon lezártat lezárja.
- Makett: https://claude.ai/artifact/QA7kTysLxUxLN346jTtpdT
- **Részenként** (Alex, dec. 1.: a 3100.611-610 R mappában a 0611 L és a 0610 R külön darab): `run.part` (rész id vagy null = egész termék), számozás részenként (`runName` → „3100_0611 L · Teszt 1”). Teszt indul: ha több tesztelhető rész van (`testParts`, kihúzott nélkül), rákérdez; a Teendőim a DTPS-programból (`pt_test start program`). Futó tesztnél `run_part` átállít. A Teszt vége hibái alapból a teszt részéhez.
- **Szünet, idő javítása, jegyzet, élő DTPS** (Alex, dec. 1.):
  - `pause` szakasz („Szünet”, nem számít): `runStats` kivágja, a `dur` nélküle; a táblában „szünet N p”.
  - `run_edit {run, from?, to?, phases?}`: ceruza a táblában → kezdés / vége / szakaszváltások javítása (vége > kezdés, max. 12 óra).
  - Jegyzet teszt közben: `run.draft` (`run_draft` az oldalról 1 mp-es mentéssel, `pt_test note` → `run_note` a Teendőimből, hozzáfűz). A Teszt vége ablakban előre beírva; `run_end` törli.
  - „Most” doboz: a DTPS akkor nyer, ha a Teendőim DTPS-munkamenete az utolsó gombnyomás után kezdődött és 150 mp-en belül frissült; különben a megnyomott szakasz. A szakasz-gombokon az eddigi perc.
  - Az oldal 20 mp-enként frissül, ha teszt megy (nem, ha gépelsz / szerkesztesz / a Teszt vége nyitva). A Teendőim teszt közben 20 mp-enként küldi a DTPS-időt (különben 60).
  - Teendőim sáv: Szünet gomb, perc a gombokon, „most: … m:ss”, „＋ Jegyzet” gomb (`r.pl` helyi szakaszlista, `r.draft`; a Központ állapotából frissül).
  - Teszt tábla: ≤820 px-en kártyás (3 oszlop), nincs vízszintes görgetés.
- **Megállít / Folytat** (Alex, dec. 1. 11:03): a teszt órája mellett gomb (oldal + Teendőim). Megállít = `pause` szakasz, Folytat = `go` (a szünet előtti szakasz megy tovább; ha nem volt, csak „megy”). `phaseList` oldja fel a `go`-t, `runClock` = idő szünet nélkül (szünetben áll). Ha csak Megállít / Folytat volt, a végén kell a becslés (`run_end est`).

### Termékcsoport – egy DTPS mappa, több termék (2026. december 11., Alex kérése)
- Pl. „3100.611-610 R - Konténer cső GI-1”: benne a 3100.0611 (jobbos) és a 3100.0610 (balos) külön termék, a Tarcsa közös.
  A DTPS-ben Alex NEM csinál termékenként új mappát.
- `groupOf(p)` (`public/programteszt.js`): a programnévben a mappa cikkszámának első része utáni szám dönt
  (`3100_0611 R` → 3100.0611, `3100_0610-11 Tarcsa` → mindkettő = közös, szám nélkül = közös). Legalább 2 szám kell.
- Alex szerkeszti (Robot programok → termék oldal → „N termék ebben a mappában – szerkesztés”): termékek (cikkszám, jelző,
  szín), a közös jelzője, részenként a besorolás (`group_set` op: `p.subs`, `p.common_tag`, `part.sub`). `subs: []` = nincs csoport,
  `subs: null` = vissza a névből. Szám nélküli mappánál (pl. eleje / hátulja) kézzel adja hozzá.
- Robot napló Darab tábla: a GI sorhoz termék választható (`rbs.gi[n].sub`, különben a program neve dönt); termékenként
  a „zárja” GI-k összege, a csoport sorában az össz. A Tarcsa most fut utoljára (közös), ezért az ADD a jobbos és a balos
  program végére kerül – ha a sorrend változik, a ceruzával átállítható.

## Gyártás kísérő (2026. december 3., Alex kérése)
- Cél: a tesztelt, **automatizált** termékek gyártásának követése (Robot működési napló 1. lépés). Pl. a lakatos
  összerakott 10 konténer csövet (3100.0610: 5 jobb, 5 bal) → Alex felveszi → kint a robotnál szakaszokban dolgozik
  → MEO átnézi → jó: lezárva, nem jó: újra javítás → MEO → lezárva. A végén összesítő, és globál statisztika.
- Fő elv (Alex félelme: macerás óra start/stop, ha behívják az irodába): **nincs óra, csak állapot.** A szakasz addig
  megy, amíg át nem vált. Az idő = a szakaszok ideje MÍNUSZ: a gépnél töltött idő (Teendőim jel, ≥ 3 perc egyben =
  iroda), a műszak szünetei (8:00–8:15, 10:15–10:30, 12:00–12:30, `BREAKS`), a „MEO-nál” és az „Áll” szakasz.
  Gyártáskor a laptop az irodában marad (Alex) → gépnél = iroda, gép nélkül = robot.
- Közös logika: `public/gyartas.js` (`GY_PHASES` ele/heg/uto/jav/meo/off, `gyNew`, `gyOp`, `gyStats`, `mergeOffice`,
  `breakWins`, `gyByProduct`) – a böngésző, a demó és a szerver is ezt tölti. Műveletek (`gyOp`): `phase {k, at?, info?}`,
  `meo {ok, text}` (nem jó → `off` „javításra vár”; jó → `done_at`), `reopen`, `ev_move {i, at}`, `ev_delete {i}`,
  `info`, `items`, `away {k, from, to}` (Teendőim; csak ha közben nem váltott; `off` = „mást csináltam”, utána az előző megy).
- Szerver (`/api/kozpont`): `gy_list` ({items, office}), `gy_add {pid, items, info}`, `gy_op {id, op}`, `gy_delete` (másolat
  `dg/<id>`), `gy_pc {op: ping | away}` (a Munkanapló kódjával is). Tárolás: `gy/<uuid>`, a gépnél-jelek külön `gyo/<uuid>`
  (egyetlen író). A ping csak a futó (nem lezárt, elindult) gyártásokhoz ír.
- Felület: `#/gyartas` (Új gyártás: termék az Automatizált csoportból, darab részenként; oszlopok Vár / Folyamatban /
  MEO-nál / Lezárva), `#/gyartas/<id>` (4 nagy szakasz-gomb, infó, Átadom MEO-nak / Áll, MEO jó / nem jó; összesítő,
  idősáv, szakasz-tábla ceruzával és törléssel), `#/gyartas/most` (QR a robotnál → a futó gyártás), `#/gyartas/stat`
  (Hónap / Év: darab, robotnál, átlag/db, javítás %, MEO elsőre jó %, termékenként). A gomb helyben azonnal vált
  (`gyOp` a böngészőben), a küldés a háttérben. Menü + dokk + kereső: „Gyártás”.
- Kezdőlap widget „Gyártás” (`loadGyIsland`, Widgetek alatt ki-be kapcsolható): mi megy most (szakasz, mióta, eddig),
  Vár / Folyamatban / MEO-nál, e havi lezárt + darab; jelvény = MEO-nál lévők. (Alex, dec. 3.: „nem látom a főoldalon”.)
- Teendőim (`GyPump`, a `Tick`-ből): percenként `gy_pc ping`, ha 2 percen belül nyúlt a géphez (nem `DayOff`). A „Hol
  voltál?” kártyán (`ShowWhere`, ≥ 5 p gép nélkül) futó gyártásnál elöl „Gyártás · Előkészület / Hegesztés / Utómunka /
  Javítás”; a választás `gy_pc away`, más gomb = `off`. Windows nélkül itt nem tesztelhető.
- Később (Alex, 2026. dec. 3. terv): robot vs. kézi, megtérülés, heti pendant ACCUM fotó, összkép a főnöknek.
- **Termékenként / részenként** (Alex, 2026. dec. 18.): az Új gyártásnál két gomb. *Termékenként* (alap, ha a termék
  nem csoport): EGY szám (pl. 5 Mixer) → minden program ennyit kap (`mode: 'termek'`, `n`), a darab = `n`, nem az összeg.
  *Részenként* (csoportnál alap, pl. 0610/0611): programonként, „Mindre” mező mindet egyszerre átírja. `MAX.items` 200.
- **Darabonként** (dec. 18.): a futó gyártásnál minden darab külön állapotban (Vár / Előkészület / Hegesztés / Utómunka /
  Javítás / Kész): darab(ok) kijelöl → állapot gomb. `gyOp` `pc {i: [sorszám], k}` → `g.pc[i] = {k, at}`, napló `g.pcl`.
  Munka-állapotba léptetés a gyártás szakaszát is átváltja (MEO-nál nem). A gyártás összideje és idő/db változatlan;
  plusz `gyPcStats`: darabonként átlag / leggyorsabb / leglassabb szakaszonként + átfutás, a szünetek nélkül.
- **Futó gyártás 2. változat – darab-lista** (Alex, 2026. dec. 21.: „nem user friendly, nem tudom, mit nyomjak”;
  makett: https://claude.ai/artifact/VgTa73iZMZusg6H4xwRd7d, Alex az „A”-t választotta). A 4 szakasz-gomb, az „Áll” és
  a külön Darabok rács KI. Minden darab egy sor: lépés-pöttyök (`GY_STEPS` ele/heg/uto/meo, a Javítás kitérő) + EGY
  gomb a következő lépéssel („Kész → Utómunka”, `gyPcNext`), alatta „Kihagy” (`skip`: a lépés ideje nem számít) és
  „Javítás kell” / MEO-nál „Nem jó → Javítás” (szöveggel). Kijelölés (négyzet vagy a „Most megy” csipek) → közös sáv.
  „Lépések ennél a gyártásnál” kapcsolók (`steps` op, `g.steps`; pl. MEO ki, ha nem nézi át – a benne álló darab
  továbblép). „Utolsó lépés visszavonása” (`pc_undo`, a `pcl` bejegyzés `pv` = előző állapot). A gyártás szakasza a
  darabokból jön (`pcSync`): munkában lévő darab → az a szakasz; csak MEO-nál → MEO-nál; minden kész → lezárva.
  MEO döntés darabonként a `g.meo`-ba (`i`). Felül: Idő / darab (kész darabok átlaga), Kész, Eddig összesen, Hátra.
  Idősáv, szakasz-tábla, darabonként, robot adat, MEO a „Részletek” alatt (csukva).
- **Darabonkénti idő 2. változat** (`gyPcStats(g, now, office)`): egyszerre dolgozó darabok OSZTOZNAK az időn (összeg =
  valódi munkaidő); nem számít a szünet, az **éjjel (18–6)** és a **hétvége** (`NIGHT`, `freeWins` – a gyártás
  `gyStats`-ában is), és a gépnél töltött idő. Ez javította a „12 ó 00 p” hibát (bent felejtett darab egész éjjel futott).
- **Idő utólag** (Alex, dec. 21.: „az első darabnál nem mértem”): az Idő oszlopban ceruza → lépésenként perc (a bekapcsolt
  munka-lépések + Javítás). `gyOp` `pc_time {i, by: {ele,heg,uto,jav} perc}` → `g.pm[i]` (ms); felülírja a mértet
  („kézi” jelzés), üres = vissza a mértre. Az Idő / darab átlagba csak a 0-nál több idejű kész darab számít.
- **Szünet + élő óra** (Alex, dec. 21.: „szünet lehetőség, telón lássam, mennyi ideje megy”): felül sáv (telefonon
  ragad): lépésenként élő óra (a legrégebben benne álló darab óta, `gyLiveMs`: mínusz műszak szünet, éjjel, hétvége,
  kézi szünet; a gépnél töltött időt nem vonja, hogy ne ugráljon), soronként „most 4:05”. Szünet gomb → `gyOp`
  `pause` / `resume` / `pause_del {i}`, `g.pz = [{from, to}]`; bármelyik darab-gomb és a lezárás is zárja.
  A kézi szünet kiesik a `gyPcStats` és a `gyStats` idejéből. Részletekben a szünetek listája (törölhető).

## Robot napló (2026. december 9., Alex kérése)

A robot (Panasonic TM-2000 WGH4, G4 vezérlő, nincs hálózat) **backupjából** dolgozik, nem kézi méréssel.
- Pendant: Scheduled backup **Daily 14:45, max 10** (a vezérlőre), pénteken *data transport → ALL* → pendrive.
- Teendőim (`RobotPump`): ha új cserélhető meghajtó jelenik meg, 5 mp múlva megkeresi (3 szint mélyen) a
  `Maintenance_Data\MNT_ACCUMULATED_TIME.RD4`-et tartalmazó mappákat, és a még fel nem töltötteket egyenként
  küldi (`rb_up`, a napló kódjával). Csak 4 fájl megy (base64): `Management_Data\MGR_TIME.RD4`,
  `Maintenance_Data\MNT_ACCUMULATED_TIME.RD4`, `Management_Data\MGR_ERROR_ALARM.RD4`, `Function_Data\FUNC_VARIABLE.RD4`.
  A feltöltöttek: `%APPDATA%\Teendoim\robot-feltoltve.json` (kulcs: az MGR_TIME tartalma). A végén ablak: „a pendrive kihúzható”.
- Formátumok (`public/robot.js`, Alex backupjaiból visszafejtve, a pendanttal igazolva):
  MGR_TIME = BE uint16 év/hó/hét napja/nap/óra/perc/mp; ACCUM = uint32 LE 0,1 mp @22 Power ON, @26 Running, @30 Arc ON;
  hibanapló = 143 bájtos rekordok (5: lista, 21–23: kód, 30–36: idő, 54: program, 86: lépés), listánként 100 körkörös
  (az E-lista ~2 hét → sűrű backup kell); változók = BE uint32 hossz + rekord, a GI érték **2 bájt, előjeles LE – IGAZOLVA dec. 9.**
  (pendant 3 = 03 00 03 00; a régi, 4 bájtos olvasás értékeit a `gi16` javítja). A hibakódok jelentését NEM írjuk ki (nincs forrás) – csak a kódot.
- Tárolás: `rbb` = az összes backup egy blobban (`{ ÉÉÉÉHHNN_ÓÓPPMM: számlálók + nem 0 GI-k }` – a D1 ingyenes
  kerete 50 lekérdezés / kérés, ezért nem kulcsonként), `rbe/<YYYY-MM>` (hibák, kulcs szerint egyszer), `rbs` (beállítás).
- Számolás: két egymás utáni backup különbsége = egy nap (előző 14:45 → aznap 14:45). Nap: zöld = ≥5 p futás vagy ≥1 p ív,
  sárga = csak bekapcsolva, szürke = nincs mentés. Hétfő a hétvégét is tartalmazza (nem jelöljük); ha hétköznap maradt ki: ↤.
- Darab: minden program végén DTPS `ADD GI00xx 1` (csak automata futás, a végén). Programonként más GI (Alex, dec. 9.:
  3100.0611 R, 0610 L és a közös Tárcsa külön). A beállításban GI → termék + program; amelyik **zárja a darabot** (`fin`,
  pl. a Tárcsa, mert az fut utoljára), az a kész darab; a többi csak lépés. GI0050 = 3100.0611 cső (dec. 9.).
- GI a mappanévből (dec. 9.): a DTPS termékmappa neve végén „GI-2” → GI0002 ehhez a termékhez (`giFromFolder`/`giAuto`,
  `rbs.gi[n].auto = true`, zárja a darabot). A szerver a `pt_sync`-nél és az admin `pt_list`-nél menti, ha változott;
  a mappanév nyer a kézi sor ellen. Az ADD csak a termék utolsó programja végére kerüljön (különben duplán számol).
- Túlóra (dec. 9., Alex döntése): ami a 14:45-ös mentés után fut, a következő mentésbe kerül. `rbSplit` a két mentés
  közötti időszakot a naptári napokra osztja a nyomok szerint (Gyártás kísérő hegesztés, Robot programok tesztjei,
  hibák ±5 p); futás/ív/darab a nyomok arányában, bekapcsolva-idő nyomok + műszak (6–15) arányában. Nyom nélkül marad
  a mentés napján. Becsült napon ≈ jel. A `rbForGy` továbbra is a nyers időszakokból számol.
- Összekötés: Gyártás kísérő (egy gyártás futása/íve a hegesztés-idő arányában – becslés; hibák a gyártás ideje alatt – pontos;
  darab a termék záró GI-jéből), Robot programok (hibák részenként / verziónként: javult-e), Valk lap (kopóalkatrész:
  ívidő a lapon jelzett csere óta; intervallumot nem adunk meg), megtérülés (kész darab × kézi perc/db × órabér; a robot ára
  és az órabér a beállításban, olvasó nem látja az órabért), kezdőlap widget (`rb`).

## Jelentés (2026. december 11., Alex kérése)

Heti és havi összefoglaló **a főnöknek**, egy fehér A4 lapon, PDF-be menthető. Makett: https://claude.ai/artifact/RM4b8oF6qez3rkH2oQBCNH
- Alex döntései: heti ÉS havi (fülek); címzett csak a főnök; forma PDF (Alex menti és küldi); **pénz NINCS benne**
  (se órabér, se túlóra Ft, se megtérülés – csak óra és darab); saját megjegyzés mező; magyarul.
- Útvonal: `#/jelentes` (heti), `#/jelentes/honap` (havi); nyilakkal korábbi hét / hónap. Bal sáv + dokk + kereső + kezdőoldal:
  „Jelentés”; kezdőlap widget `rep` (e heti / e havi, van-e megjegyzés).
- Tartalom (sorrend): 5 nagy szám (munkaidő, túlóra, kész darab, robot ívidő, Valk lap) az előző időszakhoz képest →
  megjegyzés → Munkanapló (napi / heti oszlop, túlóra piros, „Mire ment az idő” top 5 + Egyéb, „Kész:” bejegyzések, hiányzó nap)
  → Gyártás kísérő (az időszakban lezárt + futó) → Robot (backupból: futás, ív, bekapcsolva, megállás, darab termékenként)
  → Valk heti lap (hetek; hónapnál a hét a csütörtöke szerinti hónapé) → Robot programok (részek állapota MOST + az időszak új verziói, tesztjei).
- Az előző időszakkal **azonos hosszan** hasonlít (dec. 11-én a novemberből csak nov. 1–11.) – `repPrevCut`.
- Kész darab: a robot GI számlálóiból; ha nincs mentés az időszakban, a lezárt gyártások darabja.
- Logika: `public/jelentes.js` (tiszta függvények, teszt: `tests/jelentes.test.mjs`). A Munkanapló napi összesítője (`tlStats`)
  2026. dec. 11. óta a `public/naplo-stat.js`-ben van (a `/naplo/` oldal onnan importálja), hogy ugyanúgy számoljon.
- Megjegyzés: `kozpont` tár, `rep/<2026-W50 | 2026-12>` { key, text (≤ 2000), updated_at }; `rep_get` (olvasó is), `rep_set` (üres = törlés).
- PDF: „PDF mentése” → `window.print()`; nyomtatáskor (`html.rep-print`) csak a lap látszik, A4, világos (`color-scheme: light`),
  a fájlnév a `document.title` (pl. „BREMAT heti jelentes 2026-W50”).
- **Csak a szükséges** (Alex, 2026-12-14): magyarázó apró szövegek és címsor-alcímek KI; Robotból Bekapcsolva, Gyártási nap,
  GI oszlop KI; Valk és Robot programok tábla marad. Felül „A hét/hónap lényege” (`repHighlights`: bal = gond/figyelni piros-sárga,
  jobb = ami jól ment, zöld); gond pirossal a táblákban (MEO „nem”, Javítani > 0, hiányzó Valk sor); nagy számoknál ▲▼ színes
  (túlóra: több = zöld, kevesebb = piros – Alex 12-17; munkaidő semleges). Új 4 makett (A–D) elvetve: „gyatrák”.
- **A főnök nyelvén** (Alex, 2026-12-17: „a főnök nem érti, pl. mi az a vs”): Munkanapló VÁLTOZATLAN (Alex: tökéletes).
  Rövidítés, szakszó nélkül; nyíl mellett csak „▲ 57 db több”, a KPI sor alatt egyszer: „az előző héthez képest”; előző 0 → nincs nyíl.
  Gyártás: Termék, Darab, Idő összesen, 1 darab, Ellenőrzésen (elsőre jó / javítás után jó / még tart).
  Robot: Bekapcsolva → ebből dolgozott → ebből hegesztett (sáv + %), hegesztés naponta; hibakód NEM kell.
  Karbantartás (`repValkLines`): rendben = 1 sor; különben hetenként mi volt (elmaradt, nem volt gyártás, beavatkozás, alkatrész).
  Robotprogramok (`repPtLines`): termékenként 1 mondat („Gyártható a roboton”, „Tesztelés alatt – még N programrészt javítani kell”).
- **Robotprogramok csak ha történt valami** (Alex, 2026-12-17): teszt, új program/verzió (DTPS fájl) vagy az időszakban lett
  automatizált (`pstate_at`). Ha nincs ilyen, a szakasz nincs a lapon. Sor kihagyása: × gomb a sor végén (csak képernyőn) →
  `rep/<kulcs>.hide = ['pt:<termék id>']` (`rep_set` `hide`; amit nem küld, marad); „Kihagyva … ↺” visszatesz. Ok: más nyúlt a géphez.
- **Egy lapra** (Alex kérése, 2026-12-14): a gomb a lapra `.rep-c`-t tesz (sűrűbb nyomtatási kép), a `repFit()` egy rejtett
  másolatot 186 mm szélesen megmér, és felezéssel megkeresi a legnagyobb zoomot (`--rep-z`, min. 50%), amivel 1 A4-re fér.
  Demóban: heti 100%, havi ~79%. A Ctrl+P nem kicsinyít, csak a gomb.

## Termék adatlap (2026. december 17., Alex kérése)
- Makett: https://claude.ai/artifact/KNPmMoXDdJsDsE8dGkrvoR (Alex: „ez szuper, csináld is meg”).
- `#/termek` (az utoljára nézett vagy az első termék), `#/termek/<id>`. Bal sáv / dokk: „Termékek”; kezdőlap widget `tk`; a kereső
  „<cikkszám> adatlap” sort ad. Új adatfelvétel nincs, minden a meglévőből: Robot programok (`pt_list`), Gyártás (`gy_list`),
  Robot napló (`rb_list`). Logika: `public/termek.js` (`tkSheet`, `tkOrder`, `tkBadge`, `tkName`), teszt: `tests/termek.test.mjs`.
- Bal oldalt a termékek (ami most megy, elöl: Gyártás megy → Teszt megy → Tesztelés alatt → Automatizált → Áll → Munkán kívül),
  jobbra: „Most” sáv (futó gyártás / teszt), 4 szám (kész darab a lezárt gyártásokból + a robot számlálója, ha már számolt;
  idő / darab a robotnál és a változás az első gyártáshoz; MEO elsőre jó; kézi perc / darab), Útja eddig (programozás → tesztek →
  automatizált → gyártás), Programok, Darab és idő gyártásonként (kapszula oszlopok, utolsó 6), Gyártások tábla.
- Termékcsoport (egy mappa, több termék): felül Mindkettő / termékenként. A gyártás darabja a tétel `key`-e (a program kulcsa)
  szerint, a programok a termékéi + a közösek; az idő / darab a teljes gyártásból (a szakaszok nem bonthatók termékre).
- Kézi perc / darab: Robot programok művelet `hand { sub, min }` → `p.hand[sub | '_']` (olvasó nem írja). Spórolás =
  (kézi − robot perc / darab) × kész darab. A „+ Új gyártás” gomb a Gyártás oldal űrlapját a termékkel nyitja (`sessionStorage gy-uj`).

## ARC-EYE edző (`/arceye/`)
- Önálló, egyfájlos oldal: `public/arceye/index.html` (2026-11-19-i edző, 2026-11-26-án került a Központba).
  Küldetések, Beállítás-iskola, Éles feladat, Képernyő, Hibakereső, Gyorskérdések, Programrakó.
- Nincs szerver, nincs kód: az előrehaladás a böngészőben (`localStorage` `aeT_p`, `aeT_c`).
  A Központ kezdőlapjának „ARC-EYE edző” szigete ugyanebből olvassa a szintet és a kész küldetéseket.
- Szándékosan sötét: az ARC-EYE vezérlőképernyőjét utánozza. A Központ menüjében is ott van.
- A kézikönyvből csak fejezet/gyakorlat hivatkozás és rövid, egyszerűsített példakód-sorok vannak benne (a repó nyilvános).

## Cloudflare költözés (2026. december 1., Alex kérése)

Ok: a Netlify Free keret (egy éles deploy 15 kredit) kevés. Cél: Cloudflare Worker
(ingyenes, nincs deploy-keret), adat D1-ben. Bankkártya nem kell (R2-höz kellene).

- Worker neve `brematkozpont`, cím: `https://brematkozpont.alexbremat.workers.dev`.
  GitHub-ról épül (Cloudflare Workers Builds, a `main` minden pusha deploy, de **ingyen**).
- `wrangler.toml`: `public/` statikus fájlok + `worker/index.mjs` az `/api/*`-hoz, D1 kötés `DB`.
- `lib/d1-store.mjs`: ugyanaz a tároló-felület, mint a Blobs adapteré és a `memoryStore()`-é.
  Egy tábla (`blobs`: ns, k, v, etag); a régi Blobs tárolónév az `ns`. A tábla magától létrejön.
- Fejlécek: `public/_headers` (a `netlify.toml` megfelelője; a Netlify is olvassa, nem zavar).
- Titkok a Cloudflare felületen: `KM_ACCESS_CODE`, `NAPLO_ACCESS_CODE`, `VIEWER_ACCESS_CODE` (Worker →
  Settings → Variables and Secrets, típus Secret).
- **Olvasói nézet** (2026. dec. 3.): `VIEWER_ACCESS_CODE` = kollégák kódja. `codeRole()` (km-core) adja a
  szerepet, `viewerGuard()` 403-at dob mindenre, ami nincs a `KM_READABLE` / `NAPLO_READABLE` /
  `KOZPONT_READABLE` listában. Olvasó nem kapja: `projects`, `idea_*`, `todo_status`, semmilyen írást.
  A `ping` `{ role: 'admin' | 'viewer' }`-t ad; a kliens `km-szerep` = `olvaso` → `html.ro` (írógombok
  rejtve, „Olvasói nézet” címke, Valk fájlok / Ötletek / Projektek ki). Demó: `?demo&olvaso`.
  Új művelet: ha olvasónak is kell, tedd a `*_READABLE` listába (és a kliens `RO_API` / `roApi` listájába).
- **Ideiglenes** adatmásolás: Netlify `/api/export` (csak olvas, kód kell) → Cloudflare
  `/koltozes/` lap → `/api/koltozes`. Tárolónként lapoz (Free: 50 D1 lekérdezés / kérés),
  az első lapnál az adott tárolót a D1-ben kiüríti → megismételhető, a végén pontos tükör.
  Csak `bremat-stuff.netlify.app` (és előnézetei) lehet forrás.
- Menet: 1. PR (Worker + export) merge → Cloudflare él, Netlify marad a fő. Másolás, próba.
  2. PR: Teendőim / helyi Központ URL → Cloudflare (önfrissítéssel megy ki a Netlifyről),
  utolsó másolás. Pár nap után Netlify le (bremat-stuff, brematkarbantartas), export/koltozes törölhető.
- Teszt: `tests/d1-store.test.mjs` (a D1 helyett Node SQLite).
- 2026-12-01: 1. PR (#24) merge-elve, első másolás kész (km-checks 12, naplo 86, kozpont 14).
  2. PR: a Teendőim, a helyi Központ és az OLVASS fájlok a Cloudflare címre mutatnak
  (`frissites` újragenerálva). A váltás a Netlify `frissites/`-én át ér el a gépre, ezért
  ennek a PR-nek a merge-e még egy Netlify deploy. Utána azonnal újra másolás a `/koltozes/`-en.
- 2026-12-02: KÉSZ. Alex kikapcsolta a Netlifyt; a Netlify fájlok (`netlify/`, `netlify.toml`,
  `@netlify/blobs`), az export és a `/koltozes/` másoló kikerült a repóból. Ha mégis kellene a régi
  adat: a Netlify Blobs a (kikapcsolt) bremat-stuff oldalon még megvan, amíg az oldalt nem törlik.
