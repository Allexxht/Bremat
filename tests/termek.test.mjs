// Termék adatlap tesztjei (public/termek.js + a Robot programok „hand” művelete):  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tkSheet, tkOrder, tkBadge, tkName } from '../public/termek.js';
import { syncProduct, applyOp, PtError } from '../public/programteszt.js';
import { gyNew, gyOp } from '../public/gyartas.js';
import { handle } from '../lib/kozpont-core.mjs';
import { memoryStore } from '../lib/km-core.mjs';

const T = (d, hm) => new Date(`2026-12-${d}T${hm}:00Z`);   // UTC; Budapest = +1 óra
let n = 0; const newId = () => `id${++n}`;
// termékcsoport: egy mappa, két termék (0611 jobbos, 0610 balos) + közös Tárcsa (Alex, dec. 11.)
const FOLDER = '3100.611-610 R - Konténer cső GI-1';
const PROGS = ['R001_3100_0610-11 Tarcsa.rp4', 'R001_V13_3100_0611 R.rp4', 'R001_V4_3100_0610 L.rp4'].map((x) => ({ n: x, m: '2026-10-06T08:00:00Z' }));
const mkP = () => {
  let p = syncProduct(null, { folder: FOLDER, programs: PROGS }, { now: T('01', '08:00'), newId });
  for (const x of p.parts) p = applyOp(p, { type: 'status', part: x.id, status: 'auto' }, { now: T('01', '09:00'), newId });
  return applyOp(p, { type: 'pstate', pstate: 'auto' }, { now: T('01', '09:00'), newId });
};
const part = (p, re) => p.parts.find((x) => re.test(x.name));
// egy gyártás: hegesztés hh óráig, MEO (ok = elsőre jó)
const mkG = (p, id, d, items, hh, ok) => {
  let g = gyNew(p, { items }, { now: T(d, '06:00'), newId: () => id });
  const at = (h) => ({ now: new Date(T(d, '06:00').getTime() + h * 3600000) });
  g = gyOp(g, { type: 'phase', k: 'heg' }, at(0.1));   // 7:06 Budapest – a szünet (8:00) előtt
  g = gyOp(g, { type: 'phase', k: 'meo' }, at(0.1 + hh));
  if (!ok) { g = gyOp(g, { type: 'meo', ok: false, text: 'x' }, at(0.2 + hh)); g = gyOp(g, { type: 'phase', k: 'meo' }, at(0.3 + hh)); }
  return gyOp(g, { type: 'meo', ok: true }, at(0.4 + hh));
};

test('tkName: a mappanév végéről a GI szám le', () => {
  assert.equal(tkName({ name: 'Konténer cső GI-1' }), 'Konténer cső');
  assert.equal(tkName({ name: 'Mokus Kerek' }), 'Mokus Kerek');
});

test('adatlap: kész darab, idő / darab, MEO, a gyorsulás az első gyártáshoz', () => {
  const p = mkP(), r = part(p, /0611/), l = part(p, /0610 L/);
  const items = (k) => [{ key: r.key, label: 'jobbos', n: k }, { key: l.key, label: 'balos', n: k }];
  const g1 = mkG(p, 'g1', '03', items(5), 0.8, false);   // 10 db, 48 perc → 4,8 p/db, javítás után jó (8:00 előtt, szünet nélkül)
  const g2 = mkG(p, 'g2', '10', items(4), 0.4, true);  // 8 db, 24 perc → 3 p/db, elsőre jó
  const S = tkSheet(p, { gyItems: [g1, g2], now: T('17', '08:00').getTime() });
  assert.equal(S.k.done, 18);
  assert.equal(S.k.meoN, 2); assert.equal(S.k.meoOk, 1);
  assert.equal(Math.round(S.k.perPiece / 60000 * 10) / 10, 4);   // 72 perc / 18 db
  assert.equal(Math.round(S.k.perFirst / 60000 * 10) / 10, 4.8); assert.equal(Math.round(S.k.perLast / 60000), 3);
  assert.equal(S.gy[0].id, 'g2', 'a legújabb elöl');
  assert.equal(S.chart.map((c) => c.n).join(','), '10,8', 'a grafikon időrendben');
  assert.equal(S.path.find((x) => x.k === 'auto').on, true);
  assert.equal(S.path.find((x) => x.k === 'gy').n, 2);
});

