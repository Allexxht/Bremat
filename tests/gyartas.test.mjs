// Gyártás kísérő tesztjei (public/gyartas.js + /api/kozpont gy_*):  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gyNew, gyOp, gyState, gyStats, mergeOffice, breakWins, gyByProduct, GyError, gyPieces, gyItemsText, gyPcs, gyPcStats, gyPcNext, gySteps, gyPaused, gyLiveMs } from '../public/gyartas.js';
import { handle } from '../lib/kozpont-core.mjs';
import { memoryStore } from '../lib/km-core.mjs';

const T = (hm) => new Date(`2026-12-03T${hm}:00Z`);   // UTC; Budapest = +1 óra
const P = { id: 'p1', sku: '3100.0610', name: 'konténer cső', folder: '3100.0610 - konténer cső' };
const mk = () => gyNew(P, { items: [{ key: '0610_R', label: '0610 R', n: 5 }, { key: '0611_L', label: '0611 L', n: 5 }], info: 'lakatos kész' }, { now: T('06:00'), newId: () => 'g1' });
const op = (g, o, hm) => gyOp(g, o, { now: T(hm) });

test('új gyártás: darab kell, állapot Vár', () => {
  const g = mk();
  assert.equal(gyState(g), 'wait');
  assert.equal(g.items.length, 2);
  assert.throws(() => gyNew(P, { items: [{ label: 'x', n: 0 }] }, { now: T('06:00'), newId: () => 'x' }), GyError);
});

test('a szünetek Budapest idő szerint', () => {
  const w = breakWins(T('06:00').getTime(), T('12:00').getTime());
  assert.deepEqual(w.map(([a, b]) => [new Date(a).toISOString().slice(11, 16), new Date(b).toISOString().slice(11, 16)]), [['07:00', '07:15'], ['09:15', '09:30'], ['11:00', '11:30']]);
});

test('teljes út: szakaszok, MEO nem jó → javítás → MEO jó; idő iroda és szünet nélkül', () => {
  let g = mk();
  g = op(g, { type: 'phase', k: 'ele', info: 'köszörülés' }, '06:30');
  assert.equal(gyState(g), 'run');
  g = op(g, { type: 'phase', k: 'heg' }, '07:30');
  assert.equal(op(g, { type: 'phase', k: 'heg' }, '07:40'), g, 'ugyanaz a szakasz újra: nem változik');
  g = op(g, { type: 'phase', k: 'uto' }, '09:45');
  g = op(g, { type: 'phase', k: 'meo' }, '10:00');
  assert.equal(gyState(g), 'meo');
  g = op(g, { type: 'meo', ok: false, text: '2 db sarok' }, '10:30');
  assert.equal(gyState(g), 'run');
  g = op(g, { type: 'phase', k: 'jav' }, '11:40');
  g = op(g, { type: 'phase', k: 'meo' }, '12:00');
  g = op(g, { type: 'meo', ok: true }, '12:20');
  assert.equal(gyState(g), 'done');
  assert.throws(() => op(g, { type: 'phase', k: 'jav' }, '12:30'), GyError);

  let office = [];
  for (let m = 0; m <= 5; m++) office = mergeOffice(office, T(`08:0${m}`).getTime());
  office = mergeOffice(office, T('08:30').getTime());   // 1 perc: nem számít
  assert.equal(office.length, 2);
  const s = gyStats(g, office, T('13:00').getTime());
  const min = (x) => Math.round(x / 60000);
  assert.equal(min(s.by.ele), 45);    // 60 − 15 szünet
  assert.equal(min(s.by.heg), 114);   // 135 − 15 szünet − 6 iroda
  assert.equal(min(s.by.uto), 15);
  assert.equal(min(s.by.jav), 20);    // a MEO és a várakozás nem számít
  assert.equal(min(s.total), 194);
  assert.equal(s.pieces, 10);
  assert.equal(s.meoRounds, 2); assert.equal(s.firstOk, false);
  assert.deepEqual(s.jav.map(min), [20]);

  const back = op(g, { type: 'reopen' }, '12:40');
  assert.equal(gyState(back), 'meo', 'vissza a MEO-hoz'); assert.equal(back.meo.length, 1);

  const rows = gyByProduct([g], () => office, T('13:00').getTime());
  assert.equal(rows[0].pieces, 10); assert.equal(rows[0].meoFirst, 0);
});

