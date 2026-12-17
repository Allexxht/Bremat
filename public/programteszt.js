// =====================================================================
// Robot programok – közös logika (a böngésző és a szerver is ezt tölti,
// mint a tasks.js-t). 3. változat (2026. november 26., Alex):
//
// A termékek, részek és verziók MAGUKTÓL jönnek a DTPS mappából: a Teendőim
// 5 percenként beolvassa (C:\robotinstallation\…\Alex\<termék>\Teaching\),
// és csak a neveket + dátumokat küldi fel (pt_sync). A programfájl a gépen marad.
//
// Programnév (Alex szabálya):  R001_[V7_ | V2_UJ_ | V7-UJ_]2950_7510_OLDAL_LEMEZ_B.rp4
//   R001  = 1. robot,  V… = verzió (nincs = Alap, UJ = teljesen újraírt),
//   2950_7510 = cikkszám,  utána a rész neve.
//
// Részenként: állapot (Tesztre vár / Javítani kell / Kis finomítás / Kész), a javítandó
// pontok (pipálhatók), a tesztek listája, VERZIÓNKÉNTI infó (az Alaphoz írt az Alapnál
// marad, a V1-hez írt a V1-nél…) és egy ÖSSZESÍTŐ infó a részhez (verziótól független).
// Új verzió a mappában → „Tesztre vár”.
// Egy termék = egy dokumentum; Alex lépései „műveletek” (applyOp).
// =====================================================================

export const STATES = ['wait', 'fix', 'tweak', 'ok', 'auto'];
export const STATE = {
  wait:   { t: 'Tesztre vár',   order: 0 },
  fix:    { t: 'Javítani kell', order: 1 },
  custom: { t: 'Saját állapot', order: 1.5 },   // Alex bármit beírhat, színnel (2026. nov. 26.)
  tweak:  { t: 'Kis finomítás', order: 2 },
  ok:     { t: 'Kész',          order: 3 },
  auto:   { t: 'Automatizálva', order: 4 },   // a program megy a gyártásban (2026. nov. 27., Alex)
};
/** A termék állapota (Alex, 2026. nov. 27.): mi van most munkában. Alap: Áll. */
export const PSTATES = {
  test: { t: 'Tesztelés alatt', order: 0 },   // erősen kiemelve
  idle: { t: 'Áll',             order: 1 },   // semmi extra
  auto: { t: 'Automatizált',    order: 2 },   // kiemelve, de kevésbé
  off:  { t: 'Munkán kívül',    order: 3 },   // szürke, háttérben
};
export const pstateOf = (p) => (PSTATES[p.pstate] ? p.pstate : 'idle');
/** A saját állapot színei (kulcs tárolódik, nem a színkód). */
export const COLORS = {
  violet: { t: 'Lila', hex: '#7b3fe4' }, pink: { t: 'Rózsaszín', hex: '#d6337a' }, orange: { t: 'Narancs', hex: '#e8631c' },
  teal: { t: 'Türkiz', hex: '#0a9bb0' }, blue: { t: 'Kék', hex: '#2563c9' }, green: { t: 'Zöld', hex: '#1f9d55' },
  amber: { t: 'Sárga', hex: '#c27c00' }, red: { t: 'Piros', hex: '#d1342f' }, grey: { t: 'Szürke', hex: '#6b7280' },
};
/** Jelölés a részen (az állapottól független): kihúzva (nem kell, a lista aljára kerül, nem számít bele),
 *  csak teszt, ideiglenes. A táblában más keretet kap. */
export const MARKS = {
  strike: { t: 'Kihúzva', hex: '#6b7280' },
  test:   { t: 'Csak teszt', hex: '#7b3fe4' },
  temp:   { t: 'Ideiglenes', hex: '#e8631c' },
};
/** A rész állapota megjelenítéshez: { k, t, color } – a color CSS-érték (a beépítetteknél a --st-* változó). */
export function stateOf(part) {
  if (part.status === 'custom') {
    const c = COLORS[part.custom?.c] ? part.custom.c : 'grey';
    return { k: 'custom', t: part.custom?.t || STATE.custom.t, color: COLORS[c].hex, c };
  }
  const k = STATE[part.status] ? part.status : 'wait';
  return { k, t: STATE[k].t, color: `var(--st-${k})` };
}
/**
 * Időmérés (Alex, 2026. dec. 1.): mire ment el az idő egy termékre.
 *  - prog: programozás nulláról – a DTPS-ben az Alap és az UJ (teljesen újraírt) program ideje
 *  - fix:  javítás – a DTPS-ben a V2, V3… ideje (teszt közben vagy utána)
 *  - rob:  kint a robotnál – a teszt ideje (Teszt indul → vége) mínusz a közben a DTPS-ben töltött idő
 * A DTPS-időt a Teendőim méri magától; a tesztet a Teendőimben (vagy az oldalon) két gomb: indul / vége.
 * Régi bejegyzések: 'kint' (javítás kint) és 'test' (teszt-óra) → rob.
 */
export const TKINDS = {
  prog: { t: 'Programozás nulláról', s: 'DTPS · Alap / UJ' },
  fix: { t: 'Javítás', s: 'DTPS · V2, V3…' },
  rob: { t: 'Kint a robotnál', s: 'teszt, előmunka' },
};
/** A teszt szakaszai (kint, a Teendőimben vagy a telefonon egy koppintás vált); a DTPS-javítás magától ('dtps'). */
export const PHASES = {
  up: { t: 'Felrakás', s: 'a termék fel a robotra', c: '#7c8593' },
  prep: { t: 'Előkészítés', s: 'köszörülés', c: '#b08a2e' },
  rob: { t: 'Robot megy', s: 'program fut, figyelem', c: '#5b3fd6' },
  pend: { t: 'Javítás', s: 'pendanton', c: '#a8400b' },
  down: { t: 'Levétel', s: 'a termék le', c: '#3f4754' },
  pause: { t: 'Szünet', s: 'nem számít', c: '#b9bec7' },
};
export const PHASE_DTPS = { t: 'Javítás (DTPS)', s: 'bent, magától', c: '#e8631c' };
export const EST_KEYS = ['up', 'prep', 'pend', 'down'];
export const kindOf = (e) => (e.k === 'kint' || e.k === 'test' ? 'rob' : TKINDS[e.k] ? e.k : 'prog');
const MAX = { runs: 500, time: 4000, parts: 200, versions: 100, points: 300, tests: 300, notes: 500, products: 300, programs: 400 };

export class PtError extends Error {}
const fail = (m) => { throw new PtError(m); };
const str = (v, max) => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v).trim().slice(0, max);
  return s === '' ? null : s;
};
const pick = (arr, id, what) => arr.find((x) => x.id === id) || fail(`Ismeretlen ${what}`);

// ---------- Nevek ----------

