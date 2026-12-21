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
/** Éjjel (18:00–06:00) nem számít: egy bent felejtett szakasz/darab ne fusson egész éjjel (dec. 21., a „12 ó” hiba) */
export const NIGHT = [[0, 360], [1080, 1440]];
export const OFFICE_MIN = 180000;   // ennyi egyben a gépnél = iroda
const PING_GAP = 180000;            // két jel között ennyi még ugyanaz az irodai darab
const SEG_MAX = 12 * 3600000;       // egy elfelejtett szakasz legfeljebb 12 óra
const PC_SEG_MAX = 7 * 86400000;    // darab: éjjel és hétvége úgyis kiesik, így átnyúlhat másnapra
const MAX = { ev: 1500, meo: 600, items: 200, office: 3000 };   // meo: darabonkénti MEO döntések is   // items: a Mixernek ~30 programja van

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
  meo: { t: 'MEO', c: GY_PHASES.meo.c },
  kesz: { t: 'Kész', c: '#1e9a4e' },
};
// A darab útja (2026. dec. 21., Alex: „A” változat – darab-lista). Gyártásonként kikapcsolható
// lépés (g.steps), pl. ha a MEO nem nézi át. A Javítás kitérő: utána MEO (ha be van kapcsolva), különben Kész.
export const GY_STEPS = ['ele', 'heg', 'uto', 'meo'];
export const gySteps = (g) => (Array.isArray(g?.steps) && g.steps.length ? GY_STEPS.filter((k) => g.steps.includes(k)) : GY_STEPS.slice());
/** Hova lép a darab a „Kész →” gombbal (null: már kész) */
export function gyPcNext(g, k) {
  const st = gySteps(g);
  if (k === 'kesz') return null;
  if (k === 'wait') return st[0] || 'kesz';
  if (k === 'jav') return st.includes('meo') ? 'meo' : 'kesz';
  const pos = GY_STEPS.indexOf(k);
  return GY_STEPS.slice(pos + 1).find((x) => st.includes(x)) || 'kesz';
}
const PC_MAX = 500, PCL_MAX = 3000, PZ_MAX = 300;
// Kézi szünet (2026. dec. 21., Alex): a „Szünet” gombbal az egész gyártás áll, az idő nem megy,
// amíg a „Folytatás”-t (vagy bármelyik darab gombját) nem nyomja. g.pz = [{ from, to }], a nyitottnak nincs to-ja.
/** A nyitott (most tartó) szünet, vagy null */
export const gyPaused = (g) => { const l = g?.pz || []; const p = l[l.length - 1]; return p && !p.to ? p : null; };
const pzWins = (g, end) => (g.pz || []).map((p) => [ms(p.from), p.to ? ms(p.to) : end]).filter(([a, b]) => b > a);
function closePause(g, at) {
  if (!gyPaused(g)) return;
  const l = g.pz.slice(), p = l[l.length - 1];
  l[l.length - 1] = { from: p.from, to: new Date(Math.max(ms(at), ms(p.from))).toISOString() };
  g.pz = l;
}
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

/**
 * A gyártás szakasza a darabokból jön (dec. 21.): ha van munkában lévő darab, az a szakasz (amit most
 * nyomott, vagy ami eddig ment); ha csak MEO-nál vannak, „MEO-nál”; ha minden darab kész, lezárva.
 */
