// =====================================================================
// Cloudflare Worker – a Netlify Functions utódja. A statikus fájlokat
// (public/) a Cloudflare maga szolgálja ki; ide csak az /api/* jön.
// Az üzleti logika ugyanaz: lib/*-core.mjs. Tároló: D1 (lib/d1-store.mjs),
// a régi Blobs tárolók neve a "ns" oszlop.
// Titkok (Cloudflare → Worker → Settings → Variables and Secrets):
//   KM_ACCESS_CODE, NAPLO_ACCESS_CODE (ha van).
// =====================================================================
import { handle as km, KmError } from '../lib/km-core.mjs';
import { handle as naplo } from '../lib/naplo-core.mjs';
import { handle as kozpont } from '../lib/kozpont-core.mjs';
import { importPage, counts } from '../lib/koltozes-core.mjs';
import { d1Store } from '../lib/d1-store.mjs';

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const ROUTES = {
  '/api/km': (body, env) => km(body, { store: d1Store(env.DB, 'km-checks'), accessCode: env.KM_ACCESS_CODE }),
  '/api/naplo': (body, env) => naplo(body, { store: d1Store(env.DB, 'naplo'), accessCode: env.NAPLO_ACCESS_CODE || env.KM_ACCESS_CODE }),
  '/api/kozpont': (body, env) => kozpont(body, { store: d1Store(env.DB, 'kozpont'), accessCode: env.KM_ACCESS_CODE, syncCode: env.NAPLO_ACCESS_CODE }),
  // Ideiglenes: adatmásolás a régi Netlify oldalról (public/koltozes/).
  '/api/koltozes': (body, env) => importPage(body, { db: env.DB, accessCode: env.KM_ACCESS_CODE }),
  '/api/koltozes-allapot': (body, env) => counts(body, { db: env.DB, accessCode: env.KM_ACCESS_CODE }),
};

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    const route = ROUTES[pathname];
    if (!route) {
      if (pathname.startsWith('/api/')) return json(404, { error: 'Nincs ilyen végpont' });
      return env.ASSETS.fetch(req);
    }
    if (req.method !== 'POST') return json(405, { error: 'Csak POST kérés engedélyezett' });
    try {
      return json(200, { data: await route(await req.text(), env) });
    } catch (e) {
      if (e instanceof KmError) return json(e.status, { error: e.message });
      console.error(e);
      return json(500, { error: 'Szerverhiba, próbáld újra később.' });
    }
  },
};
