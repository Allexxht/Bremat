// =====================================================================
// Robot napló – közös logika (a böngésző és a szerver is ezt tölti, mint a
// gyartas.js-t). 1. változat (2026. december 9., Alex).
//
// Honnan jön az adat: a robot (Panasonic TM-2000 WGH4, G4 vezérlő) minden nap
// 14:45-kor backupot csinál (Scheduled backup), pénteken Alex a pendanton
// „data transport → ALL”-lal pendrive-ra teszi, a pendrive-ot bedugja a gépbe,
// a Teendőim magától feltölti (rb_up). Egy backupból 4 fájl kell:
//
//   Management_Data\MGR_TIME.RD4              – a backup ideje
//   Maintenance_Data\MNT_ACCUMULATED_TIME.RD4 – Power ON / Running / Arc ON számlálók
//   Management_Data\MGR_ERROR_ALARM.RD4       – hibanapló (4 lista × 100 körkörös)
//   Function_Data\FUNC_VARIABLE.RD4           – változók (GI0050 = darabszámláló)
//
// A formátumokat 2026. dec. 9-én Alex backupjaiból fejtettük vissza és a pendant
// kijelzőjével igazoltuk (Running, Arc ON tizedmásodpontosan egyezett). Ami nem
// igazolt: a GI érték bájtsorrendje (mindkettőt nézzük, lásd parseVars).
//
// Két backup KÜLÖNBSÉGE = mennyit ment a robot a kettő között (egy nap, ha naponta van).
// A hibakódok jelentését nem találjuk ki: csak a kódot mutatjuk (a jelentés a pendanton van).
// =====================================================================

export class RbError extends Error {}
const fail = (m) => { throw new RbError(m); };

