// =====================================================================
// Gyártás kísérő – közös logika (a böngésző és a szerver is ezt tölti,
// mint a programteszt.js-t). 1. változat (2026. december 3., Alex).
//
// Egy gyártás = egy kártya: egy AUTOMATIZÁLT termék (Robot programok), darab
// részenként (pl. 0610 R × 5, 0611 L × 5). Út: Vár → Előkészület → Hegesztés →
// Utómunka → Javítás → MEO-nál → (nem jó: újra Javítás → MEO) → Lezárva.
//
// Nincs óra indítás: Alex csak a SZAKASZT mondja meg (telefon a robotnál, vagy
// visszaérve a Teendőim kérdez). Az idő = a szakaszok ideje, MÍNUSZ
//   - amíg a gépnél volt (a Teendőim percenként jelez, ha a gépet használja;
//     legalább 3 perc egyben = iroda, nem számít),
//   - a műszak szünetei (8:00–8:15, 10:15–10:30, 12:00–12:30),
//   - a „MEO-nál” és az „Áll” szakasz.
// =====================================================================

export const GY_PHASES = {
  ele: { t: 'Előkészület', s: 'köszörülés, anyag, felrakás', c: '#6b7fa3', n: true },
  heg: { t: 'Hegesztés', s: 'robot megy', c: '#0e8ea3', n: true },
  uto: { t: 'Utómunka', s: 'levétel, takarítás', c: '#6a4bc4', n: true },
  jav: { t: 'Javítás', s: 'köszörülés, kézi javítás', c: '#e8631c', n: true },
  meo: { t: 'MEO-nál', s: 'nem számít', c: '#1e9a4e', n: false },
  off: { t: 'Áll', s: 'szünet, vár – nem számít', c: '#9aa3b2', n: false },
};
export const WORK_KEYS = ['ele', 'heg', 'uto', 'jav'];
export const GY_STATES = {
  wait: { t: 'Vár', c: '#9aa3b2' },
  run: { t: 'Folyamatban', c: '#0e8ea3' },
  meo: { t: 'MEO-nál', c: '#1e9a4e' },
  done: { t: 'Lezárva', c: 'var(--text)' },   // sötét témában világos
};
/** Műszak szünetek (Budapest idő, perc) – Alex, 2026. nov. 16. */
export const BREAKS = [[480, 495], [615, 630], [720, 750]];
export const OFFICE_MIN = 180000;   // ennyi egyben a gépnél = iroda
const PING_GAP = 180000;            // két jel között ennyi még ugyanaz az irodai darab
const SEG_MAX = 12 * 3600000;       // egy elfelejtett szakasz legfeljebb 12 óra
const MAX = { ev: 400, meo: 30, items: 200, office: 3000 };   // items: a Mixernek ~30 programja van

export class GyError extends Error {}
const fail = (m) => { throw new GyError(m); };
const str = (v, max) => { if (v === null || v === undefined) return ''; return String(v).trim().slice(0, max); };
const ms = (v) => (typeof v === 'number' ? v : Date.parse(v));

/** Mi van most: wait | run | meo | done */
export function gyState(g) {
  if (g.done_at) return 'done';
  const ev = g.ev || [];
  if (!ev.length) return 'wait';
  return ev[ev.length - 1].k === 'meo' ? 'meo' : 'run';
}
export const gyNow = (g) => { const ev = g.ev || []; return ev.length ? ev[ev.length - 1] : null; };
// Két mód (Alex, 2026. dec. 18.):
//   részenként (alap): minden programnak saját darabja, a darab = összeg (pl. 0610 R × 5 + 0611 L × 5 = 10);
//   termékenként (mode 'termek'): EGY szám (pl. 5 Mixer) – minden program ennyit kap, a darab = ez a szám.
export const gyIsTermek = (g) => g?.mode === 'termek';
export const gyPieces = (g) => (gyIsTermek(g) ? g.n || 0 : (g.items || []).reduce((a, x) => a + (x.n || 0), 0));
export const gyItemsText = (g) => (gyIsTermek(g) ? `${g.n} db${(g.items || []).length > 1 ? ` · mind a ${g.items.length} program` : ''}`
  : (g.items || []).map((x) => (x.label ? `${x.label} × ${x.n}` : `${x.n} db`)).join(' · '));
