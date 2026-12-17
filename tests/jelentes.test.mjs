// Jelentés a főnöknek (public/jelentes.js + /api/kozpont rep_*):  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repPeriod, repPrevCut, repNaplo, repGy, repRobot, repValk, repPt, repDur, repDelta, topBy, cleanName, REP_KEY_RE } from '../public/jelentes.js';
import { handle } from '../lib/kozpont-core.mjs';
import { memoryStore } from '../lib/km-core.mjs';

test('időszak: hét és hónap, kulcs, oszlopok', () => {
  const w = repPeriod('het', 0, '2026-12-11');
  assert.equal(w.key, '2026-W50'); assert.equal(w.start, '2026-12-07'); assert.equal(w.end, '2026-12-14'); assert.equal(w.last, '2026-12-11');
  assert.equal(w.buckets.length, 7); assert.equal(w.prevName, '49. hét');
  assert.equal(repPeriod('het', -1, '2026-12-11').key, '2026-W49');
  const m = repPeriod('honap', 0, '2026-12-11');
  assert.equal(m.key, '2026-12'); assert.equal(m.start, '2026-12-01'); assert.equal(m.end, '2027-01-01');
  assert.deepEqual(m.buckets.map((b) => b.l), ['49. hét', '50. hét', '51. hét', '52. hét', '53. hét']);
  assert.equal(m.buckets[0].from, '2026-12-01');   // a hét hónapba eső része
  assert.equal(repPeriod('honap', -12, '2026-12-11').key, '2025-12');
  assert.equal(repPeriod('honap', -11, '2026-01-15').key, '2025-02');
  for (const k of ['2026-W50', '2026-12', '2026-W01']) assert.ok(REP_KEY_RE.test(k), k);
  for (const k of ['2026-W54', '2026-13', 'x', '2026-12/../a']) assert.ok(!REP_KEY_RE.test(k), k);
});

test('az előző időszakból ugyanannyi nap számít', () => {
  const p = repPeriod('honap', 0, '2026-12-11'), pp = repPrevCut(repPeriod('honap', -1, '2026-12-11'), p);
  assert.equal(pp.last, '2026-11-11'); assert.equal(pp.end, '2026-11-12'); assert.match(pp.vsName, /nov\. 1\.–11\./);
  const done = repPeriod('honap', -1, '2026-12-11');
  assert.equal(repPrevCut(repPeriod('honap', -2, '2026-12-11'), done).end, '2026-11-01');   // lezárt hónap: egész
});