/** base64 → Uint8Array (böngésző, Worker és Node 16+ is tudja az atob-ot) */
export function b64(s) {
  if (typeof s !== 'string' || !s) return null;
  let bin; try { bin = atob(s); } catch { fail('Hibás fájl (base64)'); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const u16be = (d, o) => (d[o] << 8) | d[o + 1];
const u16le = (d, o) => d[o] | (d[o + 1] << 8);
const u32le = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
const u32be = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
const p2 = (n) => String(n).padStart(2, '0');
/** helyi (robot) idő szövegként: 2026-12-09T14:45:00 */
const lt = (y, mo, d, h, mi, s) => `${y}-${p2(mo)}-${p2(d)}T${p2(h)}:${p2(mi)}:${p2(s)}`;
const okDate = (y, mo, d, h, mi, s) => y >= 2020 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h <= 23 && mi <= 59 && s <= 59;
function cstr(d, from, to) {
  let s = '';
  for (let i = from; i < to && d[i]; i++) s += String.fromCharCode(d[i]);
  return s;
}

/** MGR_TIME.RD4 (20 bájt): 00 00 00 10, utána BE uint16: év, hó, hét napja, nap, óra, perc, mp, ms */
export function parseBackupTime(d) {
  if (!d || d.length < 18) fail('Hibás MGR_TIME');
  const y = u16be(d, 4), mo = u16be(d, 6), day = u16be(d, 10), h = u16be(d, 12), mi = u16be(d, 14), s = u16be(d, 16);
  if (!okDate(y, mo, day, h, mi, s)) fail('Hibás MGR_TIME (dátum)');
  return lt(y, mo, day, h, mi, s);
}

/**
 * MNT_ACCUMULATED_TIME.RD4 (231 bájt): 14–20 a számlálás kezdete (év LE, hó, nap, óra, perc, mp),
 * utána uint32 LE, 0,1 mp egységben: @22 Power ON, @26 Running, @30 Arc ON. Vissza: másodpercben.
 */
export function parseAccum(d) {
  if (!d || d.length < 34) fail('Hibás MNT_ACCUMULATED_TIME');
  const y = u16le(d, 14);
  const since = okDate(y, d[16], d[17], d[18], d[19], d[20]) ? lt(y, d[16], d[17], d[18], d[19], d[20]) : null;
  return { since, pon: u32le(d, 22) / 10, run: u32le(d, 26) / 10, arc: u32le(d, 30) / 10 };
}

/** A hibanapló listái (a rekord 5. bájtja). */
export const RB_KINDS = {
  err: { t: 'Hiba', s: 'E-kódok', c: '#d1342f' },
  weld: { t: 'Hegesztési hiba', s: 'E7xxx', c: '#e8631c' },
  alarm: { t: 'Alarm', s: 'A-kódok', c: '#7b3fe4' },
  warn: { t: 'Figyelmeztetés', s: 'W-kódok', c: '#c27c00' },
  other: { t: 'Egyéb', s: '', c: '#6b7280' },
};
const KIND_OF = { 0x29: 'err', 0x2b: 'weld', 0x2c: 'alarm', 0x2d: 'warn' };
const REC = 143;
/**
 * MGR_ERROR_ALARM.RD4: 143 bájtos rekordok. 5: lista, 21: betű, 22–23: szám (LE),
 * 30–36: idő (év LE, hó, nap, óra, perc, mp – a robot órája), 54–85: program („Pt:”/„T:” előtaggal),
 * 86-tól: lépés (P123, GP100:GP_HOME…). Az üres rekordot (év 0) kihagyjuk.
 */
export function parseAlarm(d) {
  if (!d || d.length < REC) fail('Hibás MGR_ERROR_ALARM');
  const out = [];
  for (let o = 0; o + REC <= d.length; o += REC) {
    const y = u16le(d, o + 30);
    if (!okDate(y, d[o + 32], d[o + 33], d[o + 34], d[o + 35], d[o + 36])) continue;
    const letter = String.fromCharCode(d[o + 21]);
    if (!/[A-Z]/.test(letter)) continue;
    const code = letter + String(u16le(d, o + 22)).padStart(4, '0');
    const raw = cstr(d, o + 54, o + 86);
    const pm = raw.match(/^([A-Za-z]{1,2}):(.*)$/);
    out.push({
      k: KIND_OF[d[o + 5]] || 'other', code,
      t: lt(y, d[o + 32], d[o + 33], d[o + 34], d[o + 35], d[o + 36]),
      prog: clean(pm ? pm[2] : raw, 40), step: clean(cstr(d, o + 86, o + REC), 40),
    });
  }
  return out.sort((a, b) => a.t.localeCompare(b.t));
}
const clean = (s, max) => String(s || '').replace(/[^\x20-\x7e]/g, '').trim().slice(0, max);

/** A változók típusai (a rekord első 2 bájtja). */
const VTYPE = { 0x1a: 'GB', 0x1b: 'GI', 0x1c: 'GL', 0x1d: 'GR', 0x1e: 'GA', 0x1f: 'GD', 0x20: 'GT', 0x21: 'GP' };
/**
 * FUNC_VARIABLE.RD4: rekordok egymás után: BE uint32 hossz (L), utána L bájt:
 * típus (2), sorszám (3, 0-tól), névhossz (2), …, név (10–29), érték (30-tól), ellenőrző bájt.
 * Csak a GI változókat adjuk vissza: { gi: { '50': 3 }, names: { '98': 'Counter MTC' } } – a 0 értékű,
 * át nem nevezett GI-k kimaradnak. A GI érték 2 bájt, előjeles LE (IGAZOLVA dec. 9.: pendant 3 → 03 00 03 00; a második 2 bájt ugyanaz).
 */
export function parseVars(d) {
  if (!d || d.length < 8) fail('Hibás FUNC_VARIABLE');
  const gi = {}, names = {};
  for (let o = 0, guard = 0; o + 4 <= d.length && guard < 20000; guard++) {
    const L = u32be(d, o);
    if (L < 31 || o + 4 + L > d.length) break;
    const r = o + 4, type = u16be(d, r);
    if (type === 0x47) break;
    if (VTYPE[type] === 'GI' && L >= 35) {
      const n = String(((d[r + 2] << 16) | (d[r + 3] << 8) | d[r + 4]) + 1);
      const name = cstr(d, r + 10, r + 30).trim();
      const v = gi16(u16le(d, r + 30));
      if (v) gi[n] = v;
      if (name && !/^G[A-Z]\d{4}$/.test(name)) names[n] = clean(name, 20);
    }
    o += 4 + L;
  }
  return { gi, names };
}

/** Egy backup a 4 fájlból (base64). Vissza a tárolandó összefoglaló + a hibák. */
export function parseBackup(files, name = '') {
  if (!files || typeof files !== 'object') fail('Hiányzó fájlok');
  const at = parseBackupTime(b64(files.time));
  const acc = parseAccum(b64(files.accum));
  const errs = files.alarm ? parseAlarm(b64(files.alarm)) : [];
  const vars = files.vars ? parseVars(b64(files.vars)) : { gi: {}, names: {} };
  return { b: { id: at.replace(/\D/g, '').replace(/^(\d{8})(\d{6})$/, '$1_$2'), at, name: clean(name, 80), ...acc, gi: vars.gi, names: vars.names }, errs };
}
/** Egy hiba kulcsa a duplikátumok kiszűréséhez (ugyanaz a hiba több backupban is benne van). */
export const errKey = (e) => `${e.k}|${e.t}|${e.code}|${e.prog}|${e.step}`;

// ---------- Időszakok: két egymás utáni backup különbsége ----------

/** A robot napját így soroljuk (Alex, dec. 9.): gyártott / csak be volt kapcsolva / ki volt kapcsolva. */
export const DAY_STATES = {
  prod: { t: 'Gyártás', s: 'ment a robot', c: '#1f9d55' },
  on: { t: 'Csak bekapcsolva', s: 'nem hegesztett érdemben', c: '#c27c00' },
  off: { t: 'Nem ment', s: 'ki volt kapcsolva / nincs mentés', c: '#9aa3b2' },
};
export const PROD_RUN = 300;   // legalább 5 perc futás (vagy 1 perc ív) = gyártási nap
export const PROD_ARC = 60;
export function classify(p) {
  if (p.run >= PROD_RUN || p.arc >= PROD_ARC) return 'prod';
  if (p.pon >= 60) return 'on';
  return 'off';
}
/** A GI előjeles 16 bites egész. A dec. 9. előtti mentésekben 4 bájtot olvastunk (3 → 196611): az alsó 2 bájt az érték. */
export function gi16(v) {
  const x = Number(v) || 0;
  return x >= -32768 && x <= 32767 ? x : ((x & 0xffff) << 16) >> 16;
}
const delta = (b, a) => (b >= a ? b - a : b);   // ha a számláló lenullázódott: az új érték
/**
 * backups: [{ at, pon, run, arc, gi }] → időszakok [{ from, to, days, pon, run, arc, gi: {n: db}, st }]
 * from/to a robot helyi ideje. Az első backup csak kiindulópont.
 */
export function rbPeriods(backups) {
  const list = (backups || []).filter((b) => b && b.at).slice().sort((a, b) => a.at.localeCompare(b.at));
  const out = [];
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1], b = list[i];
    if (b.at === a.at) continue;
    const gi = {};
    for (const n of new Set([...Object.keys(a.gi || {}), ...Object.keys(b.gi || {})])) {
      const x = delta(gi16((b.gi || {})[n]), gi16((a.gi || {})[n]));
      if (x > 0) gi[n] = x;
    }
    const p = { from: a.at, to: b.at, days: dayDiff(a.at, b.at), pon: delta(b.pon, a.pon), run: delta(b.run, a.run), arc: delta(b.arc, a.arc), gi };
    p.st = classify(p);
    out.push(p);
  }
  return out;
}
const dayOf = (t) => t.slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(dayOf(b) + 'T00:00:00Z') - Date.parse(dayOf(a) + 'T00:00:00Z')) / 86400000);
const addDay = (ymd, n) => { const x = new Date(ymd + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/**
 * Napok sora [start, end) között (ymd): minden naphoz az az időszak, amelyik aznap ért véget
 * (a napi backup napja). Ahol nincs backup: 'off' (vagy „nincs adat”, ha a legelső backup előtt van).
 * Ha egy időszak több napot fog át (pl. kedden nem volt bekapcsolva), az a végén lévő napra kerül, multi: true.
 */
export function rbDays(periods, start, end, first = null, last = null) {
  const byDay = new Map();
  for (const p of periods) byDay.set(dayOf(p.to), p);
  const out = [];
  const weekdayGap = (p) => { for (let i = 1; i < p.days; i++) { const w = new Date(addDay(dayOf(p.from), i) + 'T00:00:00Z').getUTCDay(); if (w !== 0 && w !== 6) return true; } return false; };
  for (let d = start; d < end; d = addDay(d, 1)) {
    const p = byDay.get(d);
    // több nap egyben: csak akkor jelöljük, ha hétköznap is kimaradt (a hétvége a hétfőhöz tartozik, az természetes)
    if (p) out.push({ d, st: p.st, p, multi: p.days > 1 && weekdayGap(p) });
    else out.push({ d, st: (first && d <= dayOf(first)) || (last && d > dayOf(last)) ? 'none' : 'off', p: null, multi: false });
  }
  return out;
}

/**
 * Túlóra (Alex, dec. 9.): a backup 14:45-kor megy, ami utána fut (túlóra), a következő mentésbe kerül.
 * Ezért a két mentés közötti időszakot szétosztjuk a naptári napokra a „nyomok” szerint: Gyártás kísérő
 * hegesztés-szakaszai, Robot programok tesztjei, a hibanapló időpontjai. Nyom nélkül marad a mentés napján (mint eddig).
 * Futás, ív, darab a nyomok arányában; bekapcsolva-idő a nyomok + a műszak (6–15, hétköznap) arányában.
 * ev: [{ from, to }] ms. Vissza: napi időszakok (a rbPeriods formájában, napra összeadva), est: true = becsült szétosztás.
 */
export const EV_ERR_MS = 5 * 60000;   // egy hiba ±5 perc „robot ment” nyom
export function rbEvidence({ errs = [], segs = [] } = {}) {
  const ev = [];
  for (const x of segs) if (x && x.to > x.from) ev.push({ from: x.from, to: x.to });
  for (const e of errs) {
    if (!e || e.k === 'warn' || e.k === 'other') continue;
    const t = localMs(e.t); if (Number.isFinite(t)) ev.push({ from: t - EV_ERR_MS, to: t + EV_ERR_MS });
  }
  return ev.sort((a, b) => a.from - b.from);
}
const ovl = (ev, a, b) => ev.reduce((acc, x) => acc + Math.max(0, Math.min(x.to, b) - Math.max(x.from, a)), 0);
/** Egész darabszám szétosztása arányosan, az összeg pontosan megmarad (legnagyobb maradék). */
function splitInt(n, shares) {
  const raw = shares.map((f) => n * f), out = raw.map(Math.floor);
  let left = n - out.reduce((a, x) => a + x, 0);
  raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}
export const SPLIT_MAX_DAYS = 7;
/**
 * Hosszú kimaradás (Alex, dec. 9.: a júl. 10-i backup után a júl.–dec. futás a mai napra került): 7 napnál hosszabb
 * időszakot nem teszünk egy napra, és nem osztunk szét a ritka nyomokra – külön sorban látszik („napokra nem bontható”).
 */
export const rbLong = (periods) => (periods || []).filter((p) => p.days > SPLIT_MAX_DAYS);
export function rbSplit(periods, ev = []) {
  const byDay = new Map();
  const put = (d, p, f, fp, gi, est, days) => {
    const cur = byDay.get(d) || { from: p.from, to: p.to, days: 0, pon: 0, run: 0, arc: 0, gi: {}, est: false };
    if (p.from < cur.from) cur.from = p.from;
    if (p.to > cur.to) cur.to = p.to;
    cur.days = Math.max(cur.days, days);
    cur.run += p.run * f; cur.arc += p.arc * f; cur.pon += p.pon * fp;
    for (const [n, x] of Object.entries(gi)) if (x) cur.gi[n] = (cur.gi[n] || 0) + x;
    cur.est = cur.est || est;
    byDay.set(d, cur);
  };
  for (const p of periods) {
    const d0 = dayOf(p.from), d1 = dayOf(p.to), a = localMs(p.from), b = localMs(p.to);
    const days = [];
    if (p.days > SPLIT_MAX_DAYS) continue;   // hosszú kimaradás: nem egy nap munkája → rbLong, külön sor
    if (d0 !== d1 && ev.length) {
      for (let d = d0; d <= d1; d = addDay(d, 1)) {
        const s = Math.max(a, localMs(`${d}T00:00:00`)), e = Math.min(b, localMs(`${addDay(d, 1)}T00:00:00`));
        const wd = new Date(d + 'T00:00:00Z').getUTCDay();
        const shift = wd === 0 || wd === 6 ? 0 : Math.max(0, Math.min(e, localMs(`${d}T15:00:00`)) - Math.max(s, localMs(`${d}T06:00:00`)));
        days.push({ d, w: ovl(ev, s, e), shift });
      }
    }
    const W = days.reduce((acc, x) => acc + x.w, 0);
    if (!W) { put(d1, p, 1, 1, p.gi, false, p.days); continue; }
    const used = days.filter((x) => x.w);
    const S = days.reduce((acc, x) => acc + x.shift + x.w, 0);
    const parts = Object.fromEntries(Object.entries(p.gi).map(([n, x]) => [n, splitInt(x, used.map((y) => y.w / W))]));
    const est = used.length > 1;
    // a bekapcsolva-idő a nyom nélküli (de műszakos) napra is jut
    for (const x of days) {
      const i = used.indexOf(x), f = x.w / W, fp = S ? (x.shift + x.w) / S : f;
      if (!f && !fp) continue;
      put(x.d, p, f, fp, i < 0 ? {} : Object.fromEntries(Object.entries(parts).map(([n, arr]) => [n, arr[i]])), est || x.d !== d1, 1);
    }
  }
  return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, x]) => {
    const r = Math.round;
    const p = { ...x, to: dayOf(x.to) === d ? x.to : `${d}T23:59:59`, pon: r(x.pon * 10) / 10, run: r(x.run * 10) / 10, arc: r(x.arc * 10) / 10 };
    if (p.days > 1 && dayOf(p.from) < d && p.est) p.days = 1;
    p.st = classify(p);
    return p;
  });
}

