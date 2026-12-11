// Robot programok (3. változat): DTPS mappa szinkron → termék / rész / verzió,
// teszt (minden tökéletes / észrevételek), pontok, új verzió → tesztre vár.  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../lib/kozpont-core.mjs';
import { memoryStore } from '../lib/km-core.mjs';
import { parseProgram, parseFolder, syncProduct, applyOp, visibleParts, summary, latestOf, openPoints, notesByVersion, dtpsLink, stateOf, usedCustoms, pstateOf, runningOf, timeOf, timeSum, timeByVersion, testRun, runStats, phaseNow, runName, PtError, subNums, groupOf, subOfPart } from '../public/programteszt.js';

const CODE = 'ABCDE-12345-FGHIJ-67890';
const NAPLO = 'NAPLO-12345-FGHIJ-00000';
const uuid = (i) => `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111`;
const F7510 = '2950.7510      -     Voorraadmenger S-series  - kad extra';

function harness() {
  const store = memoryStore();
  let n = 0, t = Date.parse('2026-11-26T08:00:00Z');
  const c = (o, code = CODE) => handle(JSON.stringify({ code, ...o }), { accessCode: CODE, syncCode: NAPLO, store, now: new Date(t), newId: () => uuid(++n) });
  return { store, c, wait: (min) => { t += min * 60000; } };
}
const progs = (...names) => names.map((n, i) => ({ n, m: `2026-11-${String(10 + i).padStart(2, '0')}T08:00:00Z` }));

test('névszabály: verzió, UJ, cikkszám, rész', () => {
  assert.deepEqual(parseFolder(F7510), { sku: '2950.7510', name: 'Voorraadmenger S-series - kad extra' });
  assert.deepEqual(parseFolder('3100.611-610 R - Konténer cső'), { sku: '3100.611-610 R', name: 'Konténer cső' });
  const a = parseProgram('R001_V7-UJ_2950_7510_OLDAL-L_BEL.rp4', '2950.7510');
  assert.equal(a.v, 'V7-UJ'); assert.equal(a.n, 7); assert.equal(a.uj, true); assert.equal(a.part, 'OLDAL-L_BEL');
  assert.equal(a.key, 'OLDAL_L_BEL'); assert.equal(a.file, 'V7-UJ_2950_7510_OLDAL-L_BEL.rp4'); assert.equal(a.robot, 1);
  assert.equal(parseProgram('R001_2950_7510_SZOGVAS.rp4', '2950.7510').v, 'Alap');
  assert.equal(parseProgram('R001_V2_UJ_2950_7510_VALASZFAL_B.rp4', '2950.7510').v, 'V2_UJ');
  assert.equal(parseProgram('R001_KIVETELES TOMPA.rp4', '2950.7510').part, 'KIVETELES TOMPA');
  assert.equal(parseProgram('program.rp4', 'x'), null);
  assert.equal(parseProgram('R001_V1_2950_7510_OLDAL_LEMEZ_B.rp4', '2950.7510').key, parseProgram('R001_2950_7510_OLDAL_LEMEZ_B.rp4', '2950.7510').key);
});

test('szinkron → teszt → észrevétel → új verzió → tesztre vár → kész', async () => {
  const { store, c, wait } = harness();
  await c({ action: 'pt_sync', products: [
    { folder: F7510, programs: progs('R001_2950_7510_OLDAL_LEMEZ_B.rp4', 'R001_V1_2950_7510_OLDAL_LEMEZ_B.rp4', 'R001_2950_7510_SZOGVAS.rp4', 'R001_KIVETELES TOMPA.rp4') },
    { folder: '2950.5750 - Mokus Kerek', programs: [] },
  ] }, NAPLO);   // a Munkanapló kódjával is megy
  let { products, synced_at } = await c({ action: 'pt_list' });
  assert.ok(synced_at);
  assert.equal(products.length, 2);
  let p = products.find((x) => x.sku === '2950.7510');
  assert.equal(p.name, 'Voorraadmenger S-series - kad extra');
  assert.equal(visibleParts(p).length, 3);
  const lemez = p.parts.find((x) => x.key === 'OLDAL_LEMEZ_B');
  assert.equal(latestOf(lemez).v, 'V1');
  assert.equal(lemez.versions.length, 2);
  assert.equal(lemez.status, 'wait');
  assert.equal(dtpsLink(p, latestOf(lemez)), `http://localhost:47801/dtps.html#t=${encodeURIComponent(F7510)}&p=R001_V1_2950_7510_OLDAL_LEMEZ_B.rp4`);

  const op = async (o) => (p = await c({ action: 'pt_op', id: p.id, op: o }));
  await op({ type: 'test_fix', part: lemez.id, text: 'Sarokvarrat túl hosszú\n\n  Pisztoly ütközik a fülnél  ' });
  let L = p.parts.find((x) => x.id === lemez.id);
  assert.equal(L.status, 'fix');
  assert.deepEqual(L.points.map((x) => [x.text, x.v]), [['Sarokvarrat túl hosszú', 'V1'], ['Pisztoly ütközik a fülnél', 'V1']]);
  await op({ type: 'point_toggle', part: lemez.id, point: L.points[0].id });
  assert.equal(openPoints(p.parts.find((x) => x.id === lemez.id)).length, 1);
  await assert.rejects(op({ type: 'test_fix', part: lemez.id, text: '  \n ' }), (e) => e.status === 400);

  // ugyanaz a mappa még egyszer: nincs változás, nincs írás
  const rev = p.rev;
  wait(5);
  const r0 = await c({ action: 'pt_sync', products: [
    { folder: F7510, programs: progs('R001_2950_7510_OLDAL_LEMEZ_B.rp4', 'R001_V1_2950_7510_OLDAL_LEMEZ_B.rp4', 'R001_2950_7510_SZOGVAS.rp4', 'R001_KIVETELES TOMPA.rp4') },
    { folder: '2950.5750 - Mokus Kerek', programs: [] },
  ] });
  assert.equal(r0.changed, 0);

  // Alex megírta a V2-t → tesztre vár, a nyitott pont megmarad
  wait(5);
  await c({ action: 'pt_sync', products: [
    { folder: F7510, programs: progs('R001_2950_7510_OLDAL_LEMEZ_B.rp4', 'R001_V1_2950_7510_OLDAL_LEMEZ_B.rp4', 'R001_2950_7510_SZOGVAS.rp4', 'R001_KIVETELES TOMPA.rp4', 'R001_V2_2950_7510_OLDAL_LEMEZ_B.rp4') },
  ] });
  ({ products } = await c({ action: 'pt_list' }));
  assert.equal(products.length, 1, 'a Mokus Kerek mappája eltűnt → elrejtve');
  p = products[0];
  assert.ok(p.rev > rev);
  L = p.parts.find((x) => x.id === lemez.id);
  assert.equal(latestOf(L).v, 'V2'); assert.equal(L.status, 'wait'); assert.equal(openPoints(L).length, 1);
  assert.equal(visibleParts(p)[0].id, L.id, 'tesztre vár elöl');

  // minden tökéletes → kész, a pontok kipipálva; sorrend: kész a végén
  await op({ type: 'test_ok', part: L.id });
  L = p.parts.find((x) => x.id === lemez.id);
  assert.equal(L.status, 'ok'); assert.equal(openPoints(L).length, 0); assert.equal(L.tests.length, 2);
  assert.equal(visibleParts(p).at(-1).id, L.id);
  const s = summary(p);
  assert.equal(s.ok, 1); assert.equal(s.wait, 2); assert.equal(s.parts, 3); assert.equal(s.complete, false);

  // a rész programja eltűnik a mappából → rejtett
  await c({ action: 'pt_sync', products: [{ folder: F7510, programs: progs('R001_2950_7510_SZOGVAS.rp4') }] });
  p = (await c({ action: 'pt_list' })).products[0];
  assert.equal(visibleParts(p).length, 1);

  await assert.rejects(c({ action: 'pt_list' }, NAPLO), (e) => e.status === 401, 'a napló kódja csak a szinkronhoz jó');
  await assert.rejects(c({ action: 'pt_sync', products: 'x' }), (e) => e.status === 400);
  await assert.rejects(c({ action: 'pt_op', id: 'rossz', op: {} }), (e) => e.status === 404);
});