function pcSync(g, at, prefer) {
  const ks = gyPcs({ ...g, done_at: null }).map((x) => x.k);
  if (ks.length && ks.every((k) => k === 'kesz')) {
    if (!g.done_at) { g.done_at = at; insertEv(g.ev, { k: 'off', at, info: 'Lezárva', pc: 1 }); }
    closePause(g, at);
    return;
  }
  const work = WORK_KEYS.filter((k) => ks.includes(k)), last = gyNow(g);
  const want = work.length ? (work.includes(prefer) ? prefer : last && work.includes(last.k) ? last.k : work[0])
    : ks.includes('meo') ? 'meo' : g.ev.length ? 'off' : null;
  if (!want || (last && last.k === want) || g.ev.length >= MAX.ev) return;
  insertEv(g.ev, { k: want, at, pc: 1, ...(want === 'off' ? { info: 'Vár' } : {}) });
}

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
    case 'pc': {   // { i: [sorszámok], k, skip?, text?, at? } – darab(ok) új állapotba; k 'next' = mindegyik a saját következő lépésébe
      open();
      if (!GY_PC[op.k] && op.k !== 'next') fail('Ismeretlen állapot');
      const n = Math.min(gyPieces(g), PC_MAX);
      const idx = [...new Set((Array.isArray(op.i) ? op.i : [op.i]).map(Number))].filter((i) => Number.isInteger(i) && i >= 0 && i < n);
      if (!idx.length) fail('Válassz darabot');
      const at = new Date(atOf(op.at, now, g)).toISOString();
      g.pc = { ...(g.pc || {}) };
      const cur = (i) => g.pc[i]?.k || 'wait';
      // célonként egy napló-bejegyzés (a „következő lépés” darabonként más lehet)
      const byTo = new Map();
      for (const i of idx) {
        const to = op.k === 'next' ? gyPcNext(g, cur(i)) : op.k;
        if (!to || to === cur(i)) continue;
        if (!byTo.has(to)) byTo.set(to, []);
        byTo.get(to).push(i);
      }
      if (!byTo.size) return src;
      closePause(g, at);   // szünet közben nyomott darab-gomb: a munka folytatódik
      const text = str(op.text, 1000);
      for (const [to, is] of byTo) {
        // Napló a darabonkénti időhöz + visszavonáshoz: pv = előző állapotok
        const e = { i: is, k: to, at, pv: is.map((i) => g.pc[i] || null) };
        if (op.skip) e.skip = true;
        // MEO döntés darabonként: MEO-ból Kész = jó, MEO-ból Javítás = nem jó
        const fromMeo = is.filter((i) => cur(i) === 'meo');
        if (fromMeo.length && (to === 'kesz' || to === 'jav') && !op.skip) {
          if (g.meo.length >= MAX.meo) fail('Túl sok MEO döntés');
          g.meo.push({ at, ok: to === 'kesz', text: to === 'jav' ? text : '', i: fromMeo });
          e.meo = true;
        }
        for (const i of is) { if (to === 'wait') delete g.pc[i]; else g.pc[i] = { k: to, at }; }
        g.pcl = [...(g.pcl || []), e];
      }
      if (g.pcl.length > PCL_MAX) fail('Túl sok darab-lépés');
      pcSync(g, at, op.k === 'next' ? null : op.k);
      break;
    }
    case 'pc_undo': {   // az utolsó darab-lépés visszavonása
      const e = (g.pcl || [])[g.pcl.length - 1];
      if (!e) fail('Nincs mit visszavonni');
      // egy lépés több bejegyzés is lehet (ugyanaz az időpont): mind megy
      const same = (x) => x && x.at === e.at && !!x.st === !!e.st;
      g.pc = { ...(g.pc || {}) };
      while (same(g.pcl[g.pcl.length - 1])) {
        const x = g.pcl[g.pcl.length - 1];
        g.pcl = g.pcl.slice(0, -1);
        x.i.forEach((i, j) => { const pv = (x.pv || [])[j]; if (pv) g.pc[i] = pv; else delete g.pc[i]; });
        if (x.meo) g.meo = g.meo.slice(0, -1);
        if (x.st) { if (x.st.length === GY_STEPS.length) delete g.steps; else g.steps = x.st; }
      }
      if (g.done_at && g.done_at === e.at) {
        const j = g.ev.findIndex((x) => x.info === 'Lezárva' && x.at === g.done_at); if (j >= 0) g.ev.splice(j, 1);
        g.done_at = null;
      }
      // a lépés által beírt szakaszváltás is megy (ha utána nem történt más)
      while (g.ev.length && g.ev[g.ev.length - 1].at === e.at && g.ev[g.ev.length - 1].pc) g.ev.pop();
      break;
    }
    case 'pc_time': {   // { i, by: { ele, heg, uto, jav } percben } – utólag beírt idő (dec. 21., Alex); üres = vissza a mértre
      const n = Math.min(gyPieces(g), PC_MAX), i = Number(op.i);
      if (!Number.isInteger(i) || i < 0 || i >= n) fail('Nincs ilyen darab');
      const by = {};
      for (const k of WORK_KEYS) {
        const v = op.by?.[k];
        if (v === undefined || v === null || v === '') continue;
        const m = Number(v);
        if (!Number.isFinite(m) || m < 0 || m > 24 * 60) fail('Az idő 0 és 1440 perc között lehet');
        if (m > 0) by[k] = Math.round(m * 60000);
      }
      g.pm = { ...(g.pm || {}) };
      if (Object.keys(by).length) g.pm[i] = by; else delete g.pm[i];
      if (!Object.keys(g.pm).length) delete g.pm;
      break;
    }
    case 'steps': {   // { on: ['ele','heg','uto','meo'] } – lépések ennél a gyártásnál
      open();
      const on = GY_STEPS.filter((k) => Array.isArray(op.on) && op.on.includes(k));
      if (!on.length) fail('Legalább egy lépés kell');
      const at = new Date(atOf(op.at, now, g)).toISOString();
      const old = { ...g, steps: gySteps(g) };
      if (on.length === GY_STEPS.length) delete g.steps; else g.steps = on;
      // a kikapcsolt lépésben álló darabok továbblépnek (a lépés kimarad, nem számít)
      const moved = new Map();
      for (const [i, x] of Object.entries(g.pc || {})) {
        if (!GY_STEPS.includes(x.k) || on.includes(x.k)) continue;
        const to = gyPcNext(old, x.k); const to2 = on.includes(to) || to === 'kesz' ? to : gyPcNext(g, to);
        if (!moved.has(to2)) moved.set(to2, []);
        moved.get(to2).push(Number(i));
      }
      for (const [to, is] of moved) {
        g.pcl = [...(g.pcl || []), { i: is, k: to, at, skip: true, pv: is.map((i) => g.pc[i]), st: old.steps }];
        for (const i of is) g.pc[i] = { k: to, at };
      }
      if (moved.size) pcSync(g, at, null);
      break;
    }
    case 'pause': {   // { at? } – Szünet: az egész gyártás áll
      open();
      if (gyPaused(g)) return src;
      if ((g.pz || []).length >= PZ_MAX) fail('Túl sok szünet');
      const at = new Date(atOf(op.at, now, g)).toISOString();
      const last = (g.pz || [])[(g.pz || []).length - 1];
      if (last && ms(at) < ms(last.to)) fail('A szünet nem kezdődhet az előző vége előtt');
      g.pz = [...(g.pz || []), { from: at }];
      break;
    }
    case 'resume': {   // { at? } – Folytatás
      if (!gyPaused(g)) return src;
      closePause(g, new Date(atOf(op.at, now, g)).toISOString());
      break;
    }
    case 'pause_del': {   // { i } – véletlen szünet törlése
      const i = Number(op.i);
      if (!(g.pz || [])[i]) fail('Nincs ilyen szünet');
      g.pz = g.pz.filter((_, j) => j !== i);
      if (!g.pz.length) delete g.pz;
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
export function breakWins(a, b, list = BREAKS) {
  const out = [];
  for (let d = a - 86400000; d <= b + 86400000; d += 86400000) {
    const off = bpOffset(d), local = d + off, mid = local - (local % 86400000);   // helyi éjfél (UTC-ként)
    for (const [f, t] of list) { const x = mid + f * 60000 - off, y = mid + t * 60000 - off; if (y > a && x < b && !out.some((o) => o[0] === x)) out.push([x, y]); }
  }
  return out.sort((p, q) => p[0] - q[0]);
}
/** Ami nem számít munkaidőnek: szünetek + éjjel */
const wdFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Budapest', weekday: 'short' });
/** Szombat, vasárnap egész nap (a műhely H–P dolgozik) */
function weekendWins(a, b) {
  const out = [];
  for (const [x] of breakWins(a - 86400000, b + 86400000, [[0, 1]])) {   // helyi éjfelek
    if (!['Sat', 'Sun'].includes(wdFmt.format(new Date(x + 3600000)))) continue;
    const y = x + 86400000 + (bpOffset(x) - bpOffset(x + 86400000));
    if (y > a && x < b) out.push([x, y]);
  }
  return out;
}
const freeWins = (a, b) => [...breakWins(a, b), ...breakWins(a, b, NIGHT), ...weekendWins(a, b)].sort((p, q) => p[0] - q[0]);
/**
 * Élő óra (dec. 21., Alex: „lássam telón, mennyi ideje megy”): from óta eltelt idő ms-ban,
 * mínusz a műszak szünetei, az éjjel, a hétvége és a kézi szünet (a gépnél töltött időt itt nem vonjuk,
 * hogy az óra ne ugráljon vissza). Szünet alatt áll.
 */
export function gyLiveMs(g, from, now = Date.now()) {
  const t = ms(from); if (!(now > t)) return 0;
  return cut(t, now, [...freeWins(t, now), ...pzWins(g, now)]).reduce((s, [p, q]) => s + q - p, 0);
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
 * Darabonkénti idő a darab-naplóból (g.pcl). 2. változat (dec. 21.): ha egyszerre több darab van munkában,
 * az idő köztük OSZLIK (pl. 2 darab 20 percig hegesztés → 10–10 perc), így a darabok összege = a valódi munkaidő.
 * Nem számít: Vár, MEO, Kész, a kihagyott lépés, a szünetek (műszak + kézi Szünet gomb), az éjjel (18–6), és ha megadod, a gépnél töltött idő.
 * Visszaad: pcs: [{ i, by: {ele,heg,uto,jav}, work, from, done, lead }], sum: { ele, heg, uto, jav, work, lead } →
 *  { avg, min, max, n }, done (kész darab), total (összes munkaidő), per (átlag idő / kész darab, ms vagy 0)
 */
export function gyPcStats(g, now = Date.now(), office = []) {
  const log = (g.pcl || []).slice().sort((a, b) => ms(a.at) - ms(b.at));
  const end = g.done_at ? ms(g.done_at) : now;
  const per = new Map();
  for (const e of log) for (const i of e.i || []) { if (!per.has(i)) per.set(i, []); per.get(i).push({ k: e.k, at: ms(e.at), skip: !!e.skip }); }
  // darabonkénti szakaszok: [from, to, k] – amit kihagyott lépéssel hagyott el, az nem számít
  const iv = [], info = new Map();
  for (const [i, evs] of per) {
    let done = null;
    for (let j = 0; j < evs.length; j++) {
      const e = evs[j], nx = evs[j + 1];
      if (e.k === 'kesz') { done = e.at; continue; }
      done = null;
      if (!WORK_KEYS.includes(e.k) || (nx && nx.skip)) continue;
      const to = Math.min(nx ? nx.at : end, e.at + PC_SEG_MAX);
      if (to > e.at) iv.push({ i, k: e.k, from: e.at, to });
    }
    if (!done && g.done_at) done = end;   // lezárva: minden darab kész
    info.set(i, { from: evs[0].at, done });
  }
  const by = new Map([...per.keys()].map((i) => [i, { ele: 0, heg: 0, uto: 0, jav: 0 }]));
  if (iv.length) {
    const a = Math.min(...iv.map((x) => x.from)), b = Math.max(...iv.map((x) => x.to));
    const holes = [...freeWins(a, b), ...pzWins(g, end), ...(office || []).filter((o) => o.to - o.from >= OFFICE_MIN).map((o) => [o.from, o.to])];
    const pts = [...new Set([...iv.flatMap((x) => [x.from, x.to]), ...holes.flat().filter((t) => t > a && t < b)])].sort((p, q) => p - q);
    // söprés: minden kis szeletben az éppen munkában lévő darabok osztoznak
    const starts = iv.slice().sort((p, q) => p.from - q.from);
    let si = 0; const act = new Set();
    for (let j = 0; j + 1 < pts.length; j++) {
      const f = pts[j], t = pts[j + 1];
      while (si < starts.length && starts[si].from <= f) act.add(starts[si++]);
      for (const x of act) if (x.to <= f) act.delete(x);
      if (!act.size) continue;
      const len = cut(f, t, holes).reduce((s2, [p, q]) => s2 + q - p, 0);
      if (!len) continue;
      for (const x of act) by.get(x.i)[x.k] += len / act.size;
    }
  }
  // utólag beírt idő (g.pm): felülírja a mértet
  const pm = g.pm || {};
  for (const k of Object.keys(pm)) {
    const i = Number(k);
    by.set(i, { ele: 0, heg: 0, uto: 0, jav: 0, ...pm[k] });
    if (!info.has(i)) { const c = (g.pc || {})[i]; info.set(i, { from: null, done: c?.k === 'kesz' ? ms(c.at) : g.done_at ? end : null }); }
  }
  const pcs = [];
  for (const i of [...by.keys()].sort((p, q) => p - q)) {
    const b2 = by.get(i), work = b2.ele + b2.heg + b2.uto + b2.jav, { from, done } = info.get(i);
    if (work || done) pcs.push({ i, by: b2, work, from, done, lead: done && from ? done - from : null, ...(pm[i] ? { kezi: true } : {}) });
  }
  const agg = (f) => { const v = pcs.map(f).filter((x) => x > 0); return v.length ? { avg: v.reduce((x, y) => x + y, 0) / v.length, min: Math.min(...v), max: Math.max(...v), n: v.length } : null; };
  const sum = Object.fromEntries([...WORK_KEYS.map((k) => [k, agg((x) => x.by[k])]), ['work', agg((x) => x.work)], ['lead', agg((x) => x.lead || 0)]]);
  const dn = pcs.filter((x) => x.done && x.work > 0);   // a nem mért (0 p) kész darab nem húzza le az átlagot
  const total = pcs.reduce((x, y) => x + y.work, 0);
  return { pcs, sum, done: pcs.filter((x) => x.done).length, measured: dn.length, total, per: dn.length ? dn.reduce((x, y) => x + y.work, 0) / dn.length : 0 };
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
      const brk = [...freeWins(from, to), ...pzWins(g, g.done_at ? ms(g.done_at) : now)];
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