/** Hibák időszakra (ymd [start, end)), listánként és kódonként. */
export function errStats(errs, start, end) {
  const list = (errs || []).filter((e) => e.t >= start && e.t < end);
  const by = { err: 0, weld: 0, alarm: 0, warn: 0, other: 0 };
  const codes = new Map(), progs = new Map();
  for (const e of list) {
    by[e.k] = (by[e.k] || 0) + 1;
    const c = codes.get(e.code) || { code: e.code, k: e.k, n: 0, last: '' };
    c.n++; if (e.t > c.last) c.last = e.t; codes.set(e.code, c);
    if (e.prog) {
      const key = `${e.prog}|${e.step}`;
      const x = progs.get(key) || { prog: e.prog, step: e.step, n: 0, codes: new Set() };
      x.n++; x.codes.add(e.code); progs.set(key, x);
    }
  }
  const sort = (m) => [...m.values()].sort((a, b) => b.n - a.n);
  return { list, by, stops: by.err + by.weld + by.alarm, codes: sort(codes), progs: sort(progs).map((x) => ({ ...x, codes: [...x.codes] })) };
}

/** Összesítés időszakra (ymd [start, end)): az ott VÉGZŐDŐ időszakokból. */
export function rbStats(periods, errs, start, end) {
  const ps = periods.filter((p) => dayOf(p.to) >= start && dayOf(p.to) < end);
  const s = { pon: 0, run: 0, arc: 0, pieces: 0, gi: {}, prodDays: 0, onDays: 0, periods: ps.length, prodPon: 0 };
  for (const p of ps) {
    s.pon += p.pon; s.run += p.run; s.arc += p.arc;
    if (p.st === 'prod') { s.prodDays++; s.prodPon += p.pon; } else if (p.st === 'on') s.onDays++;
    for (const [n, x] of Object.entries(p.gi)) { s.gi[n] = (s.gi[n] || 0) + x; s.pieces += x; }
  }
  s.util = s.prodPon ? s.run / s.prodPon : 0;   // a gyártási napokon a bekapcsolt idő hány %-a futás
  s.arcPct = s.run ? s.arc / s.run : 0;          // a futásból mennyi az ív (a többi mozgás, levegőben)
  s.errs = errStats(errs, start, end);
  return s;
}