test('Teendőim „mit csináltál kint?”: csak ha közben nem váltott; „mást” után az előző megy tovább', () => {
  let g = op(mk(), { type: 'phase', k: 'ele' }, '06:30');
  // kint 06:40–07:40, a telefonon nem nyomott: Hegesztés 06:40-tól
  let a = op(g, { type: 'away', k: 'heg', from: T('06:40').toISOString(), to: T('07:40').toISOString() }, '07:41');
  assert.deepEqual(a.ev.map((e) => e.k), ['ele', 'heg']);
  // ha közben a telefonon váltott, az számít
  const t = op(g, { type: 'phase', k: 'uto' }, '07:00');
  assert.equal(op(t, { type: 'away', k: 'heg', from: T('06:40').toISOString(), to: T('07:40').toISOString() }, '07:41'), t);
  // „mást csináltam”: Áll, utána vissza az előzőre
  a = op(g, { type: 'away', k: 'off', from: T('06:40').toISOString(), to: T('07:00').toISOString() }, '07:01');
  assert.deepEqual(a.ev.map((e) => e.k), ['ele', 'off', 'ele']);
  // még el sem indult: nem csinál semmit
  assert.equal(op(mk(), { type: 'away', k: 'heg', from: T('06:40').toISOString(), to: T('07:40').toISOString() }, '07:41').ev.length, 0);
});

test('határ húzása és törlés', () => {
  let g = op(mk(), { type: 'phase', k: 'ele' }, '06:30');
  g = op(g, { type: 'phase', k: 'heg' }, '07:30');
  g = op(g, { type: 'ev_move', i: 1, at: T('07:20').toISOString() }, '08:00');
  assert.equal(g.ev[1].at, T('07:20').toISOString());
  assert.throws(() => op(g, { type: 'ev_move', i: 1, at: T('06:00').toISOString() }, '08:00'), GyError);
  g = op(g, { type: 'ev_delete', i: 1 }, '08:00');
  assert.equal(g.ev.length, 1);
});

test('szerver: felvétel, lépések, Teendőim jelek, törlés másolattal', async () => {
  const store = memoryStore();
  const CODE = 'ABCDE-12345-FGHIJ-67890', SYNC = 'NAPLO-12345-KODKOD';
  const pid = '11111111-1111-4111-8111-111111111111', gid = '22222222-2222-4222-8222-222222222222';
  await store.set(`pt/${pid}`, { ...P, id: pid, parts: [] });
  const c = (o, hm, code = CODE) => handle(JSON.stringify({ code, ...o }), { accessCode: CODE, syncCode: SYNC, store, now: T(hm), newId: () => gid });
  const g = await c({ action: 'gy_add', pid, items: [{ label: '0610 R', n: 5 }] }, '06:00');
  assert.equal(g.sku, '3100.0610');
  await assert.rejects(c({ action: 'gy_add', pid: '33333333-3333-4333-8333-333333333333', items: [{ n: 1 }] }, '06:00'), (e) => e.status === 404);
  // nem futó gyártásnál a jel nem ír semmit
  assert.deepEqual((await c({ action: 'gy_pc', op: 'ping' }, '06:10', SYNC)).runs, []);
  await c({ action: 'gy_op', id: gid, op: { type: 'phase', k: 'heg' } }, '06:20');
  for (const hm of ['06:30', '06:31', '06:32', '06:33']) await c({ action: 'gy_pc', op: 'ping' }, hm, SYNC);
  const r = await c({ action: 'gy_pc', op: 'away', id: gid, k: 'jav', from: T('06:40').toISOString(), to: T('07:00').toISOString() }, '07:00', SYNC);
  assert.equal(r.runs[0].k, 'jav');
  const list = await c({ action: 'gy_list' }, '07:05');
  assert.equal(list.items.length, 1);
  assert.equal(list.office[gid].length, 1);
  assert.equal(list.office[gid][0].to - list.office[gid][0].from, 4 * 60000);
  await assert.rejects(c({ action: 'gy_op', id: gid, op: { type: 'phase', k: 'nincs' } }, '07:10'), (e) => e.status === 400);
  await assert.rejects(c({ action: 'gy_list' }, '07:10', SYNC), (e) => e.status === 401, 'a naplókód csak a jelekhez jó');
  await c({ action: 'gy_delete', id: gid }, '07:20');
  assert.equal((await c({ action: 'gy_list' }, '07:21')).items.length, 0);
  assert.ok(await store.get(`dg/${gid}`), 'törlés előtt másolat');
});

