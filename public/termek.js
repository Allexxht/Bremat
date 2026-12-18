// =====================================================================
// Termék adatlap (2026. december 17., Alex: „ez szuper, csináld is meg”) – közös, tiszta logika.
// A Központ #/termek oldala tölti, a tesztek is ezt használják.
//
// Egy lapon minden egy termékről, a meglévő adatokból (új adatfelvétel nincs):
//   - Robot programok (pt): részek, legfrissebb verzió, állapot, tesztek, programozási idő
//   - Gyártás kísérő (gy): gyártások, darab, idő / darab, MEO
//   - Robot napló (rb): a robot számlálója (a darabot záró program) – ezt az oldal adja át
//   - kézi perc / darab (p.hand, a Robot programok „hand” művelete) → mennyit spórolt a robot
// Termékcsoportnál (egy DTPS mappa, több termék – pl. 0611 jobbos / 0610 balos) termékenként is szűrhető.
// =====================================================================
import { visibleParts, countedParts, groupOf, latestOf, stateOf, MARKS, PSTATES, pstateOf, runStats, timeOf, timeSum, testRun, runName } from './programteszt.js';
import { gyStats, gyState, gyNow, GY_PHASES, gyIsTermek } from './gyartas.js';

const ms = (v) => (typeof v === 'number' ? v : Date.parse(v));

/** A termék mostani címkéje a listában: futó gyártás > futó teszt > a termék állapota. */
export function tkBadge(p, gyItems = []) {
  const g = gyItems.find((x) => x.pid === p.id && ['run', 'meo'].includes(gyState(x)));
  if (g) return { k: 'gy', t: gyState(g) === 'meo' ? 'MEO-nál' : 'Gyártás megy', g };
  if (testRun(p)) return { k: 'run', t: 'Teszt megy' };
  const s = pstateOf(p);
  return { k: s, t: PSTATES[s].t };
}
const BADGE_ORDER = { gy: 0, run: 1, test: 2, auto: 3, idle: 4, off: 5 };
/** A lista sorrendje: ami most megy, elöl; utána Tesztelés alatt → Automatizált → Áll → Munkán kívül. */
export function tkOrder(products, gyItems = []) {
  return (products || []).filter((p) => !p.gone)
    .map((p) => ({ p, b: tkBadge(p, gyItems) }))
    .sort((a, b) => (BADGE_ORDER[a.b.k] ?? 9) - (BADGE_ORDER[b.b.k] ?? 9) || String(a.p.sku).localeCompare(String(b.p.sku)))
    .map((x) => x.p);
}

/** A termék neve a fejléchez: a DTPS mappanév végén lévő „GI-7” nem kell. */
export const tkName = (p) => String(p?.name || '').replace(/\s*GI[\s_-]?\d+\s*$/i, '').trim();

/**
 * Az adatlap egy termékre (sub: a csoport egy termékének id-je, null = mind).
 * gyItems: az összes gyártás; officeOf(id): a gépnél töltött idő a gyártáshoz; robot: { done, subs: { id: db } } | null;
 * finLabels: a darabot záró programok nevei (kisbetűvel) – a Programok táblában jelöljük.
 */
