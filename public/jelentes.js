// =====================================================================
// Jelentés a főnöknek (2026. december 11., Alex kérése) – közös, tiszta logika.
// A Központ #/jelentes oldala tölti, a tesztek is ezt használják.
//
// Heti vagy havi összefoglaló egy lapon (PDF-ként nyomtatható): Munkanapló (munkaidő,
// túlóra, mire ment az idő), Gyártás kísérő, Robot napló (backupból), Valk heti lap,
// Robot programok. PÉNZ NINCS BENNE (Alex: csak óra és darab).
// A számolás a meglévő modulokkal megy (naplo-stat, gyartas, robot, programteszt),
// itt csak időszakra vágjuk és összerakjuk.
// =====================================================================
import { tlStats, statDays, applyOtAdj, sumDays, STAT_FROM, OT_FROM, MIN_WORK_MS, addDays, weekday } from './naplo-stat.js';
import { gyStats, gyState, GY_STATES } from './gyartas.js';
import { rbStats, rbPieces } from './robot.js';
import { summary, visibleParts, pstateOf, PSTATES } from './programteszt.js';
import { partsText } from './tasks.js';

const pad2 = (n) => String(n).padStart(2, '0');
// a DTPS mappanév végén lévő „GI-7” a jelentésbe nem kell (a GI oszlopban külön látszik)
export const cleanName = (s) => String(s || '').replace(/\s*GI-\d+\s*$/i, '').trim();
const toDate = (ymd) => new Date(ymd + 'T00:00:00Z');
const mondayOf = (ymd) => addDays(ymd, -weekday(ymd));
const bpYmd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit' });
/** ISO idő / ms → budapesti nap (ymd). */
export const ymdOf = (t) => bpYmd.format(new Date(t));
export function isoWeek(ymd) {
  const d = toDate(ymd); d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const year = d.getUTCFullYear(), jan4 = new Date(Date.UTC(year, 0, 4));
  return { year, week: 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7) };
}
export const MONTHS_HU = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const MON_SHORT = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
export const WD_HU = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
/** „dec. 7.” */
export const shortDay = (ymd) => `${MON_SHORT[Number(ymd.slice(5, 7)) - 1]} ${Number(ymd.slice(8, 10))}.`;

// A megjegyzés kulcsa: heti „2026-W50”, havi „2026-12” (a szerver ezzel menti: rep/<kulcs>)
export const REP_KEY_RE = /^\d{4}-(W(0[1-9]|[1-4]\d|5[0-3])|(0[1-9]|1[0-2]))$/;
export const REP_TEXT_MAX = 2000;
/** A jelentésből kihagyható sor kulcsa (Alex, 12-17: „ezt is lehessen változtatni”): pt:<termék id> */
export const REP_HIDE_RE = /^pt:[\w.-]{1,80}$/;
export const REP_HIDE_MAX = 100;

/**
 * Az időszak: kind = 'het' | 'honap', off = 0 (ez a hét / hónap), −1 (előző) …
 * start..end: [start, end) ymd; last: az utolsó nap, amiről már lehet adat (legfeljebb ma).
 * buckets: oszlopok – hétnél a napok (H–V), hónapnál a hetek (a hónapba eső része).
 */
export function repPeriod(kind, off, today) {
  if (kind === 'honap') {
    let y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1 + off;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    const start = `${y}-${pad2(m + 1)}-01`, end = m === 11 ? `${y + 1}-01-01` : `${y}-${pad2(m + 2)}-01`;
    const buckets = [];
    for (let d = mondayOf(start); d < end; d = addDays(d, 7)) {
      const from = d < start ? start : d, to = addDays(d, 7) > end ? end : addDays(d, 7);
      buckets.push({ key: d, l: `${isoWeek(d).week}. hét`, from, to });
    }
    const last = addDays(end, -1) < today ? addDays(end, -1) : today;
    return { kind, off, key: `${y}-${pad2(m + 1)}`, start, end, last, buckets,
      label: `${y}. ${MONTHS_HU[m]}`, title: `Havi jelentés – ${y}. ${MONTHS_HU[m]}`,
      range: `${y}. ${shortDay(start)} – ${shortDay(addDays(end, -1))}${last < addDays(end, -1) ? ` (eddig: ${shortDay(last)})` : ''}`, prevName: MONTHS_HU[(m + 11) % 12] };
  }
  const start = addDays(mondayOf(today), 7 * off), end = addDays(start, 7), w = isoWeek(start);
  const last = addDays(end, -1) < today ? addDays(end, -1) : today;
  const pw = isoWeek(addDays(start, -7)).week;
  return { kind: 'het', off, key: `${w.year}-W${pad2(w.week)}`, start, end, last,
    buckets: WD_HU.map((l, i) => ({ key: addDays(start, i), l, from: addDays(start, i), to: addDays(start, i + 1), we: i >= 5 })),
    label: `${w.week}. hét`, title: `Heti jelentés – ${w.year}. ${w.week}. hét`,
    range: `${start.slice(0, 4)}. ${shortDay(start)} – ${shortDay(addDays(start, 4))}`, prevName: `${pw}. hét` };
}

