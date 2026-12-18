// =====================================================================
// BREMAT Központ – szerveroldal: belépési kód ellenőrzése, a projektkörök
// listája, és az Ötletek (saját Blobs tároló: "kozpont").
// (A Munkanapló és a Valk lap adatait a Központ a saját függvényeiktől
// kéri: /api/naplo, /api/km.)
//
// Egy ötlet = egy blob:  o/<uuid>   Törléskor előbb másolat:  d/<uuid>
// Állapot: nyitott → folyamatban → kesz (megvalósult) vagy elvetve (+ miért).
//
// Robot programok: egy termék = egy blob:  pt/<uuid>,  utolsó szinkron: ptm.
// A termékeket / részeket / verziókat a Teendőim küldi a DTPS mappából
// (pt_sync, 5 percenként, csak nevek + dátumok). Alex lépéseit (teszt,
// pontok) a közös public/programteszt.js applyOp() alkalmazza – a demó is.
// Időmérés: a panel órái a termékben (p.time); a Teendőim DTPS-mérése (pt_time)
// havonta egy blobban:  ptt/<YYYY-MM>  – egyetlen író, így nem ütközik Alex lépéseivel.
//
// Gyártás kísérő (2026. dec. 3.): egy gyártás = egy blob:  gy/<uuid>  (lépései: public/gyartas.js gyOp),
// a Teendőim „gépnél vagy” jelei külön:  gyo/<uuid>  (egyetlen író). Törléskor másolat:  dg/<uuid>.
//
// Robot napló (2026. dec. 9.): a robot backupjai a pendrive-ról (Teendőim, rb_up) – public/robot.js.
// Az összes backup összefoglalója EGY blobban:  rbb  ({ ÉÉÉÉHHNN_ÓÓPPMM: számlálók + GI }, ~200 bájt / nap –
// így a lista egy lekérdezés, a D1 ingyenes kerete 50 lekérdezés / kérés); a hibanapló havonta,
// duplikátumok nélkül:  rbe/<YYYY-MM>;  beállítások (GI → termék, robot ára, órabér):  rbs.
// =====================================================================
import { randomUUID } from 'node:crypto';
import { checkCode, codeRole, viewerGuard, KmError } from './km-core.mjs';
import { PROJECTS, PRIVATE_INDEX } from './projektek.mjs';
import { syncProduct, markGone, mergeRenamed, parseFolder, applyOp, mergePcTime, PtError, testRun, phaseNow, runName } from '../public/programteszt.js';
import { gyNew, gyOp, gyState, gyNow, gyName, mergeOffice, GyError, GY_PHASES } from '../public/gyartas.js';
import { parseBackup, errKey, RbError, giAuto, giSame } from '../public/robot.js';
import { REP_KEY_RE, REP_TEXT_MAX, REP_HIDE_RE, REP_HIDE_MAX } from '../public/jelentes.js';

export { KmError };
const MAX_BODY = 512 * 1024;   // a DTPS szinkron (pt_sync) több száz programnevet, a robot backup (rb_up) ~190 KB-ot hoz
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const IDEA_STATES = ['nyitott', 'folyamatban', 'kesz', 'elvetve'];