// --- Termékenként / részenként, darabonkénti állapot (Alex, 2026. dec. 18.) ---
const MIX = { id: 'p2', sku: 'Mixer', name: 'Mixer' };
const progs = ['P1_000_MAIN', 'P1_01', 'P1_02'].map((x) => ({ key: x, label: x, n: 0 }));

test('termékenként: egy szám, minden program ennyit kap, a darab = a szám', () => {
  const g = gyNew(MIX, { items: progs, mode: 'termek', n: 5 }, { now: T('06:00'), newId: () => 'm1' });
  assert.equal(g.mode, 'termek');
  assert.equal(gyPieces(g), 5);
  assert.deepEqual(g.items.map((x) => x.n), [5, 5, 5]);
  assert.match(gyItemsText(g), /5 db · mind a 3 program/);
  assert.throws(() => gyNew(MIX, { items: progs, mode: 'termek', n: 0 }, { now: T('06:00'), newId: () => 'x' }), GyError);
  // részenként (régi) változatlan: összeg
  assert.equal(gyPieces(mk()), 10);
  assert.equal(mk().mode, undefined);
});

test('részenként: 30-nál több program is elfér', () => {
  const many = Array.from({ length: 45 }, (_, i) => ({ key: `k${i}`, label: `P${i}`, n: 1 }));
  assert.equal(gyNew(MIX, { items: many }, { now: T('06:00'), newId: () => 'x' }).items.length, 45);
});

test('darabonként: egy darab lép, a gyártás szakasza követi; napló → darabonkénti idő', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 3 }, { now: T('06:00'), newId: () => 'm2' });
  g = op(g, { type: 'pc', i: [0], k: 'heg' }, '06:00');   // 07:00 Budapest
  assert.equal(gyState(g), 'run');
  assert.equal(g.ev.at(-1).k, 'heg');
  assert.deepEqual(gyPcs(g).map((x) => x.k), ['heg', 'wait', 'wait']);
  g = op(g, { type: 'pc', i: [0], k: 'uto' }, '06:20');
  g = op(g, { type: 'pc', i: [1], k: 'heg' }, '06:20');
  g = op(g, { type: 'pc', i: [0], k: 'kesz' }, '06:30');
  g = op(g, { type: 'pc', i: [1], k: 'kesz' }, '07:00');   // 07:20–08:00 Budapest, benne 8:00 szünet kezdete → nincs levonás
  const s = gyPcStats(g, T('07:00').getTime());
  assert.equal(s.done, 2);
  // 07:20–07:30 két darab dolgozik egyszerre → a 10 perc kettéoszlik (dec. 21.)
  assert.equal(s.sum.heg.min, 20 * 60000);
  assert.equal(s.sum.heg.max, 35 * 60000);
  assert.equal(s.sum.uto.avg, 5 * 60000);
  assert.equal(s.sum.lead.min, 30 * 60000);
  assert.equal(s.total, 60 * 60000);   // a darabok összege = a valódi munkaidő (07:00–08:00)
  assert.equal(s.per, 30 * 60000);
  assert.throws(() => op(g, { type: 'pc', i: [9], k: 'heg' }, '07:00'), GyError);
  assert.throws(() => op(g, { type: 'pc', i: [2], k: 'xx' }, '07:00'), GyError);
  // a gyártás szakasza a darabokból jön: ha a harmadik javításra megy, az a szakasz
  g = op(g, { type: 'pc', i: [2], k: 'jav' }, '07:06');
  assert.equal(g.ev.at(-1).k, 'jav');
});