test('applyOp: hibás adat, az eredeti nem változik', () => {
  const ctx = { now: new Date('2026-11-26T08:00:00Z'), newId: (() => { let i = 0; return () => `n${++i}`; })() };
  const p = syncProduct(null, { folder: '1 - x', programs: progs('R001_1_A.rp4') }, ctx);
  const a = p.parts[0].id;
  assert.equal(p.parts[0].name, 'A');
  assert.throws(() => applyOp(p, { type: 'rossz', part: a }, ctx), PtError);
  assert.throws(() => applyOp(p, { type: 'test_ok', part: 'nincs' }, ctx), PtError);
  assert.throws(() => applyOp(p, { type: 'status', part: a, status: 'x' }, ctx), PtError);
  const q = applyOp(p, { type: 'status', part: a, status: 'ok' }, ctx);
  assert.equal(p.parts[0].status, 'wait');
  assert.equal(q.parts[0].status, 'ok');
  assert.equal(applyOp(q, { type: 'status', part: a, status: 'ok' }, ctx), q);
  assert.equal(syncProduct(q, { folder: '1 - x', programs: progs('R001_1_A.rp4') }, ctx), q, 'nincs változás → ugyanaz');
});

test('verziónkénti infó, összesítő infó, kis finomítás', async () => {
  const ctx = { now: new Date('2026-11-26T10:00:00Z'), newId: (() => { let i = 0; return () => `n${++i}`; })() };
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_SZOGVAS.rp4') }, ctx);
  const a = p.parts[0].id;
  p = applyOp(p, { type: 'note_add', part: a, text: 'Alap: lassú' }, ctx);
  p = applyOp(p, { type: 'info_set', part: a, text: 'Mindig 2 db-ot fogunk be.' }, ctx);
  p = applyOp(p, { type: 'status', part: a, status: 'tweak' }, ctx);
  assert.equal(p.parts[0].status, 'tweak');
  // átírja V1-re: az Alap programmappa eltűnik, a V1 megjelenik → az infók megmaradnak
  p = syncProduct(p, { folder: F7510, programs: progs('R001_V1_2950_7510_SZOGVAS.rp4') }, ctx);
  assert.equal(p.parts[0].id, a);
  assert.equal(p.parts[0].status, 'wait');
  p = applyOp(p, { type: 'note_add', part: a, text: 'V1: jobb' }, ctx);
  const g = notesByVersion(p.parts[0]);
  assert.deepEqual(g.map((x) => [x.v, x.notes.map((n) => n.text)]), [['V1', ['V1: jobb']], ['Alap', ['Alap: lassú']]]);
  assert.equal(p.parts[0].info, 'Mindig 2 db-ot fogunk be.');
  p = applyOp(p, { type: 'note_delete', part: a, note: g[1].notes[0].id }, ctx);
  assert.equal(p.parts[0].notes.length, 1);
  assert.throws(() => applyOp(p, { type: 'note_add', part: a, text: ' ' }, ctx), PtError);
  assert.equal(applyOp(p, { type: 'info_set', part: a, text: 'Mindig 2 db-ot fogunk be.' }, ctx), p);
  const s = summary(applyOp(p, { type: 'status', part: a, status: 'tweak' }, ctx));
  assert.equal(s.tweak, 1);
});