// Darabonkénti állapot (Alex, 2026. dec. 18.): egy gyártáson belül minden darab maga lép tovább
// (pl. 9 Mixerből 1 van a robotban, 8 vár). g.pc = { <sorszám>: { k, at } }; ami nincs benne, az „Vár”.
export const GY_PC = {
  wait: { t: 'Vár', c: '#9aa3b2' },
  ele: { t: GY_PHASES.ele.t, c: GY_PHASES.ele.c },
  heg: { t: GY_PHASES.heg.t, c: GY_PHASES.heg.c },
  uto: { t: GY_PHASES.uto.t, c: GY_PHASES.uto.c },
  jav: { t: GY_PHASES.jav.t, c: GY_PHASES.jav.c },
  kesz: { t: 'Kész', c: '#1e9a4e' },
};
const PC_MAX = 500, PCL_MAX = 3000;
/** A darabok listája: [{ i, no, label, k, at }] – részenként a program neve + sorszám a programon belül */
export function gyPcs(g) {
  const out = [], pc = g.pc || {}, total = Math.min(gyPieces(g), PC_MAX);
  const groups = gyIsTermek(g) ? [{ label: '', n: g.n || 0 }] : (g.items || []).map((x) => ({ label: x.label || '', n: x.n || 0 }));
  for (const grp of groups) for (let j = 0; j < grp.n && out.length < total; j++) {
    const i = out.length, cur = pc[i];
    out.push({ i, no: j + 1, label: grp.label, k: g.done_at ? 'kesz' : cur?.k || 'wait', at: cur?.at || null });
  }
  return out;
}
const pcs = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n <= 10000 ? n : 0; };
/** Darabok normalizálása. Termékenként minden program ugyanazt a számot kapja. */
function normItems(items, mode, n) {
  const raw = (Array.isArray(items) ? items : []).slice(0, MAX.items).map((x) => ({ key: str(x?.key, 80) || null, label: str(x?.label, 80), n: Math.round(Number(x?.n)) }));
  if (mode === 'termek') {
    const N = pcs(n); if (!N) fail('Add meg a darabszámot');
    return { mode: 'termek', n: N, items: raw.filter((x) => x.key || x.label).map((x) => ({ ...x, n: N })) };
  }
  const list = raw.filter((x) => Number.isFinite(x.n) && x.n > 0 && x.n <= 10000);
  if (!list.length) fail('Add meg a darabszámot');
  return { mode: null, n: null, items: list };
}
export const gyName = (g) => `${g.sku}${g.name ? ' ' + g.name : ''}`;

/** Új gyártás egy termékből. items: [{ key?, label, n }]; mode 'termek' + n: minden program n darab */
export function gyNew(p, { items, info, mode, n }, { now = new Date(), newId }) {
  if (!p || !p.id) fail('Ismeretlen termék');
  const it = normItems(items, mode, n);
  const ts = now.toISOString();
  return { id: newId(), pid: p.id, sku: str(p.sku, 80), name: str(p.name, 160), folder: str(p.folder, 200), items: it.items,
    ...(it.mode ? { mode: it.mode, n: it.n } : {}), info: str(info, 1000), ev: [], meo: [], created_at: ts, updated_at: ts, done_at: null };
}

function atOf(v, now, g) {
  const t = v === undefined || v === null || v === '' ? now.getTime() : ms(v);
  if (!Number.isFinite(t)) fail('Hibás időpont');
  if (t > now.getTime() + 60000) fail('Az időpont nem lehet a jövőben');
  if (t < Date.parse(g.created_at) - 7 * 86400000) fail('Túl régi időpont');
  return Math.min(t, now.getTime());
}
const insertEv = (ev, e) => { const i = ev.findIndex((x) => ms(x.at) > ms(e.at)); if (i < 0) ev.push(e); else ev.splice(i, 0, e); };