const text = (v, max) => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const s = String(v).trim().slice(0, max);
  return s === '' ? null : s;
};
const ideaKey = (id) => {
  if (typeof id !== 'string' || !UUID_RE.test(id)) throw new KmError('Ismeretlen ötlet', 404);
  return `o/${id}`;
};
const ptKey = (id) => {
  if (typeof id !== 'string' || !UUID_RE.test(id)) throw new KmError('Ismeretlen termék', 404);
  return `pt/${id}`;
};
const gyKey = (id) => {
  if (typeof id !== 'string' || !UUID_RE.test(id)) throw new KmError('Ismeretlen gyártás', 404);
  return `gy/${id}`;
};
const gyWrap = (fn) => { try { return fn(); } catch (e) { if (e instanceof GyError) throw new KmError(e.message); throw e; } };
const GY_KEEP = 120 * 86400000;   // ennyi ideig küldi a lezártak irodai idejét is (a statisztikához)
async function gyAll(s) {
  const keys = await s.listKeys('gy/');
  return (await Promise.all(keys.map((k) => s.get(k)))).filter(Boolean);
}
const ptWrap = (fn) => { try { return fn(); } catch (e) { if (e instanceof PtError) throw new KmError(e.message); throw e; } };
const lc = (x) => String(x || '').toLowerCase();
const PT_FIX_MAX = 4;   // egy kérésben legfeljebb ennyi összevonás (D1 ingyenes: 50 lekérdezés / kérés)
/**
 * Átnevezett termékmappa javítása (Alex, 2026. dec. 9.: a mappák neve végére „GI-1” került, és a rendszer
 * új terméknek vette őket, a régieket – minden adattal – elrejtette). Pár: egy rejtett régi termék és egy
 * azóta (az elrejtésekor) keletkezett új, ugyanazzal a cikkszámmal → a régi megy tovább az új mappanévvel,
 * az újban közben keletkezett adat beleolvad, az új dokumentum másolata dpt/<id>, maga törlődik.
 * Ami az újra mutatott (gyártás, robot GI beállítás), a régire mutat. Vissza: a frissített dokumentumlista.
 */
async function ptRenameFix(s, docs, { now, newId }) {
  const ts = now.toISOString();
  const pairs = [];
  for (const d of docs) {
    if (d.gone || pairs.length >= PT_FIX_MAX) continue;
    const sku = lc(d.sku);
    if (docs.filter((x) => !x.gone && lc(x.sku) === sku).length !== 1) continue;
    const olds = docs.filter((x) => x.gone && x !== d && lc(x.sku) === sku && lc(x.folder) !== lc(d.folder));
    if (olds.length !== 1) continue;
    const old = olds[0];
    if (!(Date.parse(d.created_at) >= Date.parse(old.updated_at) - 3600000)) continue;   // csak ami az elrejtéskor jött létre
    pairs.push([old, d]);
  }
  if (!pairs.length) return docs;
  const to = new Map();
  let out = docs.slice();
  for (const [old, dup] of pairs) {
    const item = { folder: dup.folder, programs: dup.parts.filter((x) => !x.gone).flatMap((x) => x.versions.map((v) => ({ n: v.dir, m: v.m }))) };
    const next = ptWrap(() => syncProduct(mergeRenamed(old, dup), item, { now, newId }));
    await s.set(ptKey(old.id), next);
    await s.set(`dpt/${dup.id}`, { ...dup, merged_into: old.id, deleted_at: ts });
    await s.delete(ptKey(dup.id));
    to.set(dup.id, old.id);
    out = out.filter((x) => x !== dup).map((x) => (x === old ? next : x));
  }
  for (const g of await gyAll(s)) if (to.has(g.pid)) await s.set(gyKey(g.id), { ...g, pid: to.get(g.pid) });
  const rbs = await s.get('rbs');
  if (rbs?.gi && Object.values(rbs.gi).some((x) => to.has(x.pid))) {
    for (const x of Object.values(rbs.gi)) if (to.has(x.pid)) x.pid = to.get(x.pid);
    await s.set('rbs', rbs);
  }
  return out;
}
function needStore(store) { if (!store) throw new KmError('Nincs tároló', 500); return store; }
/** A DTPS mappanevek GI számai a Robot napló beállításába (rbs.gi, auto: true) – csak ha változott. */
async function rbGiSync(s, docs) {
  const rbs = (await s.get('rbs')) || { gi: {} };
  const gi = giAuto(docs.filter((d) => !d.gone), rbs.gi || {});
  if (giSame(gi, rbs.gi || {})) return;
  await s.set('rbs', { ...rbs, gi });
}