test('saját állapot: bármilyen szöveg + szín, sorrend, összesítés', () => {
  const ctx = { now: new Date('2026-11-26T12:00:00Z'), newId: (() => { let i = 0; return () => `n${++i}`; })() };
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_A.rp4', 'R001_2950_7510_B.rp4', 'R001_2950_7510_C.rp4') }, ctx);
  const [a, b, c] = p.parts.map((x) => x.id);
  assert.throws(() => applyOp(p, { type: 'status_custom', part: a, text: '  ', color: 'violet' }, ctx), PtError);
  assert.throws(() => applyOp(p, { type: 'status_custom', part: a, text: 'Jigre vár', color: 'red;}' }, ctx), PtError);
  p = applyOp(p, { type: 'status_custom', part: a, text: '  Jigre vár  ', color: 'violet' }, ctx);
  p = applyOp(p, { type: 'status', part: b, status: 'ok' }, ctx);
  const A = p.parts.find((x) => x.id === a);
  assert.deepEqual([A.status, A.custom], ['custom', { t: 'Jigre vár', c: 'violet' }]);
  assert.deepEqual([stateOf(A).t, stateOf(A).color], ['Jigre vár', '#7b3fe4']);
  assert.equal(applyOp(p, { type: 'status_custom', part: a, text: 'Jigre vár', color: 'violet' }, ctx), p, 'ugyanaz → nincs változás');
  assert.equal(applyOp(p, { type: 'status_custom', part: a, text: 'x'.repeat(60), color: 'grey' }, ctx).parts.find((x) => x.id === a).custom.t.length, 40);
  // sorrend: Tesztre vár → saját → Kész
  assert.deepEqual(visibleParts(p).map((x) => x.id), [c, a, b]);
  const s = summary(p);
  assert.deepEqual([s.wait, s.custom, s.ok], [1, 1, 1]);
  assert.deepEqual(s.customs.map((x) => [x.t, x.n]), [['Jigre vár', 1]]);
  assert.deepEqual(usedCustoms([p]).map((x) => x.t), ['Jigre vár']);
  // beépített állapotra vissza
  p = applyOp(p, { type: 'status', part: a, status: 'fix' }, ctx);
  assert.equal(stateOf(p.parts.find((x) => x.id === a)).t, 'Javítani kell');
});

test('jelölés: kihúzva / csak teszt / ideiglenes', () => {
  const ctx = { now: new Date('2026-11-26T13:00:00Z'), newId: (() => { let i = 0; return () => `n${++i}`; })() };
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_A.rp4', 'R001_2950_7510_B.rp4', 'R001_2950_7510_C.rp4') }, ctx);
  const [a, b, c] = p.parts.map((x) => x.id);
  assert.throws(() => applyOp(p, { type: 'mark', part: a, mark: 'x' }, ctx), PtError);
  p = applyOp(p, { type: 'mark', part: a, mark: 'strike' }, ctx);
  p = applyOp(p, { type: 'mark', part: b, mark: 'test' }, ctx);
  assert.equal(applyOp(p, { type: 'mark', part: b, mark: 'test' }, ctx), p);
  assert.equal(visibleParts(p).at(-1).id, a, 'a kihúzott a végére kerül');
  const s = summary(p);
  assert.deepEqual([s.parts, s.wait, s.struck], [2, 2, 1], 'a kihúzott nem számít bele');
  p = applyOp(p, { type: 'mark', part: a, mark: null }, ctx);
  assert.equal(p.parts.find((x) => x.id === a).mark, null);
  assert.equal(summary(p).parts, 3);
  // új verzió: a jelölés megmarad
  p = syncProduct(p, { folder: F7510, programs: progs('R001_2950_7510_A.rp4', 'R001_V1_2950_7510_B.rp4', 'R001_2950_7510_C.rp4') }, ctx);
  assert.equal(p.parts.find((x) => x.id === b).mark, 'test');
  void c;
});

test('automatizálva rész + termékállapot', () => {
  const ctx = { now: new Date('2026-11-27T09:00:00Z'), newId: (() => { let i = 0; return () => `n${++i}`; })() };
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_A.rp4', 'R001_2950_7510_B.rp4') }, ctx);
  const [a, b] = p.parts.map((x) => x.id);
  assert.equal(pstateOf(p), 'idle', 'alapból: Áll');
  p = applyOp(p, { type: 'status', part: a, status: 'auto' }, ctx);
  p = applyOp(p, { type: 'test_ok', part: b }, ctx);
  const s = summary(p);
  assert.deepEqual([s.auto, s.ok, s.done, s.complete], [1, 1, 2, true]);
  assert.equal(stateOf(p.parts.find((x) => x.id === a)).t, 'Automatizálva');
  assert.throws(() => applyOp(p, { type: 'pstate', pstate: 'x' }, ctx), PtError);
  const r = p.rev;
  p = applyOp(p, { type: 'pstate', pstate: 'test' }, ctx);
  assert.equal(pstateOf(p), 'test');
  assert.equal(p.rev, r + 1);
  assert.equal(applyOp(p, { type: 'pstate', pstate: 'test' }, ctx), p, 'ugyanaz: nincs változás');
  p = applyOp(p, { type: 'pstate', pstate: 'off' }, ctx);
  assert.equal(pstateOf(p), 'off');
});

test('időmérés: óra a panelen, kézi javítás, teszt leállítja', () => {
  let t = Date.parse('2026-11-27T08:00:00Z');
  const ctx = () => ({ now: new Date(t), newId: (() => { let i = 0; return () => `t${++i}-${t}`; })() });
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_A.rp4', 'R001_V2_2950_7510_B.rp4') }, ctx());
  const [a, b] = p.parts.map((x) => x.id);
  assert.throws(() => applyOp(p, { type: 'time_start', part: a, kind: 'x' }, ctx()), PtError);
  p = applyOp(p, { type: 'time_start', part: a, kind: 'kint' }, ctx());
  assert.equal(applyOp(p, { type: 'time_start', part: a, kind: 'kint' }, ctx()), p, 'már megy');
  t += 20 * 60000;
  p = applyOp(p, { type: 'time_start', part: b, kind: 'test' }, ctx());   // a kint-óra megáll
  assert.equal(runningOf(p).k, 'test');
  assert.equal(p.time[0].ms, 20 * 60000);
  t += 15 * 60000;
  p = applyOp(p, { type: 'test_fix', part: b, text: 'Kezdőpont rossz' }, ctx());
  assert.equal(runningOf(p), null, 'a teszt eredménye leállítja');
  assert.equal(p.time[1].ms, 15 * 60000);
  assert.equal(p.time[1].v, 'V2');
  p = applyOp(p, { type: 'time_fix', part: a, kind: 'prog', min: 90 }, ctx());
  p = applyOp(p, { type: 'time_fix', part: a, kind: 'prog', min: -30 }, ctx());
  assert.throws(() => applyOp(p, { type: 'time_fix', part: a, kind: 'prog', min: 0 }, ctx()), PtError);
  const s = timeSum(p.time, t);
  assert.deepEqual([s.prog, s.fix, s.rob, s.coding], [60, 0, 35, 60].map((m) => m * 60000), 'a régi kint/teszt óra = kint a robotnál');
  // elfelejtett óra: leállítás egy korábbi időpontra
  p = applyOp(p, { type: 'time_start', part: a, kind: 'test' }, ctx());
  const from = Date.parse(runningOf(p).from);
  t += 3 * 3600000;
  assert.throws(() => applyOp(p, { type: 'time_stop', at: new Date(from - 60000).toISOString() }, ctx()), PtError);
  p = applyOp(p, { type: 'time_stop', at: new Date(from + 25 * 60000).toISOString() }, ctx());
  assert.equal(p.time.at(-1).ms, 25 * 60000);
  // véletlen koppintás (10 mp alatt) nem marad meg
  p = applyOp(p, { type: 'time_start', part: a, kind: 'kint' }, ctx());
  t += 3000;
  const n = p.time.length;
  p = applyOp(p, { type: 'time_stop' }, ctx());
  assert.equal(p.time.length, n - 1);
  p = applyOp(p, { type: 'time_delete', entry: p.time[0].id }, ctx());
  assert.equal(timeSum(p.time, t).rob, 40 * 60000);
  assert.deepEqual(timeByVersion(p.parts.find((x) => x.id === a), p.time, t).map((x) => x.v), ['Alap']);
});