/** Alex lépései. Új dokumentumot ad vissza (a régit nem bántja). */
export function gyOp(src, op, { now = new Date() } = {}) {
  if (!op || typeof op !== 'object') fail('Hibás művelet');
  const g = structuredClone(src);
  g.ev = g.ev || []; g.meo = g.meo || [];
  const ts = now.toISOString();
  const open = () => { if (g.done_at) fail('A gyártás le van zárva'); };
  switch (op.type) {
    case 'phase': {   // { k, at?, info? } – szakaszváltás (telefon, oldal)
      open();
      if (!GY_PHASES[op.k]) fail('Ismeretlen szakasz');
      if (g.ev.length >= MAX.ev) fail('Túl sok szakasz');
      const e = { k: op.k, at: new Date(atOf(op.at, now, g)).toISOString() };
      const info = str(op.info, 300); if (info) e.info = info;
      if (op.src === 'teendoim') e.src = 'teendoim';
      const last = gyNow(g);
      if (last && last.k === e.k && ms(e.at) >= ms(last.at) && !info) return src;   // ugyanaz megy tovább
      insertEv(g.ev, e);
      break;
    }
    case 'away': {   // Teendőim: visszaérve „mit csináltál kint?” – csak ha közben nem nyomott semmit
      open();
      if (!WORK_KEYS.includes(op.k) && op.k !== 'off') fail('Ismeretlen szakasz');
      const from = atOf(op.from, now, g), to = atOf(op.to, now, g);
      if (!(to > from)) fail('Hibás időszak');
      if (g.ev.some((x) => ms(x.at) > from && ms(x.at) <= to)) return src;   // a telefonon már váltott: az számít
      const before = g.ev.filter((x) => ms(x.at) <= from).pop();
      if (!before || before.k === 'meo') return src;   // nem ment gyártás (vagy a MEO-nál volt)
      if (before.k === op.k) return src;
      insertEv(g.ev, { k: op.k, at: new Date(from).toISOString(), src: 'teendoim', ...(op.k === 'off' ? { info: 'Nem gyártás' } : {}) });
      // „Mást csináltam”: utána az előző szakasz megy tovább
      if (op.k === 'off' && before.k !== 'off') insertEv(g.ev, { k: before.k, at: new Date(to).toISOString(), src: 'teendoim' });
      break;
    }
    case 'meo': {   // { ok, text } – a MEO döntése
      open();
      if (!g.ev.length) fail('A gyártás még el sem indult');
      if (g.meo.length >= MAX.meo) fail('Túl sok MEO kör');
      const at = atOf(op.at, now, g);
      const r = { at: new Date(at).toISOString(), ok: !!op.ok, text: str(op.text, 1000) };
      g.meo.push(r);
      if (r.ok) { g.done_at = r.at; insertEv(g.ev, { k: 'off', at: r.at, info: 'Lezárva' }); }
      else insertEv(g.ev, { k: 'off', at: r.at, info: 'MEO: nem jó – javításra vár' });
      break;
    }
    case 'reopen': {   // véletlen lezárás visszavonása
      if (!g.done_at) return src;
      const last = g.meo[g.meo.length - 1]; if (last && last.ok) g.meo.pop();
      const i = g.ev.findIndex((x) => x.info === 'Lezárva' && x.at === g.done_at); if (i >= 0) g.ev.splice(i, 1);
      g.done_at = null;
      break;
    }
    case 'ev_move': {   // { i, at } – a határ arrébb húzása
      const e = g.ev[op.i]; if (!e) fail('Nincs ilyen szakasz');
      const t = atOf(op.at, now, g);
      const lo = op.i > 0 ? ms(g.ev[op.i - 1].at) : -Infinity, hi = op.i < g.ev.length - 1 ? ms(g.ev[op.i + 1].at) : now.getTime();
      if (t < lo || t > hi) fail('A szakasz nem kerülhet a szomszédja elé / mögé');
      e.at = new Date(t).toISOString();
      if (e.info === 'Lezárva' && g.done_at) { g.done_at = e.at; const m = g.meo[g.meo.length - 1]; if (m && m.ok) m.at = e.at; }
      break;
    }
    case 'ev_delete': {   // { i }
      const e = g.ev[op.i]; if (!e) fail('Nincs ilyen szakasz');
      if (e.info === 'Lezárva' && g.done_at) fail('A lezárást a „Újranyitás” gomb veszi vissza');
      g.ev.splice(op.i, 1);
      break;
    }
    case 'info': g.info = str(op.text, 1000); break;
    case 'pc': {   // { i: [sorszámok], k, at? } – darab(ok) új állapotba
      open();
      if (!GY_PC[op.k]) fail('Ismeretlen állapot');
      const n = Math.min(gyPieces(g), PC_MAX);
      const idx = [...new Set((Array.isArray(op.i) ? op.i : [op.i]).map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < n);
      if (!idx.length) fail('Válassz darabot');
      const at = new Date(atOf(op.at, now, g)).toISOString();
      g.pc = { ...(g.pc || {}) };
      for (const i of idx) { if (op.k === 'wait') delete g.pc[i]; else g.pc[i] = { k: op.k, at }; }
      // Napló a darabonkénti statisztikához (melyik darab mikor hova lépett)
      g.pcl = [...(g.pcl || []), { i: idx, k: op.k, at }];
      if (g.pcl.length > PCL_MAX) fail('Túl sok darab-lépés');
      // A gyártás szakasza követi: amit most egy darabbal csinálsz, az megy (MEO-nál nem vált)
      const last = gyNow(g), st = gyState(g);
      if (WORK_KEYS.includes(op.k) && st !== 'meo' && (!last || last.k !== op.k) && g.ev.length < MAX.ev) insertEv(g.ev, { k: op.k, at });
      break;
    }
    case 'items': {   // { items, mode?, n? }
      const it = normItems(op.items, op.mode, op.n);
      g.items = it.items;
      if (it.mode) { g.mode = it.mode; g.n = it.n; } else { delete g.mode; delete g.n; }
      break;
    }
    default: fail('Ismeretlen művelet');
  }
  g.updated_at = ts;
  return g;
}

/** Teendőim jel: a gépet használja most (at, ms). Egymás utáni jelekből irodai darabok lesznek. */
export function mergeOffice(list, at) {
  const out = Array.isArray(list) ? list.slice() : [];
  const t = ms(at); if (!Number.isFinite(t)) return out;
  const last = out[out.length - 1];
  if (last && t >= last.from && t - last.to <= PING_GAP) { if (t > last.to) out[out.length - 1] = { from: last.from, to: t }; }
  else if (!last || t > last.to) out.push({ from: t - 60000, to: t });
  return out.length > MAX.office ? out.slice(-MAX.office) : out;
}

// --- Budapest idő (a szünetekhez) ---
const bpFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Budapest', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
function bpOffset(t) {
  const p = Object.fromEntries(bpFmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(t / 60000) * 60000;
}
/** A szünetek [from, to] ms-ban, amik a [a, b] időszakba esnek. */
export function breakWins(a, b) {
  const out = [];
  for (let d = a - 86400000; d <= b + 86400000; d += 86400000) {
    const off = bpOffset(d), local = d + off, mid = local - (local % 86400000);   // helyi éjfél (UTC-ként)
    for (const [f, t] of BREAKS) { const x = mid + f * 60000 - off, y = mid + t * 60000 - off; if (y > a && x < b && !out.some((o) => o[0] === x)) out.push([x, y]); }
  }
  return out.sort((p, q) => p[0] - q[0]);
}
/** [from, to] mínusz a lyukak → darabok */
function cut(from, to, holes) {
  let parts = [[from, to]];
  for (const [x, y] of holes) {
    const next = [];
    for (const [f, t] of parts) { if (y <= f || x >= t) { next.push([f, t]); continue; } if (x > f) next.push([f, x]); if (y < t) next.push([y, t]); }
    parts = next;
  }
  return parts;
}

/**
 * Darabonkénti idő (dec. 18., Alex: „a végén legyen meg, mennyi idő volt”) a darab-naplóból (g.pcl).
 * Egy darab ideje szakaszonként = amíg abban az állapotban volt, MÍNUSZ a műszak szünetei. A „Vár” és
 * a „Kész” nem számít. Átfutás = az első lépéstől a „Kész”-ig. Visszaad:
 *  pcs: [{ i, by: {ele,heg,uto,jav}, work, from, done }], avg/min/max: { ele, heg, uto, jav, work, lead }, n (kész darab)
 */
export function gyPcStats(g, now = Date.now()) {
  const log = (g.pcl || []).slice().sort((a, b) => ms(a.at) - ms(b.at));
  const end = g.done_at ? ms(g.done_at) : now;
  const per = new Map();
  for (const e of log) for (const i of e.i || []) { if (!per.has(i)) per.set(i, []); per.get(i).push({ k: e.k, at: ms(e.at) }); }
  const pcs = [];
  for (const [i, evs] of [...per.entries()].sort((a, b) => a[0] - b[0])) {
    const by = { ele: 0, heg: 0, uto: 0, jav: 0 };
    let done = null;
    for (let j = 0; j < evs.length; j++) {
      const e = evs[j], to = Math.min(j + 1 < evs.length ? evs[j + 1].at : end, e.at + SEG_MAX);
      if (e.k === 'kesz') { done = e.at; continue; }
      done = null;
      if (!(e.k in by) || !(to > e.at)) continue;
      by[e.k] += cut(e.at, to, breakWins(e.at, to)).reduce((a, [f, t]) => a + t - f, 0);
    }
    if (!done && g.done_at) done = end;   // a MEO lezárta: minden darab kész
    const work = by.ele + by.heg + by.uto + by.jav;
    if (work || done) pcs.push({ i, by, work, from: evs[0].at, done, lead: done ? done - evs[0].at : null });
  }
  const agg = (f) => { const v = pcs.map(f).filter((x) => x > 0); return v.length ? { avg: v.reduce((a, x) => a + x, 0) / v.length, min: Math.min(...v), max: Math.max(...v), n: v.length } : null; };
  const keys = ['ele', 'heg', 'uto', 'jav'];
  const sum = Object.fromEntries([...keys.map((k) => [k, agg((x) => x.by[k])]), ['work', agg((x) => x.work)], ['lead', agg((x) => x.lead || 0)]]);
  return { pcs, sum, done: pcs.filter((x) => x.done).length };
}

/**
 * Az idő összesítése. office: [{from, to}] (ms). Visszaad:
 *  by: { ele, heg, uto, jav } ms, total, pieces, perPiece, jav: [körönkénti ms], meoRounds, firstOk,
 *  segs: [{ k, from, to, ms, office, brk }] (a sávhoz: a szakasz teljes ideje és ami kiesett), from, to
 */
export function gyStats(g, office = [], now = Date.now()) {
  const ev = g.ev || [];
  const by = { ele: 0, heg: 0, uto: 0, jav: 0 };
  const segs = [], jav = [];
  const offs = (office || []).filter((o) => o.to - o.from >= OFFICE_MIN).map((o) => [o.from, o.to]);
  let round = 0, inJav = false;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i], from = ms(e.at);
    let to = i + 1 < ev.length ? ms(ev[i + 1].at) : (g.done_at ? ms(g.done_at) : now);
    to = Math.min(to, from + SEG_MAX);
    if (!(to > from)) continue;
    const ph = GY_PHASES[e.k] || GY_PHASES.off;
    let cnt = 0, offMs = 0, brkMs = 0;
    if (ph.n) {
      const brk = breakWins(from, to);
      const a = cut(from, to, offs);
      const b = a.flatMap(([f, t]) => cut(f, t, brk));
      cnt = b.reduce((s, [f, t]) => s + t - f, 0);
      const noOff = cut(from, to, brk).reduce((s, [f, t]) => s + t - f, 0);
      brkMs = (to - from) - noOff; offMs = Math.max(0, noOff - cnt);
      by[e.k] += cnt;
      if (e.k === 'jav') { if (!inJav) { jav.push(0); inJav = true; } jav[jav.length - 1] += cnt; }
    }
    if (e.k === 'meo') { round++; inJav = false; }
    segs.push({ i, k: e.k, info: e.info || '', src: e.src || '', from, to, ms: cnt, office: offMs, brk: brkMs });
  }
  const total = by.ele + by.heg + by.uto + by.jav, pieces = gyPieces(g);
  const meo = g.meo || [];
  return { by, total, pieces, perPiece: pieces ? total / pieces : 0, jav, meoRounds: meo.length, firstOk: meo.length ? meo[0].ok : null,
    segs, from: ev.length ? ms(ev[0].at) : null, to: g.done_at ? ms(g.done_at) : now };
}

/** Termékenként összesít (lezárt gyártásokból). */
export function gyByProduct(list, officeOf = () => [], now = Date.now()) {
  const m = new Map();
  for (const g of list) {
    if (!g.done_at) continue;
    const s = gyStats(g, officeOf(g.id), now);
    const r = m.get(g.pid) || { pid: g.pid, sku: g.sku, name: g.name, n: 0, pieces: 0, total: 0, jav: 0, meoFirst: 0, by: { ele: 0, heg: 0, uto: 0, jav: 0 } };
    r.n++; r.pieces += s.pieces; r.total += s.total; r.jav += s.by.jav; if (s.firstOk) r.meoFirst++;
    for (const k of WORK_KEYS) r.by[k] += s.by[k];
    m.set(g.pid, r);
  }
  return [...m.values()].sort((a, b) => b.pieces - a.pieces);
}
