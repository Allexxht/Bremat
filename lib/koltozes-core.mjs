// =====================================================================
// Költözés Netlify → Cloudflare: egyszeri adatmásolás.
//  - exportPage(): a Netlify oldalon (/api/export) lapozva kiadja egy
//    tároló kulcsait és értékeit.
//  - importPage(): a Cloudflare oldalon (/api/koltozes) lehúz egy lapot a
//    Netlify exportból, és beírja a D1-be. Az első lapnál ("reset") az
//    adott tároló D1-beli tartalmát előbb törli → a másolás megismételhető,
//    a végén a D1 pontos tükör.
// Mindkettő ugyanazt a hozzáférési kódot kéri (KM_ACCESS_CODE).
// A böngészős lapozás (public/koltozes/) azért kell, mert ingyenes
// Cloudflare-en egy kérés legfeljebb 50 D1 lekérdezést futtathat.
// =====================================================================
import { checkCode, KmError } from './km-core.mjs';
import { ensureSchema } from './d1-store.mjs';

export const STORES = ['km-checks', 'naplo', 'kozpont'];
export const PAGE = 40;
const MAX_VALUE = 1_900_000; // D1: legfeljebb 2 MB egy érték

// Csak a régi Netlify oldal (és annak előnézetei) lehet forrás.
export const SOURCE_RE = /^https:\/\/(?:[a-z0-9-]+--)?bremat-stuff\.netlify\.app$/;

function parse(rawBody) {
  if (typeof rawBody !== 'string' || rawBody.length > 10_000) throw new KmError('Túl nagy kérés', 413);
  let body;
  try { body = JSON.parse(rawBody); } catch { throw new KmError('Hibás kérés'); }
  if (!body || typeof body !== 'object') throw new KmError('Hibás kérés');
  return body;
}

function pageArgs(body) {
  if (!STORES.includes(body.store)) throw new KmError('Ismeretlen tároló');
  const offset = Number.isInteger(body.offset) && body.offset >= 0 ? body.offset : 0;
  return { store: body.store, offset };
}

/** Netlify oldal. stores: { név → tároló (get, listKeys) } */
export async function exportPage(rawBody, { stores, accessCode }) {
  const body = parse(rawBody);
  checkCode(body.code, accessCode);
  const { store, offset } = pageArgs(body);
  const s = stores[store];
  const keys = (await s.listKeys('')).sort();
  const items = [];
  for (const k of keys.slice(offset, offset + PAGE)) {
    const v = await s.get(k);
    if (v !== null && v !== undefined) items.push({ k, v });
  }
  const next = offset + PAGE < keys.length ? offset + PAGE : null;
  return { store, total: keys.length, offset, items, next };
}

/** Cloudflare oldal. fetchFn: a Netlify export hívása (tesztben cserélhető). */
export async function importPage(rawBody, { db, accessCode, fetchFn = fetch }) {
  const body = parse(rawBody);
  checkCode(body.code, accessCode);
  const { store, offset } = pageArgs(body);
  const source = String(body.source || '').replace(/\/+$/, '');
  if (!SOURCE_RE.test(source)) throw new KmError('A forrás csak a bremat-stuff.netlify.app lehet');

  const r = await fetchFn(source + '/api/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: body.code, store, offset }),
  });
  let j;
  try { j = await r.json(); } catch { throw new KmError(`A Netlify export nem válaszolt rendesen (HTTP ${r.status})`, 502); }
  if (!r.ok) throw new KmError('Netlify export: ' + (j?.error || `HTTP ${r.status}`), 502);
  const page = j.data;

  await ensureSchema(db);
  const stmts = [];
  if (offset === 0) stmts.push(db.prepare('DELETE FROM blobs WHERE ns = ?').bind(store));
  const skipped = [];
  for (const { k, v } of page.items) {
    const s = JSON.stringify(v);
    if (s.length > MAX_VALUE) { skipped.push(k); continue; }
    stmts.push(db.prepare('INSERT INTO blobs (ns, k, v, etag) VALUES (?, ?, ?, 1) ON CONFLICT (ns, k) DO UPDATE SET v = excluded.v, etag = blobs.etag + 1').bind(store, k, s));
  }
  if (stmts.length) await db.batch(stmts);
  return { store, total: page.total, copied: page.items.length - skipped.length, skipped, next: page.next };
}

/** Összesítő a D1-ből: tárolónként hány kulcs van. */
export async function counts(rawBody, { db, accessCode }) {
  const body = parse(rawBody);
  checkCode(body.code, accessCode);
  await ensureSchema(db);
  const { results } = await db.prepare('SELECT ns, COUNT(*) AS n FROM blobs GROUP BY ns').all();
  return Object.fromEntries(STORES.map((s) => [s, results.find((r) => r.ns === s)?.n ?? 0]));
}