test('pt_time: a Teendőim DTPS-mérése havi blobba, a listában a részhez kötve', async () => {
  const { c, store } = harness();
  await c({ action: 'pt_sync', products: [{ folder: F7510, programs: progs('R001_2950_7510_A.rp4', 'R001_V3_2950_7510_A.rp4') }] }, NAPLO);
  const it = { cid: 'c1', folder: F7510, program: 'R001_V3_2950_7510_A.rp4', from: '2026-11-25T09:00:00Z', ms: 5 * 60000 };
  assert.deepEqual(await c({ action: 'pt_time', items: [it] }, NAPLO), { ok: ['c1'] });
  // ugyanaz a munkamenet nőtt; egy rossz tétel kimarad
  const r = await c({ action: 'pt_time', items: [{ ...it, ms: 12 * 60000 }, { cid: 'x', folder: F7510 }] }, NAPLO);
  assert.deepEqual(r.ok, ['c1']);
  assert.equal((await store.get('ptt/2026-11')).c1.ms, 12 * 60000);
  const { products, pctime } = await c({ action: 'pt_list' });
  const p = products[0], all = timeOf(p, pctime);
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].part, all[0].v, all[0].k], [p.parts[0].id, 'V3', 'fix'], 'V3 = javítás');
  await assert.rejects(c({ action: 'pt_time', items: [it] }, 'rossz'), { status: 401 });
});

test('termék-infó: mi újság vele (a régi megmarad)', () => {
  const ctx = { now: new Date('2026-11-27T09:45:00Z'), newId: () => 'x' };
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_A.rp4') }, ctx);
  p = applyOp(p, { type: 'pnote', text: '  Jig rendelve  ' }, ctx);
  assert.equal(p.note.text, 'Jig rendelve');
  assert.equal(applyOp(p, { type: 'pnote', text: 'Jig rendelve' }, ctx), p);
  p = applyOp(p, { type: 'pnote', text: 'Jig megjött' }, ctx);
  assert.deepEqual([p.note.text, p.note_hist.map((x) => x.text)], ['Jig megjött', ['Jig rendelve']]);
  p = applyOp(p, { type: 'pnote', text: '' }, ctx);
  assert.equal(p.note, null);
  assert.equal(p.note_hist.length, 2);
});

test('tesztek (Teszt N indul / vége): számozás, kint idő, DTPS közben, pontok a részekhez', () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const ctx = () => ({ now: new Date(t), newId: (() => { let i = 0; return () => `r${++i}-${t}`; })() });
  const iso = (ms) => new Date(ms).toISOString();
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_V-FAL.rp4', 'R001_V2_2950_7510_OLDAL_L.rp4') }, ctx());
  const [fal, old] = p.parts;
  assert.throws(() => applyOp(p, { type: 'run_end' }, ctx()), PtError, 'nincs futó teszt');
  p = applyOp(p, { type: 'run_start', rid: 'a1', src: 'teendoim' }, ctx());
  assert.equal(testRun(p).n, 1);
  assert.equal(p.pstate, 'test', 'Áll → Tesztelés alatt');
  assert.equal(applyOp(p, { type: 'run_start', rid: 'a1' }, ctx()), p, 'ismételt küldés');
  const start = t;
  // teszt közben 20 perc DTPS javítás (V2) és előtte 30 perc Alap programozás (a teszt előtt)
  const pc = [
    { cid: 'c0', folder: F7510, program: 'R001_2950_7510_V-FAL.rp4', from: iso(start - 40 * 60000), ms: 30 * 60000 },
    { cid: 'c1', folder: F7510, program: 'R001_V2_2950_7510_OLDAL_L.rp4', from: iso(start + 30 * 60000), ms: 20 * 60000 },
  ];
  t += 100 * 60000;
  p = applyOp(p, { type: 'run_end', rid: 'a1', prep: 15, program: 'R001_2950_7510_V-FAL.rp4', text: 'Kezdőpont csúszik\nOLDAL L: varrat vége beég\n\n' }, ctx());
  assert.equal(testRun(p), null);
  assert.equal(applyOp(p, { type: 'run_end', rid: 'a1' }, ctx()), p, 'a vége is ismételhető');
  assert.deepEqual(fal.points.length, 0);
  const pf = p.parts.find((x) => x.id === fal.id), po = p.parts.find((x) => x.id === old.id);
  assert.deepEqual(pf.points.map((x) => x.text), ['Kezdőpont csúszik'], 'az alapértelmezett rész a DTPS-program');
  assert.deepEqual(po.points.map((x) => x.text), ['varrat vége beég'], 'RÉSZ: szöveg → a megnevezett rész');
  assert.equal(po.status, 'fix'); assert.equal(po.tests.at(-1).run, 1);
  const [r] = runStats(p, pc, t);
  assert.deepEqual([r.dur, r.dtps, r.fixIn, r.prep, r.rob].map((x) => x / 60000), [100, 20, 20, 15, 65]);
  assert.deepEqual(r.vers, ['V2']);
  const s = timeSum(timeOf(p, pc, t), t);
  assert.deepEqual([s.prog, s.fix, s.rob, s.prep].map((x) => x / 60000), [30, 20, 80, 15]);
  // a következő darab: Teszt 2; jövőbeli vagy indulás előtti vége hibás
  p = applyOp(p, { type: 'run_start' }, ctx());
  assert.equal(testRun(p).n, 2);
  assert.throws(() => applyOp(p, { type: 'run_end', at: iso(t - 60000) }, ctx()), PtError);
  assert.throws(() => applyOp(p, { type: 'run_end', at: iso(t + 3600000) }, ctx()), PtError);
  t += 60 * 60000;
  p = applyOp(p, { type: 'run_end' }, ctx());
  assert.equal(p.runs[1].ok, true, 'nincs javítanivaló');
  p = applyOp(p, { type: 'run_delete', run: p.runs[1].id }, ctx());
  assert.equal(p.runs.length, 1);
});