// ---------- Összekötés a többi oldallal ----------

/** Programnév összehasonlításhoz: előtag, R001_, .rp4 (akár csonka) le, csak betű+szám. */
export function normProg(s) {
  return String(s || '').trim().replace(/^[A-Za-z]{1,2}:/, '').replace(/^R\d{3}_/i, '').replace(/\.r?p?4?$/i, '')
    .toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}
/** A robot a programnevet 31 karakterre vágja (előtaggal együtt) → hosszú névnél elég az eleje. */
export function progMatch(errProg, dir) {
  const a = normProg(errProg), b = normProg(dir);
  if (!a || !b) return false;
  return a === b || (String(errProg).length >= 26 && b.startsWith(a));
}
/** Egy termék (Robot programok) hibái részenként és verziónként: [{ part, key, v, dir, n, codes, steps }] */
export function errsForProduct(p, errs) {
  const out = [];
  for (const part of p.parts || []) {
    if (part.gone) continue;
    for (const v of part.versions || []) {
      const list = (errs || []).filter((e) => e.prog && progMatch(e.prog, v.dir || v.file));
      if (!list.length) continue;
      const st = errStats(list, '0000', '9999');
      out.push({ part: part.name || part.key, key: part.key, v: v.v, dir: v.dir, n: list.length, stops: st.stops, codes: st.codes, steps: st.progs, last: list[list.length - 1].t });
    }
  }
  return out;
}