/**
 * Az előző időszak a mostanival azonos hosszan (Alex nem a hét / hónap végén is nyomtathat): ha a mostani még
 * nem ért véget, az előzőből is csak ugyanannyi nap számít – így az összehasonlítás igazságos.
 */
export function repPrevCut(pp, p) {
  const n = Math.round((toDate(p.last) - toDate(p.start)) / 86400000);
  const last = addDays(pp.start, n);
  if (p.last >= addDays(p.end, -1) || last >= addDays(pp.end, -1)) return { ...pp, vsName: p.prevName };
  const nm = p.kind === 'het' ? `${p.prevName} ${WD_HU[0]}–${WD_HU[n]}` : `${shortDay(pp.start)}–${Number(last.slice(8, 10))}.`;
  return { ...pp, end: addDays(last, 1), last, vsName: nm };
}

// ---------------------------------------------------------------------
// Munkanapló: a Teendőim idősávjából (time_range) + kézi túlóra-javítás + bejegyzések
// ---------------------------------------------------------------------
/** Napi összesítők: { date, work, over, by } (a /naplo/ tlStats-ával, ugyanúgy, mint a Statisztika fül). */
export function naploDays(timeDays) {
  const out = [];
  for (const x of timeDays || []) {
    if (!x?.segments?.length) continue;
    const st = tlStats(x.segments, x.date, x.shift_end, x.shift_start);
    out.push({ date: x.date, work: st.work, over: st.over, by: st.by });
  }
  return out;
}
const TOP_N = 6;
/** Mire ment az idő: a legnagyobb 6 név, a többi „Egyéb”. */
export function topBy(days, n = TOP_N) {
  const m = new Map();
  for (const d of days) for (const [k, v] of d.by || []) m.set(k, (m.get(k) || 0) + v);
  const all = [...m].filter(([, v]) => v >= 60000).sort((a, b) => b[1] - a[1]);
  if (all.length <= n) return all;
  const rest = all.slice(n - 1).reduce((a, [, v]) => a + v, 0);
  return [...all.slice(0, n - 1), ['Egyéb', rest]];
}
const doneName = (t) => String(t || '').replace(/^Kész:\s*/, '').replace(/\s*\((összesen|össz\.)[^)]*\)\s*$/, '').trim();
/**
 * A Munkanapló egy időszakra. timeDays: time_range válasz; adjs: ot_adj_list; entries: range válasz (bejegyzések).
 * Vissza: { work, over, workDays, missed, cols, by, done, doneNames, from } – from: ha a mérés (STAT_FROM) később indult.
 */
export function repNaplo(p, { timeDays = [], adjs = [], entries = [], today }) {
  const days = naploDays(timeDays).filter((d) => d.date >= p.start && d.date < p.end);
  const from = p.start < STAT_FROM ? STAT_FROM : p.start;
  const entryDates = new Set((entries || []).map((e) => e.date));
  const rows = from <= p.last ? statDays({ from, to: p.last, today, days: applyOtAdj(days, (adjs || []).filter((a) => a.date >= from && a.date < p.end)), entryDates }) : [];
  const sum = sumDays(rows);
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const cols = p.buckets.map((b) => {
    let work = 0, over = 0, n = 0, miss = 0;
    for (let d = b.from; d < b.to; d = addDays(d, 1)) { const r = byDate.get(d); if (!r) continue; if (r.status === 'work') { work += r.work; over += r.over; n++; } else if (r.status === 'miss') miss++; }
    return { l: b.l, work, over, n, miss, we: !!b.we, future: b.from > p.last };
  }).filter((c) => !c.we || c.work >= MIN_WORK_MS);   // hétvége csak ha dolgoztál
  const done = (entries || []).filter((e) => e.date >= p.start && e.date < p.end && /^Kész:/.test(e.text || ''));
  return { work: sum.work, over: sum.over, workDays: sum.workDays, missed: sum.missed, cols, by: topBy(days),
    done: done.length, doneNames: [...new Set(done.map((e) => doneName(e.text)).filter(Boolean))], from: from > p.start ? from : null, otFrom: p.start < OT_FROM ? OT_FROM : null };
}