test('teszt szakaszok: felrakás / előkészítés / robot / javítás / levétel, DTPS közben, becslés', () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const ctx = () => ({ now: new Date(t), newId: (() => { let i = 0; return () => `q${++i}-${t}`; })() });
  const iso = (ms) => new Date(ms).toISOString(), M = 60000;
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_V-FAL.rp4', 'R001_V2_2950_7510_OLDAL_L.rp4') }, ctx());
  const start = t;
  p = applyOp(p, { type: 'run_start', rid: 'b1', k: 'up' }, ctx());
  assert.throws(() => applyOp(p, { type: 'run_phase', k: 'xx' }, ctx()), PtError);
  t += 12 * M; p = applyOp(p, { type: 'run_phase', rid: 'b1', k: 'prep' }, ctx());
  assert.equal(applyOp(p, { type: 'run_phase', rid: 'b1', k: 'prep' }, ctx()), p, 'ugyanaz a szakasz: nem változik');
  t += 18 * M; p = applyOp(p, { type: 'run_phase', rid: 'b1', k: 'rob' }, ctx());
  t += 19 * M; p = applyOp(p, { type: 'run_phase', rid: 'b1', k: 'pend' }, ctx());
  t += 31 * M; p = applyOp(p, { type: 'run_phase', rid: 'b1', k: 'rob' }, ctx());
  // a telefon késve küldi: a levétel 10 perccel ezelőtt kezdődött – a helyére kerül
  t += 30 * M; p = applyOp(p, { type: 'run_phase', rid: 'b1', k: 'down', at: iso(t - 8 * M) }, ctx());
  assert.equal(phaseNow(testRun(p)).k, 'down');
  p = applyOp(p, { type: 'run_end', rid: 'b1', est: { up: 99 } }, ctx());
  assert.equal(p.runs[0].est, undefined, 'szakaszok mellett nincs becslés');
  assert.equal(applyOp(p, { type: 'run_phase', rid: 'b1', k: 'rob' }, ctx()), p, 'a vége után jött szakasz: eldobja');
  // a pendanton töltött 31 percből 22 a DTPS-ben ment (bent javított)
  const pc = [{ cid: 'c1', folder: F7510, program: 'R001_V2_2950_7510_OLDAL_L.rp4', from: iso(start + 55 * M), ms: 22 * M }];
  const [r] = runStats(p, pc, t);
  assert.equal(r.mode, 'phases');
  assert.deepEqual(['up', 'prep', 'rob', 'pend', 'down', 'dtps'].map((k) => r.ph[k] / M), [12, 18, 41, 9, 8, 22]);
  assert.deepEqual([r.dur, r.prep, r.rob, r.pend].map((x) => x / M), [110, 38, 41, 9]);
  assert.equal(r.segs.reduce((a, x) => a + x.e - x.s, 0), r.dur, 'a sáv kiadja a teszt idejét');
  const s = timeSum(timeOf(p, pc, t), t);
  assert.deepEqual([s.fix, s.rob].map((x) => x / M), [31, 79], 'a pendant-javítás a javításhoz számít');
  // becslés (kint nem nyomott semmit): a maradék a robot
  p = applyOp(p, { type: 'run_start', rid: 'b2' }, ctx());
  t += 60 * M;
  p = applyOp(p, { type: 'run_end', rid: 'b2', est: { up: 10, prep: 15, pend: 0, down: 5, x: 3 } }, ctx());
  assert.deepEqual(p.runs[1].est, { up: 10, prep: 15, pend: 0, down: 5 });
  const r2 = runStats(p, [], t)[1];
  assert.deepEqual([r2.mode, r2.ph.up, r2.ph.prep, r2.ph.down, r2.rob].map((x) => (typeof x === 'number' ? x / M : x)), ['est', 10, 15, 5, 30]);
  assert.equal(r2.segs.reduce((a, x) => a + x.e - x.s, 0), r2.dur);
});

test('teszt részenként: 0611 L és 0610 R külön számozva, átállítható, a hibák a részhez', () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const ctx = () => ({ now: new Date(t), newId: (() => { let i = 0; return () => `z${++i}-${t}`; })() });
  let p = syncProduct(null, { folder: '3100.611-610 R - Konténer cső', programs: progs('R001_V1_3100_0611 L.rp4', 'R001_V13_3100_0610 R.rp4') }, ctx());
  const L = p.parts.find((x) => x.name.includes('0611')), R = p.parts.find((x) => x.name.includes('0610'));
  p = applyOp(p, { type: 'run_start', program: 'R001_V1_3100_0611 L.rp4' }, ctx());
  assert.equal(testRun(p).part, L.id, 'a DTPS-programból');
  assert.equal(runName(p, testRun(p)), `${L.name} · Teszt 1`);
  t += 600000; p = applyOp(p, { type: 'run_end', text: 'csúszik' }, ctx());
  assert.deepEqual(p.parts.find((x) => x.id === L.id).points.map((x) => x.text), ['csúszik'], 'a hiba a teszt részéhez');
  p = applyOp(p, { type: 'run_start', part: R.id }, ctx());
  assert.equal(testRun(p).n, 1, 'a 0610 R saját számozása');
  p = applyOp(p, { type: 'run_part', part: L.id }, ctx());
  assert.deepEqual([testRun(p).part, testRun(p).n], [L.id, 2], 'átállítva: a 0611 L második tesztje');
  p = applyOp(p, { type: 'run_part', part: '' }, ctx());
  assert.deepEqual([testRun(p).part, testRun(p).n, runName(p, testRun(p))], [null, 1, 'Teszt 1'], 'egész termék');
});