// --- Budapest idő ↔ ms (a Gyártás kísérő ms-ban számol, a robot helyi időben) ---
let bpFmt = null;
function bpOffset(t) {
  bpFmt ||= new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Budapest', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(bpFmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
}
/** robot helyi idő („2026-12-09T14:45:00”) → ms */
export function localMs(s) {
  const u = Date.parse(String(s).slice(0, 19) + 'Z');
  if (!Number.isFinite(u)) return NaN;
  return u - bpOffset(u - bpOffset(u));
}

/**
 * Egy gyártás robot-adatai: hibák a gyártás ideje alatt (pontos), futás/ív a napi
 * backupokból (BECSLÉS: az időszak futása a gyártások hegesztés-idejének arányában),
 * darab a termék GI számlálójából (ha be van állítva).
 * segsOf(g) → [{ k, from, to }] ms (gyStats().segs); gyList: az összes gyártás (az arányhoz).
 */
export function rbForGy(g, { periods, errs, gyList, segsOf, giOf }) {
  const heg = (x) => segsOf(x).filter((s) => s.k === 'heg');
  const mine = heg(g);
  const segs = segsOf(g);
  if (!segs.length) return null;
  const from = Math.min(...segs.map((s) => s.from)), to = Math.max(...segs.map((s) => s.to));
  const ov = (list, a, b) => list.reduce((acc, s) => acc + Math.max(0, Math.min(s.to, b) - Math.max(s.from, a)), 0);
  let run = 0, arc = 0, pieces = 0, est = false, covered = false;
  const gi = giOf(g) || [];   // a termék darabot záró GI-i
  for (const p of periods) {
    const a = localMs(p.from), b = localMs(p.to);
    if (!(b > from && a < to)) continue;
    covered = true;
    const my = ov(mine, a, b); if (!my) continue;
    const all = (gyList || []).reduce((acc, x) => acc + ov(heg(x), a, b), 0) || my;
    const share = my / all;
    if (share < 1) est = true;
    run += p.run * share; arc += p.arc * share;
    for (const n of gi) if (p.gi[n]) pieces += Math.round(p.gi[n] * share);
  }
  const list = (errs || []).filter((e) => { const t = localMs(e.t); return t >= from && t <= to; });
  return { covered, run, arc, pieces, gi, est, errs: errStats(list, '0000', '9999') };
}

