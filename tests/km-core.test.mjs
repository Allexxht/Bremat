// Egységtesztek a szerveroldali logikához:  node --test tests/km-core.test.mjs  (vagy: npm test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, memoryStore, isoWeek, normalizeCode, mondayOfIsoWeek } from '../lib/km-core.mjs';
import { WEEKLY_KEYS, FORM_VERSION } from '../public/tasks.js';

const CODE = 'ABCDE-12345-FGHIJ-67890';
const NOW = new Date('2026-09-30T08:00:00Z');
const ctx = (store) => ({ store, accessCode: CODE, now: NOW });
const req = (o) => JSON.stringify(o);
// A heti feladatok mind, Rendben – fn(key) felülírhatja egy-egy tételét.
const items = (fn = () => ({})) => WEEKLY_KEYS.map((key) => ({ key, status: 'ok', ...fn(key) }));
const good = (extra = {}) => ({ form_version: FORM_VERSION, check_date: '2026-09-28', robot: 'Valk robot', inspector: ' Kiss Péter ', items: items(), escalate: false, ...extra });

async function rejects(p, status, re) {
  await assert.rejects(p, (e) => { assert.equal(e.status, status); if (re) assert.match(e.message, re); return true; });
}

test('ISO hét', () => {
  assert.deepEqual(isoWeek('2026-09-28'), { year: 2026, week: 40 });
  assert.deepEqual(isoWeek('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeek('2025-12-29'), { year: 2026, week: 1 });
});

test('kód: rossz, hiányzó, túl rövid szerveroldali kód', async () => {
  const s = memoryStore();
  await rejects(handle(req({ action: 'ping', code: 'rossz' }), ctx(s)), 401, /Hibás/);
  await rejects(handle(req({ action: 'list' }), ctx(s)), 401);
  await rejects(handle(req({ action: 'ping', code: 'x' }), { store: s, accessCode: '' }), 500, /KM_ACCESS_CODE/);
  await rejects(handle(req({ action: 'ping', code: 'short' }), { store: s, accessCode: 'short' }), 500);
});

test('kód: kisbetű, kötőjel nélkül is jó', async () => {
  assert.equal(normalizeCode('abcde 12345-fghij_67890'), 'ABCDE12345FGHIJ67890');
  assert.deepEqual(await handle(req({ action: 'ping', code: 'abcde12345fghij67890' }), ctx(memoryStore())), { role: 'admin' });
});

test('beküldés: hibás lapok elutasítva', async () => {
  const s = memoryStore();
  const sub = (check) => handle(req({ action: 'submit', code: CODE, check }), ctx(s));
  await rejects(sub(good({ items: [] })), 400, /Hiányoznak/);
  await rejects(sub(good({ items: items((k) => (k === 'terulet' ? { status: 'action', note: '' } : {})) })), 400, /mit csináltál: Munkaterület/);
  await rejects(sub(good({ items: items((k) => (k === 'sin' ? { status: 'skip', note: ' ' } : {})) })), 400, /miért maradt el: Robot sínje/);
  await rejects(sub(good({ items: items((k) => (k === 's11' ? { status: null } : {})) })), 400, /Nincs kitöltve: Pisztolyhelyzet/);
  await rejects(sub(good({ items: items().filter((x) => x.key !== 'biztonsag') })), 400, /Hiányzik a lapról: Biztonsági/);
  await rejects(sub(good({ items: [...items(), { key: 'nincs-ilyen', status: 'ok' }] })), 400, /Ismeretlen feladat/);
  await rejects(sub(good({ items: [...items(), { key: 'terulet', status: 'ok' }] })), 400, /Kétszer szerepel/);
  await rejects(sub(good({ escalate: true })), 400, /kinek/);
  await rejects(sub(good({ escalate: undefined })), 400, /továbbjelzés/);
  await rejects(sub(good({ check_date: '2030-01-01' })), 400, /jövőbeli/);
  await rejects(sub(good({ check_date: '2026-02-30' })), 400, /Érvénytelen/);
  await rejects(sub(good({ inspector: '   ' })), 400, /nevének/);
  await rejects(sub(good({ gas_flow_lpm: 'sok' })), 400, /szám/);
  await rejects(sub(good({ gas_flow_lpm: 500 })), 400, /0 és 100/);
  await rejects(sub(good({ form_version: undefined })), 409, /Töltsd újra/);
  await rejects(sub(good({ form_version: 2 })), 409, /Töltsd újra/);
  await rejects(sub(good({ form_version: 3 })), 409, /Töltsd újra/);
  assert.equal((await s.listKeys('check/')).length, 0);
});

test('beküldés, lista, lekérés, jóváhagyás egyszer', async () => {
  const s = memoryStore();
  const id = await handle(req({ action: 'submit', code: CODE, check: good({
    escalate: true, escalate_to: 'Karbantartás', gas_flow_lpm: '14.46',
    items: [...items((k) => (k === 'huto-nez' ? { status: 'action', note: 'Vízcsere' } : k === 'sin' ? { status: 'skip', note: 'Nem volt idő' } : { note: 'eldobandó' })),
      { key: 'hutoviz-csere', status: 'ok' }, { key: 'kerites', status: 'skip', note: 'Később' }],
  }) }), ctx(s));
  const list = await handle(req({ action: 'list', code: CODE }), ctx(s));
  assert.equal(list.length, 1);
  const r = list[0];
  assert.equal(r.id, id);
  assert.equal(r.inspector, 'Kiss Péter');
  assert.equal(r.iso_week, 40);
  assert.equal(r.form_version, FORM_VERSION);
  assert.equal(r.action_count, 1);
  assert.equal(r.skip_count, 2);
  assert.equal(r.cooling_water_changed, '2026-09-28', 'a hűtővíz-csere feladatból jön');
  assert.equal(r.gas_flow_lpm, 14.5);
  assert.equal(r.items.length, WEEKLY_KEYS.length + 2);
  const by = Object.fromEntries(r.items.map((x) => [x.key, x]));
  assert.equal(by.terulet.note, null, 'Rendben tételnél a megjegyzés nem tárolódik');
  assert.equal(by.terulet.title, 'Munkaterület és szerszámok', 'a címet a szerver írja a katalógusból');
  assert.equal(by['huto-nez'].note, 'Vízcsere');
  assert.equal(by.sin.status, 'skip');
  assert.equal(by.sin.note, 'Nem volt idő');

  const got = await handle(req({ action: 'get', code: CODE, id }), ctx(s));
  assert.equal(got.escalate_to, 'Karbantartás');

  const ap = await handle(req({ action: 'approve', code: CODE, id, name: ' Nagy Béla ' }), ctx(s));
  assert.equal(ap.approved_by, 'Nagy Béla');
  await rejects(handle(req({ action: 'approve', code: CODE, id, name: 'Más' }), ctx(s)), 409, /már jóváhagyták/);
  await rejects(handle(req({ action: 'approve', code: CODE, id, name: '' }), ctx(s)), 400);
  await rejects(handle(req({ action: 'get', code: CODE, id: '../../etc' }), ctx(s)), 404);
  await rejects(handle(req({ action: 'get', code: CODE, id: '00000000-0000-0000-0000-000000000000' }), ctx(s)), 404);
});

test('ismeretlen művelet és hibás kérés', async () => {
  const s = memoryStore();
  await rejects(handle(req({ action: 'torol', code: CODE }), ctx(s)), 400, /Ismeretlen/);
  await rejects(handle('nem json', ctx(s)), 400);
  await rejects(handle('x'.repeat(70000), ctx(s)), 413);
});

test('törlés: névvel, a lap átkerül a töröltek közé', async () => {
  const s = memoryStore();
  const sub = () => handle(req({ action: 'submit', code: CODE, check: good() }), ctx(s));
  const id1 = await sub();
  const id2 = await sub();
  const del = (o) => handle(req({ action: 'delete', code: CODE, ...o }), ctx(s));
  await rejects(del({ id: id1, name: '  ' }), 400, /nevedet/);
  await rejects(del({ id: '../x', name: 'Nagy Béla' }), 404);
  await rejects(handle(req({ action: 'delete', code: 'rossz', id: id1, name: 'X' }), ctx(s)), 401);
  assert.equal(await del({ id: id1, name: ' Nagy Béla ' }), true);

  const list = await handle(req({ action: 'list', code: CODE }), ctx(s));
  assert.deepEqual(list.map((r) => r.id), [id2], 'a törölt lap nincs a listában');
  await rejects(handle(req({ action: 'get', code: CODE, id: id1 }), ctx(s)), 404);
  await rejects(del({ id: id1, name: 'Nagy Béla' }), 404, /már törölték/);
  await rejects(handle(req({ action: 'approve', code: CODE, id: id1, name: 'X' }), ctx(s)), 404);

  const trash = await s.listKeys('deleted/');
  assert.deepEqual(trash, [`deleted/${id1}`]);
  const kept = await s.get(trash[0]);
  assert.equal(kept.id, id1);
  assert.equal(kept.deleted_by, 'Nagy Béla');
  assert.equal(kept.deleted_at, NOW.toISOString());
  assert.equal(kept.inspector, 'Kiss Péter', 'a teljes lap megmarad a másolatban');
});

test('törlés: félbemaradt korábbi törlés után is lefut', async () => {
  const s = memoryStore();
  const id = await handle(req({ action: 'submit', code: CODE, check: good() }), ctx(s));
  // mintha egy korábbi törlésnél a másolat elkészült volna, de a törlés nem
  await s.setIfNew(`deleted/${id}`, { id, deleted_by: 'Előző' });
  assert.equal(await handle(req({ action: 'delete', code: CODE, id, name: 'Nagy Béla' }), ctx(s)), true);
  assert.deepEqual(await s.listKeys('check/'), []);
  assert.equal((await s.get(`deleted/${id}`)).deleted_by, 'Előző', 'a meglévő másolat nem íródik felül');
});

test('ISO hét hétfője', () => {
  assert.equal(mondayOfIsoWeek(2026, 40), '2026-09-28');
  assert.equal(mondayOfIsoWeek(2026, 1), '2025-12-29');
  assert.equal(mondayOfIsoWeek(2026, 53), '2026-12-28');
  assert.equal(mondayOfIsoWeek(2025, 53), null, '2025-ben nincs 53. hét');
  assert.equal(mondayOfIsoWeek(2026, 0), null);
  assert.equal(mondayOfIsoWeek('2026', 40), null);
});

test('„Nem üzemelt” hét: jelölés, lista, visszavonás', async () => {
  const s = memoryStore();
  const mark = (o) => handle(req({ action: 'idle_mark', code: CODE, idle: { robot: 'Valk robot', iso_year: 2026, iso_week: 39, marked_by: ' Gál Alex ', ...o } }), ctx(s));
  const list = () => handle(req({ action: 'idle_list', code: CODE }), ctx(s));

  await rejects(mark({ marked_by: ' ' }), 400, /nevedet/);
  await rejects(mark({ iso_week: 41 }), 400, /Jövőbeli/);
  await rejects(mark({ iso_year: 2025, iso_week: 30 }), 400, /régebbi/);
  await rejects(mark({ iso_week: 54 }), 400, /Érvénytelen/);
  await rejects(mark({ robot: '' }), 400, /robot/);
  await rejects(handle(req({ action: 'idle_mark', code: 'rossz', idle: {} }), ctx(s)), 401);

  const rec = await mark({ reason: ' Alkatrészre vár ' });
  assert.equal(rec.marked_by, 'Gál Alex');
  assert.equal(rec.reason, 'Alkatrészre vár');
  assert.equal(rec.created_at, NOW.toISOString());
  await rejects(mark(), 409, /már megjelölték/);
  assert.equal((await mark({ iso_week: 40 })).reason, null, 'az aktuális hét is jelölhető, ok nélkül is');
  assert.deepEqual((await list()).map((r) => r.iso_week), [40, 39]);
  assert.deepEqual(await handle(req({ action: 'list', code: CODE }), ctx(s)), [], 'a jelölés nem lap');

  // Kitöltött lappal rendelkező hét nem jelölhető.
  await handle(req({ action: 'submit', code: CODE, check: good({ check_date: '2026-09-16' }) }), ctx(s));
  await rejects(mark({ iso_week: 38 }), 409, /kitöltött lap/);
  assert.equal((await mark({ iso_week: 38, robot: 'Másik robot' })).robot, 'Másik robot', 'robotonként külön');

  const un = (o) => handle(req({ action: 'idle_unmark', code: CODE, robot: 'Valk robot', iso_year: 2026, iso_week: 39, ...o }), ctx(s));
  await rejects(un({ iso_week: 'x' }), 400);
  assert.equal(await un(), true);
  assert.deepEqual((await list()).map((r) => `${r.iso_week} ${r.robot}`), ['40 Valk robot', '38 Másik robot']);
  assert.equal((await mark({ marked_by: 'Újra' })).marked_by, 'Újra', 'visszavonás után újra jelölhető');
});

test('olvasói kód: lapokat lát, írni nem tud', async () => {
  const s = memoryStore(), VIEW = 'olvaso-kod-12345';
  const c = (o, code) => handle(req({ ...o, code }), { ...ctx(s), viewerCode: VIEW });
  const r = { id: await c({ action: 'submit', check: good() }, CODE) };
  assert.deepEqual(await c({ action: 'ping' }, VIEW), { role: 'viewer' });
  assert.equal((await c({ action: 'list' }, VIEW)).length, 1);
  assert.equal((await c({ action: 'get', id: r.id }, VIEW)).id, r.id);
  assert.deepEqual(await c({ action: 'idle_list' }, VIEW), []);
  for (const a of [{ action: 'submit', check: good({ check_date: '2026-09-21' }) }, { action: 'approve', id: r.id, name: 'X' }, { action: 'delete', id: r.id, name: 'X' }, { action: 'update', id: r.id, name: 'X', check: good() }, { action: 'idle_mark', idle: {} }, { action: 'idle_unmark' }]) {
    await rejects(c(a, VIEW), 403, /Olvasói/);
  }
  assert.equal((await c({ action: 'list' }, CODE)).length, 1);
  await rejects(c({ action: 'ping' }, 'rossz-kod-99999'), 401);
  // ha nincs beállítva (vagy túl rövid / ugyanaz, mint a fő kód), nincs olvasó
  await rejects(handle(req({ action: 'ping', code: VIEW }), ctx(s)), 401);
  await rejects(handle(req({ action: 'ping', code: 'rovid' }), { ...ctx(s), viewerCode: 'rovid' }), 401);
  assert.deepEqual(await handle(req({ action: 'ping', code: CODE }), { ...ctx(s), viewerCode: CODE }), { role: 'admin' });
});

test('alkatrész választólista: szöveg készül, hibák elutasítva', async () => {
  const s = memoryStore();
  const sub = (o) => handle(req({ action: 'submit', code: CODE, check: good(o) }), ctx(s));
  const id = await sub({ parts: [{ key: 'aramatado', qty: 2 }, { key: 'hutofolyadek', qty: 1 }], parts_other_on: true, parts_other: ' kábelkötegelő ', parts_used: 'ezt figyelmen kívül hagyja' });
  const r = await s.get(`check/${id}`);
  assert.deepEqual(r.parts, [{ key: 'aramatado', qty: 2 }, { key: 'hutofolyadek', qty: 1 }]);
  assert.equal(r.parts_other, 'kábelkötegelő');
  assert.equal(r.parts_used, '2 db áramátadó, 1 l hűtőfolyadék, Egyéb: kábelkötegelő');
  await rejects(sub({ parts: [{ key: 'nincs', qty: 1 }] }), 400, /Ismeretlen alkatrész/);
  await rejects(sub({ parts: [{ key: 'spiral', qty: 1 }, { key: 'spiral', qty: 2 }] }), 400, /Kétszer/);
  await rejects(sub({ parts: [{ key: 'spiral', qty: 0 }] }), 400, /Mennyiség/);
  await rejects(sub({ parts: [{ key: 'spiral', qty: 1.5 }] }), 400, /Mennyiség/);
  await rejects(sub({ parts: [], parts_other_on: true, parts_other: '  ' }), 400, /Egyéb/);
  const none = await s.get(`check/${await sub({ parts: [], parts_other: 'kikapcsolt Egyéb szövege nem kell' })}`);
  assert.equal(none.parts_used, null);
  assert.equal(none.parts_other, null);
  // régi kliens: szöveg, mint eddig
  assert.equal((await s.get(`check/${await sub({ parts_used: ' 1 db fúvóka ' })}`)).parts_used, '1 db fúvóka');
});

test('szerkesztés: régi változat megmarad, jóváhagyás törlődik', async () => {
  const s = memoryStore();
  const id = await handle(req({ action: 'submit', code: CODE, check: good() }), ctx(s));
  await handle(req({ action: 'approve', code: CODE, id, name: 'Nagy Béla' }), ctx(s));
  const LATER = new Date('2026-10-01T09:00:00Z');
  const upd = (o, now = LATER) => handle(req({ action: 'update', code: CODE, id, name: ' Gál Alex ', check: good({ parts: [{ key: 'aramatado', qty: 1 }] }), ...o }), { ...ctx(s), now });
  await rejects(upd({ name: ' ' }), 400, /ki módosította/);
  await rejects(upd({ id: '00000000-0000-0000-0000-000000000000' }), 404);
  await rejects(upd({ check: good({ items: [] }) }), 400);
  const r = await upd({});
  assert.equal(r.id, id);
  assert.equal(r.created_at, NOW.toISOString(), 'a beküldés ideje marad');
  assert.equal(r.parts_used, '1 db áramátadó');
  assert.equal(r.edited_by, 'Gál Alex');
  assert.equal(r.edited_at, LATER.toISOString());
  assert.equal(r.edit_count, 1);
  assert.equal(r.approved_by, null, 'újra jóvá kell hagyni');
  const hist = await s.listKeys(`history/${id}/`);
  assert.equal(hist.length, 1);
  const prev = await s.get(hist[0]);
  assert.equal(prev.approved_by, 'Nagy Béla');
  assert.equal(prev.parts_used, null);
  assert.equal((await upd({}, new Date('2026-10-01T10:00:00Z'))).edit_count, 2);
  assert.equal((await s.listKeys(`history/${id}/`)).length, 2);
  assert.equal((await handle(req({ action: 'list', code: CODE }), ctx(s))).length, 1, 'az előzmény nem külön lap');
});

test('szerkesztés: régi változatú lapnál csak az Összegzés', async () => {
  const s = memoryStore();
  const old = { id: 'aaaaaaaa-0000-0000-0000-000000000001', created_at: '2026-09-01T08:00:00Z', form_version: 2, check_date: '2026-09-01', iso_year: 2026, iso_week: 36,
    robot: 'Valk robot', inspector: 'Kiss', items: [{ no: 1, status: 'ok' }], escalate: false, parts_used: null, approved_by: null };
  await s.setIfNew(`check/${old.id}`, old);
  const r = await handle(req({ action: 'update', code: CODE, id: old.id, name: 'Alex', check: { escalate: true, escalate_to: 'Szabó', parts: [{ key: 'gazfuvoka', qty: 1 }], inspector: 'Más', items: [] } }), ctx(s));
  assert.equal(r.form_version, 2);
  assert.equal(r.inspector, 'Kiss', 'a fej és a feladatok nem változnak');
  assert.deepEqual(r.items, old.items);
  assert.equal(r.parts_used, '1 db gázfúvóka');
  assert.equal(r.escalate_to, 'Szabó');
});