test('Munkanapló: munka, túlóra, hiányzó nap, kész feladatok', () => {
  const p = repPeriod('het', 0, '2026-12-11');
  const T = (d, h, m) => Date.parse(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+01:00`);
  const timeDays = [
    { date: '2026-12-07', segments: [{ kind: 'todo', name: 'Programozás', start: T('2026-12-07', 6, 0), end: T('2026-12-07', 14, 0) }] },
    { date: '2026-12-08', segments: [{ kind: 'todo', name: 'Gyártás', start: T('2026-12-08', 6, 0), end: T('2026-12-08', 16, 0) }] },   // 1 ó túlóra
    { date: '2026-12-10', segments: [{ kind: 'todo', name: 'Programozás', start: T('2026-12-10', 7, 0), end: T('2026-12-10', 9, 0) }, { kind: 'break', name: 'Szünet', start: T('2026-12-10', 9, 0), end: T('2026-12-10', 9, 30) }] },
  ];
  const entries = [{ date: '2026-12-07', text: 'Kész: Tárcsa V3 (összesen 2 ó)' }, { date: '2026-12-08', text: 'valami' }, { date: '2026-12-01', text: 'Kész: régi' }];
  const n = repNaplo(p, { timeDays, adjs: [{ date: '2026-12-10', min: 20 }], entries, today: '2026-12-11' });
  assert.equal(n.work, (8 + 10 + 2) * 3600000);
  assert.equal(n.over, 3600000 + 20 * 60000);
  assert.deepEqual(n.missed, ['2026-12-09']);   // ma (11.) még nem hiányzó
  assert.equal(n.done, 1); assert.deepEqual(n.doneNames, ['Tárcsa V3']);
  assert.equal(n.by[0][0], 'Programozás'); assert.equal(n.by[0][1], 10 * 3600000);
  assert.equal(n.cols.length, 5);   // hétvége nincs, mert nem dolgozott
  assert.equal(n.cols[1].over, 3600000);
  // mérés előtti időszak
  const old = repNaplo(repPeriod('het', 0, '2026-11-04'), { timeDays: [], today: '2026-12-11' });
  assert.equal(old.work, 0); assert.deepEqual(old.missed, []);
});

test('Mire ment az idő: a 6. helyen Egyéb', () => {
  const by = [['a', 9], ['b', 8], ['c', 7], ['d', 6], ['e', 5], ['f', 4], ['g', 3]].map(([k, v]) => [k, v * 60000]);
  assert.deepEqual(topBy([{ by }]).map((x) => x[0]), ['a', 'b', 'c', 'd', 'e', 'Egyéb']);
  assert.equal(topBy([{ by }]).at(-1)[1], 7 * 60000);
});

test('Gyártás: lezárt az időszakban + futó', () => {
  const p = repPeriod('het', 0, '2026-12-11');
  const ev = (at, k) => ({ at, k });
  const items = [
    { id: 'a', sku: '3100.0611', name: 'Konténer cső GI-1', items: [{ n: 5 }, { n: 5 }], ev: [ev('2026-12-08T08:00:00Z', 'heg'), ev('2026-12-08T09:00:00Z', 'meo')], meo: [{ ok: true }], done_at: '2026-12-08T09:10:00Z' },
    { id: 'b', sku: '2950.7610', items: [{ n: 4 }], ev: [ev('2026-12-10T07:00:00Z', 'heg')] },
    { id: 'c', sku: 'régi', items: [{ n: 1 }], ev: [ev('2026-11-10T07:00:00Z', 'heg')], done_at: '2026-11-10T09:00:00Z' },
    { id: 'd', sku: 'vár', items: [{ n: 1 }] },
  ];
  const g = repGy(p, items, () => [], Date.parse('2026-12-10T09:00:00Z'));
  assert.deepEqual(g.rows.map((r) => r.id), ['a', 'b']);
  assert.equal(g.rows[0].name, 'Konténer cső');
  assert.equal(g.closed, 1); assert.equal(g.pieces, 10); assert.equal(g.firstOk, 1);
  assert.equal(g.rows[0].total, 3600000); assert.equal(g.rows[0].perPiece, 360000);
  assert.equal(g.rows[1].perPiece, null);
});

test('Robot: futás, ív, darab termékenként, oszlopok', () => {
  const p = repPeriod('het', 0, '2026-12-11');
  const per = (to, run, arc, gi = {}) => ({ from: to, to, days: 1, pon: 3600 * 8, run, arc, gi, st: 'prod' });
  const daily = [per('2026-12-07T14:45:00', 3600, 1800, { 1: 4 }), per('2026-12-09T14:45:00', 7200, 3600, { 1: 6 }), per('2026-12-01T14:45:00', 999, 999, { 1: 99 })];
  const r = repRobot(p, { daily, errs: [{ k: 'err', code: 'E1', t: '2026-12-09T10:00:00' }], gi: { 1: { pid: 'x', label: '', fin: true } }, products: [{ id: 'x', sku: '3100.0120', name: 'Konténer GI-1' }] });
  assert.equal(r.has, true); assert.equal(r.run, 10800); assert.equal(r.arc, 5400); assert.equal(r.done, 10); assert.equal(r.stops, 1);
  assert.deepEqual(r.pieces, [{ name: '3100.0120 Konténer', gi: 'GI-1', done: 10, vars: null }]);
  assert.equal(r.cols.length, 5); assert.equal(r.cols[2].arc, 3600);
  assert.equal(repRobot(repPeriod('het', -5, '2026-12-11'), { daily }).has, false);
});

test('Valk: lap, nem üzemelt, hiányzik, még nincs', () => {
  const p = repPeriod('honap', -1, '2026-12-11');   // november: 45–48. hét (a csütörtök szerint)
  const checks = [{ iso_year: 2026, iso_week: 45, check_date: '2026-11-06', inspector: 'Alex', approved_by: 'B', action_count: 1, skip_count: 0, parts_used: '1 db gázfúvóka' },
    { iso_year: 2026, iso_week: 46, check_date: '2026-11-13', inspector: 'Alex', action_count: 0, skip_count: 1, parts: [] }];
  const v = repValk(p, { checks, idle: [{ iso_year: 2026, iso_week: 47, reason: 'szabadság' }], today: '2026-12-11' });
  assert.deepEqual(v.rows.map((r) => r.st), ['ok', 'wa', 'gr', 'no']);
  assert.equal(v.rows[0].parts, '1 db gázfúvóka'); assert.equal(v.rows[2].stT, 'Nem üzemelt'); assert.equal(v.rows[2].note, 'szabadság');
  assert.equal(v.filled, 2); assert.equal(v.approved, 1); assert.equal(v.missing, 1); assert.equal(v.weeks, 3);
  const w = repValk(repPeriod('het', 0, '2026-12-11'), { checks: [], today: '2026-12-11' });
  assert.equal(w.rows[0].stT, 'Még nincs kitöltve');
});

test('Robot programok: állapot + változás az időszakban', () => {
  const p = repPeriod('het', 0, '2026-12-11');
  const part = (status, m) => ({ id: status + m, key: status + m, name: status, status, versions: [{ v: 'Alap', m }], points: [], notes: [] });
  const products = [
    { id: 'a', sku: '1', name: 'A GI-3', pstate: 'test', parts: [part('ok', '2026-12-08T08:00:00Z'), part('fix', '2026-11-01T08:00:00Z'), part('wait', '2026-12-09T08:00:00Z')], runs: [{ from: '2026-12-09T10:00:00Z' }] },
    { id: 'b', sku: '2', pstate: 'off', parts: [part('ok', '2026-10-01T08:00:00Z')] },
    { id: 'c', sku: '3', pstate: 'auto', pstate_at: '2026-11-20T08:00:00Z', parts: [part('auto', '2026-10-01T08:00:00Z')] },   // régóta kész, nem mozdult → nincs a lapon
    { id: 'd', sku: '4', pstate: 'auto', pstate_at: '2026-12-10T08:00:00Z', parts: [part('auto', '2026-10-01T08:00:00Z')] },   // a héten lett automatizált
  ];
  const r = repPt(p, products);
  assert.deepEqual(r.rows.map((x) => x.sku), ['1', '4']);
  assert.deepEqual({ ...r.rows[0] }, { id: 'a', sku: '1', name: 'A', ps: 'test', psT: 'Tesztelés alatt', parts: 3, ok: 1, tweak: 0, fix: 1, wait: 1, newV: 2, tests: 1, autoNow: false });
  assert.equal(r.rows[1].autoNow, true);
});

test('formázás', () => {
  assert.equal(repDur(0), '0 p'); assert.equal(repDur(0, true), '–'); assert.equal(repDur(3600000 * 41 + 20 * 60000), '41 ó 20 p');
  assert.equal(repDelta(3600000, 7200000), '−1 ó 00 p'); assert.equal(repDelta(5, 2, 'db'), '+3 db'); assert.equal(repDelta(1, null), null);
  assert.equal(cleanName('Konténer cső GI-12'), 'Konténer cső');
});

const CODE = 'ABCDE-12345-FGHIJ-67890', VIEW = 'OLVAS-12345-OLVAS-12345';
test('szerver: megjegyzés mentése, olvasó csak nézi', async () => {
  const store = memoryStore();
  const call = (o, code = CODE) => handle(JSON.stringify({ code, ...o }), { accessCode: CODE, viewerCode: VIEW, store, now: new Date('2026-12-11T12:00:00Z') });
  assert.equal(await call({ action: 'rep_get', key: '2026-W50' }), null);
  const r = await call({ action: 'rep_set', key: '2026-W50', text: '  Jó hét volt.\r\nKész a sorozat. ' });
  assert.equal(r.text, 'Jó hét volt.\nKész a sorozat.');
  assert.equal((await call({ action: 'rep_get', key: '2026-W50' }, VIEW)).text, r.text);
  await assert.rejects(call({ action: 'rep_set', key: '2026-W50', text: 'x' }, VIEW), (e) => e.status === 403);
  await assert.rejects(call({ action: 'rep_get', key: '../x' }), (e) => e.status === 400);
  await assert.rejects(call({ action: 'rep_set', key: '2026-12', text: 'x'.repeat(2001) }), (e) => e.status === 400);
  assert.equal(await call({ action: 'rep_set', key: '2026-W50', text: '' }), null);
  assert.equal(await call({ action: 'rep_get', key: '2026-W50' }), null);
});

test('repHighlights: gond előre (piros), jó utána (zöld), üresnél semmi', async () => {
  const { repHighlights } = await import('../public/jelentes.js');
  assert.deepEqual(repHighlights({}), []);
  const out = repHighlights({
    gy: { closed: 4, firstOk: 3, pieces: 30 },
    valk: { weeks: 3, approved: 1, rows: [{ week: '46. hét', st: 'no' }, { week: '47. hét', st: 'wa', date: '2026-11-20' }, { week: '48. hét', st: 'ok', date: '2026-11-27' }] },
    pt: { newV: 2, tests: 3, rows: [{ sku: '2950.7510', fix: 2, newV: 2, tests: 2, ps: 'test' }, { sku: '3100.0611', fix: 0, newV: 0, tests: 1, ps: 'auto', autoNow: true }, { sku: '2523.0140', fix: 0, newV: 0, tests: 0, ps: 'auto' }] },
    rb: { has: true, stops: 3 },
  });
  assert.deepEqual(out.map((x) => x.lv), ['no', 'no', 'no', 'wa', 'ok', 'ok', 'ok']);   // robot hibakód nem kell (Alex, 12-17)
  assert.match(out[0].t, /46\. hét/);
  assert.match(out[1].t, /javításra vár: 2950\.7510$/);
  assert.match(out[2].t, /1 tételt/);
  assert.match(out[6].t, /3100\.0611$/);   // csak ami mozdult; a 2523.0140 nem
  // minden rendben: Valk sor zöld
  const ok = repHighlights({ valk: { weeks: 2, approved: 2, rows: [{ week: '1', st: 'ok', date: 'x' }, { week: '2', st: 'gr' }, { week: '3', st: 'ok', date: 'y' }] } });
  assert.deepEqual(ok.map((x) => x.lv), ['ok']);
});

test('repValkLines: rendben = nincs sor; elmaradt / nem üzemelt / beavatkozás kiírva', async () => {
  const { repValkLines } = await import('../public/jelentes.js');
  assert.deepEqual(repValkLines(null), { ok: false, lines: [] });
  const ok = repValkLines({ rows: [{ week: '50. hét', st: 'ok', date: '2026-12-10', action: 0, skip: 0, parts: '' }] });
  assert.deepEqual(ok, { ok: true, lines: [] });
  const r = repValkLines({ rows: [
    { week: '45. hét', st: 'no' }, { week: '47. hét', st: 'gr' },
    { week: '48. hét', st: 'ok', date: '2026-11-26', action: 2, skip: 0, parts: 'Áramátadó' },
    { week: '49. hét', st: 'wa', date: null },
  ] });
  assert.equal(r.ok, false);
  assert.deepEqual(r.lines.map((x) => x.lv), ['no', 'gr', 'ok', 'wa']);
  assert.match(r.lines[2].t, /2 beavatkozás kellett, cserélt alkatrész: Áramátadó/);
});

test('repPtLines: egyszerű állapot-mondat termékenként', async () => {
  const { repPtLines } = await import('../public/jelentes.js');
  const r = repPtLines({ rows: [
    { sku: 'A', ps: 'auto', parts: 2, ok: 2, tweak: 0, fix: 0, wait: 0, newV: 0, tests: 1 },
    { sku: 'B', ps: 'test', parts: 3, ok: 1, tweak: 0, fix: 2, wait: 0, newV: 2, tests: 0 },
    { sku: 'C', ps: 'test', parts: 2, ok: 1, tweak: 1, fix: 0, wait: 0, newV: 0, tests: 0 },
  ] });
  assert.deepEqual(r.map((x) => x.lv), ['ok', 'no', 'wa']);
  assert.equal(r[0].t, 'Gyártható a roboton');
  assert.match(r[1].t, /még 2 programrészt javítani kell/);
  assert.equal(r[1].did, '2× javítottam a programon');
  assert.equal(r[2].did, '');
});

test('szerver: kihagyott sorok (hide) – a szöveg megmarad, üres mindkettő = törlés', async () => {
  const store = memoryStore();
  const call = (o, code = CODE) => handle(JSON.stringify({ code, ...o }), { accessCode: CODE, viewerCode: VIEW, store, now: new Date('2026-12-17T06:00:00Z') });
  await call({ action: 'rep_set', key: '2026-W51', text: 'Jó hét.' });
  const r = await call({ action: 'rep_set', key: '2026-W51', hide: ['pt:p1', 'pt:p1'] });
  assert.equal(r.text, 'Jó hét.'); assert.deepEqual(r.hide, ['pt:p1']);
  const r2 = await call({ action: 'rep_set', key: '2026-W51', text: '' });   // szöveg törlése: a kihagyás marad
  assert.equal(r2.text, ''); assert.deepEqual(r2.hide, ['pt:p1']);
  await assert.rejects(call({ action: 'rep_set', key: '2026-W51', hide: ['<script>'] }), (e) => e.status === 400);
  await assert.rejects(call({ action: 'rep_set', key: '2026-W51', hide: 'pt:p1' }), (e) => e.status === 400);
  await assert.rejects(call({ action: 'rep_set', key: '2026-W51', hide: [] }, VIEW), (e) => e.status === 403);
  assert.equal(await call({ action: 'rep_set', key: '2026-W51', hide: [] }), null);
  assert.equal(await call({ action: 'rep_get', key: '2026-W51' }), null);
});

test('repPtHide: kihagyott sor nincs a lapon, az összegek újraszámolva', async () => {
  const { repPtHide } = await import('../public/jelentes.js');
  const pt = { rows: [{ id: 'a', sku: '1', newV: 2, tests: 1 }, { id: 'b', sku: '2', newV: 1, tests: 0 }], newV: 3, tests: 1 };
  const h = repPtHide(pt, ['pt:a']);
  assert.deepEqual(h.rows.map((r) => r.sku), ['2']); assert.deepEqual(h.hidden.map((r) => r.sku), ['1']);
  assert.equal(h.newV, 1); assert.equal(h.tests, 0);
  assert.equal(repPtHide(pt).rows.length, 2);
});