/** Termékmappa: „2950.7510 - Voorraadmenger S-series - kad extra” → cikkszám + megnevezés. */
export function parseFolder(folder) {
  const f = String(folder).trim();
  const m = f.match(/^(.*?\S)\s+-\s+(.+)$/);
  return m ? { sku: m[1].trim(), name: m[2].replace(/\s+/g, ' ').trim() } : { sku: f, name: null };
}

/**
 * Programmappa: „R001_V7-UJ_2950_7510_OLDAL-L_BEL.rp4” →
 * { robot: 1, file: 'V7-UJ_2950_7510_OLDAL-L_BEL.rp4', v: 'V7-UJ', n: 7, uj: true, part: 'OLDAL-L_BEL', key: 'OLDAL_L_BEL' }
 * A cikkszám (2950.7510 → 2950_7510) a terméké; ha a programnévben nincs, a rész neve a maradék.
 */
export function parseProgram(dir, sku) {
  const m = String(dir).trim().match(/^R(\d{1,3})_(.+)\.rp4$/i);
  if (!m) return null;
  const file = `${m[2]}.rp4`;
  let rest = m[2];
  let v = 'Alap', n = 0, uj = false;
  const vm = rest.match(/^V(\d{1,3})((?:[-_]UJ)?)[-_](.+)$/i);
  if (vm) { n = Number(vm[1]); uj = !!vm[2]; v = `V${vm[1]}${vm[2] ? vm[2].toUpperCase() : ''}`; rest = vm[3]; }
  else {
    const um = rest.match(/^UJ[-_](.+)$/i);   // „UJ_…” verziószám nélkül
    if (um) { uj = true; v = 'UJ'; rest = um[1]; }
  }
  if (sku) {
    // a cikkszám elválasztói (. - _ szóköz) a programnévben bármelyikek lehetnek
    const re = new RegExp('^' + String(sku).trim().split(/[.\-_\s]+/).map((x) => x.replace(/[^\w]/g, (c) => `\\${c}`)).join('[._\\-\\s]') + '[._\\-\\s]+', 'i');
    if (re.test(rest)) rest = rest.replace(re, '');
  }
  const part = rest.trim();
  if (!part) return null;
  return { robot: Number(m[1]), file, dir: String(dir).trim(), v, n, uj, part, key: partKey(part) };
}
export const partKey = (s) => String(s).toUpperCase().replace(/[\s\-_]+/g, '_').replace(/^_+|_+$/g, '');

/** Verziók sorrendje: szám, utána UJ, végül a dátum (a legfrissebb az utolsó). */
const vCmp = (a, b) => a.n - b.n || Number(a.uj) - Number(b.uj) || String(a.m || '').localeCompare(String(b.m || ''));
export const latestOf = (part) => part.versions[part.versions.length - 1] || null;

// ---------- Szinkron a DTPS mappából ----------

const isoOf = (m) => {
  const t = typeof m === 'number' ? m : Date.parse(m);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};

/**
 * A mappa egy termékének mostani állapota alapján frissíti a dokumentumot.
 * src: a meglévő dokumentum vagy null; item: { folder, programs: [{ n: 'R001_….rp4', m: dátum }] }.
 * Új dokumentumot ad (vagy ugyanazt, ha semmi nem változott).
 */
export function syncProduct(src, item, { now = new Date(), newId }) {
  const folder = str(item?.folder, 200) || fail('Hiányzó termékmappa');
  const ts = now.toISOString();
  const { sku, name } = parseFolder(folder);
  const p = src ? structuredClone(src) : { id: newId(), folder, sku, name, parts: [], gone: false, created_at: ts, updated_at: ts, rev: 0 };
  const before = JSON.stringify(src ? { f: src.folder, s: src.sku, n: src.name, g: src.gone, parts: src.parts } : null);
  p.folder = folder; p.sku = sku; p.name = name; p.gone = false;

  // programok részenként
  const groups = new Map();
  for (const x of (Array.isArray(item.programs) ? item.programs : []).slice(0, MAX.programs)) {
    const pr = parseProgram(str(x?.n, 200) || '', sku);
    if (!pr) continue;
    const ver = { v: pr.v, n: pr.n, uj: pr.uj, dir: pr.dir, file: pr.file, robot: pr.robot, part: pr.part, m: isoOf(x.m) };
    if (!groups.has(pr.key)) groups.set(pr.key, { name: pr.part, versions: [] });
    groups.get(pr.key).versions.push(ver);
  }
  for (const [key, g] of groups) {
    g.versions.sort(vCmp);
    let part = p.parts.find((x) => x.key === key);
    if (!part) {
      if (p.parts.length >= MAX.parts) continue;
      part = { id: newId(), key, name: g.name, status: 'wait', versions: [], points: [], notes: [], info: '', tests: [], tested: null, ok_at: null, gone: false, created_at: ts, updated_at: ts };
      p.parts.push(part);
    }
    const prevLatest = latestOf(part)?.dir || null;
    part.versions = g.versions.slice(-MAX.versions);
    part.name = latestOf(part).part;   // ahogy a legfrissebb programban szerepel (pl. OLDAL-L_BEL)
    part.gone = false;
    const latest = latestOf(part).dir;
    // új verzió jelent meg (amit még nem teszteltél) → tesztre vár
    if (latest !== prevLatest && part.tested !== latest && part.status !== 'wait' && prevLatest !== null) { part.status = 'wait'; part.updated_at = ts; }
    if (latest !== prevLatest) part.updated_at = ts;
  }
  for (const part of p.parts) if (!groups.has(part.key) && !part.gone) { part.gone = true; part.updated_at = ts; }

  if (JSON.stringify({ f: p.folder, s: p.sku, n: p.name, g: p.gone, parts: p.parts }) === before) return src;
  p.updated_at = ts; p.rev = (src?.rev || 0) + 1;
  return p;
}

/**
 * Átnevezett termékmappa (Alex, 2026. dec. 9.: a név végére „GI-1” került): a régi (rejtett) termék
 * adatai mennek tovább az új mappanévvel. old: a régi dokumentum; dup: ha az új néven közben új,
 * üres-ish dokumentum keletkezett, annak a tartalma is átjön (tesztek, idők, pontok, infók). A régi
 * mappanév az aka listába kerül (a Teendőim régi DTPS-mérései így is a termékhez tartoznak).
 * Utána a syncProduct állítja be az új mappát.
 */
