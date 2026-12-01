// =====================================================================
// Cloudflare D1 tároló – ugyanaz a felület, mint a Netlify Blobs adapteré
// és a memoryStore()-é (get, getWithEtag, setIfNew, setIfMatch, set,
// delete, listKeys). Egy tábla, a régi Blobs tárolók neve az "ns" oszlop
// ("km-checks", "naplo", "kozpont"). Az etag egy egész szám, minden
// írás növeli; a feltételes írás egyetlen SQL utasítás (atomi).
// =====================================================================

export const SCHEMA = `CREATE TABLE IF NOT EXISTS blobs (
  ns TEXT NOT NULL,
  k TEXT NOT NULL,
  v TEXT NOT NULL,
  etag INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (ns, k)
)`;

const ready = new WeakMap();

/** A tábla létrehozása (izolátumonként egyszer). */
export function ensureSchema(db) {
  if (!ready.has(db)) ready.set(db, db.prepare(SCHEMA).run().catch((e) => { ready.delete(db); throw e; }));
  return ready.get(db);
}

const changed = (r) => (r?.meta?.changes ?? 0) > 0;

export function d1Store(db, ns) {
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  const one = async (sql, ...args) => { await ensureSchema(db); return q(sql, ...args).first(); };
  const run = async (sql, ...args) => { await ensureSchema(db); return q(sql, ...args).run(); };
  return {
    async get(k) {
      const r = await one('SELECT v FROM blobs WHERE ns = ? AND k = ?', ns, k);
      return r ? JSON.parse(r.v) : null;
    },
    async getWithEtag(k) {
      const r = await one('SELECT v, etag FROM blobs WHERE ns = ? AND k = ?', ns, k);
      return r ? { data: JSON.parse(r.v), etag: String(r.etag) } : null;
    },
    async setIfNew(k, data) {
      return changed(await run('INSERT INTO blobs (ns, k, v, etag) VALUES (?, ?, ?, 1) ON CONFLICT (ns, k) DO NOTHING', ns, k, JSON.stringify(data)));
    },
    async setIfMatch(k, data, etag) {
      return changed(await run('UPDATE blobs SET v = ?, etag = etag + 1 WHERE ns = ? AND k = ? AND etag = ?', JSON.stringify(data), ns, k, Number(etag)));
    },
    async set(k, data) {
      await run('INSERT INTO blobs (ns, k, v, etag) VALUES (?, ?, ?, 1) ON CONFLICT (ns, k) DO UPDATE SET v = excluded.v, etag = blobs.etag + 1', ns, k, JSON.stringify(data));
    },
    async delete(k) {
      await run('DELETE FROM blobs WHERE ns = ? AND k = ?', ns, k);
    },
    async listKeys(prefix = '') {
      await ensureSchema(db);
      const { results } = await q('SELECT k FROM blobs WHERE ns = ? AND substr(k, 1, ?) = ? ORDER BY k', ns, prefix.length, prefix).all();
      return results.map((r) => r.k);
    },
  };
}
