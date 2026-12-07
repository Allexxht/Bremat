// =====================================================================
// Munkanapló: az idősáv kézi javítása (2026. december 7., Alex kérése –
// pl. bent maradt 40 p szünet, mert elfelejtette kinyomni).
//
// A Teendőim a napot mindig egészben küldi (t/<nap>, felülírja), ezért a javítás
// KÜLÖN blob:  tx/<YYYY-MM-DD>  { date, edits: [...], adds: [...], name, updated_at }
//   edits: a Teendőim egy szakaszát írja át vagy törli. Kulcs: k = az eredeti kezdés (ms) –
//          a Teendőim nem mozgatja egy szakasz kezdetét, csak a végét. { k, del } vagy
//          { k, name, kind, start, end, note }.
//   adds:  kézzel felvett szakasz { id, name, kind, start, end, note }.
// A szerver (time_range) és a demó is ezzel rakja össze a napot (applyFix), így a heti
// nézet, a statisztika és a túlóra is a javított napot látja. A böngésző és a szerver is tölti.
// =====================================================================

export const FIX_KINDS = ['todo', 'activity', 'break', 'idle', 'auto', 'away'];
export const FIX_MAX = 300;   // javítás / nap
export class FixError extends Error {}

// A Teendőim napja + a javítás → a megjelenítendő nap.
// Minden szakasz kap egy hivatkozást: ref = { k } (Teendőim) vagy { id } (kézi);
// a javított szakaszon `fixed: true` és `orig` (az eredeti). A törölt eredetiek: day.removed.
export function applyFix(day, fix) {
  const segs = (day.segments || []).map((g) => ({ ...g, ref: { k: g.start } }));
  if (!fix || (!fix.edits?.length && !fix.adds?.length)) return { ...day, segments: segs };
  const byK = new Map((fix.edits || []).map((e) => [e.k, e]));
  const out = [], removed = [];
  for (const g of segs) {
    const e = byK.get(g.start);
    if (!e) { out.push(g); continue; }
    const orig = { name: g.name, kind: g.kind, start: g.start, end: g.end };
    if (e.del) { removed.push({ ...orig, ref: g.ref }); continue; }
    // üres vég = ahogy a Teendőim méri (a még futó szakasz így tovább fut, és a Teendőim zárja le)
    out.push({ name: e.name, kind: e.kind, start: e.start, end: e.end == null ? g.end : e.end, note: e.note || '', ref: g.ref, fixed: true, orig });
  }
  for (const a of fix.adds || []) out.push({ name: a.name, kind: a.kind, start: a.start, end: a.end, note: a.note || '', ref: { id: a.id }, fixed: true, added: true });
  out.sort((a, b) => a.start - b.start);
  return { ...day, segments: out, removed, fixed: true };
}

// Egy javítás-lépés.  op: { ref: {k}|{id}|null, seg: {name, kind, start, end, note}|null, reset }
//   ref.k + seg   → átírás     ref.k + seg=null → törlés     ref.k + reset → vissza az eredetire
//   ref.id + seg  → kézi szakasz módosítása   ref.id + seg=null → kézi szakasz törlése
//   ref=null + seg → új kézi szakasz (newId)
export function fixOp(fix, op, { date, newId }) {
  const f = { date, edits: [...(fix?.edits || [])], adds: [...(fix?.adds || [])] };
  const ref = op?.ref || null;
  const seg = op?.seg == null ? null : cleanSeg(op.seg, date);
  if (ref && ref.k != null) {
    const k = Number(ref.k);
    if (!Number.isInteger(k) || k < 0) throw new FixError('Hibás szakasz');
    f.edits = f.edits.filter((e) => e.k !== k);
    if (!op.reset) f.edits.push(seg ? { k, ...seg } : { k, del: true });
  } else if (ref && ref.id) {
    const i = f.adds.findIndex((a) => a.id === String(ref.id));
    if (i < 0) throw new FixError('Nincs ilyen kézi szakasz');
    if (seg && seg.end == null) throw new FixError('Add meg, meddig tartott');
    if (seg) f.adds[i] = { id: f.adds[i].id, ...seg }; else f.adds.splice(i, 1);
  } else {
    if (!seg) throw new FixError('Hiányzó szakasz');
    if (seg.end == null) throw new FixError('Add meg, meddig tartott');
    f.adds.push({ id: newId(), ...seg });
  }
  if (f.edits.length + f.adds.length > FIX_MAX) throw new FixError('Túl sok javítás egy napon');
  return f;
}

// Több lépés egyben (pl. összevont sor: az első rész átírva, a többi törölve) – vagy mind, vagy egyik sem.
export function fixOps(fix, ops, ctx) {
  if (!Array.isArray(ops) || !ops.length || ops.length > 50) throw new FixError('Hibás javítás');
  return ops.reduce((f, op) => fixOp(f, op, ctx), fix);
}

const DAY_MS = 86400000;
function cleanSeg(s, date) {
  if (!s || typeof s !== 'object') throw new FixError('Hiányzó szakasz');
  const name = String(s.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const kind = FIX_KINDS.includes(s.kind) ? s.kind : null;
  if (!kind) throw new FixError('Válaszd ki, mi volt: munka, szünet vagy nem dolgoztam');
  if (!name && kind !== 'break' && kind !== 'idle') throw new FixError('Írd be, mit csináltál');
  const start = Number(s.start);
  const end = s.end == null ? null : Number(s.end);
  const lo = Date.parse(date + 'T00:00:00Z') - DAY_MS, hi = Date.parse(date + 'T00:00:00Z') + 2 * DAY_MS;
  if (!Number.isInteger(start) || start < lo || start > hi) throw new FixError('Hibás kezdés');
  if (end != null && (!Number.isInteger(end) || end > hi)) throw new FixError('Hibás befejezés');
  if (end != null && end <= start) throw new FixError('A vége legyen később, mint a kezdete');
  const out = { name: name || (kind === 'break' ? 'Szünet' : 'Nem dolgoztam'), kind, start, end };
  const note = String(s.note ?? '').trim().slice(0, 300);
  if (note) out.note = note;
  return out;
}