export function mergeRenamed(old, dup) {
  const p = structuredClone(old);
  p.aka = [...new Set([...(old.aka || []), old.folder, ...(dup ? [dup.folder, ...(dup.aka || [])] : [])])].filter((f) => f).slice(-10);
  if (!dup) return p;
  const map = new Map();   // az új dokumentum rész-azonosítói → a régiéi (kulcs szerint)
  for (const dp of dup.parts || []) {
    const op = p.parts.find((x) => x.key === dp.key);
    if (!op) { p.parts.push(structuredClone(dp)); continue; }
    map.set(dp.id, op.id);
    const used = dp.points?.length || dp.notes?.length || dp.tests?.length || dp.info || (dp.status && dp.status !== 'wait') || dp.mark;
    if (!used) continue;
    op.points = [...(op.points || []), ...(dp.points || [])].slice(-MAX.points);
    op.notes = [...(op.notes || []), ...(dp.notes || [])].slice(-MAX.notes);
    op.tests = [...(op.tests || []), ...(dp.tests || [])].slice(-MAX.tests);
    if (dp.status && dp.status !== 'wait') { op.status = dp.status; op.custom = dp.custom; op.tested = dp.tested; op.ok_at = dp.ok_at; }
    if (dp.info && !op.info) op.info = dp.info;
    if (dp.mark && !op.mark) op.mark = dp.mark;
  }
  const re = (x) => (x && map.has(x) ? map.get(x) : x);
  p.runs = [...(p.runs || []), ...(dup.runs || []).map((r) => ({ ...structuredClone(r), part: re(r.part) }))].slice(-MAX.runs);
  p.time = [...(p.time || []), ...(dup.time || []).map((e) => ({ ...structuredClone(e), part: re(e.part) }))].slice(-MAX.time);
  if (!p.note && dup.note) p.note = dup.note;
  if (!p.pstate && dup.pstate) p.pstate = dup.pstate;
  return p;
}

/** A mappában már nem szereplő termék: elrejtve (az adatai megmaradnak). */
export function markGone(src, now = new Date()) {
  if (src.gone) return src;
  return { ...structuredClone(src), gone: true, updated_at: now.toISOString(), rev: (src.rev || 0) + 1 };
}

// ---------- Alex lépései ----------

/**
 * op.type:
 *   test_ok      { part }            – Teszteltem: minden tökéletes → Kész (a pontok kipipálva)
 *   test_fix     { part, text }      – Teszteltem: észrevételek (soronként egy pont) → Javítani kell
 *   point_toggle { part, point }     – pont kipipálása / vissza
 *   point_delete { part, point }
 *   status       { part, status }    – kézi állapot (Tesztre vár / Javítani kell / Kis finomítás / Kész)
 *   pstate       { pstate }          – a TERMÉK állapota (nem kell part): test | idle | auto | off
 *   pnote        { text }            – a TERMÉK infója („mi újság vele”); üres = törlés
 *   hand         { sub, min }        – kézi hegesztési perc / darab (Termék adatlap); sub '' = az egész, min null = törlés
 *   mark         { part, mark }      – jelölés: 'strike' | 'test' | 'temp' | null (nincs)
 *   status_custom { part, text, color } – saját állapot: bármilyen szöveg (max. 40 betű) + szín (COLORS kulcsa)
 *   note_add     { part, text }      – infó a legfrissebb verzióhoz (a verzióval együtt megmarad)
 *   note_delete  { part, note }
 *   info_set     { part, text }      – összesítő infó a részhez (verziótól független)
 *   time_start   { part, kind }      – óra indul (kind: TKINDS kulcsa); a futó óra (ha van) megáll
 *   time_stop    { at? }             – a futó óra megáll (at: ha elfelejtetted, mikor hagytad abba)
 *   time_fix     { part, kind, min, day? } – kézi javítás: + / − perc (a legfrissebb verzióhoz)
 *   time_delete  { entry }           – időbejegyzés törlése
 */