// ---------------------------------------------------------------------
// Gyártás kísérő: a időszakban lezárt + a még futó (elindult) gyártások
// ---------------------------------------------------------------------
export function repGy(p, items, officeOf = () => [], now = Date.now()) {
  const rows = [];
  for (const g of items || []) {
    const st = gyState(g);
    const doneIn = g.done_at && ymdOf(g.done_at) >= p.start && ymdOf(g.done_at) < p.end;
    const ev = g.ev || [];
    const running = !g.done_at && ev.length && ymdOf(ev[0].at) < p.end && (p.off === 0 || ev.some((e) => ymdOf(e.at) >= p.start && ymdOf(e.at) < p.end));
    if (!doneIn && !running) continue;
    const s = gyStats(g, officeOf(g.id), now);
    rows.push({ id: g.id, sku: g.sku, name: cleanName(g.name), items: g.items || [], pieces: s.pieces, state: st, stateT: GY_STATES[st]?.t || st,
      total: s.total, perPiece: g.done_at && s.pieces ? s.total / s.pieces : null, jav: s.by.jav, firstOk: s.firstOk, meoRounds: s.meoRounds, done: !!doneIn });
  }
  rows.sort((a, b) => Number(b.done) - Number(a.done) || b.pieces - a.pieces);
  const closed = rows.filter((r) => r.done);
  const cTotal = closed.reduce((a, r) => a + r.total, 0), cPieces = closed.reduce((a, r) => a + r.pieces, 0);
  return { rows, closed: closed.length, pieces: cPieces, total: rows.reduce((a, r) => a + r.total, 0), jav: rows.reduce((a, r) => a + r.jav, 0),
    perPiece: cPieces ? cTotal / cPieces : null, firstOk: closed.filter((r) => r.firstOk).length };
}

// ---------------------------------------------------------------------
// Robot napló: a napi időszakokból (rbSplit + kézi darabjavítás után)
// ---------------------------------------------------------------------
export function repRobot(p, { daily = [], errs = [], gi = {}, products = [] }) {
  const s = rbStats(daily, errs, p.start, p.end);
  const prod = new Map((products || []).map((x) => [x.id, x]));
  const pieces = rbPieces(s.gi, gi).filter((g) => g.done > 0).map((g) => {
    const x = g.pid ? prod.get(g.pid) : null;
    const name = x ? `${x.sku}${x.name ? ' ' + cleanName(x.name) : ''}` : g.steps.map((y) => y.label).join(', ');
    const fin = g.steps.filter((y) => y.fin);
    return { name, gi: (fin.length ? fin : g.steps).map((y) => `GI-${Number(y.n)}`).join(', '), done: g.done, vars: g.vars };
  });
  const cols = p.buckets.filter((b) => !b.we).map((b) => ({ l: b.l, arc: rbStats(daily, [], b.from, b.to).arc, future: b.from > p.last }));
  return { has: s.periods > 0, run: s.run, arc: s.arc, pon: s.pon, prodDays: s.prodDays, errs: s.errs.by, stops: s.errs.stops,
    pieces, done: pieces.reduce((a, g) => a + g.done, 0), cols };
}

// ---------------------------------------------------------------------
// Valk heti lap: az időszak hetei (ami már elkezdődött)
// ---------------------------------------------------------------------
export function repValk(p, { checks = [], idle = [], today }) {
  const out = [];
  for (let d = mondayOf(p.start); d < p.end && d <= today; d = addDays(d, 7)) {
    // hónapnál a hét oda tartozik, ahova a csütörtökje esik (ISO szabály) – így egy lap nem kerül két hónapba
    if (p.kind === 'honap' && (addDays(d, 3) < p.start || addDays(d, 3) >= p.end)) continue;
    const { year, week } = isoWeek(d);
    const cs = (checks || []).filter((c) => c.iso_year === year && c.iso_week === week).sort((a, b) => (a.check_date || '').localeCompare(b.check_date || ''));
    const id = (idle || []).find((x) => x.iso_year === year && x.iso_week === week);
    const label = `${week}. hét`;
    if (cs.length) {
      for (const c of cs) {
        out.push({ week: label, date: c.check_date, who: c.inspector || '', st: c.approved_by ? 'ok' : 'wa', stT: c.approved_by ? 'Jóváhagyva' : 'Beküldve, jóváhagyásra vár',
          action: c.action_count || 0, skip: c.skip_count || 0, parts: c.parts_used || partsText(c.parts, c.parts_other) || '' });
      }
    } else if (id) out.push({ week: label, date: null, who: '', st: 'gr', stT: 'Nem üzemelt', note: id.reason || '', action: null, skip: null, parts: '' });
    else out.push({ week: label, date: null, who: '', st: addDays(d, 7) > today ? 'wa' : 'no', stT: addDays(d, 7) > today ? 'Még nincs kitöltve' : 'Hiányzik', action: null, skip: null, parts: '' });
  }
  const filled = out.filter((r) => r.date);
  return { rows: out, filled: filled.length, weeks: out.filter((r) => r.st !== 'gr').length, approved: filled.filter((r) => r.st === 'ok').length,
    missing: out.filter((r) => r.st === 'no').length, action: filled.reduce((a, r) => a + r.action, 0) };
}