test('szünet, idő javítása, jegyzet teszt közben', () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const ctx = () => ({ now: new Date(t), newId: (() => { let i = 0; return () => `w${++i}-${t}`; })() });
  const iso = (ms) => new Date(ms).toISOString(), M = 60000, start = t;
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_V-FAL.rp4') }, ctx());
  p = applyOp(p, { type: 'run_start', rid: 'p1', k: 'rob' }, ctx());
  t += 20 * M; p = applyOp(p, { type: 'run_phase', rid: 'p1', k: 'pause' }, ctx());
  t += 30 * M; p = applyOp(p, { type: 'run_phase', rid: 'p1', k: 'rob' }, ctx());
  p = applyOp(p, { type: 'run_note', rid: 'p1', add: 'kezdőpont csúszik' }, ctx());
  p = applyOp(p, { type: 'run_note', rid: 'p1', add: 'varrat beég' }, ctx());
  assert.equal(testRun(p).draft, 'kezdőpont csúszik\nvarrat beég');
  p = applyOp(p, { type: 'run_draft', text: 'csak ez' }, ctx());
  assert.equal(testRun(p).draft, 'csak ez');
  t += 10 * M;
  // a szünetben 5 percet a DTPS-ben javított: az munka
  const pc = [{ cid: 'c', folder: F7510, program: 'R001_2950_7510_V-FAL.rp4', from: iso(start + 25 * M), ms: 5 * M }];
  let [r] = runStats(p, pc, t);
  assert.deepEqual([r.dur, r.ph.rob, r.ph.pause, r.ph.dtps].map((x) => x / M), [35, 30, 25, 5]);
  p = applyOp(p, { type: 'run_end', rid: 'p1', text: 'csak ez' }, ctx());
  assert.equal(p.runs[0].draft, null);
  // véletlen ott maradt: a vége 3 órával később → javítás
  t += 3 * 60 * M; const id = p.runs[0].id;
  p = applyOp(p, { type: 'run_edit', run: id, to: iso(start + 45 * M), phases: [{ k: 'rob', at: iso(start) }, { k: 'down', at: iso(start + 40 * M) }, { k: 'down', at: iso(start + 41 * M) }, { k: 'xx', at: iso(start) }] }, ctx());
  [r] = runStats(p, [], t);
  assert.deepEqual([r.dur, r.ph.rob, r.ph.down].map((x) => x / M), [45, 40, 5]);
  assert.throws(() => applyOp(p, { type: 'run_edit', run: id, to: iso(start - M) }, ctx()), PtError);
});

test('Megállít / Folytat: az óra áll, a szakasz megy tovább', () => {
  let t = Date.parse('2026-12-01T08:00:00Z');
  const ctx = () => ({ now: new Date(t), newId: (() => { let i = 0; return () => `g${++i}-${t}`; })() });
  const M = 60000;
  let p = syncProduct(null, { folder: F7510, programs: progs('R001_2950_7510_V-FAL.rp4') }, ctx());
  // szakasz nélkül: 10 perc munka, 15 perc áll, 5 perc munka → 15 perc
  p = applyOp(p, { type: 'run_start', rid: 'g1' }, ctx());
  t += 10 * M; p = applyOp(p, { type: 'run_phase', rid: 'g1', k: 'pause' }, ctx());
  assert.deepEqual([phaseNow(testRun(p)).k], ['pause']);
  t += 15 * M; p = applyOp(p, { type: 'run_phase', rid: 'g1', k: 'go' }, ctx());
  assert.deepEqual([phaseNow(testRun(p)).k, phaseNow(testRun(p)).go], [null, true]);
  t += 5 * M;
  let [r] = runStats(p, [], t);
  assert.deepEqual([r.mode, r.dur, r.ph.pause, r.ph.rob].map((x) => (typeof x === 'number' ? x / M : x)), ['none', 15, 15, 15]);
  p = applyOp(p, { type: 'run_end', rid: 'g1', est: { up: 5 } }, ctx());
  [r] = runStats(p, [], t);
  assert.deepEqual([r.mode, r.dur, r.ph.up, r.ph.rob].map((x) => (typeof x === 'number' ? x / M : x)), ['est', 15, 5, 10]);
  // szakasszal: Előkészítés → Megállít → Folytat = az Előkészítés megy tovább
  p = applyOp(p, { type: 'run_start', rid: 'g2', k: 'prep' }, ctx());
  t += 10 * M; p = applyOp(p, { type: 'run_phase', rid: 'g2', k: 'pause' }, ctx());
  t += 20 * M; p = applyOp(p, { type: 'run_phase', rid: 'g2', k: 'go' }, ctx());
  assert.equal(phaseNow(testRun(p)).k, 'prep');
  t += 5 * M;
  [, r] = runStats(p, [], t);
  assert.deepEqual([r.dur, r.ph.prep, r.ph.pause].map((x) => x / M), [15, 15, 20]);
  assert.throws(() => applyOp(p, { type: 'run_phase', rid: 'g2', k: 'xx' }, ctx()), PtError);
});