test('termékcsoport: a kiválasztott termék darabja és programjai (+ a közös)', () => {
  const p = mkP(), r = part(p, /0611/), l = part(p, /0610 L/);
  const g = mkG(p, 'g1', '03', [{ key: r.key, label: 'jobbos', n: 5 }, { key: l.key, label: 'balos', n: 3 }], 1, true);
  const all = tkSheet(p, { gyItems: [g], robot: { done: 8, subs: {} }, now: T('17', '08:00').getTime() });
  assert.equal(all.subs.length, 2);
  const sub = all.subs.find((y) => /0611/.test(y.sku)).id;
  const S = tkSheet(p, { gyItems: [g], robot: { done: 8, subs: { [sub]: 5 } }, sub, now: T('17', '08:00').getTime() });
  assert.equal(S.sub, sub);
  assert.equal(S.k.done, 5);
  assert.equal(S.k.robot, 5);
  assert.deepEqual(S.parts.map((x) => x.name).sort(), [part(p, /Tarcsa/).name, r.name].sort(), 'a 0610 balos programja nincs benne, a közös Tárcsa igen');
  assert.equal(S.parts.find((x) => /Tarcsa/.test(x.name)).common, true);
  assert.equal(tkSheet(p, { gyItems: [g], sub: 'nincs-ilyen' }).sub, null, 'ismeretlen termék → mind');
});

test('kézi perc / darab: a hand művelet, és mennyit spórolt a robot', () => {
  let p = mkP();
  const r = part(p, /0611/);
  p = applyOp(p, { type: 'hand', sub: '', min: '12,5'.replace(',', '.') }, { now: T('17', '08:00'), newId });
  assert.equal(p.hand._, 12.5);
  assert.equal(applyOp(p, { type: 'hand', sub: '', min: 12.5 }, { now: T('17', '08:00'), newId }), p, 'ugyanaz: nem változik');
  assert.throws(() => applyOp(p, { type: 'hand', sub: '', min: -3 }, { now: T('17', '08:00'), newId }), PtError);
  assert.throws(() => applyOp(p, { type: 'hand', sub: '../x', min: 3 }, { now: T('17', '08:00'), newId }), PtError);
  const g = mkG(p, 'g1', '03', [{ key: r.key, label: 'jobbos', n: 10 }], 0.8, true);   // 4,8 p/db
  const S = tkSheet(p, { gyItems: [g], now: T('17', '08:00').getTime() });
  assert.equal(S.k.hand, 12.5);
  assert.equal(Math.round(S.k.saved / 60000), 77, '(12,5 − 4,8) × 10 db');
  const q = applyOp(p, { type: 'hand', sub: '', min: null }, { now: T('17', '08:00'), newId });
  assert.equal('_' in q.hand, false);
});

test('lista: a futó gyártás elöl, aztán Tesztelés alatt, Automatizált, Áll', () => {
  const a = mkP();
  let t = syncProduct(null, { folder: '2950.7510 - Kad', programs: [{ n: 'R001_2950_7510_MAIN.rp4', m: '2026-12-01T08:00:00Z' }] }, { now: T('01', '08:00'), newId });
  t = applyOp(t, { type: 'pstate', pstate: 'test' }, { now: T('01', '08:00'), newId });
  const i = syncProduct(null, { folder: '2950.5750 - Mokus', programs: [{ n: 'R001_2950_5750_PALAST.rp4', m: '2026-12-01T08:00:00Z' }] }, { now: T('01', '08:00'), newId });
  assert.deepEqual(tkOrder([i, a, t]).map((x) => x.sku), ['2950.7510', a.sku, '2950.5750']);
  let g = gyNew(i, { items: [{ key: null, label: '', n: 2 }] }, { now: T('17', '06:00'), newId: () => 'run' });
  g = gyOp(g, { type: 'phase', k: 'heg' }, { now: T('17', '06:10') });
  assert.equal(tkOrder([i, a, t], [g])[0].sku, '2950.5750');
  assert.equal(tkBadge(i, [g]).t, 'Gyártás megy');
});

test('szerver: pt_op hand menti, az olvasó nem írhatja', async () => {
  const store = memoryStore();
  const call = (action, body, code = 'kod-1234567890') => handle(JSON.stringify({ code, action, ...body }), { accessCode: 'kod-1234567890', syncCode: 'kod-1234567890', viewerCode: 'nez-1234567890', store, now: T('17', '08:00') });
  await call('pt_sync', { products: [{ folder: FOLDER, programs: PROGS }] });
  const [p] = (await call('pt_list', {})).products;
  const n2 = await call('pt_op', { id: p.id, op: { type: 'hand', sub: '', min: 20 } });
  assert.equal(n2.hand._, 20);
  await assert.rejects(() => call('pt_op', { id: p.id, op: { type: 'hand', sub: '', min: 5 } }, 'nez-1234567890'));
});