/**
 * Darab termékenként (Alex, dec. 9.): egy terméknek több programja lehet (0611 R, 0610 L, a közös Tárcsa),
 * mindegyiknek saját GI számlálója. Ami „zárja a darabot” (fin, pl. a Tárcsa – az fut utoljára), az a kész darab;
 * a többi csak lépés (látszik, ha valami félbemaradt). Ha egyik sincs megjelölve: minden GI kész darab.
 * counts: { '50': 6, … }, gi: a beállítás ({ '50': { pid, label, min, fin } }).
 * Vissza: [{ pid, label, done, steps: [{ n, label, count, fin }], min }] – a hozzá nem rendelt GI-k is (pid: null).
 */
export function rbPieces(counts, gi = {}) {
  const groups = new Map();
  for (const n of new Set([...Object.keys(counts || {}), ...Object.keys(gi || {})])) {
    const m = gi[n] || {}, count = (counts || {})[n] || 0;
    if (!count && !gi[n]) continue;
    const key = m.pid || `gi${n}`;
    const g = groups.get(key) || { pid: m.pid || null, label: '', done: 0, steps: [], min: 0 };
    g.steps.push({ n, label: m.label || `GI${String(n).padStart(4, '0')}`, count, fin: !!m.fin, min: m.min || 0 });
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => {
    const fin = g.steps.some((x) => x.fin) ? g.steps.filter((x) => x.fin) : g.steps;
    g.done = fin.reduce((a, x) => a + x.count, 0);
    // változatok (Alex, dec. 9.: egy mappában jobbos + balos, eleje + hátulja): több záró GI = több külön számolt darab
    g.vars = fin.length > 1 ? fin.map((x) => ({ n: x.n, label: x.label, count: x.count })).sort((a, b) => Number(a.n) - Number(b.n)) : null;
    g.saved = fin.reduce((a, x) => a + x.count * x.min, 0);   // kézi perc a kész darabokra
    g.steps.sort((a, b) => Number(a.n) - Number(b.n));
    return g;
  }).sort((a, b) => b.done - a.done);
}
/**
 * GI szám a DTPS termékmappa nevéből (Alex, dec. 9.: a PC toolban a mappa neve végén „GI-2”):
 * „3100.0120 - Kontener eleje hatulja GI-2” → 2 (= GI0002). Nincs benne: null.
 */