export function tkSheet(p, { pc = [], gyItems = [], officeOf = () => [], robot = null, finLabels = new Set(), sub = null, now = Date.now() } = {}) {
  const grp = groupOf(p);
  const sb = grp && sub ? grp.subs.find((x) => x.id === sub) || null : null;
  const all = visibleParts(p);
  // a kiválasztott termék programjai + a közösek (pl. a Tárcsa mindkettőhöz)
  const parts = sb ? all.filter((x) => sb.parts.includes(x) || grp.common.includes(x)) : all;
  const ids = new Set(parts.map((x) => x.id)), keys = new Set((sb ? sb.parts : all).map((x) => x.key));
  const inSub = (partId) => !sb || !partId || ids.has(partId);
  const others = grp ? new Set(grp.others.flatMap((o) => o.parts.map((x) => x.id))) : new Set();

  // Programok
  const runs = runStats(p, pc, now);
  const rows = parts.map((x) => {
    const v = latestOf(x), st = stateOf(x), mk = MARKS[x.mark] || null;
    const name = String(x.name || '').trim().toLowerCase();
    return { id: x.id, name: x.name, v: v?.v || '', m: v?.m || null, st, mark: mk ? { k: x.mark, t: mk.t } : null,
      tests: runs.filter((r) => r.part === x.id).length, fin: finLabels.has(name), common: !!grp && grp.common.includes(x), other: others.has(x.id) };
  });

  // Gyártások (a legújabb elöl); csoportnál a kiválasztott termék darabja
  const gys = gyItems.filter((g) => g.pid === p.id).map((g) => {
    const s = gyStats(g, officeOf(g.id), now), state = gyState(g), e = gyNow(g);
    const its = g.items || [];
    const mine = sb ? its.filter((x) => x.key && keys.has(x.key)) : its;
    // Termékenként felvett gyártás (dec. 18.): egy szám az egész termékre, a programok listája nem kell
    const pieces = gyIsTermek(g) ? (mine.length || !sb ? g.n || 0 : 0) : mine.reduce((a, x) => a + (x.n || 0), 0);
    return { id: g.id, from: s.from ?? ms(g.created_at), done_at: g.done_at ? ms(g.done_at) : null, state, pieces, all: s.pieces, items: gyIsTermek(g) ? [] : mine,
      total: s.total, perPiece: s.perPiece, firstOk: s.firstOk, meoRounds: s.meoRounds, javRounds: s.jav.length,
      phase: e ? { k: e.k, t: e.k === 'off' && e.info ? e.info : (GY_PHASES[e.k] || GY_PHASES.off).t, at: ms(e.at) } : null };
  }).filter((g) => !sb || g.pieces > 0).sort((a, b) => (b.from || 0) - (a.from || 0));
  const closed = gys.filter((g) => g.state === 'done').sort((a, b) => a.done_at - b.done_at);
  const live = gys.filter((g) => g.state === 'run' || g.state === 'meo');
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const cAll = sum(closed, (g) => g.all), cTot = sum(closed, (g) => g.total);
  const perPiece = cAll ? cTot / cAll : 0;
  const per = (g) => (g.all ? g.total / g.all : 0);
  const hand = p.hand?.[sb ? sb.id : '_'] ?? null;
  const done = sum(closed, (g) => g.pieces);
  const k = {
    done, making: sum(live, (g) => g.pieces), robot: robot ? (sb ? robot.subs?.[sb.id] ?? null : robot.done) : null,
    perPiece, perFirst: closed.length > 1 ? per(closed[0]) : 0, perLast: closed.length > 1 ? per(closed[closed.length - 1]) : 0,
    meoOk: closed.filter((g) => g.firstOk).length, meoN: closed.length, hand,
    saved: hand && perPiece && done ? (hand * 60000 - perPiece) * done : null,   // ms: (kézi − robot) × kész darab
  };

  // Útja eddig: programozás → tesztek → automatizált → gyártás
  const ents = timeOf(p, pc, now).filter((e) => e.src !== 'run' && inSub(e.part));
  const t = timeSum(ents, now);
  const myRuns = runs.filter((r) => inSub(r.part));
  const testMs = sum(myRuns, (r) => (r.rob || 0) + (r.prep || 0) + (r.pend || 0)) + t.rob;
  const firstProg = parts.filter((x) => !others.has(x.id)).flatMap((x) => x.versions || []).map((v) => v.m).filter(Boolean).sort()[0] || null;
  const autoParts = countedParts(p).filter((x) => ids.has(x.id) && !others.has(x.id));
  const isAuto = pstateOf(p) === 'auto' || (autoParts.length > 0 && autoParts.every((x) => x.status === 'auto'));
  const firstGy = gys.length ? Math.min(...gys.map((g) => g.from || Infinity)) : null;
  const path = [
    { k: 'prog', t: 'Programozás', on: !!firstProg || t.coding > 0, at: firstProg, ms: t.coding },
    { k: 'test', t: 'Tesztek', on: myRuns.length > 0, n: myRuns.filter((r) => r.to).length, ms: testMs },
    { k: 'auto', t: 'Automatizált', on: isAuto, at: isAuto ? p.pstate_at || null : null },
    { k: 'gy', t: 'Gyártás', on: gys.length > 0, at: Number.isFinite(firstGy) ? new Date(firstGy).toISOString() : null, n: gys.length },
  ];

  // Most: futó gyártás, különben futó teszt
  const tr = testRun(p);
  const nowBox = live.length ? { k: 'gy', g: live[0] } : tr && inSub(tr.part) ? { k: 'test', name: runName(p, tr), at: ms(tr.from) } : null;

  return { grp, sub: sb ? sb.id : null, subs: grp ? grp.subs.map((x) => ({ id: x.id, sku: x.sku, tag: x.tag })) : [], parts: rows, gy: gys, k, path, now: nowBox,
    chart: gys.filter((g) => g.state !== 'wait').slice(0, 6).reverse().map((g) => ({ id: g.id, at: g.from, n: g.pieces, per: g.state === 'done' ? per(g) : null, live: g.state !== 'done' && g.state !== 'wait' })) };
}