// ---------------------------------------------------------------------
// Robot programok: termékenként a részek állapota (most) + mi változott az időszakban
// ---------------------------------------------------------------------
export function repPt(p, products = []) {
  const inR = (t) => { if (!t) return false; const d = ymdOf(t); return d >= p.start && d < p.end; };
  const rows = [];
  for (const x of products || []) {
    if (x.gone) continue;
    const c = summary(x);
    const parts = visibleParts(x);
    const newV = parts.reduce((a, y) => a + (y.versions || []).filter((v) => inR(v.m)).length, 0);
    const tests = (x.runs || []).filter((r) => inR(r.from)).length;
    const ps = pstateOf(x);
    const autoNow = ps === 'auto' && inR(x.pstate_at);   // ebben az időszakban lett automatizált
    // Alex (12-17): csak az kerül a lapra, amivel történt valami – teszt, új program/verzió, automatizálás
    if (!newV && !tests && !autoNow) continue;
    if (!c.parts) continue;
    rows.push({ id: x.id, sku: x.sku, name: cleanName(x.name), ps, psT: PSTATES[ps].t, parts: c.parts,
      ok: c.ok + c.auto, tweak: c.tweak, fix: c.fix + c.custom, wait: c.wait, newV, tests, autoNow });
  }
  rows.sort((a, b) => (b.newV + b.tests) - (a.newV + a.tests) || PSTATES[a.ps].order - PSTATES[b.ps].order || a.sku.localeCompare(b.sku));
  return { rows, newV: rows.reduce((a, r) => a + r.newV, 0), tests: rows.reduce((a, r) => a + r.tests, 0) };
}
/** Alex kézzel kihagyott sorai (pl. más nyúlt a géphez, nem volt valódi javítás): ezek nem kerülnek a lapra és a „lényegébe”. */
export function repPtHide(pt, hide = []) {
  const h = new Set(hide || []);
  const rows = (pt?.rows || []).filter((r) => !h.has(`pt:${r.id}`));
  return { rows, hidden: (pt?.rows || []).filter((r) => h.has(`pt:${r.id}`)),
    newV: rows.reduce((a, r) => a + r.newV, 0), tests: rows.reduce((a, r) => a + r.tests, 0) };
}

// ---------------------------------------------------------------------
// „A hét lényege”: pár sor a fontosról, magától. lv: ok (zöld pipa) / wa (sárga) / no (piros, gond).
// Ami a nagy számokban már ott van (munkaidő, darab, ívidő), az ide nem kerül.
// ---------------------------------------------------------------------
export function repHighlights({ gy, valk, pt, rb } = {}) {
  const out = [];
  const list = (a, n = 2) => a.slice(0, n).join(', ') + (a.length > n ? ` és még ${a.length - n}` : '');
  // gondok előre
  const miss = (valk?.rows || []).filter((r) => r.st === 'no');
  if (miss.length) out.push({ lv: 'no', t: `Elmaradt a robot heti karbantartási ellenőrzése: ${miss.map((r) => r.week).join(', ')}` });
  const fixRows = (pt?.rows || []).filter((r) => r.fix > 0);
  if (fixRows.length) out.push({ lv: 'no', t: `Robotprogram javításra vár: ${list(fixRows.map((r) => r.sku))}` });
  const meoBad = gy?.closed ? gy.closed - gy.firstOk : 0;
  if (meoBad > 0) out.push({ lv: 'no', t: `Minőségellenőrzés: ${meoBad} tételt javítani kellett, mielőtt jó lett` });
  const waitV = (valk?.rows || []).filter((r) => r.st === 'wa' && r.date);
  if (waitV.length) out.push({ lv: 'wa', t: `Karbantartási ellenőrzés jóváhagyásra vár: ${waitV.map((r) => r.week).join(', ')}` });
  // ami jól ment
  if (gy?.closed) out.push({ lv: 'ok', t: `${gy.pieces} darab készült el a roboton${gy.firstOk === gy.closed ? ', mind elsőre jó lett az ellenőrzésen' : ''}` });
  const act = (pt?.rows || []).filter((r) => r.newV || r.tests);
  if (act.length) out.push({ lv: 'ok', t: `Robotprogramozás: ${list(act.map((r) => r.sku))}` });
  const auto = (pt?.rows || []).filter((r) => r.autoNow);   // ebben az időszakban lett automatizált
  if (auto.length) out.push({ lv: 'ok', t: `Új termék gyártható a roboton: ${list(auto.map((r) => r.sku), 3)}` });
  if (valk && valk.weeks && !miss.length && !waitV.length && valk.approved === valk.weeks) out.push({ lv: 'ok', t: 'A robot karbantartása rendben' });
  return out;
}