test('darab út: Kész → következő lépés, kihagyott lépés, MEO döntés, lezárás, visszavonás', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 2 }, { now: T('06:00'), newId: () => 'm4' });
  assert.deepEqual(gySteps(g), ['ele', 'heg', 'uto', 'meo']);
  assert.equal(gyPcNext(g, 'wait'), 'ele');
  assert.equal(gyPcNext(g, 'jav'), 'meo');
  g = op(g, { type: 'pc', i: [0, 1], k: 'next' }, '06:00');
  assert.deepEqual(gyPcs(g).map((x) => x.k), ['ele', 'ele']);
  g = op(g, { type: 'pc', i: [0, 1], k: 'next' }, '06:10');
  g = op(g, { type: 'pc', i: [0], k: 'next', skip: true }, '06:30');   // 0. darab hegesztés kihagyva
  assert.equal(gyPcStats(g, T('06:30').getTime()).pcs[0].by.heg, 0);
  g = op(g, { type: 'pc', i: [1], k: 'next' }, '06:30');
  g = op(g, { type: 'pc', i: [0, 1], k: 'next' }, '06:40');
  assert.deepEqual(gyPcs(g).map((x) => x.k), ['meo', 'meo']);
  assert.equal(gyState(g), 'meo');
  g = op(g, { type: 'pc', i: [1], k: 'jav', text: 'sarokvarrat' }, '06:45');   // MEO: nem jó
  assert.equal(g.meo.at(-1).ok, false);
  assert.equal(g.ev.at(-1).k, 'jav');
  g = op(g, { type: 'pc', i: [0], k: 'next' }, '06:46');   // MEO jó → kész
  assert.equal(g.meo.at(-1).ok, true);
  assert.equal(gyPcNext(g, 'jav'), 'meo');
  g = op(g, { type: 'pc', i: [1], k: 'next' }, '06:50');   // javítás kész → MEO
  g = op(g, { type: 'pc', i: [1], k: 'next' }, '06:55');   // MEO jó → kész → minden kész: lezárva
  assert.equal(gyState(g), 'done');
  g = op(g, { type: 'pc_undo' }, '06:56');
  assert.equal(gyState(g), 'meo');
  assert.deepEqual(gyPcs(g).map((x) => x.k), ['kesz', 'meo']);
  assert.equal(g.meo.filter((m) => m.ok).length, 1);
});

test('lépések ki/be: a MEO kihagyható, a benne álló darab továbblép', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 2 }, { now: T('06:00'), newId: () => 'm5' });
  g = op(g, { type: 'pc', i: [0], k: 'meo' }, '06:00');
  g = op(g, { type: 'pc', i: [1], k: 'uto' }, '06:00');
  g = op(g, { type: 'steps', on: ['ele', 'heg', 'uto'] }, '06:10');
  assert.deepEqual(gySteps(g), ['ele', 'heg', 'uto']);
  assert.deepEqual(gyPcs(g).map((x) => x.k), ['kesz', 'uto']);
  assert.equal(gyPcNext(g, 'uto'), 'kesz');
  assert.equal(gyPcNext(g, 'jav'), 'kesz');
  assert.throws(() => op(g, { type: 'steps', on: [] }, '06:10'), GyError);
  // visszavonás: a lépések is visszaállnak
  const u = op(g, { type: 'pc_undo' }, '06:15');
  assert.deepEqual(gySteps(u), ['ele', 'heg', 'uto', 'meo']);
  assert.deepEqual(gyPcs(u).map((x) => x.k), ['meo', 'uto']);
  g = op(g, { type: 'pc', i: [1], k: 'next' }, '06:20');
  assert.equal(gyState(g), 'done');
});

test('éjjel nem számít: a bent felejtett darab nem fut 12 órát', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 1 }, { now: T('06:00'), newId: () => 'm6' });
  g = op(g, { type: 'pc', i: [0], k: 'heg' }, '13:00');   // 14:00 Budapest
  const s = gyPcStats(g, T('13:00').getTime() + 20 * 3600000);   // másnap 10:00
  // 14:00–18:00 (4 ó) + 06:00–10:00 (4 ó), mínusz a reggeli 8:00 szünet (15 p)
  assert.equal(s.pcs[0].by.heg, (8 * 60 - 15) * 60000);
  // hétvége sem számít: péntek 14:00 → hétfő 07:00 Budapest = 4 ó + 1 ó
  let h = gyNew(MIX, { items: progs, mode: 'termek', n: 1 }, { now: new Date('2026-12-04T13:00:00Z'), newId: () => 'm7' });
  h = gyOp(h, { type: 'pc', i: [0], k: 'uto' }, { now: new Date('2026-12-04T13:00:00Z') });
  assert.equal(gyPcStats(h, Date.parse('2026-12-07T06:00:00Z')).pcs[0].by.uto, 5 * 3600000);
});

test('darabonként: a szünet kiesik a darab idejéből', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 1 }, { now: T('06:00'), newId: () => 'm3' });
  g = op(g, { type: 'pc', i: [0], k: 'heg' }, '06:50');   // 07:50 Budapest
  g = op(g, { type: 'pc', i: [0], k: 'kesz' }, '07:30');  // 08:30 Budapest; 8:00–8:15 szünet
  assert.equal(gyPcStats(g, T('08:00').getTime()).sum.heg.avg, 25 * 60000);
});