export function applyOp(src, op, { now = new Date(), newId }) {
  if (!op || typeof op !== 'object') fail('Hibás művelet');
  const ts = now.toISOString();
  const p = structuredClone(src);
  if (op.type === 'time_stop') {
    const e = runningOf(p); if (!e) return src;
    let end = now.getTime();
    if (op.at != null) { const t = Date.parse(op.at); if (!Number.isFinite(t) || t > end + 60000 || t < Date.parse(e.from)) fail('Érvénytelen időpont'); end = Math.min(t, end); }
    e.ms = Math.min(RUN_CAP, Math.max(0, end - Date.parse(e.from)));
    if (e.ms < 10000) p.time = p.time.filter((y) => y !== e);   // véletlen koppintás
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'time_delete') {
    const e = pick(p.time || [], op.entry, 'időbejegyzés');
    p.time = p.time.filter((y) => y !== e);
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'pnote') {
    // a termékhez: „mi újság vele” (egy szöveg, felülírható; a régiek megmaradnak a note_hist-ben)
    const text = str(op.text, 2000) || '';
    if ((src.note?.text || '') === text) return src;
    if (src.note?.text) { p.note_hist = [...(src.note_hist || []), src.note].slice(-30); }
    p.note = text ? { text, at: ts } : null;
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'hand') {
    // kézi hegesztési idő / darab (Termék adatlap, Alex, 2026. dec. 17.): ennyi perc lenne robot nélkül.
    // sub: a csoport egy termékének id-je (pl. „n0611”), '' = az egész mappa. min: null / '' = törlés.
    const sub = op.sub == null || op.sub === '' ? '_' : String(op.sub);
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(sub)) fail('Érvénytelen termék');
    const raw = op.min === null || op.min === '' || op.min === undefined ? null : Number(op.min);
    if (raw !== null && !(Number.isFinite(raw) && raw > 0 && raw <= 100000)) fail('A kézi idő 0-nál nagyobb perc legyen');
    const min = raw === null ? null : Math.round(raw * 10) / 10;
    if ((src.hand?.[sub] ?? null) === min) return src;
    const hand = { ...(src.hand || {}) };
    if (min !== null && !(sub in hand) && Object.keys(hand).length >= 40) fail('Túl sok');
    if (min === null) delete hand[sub]; else hand[sub] = min;
    p.hand = hand;
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_start') {
    // Teszt N indul (termékenként számozva: 1 teszt = 1 darab termék végighegesztve)
    if (testRun(src)) return src;
    if (op.rid && (src.runs || []).some((r) => r.rid === op.rid)) return src;   // ismételt küldés
    const at = op.at != null ? atOf(op.at, now) : ts;
    p.runs ||= [];
    if (p.runs.length >= MAX.runs) p.runs.shift();
    // mit tesztel: egy rész (pl. a 0611 L és a 0610 R külön darab) vagy az egész termék; a Teendőim a DTPS-programból tudja
    const part = op.part === '' ? null : runPart(p, op);
    p.runs.push({ id: newId(), n: nextRunN(p, part?.id || null), part: part?.id || null, rid: str(op.rid, 64) || null, from: at, to: null, prep: 0, notes: [], ok: null, src: op.src === 'teendoim' ? 'teendoim' : 'web',
      phases: PHASES[op.k] ? [{ k: op.k, at }] : [] });
    if (pstateOf(src) === 'idle') { p.pstate = 'test'; p.pstate_at = ts; }
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_part') {
    // a futó teszt átállítása másik részre (rosszat választott); '' / null = az egész termék
    const r = (p.runs || []).find((x) => !x.to);
    if (!r) fail('Nincs futó teszt');
    const part = op.part ? pick(p.parts, op.part, 'rész') : null;
    if ((r.part || null) === (part?.id || null)) return src;
    r.part = part?.id || null;
    r.n = nextRunN({ runs: p.runs.filter((x) => x !== r) }, r.part);
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_edit') {
    // idő javítása (véletlen ott maradt): kezdés, vége, a szakaszváltások ideje (a teljes lista)
    const r = pick(p.runs || [], op.run, 'teszt');
    const t = (v) => { const x = Date.parse(v); if (!Number.isFinite(x) || x > now.getTime() + 60000) fail('Érvénytelen időpont'); return Math.min(x, now.getTime()); };
    const from = op.from != null ? t(op.from) : Date.parse(r.from);
    const to = r.to ? (op.to != null ? t(op.to) : Date.parse(r.to)) : null;
    if (to != null && to <= from) fail('A vége a kezdés után legyen');
    if (to != null && to - from > RUN_MAX) fail('Egy teszt legfeljebb 12 óra');
    r.from = new Date(from).toISOString(); if (to != null) r.to = new Date(to).toISOString();
    if (Array.isArray(op.phases)) {
      const end = to ?? now.getTime();
      r.phases = op.phases.slice(0, 300).filter((x) => x && (PHASES[x.k] || x.k === 'go')).map((x) => ({ k: x.k, at: new Date(Math.max(from, Math.min(end, t(x.at)))).toISOString() }))
        .sort((a, b) => a.at.localeCompare(b.at)).filter((x, i, a) => !i || a[i - 1].k !== x.k);
    }
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_draft' || op.type === 'run_note') {
    // jegyzet teszt közben (mit kell majd javítani): az oldal a teljes szöveget küldi, a Teendőim egy sort tesz hozzá
    const r = (p.runs || []).find((x) => !x.to && (!op.rid || !x.rid || x.rid === op.rid));
    if (!r) { if (op.rid && (src.runs || []).some((x) => x.rid === op.rid && x.to)) return src; fail('Nincs futó teszt'); }
    const text = op.type === 'run_draft' ? (str(op.text, 6000) || '') : [r.draft || '', str(op.add, 500) || ''].filter(Boolean).join('\n');
    if ((r.draft || '') === text) return src;
    r.draft = text || null;
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_phase') {
    // szakasz váltás a futó tesztben (Felrakás / Előkészítés / Robot megy / Javítás / Levétel)
    if (!PHASES[op.k] && op.k !== 'go') fail('Érvénytelen szakasz');   // 'go' = Folytat (a szünet előtti szakasz megy tovább)
    const r = (p.runs || []).find((x) => !x.to);
    if (!r || (op.rid && r.rid && r.rid !== op.rid)) {
      if (op.rid && (src.runs || []).some((x) => x.rid === op.rid && x.to)) return src;   // késve jött: a teszt már véget ért
      fail('Nincs futó teszt');
    }
    let at = op.at != null ? atOf(op.at, now) : ts;
    if (Date.parse(at) < Date.parse(r.from)) at = r.from;
    const ph = (r.phases ||= []);
    if (ph.some((x) => x.at === at && x.k === op.k)) return src;   // ismételt küldés
    let i = ph.length; while (i > 0 && Date.parse(ph[i - 1].at) > Date.parse(at)) i--;
    if (ph[i - 1]?.k === op.k) return src;   // már ez megy
    ph.splice(i, 0, { k: op.k, at });
    if (ph.length > 300) ph.splice(0, ph.length - 300);
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_end') {
    const r = (p.runs || []).find((x) => !x.to);
    if (!r) { if (op.rid && (src.runs || []).some((x) => x.rid === op.rid && x.to)) return src; fail('Nincs futó teszt'); }
    const at = op.at != null ? atOf(op.at, now) : ts;
    if (Date.parse(at) < Date.parse(r.from)) fail('A teszt vége nem lehet az indulás előtt');
    r.to = new Date(Math.min(Date.parse(at), Date.parse(r.from) + RUN_MAX)).toISOString();
    const prep = Math.round(Number(op.prep) || 0);
    r.prep = Math.max(0, Math.min(480, prep));
    // ha kint nem nyomott szakaszt: a végén becsülte (perc)
    if (op.est && typeof op.est === 'object' && !phaseList(r).some((x) => x.k && x.k !== 'pause')) {   // csak Megállít / Folytat: kell a becslés
      const est = {}; let any = false;
      for (const k of EST_KEYS) { const m = Math.max(0, Math.min(480, Math.round(Number(op.est[k]) || 0))); est[k] = m; if (m) any = true; }
      r.est = any ? est : null;
    }
    // „Mi kell javítani?” – soronként egy pont; „RÉSZ: szöveg” a megnevezett részhez, a többi az alapértelmezetthez
    const lines = String(op.text ?? '').split(/\r?\n/).map((x) => str(x, 500)).filter(Boolean).slice(0, 60);
    let def = op.part ? p.parts.find((x) => x.id === op.part) : null;
    if (!def && r.part) def = p.parts.find((x) => x.id === r.part);
    if (!def && op.program) { const pr = parseProgram(op.program, p.sku); def = pr && p.parts.find((x) => x.key === pr.key); }
    const byPart = new Map();
    for (const line of lines) {
      let part = null, text = line;
      const m = line.match(/^([^:]{1,40}):\s*(.+)$/);
      if (m) {
        const k = partKey(m[1]);
        const hit = p.parts.filter((x) => !x.gone && (x.key === k || (k.length >= 3 && x.key.includes(k))));
        if (hit.length === 1) { part = hit[0]; text = m[2]; }
      }
      part ||= def;
      if (!part) continue;
      if (!byPart.has(part)) byPart.set(part, []);
      byPart.get(part).push(text);
    }
    for (const [part, list] of byPart) {
      if (part.points.length + list.length > MAX.points) fail('Túl sok pont');
      const v = latestOf(part);
      for (const t of list) part.points.push({ id: newId(), text: t, v: v?.v || null, at: ts, done: false, done_at: null });
      part.status = 'fix'; part.ok_at = null; part.tested = v?.dir || null;
      part.tests.push({ at: ts, v: v?.v || null, ok: false, n: list.length, run: r.n });
      if (part.tests.length > MAX.tests) part.tests.splice(0, part.tests.length - MAX.tests);
      part.updated_at = ts;
    }
    r.notes = lines; r.ok = !lines.length; r.draft = null;
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'run_delete') {
    const r = pick(p.runs || [], op.run, 'teszt');
    p.runs = p.runs.filter((x) => x !== r);
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'group_set') {
    // termékcsoport: termékek (cikkszám, jelző, szín), a közös jelzője, a részek besorolása. subs: null = vissza a névből kitaláltra
    let subs = null;
    if (op.subs !== null && op.subs !== undefined) {
      if (!Array.isArray(op.subs)) fail('Hibás termékek');
      subs = op.subs.slice(0, 20).map((x) => ({ id: /^[A-Za-z0-9_-]{1,40}$/.test(x?.id || '') ? x.id : newId(), sku: str(x?.sku, 40) || fail('Hiányzó cikkszám'), tag: str(x?.tag, 30) || '', c: COLORS[x?.c] ? x.c : null }));
      if (new Set(subs.map((x) => x.id)).size < subs.length) fail('Kétszer szereplő termék');
    }
    if (subs) p.subs = subs; else if (op.subs === null) delete p.subs;
    if (op.common_tag !== undefined) { const t = str(op.common_tag, 30); if (t === null || t === COMMON_TAG) delete p.common_tag; else p.common_tag = t; }
    const ids = new Set((p.subs || []).map((x) => x.id));
    if (op.assign && typeof op.assign === 'object') {
      for (const [pid, sid] of Object.entries(op.assign).slice(0, MAX.parts)) {
        const part = p.parts.find((x) => x.id === pid);
        if (!part) continue;
        if (!sid) delete part.sub;
        else if (sid === 'common' || ids.has(sid) || (!p.subs && /^n\d{3,4}$/.test(sid))) part.sub = sid;
        else if (/^x:/.test(sid) && str(sid.slice(2), 30)) part.sub = `x:${str(sid.slice(2), 30)}`;
        else fail('Ismeretlen termék a csoportban');
      }
    }
    if (p.subs) for (const part of p.parts) if (part.sub && part.sub !== 'common' && !/^x:/.test(part.sub) && !ids.has(part.sub)) delete part.sub;
    if (JSON.stringify([src.subs, src.common_tag, src.parts.map((x) => x.sub)]) === JSON.stringify([p.subs, p.common_tag, p.parts.map((x) => x.sub)])) return src;
    p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  if (op.type === 'pstate') {
    if (!PSTATES[op.pstate]) fail('Érvénytelen termékállapot');
    if (pstateOf(src) === op.pstate) return src;
    p.pstate = op.pstate; p.pstate_at = ts; p.updated_at = ts; p.rev = (src.rev || 0) + 1;
    return p;
  }
  const part = pick(p.parts, op.part, 'rész');
  const v = latestOf(part);

  switch (op.type) {
    case 'time_start': {
      if (!TKINDS[op.kind] && !['kint', 'test'].includes(op.kind)) fail('Érvénytelen időfajta');
      const r = runningOf(p);
      if (r && r.part === part.id && r.k === op.kind) return src;
      if (r) r.ms = Math.min(RUN_CAP, Math.max(0, now.getTime() - Date.parse(r.from)));
      p.time ||= [];
      if (p.time.length >= MAX.time) fail('Túl sok időbejegyzés');
      p.time.push({ id: newId(), part: part.id, k: op.kind, v: v?.v || null, from: ts, ms: null, src: 'ora' });
      p.updated_at = ts; p.rev = (src.rev || 0) + 1;
      return p;   // a rész sorrendje ne változzon
    }
    case 'time_fix': {
      if (!TKINDS[op.kind]) fail('Érvénytelen időfajta');
      const min = Math.round(Number(op.min));
      if (!Number.isFinite(min) || min === 0 || Math.abs(min) > 720) fail('Adj meg perceket (legfeljebb 12 óra)');
      let from = ts;
      if (op.day) { if (!/^\d{4}-\d{2}-\d{2}$/.test(op.day) || Date.parse(op.day) > now.getTime()) fail('Érvénytelen nap'); from = `${op.day}T11:00:00.000Z`; }
      p.time ||= [];
      if (p.time.length >= MAX.time) fail('Túl sok időbejegyzés');
      p.time.push({ id: newId(), part: part.id, k: op.kind, v: v?.v || null, from, ms: min * 60000, src: 'kezi' });
      p.updated_at = ts; p.rev = (src.rev || 0) + 1;
      return p;
    }
    case 'test_ok': {
      for (const x of part.points) if (!x.done) { x.done = true; x.done_at = ts; }
      part.status = 'ok'; part.ok_at = ts; part.tested = v?.dir || null;
      part.tests.push({ at: ts, v: v?.v || null, ok: true });
      stopTest(p, part, now);
      break;
    }
    case 'test_fix': {
      const lines = String(op.text ?? '').split(/\r?\n/).map((s) => str(s, 500)).filter(Boolean);
      if (!lines.length) fail('Írj legalább egy észrevételt');
      if (part.points.length + lines.length > MAX.points) fail('Túl sok pont');
      for (const t of lines) part.points.push({ id: newId(), text: t, v: v?.v || null, at: ts, done: false, done_at: null });
      part.status = 'fix'; part.ok_at = null; part.tested = v?.dir || null;
      part.tests.push({ at: ts, v: v?.v || null, ok: false, n: lines.length });
      stopTest(p, part, now);
      break;
    }
    case 'point_toggle': {
      const x = pick(part.points, op.point, 'pont');
      x.done = !x.done; x.done_at = x.done ? ts : null;
      break;
    }
    case 'point_delete': {
      const x = pick(part.points, op.point, 'pont');
      part.points = part.points.filter((y) => y !== x);
      break;
    }
    case 'status': {
      if (!STATES.includes(op.status)) fail('Érvénytelen állapot');
      if (part.status === op.status) return src;
      part.status = op.status;
      part.ok_at = op.status === 'ok' || op.status === 'auto' ? (part.ok_at || ts) : null;
      break;
    }
    case 'status_custom': {
      const t = str(op.text, 40) || fail('Írd be az állapotot');
      if (!COLORS[op.color]) fail('Érvénytelen szín');
      if (part.status === 'custom' && part.custom?.t === t && part.custom?.c === op.color) return src;
      part.status = 'custom'; part.custom = { t, c: op.color }; part.ok_at = null;
      break;
    }
    case 'mark': {
      const m = op.mark || null;
      if (m !== null && !MARKS[m]) fail('Érvénytelen jelölés');
      if ((part.mark || null) === m) return src;
      part.mark = m;
      break;
    }
    case 'note_add': {
      const text = str(op.text, 4000) || fail('Üres infó');
      part.notes ||= [];
      if (part.notes.length >= MAX.notes) fail('Túl sok infó');
      part.notes.push({ id: newId(), text, v: v?.v || 'Alap', dir: v?.dir || null, at: ts });
      break;
    }
    case 'note_delete': {
      const x = pick(part.notes || [], op.note, 'infó');
      part.notes = part.notes.filter((y) => y !== x);
      break;
    }
    case 'info_set': {
      const text = str(op.text, 8000) || '';
      if ((part.info || '') === text) return src;
      part.info = text; part.info_at = ts;
      break;
    }
    default:
      fail('Ismeretlen művelet');
  }
  if (part.tests.length > MAX.tests) part.tests.splice(0, part.tests.length - MAX.tests);
  part.updated_at = ts;
  p.updated_at = ts;
  p.rev = (src.rev || 0) + 1;
  return p;
}