export function giFromFolder(folder) {
  const m = String(folder || '').match(/(?:^|[\s_\-(])GI[\s_\-]?0*(\d{1,4})(?![\d.])/i);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 9999 ? n : null;
}
/**
 * A GI beállítás a mappanevekkel kiegészítve: a mappanév GI-je (auto: true) a terméké, darabot zár.
 * A kézi sor nyer (Alex, dec. 9.: „lehessen szerkeszteni”): ha a szám már kézzel ki van osztva, vagy a terméknek
 * van kézi, darabot záró sora (pl. átszámozta), a mappanév nem írja felül. Az auto sor eltűnik, ha a mappanévből kikerült a GI.
 * Vissza: új objektum (a bemenetet nem módosítja).
 */
export function giAuto(products, gi = {}) {
  const out = {};
  for (const [n, x] of Object.entries(gi || {})) if (x && !x.auto) out[n] = { ...x };
  const manualPid = new Set(Object.values(out).filter((x) => x.fin).map((x) => x.pid).filter(Boolean));   // kézzel zárt darab: a mappanév nem kell
  for (const p of products || []) {
    if (!p || p.gone || manualPid.has(p.id)) continue;
    const n = giFromFolder(p.folder);
    if (!n || out[n]) continue;
    const cur = (gi || {})[n];
    out[n] = cur && cur.auto && cur.pid === p.id ? { ...cur } : { pid: p.id, label: '', min: null, fin: true, auto: true };
  }
  return out;
}
/** Két GI beállítás ugyanaz-e (a mentés elkerüléséhez). */
export function giSame(a, b) {
  const f = (g) => JSON.stringify(Object.keys(g || {}).sort().map((n) => { const x = g[n] || {}; return [n, x.pid || null, x.label || '', x.min ?? null, !!x.fin, !!x.auto]; }));
  return f(a) === f(b);
}
/**
 * Kézi darabjavítás (Alex, dec. 9.: a tesztfutások ne számítsanak): adj = [{ d: 'ÉÉÉÉ-HH-NN', n: '1', v: -3 }].
 * A napi időszakokhoz adjuk (ha aznap nincs, új üres nap). Vissza: új lista.
 */
export function rbApplyAdj(daily, adj) {
  if (!Array.isArray(adj) || !adj.length) return daily;
  const byDay = new Map((daily || []).map((p) => [dayOf(p.to), { ...p, gi: { ...p.gi } }]));
  for (const a of adj) {
    if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a.d) || !a.v) continue;
    const p = byDay.get(a.d) || { from: `${a.d}T00:00:00`, to: `${a.d}T23:59:59`, days: 1, pon: 0, run: 0, arc: 0, gi: {}, st: 'off' };
    p.gi[a.n] = (p.gi[a.n] || 0) + a.v;
    p.adj = (p.adj || 0) + a.v;
    byDay.set(a.d, p);
  }
  return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, p]) => p);
}
/** A termék darabot záró GI-i (a Gyártás kísérőhöz). */
export function finGis(pid, gi = {}) {
  const mine = Object.entries(gi).filter(([, m]) => m.pid === pid);
  const fin = mine.filter(([, m]) => m.fin);
  return (fin.length ? fin : mine).map(([n]) => n);
}