test('pt_test: a Teendőim gombja a termékmappa alapján', async () => {
  const { c } = harness();
  await c({ action: 'pt_sync', products: [{ folder: F7510, programs: progs('R001_2950_7510_A.rp4') }] }, NAPLO);
  const r1 = await c({ action: 'pt_test', op: 'start', folder: F7510, rid: 'x1' }, NAPLO);
  assert.deepEqual([r1.n, r1.running], [1, true]);
  await assert.rejects(c({ action: 'pt_test', op: 'start', folder: 'nincs ilyen' }, NAPLO), { status: 404 });
  const r2 = await c({ action: 'pt_test', op: 'end', folder: F7510, rid: 'x1', prep: 10, text: 'Valami', program: 'R001_2950_7510_A.rp4' }, NAPLO);
  assert.deepEqual([r2.n, r2.running, r2.points], [1, false, 1]);
  await assert.rejects(c({ action: 'pt_test', op: 'start', folder: F7510 }, 'rossz'), { status: 401 });
  // szakaszok + a futó tesztek lekérése (a telefonról indított is látszik a Teendőimben)
  await c({ action: 'pt_test', op: 'start', folder: F7510, rid: 'x2', k: 'up' }, NAPLO);
  await c({ action: 'pt_test', op: 'phase', folder: F7510, rid: 'x2', k: 'rob' }, NAPLO);
  const st = await c({ action: 'pt_test', op: 'state' }, NAPLO);
  assert.deepEqual(st.runs.map((x) => [x.rid, x.n, x.k]), [['x2', 2, 'rob']]);
  await c({ action: 'pt_test', op: 'end', folder: F7510, rid: 'x2', est: { up: 5 } }, NAPLO);
  assert.deepEqual((await c({ action: 'pt_test', op: 'state' }, NAPLO)).runs, []);
});

test('átnevezett termékmappa (dec. 9., „GI-1” a név végén): a régi termék adatai megmaradnak', async () => {
  // 1) a régi mappa, Alex adataival
  const { store, c, wait } = harness();
  const P = (...n) => progs(...n);
  await c({ action: 'pt_sync', products: [{ folder: '3100.0120 - Kontener eleje', programs: P('R001_3100_0120_ELEJE.rp4', 'R001_3100_0120_SAROK.rp4') }] });
  let p = (await c({ action: 'pt_list' })).products[0];
  const eleje = p.parts.find((x) => x.key === 'ELEJE');
  p = await c({ action: 'pt_op', id: p.id, op: { type: 'test_fix', part: eleje.id, text: 'Kezdőpont rossz' } });
  p = await c({ action: 'pt_op', id: p.id, op: { type: 'pnote', text: 'Jig rendelve' } });
  const oldId = p.id;

  // 2) átnevezés → az új kód egyből a régit viszi tovább
  wait(5);
  await c({ action: 'pt_sync', products: [{ folder: '3100.0120 - Kontener eleje GI-2', programs: P('R001_3100_0120_ELEJE.rp4', 'R001_3100_0120_SAROK.rp4', 'R001_V1_3100_0120_SAROK.rp4') }] });
  let { products } = await c({ action: 'pt_list' });
  assert.equal(products.length, 1);
  p = products[0];
  assert.equal(p.id, oldId); assert.equal(p.name, 'Kontener eleje GI-2'); assert.equal(p.note.text, 'Jig rendelve');
  assert.equal(p.parts.find((x) => x.key === 'ELEJE').status, 'fix');
  assert.deepEqual(p.aka, ['3100.0120 - Kontener eleje']);
});

test('a régi kód által már szétválasztott pár (rejtett régi + új üres) összeolvad a lista betöltésekor', async () => {
  const { store, c, wait } = harness();
  await c({ action: 'pt_sync', products: [{ folder: '3100.0120 - Kontener eleje', programs: progs('R001_3100_0120_ELEJE.rp4') }] });
  let p = (await c({ action: 'pt_list' })).products[0];
  p = await c({ action: 'pt_op', id: p.id, op: { type: 'test_ok', part: p.parts[0].id } });
  const oldId = p.id;
  // a régi viselkedés: elrejtve + új dokumentum az új néven, és közben egy teszt is indult rajta
  wait(5);
  const t = new Date(Date.parse(p.updated_at) + 5000);
  const gone = { ...p, gone: true, updated_at: t.toISOString() };
  await store.set(`pt/${oldId}`, gone);
  let dup = syncProduct(null, { folder: '3100.0120 - Kontener eleje GI-2', programs: progs('R001_3100_0120_ELEJE.rp4', 'R001_V1_3100_0120_ELEJE.rp4') }, { now: t, newId: () => '00000000-0000-4000-8000-0000000000aa' });
  dup = applyOp(dup, { type: 'pnote', text: 'új infó' }, { now: t, newId: () => '00000000-0000-4000-8000-0000000000ab' });
  await store.set(`pt/${dup.id}`, dup);
  await store.set('rbs', { gi: { 50: { pid: dup.id, label: '0120', fin: true } } });

  const { products } = await c({ action: 'pt_list' });
  assert.equal(products.length, 1);
  p = products[0];
  assert.equal(p.id, oldId); assert.equal(p.folder, '3100.0120 - Kontener eleje GI-2');
  assert.equal(p.parts[0].status, 'wait', 'új verzió jött (V1) → tesztre vár, de a régi tesztje megvan');
  assert.equal(p.parts[0].tests.length, 1);
  assert.equal(latestOf(p.parts[0]).v, 'V1');
  assert.equal(p.note.text, 'új infó');
  assert.equal(await store.get(`pt/${dup.id}`), null);
  assert.equal((await store.get(`dpt/${dup.id}`)).merged_into, oldId);
  assert.equal((await store.get('rbs')).gi[50].pid, oldId);
});

test('GI szám a mappanévből → Robot napló beállítás (rbs.gi, auto), átnevezéskor követi', async () => {
  const { store, c, wait } = harness();
  await c({ action: 'pt_sync', products: [
    { folder: '3100.0120 - Kontener eleje hatulja GI-2', programs: progs('R001_3100_0120_ELEJE.rp4') },
    { folder: '2523.0140 - Kis lokharito', programs: [] },
  ] }, NAPLO);
  const p = (await c({ action: 'pt_list' })).products.find((x) => x.sku === '3100.0120');
  let rbs = await store.get('rbs');
  assert.deepEqual(Object.keys(rbs.gi), ['2']);
  assert.equal(rbs.gi['2'].pid, p.id); assert.equal(rbs.gi['2'].auto, true); assert.equal(rbs.gi['2'].fin, true);
  // kézi sor megmarad, a címke az auto soron is
  await c({ action: 'rb_set', gi: { 2: { ...rbs.gi['2'], label: 'Eleje' }, 60: { pid: p.id, label: 'Tárcsa', fin: false } } });
  wait(5);
  // a mappában a szám GI-3-ra változik → a 2-es auto sor eltűnik, a 3-as jön
  await c({ action: 'pt_sync', products: [{ folder: '3100.0120 - Kontener eleje hatulja GI-3', programs: progs('R001_3100_0120_ELEJE.rp4') }] }, NAPLO);
  rbs = await store.get('rbs');
  assert.deepEqual(Object.keys(rbs.gi).sort(), ['3', '60']);
  assert.equal(rbs.gi['3'].pid, p.id);
  assert.equal(rbs.gi['60'].label, 'Tárcsa');
});

