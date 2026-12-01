// A Cloudflare D1 tároló (lib/d1-store.mjs) és a költözés (lib/koltozes-core.mjs)
// tesztjei. A D1-et a Node beépített SQLite-ja helyettesíti (ugyanaz az SQL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { d1Store } from '../lib/d1-store.mjs';
import { memoryStore } from '../lib/km-core.mjs';
import { handle as naplo } from '../lib/naplo-core.mjs';
import { exportPage, importPage, counts, PAGE } from '../lib/koltozes-core.mjs';

const CODE = 'ABCDE-12345-FGHIJ-67890';

// Minimális D1 utánzat (prepare/bind/first/all/run/batch).
function fakeD1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    async first() { return sql.prepare(q).get(...args) ?? null; },
    async all() { return { results: sql.prepare(q).all(...args) }; },
    async run() { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    prepare: (q) => stmt(q),
    async batch(list) {
      sql.exec('BEGIN');
      try { const out = []; for (const s of list) out.push(await s.run()); sql.exec('COMMIT'); return out; }
      catch (e) { sql.exec('ROLLBACK'); throw e; }
    },
  };
}

for (const [name, make] of [['memoryStore', () => memoryStore()], ['d1Store', () => d1Store(fakeD1(), 'naplo')]]) {
  test(`tároló-szerződés: ${name}`, async () => {
    const s = make();
    assert.equal(await s.get('a'), null);
    assert.equal(await s.setIfNew('a', { x: 1 }), true);
    assert.equal(await s.setIfNew('a', { x: 2 }), false);
    assert.deepEqual(await s.get('a'), { x: 1 });
    const { data, etag } = await s.getWithEtag('a');
    assert.deepEqual(data, { x: 1 });
    assert.equal(await s.setIfMatch('a', { x: 3 }, etag), true);
    assert.equal(await s.setIfMatch('a', { x: 4 }, etag), false, 'régi etag-gel nem írhat');
    assert.equal(await s.setIfMatch('nincs', { x: 4 }, etag), false);
    assert.deepEqual(await s.get('a'), { x: 3 });
    await s.set('b/1', 'szöveg'); await s.set('b/2', [1, 2]); await s.set('c', null === null ? 0 : 1);
    assert.deepEqual((await s.listKeys('b/')).sort(), ['b/1', 'b/2']);
    assert.equal((await s.listKeys('')).length, 4);
    await s.delete('b/1');
    assert.deepEqual(await s.listKeys('b/'), ['b/2']);
    assert.equal(await s.get('b/1'), null);
  });
}

test('d1Store: a névterek külön vannak', async () => {
  const db = fakeD1();
  await d1Store(db, 'naplo').set('k', 1);
  assert.equal(await d1Store(db, 'kozpont').get('k'), null);
  assert.deepEqual(await d1Store(db, 'kozpont').listKeys(''), []);
});

test('naplo-core D1-en: létrehozás és lista', async () => {
  const store = d1Store(fakeD1(), 'naplo');
  const ctx = { store, accessCode: CODE, now: new Date('2026-11-04T08:00:00Z') };
  const e = await naplo(JSON.stringify({ code: CODE, action: 'create', name: 'Alex', entry: { date: '2026-11-03', text: 'Teszt', area: 'Valk robot', hours: '1' } }), ctx);
  assert.equal(e.text, 'Teszt');
  assert.ok((await store.listKeys('')).length >= 1);
});

test('költözés: export → import, megismételhető, pontos tükör', async () => {
  const src = { 'km-checks': memoryStore(), naplo: memoryStore(), kozpont: memoryStore() };
  for (let i = 0; i < PAGE * 2 + 5; i++) await src.naplo.set(`e/${String(i).padStart(3, '0')}`, { i, t: 'árvíztűrő' });
  await src.kozpont.set('projects', [{ id: 1 }]);
  const db = fakeD1();
  const fetchFn = async (url, init) => {
    assert.equal(url, 'https://bremat-stuff.netlify.app/api/export');
    try { return Response.json({ data: await exportPage(init.body, { stores: src, accessCode: CODE }) }); }
    catch (e) { return Response.json({ error: e.message }, { status: e.status || 500 }); }
  };
  const copy = async (store) => {
    let offset = 0, n = 0;
    while (offset !== null) {
      const r = await importPage(JSON.stringify({ code: CODE, source: 'https://bremat-stuff.netlify.app/', store, offset }), { db, accessCode: CODE, fetchFn });
      n += r.copied; offset = r.next;
    }
    return n;
  };
  // D1-ben előre van "teszt" szemét → a másolás eltünteti.
  await d1Store(db, 'naplo').set('szemet', 1);
  assert.equal(await copy('naplo'), PAGE * 2 + 5);
  assert.equal(await copy('kozpont'), 1);
  assert.equal(await copy('km-checks'), 0);
  assert.equal(await copy('naplo'), PAGE * 2 + 5, 'másodszor is megy');
  assert.equal(await d1Store(db, 'naplo').get('szemet'), null);
  assert.deepEqual(await d1Store(db, 'naplo').get('e/007'), { i: 7, t: 'árvíztűrő' });
  assert.deepEqual(await counts(JSON.stringify({ code: CODE }), { db, accessCode: CODE }), { 'km-checks': 0, naplo: PAGE * 2 + 5, kozpont: 1 });
});

test('költözés: rossz kód, idegen forrás, ismeretlen tároló', async () => {
  const db = fakeD1();
  const opt = { db, accessCode: CODE, fetchFn: async () => { throw new Error('nem hívható'); } };
  const imp = (o) => importPage(JSON.stringify({ code: CODE, source: 'https://bremat-stuff.netlify.app', store: 'naplo', ...o }), opt);
  await assert.rejects(imp({ code: 'rossz' }), { status: 401 });
  await assert.rejects(imp({ source: 'https://gonosz.example' }), /forrás/);
  await assert.rejects(imp({ source: 'https://bremat-stuff.netlify.app.gonosz.example' }), /forrás/);
  await assert.rejects(imp({ store: 'mas' }), /tároló/);
  await assert.rejects(exportPage(JSON.stringify({ code: 'rossz', store: 'naplo' }), { stores: {}, accessCode: CODE }), { status: 401 });
});