// ---------- Időmérés ----------

const RUN_CAP = 10 * 3600000;   // egy elfelejtett óra legfeljebb 10 órát számít
const RUN_MAX = 12 * 3600000;   // egy teszt legfeljebb 12 óra (elfelejtett „Teszt vége”)
/** A gomb ideje (ISO): nem lehet a jövőben, és legfeljebb 2 napja (a Teendőim sorban várhat). */
function atOf(v, now) {
  const t = Date.parse(v);
  if (!Number.isFinite(t) || t > now.getTime() + 60000 || t < now.getTime() - 2 * 86400000) fail('Érvénytelen időpont');
  return new Date(Math.min(t, now.getTime())).toISOString();
}
/** A teszt része: op.part (id) vagy op.program (DTPS-programnév) alapján. */
function runPart(p, op) {
  if (op.part) return p.parts.find((x) => x.id === op.part && !x.gone) || null;
  if (op.program) { const pr = parseProgram(op.program, p.sku); if (pr) return p.parts.find((x) => x.key === pr.key && !x.gone) || null; }
  return null;
}
/** A következő teszt száma: részenként külön (0611 L · Teszt 1, 0610 R · Teszt 1), az egész termékre külön. */
const nextRunN = (p, part) => Math.max(0, ...(p.runs || []).filter((r) => (r.part || null) === part).map((r) => r.n || 0)) + 1;
/** A teszt neve: „3100_0611 L · Teszt 1” vagy „Teszt 1”. */
export function runName(p, r) {
  const x = r?.part && p.parts.find((y) => y.id === r.part);
  return x ? `${x.name} · Teszt ${r.n}` : `Teszt ${r?.n ?? ''}`;
}
/** A tesztelhető részek (ha több van, a Teszt indul rákérdez). */
export const testParts = (p) => p.parts.filter((x) => !x.gone && x.versions.length && x.mark !== 'strike');
/** A most futó teszt (Teszt N indul – még nincs vége). */
export const testRun = (p) => (p.runs || []).find((r) => !r.to) || null;
const runEnd = (r, now) => (r.to ? Date.parse(r.to) : Math.min(now, Date.parse(r.from) + RUN_MAX));
/** Két szakasz átfedése (ms). */
const ovl = (a, b, s, e) => Math.max(0, Math.min(b, e) - Math.max(a, s));
/**
 * A tesztek idővel: a teszt ideje (indul → vége) szakaszokra bontva.
 *  - ha kint nyomott szakaszt: a szakaszok ideje, ebből levonva a közben a DTPS-ben töltött idő (→ dtps)
 *  - ha a végén becsülte (est): a becsült percek, a maradék „Robot megy”
 *  - régi tesztek: előmunka (prep) + DTPS + a maradék kint
 * [{ ...run, start, end, dur, dtps, fixIn, prep (= felrakás+előkészítés+levétel), rob, pend, ph: {up,prep,rob,pend,down,dtps}, segs: [{k,s,e}], mode, vers }] (ms)
 */
