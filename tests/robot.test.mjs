// Robot napló tesztjei (public/robot.js + /api/kozpont rb_*):  npm test
// A fixture-ök kitalált bájtok a valódi formátumban (a valódi backup nem kerül a repóba).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackupTime, parseAccum, parseAlarm, parseVars, parseBackup, rbPeriods, rbDays, rbStats, normProg, progMatch,
  errsForProduct, localMs, rbForGy, rbPieces, finGis, wearSince, payback, RbError, giFromFolder, giAuto, giSame, rbSplit, rbEvidence, rbLong } from '../public/robot.js';
import { handle } from '../lib/kozpont-core.mjs';
import { memoryStore } from '../lib/km-core.mjs';

// --- fixture-gyártók ---
function timeFile(y, mo, d, h, mi, s) {
  const b = new Uint8Array(20); b.set([0, 0, 0, 0x10]);
  [y, mo, 3, d, h, mi, s, 500].forEach((v, i) => { b[4 + i * 2] = v >> 8; b[5 + i * 2] = v & 255; });
  return b;
}
const le32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >> 8) & 255; b[o + 2] = (v >> 16) & 255; b[o + 3] = (v >>> 24) & 255; };
function accumFile(pon, run, arc) {   // másodpercben
  const b = new Uint8Array(231);
  b[14] = 2025 & 255; b[15] = 2025 >> 8; b.set([11, 6, 10, 46, 29], 16);
  le32(b, 22, Math.round(pon * 10)); le32(b, 26, Math.round(run * 10)); le32(b, 30, Math.round(arc * 10));
  return b;
}
const CAT = { err: 0x29, weld: 0x2b, alarm: 0x2c, warn: 0x2d };
function alarmFile(recs, empty = 2) {
  const b = new Uint8Array((recs.length + empty) * 143);
  recs.forEach((r, i) => {
    const o = (i + empty) * 143;   // üres rekordok elöl (év 0)
    b[o + 3] = 0x8b; b[o + 5] = CAT[r.k];
    b[o + 21] = r.code.charCodeAt(0); const n = Number(r.code.slice(1)); b[o + 22] = n & 255; b[o + 23] = n >> 8;
    const [d, t] = r.t.split('T'); const [y, mo, dd] = d.split('-').map(Number); const [h, mi, s] = t.split(':').map(Number);
    b[o + 30] = y & 255; b[o + 31] = y >> 8; b.set([mo, dd, h, mi, s], o + 32);
    b.set([0x53, 0x4d, 0x10, 0x04], o + 40);   // szemét a program előtt
    const prog = r.prog === undefined ? '' : `T:${r.prog}`.slice(0, 31);
    for (let i2 = 0; i2 < prog.length; i2++) b[o + 54 + i2] = prog.charCodeAt(i2);
    for (let i2 = 0; i2 < (r.step || '').length; i2++) b[o + 86 + i2] = r.step.charCodeAt(i2);
  });
  return b;
}
function varsFile(list) {   // [{ type: 0x1b, idx, name, v }]
  const parts = [];
  let chk = 0x31;
  for (const x of list) {
    const r = new Uint8Array(4 + 35);
    r[3] = 35; r[4] = 0; r[5] = x.type; r[6] = x.idx >> 16; r[7] = (x.idx >> 8) & 255; r[8] = x.idx & 255;
    r[10] = 0x14; r[12] = 4; r[13] = chk++;
    for (let i = 0; i < x.name.length; i++) r[14 + i] = x.name.charCodeAt(i);
    // GI: 2 bájt LE, utána még 2 bájt (a valódi backupban ugyanaz az érték: 03 00 03 00 – Alex, dec. 9., pendant 3)
    r[34] = x.v & 255; r[35] = (x.v >> 8) & 255; r[36] = x.v & 255; r[37] = (x.v >> 8) & 255;
    r[38] = chk++;
    parts.push(r);
  }
  const end = new Uint8Array([0, 0, 0, 0x1f, 0, 0x47, ...new Array(29).fill(0)]);
  parts.push(end);
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const b64 = (u8) => Buffer.from(u8).toString('base64');

test('MGR_TIME: a backup ideje', () => {
  assert.equal(parseBackupTime(timeFile(2026, 12, 9, 14, 45, 3)), '2026-12-09T14:45:03');
  assert.throws(() => parseBackupTime(new Uint8Array(20)), RbError);
});

test('MNT_ACCUMULATED_TIME: Power ON / Running / Arc ON másodpercben', () => {
  const a = parseAccum(accumFile(2079212.7, 14273.6, 6854));
  assert.equal(a.since, '2025-11-06T10:46:29');
  assert.equal(a.pon, 2079212.7); assert.equal(a.run, 14273.6); assert.equal(a.arc, 6854);
});

test('MGR_ERROR_ALARM: kód, lista, idő, program előtag nélkül, lépés; üres rekord kimarad', () => {
  const e = parseAlarm(alarmFile([
    { k: 'weld', code: 'E7001', t: '2026-12-07T09:49:27', prog: 'V1_3100_0610-11 Tarcsa', step: 'P052' },
    { k: 'warn', code: 'W1020', t: '2026-11-23T14:07:00', prog: 'V6-UJ_2950_7510_OLDAL-L_BELSEJE.rp4', step: 'GP100:GP_HOME' },
    { k: 'err', code: 'E1180', t: '2026-12-08T07:25:09' },
  ]));
  assert.equal(e.length, 3);
  assert.deepEqual(e.map((x) => x.code), ['W1020', 'E7001', 'E1180'], 'időrendben');
  assert.equal(e[1].k, 'weld'); assert.equal(e[1].prog, 'V1_3100_0610-11 Tarcsa'); assert.equal(e[1].step, 'P052');
  assert.equal(e[0].prog, 'V6-UJ_2950_7510_OLDAL-L_BELSE', 'a robot 31 karakterre vágja');
  assert.equal(e[2].prog, '');
});

test('FUNC_VARIABLE: csak a GI-k, átnevezett nevek, 0 kimarad, BE érték felismerve', () => {
  const v = parseVars(varsFile([
    { type: 0x1a, idx: 0, name: 'GB0001', v: 9 },
    { type: 0x1b, idx: 49, name: 'GI0050', v: 7 },
    { type: 0x1b, idx: 50, name: 'GI0051', v: 3 },
    { type: 0x1b, idx: 52, name: 'GI0053', v: -2 },
    { type: 0x1b, idx: 51, name: 'GI0052', v: 0 },
    { type: 0x1b, idx: 97, name: 'Counter MTC', v: 0 },
  ]));
  assert.deepEqual(v.gi, { 50: 7, 51: 3, 53: -2 });
  assert.deepEqual(v.names, { 98: 'Counter MTC' });
});

const day = (d, pon, run, arc, gi50 = 0, h = '14:45:00') => ({ at: `${d}T${h}`, pon, run, arc, gi: gi50 ? { 50: gi50 } : {} });
const BK = [
  day('2026-12-01', 1000, 100, 50),
  day('2026-12-02', 1000 + 8 * 3600, 100 + 3 * 3600, 50 + 3600, 10),   // gyártás: 3 ó futás, 10 db
  day('2026-12-03', 1000 + 9 * 3600, 100 + 3 * 3600 + 20, 50 + 3600, 10),   // csak bekapcsolva
  day('2026-12-05', 1000 + 15 * 3600, 100 + 5 * 3600, 50 + 2 * 3600, 14),   // 2 nap egyben (4-én nincs mentés)
];

test('időszakok: két backup különbsége, besorolás, darab a GI-ből', () => {
  const p = rbPeriods(BK);
  assert.equal(p.length, 3);
  assert.equal(p[0].run, 3 * 3600); assert.equal(p[0].st, 'prod'); assert.deepEqual(p[0].gi, { 50: 10 });
  assert.equal(p[1].st, 'on'); assert.deepEqual(p[1].gi, {});
  assert.equal(p[2].days, 2); assert.deepEqual(p[2].gi, { 50: 4 });
  // lenullázott számláló: az új érték számít
  const r = rbPeriods([day('2026-12-01', 500, 50, 10, 30), day('2026-12-02', 900, 80, 20, 2)]);
  assert.deepEqual(r[0].gi, { 50: 2 }); assert.equal(r[0].run, 30);
});

test('napok: zöld / sárga / üres, több nap egyben a végére', () => {
  const d = rbDays(rbPeriods(BK), '2026-11-30', '2026-12-08', BK[0].at, BK[3].at);
  assert.deepEqual(d.map((x) => x.st), ['none', 'none', 'prod', 'on', 'off', 'prod', 'none', 'none'], 'az utolsó mentés után: még nincs adat');
  assert.equal(d[5].multi, true, 'csütörtök kimaradt');
  const w = rbDays(rbPeriods([day('2026-12-04', 0, 0, 0), day('2026-12-07', 9000, 4000, 100)]), '2026-12-07', '2026-12-08');
  assert.equal(w[0].multi, false, 'péntek → hétfő: csak a hétvége maradt ki');
});

test('statisztika: kihasználtság, ív arány, darab, hibák', () => {
  const errs = [
    { k: 'weld', code: 'E7001', t: '2026-12-02T09:00:00', prog: 'A', step: 'P1' },
    { k: 'weld', code: 'E7001', t: '2026-12-02T09:05:00', prog: 'A', step: 'P1' },
    { k: 'warn', code: 'W1020', t: '2026-12-02T10:00:00', prog: 'A', step: 'P2' },
    { k: 'err', code: 'E1180', t: '2026-11-20T10:00:00', prog: 'B', step: 'P9' },
  ];
  const s = rbStats(rbPeriods(BK), errs, '2026-12-01', '2026-12-08');
  assert.equal(s.run, 5 * 3600); assert.equal(s.pieces, 14); assert.equal(s.prodDays, 2); assert.equal(s.onDays, 1);
  assert.equal(Math.round(s.util * 100), Math.round((5 * 3600 - 20) / (14 * 3600) * 100));
  assert.equal(s.arcPct, (2 * 3600 - 50 + 50) / (5 * 3600));
  assert.equal(s.errs.stops, 2, 'a figyelmeztetés nem megállás');
  assert.equal(s.errs.codes[0].code, 'E7001'); assert.equal(s.errs.progs[0].n, 2);
});

test('programnév: előtag, R001_, csonka .rp4; hosszú névnél elég az eleje', () => {
  assert.equal(normProg('T:V6-UJ_2950_7510_OLDAL-L_BEL.rp'), 'V6_UJ_2950_7510_OLDAL_L_BEL');
  assert.equal(normProg('R001_V6-UJ_2950_7510_OLDAL-L_BEL.rp4'), 'V6_UJ_2950_7510_OLDAL_L_BEL');
  assert.ok(progMatch('V6-UJ_2950_7510_OLDAL-L_BELSEJ', 'R001_V6-UJ_2950_7510_OLDAL-L_BELSEJE.rp4'));
  assert.ok(!progMatch('V1_3100', 'R001_V1_3100_0610 R.rp4'), 'rövid név: csak pontos egyezés');
  const p = { parts: [{ key: 'OLDAL', name: 'OLDAL', versions: [{ v: 'V1', dir: 'R001_V1_2950_7510_OLDAL.rp4' }, { v: 'V2', dir: 'R001_V2_2950_7510_OLDAL.rp4' }] }] };
  const r = errsForProduct(p, [{ k: 'err', code: 'E1', t: '2026-12-01T08:00:00', prog: 'V1_2950_7510_OLDAL', step: 'P5' }, { k: 'err', code: 'E1', t: '2026-12-01T08:01:00', prog: 'V1_2950_7510_OLDAL', step: 'P5' }]);
  assert.equal(r.length, 1); assert.equal(r[0].v, 'V1'); assert.equal(r[0].n, 2); assert.equal(r[0].steps[0].step, 'P5');
});

test('Budapest idő → ms (téli és nyári idő)', () => {
  assert.equal(new Date(localMs('2026-12-09T14:45:00')).toISOString(), '2026-12-09T13:45:00.000Z');
  assert.equal(new Date(localMs('2026-07-10T10:00:00')).toISOString(), '2026-07-10T08:00:00.000Z');
});

test('gyártás: hibák az idején belül, futás a hegesztés arányában, darab a GI-ből', () => {
  const periods = rbPeriods([day('2026-12-01', 0, 0, 0, 0), day('2026-12-02', 8 * 3600, 4 * 3600, 2 * 3600, 6)]);
  const at = (hm) => localMs(`2026-12-02T${hm}:00`);
  const segs = { g1: [{ k: 'heg', from: at('07:00'), to: at('10:00') }], g2: [{ k: 'heg', from: at('11:00'), to: at('12:00') }] };
  const gyList = [{ id: 'g1' }, { id: 'g2' }];
  const errs = [{ k: 'weld', code: 'E7001', t: '2026-12-02T08:00:00', prog: 'X', step: 'P1' }, { k: 'weld', code: 'E7001', t: '2026-12-02T11:30:00', prog: 'X', step: 'P1' }];
  const r = rbForGy(gyList[0], { periods, errs, gyList, segsOf: (g) => segs[g.id], giOf: () => ['50'] });
  assert.equal(r.run, 3 * 3600); assert.equal(r.arc, 1.5 * 3600); assert.equal(r.est, true);
  assert.equal(r.pieces, 5); assert.equal(r.errs.list.length, 1);
});

test('darab termékenként: a Tárcsa zárja a darabot, az R és az L csak lépés', () => {
  const gi = { 50: { pid: 'p1', label: '0611 R', fin: false }, 51: { pid: 'p1', label: '0610 L' }, 52: { pid: 'p1', label: 'Tárcsa', fin: true, min: 40 }, 60: { pid: 'p2', label: 'Más' } };
  const r = rbPieces({ 50: 6, 51: 5, 52: 10, 60: 3, 77: 2 }, gi);
  const p1 = r.find((x) => x.pid === 'p1');
  assert.equal(p1.done, 10); assert.equal(p1.saved, 400); assert.deepEqual(p1.steps.map((x) => x.count), [6, 5, 10]);
  assert.equal(r.find((x) => x.pid === 'p2').done, 3, 'nincs megjelölve: minden GI kész darab');
  assert.equal(r.find((x) => x.pid === null).steps[0].label, 'GI0077');
  assert.deepEqual(finGis('p1', gi), ['52']); assert.deepEqual(finGis('p2', gi), ['60']);
});

test('kopóalkatrész: ívidő a csere óta; megtérülés', () => {
  const bs = [day('2026-12-01', 0, 0, 1000), day('2026-12-02', 0, 0, 1500), day('2026-12-05', 0, 0, 4600)];
  const checks = [{ check_date: '2026-12-02', parts: [{ key: 'aramatado', n: 1 }] }];
  assert.deepEqual(wearSince(checks, rbPeriods(bs), ['aramatado', 'spiral']), [{ key: 'aramatado', date: '2026-12-02', arc: 3100 }, { key: 'spiral', date: null, arc: null }]);
  // Alex, dec. 9.: júl. 10. → dec. 9. mentés, dec. 7-i csere: a hosszú szakasz nem kerül a csere utánra
  const long = rbPeriods([day('2026-07-10', 0, 0, 3300), day('2026-12-09', 0, 0, 6840)]);
  const w = wearSince([{ check_date: '2026-12-07', parts: [{ key: 'aramatado', n: 1 }] }], long, ['aramatado'])[0];
  assert.equal(w.arc, 0); assert.equal(w.unk.arc, 3540);
  // csere után még nincs mentés
  assert.equal(wearSince([{ check_date: '2026-12-10', parts: [{ key: 'aramatado', n: 1 }] }], long, ['aramatado'])[0].wait, true);
  const pb = payback({ price: 12000000, wage: 3000, savedMin: 6000, months: 2 });
  assert.equal(pb.perMonth, 150000); assert.equal(pb.months, 80);
  assert.equal(payback({ price: 0, wage: 1, savedMin: 1, months: 1 }), null);
});

test('szerver: rb_up (kétszer is), rb_list, rb_set; olvasó nem látja az órabért', async () => {
  const store = memoryStore();
  const ctx = { accessCode: 'admin-kod-123456', syncCode: 'naplo-kod-123456', viewerCode: 'olvaso-kod-12345', store, now: new Date('2026-12-09T14:00:00Z') };
  const files = {
    time: b64(timeFile(2026, 12, 9, 14, 45, 0)), accum: b64(accumFile(5000, 300, 100)),
    alarm: b64(alarmFile([{ k: 'weld', code: 'E7001', t: '2026-12-08T09:00:00', prog: 'A', step: 'P1' }, { k: 'err', code: 'E1180', t: '2026-11-30T09:00:00' }])),
    vars: b64(varsFile([{ type: 0x1b, idx: 49, name: 'GI0050', v: 4 }])),
  };
  const call = (action, extra = {}, code = 'naplo-kod-123456') => handle(JSON.stringify({ action, code, ...extra }), ctx);
  const r1 = await call('rb_up', { name: '20261209_144500_TM2000WGH4_2024O0016', files });
  assert.deepEqual(r1, { id: '20261209_144500', at: '2026-12-09T14:45:00', known: false, errs: 2 });
  const r2 = await call('rb_up', { files });
  assert.equal(r2.known, true); assert.equal(r2.errs, 0);
  await assert.rejects(call('rb_up', { files: { ...files, time: b64(new Uint8Array(20)) } }), /MGR_TIME/);
  await call('rb_set', { gi: { 50: { pid: '0b0b0b0b-1111-2222-3333-444444444444', label: '3100.0611 cső', min: 40, fin: true, sub: 'n0611' }, 51: { label: 'rossz sub', sub: '../x' }, x: { label: 'rossz' } }, price: 15000000, wage: 3450 }, 'admin-kod-123456');
  const l = await call('rb_list', {}, 'admin-kod-123456');
  assert.equal(l.backups.length, 1); assert.deepEqual(l.backups[0].gi, { 50: 4 }); assert.equal(l.errs.length, 2);
  assert.deepEqual(Object.keys(l.settings.gi), ['50', '51']); assert.equal(l.settings.gi[50].fin, true); assert.equal(l.settings.gi[50].sub, 'n0611'); assert.equal(l.settings.gi[51].sub, undefined); assert.equal(l.settings.wage, 3450);
  const v = await call('rb_list', {}, 'olvaso-kod-12345');
  assert.equal(v.settings.wage, undefined); assert.equal(v.settings.price, 15000000);
  await assert.rejects(call('rb_set', { price: 1 }, 'olvaso-kod-12345'), /Olvasói/);
});

test('GI a mappanévből (PC tool lista)', () => {
  assert.equal(giFromFolder('3100.611-610 R - Konténer cső GI-1'), 1);
  assert.equal(giFromFolder('2950.7504 - Voorraadmenger S-series  - kad extra   GI-5'), 5);
  assert.equal(giFromFolder('2950.7504 - x GI0050'), 50);
  assert.equal(giFromFolder('2523.0140 - Kis lokharito'), null);
  assert.equal(giFromFolder('2950.GIGA - x'), null);
  const prods = [{ id: 'a', folder: 'x - A GI-1' }, { id: 'b', folder: 'y - B GI-2', gone: true }, { id: 'c', folder: 'z - C' }];
  const g = giAuto(prods, { 7: { pid: 'c', label: 'Tárcsa', fin: true }, 9: { pid: 'q', auto: true } });
  assert.deepEqual(Object.keys(g).sort(), ['1', '7']);
  assert.equal(g[1].pid, 'a'); assert.equal(g[1].auto, true); assert.equal(g[1].fin, true);
  assert.equal(g[7].label, 'Tárcsa');
  assert.ok(giSame(g, giAuto(prods, g)));
  // kézi sor nyer: ugyanaz a szám másik terméknél, vagy a termék kézzel átszámozva (Alex, dec. 9.)
  assert.deepEqual(giAuto(prods, { 1: { pid: 'zz', label: 'kézi' } }), { 1: { pid: 'zz', label: 'kézi' } });
  assert.deepEqual(Object.keys(giAuto(prods, { 20: { pid: 'a', fin: true } })), ['20']);
  // az auto sor címkéje / záró jele megmarad
  assert.equal(giAuto(prods, { 1: { pid: 'a', label: 'Cső', fin: false, auto: true } })[1].label, 'Cső');
});

test('túlóra: a mentés utáni futás a saját napjára kerül (nyomok szerint), az összeg megmarad', () => {
  const B = (at, pon, run, arc, gi) => ({ at, pon, run, arc, gi });
  const per = rbPeriods([B('2026-12-07T14:45:00', 0, 0, 0, { 2: 0 }), B('2026-12-08T14:45:00', 30000, 10000, 5000, { 2: 6 }), B('2026-12-09T14:45:00', 60000, 20000, 10000, { 2: 11 })]);
  // nyom nélkül: mint eddig, a mentés napján
  assert.deepEqual(rbSplit(per, []).map((p) => [p.to.slice(0, 10), p.run, p.est]), [['2026-12-08', 10000, false], ['2026-12-09', 10000, false]]);
  // 12-08 túlóra 15:30–17:30 + 12-09 reggel 7–9 (Gyártás kísérő hegesztés)
  const segs = [{ from: localMs('2026-12-08T15:30:00'), to: localMs('2026-12-08T17:30:00') }, { from: localMs('2026-12-09T07:00:00'), to: localMs('2026-12-09T09:00:00') }];
  const d = rbSplit(per, rbEvidence({ segs }));
  assert.deepEqual(d.map((p) => [p.to.slice(0, 10), p.run, p.gi[2], p.est]), [['2026-12-08', 15000, 9, true], ['2026-12-09', 5000, 2, true]]);
  const s = rbStats(d, [], '2026-12-01', '2027-01-01');
  assert.equal(s.run, 20000); assert.equal(s.gi[2], 11); assert.equal(Math.round(s.pon), 60000);
  // csak a túlórában volt nyom → a második időszak egésze az előző napé
  const d2 = rbSplit(per, rbEvidence({ errs: [{ k: 'weld', t: '2026-12-08T16:00:00' }] }));
  assert.deepEqual(d2.map((p) => [p.to.slice(0, 10), p.run]), [['2026-12-08', 20000], ['2026-12-09', 0]]);
  assert.equal(d2[1].st, 'on');   // a 12-09-i reggeli műszakban be volt kapcsolva
});

test('GI: a régi (4 bájtos) olvasás értékei is javulnak (196611 = 3)', () => {
  const per = rbPeriods([{ at: '2026-12-08T14:45:00', pon: 0, run: 0, arc: 0, gi: { 1: 65537 } }, { at: '2026-12-09T13:20:00', pon: 10, run: 5, arc: 2, gi: { 1: 196611 } }]);
  assert.deepEqual(per[0].gi, { 1: 2 });
});

test('hónapos kimaradás (régi backup): nem a mai napé, külön sor', () => {
  const per = rbPeriods([{ at: '2026-07-10T10:00:00', pon: 0, run: 0, arc: 0, gi: {} }, { at: '2026-12-09T14:20:00', pon: 9e5, run: 30000, arc: 15000, gi: {} }]);
  const d = rbSplit(per, rbEvidence({ errs: [{ k: 'weld', t: '2026-07-10T09:26:00' }, { k: 'weld', t: '2026-12-01T09:00:00' }] }));
  assert.equal(d.length, 0);   // nem kerül a dec. 9-i napra
  assert.equal(rbLong(per).length, 1); assert.equal(rbLong(per)[0].run, 30000);
});

test('kézi darabjavítás (adj): a napra kerül, a szerver menti és megtartja', async () => {
  const { rbApplyAdj } = await import('../public/robot.js');
  const d = rbApplyAdj([{ from: '2026-12-08T14:45:00', to: '2026-12-09T14:20:00', days: 1, pon: 1, run: 1, arc: 1, gi: { 1: 3 }, st: 'prod' }], [{ d: '2026-12-09', n: '1', v: -3 }, { d: '2026-12-10', n: '1', v: 2 }]);
  assert.deepEqual(d.map((p) => [p.to.slice(0, 10), p.gi[1]]), [['2026-12-09', 0], ['2026-12-10', 2]]);
  const store = memoryStore();
  const ctx = { accessCode: 'admin-kod-123456', store, now: new Date('2026-12-09T13:00:00Z') };
  const call = (action, extra = {}) => handle(JSON.stringify({ action, code: 'admin-kod-123456', ...extra }), ctx);
  await call('rb_set', { gi: { 1: { pid: null, label: 'x', fin: true } }, adj: [{ d: '2026-12-09', n: 1, v: -3 }, { d: 'rossz', n: 1, v: 1 }, { d: '2026-12-09', n: 1, v: 1.5 }] });
  assert.deepEqual((await call('rb_list')).settings.adj.map((a) => [a.d, a.n, a.v]), [['2026-12-09', '1', -3]]);
  await call('rb_set', { gi: { 1: { pid: null, label: 'y', fin: true } } });   // a GI számok mentése nem törli a javítást
  assert.equal((await call('rb_list')).settings.adj.length, 1);
});

test('változatok: egy mappában jobbos + balos, mindkettő zárja → külön számol + össz.', () => {
  const g = rbPieces({ 1: 5, 10: 4, 3: 9 }, { 1: { pid: 'p', label: 'Jobb', fin: true }, 10: { pid: 'p', label: 'Bal', fin: true }, 3: { pid: 'p', label: 'Tárcsa', fin: false } });
  assert.equal(g.length, 1); assert.equal(g[0].done, 9);
  assert.deepEqual(g[0].vars.map((v) => [v.label, v.count]), [['Jobb', 5], ['Bal', 4]]);
  assert.equal(rbPieces({ 1: 5 }, { 1: { pid: 'p', fin: true } })[0].vars, null);
});