test('termékcsoport: egy mappa, több termék (3100.0611 / 0610 + közös Tarcsa), Alex szerkeszti', () => {
  assert.deepEqual(subNums('3100_0610-11 Tarcsa', '3100'), ['0610', '0611']);
  assert.deepEqual(subNums('TesztV_V13_3100_0611 R', '3100'), ['0611']);
  assert.deepEqual(subNums('MAIN', '3100'), []);
  let n = 0; const ctx = { now: new Date('2026-12-11T06:00:00Z'), newId: () => `id${n++}` };
  let p = syncProduct(null, { folder: '3100.611-610 R - Konténer cső GI-1', programs: ['R001_3100_0610-11 Tarcsa.rp4', 'R001_V13_3100_0611 R.rp4', 'R001_TesztV_V13_3100_0611 R.rp4', 'R001_V4_3100_0610 L.rp4'].map((x) => ({ n: x, m: '2026-12-01T08:00:00Z' })) }, ctx);
  const id = (name) => p.parts.find((x) => x.name === name).id;
  let g = groupOf(p);
  assert.deepEqual(g.subs.map((x) => [x.sku, x.parts.map((y) => y.name).sort()]), [['3100.0610', ['3100_0610 L']], ['3100.0611', ['3100_0611 R', 'TesztV_V13_3100_0611 R']]]);
  assert.deepEqual(g.common.map((x) => x.name), ['3100_0610-11 Tarcsa']); assert.equal(g.commonTag, 'mindkettő'); assert.equal(g.auto, true);
  assert.equal(subOfPart(p, id('3100_0610-11 Tarcsa')), 'common');
  // egy terméknél nincs csoport
  assert.equal(groupOf(syncProduct(null, { folder: '2950.5750 - Mokus Kerek', programs: [{ n: 'R001_2950_5750_PALAST.rp4' }] }, ctx)), null);
  // szerkesztés: jelzők, szín, közös jelző, kézi besorolás
  p = applyOp(p, { type: 'group_set', subs: [{ id: 'n0611', sku: '3100.0611', tag: 'jobbos', c: 'blue' }, { id: 'n0610', sku: '3100.0610', tag: 'balos', c: 'nincs' }], common_tag: 'közös', assign: { [id('3100_0610-11 Tarcsa')]: 'n0611' } }, ctx);
  g = groupOf(p);
  assert.deepEqual(g.subs.map((x) => [x.tag, x.c, x.parts.length]), [['jobbos', 'blue', 3], ['balos', null, 1]]);
  assert.equal(g.commonTag, 'közös'); assert.equal(g.common.length, 0); assert.equal(g.auto, false);
  // a szinkron nem írja felül
  const p2 = syncProduct(p, { folder: p.folder, programs: ['R001_3100_0610-11 Tarcsa.rp4', 'R001_V14_3100_0611 R.rp4', 'R001_V4_3100_0610 L.rp4'].map((x) => ({ n: x })) }, ctx);
  assert.equal(groupOf(p2).subs[0].tag, 'jobbos'); assert.equal(p2.parts.find((x) => x.name === '3100_0610-11 Tarcsa').sub, 'n0611');
  // kézi termék (eleje / hátulja, szám nélkül), ismeretlen termék hiba, törölt termék besorolása elvész
  assert.throws(() => applyOp(p, { type: 'group_set', assign: { [id('3100_0610 L')]: 'nincs-ilyen' } }, ctx), PtError);
  p = applyOp(p, { type: 'group_set', subs: [{ id: 'n0610', sku: '3100.0610', tag: 'balos' }] }, ctx);
  assert.equal(p.parts.find((x) => x.name === '3100_0610-11 Tarcsa').sub, undefined);
  // vissza a névből
  p = applyOp(p, { type: 'group_set', subs: null, common_tag: null }, ctx);
  assert.equal(groupOf(p).auto, true); assert.equal(groupOf(p).commonTag, 'mindkettő');
  // üres lista = nincs csoport (Alex kikapcsolta)
  assert.equal(groupOf(applyOp(p, { type: 'group_set', subs: [] }, ctx)), null);
  // saját jelölés (Alex: „csak teszt”) – külön csoport, nem termék; csoport nélküli terméknél is
  p = applyOp(p, { type: 'group_set', assign: { [id('TesztV_V13_3100_0611 R')]: 'x:csak teszt' } }, ctx);
  g = groupOf(p);
  assert.deepEqual(g.others.map((x) => [x.id, x.sku, x.parts.map((y) => y.name)]), [['x:csak teszt', 'csak teszt', ['TesztV_V13_3100_0611 R']]]);
  assert.ok(!g.subs.some((x) => x.parts.some((y) => y.name === 'TesztV_V13_3100_0611 R')));
  assert.equal(subOfPart(p, id('TesztV_V13_3100_0611 R')), 'x:csak teszt');
  const solo = applyOp(applyOp(p, { type: 'group_set', subs: [] }, ctx), { type: 'group_set', assign: { [id('3100_0610 L')]: 'x:próba' } }, ctx);
  assert.deepEqual(groupOf(solo).subs, []); assert.deepEqual(groupOf(solo).others.map((x) => x.sku).sort(), ['csak teszt', 'próba']);
  assert.throws(() => applyOp(p, { type: 'group_set', assign: { [id('3100_0610 L')]: 'x:' } }, ctx), PtError);
});