export function runStats(p, pc, now = Date.now()) {
  const pcs = pcEntries(p, pc);
  return (p.runs || []).map((r) => {
    const a = Date.parse(r.from), b = runEnd(r, now);
    let dtps = 0, fixIn = 0; const vers = [], iv = [];
    for (const e of pcs) {
      const s = Date.parse(e.from), o = ovl(a, b, s, s + e.ms);
      if (o <= 0) continue;
      dtps += o; iv.push([Math.max(a, s), Math.min(b, s + e.ms)]);
      if (e.k === 'fix') { fixIn += o; if (!vers.includes(e.v)) vers.push(e.v); }
    }
    iv.sort((x, y) => x[0] - y[0]);
    const ph = { up: 0, prep: 0, rob: 0, pend: 0, down: 0, pause: 0, dtps }, segs = [];
    let dur = Math.max(0, b - a);
    // egy [s,e) szakasz feldarabolva: ami DTPS-ben telt, az 'dtps'
    const cut = (k, s, e) => {
      let t = s;
      for (const [x, y] of iv) {
        if (y <= t || x >= e) continue;
        if (x > t) { segs.push({ k, s: t, e: x }); ph[k] += x - t; }
        const yy = Math.min(y, e); segs.push({ k: 'dtps', s: Math.max(x, t), e: yy }); t = yy;
      }
      if (e > t) { segs.push({ k, s: t, e }); ph[k] += e - t; }
    };
    let mode = 'none';
    const raw = phaseList(r), work = raw.filter((x) => x.k && x.k !== 'pause');
    // a Folytat előtt nem volt szakasz → az első később nyomott (vagy Robot megy)
    const guess = work[0]?.k || 'rob', pl = work.length ? raw.map((x) => (x.k ? x : { ...x, k: guess })) : [];
    if (pl.length && pl[0].k === 'pause' && pl[0].at > a) pl.unshift({ k: guess, at: a });
    if (!pl.length) {
      // csak Megállít / Folytat volt: a szünet (ami nem a DTPS-ben telt) kimarad az időből
      for (let i = 0; i < raw.length; i++) {
        if (raw[i].k !== 'pause') continue;
        const s = Math.min(b, Math.max(a, raw[i].at)), e = i + 1 < raw.length ? Math.min(b, Math.max(a, raw[i + 1].at)) : b;
        if (e > s) ph.pause += (e - s) - iv.reduce((acc, [x, y]) => acc + ovl(s, e, x, y), 0);
      }
      dur -= ph.pause;
    }
    if (pl.length) {
      mode = 'phases';
      for (let i = 0; i < pl.length; i++) {
        const s = i ? Math.min(b, Math.max(a, pl[i].at)) : a, e = i + 1 < pl.length ? Math.min(b, Math.max(a, pl[i + 1].at)) : b;
        if (e > s) cut(pl[i].k, s, e);
      }
      // a szünet alatt a DTPS-ben töltött idő munka; a többi szünet nem számít a teszt idejébe
      dur -= ph.pause;
    } else {
      let left = Math.max(0, dur - dtps);
      if (r.est) {
        mode = 'est';
        for (const k of EST_KEYS) { const m = Math.min(left, (r.est[k] || 0) * 60000); ph[k] = m; left -= m; }
      } else { const m = Math.min(left, (r.prep || 0) * 60000); ph.prep = m; left -= m; }
      ph.rob = left;
      // a sávhoz: előbb az előmunka, a végén a levétel, közte a robot a DTPS-sel
      let t = a;
      for (const k of ['up', 'prep']) if (ph[k]) { segs.push({ k, s: t, e: t + ph[k] }); t += ph[k]; }
      const d0 = b - ph.down - ph.pend;
      if (d0 > t) cut('rob', t, d0), (ph.rob = left);
      if (ph.pend) segs.push({ k: 'pend', s: d0, e: d0 + ph.pend });
      if (ph.down) segs.push({ k: 'down', s: b - ph.down, e: b });
      ph.dtps = dtps;
    }
    return { ...r, start: a, end: b, dur, dtps, fixIn, prep: ph.up + ph.prep + ph.down, rob: ph.rob, pend: ph.pend, pause: ph.pause, ph, segs, mode, vers };
  });
}
/** A futó teszt mostani szakasza (vagy null). */
/** A szakaszok időrendben (at: ms); a 'go' (Folytat) helyén a szünet előtti szakasz (vagy null, ha nem volt). */
export function phaseList(r) {
  let last = null;
  return (r?.phases || []).filter((x) => PHASES[x.k] || x.k === 'go').map((x) => ({ k: x.k, at: Date.parse(x.at) })).sort((x, y) => x.at - y.at)
    .map((x) => { if (x.k === 'go') return { k: last, at: x.at, go: true }; if (x.k !== 'pause') last = x.k; return x; });
}
/** A teszt órája: eltelt idő a szünetek nélkül, és hogy most áll-e. */
export function runClock(r, now = Date.now()) {
  const a = Date.parse(r.from), b = r.to ? Date.parse(r.to) : now, pl = phaseList(r);
  let pause = 0;
  pl.forEach((x, i) => { if (x.k === 'pause') { const s = Math.max(a, x.at), e = i + 1 < pl.length ? pl[i + 1].at : b; if (e > s) pause += e - s; } });
  return { ms: Math.max(0, b - a - pause), paused: !r.to && pl[pl.length - 1]?.k === 'pause' };
}
/** Most melyik szakasz megy: { k, at } (k null: Folytat után, szakasz nélkül). paused: áll az óra. */
export const phaseNow = (r) => { const pl = phaseList(r); const x = pl[pl.length - 1]; return x ? { k: x.k, at: new Date(x.at).toISOString(), go: !!x.go } : null; };
export const runningOf = (p) => (p.time || []).find((e) => e.ms === null) || null;
/** A teszt-óra megáll, ha a részre teszteredmény jön. */
function stopTest(p, part, now) {
  const e = runningOf(p);
  if (!e || e.part !== part.id || e.k !== 'test') return;
  e.ms = Math.min(RUN_CAP, Math.max(0, now.getTime() - Date.parse(e.from)));
  if (e.ms < 10000) p.time = p.time.filter((y) => y !== e);
}
/** Egy bejegyzés hossza (a futó óráé a mostanig). */
export const entryMs = (e, now = Date.now()) => (e.ms ?? Math.min(RUN_CAP, Math.max(0, now - Date.parse(e.from))));