// Olvasó (VIEWER_ACCESS_CODE): Robot programok és Gyártás – csak nézni. A Projektek (Claude-oldalak,
// privát index) és az Ötletek neki nem látszanak; a Valk fájlok amúgy is csak Alex gépén vannak.
// A Jelentés (dec. 11.) megjegyzését az olvasó is látja (rep_get), írni csak Alex tudja.
export const KOZPONT_READABLE = ['ping', 'pt_list', 'gy_list', 'rb_list', 'rep_get'];
const SYNC_ACTIONS = ['pt_sync', 'pt_time', 'pt_test', 'gy_pc', 'rb_up'];
const RB_ID = /^\d{8}_\d{6}$/;
const RB_ERR_MAX = 5000;   // egy hónap hibái legfeljebb (a robot 4 × 100-at tart, ez bőven elég)

export async function handle(rawBody, { accessCode, syncCode, viewerCode, store, now = new Date(), newId = randomUUID }) {
  if (typeof rawBody !== 'string' || rawBody.length > MAX_BODY) throw new KmError('Túl nagy kérés', 413);
  let body;
  try { body = JSON.parse(rawBody); } catch { throw new KmError('Hibás kérés'); }
  if (!body || typeof body !== 'object') throw new KmError('Hibás kérés');

  // A Teendőim a Munkanapló kódjával küldi a DTPS szinkront (ha az más, mint a Központé).
  let role;
  if (SYNC_ACTIONS.includes(body.action) && syncCode) { try { checkCode(body.code, syncCode); role = 'admin'; } catch { role = codeRole(body.code, accessCode, viewerCode); } }
  else role = codeRole(body.code, accessCode, viewerCode);   // rossz kódnál itt megáll (401)
  viewerGuard(role, body.action, KOZPONT_READABLE);   // olvasónál minden más 403
  const ts = now.toISOString();

  switch (body.action) {
    case 'ping':
      return { role };
    case 'projects':
      return { projects: PROJECTS, private_index: PRIVATE_INDEX };

    case 'idea_list': {
      const s = needStore(store);
      const keys = await s.listKeys('o/');
      const rows = (await Promise.all(keys.map((k) => s.get(k)))).filter(Boolean);
      return rows.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    }
    case 'idea_add': {
      const s = needStore(store);
      const t = text(body.text, 2000);
      if (!t) throw new KmError('Írd be az ötletet');
      const rec = { id: newId(), text: t, status: 'nyitott', reason: null, created_at: ts, updated_at: ts, done_at: null };
      if (!(await s.setIfNew(ideaKey(rec.id), rec))) throw new KmError('A mentés nem sikerült, próbáld újra', 409);
      return rec;
    }
    case 'idea_update': {
      const s = needStore(store);
      const key = ideaKey(body.id);
      const cur = await s.get(key);
      if (!cur) throw new KmError('Ismeretlen ötlet', 404);
      const next = { ...cur, updated_at: ts };
      if (body.text !== undefined) { const t = text(body.text, 2000); if (!t) throw new KmError('Az ötlet nem lehet üres'); next.text = t; }
      if (body.status !== undefined) {
        if (!IDEA_STATES.includes(body.status)) throw new KmError('Érvénytelen állapot');
        next.status = body.status;
        next.done_at = body.status === 'kesz' || body.status === 'elvetve' ? (cur.status === body.status ? cur.done_at : ts) : null;
      }
      if (body.reason !== undefined) next.reason = text(body.reason, 1000);
      await s.set(key, next);
      return next;
    }
    case 'idea_delete': {
      const s = needStore(store);
      const key = ideaKey(body.id);
      const cur = await s.get(key);
      if (!cur) return true;
      await s.set(`d/${cur.id}`, { ...cur, deleted_at: ts });
      await s.delete(key);
      return true;
    }

    // ---------- Robot programteszt követő ----------
    case 'pt_list': {
      const s = needStore(store);
      const keys = await s.listKeys('pt/');
      let all = (await Promise.all(keys.map((k) => s.get(k)))).filter(Boolean);
      if (role === 'admin') all = await ptRenameFix(s, all, { now, newId });
      const rows = all.filter((x) => !x.gone);
      if (role === 'admin') await rbGiSync(s, rows);
      const meta = (await s.get('ptm')) || {};
      // a Teendőim mérése: az utolsó 13 hónap
      const oldest = new Date(now); oldest.setUTCMonth(oldest.getUTCMonth() - 12);
      const tk = (await s.listKeys('ptt/')).filter((k) => k.slice(4) >= oldest.toISOString().slice(0, 7));
      const pctime = [];
      for (const m of await Promise.all(tk.map((k) => s.get(k)))) for (const [cid, e] of Object.entries(m || {})) pctime.push({ cid, ...e });
      return { products: rows.sort((a, b) => (a.sku || '').localeCompare(b.sku || '', 'hu', { numeric: true })), synced_at: meta.synced_at || null, pctime };
    }
    case 'pt_sync': {
      // { products: [{ folder, programs: [{ n, m }] }] } – a DTPS mappa mostani állapota
      const s = needStore(store);
      const list = Array.isArray(body.products) ? body.products : null;
      if (!list || list.length > 300) throw new KmError('Hibás szinkron');
      const keys = await s.listKeys('pt/');
      const docs = await ptRenameFix(s, (await Promise.all(keys.map((k) => s.get(k)))).filter(Boolean), { now, newId });
      const listFolders = new Set(list.map((x) => lc(text(x?.folder, 200))));
      const skuN = new Map();
      for (const f of listFolders) { const k = lc(parseFolder(f).sku); skuN.set(k, (skuN.get(k) || 0) + 1); }
      const seen = new Set(), done = new Set();
      const fin = new Map(docs.map((d) => [d.id, d]));   // a végállapot (a GI számokhoz, újraolvasás nélkül)
      let changed = 0;
      for (const item of list) {
        const folder = text(item?.folder, 200);
        if (!folder || seen.has(folder.toLowerCase())) continue;
        seen.add(folder.toLowerCase());
        let cur = docs.find((d) => d.folder.toLowerCase() === folder.toLowerCase()) || null;
        if (!cur) {
          // átnevezett mappa: ugyanaz a cikkszám, a régi mappa már nincs a listában → a régi termék megy tovább
          const sku = lc(parseFolder(folder).sku);
          const olds = skuN.get(sku) === 1 ? docs.filter((d) => !done.has(d.id) && lc(d.sku) === sku && !listFolders.has(lc(d.folder))) : [];
          if (olds.length === 1) cur = mergeRenamed(olds[0], null);
        }
        const next = ptWrap(() => syncProduct(cur, item, { now, newId }));
        if (next !== cur) { await s.set(ptKey(next.id), next); changed++; }
        if (next) { done.add(next.id); fin.set(next.id, next); }
      }
      for (const d of docs) {
        if (done.has(d.id) || seen.has(d.folder.toLowerCase())) continue;
        const next = markGone(d, now);
        if (next !== d) { await s.set(ptKey(d.id), next); changed++; }
        fin.set(d.id, next);
      }
      await s.set('ptm', { synced_at: ts, products: seen.size });
      await rbGiSync(s, [...fin.values()].filter((d) => d && !d.gone));
      return { changed };
    }
    case 'pt_time': {
      // { items: [{ cid, folder, program, from, ms }] } – a Teendőim méri, amíg a DTPS elöl van
      const s = needStore(store);
      const items = Array.isArray(body.items) ? body.items : null;
      if (!items || items.length > 500) throw new KmError('Hibás időmérés');
      const byMonth = new Map();
      for (const it of items) {
        const t = Date.parse(it?.from); if (!Number.isFinite(t)) continue;
        const m = new Date(t).toISOString().slice(0, 7);
        if (!byMonth.has(m)) byMonth.set(m, []);
        byMonth.get(m).push(it);
      }
      const ok = [];
      for (const [m, list] of byMonth) {
        const key = `ptt/${m}`, cur = (await s.get(key)) || {};
        const got = mergePcTime(cur, list, now);
        if (got.length) { await s.set(key, cur); ok.push(...got); }
      }
      return { ok };
    }
    case 'pt_test': {
      // A Teendőim gombjai: { op: 'start' | 'phase' | 'end' | 'state', folder, rid, at?, k?, prep?, est?, text?, program? }
      // a termék a mappa alapján; 'state': a most futó tesztek (a telefonról indított is)
      const s = needStore(store);
      if (!['start', 'phase', 'note', 'end', 'state'].includes(body.op)) throw new KmError('Hibás teszt');
      const keys = await s.listKeys('pt/');
      const docs = (await Promise.all(keys.map((k) => s.get(k)))).filter(Boolean);
      if (body.op === 'state') {
        const runs = [];
        for (const d of docs) {
          if (d.gone) continue;
          const r = testRun(d); if (!r) continue;
          runs.push({ folder: d.folder, sku: d.sku, rid: r.rid || r.id, n: r.n, name: runName(d, r), from: r.from, k: phaseNow(r)?.k || null, phases: r.phases || [], draft: r.draft || '' });
        }
        return { runs };
      }
      const folder = text(body.folder, 200);
      if (!folder) throw new KmError('Hibás teszt');
      const cur = docs.find((d) => !d.gone && d.folder.toLowerCase() === folder.toLowerCase());
      if (!cur) throw new KmError('Ismeretlen termék (még nincs a DTPS mappából)', 404);
      const op = body.op === 'start' ? { type: 'run_start', rid: body.rid, at: body.at, k: body.k, program: body.program, src: 'teendoim' }
        : body.op === 'phase' ? { type: 'run_phase', rid: body.rid, at: body.at, k: body.k }
        : body.op === 'note' ? { type: 'run_note', rid: body.rid, add: body.text }
        : { type: 'run_end', rid: body.rid, at: body.at, prep: body.prep, est: body.est, text: body.text, program: body.program };
      const next = ptWrap(() => applyOp(cur, op, { now, newId }));
      if (next !== cur) await s.set(ptKey(next.id), next);
      const r = (next.runs || []).find((x) => x.rid && x.rid === body.rid) || (next.runs || []).at(-1) || {};
      const pts = next === cur ? 0 : next.parts.reduce((a, x) => a + x.points.length, 0) - cur.parts.reduce((a, x) => a + x.points.length, 0);
      return { n: r.n || null, name: runName(next, r), running: !r.to, sku: next.sku, points: pts };
    }
    case 'pt_op': {
      // Nincs rev-ellenőrzés: a szinkron 5 percenként is írhatja a terméket, Alex lépése a mostanira megy.
      const s = needStore(store);
      const key = ptKey(body.id);
      const cur = await s.get(key);
      if (!cur) throw new KmError('Ismeretlen termék', 404);
      const next = ptWrap(() => applyOp(cur, body.op, { now, newId }));
      if (next !== cur) await s.set(key, next);
      return next;
    }

    // ---------- Gyártás kísérő ----------
    case 'gy_list': {
      const s = needStore(store);
      const items = (await gyAll(s)).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      const office = {};
      for (const g of items) {
        if (g.done_at && now - Date.parse(g.done_at) > GY_KEEP) continue;
        if (!(g.ev || []).length) continue;
        office[g.id] = (await s.get(`gyo/${g.id}`)) || [];
      }
      return { items, office };
    }
    case 'gy_add': {
      // { pid, items: [{ key, label, n }], info, mode?: 'termek', n? } – csak automatizált (vagy legalább létező) termékből
      const s = needStore(store);
      const p = await s.get(ptKey(body.pid));
      if (!p || p.gone) throw new KmError('Ismeretlen termék', 404);
      const g = gyWrap(() => gyNew(p, { items: body.items, info: body.info, mode: body.mode, n: body.n }, { now, newId }));
      if (!(await s.setIfNew(gyKey(g.id), g))) throw new KmError('A mentés nem sikerült, próbáld újra', 409);
      return g;
    }
    case 'gy_op': {
      const s = needStore(store);
      const key = gyKey(body.id);
      const cur = await s.get(key);
      if (!cur) throw new KmError('Ismeretlen gyártás', 404);
      const next = gyWrap(() => gyOp(cur, body.op, { now }));
      if (next !== cur) await s.set(key, next);
      return next;
    }
    case 'gy_delete': {
      const s = needStore(store);
      const key = gyKey(body.id);
      const cur = await s.get(key);
      if (!cur) return true;
      await s.set(`dg/${cur.id}`, { ...cur, deleted_at: ts, office: (await s.get(`gyo/${cur.id}`)) || [] });
      await s.delete(key); await s.delete(`gyo/${cur.id}`);
      return true;
    }
    case 'gy_pc': {
      // Teendőim: { op: 'ping' } percenként, amíg a gépet használod → a futó gyártások irodai ideje;
      //           { op: 'away', id, from, to, k } visszaérve „mit csináltál kint?”.
      // Mindkettő a futó gyártásokat adja vissza (a Teendőim kártyájához).
      const s = needStore(store);
      if (!['ping', 'away', 'state'].includes(body.op)) throw new KmError('Hibás kérés');
      let all = await gyAll(s);
      if (body.op === 'away') {
        const key = gyKey(body.id), cur = all.find((g) => g.id === body.id);
        if (!cur) throw new KmError('Ismeretlen gyártás', 404);
        const next = gyWrap(() => gyOp(cur, { type: 'away', from: body.from, to: body.to, k: body.k }, { now }));
        if (next !== cur) { await s.set(key, next); all = all.map((g) => (g.id === next.id ? next : g)); }
      }
      const live = all.filter((g) => !g.done_at && (g.ev || []).length);
      if (body.op === 'ping') {
        for (const g of live) {
          const k = `gyo/${g.id}`;
          await s.set(k, mergeOffice((await s.get(k)) || [], now.getTime()));
        }
      }
      return { runs: live.map((g) => { const e = gyNow(g); return { id: g.id, name: gyName(g), sku: g.sku, k: e.k, t: GY_PHASES[e.k]?.t || '', at: e.at, state: gyState(g) }; }) };
    }

    // ---------- Robot napló ----------
    case 'rb_up': {
      // Teendőim, pendrive: { name, files: { time, accum, alarm, vars } } (base64). Ugyanaz a backup
      // kétszer: nem baj, a hibák kulcs szerint egyszer kerülnek be.
      const s = needStore(store);
      let got;
      try { got = parseBackup(body.files, text(body.name, 120) || ''); } catch (e) { if (e instanceof RbError) throw new KmError(e.message); throw e; }
      const { b, errs } = got;
      if (!RB_ID.test(b.id)) throw new KmError('Hibás backup idő');
      const all = (await s.get('rbb')) || {};
      const had = all[b.id];
      all[b.id] = { ...b, up: had?.up || ts };
      await s.set('rbb', all);
      const byMonth = new Map();
      for (const e of errs) { const m = e.t.slice(0, 7); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(e); }
      let added = 0;
      for (const [m, list] of byMonth) {
        const k = `rbe/${m}`, cur = (await s.get(k)) || [];
        const seen = new Set(cur.map(errKey)), fresh = list.filter((e) => !seen.has(errKey(e)) && seen.add(errKey(e)));
        if (!fresh.length) continue;
        added += fresh.length;
        await s.set(k, [...cur, ...fresh].sort((x, y) => x.t.localeCompare(y.t)).slice(-RB_ERR_MAX));
      }
      return { id: b.id, at: b.at, known: !!had, errs: added };
    }
    case 'rb_list': {
      // minden backup összefoglalója (kicsi, évente ~250) + az utolsó 13 hónap hibái + beállítások
      const s = needStore(store);
      const backups = Object.values((await s.get('rbb')) || {}).sort((a, b) => a.at.localeCompare(b.at));
      const oldest = new Date(now); oldest.setUTCMonth(oldest.getUTCMonth() - 12);
      const ek = (await s.listKeys('rbe/')).filter((k) => k.slice(4) >= oldest.toISOString().slice(0, 7)).sort();
      const errs = (await Promise.all(ek.map((k) => s.get(k)))).flatMap((x) => x || []);
      const settings = (await s.get('rbs')) || { gi: {} };
      if (role === 'viewer') delete settings.wage;   // az órabér csak Alexé
      return { backups, errs, settings };
    }
    case 'rb_set': {
      // { gi: { '50': { pid, label, min, fin } }, price, wage } – GI → termék + rész (program), kézi perc/db,
      // fin: ez a program zárja a darabot (pl. a Tárcsa a cső után – Alex, dec. 9.); robot ára, órabér
      const s = needStore(store);
      const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 100) / 100 : null; };
      const gi = {};
      for (const [n, x] of Object.entries(body.gi && typeof body.gi === 'object' ? body.gi : {}).slice(0, 200)) {
        if (!/^\d{1,4}$/.test(n) || !x || typeof x !== 'object') continue;
        const pid = typeof x.pid === 'string' && UUID_RE.test(x.pid) ? x.pid : null;
        const label = text(x.label, 80);
        if (!pid && !label) continue;
        const sub = typeof x.sub === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x.sub) ? x.sub : null;   // termékcsoportban melyik termék (dec. 11.)
        gi[String(Number(n))] = { pid, label, min: num(x.min, 100000), fin: x.fin === true, ...(x.auto === true ? { auto: true } : {}), ...(sub ? { sub } : {}) };
      }
      // kézi darabjavítás (Alex, dec. 9.): [{ d, n, v }] – ha nem jön, a régi marad
      let adj = ((await s.get('rbs')) || {}).adj || [];
      if (Array.isArray(body.adj)) {
        adj = body.adj.slice(-1000).filter((a) => a && /^\d{4}-\d{2}-\d{2}$/.test(a.d) && /^\d{1,4}$/.test(String(a.n)) && Number.isInteger(a.v) && a.v && Math.abs(a.v) <= 100000)
          .map((a) => ({ d: a.d, n: String(Number(a.n)), v: a.v, at: typeof a.at === 'string' ? a.at.slice(0, 30) : ts }));
      }
      const next = { gi, adj, price: num(body.price, 1e10), wage: num(body.wage, 1e6), at: ts };
      await s.set('rbs', next);
      return next;
    }

    // Jelentés (2026. dec. 11.): Alex megjegyzése egy hét / hónap jelentéséhez – rep/<2026-W50 | 2026-12>
    case 'rep_get': {
      const s = needStore(store);
      if (typeof body.key !== 'string' || !REP_KEY_RE.test(body.key)) throw new KmError('Érvénytelen időszak');
      return (await s.get(`rep/${body.key}`)) || null;
    }
    case 'rep_set': {
      const s = needStore(store);
      if (typeof body.key !== 'string' || !REP_KEY_RE.test(body.key)) throw new KmError('Érvénytelen időszak');
      if (body.text !== null && body.text !== undefined && typeof body.text !== 'string') throw new KmError('Hibás szöveg');
      if (typeof body.text === 'string' && body.text.length > REP_TEXT_MAX) throw new KmError(`Legfeljebb ${REP_TEXT_MAX} betű`);
      // hide (2026-12-17): a jelentésből kihagyott sorok („pt:<termék id>”) – amit nem küld, az marad
      if (body.hide !== undefined && (!Array.isArray(body.hide) || body.hide.length > REP_HIDE_MAX || body.hide.some((h) => typeof h !== 'string' || !REP_HIDE_RE.test(h)))) throw new KmError('Hibás kihagyás');
      const old = (await s.get(`rep/${body.key}`)) || {};
      const t = body.text === undefined ? old.text || '' : typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n').trim() : '';
      const hide = body.hide === undefined ? old.hide || [] : [...new Set(body.hide)];
      if (!t && !hide.length) { await s.delete(`rep/${body.key}`); return null; }
      const rec = { key: body.key, text: t, ...(hide.length ? { hide } : {}), updated_at: ts };
      await s.set(`rep/${body.key}`, rec);
      return rec;
    }

    default:
      throw new KmError('Ismeretlen művelet');
  }
}
