// =====================================================================
// Netlify Function: /api/export – IDEIGLENES, a Cloudflare-költözéshez.
// Lapozva kiadja a három Blobs tároló (km-checks, naplo, kozpont) tartalmát
// a Cloudflare /api/koltozes végpontnak. Csak olvas. Kód: KM_ACCESS_CODE.
// A költözés után a Netlify oldallal együtt megszűnik.
// =====================================================================
import { getStore } from '@netlify/blobs';
import { KmError } from '../../lib/km-core.mjs';
import { exportPage, STORES } from '../../lib/koltozes-core.mjs';

function readStore(name) {
  const s = getStore({ name, consistency: 'strong' });
  return {
    get: (k) => s.get(k, { type: 'json' }),
    async listKeys(prefix) {
      const { blobs } = await s.list({ prefix });
      return blobs.map((b) => b.key);
    },
  };
}

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Csak POST kérés engedélyezett' });
  try {
    const stores = Object.fromEntries(STORES.map((n) => [n, readStore(n)]));
    return json(200, { data: await exportPage(await req.text(), { stores, accessCode: process.env.KM_ACCESS_CODE }) });
  } catch (e) {
    if (e instanceof KmError) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: 'Szerverhiba, próbáld újra később.' });
  }
};

export const config = { path: '/api/export' };