/**
 * A Teendőim által mért programozás (a pt_list „pctime” listája: { cid, folder, program, from, ms }) a termékhez:
 * a termékmappa és a programnév alapján → { id, part, k: 'prog', v, from, ms, src: 'pc' }.
 */
export function pcEntries(p, pc) {
  const fs = new Set([p.folder, ...(p.aka || [])].map((x) => String(x || '').toLowerCase())), out = [];   // a régi mappanéven mért is
  for (const e of pc || []) {
    if (!fs.has(String(e.folder || '').toLowerCase())) continue;
    const pr = parseProgram(e.program, p.sku); if (!pr) continue;
    const part = p.parts.find((x) => x.key === pr.key); if (!part) continue;
    out.push({ id: e.cid, part: part.id, k: pr.v === 'Alap' || pr.uj ? 'prog' : 'fix', v: pr.v, from: e.from, ms: e.ms, src: 'pc' });
  }
  return out;
}
/**
 * A termék összes időbejegyzése: a kézi javítások (rész), a Teendőim DTPS-mérése (rész),
 * és a tesztek kinti ideje (part: null, k: 'rob', prep = ebből előmunka).
 */
export function timeOf(p, pc, now = Date.now()) {
  const runs = runStats(p, pc, now).flatMap((r) => [
    { id: `run-${r.id}`, part: null, k: 'rob', v: null, from: r.from, ms: r.rob + r.prep, prep: r.prep, run: r.n, src: 'run' },
    ...(r.pend ? [{ id: `runp-${r.id}`, part: null, k: 'fix', v: null, from: r.from, ms: r.pend, run: r.n, src: 'run' }] : []),
  ]);
  return [...(p.time || []).map((e) => ({ ...e, k: kindOf(e) })), ...pcEntries(p, pc), ...runs];
}

/** Összegzés (ms): { prog, fix, rob, prep, coding, all } – coding = programozás + javítás, prep = a rob-ból előmunka. */
export function timeSum(entries, now = Date.now()) {
  const t = { prog: 0, fix: 0, rob: 0 }; let prep = 0;
  for (const e of entries) { t[kindOf(e)] += entryMs(e, now); prep += e.prep || 0; }
  for (const k of Object.keys(t)) t[k] = Math.max(0, t[k]);   // a kézi levonás nem viheti 0 alá
  return { ...t, prep, coding: t.prog + t.fix, all: t.prog + t.fix + t.rob };
}

/** Verziónként (a legfrissebb elöl): [{ v, prog, fix, rob, all }]. */
export function timeByVersion(part, entries, now = Date.now()) {
  const order = part.versions.map((x) => x.v), m = new Map();
  for (const e of entries) {
    if (e.part !== part.id) continue;
    const v = e.v || 'Alap';
    if (!m.has(v)) m.set(v, []);
    m.get(v).push(e);
  }
  return [...m.entries()].map(([v, es]) => ({ v, ...timeSum(es, now) }))
    .sort((a, b) => order.lastIndexOf(b.v) - order.lastIndexOf(a.v));
}

/**
 * A Teendőim mérésének összefésülése a havi tárolóba ({ [cid]: { folder, program, from, ms } }).
 * Ugyanaz a cid újra jöhet (a futó munkamenet nő): a hosszabb marad. Visszaadja az elfogadott cid-eket.
 */
export function mergePcTime(month, items, now = new Date()) {
  const ok = [];
  for (const it of Array.isArray(items) ? items : []) {
    const cid = str(it?.cid, 64), folder = str(it?.folder, 200), program = str(it?.program, 200);
    const from = isoOf(it?.from), ms = Math.round(Number(it?.ms));
    if (!cid || !folder || !program || !from || !Number.isFinite(ms) || ms < 0) continue;
    if (Date.parse(from) > now.getTime() + 300000) continue;
    const cur = month[cid];
    month[cid] = { folder, program, from: cur?.from || from, ms: Math.min(RUN_CAP, Math.max(cur?.ms || 0, ms)) };
    ok.push(cid);
  }
  return ok;
}