test('szerver: gy_add termékenként + darab léptetés', async () => {
  const CODE = 'ABCDE-12345-FGHIJ-67890', SYNC = 'NAPLO-12345-KODKOD';
  const store = memoryStore();
  const pid = '11111111-1111-4111-8111-111111111111', gid = '44444444-4444-4444-8444-444444444444';
  await store.set(`pt/${pid}`, { ...MIX, id: pid, parts: [] });
  const c = (o, hm) => handle(JSON.stringify({ code: CODE, ...o }), { accessCode: CODE, syncCode: SYNC, store, now: T(hm), newId: () => gid });
  const g = await c({ action: 'gy_add', pid, items: progs, mode: 'termek', n: 4 }, '06:00');
  assert.equal(gyPieces(g), 4);
  const g2 = await c({ action: 'gy_op', id: gid, op: { type: 'pc', i: [0, 1], k: 'heg' } }, '06:10');
  assert.deepEqual(gyPcs(g2).map((x) => x.k), ['heg', 'heg', 'wait', 'wait']);
});

test('utólag beírt darab idő: felülírja a mértet, üres = vissza', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 2 }, { now: T('06:00'), newId: () => 'm8' });
  g = op(g, { type: 'pc', i: [0], k: 'kesz' }, '06:00');   // nem mérte: rögtön kész
  g = op(g, { type: 'pc', i: [1], k: 'heg' }, '06:00');
  g = op(g, { type: 'pc', i: [1], k: 'kesz' }, '06:20');
  assert.equal(gyPcStats(g, T('06:20').getTime()).per, 20 * 60000);   // a nem mért (0 p) darab nem számít az átlagba
  g = op(g, { type: 'pc_time', i: 0, by: { heg: 25, uto: 5 } }, '06:30');
  const s = gyPcStats(g, T('06:30').getTime());
  assert.equal(s.pcs[0].work, 30 * 60000);
  assert.equal(s.pcs[0].kezi, true);
  assert.equal(s.per, 25 * 60000);
  assert.throws(() => op(g, { type: 'pc_time', i: 0, by: { heg: -1 } }, '06:30'), GyError);
  assert.throws(() => op(g, { type: 'pc_time', i: 5, by: { heg: 1 } }, '06:30'), GyError);
  g = op(g, { type: 'pc_time', i: 0, by: {} }, '06:31');
  assert.equal(g.pm, undefined);
});

test('Szünet gomb: az idő áll, Folytatás vagy darab-gomb zárja; élő óra', () => {
  let g = gyNew(MIX, { items: progs, mode: 'termek', n: 2 }, { now: T('06:00'), newId: () => 'm9' });
  g = op(g, { type: 'pc', i: [0], k: 'heg' }, '06:00');   // 07:00 Budapest
  g = op(g, { type: 'pause' }, '06:10');
  assert.ok(gyPaused(g));
  assert.equal(op(g, { type: 'pause' }, '06:12'), g);   // már áll
  // szünet közben áll az óra és a darab ideje
  assert.equal(gyLiveMs(g, g.pc[0].at, T('06:30').getTime()), 10 * 60000);
  assert.equal(gyPcStats(g, T('06:30').getTime()).pcs[0].by.heg, 10 * 60000);
  g = op(g, { type: 'resume' }, '06:30');
  assert.equal(gyPaused(g), null);
  assert.equal(gyPcStats(g, T('06:40').getTime()).pcs[0].by.heg, 20 * 60000);
  assert.equal(gyStats(g, [], T('06:40').getTime()).by.heg, 20 * 60000);
  // darab-gomb szünet közben: a szünet magától véget ér
  g = op(g, { type: 'pause' }, '06:40');
  g = op(g, { type: 'pc', i: [0], k: 'kesz' }, '06:50');
  assert.equal(gyPaused(g), null);
  assert.equal(g.pz.length, 2);
  assert.equal(gyPcStats(g, T('07:00').getTime()).pcs[0].by.heg, 20 * 60000);
  // véletlen szünet törölhető
  g = op(g, { type: 'pause_del', i: 1 }, '07:00');
  assert.equal(gyPcStats(g, T('07:00').getTime()).pcs[0].by.heg, 30 * 60000);
  assert.throws(() => op(g, { type: 'pause_del', i: 5 }, '07:00'), GyError);
});