/**
 * Kopóalkatrészek: ívidő a legutóbbi csere óta. checks: a Valk lapok (check_date, parts: [{ key, n }]),
 * periods: két mentés közti szakaszok (rbPeriods), ev: nyomok (rbEvidence) a túlóra-bontáshoz.
 * A csere napján vagy utána induló szakasz teljesen számít; a cserén átnyúló rövid szakaszból csak a
 * csere napjától (rbSplit szerint); a hosszú (> SPLIT_MAX_DAYS) átnyúló szakasz nem bontható → unk, külön jelezzük
 * (Alex, dec. 9.: júl. 10. → dec. 9. mentés, dec. 7-i csere, azóta nem hegesztett, mégis 59 p jött).
 */
export function wearSince(checks, periods, keys, ev = []) {
  const ps = (periods || []).filter((p) => p && p.from && p.to).slice().sort((a, b) => a.from.localeCompare(b.from));
  if (!ps.length) return [];
  return keys.map((key) => {
    const c = (checks || []).filter((x) => (x.parts || []).some((p) => p.key === key)).sort((a, b) => String(b.check_date).localeCompare(String(a.check_date)))[0];
    if (!c) return { key, date: null, arc: null };
    const cd = String(c.check_date).slice(0, 10);
    let arc = 0, unk = null, any = false;
    for (const p of ps) {
      const d0 = dayOf(p.from), d1 = dayOf(p.to);
      if (d1 < cd || (d1 === cd && d0 < cd)) continue;   // a csere napi mentéstől mérünk
      any = true;
      if (d0 >= cd) { arc += p.arc; continue; }
      if (p.days > SPLIT_MAX_DAYS) { unk = { from: p.from, to: p.to, arc: p.arc }; continue; }
      for (const x of rbSplit([p], ev)) if (dayOf(x.to) >= cd) arc += x.arc;
    }
    if (!any) return { key, date: cd, arc: null, wait: true };
    const out = { key, date: cd, arc: Math.round(arc * 10) / 10 };
    if (unk) out.unk = unk;
    if (cd < dayOf(ps[0].from)) out.first = true;   // a csere az első mentés előtt volt: csak onnan mérünk
    return out;
  });
}

/** Megtérülés: a robot ára / a havi átlagos megtakarítás. Ha valami hiányzik: null. */
export function payback({ price, wage, savedMin, months }) {
  if (!(price > 0) || !(wage > 0) || !(months > 0)) return null;
  const savedFt = (savedMin / 60) * wage;
  const perMonth = savedFt / months;
  return { savedFt, perMonth, months: perMonth > 0 ? price / perMonth : null };
}