// ---------- Megjelenítéshez ----------

/** Az eddig használt saját állapotok (gyors választáshoz), a leggyakoribb elöl. */
export function usedCustoms(products) {
  const m = new Map();
  for (const p of products) for (const x of p.parts) if (x.custom?.t && COLORS[x.custom.c]) {
    const key = `${x.custom.t}\u0000${x.custom.c}`; m.set(key, { t: x.custom.t, c: x.custom.c, n: (m.get(key)?.n || 0) + 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 8);
}

/** A látható részek: Tesztre vár → Javítani kell → (saját) → Kész, a kihúzottak a végén, azon belül a legutóbb változott elöl. */
export const visibleParts = (p) => p.parts.filter((x) => !x.gone && x.versions.length)
  .sort((a, b) => Number(a.mark === 'strike') - Number(b.mark === 'strike') || (STATE[a.status]?.order ?? 0) - (STATE[b.status]?.order ?? 0) || (b.updated_at || '').localeCompare(a.updated_at || ''));

/** A számolásba beleszámító részek (a kihúzottak nélkül). */
export const countedParts = (p) => visibleParts(p).filter((x) => x.mark !== 'strike');

export function summary(p) {
  const parts = countedParts(p), struck = visibleParts(p).length - parts.length;
  const c = { wait: 0, fix: 0, tweak: 0, ok: 0, auto: 0, custom: 0 }, customs = new Map();
  for (const x of parts) {
    c[STATE[x.status] ? x.status : 'wait']++;
    if (x.status === 'custom') { const s = stateOf(x), key = `${s.t}\u0000${s.c}`; customs.set(key, { t: s.t, c: s.c, color: s.color, n: (customs.get(key)?.n || 0) + 1 }); }
  }
  const last = parts.reduce((m, x) => { const t = latestOf(x)?.m || ''; return t > m ? t : m; }, '');
  return { ...c, customs: [...customs.values()], struck, parts: parts.length, done: c.ok + c.auto, complete: parts.length > 0 && c.ok + c.auto === parts.length, last: last || null };
}
export const openPoints = (part) => part.points.filter((x) => !x.done);

/** A rész infói verziónként csoportosítva, a legfrissebb verzió elöl: [{ v, notes, version }]. */
export function notesByVersion(part) {
  const order = part.versions.map((x) => x.v);
  const groups = new Map();
  for (const n of part.notes || []) { if (!groups.has(n.v)) groups.set(n.v, []); groups.get(n.v).push(n); }
  for (const v of order) if (!groups.has(v)) groups.set(v, []);
  const rank = (v) => { const i = order.lastIndexOf(v); return i < 0 ? -1 : i; };
  return [...groups.entries()].sort((a, b) => rank(b[0]) - rank(a[0]))
    .map(([v, notes]) => ({ v, notes, version: [...part.versions].reverse().find((x) => x.v === v) || null }));
}

/** Cím a helyi Központ „Megnyitás DTPS-ben” oldalához (a gépen fut, localhost). */
// ---------- Termékcsoport (Alex, 2026. dec. 11.) ----------
// Egy DTPS mappa = egy csoport, benne több termék (pl. „3100.611-610 R” → 3100.0611 jobbos, 3100.0610 balos).
// A DTPS-ben nem kell termékenként új mappa: a programnévben lévő szám dönt (3100_0611 R → 3100.0611,
// 3100_0610-11 Tarcsa → mindkettő = közös). Alex az oldalon átírhat mindent: termékek, jelzők, besorolás.
const subBase = (sku) => (String(sku || '').match(/^(\d{3,5})(?=\D|$)/) || [])[1] || null;
/** A programnévben lévő termékszámok: „3100_0610-11 Tarcsa” → ['0610', '0611']. */
export function subNums(name, base) {
  if (!base) return [];
  const out = [];
  const re = new RegExp(`(?:^|\\D)${base}[._\\-\\s]+(\\d{3,4})(?:-(\\d{1,4}))?(?!\\d)`, 'g');
  for (const m of String(name || '').matchAll(re)) {
    out.push(m[1]);
    if (m[2]) out.push(m[2].length >= m[1].length ? m[2] : m[1].slice(0, m[1].length - m[2].length) + m[2]);
  }
  return [...new Set(out)];
}
export const COMMON_TAG = 'mindkettő';
/**
 * A termék csoportja: null, ha egy termék (nincs bontás). Különben
 * { subs: [{ id, sku, tag, c, parts }], common: [részek], commonTag, auto }.
 * p.subs (Alex mentette) felülírja a névből kitaláltat; part.sub ('common' vagy egy termék id-je) a besorolást.
 */
export function groupOf(p) {
  if (!p) return null;
  const parts = visibleParts(p), base = subBase(p.sku);
  const nums = new Map(parts.map((x) => [x.id, subNums(x.name, base)]));
  let subs;
  if (Array.isArray(p.subs)) subs = p.subs;
  else {
    const all = [...new Set([...nums.values()].flat())].sort();
    if (all.length < 2) return null;
    subs = all.map((n) => ({ id: `n${n}`, sku: `${base}.${n}`, tag: '', c: null }));
  }
  // Alex (dec. 11.): saját jelölés a programnak (pl. „csak teszt”) – külön szürke csoport, nem termék, nem számol darabot
  const others = [];
  for (const x of parts) if (/^x:/.test(x.sub || '')) { const o = others.find((y) => y.id === x.sub); if (o) o.parts.push(x); else others.push({ id: x.sub, sku: x.sub.slice(2), tag: '', parts: [x] }); }
  if (!subs.length && !others.length) return null;
  const out = subs.map((x) => ({ ...x, parts: [] })), common = [];
  const byNum = (n) => out.find((x) => x.id === `n${n}` || String(x.sku).replace(/\s/g, '').endsWith(`.${n}`));
  for (const x of parts) {
    if (/^x:/.test(x.sub || '')) continue;
    let sid = x.sub || null;
    if (!sid) { const hit = [...new Set(nums.get(x.id).map(byNum).filter(Boolean))]; sid = hit.length === 1 ? hit[0].id : 'common'; }
    (out.find((y) => y.id === sid)?.parts || common).push(x);
  }
  return { subs: out, common, others, commonTag: p.common_tag ?? COMMON_TAG, auto: !Array.isArray(p.subs) };
}
/** A rész (program) melyik termékhez tartozik a csoportban: a termék id-je, 'common', vagy null (nincs csoport). */
export function subOfPart(p, partId, g = groupOf(p)) {
  if (!g) return null;
  return [...g.subs, ...g.others].find((x) => x.parts.some((y) => y.id === partId))?.id || 'common';
}

export const dtpsLink = (p, ver) => `http://localhost:47801/dtps.html#t=${encodeURIComponent(p.folder)}&p=${encodeURIComponent(ver.dir)}`;
