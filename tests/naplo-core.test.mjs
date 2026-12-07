// Egységtesztek a Munkanapló szerveroldali logikájához:  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../lib/naplo-core.mjs';
import { memoryStore } from '../lib/km-core.mjs';

const CODE = 'ABCDE-12345-FGHIJ-67890';
const NOW = new Date('2026-11-04T08:00:00Z');
let n = 0;
const ctx = (store, now = NOW) => ({ store, accessCode: CODE, now, newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` });
const call = (s, o, now) => handle(JSON.stringify({ code: CODE, ...o }), ctx(s, now));
const entry = (x = {}) => ({ date: '2026-11-03', text: ' Huzaladagoló görgő csere ', area: 'Valk robot', hours: '1,5', ...x });

async function rejects(p, status, re) {
  await assert.rejects(p, (e) => { assert.equal(e.status, status); if (re) assert.match(e.message, re); return true; });
}

test('kód kell', async () => {
  const s = memoryStore();
  await rejects(handle(JSON.stringify({ action: 'ping', code: 'rossz' }), ctx(s)), 401);
  assert.deepEqual(await call(s, { action: 'ping' }), { role: 'admin' });
});

test('új bejegyzés: ellenőrzés', async () => {
  const s = memoryStore();
  const c = (e, name = 'Alex') => call(s, { action: 'create', entry: e, name });
  await rejects(c(entry({ text: '  ' })), 400, /mit csináltál/);
  await rejects(c(entry({ date: '2026-02-30' })), 400, /dátum/);
  await rejects(c(entry({ date: '2026-11-06' })), 400, /jövőbeli/);
  await rejects(c(entry({ hours: '30' })), 400, /24/);
  await rejects(c(entry({ hours: 'sok' })), 400, /24/);
  await rejects(c(entry(), ' '), 400, /nevedet/);
  const r = await c(entry());
  assert.equal(r.text, 'Huzaladagoló görgő csere');
  assert.equal(r.hours, 1.5);
  assert.equal(r.iso_week, 45);
  assert.equal(r.version, 1);
  assert.equal(r.author, 'Alex');
  const r2 = await c(entry({ hours: '', area: '' }));
  assert.equal(r2.hours, null);
  assert.equal(r2.area, null);
});

test('időszak: csak a kért napok, dátum szerint', async () => {
  const s = memoryStore();
  for (const d of ['2026-11-04', '2026-11-02', '2026-10-30', '2026-11-08']) {
    await call(s, { action: 'create', entry: entry({ date: d }), name: 'Alex' }, new Date('2026-11-08T10:00:00Z'));
  }
  const w = await call(s, { action: 'range', from: '2026-11-02', to: '2026-11-08' });
  assert.deepEqual(w.map((x) => x.date), ['2026-11-02', '2026-11-04', '2026-11-08']);
  assert.equal((await call(s, { action: 'all' })).length, 4);
  await rejects(call(s, { action: 'range', from: '2026-01-01', to: '2026-12-31' }), 400, /hosszú/);
  await rejects(call(s, { action: 'range', from: '2026-11-08', to: '2026-11-02' }), 400);
});

test('módosítás: a régi változat megmarad, kétszeres felülírás elutasítva', async () => {
  const s = memoryStore();
  const r = await call(s, { action: 'create', entry: entry(), name: 'Alex' });
  const u = await call(s, { action: 'update', id: r.id, version: 1, entry: entry({ text: 'Görgő és spirál csere' }), name: 'Béla' });
  assert.equal(u.version, 2);
  assert.equal(u.updated_by, 'Béla');
  assert.equal(u.author, 'Alex');
  assert.equal(u.created_at, r.created_at);
  // Egy régi változatra épülő módosítás nem írhatja felül csendben.
  await rejects(call(s, { action: 'update', id: r.id, version: 1, entry: entry({ text: 'más' }), name: 'Alex' }), 409, /módosította/);
  const h = await call(s, { action: 'history', id: r.id });
  assert.equal(h.length, 1);
  assert.equal(h[0].text, 'Huzaladagoló görgő csere');
  assert.equal(h[0].replaced_by, 'Béla');
  // Változatlan tartalom: nincs új változat.
  const same = await call(s, { action: 'update', id: r.id, version: 2, entry: entry({ text: 'Görgő és spirál csere' }), name: 'Alex' });
  assert.equal(same.version, 2);
});

test('módosítás másik napra: átkerül, a régi napról eltűnik', async () => {
  const s = memoryStore();
  const r = await call(s, { action: 'create', entry: entry(), name: 'Alex' });
  await call(s, { action: 'update', id: r.id, version: 1, entry: entry({ date: '2026-10-28' }), name: 'Alex' });
  assert.equal((await call(s, { action: 'range', from: '2026-11-02', to: '2026-11-08' })).length, 0);
  const old = await call(s, { action: 'range', from: '2026-10-26', to: '2026-11-01' });
  assert.equal(old.length, 1);
  assert.equal(old[0].iso_week, 44);
  assert.equal((await call(s, { action: 'all' })).length, 1);
});

test('törlés: név kell, másolat marad, utána nincs', async () => {
  const s = memoryStore();
  const r = await call(s, { action: 'create', entry: entry(), name: 'Alex' });
  await rejects(call(s, { action: 'delete', id: r.id, name: '' }), 400, /nevedet/);
  assert.equal(await call(s, { action: 'delete', id: r.id, name: 'Alex' }), true);
  assert.equal((await call(s, { action: 'all' })).length, 0);
  const trash = await s.get(`d/${r.id}`);
  assert.equal(trash.deleted_by, 'Alex');
  await rejects(call(s, { action: 'delete', id: r.id, name: 'Alex' }), 404);
  await rejects(call(s, { action: 'update', id: r.id, version: 1, entry: entry(), name: 'Alex' }), 404);
  await rejects(call(s, { action: 'delete', id: 'nem-uuid', name: 'Alex' }), 404);
});

test('Teendőim állapota: mentés, felülírás, ellenőrzés', async () => {
  const s = memoryStore();
  assert.equal(await call(s, { action: 'todo_status' }), null);
  await rejects(call(s, { action: 'todo_status_set', status: { open: -1, starred: 0 } }), 400, /hátralévő/);
  await rejects(call(s, { action: 'todo_status_set', status: { open: 'x', starred: 0 } }), 400);
  await call(s, { action: 'todo_status_set', name: 'Alex', status: { open: 5, starred: 3, doing: [{ text: '3100.0610', spent_ms: 60000, started_at: 1793790000000 }] } });
  let st = await call(s, { action: 'todo_status' });
  assert.equal(st.open, 5); assert.equal(st.starred, 3); assert.equal(st.doing[0].text, '3100.0610');
  assert.equal(st.doing[0].started_at, 1793790000000);
  assert.equal(st.updated_at, NOW.toISOString());
  await call(s, { action: 'todo_status_set', status: { open: 4, starred: 2 } });
  st = await call(s, { action: 'todo_status' });
  assert.equal(st.open, 4); assert.deepEqual(st.doing, []);
  // az állapot nem keveredik a bejegyzések közé
  assert.equal((await call(s, { action: 'all' })).length, 0);
  await rejects(handle(JSON.stringify({ action: 'todo_status', code: 'rossz' }), ctx(s)), 401);
});

test('napi idősáv: mentés, felülírás, lekérés', async () => {
  const s = memoryStore();
  const t0 = Date.parse('2026-11-03T06:00:00Z');
  const day = (segments, date = '2026-11-03') => ({ date, segments });
  const set = (d) => call(s, { action: 'time_day_set', day: d, name: 'Alex' });
  await rejects(set(day([], '2026-11-07')), 400, /jövőbeli/);
  await rejects(set(day([{ name: 'x', kind: 'todo', start: t0, end: t0 - 1 }])), 400, /befejezés/);
  await rejects(set(day([{ name: 'x', kind: 'todo', start: t0 + 5 * 86400000, end: null }])), 400, /napra/);
  await rejects(set({ date: '2026-11-03' }), 400, /szakasz/);
  assert.equal(await set(day([
    { name: 'DPTS', kind: 'todo', start: t0 + 3600000, end: null },
    { name: 'Általános', kind: 'activity', start: t0, end: t0 + 3600000 },
    { name: '', kind: 'break', start: t0 + 1800000, end: t0 + 2400000 },
    { name: 'Furcsa', kind: 'semmi', start: t0, end: t0 },
    { name: '', kind: 'idle', start: t0 + 2400000, end: t0 + 3000000 },
  ])), true);
  let r = await call(s, { action: 'time_range', from: '2026-11-02', to: '2026-11-08' });
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].segments.map((x) => [x.name, x.kind]), [['Általános', 'activity'], ['Furcsa', 'todo'], ['Szünet', 'break'], ['Megállt az időmérés', 'idle'], ['DPTS', 'todo']]);
  assert.equal(r[0].segments[4].end, null);
  // Automatikus napló: auto (melyik program volt elöl) és away (gép nélkül) fajták
  assert.equal(await set(day([
    { name: 'Excel · árajánlat.xlsx', kind: 'auto', start: t0, end: t0 + 600000 },
    { name: '', kind: 'away', start: t0 + 600000, end: t0 + 1200000 },
    { name: 'Robotnál', kind: 'away', start: t0 + 1200000, end: t0 + 1800000 },
  ], '2026-11-04')), true);
  r = await call(s, { action: 'time_range', from: '2026-11-04', to: '2026-11-04' });
  assert.deepEqual(r[0].segments.map((x) => [x.name, x.kind]), [['Excel · árajánlat.xlsx', 'auto'], ['Gép nélkül', 'away'], ['Robotnál', 'away']]);
  // Felülírás: a teljes nap újra
  await set(day([{ name: 'Általános', kind: 'activity', start: t0, end: t0 + 60000 }]));
  await set(day([{ name: 'E-mail', kind: 'activity', start: t0, end: null }], '2026-11-04'));
  r = await call(s, { action: 'time_range', from: '2026-11-02', to: '2026-11-08' });
  assert.deepEqual(r.map((x) => [x.date, x.segments.length]), [['2026-11-03', 1], ['2026-11-04', 1]]);
  // Műszak vége gomb ideje (shift_end): megmarad, rossz napra nem mehet
  await set({ ...day([{ name: 'Általános', kind: 'activity', start: t0, end: t0 + 60000 }]), shift_end: t0 + 9 * 3600000 });
  r = await call(s, { action: 'time_range', from: '2026-11-03', to: '2026-11-03' });
  assert.equal(r[0].shift_end, t0 + 9 * 3600000);
  await rejects(set({ ...day([]), shift_end: t0 + 9 * 86400000 }), 400, /műszak vége/);
  await rejects(set({ ...day([]), shift_end: 'x' }), 400, /műszak vége/);
  await set(day([{ name: 'Általános', kind: 'activity', start: t0, end: t0 + 60000 }]));
  r = await call(s, { action: 'time_range', from: '2026-11-03', to: '2026-11-03' });
  assert.equal(r[0].shift_end, undefined, 'visszavonás után nincs');
  // Műszak kezdés gomb ideje (shift_start, 2026. dec. 4.): megmarad, rossz napra nem mehet, a vége nem lehet előtte
  await set({ ...day([{ name: 'Általános', kind: 'activity', start: t0, end: t0 + 60000 }]), shift_start: t0 - 3600000, shift_end: t0 + 9 * 3600000 });
  r = await call(s, { action: 'time_range', from: '2026-11-03', to: '2026-11-03' });
  assert.deepEqual([r[0].shift_start, r[0].shift_end], [t0 - 3600000, t0 + 9 * 3600000]);
  await rejects(set({ ...day([]), shift_start: t0 + 9 * 86400000 }), 400, /műszak kezdés/);
  await rejects(set({ ...day([]), shift_start: t0 + 3600000, shift_end: t0 }), 400, /kezdés előtt/);
  // A bejegyzések közé nem kerül
  assert.deepEqual(await call(s, { action: 'range', from: '2026-11-02', to: '2026-11-08' }), []);
  await rejects(call(s, { action: 'time_range', from: '2026-01-01', to: '2026-11-08' }), 400, /hosszú/);
});

test('olvasói kód: naplót lát, írni nem tud, a Teendőim állapotát nem kapja', async () => {
  const s = memoryStore(), VIEW = 'olvaso-kod-12345';
  const c = (o, code) => handle(JSON.stringify({ code, ...o }), { ...ctx(s), viewerCode: VIEW });
  const r = await c({ action: 'create', entry: entry(), name: 'Alex' }, CODE);
  assert.deepEqual(await c({ action: 'ping' }, VIEW), { role: 'viewer' });
  assert.equal((await c({ action: 'range', from: '2026-11-02', to: '2026-11-08' }, VIEW)).length, 1);
  assert.equal((await c({ action: 'all' }, VIEW)).length, 1);
  assert.ok(Array.isArray(await c({ action: 'history', id: r.id }, VIEW)));
  assert.ok(Array.isArray(await c({ action: 'time_range', from: '2026-11-02', to: '2026-11-08' }, VIEW)));
  for (const a of [{ action: 'create', entry: entry(), name: 'X' }, { action: 'update', id: r.id, version: 1, entry: entry(), name: 'X' }, { action: 'delete', id: r.id, name: 'X' }, { action: 'todo_status' }, { action: 'todo_status_set', name: 'X', status: {} }, { action: 'time_day_set', name: 'X', day: {} }]) {
    await rejects(c(a, VIEW), 403, /Olvasói/);
  }
  assert.equal((await c({ action: 'all' }, CODE)).length, 1);
});

test('túlóra kézi javítása: napi előjeles perc, 0 = törlés, olvasó csak nézi', async () => {
  const s = memoryStore(), VIEW = 'olvaso-kod-12345';
  const c = (o, code = CODE) => handle(JSON.stringify({ code, ...o }), { ...ctx(s), viewerCode: VIEW });
  const r = await c({ action: 'ot_adj_set', date: '2026-11-03', min: 60, note: ' kint voltam ', name: 'Alex' });
  assert.equal(r.min, 60); assert.equal(r.note, 'kint voltam');
  await c({ action: 'ot_adj_set', date: '2026-11-02', min: -30 });
  assert.deepEqual((await c({ action: 'ot_adj_list' }, VIEW)).map((x) => [x.date, x.min]), [['2026-11-02', -30], ['2026-11-03', 60]]);
  await c({ action: 'ot_adj_set', date: '2026-11-02', min: 0 });
  assert.equal((await c({ action: 'ot_adj_list' })).length, 1);
  await rejects(c({ action: 'ot_adj_set', date: '2026-11-05', min: 10 }), 400, /dátum/);   // jövő
  await rejects(c({ action: 'ot_adj_set', date: '2026-11-03', min: 1.5 }), 400);
  await rejects(c({ action: 'ot_adj_set', date: '2026-11-03', min: 2000 }), 400);
  await rejects(c({ action: 'ot_adj_set', date: '2026-11-03', min: 10 }, VIEW), 403);
});

test('túlóra beállítás (órabér, pótlék): csak Alex kódjával, olvasó nem látja', async () => {
  const s = memoryStore(), VIEW = 'olvaso-kod-12345';
  const c = (o, code = CODE) => handle(JSON.stringify({ code, ...o }), { ...ctx(s), viewerCode: VIEW });
  assert.equal(await c({ action: 'ot_cfg_get' }), null);
  const r = await c({ action: 'ot_cfg_set', wage: '3000', pct: 50 });
  assert.equal(r.wage, 3000); assert.equal(r.pct, 50);
  assert.equal((await c({ action: 'ot_cfg_get' })).wage, 3000);
  await rejects(c({ action: 'ot_cfg_get' }, VIEW), 403);
  await rejects(c({ action: 'ot_cfg_set', wage: 1 }, VIEW), 403);
  await rejects(c({ action: 'ot_cfg_set', wage: -5 }), 400);
  await rejects(c({ action: 'ot_cfg_set', wage: 3000, pct: 500 }), 400);
});

test('idősáv kézi javítása (tx/): átírás, törlés, kézi szakasz, visszaállítás; a Teendőim küldése nem írja felül', async () => {
  const s = memoryStore(), VIEW = 'olvaso-kod-12345';
  const c = (o, code = CODE) => handle(JSON.stringify({ code, ...o }), { ...ctx(s), viewerCode: VIEW });
  const t0 = Date.parse('2026-11-03T06:00:00Z'), M = 60000;
  const send = () => c({ action: 'time_day_set', name: 'Alex', day: { date: '2026-11-03', segments: [
    { name: 'DTPS', kind: 'todo', start: t0, end: t0 + 60 * M },
    { name: 'Szünet', kind: 'break', start: t0 + 60 * M, end: t0 + 100 * M },
    { name: 'Excel', kind: 'auto', start: t0 + 100 * M, end: t0 + 130 * M },
  ] } });
  await send();
  const get = async () => (await c({ action: 'time_range', from: '2026-11-03', to: '2026-11-03' }))[0];
  const fix = (op) => c({ action: 'time_fix_set', date: '2026-11-03', name: 'Alex', op });
  // a 40 p szünetből 5 p szünet + 35 p munka
  await fix({ ref: { k: t0 + 60 * M }, seg: { name: 'Szünet', kind: 'break', start: t0 + 60 * M, end: t0 + 65 * M } });
  await fix({ ref: null, seg: { name: 'Robotnál · 0610', kind: 'todo', start: t0 + 65 * M, end: t0 + 100 * M, note: 'elfelejtettem kinyomni' } });
  await fix({ ref: { k: t0 + 100 * M }, seg: null });
  let d = await get();
  assert.deepEqual(d.segments.map((g) => [g.name, g.kind, (g.end - g.start) / M, !!g.fixed]), [['DTPS', 'todo', 60, false], ['Szünet', 'break', 5, true], ['Robotnál · 0610', 'todo', 35, true]]);
  assert.equal(d.segments[1].orig.end, t0 + 100 * M);
  assert.deepEqual(d.removed.map((g) => g.name), ['Excel']);
  assert.equal(d.segments[2].note, 'elfelejtettem kinyomni');
  // a Teendőim újra elküldi a napot – a javítás megmarad
  await send();
  assert.equal((await get()).segments.length, 3);
  // visszaállítás + kézi szakasz törlése
  await fix({ ref: { k: t0 + 100 * M }, reset: true });
  await fix({ ref: { id: d.segments[2].ref.id }, seg: null });
  d = await get();
  assert.deepEqual(d.segments.map((g) => g.name), ['DTPS', 'Szünet', 'Excel']);
  await fix({ ref: { k: t0 + 60 * M }, reset: true });
  assert.equal(await s.get('tx/2026-11-03'), null, 'üres javítás: törlődik');
  // hibák, olvasó nem javíthat
  await rejects(fix({ ref: null, seg: { name: 'x', kind: 'todo', start: t0 + 10 * M, end: t0 } }), 400, /később/);
  await rejects(fix({ ref: null, seg: { name: '', kind: 'todo', start: t0, end: t0 + M } }), 400, /mit csináltál/);
  await rejects(fix({ ref: null, seg: { name: 'x', kind: 'semmi', start: t0, end: t0 + M } }), 400, /munka, szünet/);
  await rejects(fix({ ref: { id: 'nincs' }, seg: null }), 400, /kézi szakasz/);
  await rejects(c({ action: 'time_fix_set', date: '2026-11-09', op: { ref: null, seg: { name: 'x', kind: 'todo', start: t0, end: t0 + M } } }), 400, /dátum/);
  await rejects(c({ action: 'time_fix_set', date: '2026-11-03', op: { ref: { k: t0 }, seg: null } }, VIEW), 403, /Olvasói/);
  // csak kézi szakasz egy mérés nélküli napon
  // több lépés egyben (összevont sor), futó szakasz: üres vég = ahogy a Teendőim méri
  await c({ action: 'time_fix_set', date: '2026-11-03', name: 'Alex', ops: [
    { ref: { k: t0 }, seg: { name: 'DTPS javítás', kind: 'todo', start: t0, end: null } },
    { ref: { k: t0 + 100 * M }, seg: null },
  ] });
  d = await get();
  assert.deepEqual(d.segments.map((g) => [g.name, (g.end - g.start) / M]), [['DTPS javítás', 60], ['Szünet', 40]]);
  await rejects(fix({ ref: null, seg: { name: 'x', kind: 'todo', start: t0, end: null } }), 400, /meddig/);
  await rejects(c({ action: 'time_fix_set', date: '2026-11-03', ops: [{ ref: { k: t0 }, reset: true }, { ref: { id: 'nincs' }, seg: null }] }), 400, /kézi szakasz/);
  assert.equal((await get()).segments[0].name, 'DTPS javítás', 'hibás csomag: semmi nem változik');
  await c({ action: 'time_fix_set', date: '2026-11-02', name: 'Alex', op: { ref: null, seg: { name: 'Műhely', kind: 'todo', start: t0 - 86400000, end: t0 - 86400000 + 30 * M } } });
  assert.deepEqual((await c({ action: 'time_range', from: '2026-11-02', to: '2026-11-03' })).map((x) => [x.date, x.segments.length]), [['2026-11-02', 1], ['2026-11-03', 2]]);
});