// ---------------------------------------------------------------------
// A főnöknek érthető mondatok (Alex, 2026-12-17: „úgy írj mindent, hogy a főnök értse”)
// ---------------------------------------------------------------------
/** Valk karbantartás: minden rendben → egy sor; különben hetenként, ami történt. lv: ok / wa / no / gr */
export function repValkLines(valk) {
  if (!valk) return { ok: false, lines: [] };
  const lines = [];
  for (const r of valk.rows) {
    const extra = [r.action ? `${r.action} beavatkozás kellett` : '', r.parts ? `cserélt alkatrész: ${r.parts}` : '', r.skip ? `${r.skip} pont kimaradt` : ''].filter(Boolean);
    if (r.st === 'no') lines.push({ lv: 'no', t: `${r.week}: az ellenőrzés elmaradt` });
    else if (r.st === 'gr') lines.push({ lv: 'gr', t: `${r.week}: nem volt gyártás, nem kellett ellenőrizni` });
    else if (!r.date) lines.push({ lv: 'wa', t: `${r.week}: az ellenőrzés még hátra van` });
    else if (r.st === 'wa') lines.push({ lv: 'wa', t: `${r.week}: elkészült, jóváhagyásra vár${extra.length ? ' – ' + extra.join(', ') : ''}` });
    else if (extra.length) lines.push({ lv: 'ok', t: `${r.week}: elkészült – ${extra.join(', ')}` });
  }
  const ok = !lines.some((x) => x.lv === 'no' || x.lv === 'wa') && valk.rows.some((r) => r.date);
  return { ok, lines };
}
/** Robot programok termékenként egy mondatban: mit lehet vele most (gyártható / tesztelés alatt …) + mi volt vele az időszakban. */
export function repPtLines(pt) {
  return (pt?.rows || []).map((r) => {
    let lv, t;
    if (r.autoNow) { lv = 'ok'; t = 'Elkészült – mostantól gyártható a roboton'; }
    else if (r.ps === 'auto') { lv = 'ok'; t = 'Gyártható a roboton'; }
    else if (r.fix) { lv = 'no'; t = `Tesztelés alatt – még ${r.fix} programrészt javítani kell`; }
    else if (r.tweak) { lv = 'wa'; t = `Majdnem kész – ${r.tweak} programrészen kis finomítás van hátra`; }
    else if (r.wait) { lv = 'wa'; t = `Programozás alatt – ${r.wait} programrész még nem volt kipróbálva`; }
    else if (r.ok === r.parts) { lv = 'ok'; t = 'A program kész, a próbák sikeresek'; }
    else { lv = 'gr'; t = r.psT; }
    const did = [r.newV ? `${r.newV}× javítottam a programon` : '', r.tests ? `${r.tests} próba a roboton` : ''].filter(Boolean).join(', ');
    return { id: r.id, sku: r.sku, name: r.name, lv, t, did };
  });
}

/** Időtartam: „41 ó 20 p”, „35 p”, „–” (0-nál a dash jelzi, hogy nincs adat, ha empty = true). */
export function repDur(ms, empty = false) {
  if (empty && !ms) return '–';
  const m = Math.round((ms || 0) / 60000), h = Math.floor(m / 60);
  return h ? `${h} ó ${pad2(m % 60)} p` : `${m} p`;
}
/** Változás az előző időszakhoz: „+2 ó 15 p”, „−40 p”, „+10 db”; ha nincs mihez: null. */
export function repDelta(cur, prev, kind = 'ms') {
  if (prev == null || cur == null) return null;
  const d = cur - prev;
  if (kind === 'ms') { if (Math.abs(d) < 60000) return '±0'; return `${d > 0 ? '+' : '−'}${repDur(Math.abs(d))}`; }
  if (!d) return '±0';
  return `${d > 0 ? '+' : '−'}${Math.abs(d)} db`;
}
