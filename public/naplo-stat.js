// =====================================================================
// Munkanapló statisztika – közös, tiszta logika (a /naplo/ oldal tölti,
// a tesztek is ezt használják). 1. változat: 2026. december 3., Alex kérése.
//
// A statisztika 2026. november 5-től (45. hét csütörtök) mér – Alex kérése.
// Bemenet: napi összesítők { date, work, over } (ms, a napló tlStats-ából),
// és azok a napok, ahol volt bejegyzés. Ebből: munkanapok, hiányzó napok,
// havi / éves túlóra.
//
// Túlóra-egyenleg (KÉSŐBB, csak a terv): hó végi döntés `ot/<YYYY-MM>`
// { month, over (pillanatkép, ms), choice: 'pay' | 'bank', at, by }, kivett
// szabadnap `off/<YYYY-MM-DD>` { date, hours (alap 8) }. Tarsoly = Σ 'bank'
// hónapok túlórája − Σ kivett szabadnap. A 'pay' hónap nem kerül a tarsolyba,
// de a havi statisztika (ami mindig a mért időből számol) nem változik.
// =====================================================================

export const STAT_FROM = '2026-11-05';
// Túlóra (Alex, 2026. dec. 3.): csak 2026. december 1-től számít, és csak ha legalább 10 perc –
// akkor viszont egészben (15:50-ig maradtál → 50 p, 16:00-ig → 1 ó; 15:08 → nem túlóra).
export const OT_FROM = '2026-12-01';
export const OT_MIN_MS = 10 * 60000;
// Kerekítés (Alex, 2026. dec. 3.): naponta a legközelebbi 10 percre – 1 ó 2 p → 1 ó, 1 ó 7 p → 1 ó 10 p
// (5 percnél felfelé). Így a havi és az éves összeg is kerek.
export const OT_ROUND_MS = 10 * 60000;
export const otRule = (overMs, ymd) => (ymd < OT_FROM || overMs < OT_MIN_MS ? 0 : Math.round(overMs / OT_ROUND_MS) * OT_ROUND_MS);
// Túlóra forintban: órabér × óra × (1 + pótlék%). Az órabér csak az eszközön van (a repó nyilvános).
export const OT_PREMIUM_PCT = 50;   // Mt. 143. § (1): rendkívüli munkaidőre 50% bérpótlék (pihenőnapon 100%)
export const otPay = (overMs, wage, pct = OT_PREMIUM_PCT) => (wage > 0 ? Math.round((overMs / 3600000) * wage * (1 + (pct || 0) / 100)) : 0);
export const MIN_WORK_MS = 60000;   // ennyi mért munka alatt a nap „nem voltam bent”

const toDate = (ymd) => new Date(ymd + 'T00:00:00Z');
export const addDays = (ymd, n) => { const d = toDate(ymd); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const weekday = (ymd) => (toDate(ymd).getUTCDay() + 6) % 7;   // 0 = hétfő … 6 = vasárnap
export const monthOf = (ymd) => ymd.slice(0, 7);
export const monthDays = (ym) => {
  const out = [];
  for (let d = ym + '-01'; monthOf(d) === ym; d = addDays(d, 1)) out.push(d);
  return out;
};
export const shiftMonth = (ym, n) => { const d = toDate(ym + '-01'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

// Húsvét vasárnap (Gauss / Meeus–Jones–Butcher), UTC dátum
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}
// Magyar munkaszüneti napok (Mt. 102. §; dec. 24. 2025-től). Az áthelyezett munkanapokat nem ismeri.
export function huHolidays(y) {
  const e = easter(y);
  return new Set([
    ...['01-01', '03-15', '05-01', '08-20', '10-23', '11-01', '12-24', '12-25', '12-26'].map((x) => `${y}-${x}`),
    addDays(e, -2), addDays(e, 1), addDays(e, 50),   // nagypéntek, húsvéthétfő, pünkösdhétfő
  ]);
}
const holCache = new Map();
export const isHoliday = (ymd) => {
  const y = Number(ymd.slice(0, 4));
  if (!holCache.has(y)) holCache.set(y, huHolidays(y));
  return holCache.get(y).has(ymd);
};

// Napok állapota from..to között. status: work (dolgoztam), miss (hétköznap, nem voltam bent),
// holiday, weekend (hétvége, nem dolgoztam), future (még nem jött el), before (STAT_FROM előtt).
// Hétvégén / ünnepnap mért munka = work (a túlórája is számít).
export function statDays({ from, to, today, days = [], entryDates = new Set() }) {
  const by = new Map(days.map((d) => [d.date, d]));
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const x = by.get(d), work = x?.work || 0, over = x?.over || 0;
    let status;
    if (d < STAT_FROM) status = 'before';
    else if (d > today) status = 'future';
    else if (work >= MIN_WORK_MS || entryDates.has(d) || x?.adj) status = 'work';
    else if (weekday(d) >= 5) status = 'weekend';
    else if (isHoliday(d)) status = 'holiday';
    else if (d === today) status = 'future';   // ma még nem késő elkezdeni
    else status = 'miss';
    out.push({ date: d, work: status === 'before' ? 0 : work, over: status === 'before' ? 0 : over, adj: status === 'before' ? 0 : x?.adj || 0, status });
  }
  return out;
}

// Túlóra kézi javítása (2026. dec. 3., Alex): adjs = [{ date, min }] – a napi (kerekített) túlórához
// hozzáadja (vagy levonja) a perceket; 0 alá nem megy. A csak javítással rendelkező nap is bekerül.
export function applyOtAdj(days, adjs = []) {
  const by = new Map(days.map((d) => [d.date, { ...d }]));
  for (const a of adjs) {
    const ms = Math.round(Number(a.min) || 0) * 60000; if (!ms) continue;
    const d = by.get(a.date) || { date: a.date, work: 0, over: 0 };
    d.adj = (d.adj || 0) + ms; d.over = Math.max(0, (d.over || 0) + ms);
    by.set(a.date, d);
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// Összesítő egy napsorra (pl. egy hónap vagy az év eddig).
export function sumDays(rows) {
  const w = rows.filter((r) => r.status === 'work');
  const work = w.reduce((a, r) => a + r.work, 0);
  const over = w.reduce((a, r) => a + r.over, 0);
  const measured = w.filter((r) => r.work >= MIN_WORK_MS);
  return {
    work, over,
    workDays: w.length,
    overDays: w.filter((r) => r.over >= MIN_WORK_MS).length,
    avgWork: measured.length ? measured.reduce((a, r) => a + r.work, 0) / measured.length : 0,
    avgOver: measured.length ? over / measured.length : 0,
    missed: rows.filter((r) => r.status === 'miss').map((r) => r.date),
  };
}

// Hónaponkénti túlóra STAT_FROM-tól a mai hónapig (legújabb elöl).
export function byMonth(rows) {
  const m = new Map();
  for (const r of rows) {
    if (r.status === 'before') continue;
    const k = monthOf(r.date);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return [...m].map(([month, list]) => ({ month, ...sumDays(list) })).sort((a, b) => b.month.localeCompare(a.month));
}

// Legfeljebb 62 napos szeletek (a szerver time_range / range határa).
export function chunks(from, to, max = 62) {
  const out = [];
  for (let a = from; a <= to; a = addDays(a, max + 1)) {
    const b = addDays(a, max);
    out.push([a, b < to ? b : to]);
  }
  return out;
}
