// Munkanapló statisztika (public/naplo-stat.js):  npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAT_FROM, OT_FROM, otRule, otPay, applyOtAdj, huHolidays, isHoliday, statDays, sumDays, byMonth, chunks, monthDays, shiftMonth } from '../public/naplo-stat.js';

const H = 3600000;

test('ünnepnapok: húsvéthoz kötöttek és dec. 24.', () => {
  const h = huHolidays(2026);
  for (const d of ['2026-04-03', '2026-04-06', '2026-05-25', '2026-12-24', '2026-12-25', '2026-11-01']) assert.ok(h.has(d), d);
  assert.ok(isHoliday('2027-03-29'), '2027 húsvéthétfő');
  assert.ok(!isHoliday('2026-12-03'));
});

test('napok állapota: nov. 5. előtt nem mér, hétköznap mért munka nélkül = hiányzó', () => {
  const rows = statDays({
    from: '2026-11-02', to: '2026-11-12', today: '2026-11-12',
    days: [{ date: '2026-11-03', work: 8 * H, over: H }, { date: '2026-11-05', work: 8 * H, over: 0.5 * H }, { date: '2026-11-07', work: 2 * H, over: 0 }, { date: '2026-11-11', work: 20000, over: 0 }],
    entryDates: new Set(['2026-11-10']),
  });
  const st = Object.fromEntries(rows.map((r) => [r.date, r.status]));
  assert.equal(STAT_FROM, '2026-11-05');
  assert.equal(st['2026-11-03'], 'before');
  assert.equal(rows.find((r) => r.date === '2026-11-03').over, 0, 'nov. 5. előtti túlóra nem számít');
  assert.equal(st['2026-11-05'], 'work');
  assert.equal(st['2026-11-06'], 'miss');
  assert.equal(st['2026-11-07'], 'work', 'szombati munka számít');
  assert.equal(st['2026-11-08'], 'weekend');
  assert.equal(st['2026-11-10'], 'work', 'csak kézi bejegyzés is jelenlét');
  assert.equal(st['2026-11-11'], 'miss', '1 percnél kevesebb mért munka');
  assert.equal(st['2026-11-12'], 'future', 'ma még nem hiányzó');
  const s = sumDays(rows);
  assert.equal(s.over, 0.5 * H);
  assert.deepEqual(s.missed, ['2026-11-06', '2026-11-09', '2026-11-11']);
  assert.equal(s.workDays, 3);
  assert.equal(s.overDays, 1);
});

test('ünnepnap nem hiányzó; hónapok legújabb elöl', () => {
  const rows = statDays({ from: '2026-12-22', to: '2027-01-04', today: '2027-01-05', days: [{ date: '2026-12-22', work: 9 * H, over: H }, { date: '2027-01-04', work: 8 * H, over: 2 * H }] });
  const s = sumDays(rows);
  assert.ok(!s.missed.includes('2026-12-24') && !s.missed.includes('2026-12-25') && !s.missed.includes('2027-01-01'));
  assert.deepEqual(s.missed, ['2026-12-23', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
  const m = byMonth(rows);
  assert.deepEqual(m.map((x) => [x.month, x.over]), [['2027-01', 2 * H], ['2026-12', H]]);
});

test('túlóra: dec. 1-től, legalább 10 perc, akkor egészben', () => {
  assert.equal(OT_FROM, '2026-12-01');
  assert.equal(otRule(50 * 60000, '2026-11-30'), 0, 'november: nem számít');
  assert.equal(otRule(8 * 60000, '2026-12-03'), 0, '15:08 – nem túlóra');
  assert.equal(otRule(10 * 60000, '2026-12-03'), 10 * 60000);
  assert.equal(otRule(50 * 60000, '2026-12-03'), 50 * 60000, '15:50 → 50 p');
  assert.equal(otRule(60 * 60000, '2026-12-03'), 60 * 60000, '16:00 → 1 ó');
  // kerekítés 10 percre
  assert.equal(otRule(62 * 60000, '2026-12-03'), 60 * 60000, '1 ó 2 p → 1 ó');
  assert.equal(otRule(67 * 60000, '2026-12-03'), 70 * 60000, '1 ó 7 p → 1 ó 10 p');
  assert.equal(otRule(65 * 60000, '2026-12-03'), 70 * 60000, '5 percnél felfelé');
  assert.equal(otRule(12 * 60000, '2026-12-03'), 10 * 60000);
  assert.equal(otRule(9.9 * 60000, '2026-12-03'), 0, '10 perc alatt semmi');
  // forintban: 5 óra, 3450 Ft, +50% → 25 875 Ft
  assert.equal(otPay(5 * 3600000, 3450), 25875);
  assert.equal(otPay(5 * 3600000, 3450, 0), 17250);
  assert.equal(otPay(70 * 60000, 3450), 6038);
  assert.equal(otPay(5 * 3600000, 0), 0);
});

test('szeletek, hónap napjai', () => {
  assert.deepEqual(chunks('2026-11-05', '2027-02-10'), [['2026-11-05', '2027-01-06'], ['2027-01-07', '2027-02-10']]);
  assert.equal(monthDays('2026-02').length, 28);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
});

test('túlóra kézi javítása: hozzáad, levon (0 alá nem), csak javításos nap is számít', () => {
  const days = [{ date: '2026-12-01', work: 9 * 3600000, over: 60 * 60000 }, { date: '2026-12-02', work: 9 * 3600000, over: 20 * 60000 }];
  const out = applyOtAdj(days, [{ date: '2026-12-01', min: 60 }, { date: '2026-12-02', min: -30 }, { date: '2026-12-03', min: 30 }]);
  assert.deepEqual(out.map((d) => [d.date, d.over / 60000, d.adj / 60000]), [['2026-12-01', 120, 60], ['2026-12-02', 0, -30], ['2026-12-03', 30, 30]]);
  const rows = statDays({ from: '2026-12-01', to: '2026-12-03', today: '2026-12-03', days: out });
  assert.equal(rows[2].status, 'work');
  assert.equal(sumDays(rows).over, 150 * 60000);
});
