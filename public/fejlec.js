/* =====================================================================
   EGYSÉGES FEJLÉC (2026. december 8., Alex: „tényleg mindenhol ugyanaz a fejléc”).
   Minden oldal így tölti be, közvetlenül a <body> elején:
     <header class="bh" id="bh"></header>
     <script src="/fejlec.js"></script>
   A fejléc tartalmát EZ a fájl írja be, így betűre ugyanaz mindenhol: BREMAT felirat (a Központ kezdőlapjára visz) és kereső.
   Kinézet: /fejlec.css. Az oldal saját neve és gombjai a fejléc alatti .pb sávban vannak (az oldalban).

   Kereső: alapból a Központ oldalai között keres; Enterre, ha nincs találat, a Központ kezdőlapján
   keres tovább (/?q=…). A Központ (index.html) és a helyi Valk fájlok a saját keresőjüket kötik rá:
     BH.claim()                        – ne kösse be az alap keresőt
     BH.wire({ index: () => [...] })   – a Központ: saját lista ({ t, s, k, u, icon })
   A helyi Központ ezt a fájlt az önfrissítéssel kapja (scripts/frissites.mjs).
   ===================================================================== */
(function () {
  'use strict';
  const WEB = 'https://brematkozpont.alexbremat.workers.dev';
  const HELYI = location.port === '47801';                       // a helyi Központ (Teendőim indítja)
  const DEMO = new URLSearchParams(location.search).has('demo');
  const HOME = HELYI ? WEB + '/?helyi=1' : DEMO ? '/?demo' : '/';

  // A logó: csak a BREMAT felirat (Archivo Black), mint a nyitó animációban (2026. dec. 9., Alex választása)

  const hdr = document.getElementById('bh');
  if (!hdr) return;
  hdr.innerHTML = `<div class="bh-in">
    <a class="bh-logo" href="${HOME}" aria-label="BREMAT Központ – kezdőlap"><b>BREMAT</b></a>
    <div class="bh-search" id="bhSearch" role="search">
      <label><span class="ms" data-i="search" aria-hidden="true">search</span><input id="bhQ" type="search" placeholder="Keresés…" autocomplete="off" aria-label="Keresés" aria-controls="bhRes" aria-expanded="false"><kbd>Ctrl K</kbd></label>
      <div class="bh-res" id="bhRes" role="listbox" hidden></div>
    </div>
  </div>`;

  // A Központ oldalai (a kereső alaplistája). k: szín és ikon kulcsa.
  const PAGES = [
    { t: 'Munkanapló', s: 'Teendők és bejegyzések', k: 'naplo', u: '/naplo/' },
    { t: 'Valk heti lap', s: 'Robot karbantartás', k: 'valk', u: '/valk/' },
    { t: 'Robot programok', s: 'Mi vár tesztre, mit kell javítani', k: 'pt', u: '/#/teszt' },
    { t: 'Gyártás', s: 'Automatizált termékek: szakaszok, MEO, idő', k: 'gy', u: '/#/gyartas' },
    { t: 'Robot napló', s: 'Mennyit ment a robot, darab, megállások', k: 'rb', u: '/#/robot' },
    { t: 'ARC-EYE edző', s: 'Szenzorbeállítás gyakorlás', k: 'ae', u: '/arceye/' },
    { t: 'Ötletek', s: 'Amit meg akarok csinálni', k: 'idea', u: '/#/otletek' },
    { t: 'Projektek', s: 'Tervek, rajzok, 3D oldalak', k: 'proj', u: '/#/projektek' },
    { t: 'Beállítások', s: 'Megjelenés, név, belépés', k: 'settings', u: '/#/beallitasok' },
  ].map((p) => ({ ...p, u: HELYI ? WEB + p.u : DEMO ? p.u.replace(/^\/(#|$)/, '/?demo$1').replace(/^\/(naplo|valk)\/$/, '/$1/?demo') : p.u }));
  const COLOR = { naplo: '#0a9bb0', valk: '#e0244a', pt: '#3366ff', gy: '#0e8ea3', rb: '#2f9e44', ae: '#ff6a3d', idea: '#e39400', proj: '#8a4dff', settings: '#7b3fe4', files: '#e0244a', tk: '#6f8a12' };
  const ICON = { naplo: 'edit_note', valk: 'assignment_turned_in', pt: 'smart_toy', gy: 'precision_manufacturing', rb: 'monitoring', ae: 'center_focus_strong', idea: 'lightbulb', proj: 'view_kanban', settings: 'settings', files: 'folder_supervised', box: 'package_2', page: 'description', tk: 'inventory_2' };

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hl = (t, w) => { const i = norm(t).indexOf(w); return i < 0 || !w ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + w.length)) + '</mark>' + esc(t.slice(i + w.length)); };

  let claimed = false, wired = false;
  function wire(opts = {}) {
    if (wired) return; wired = claimed = true;
    const index = opts.index || (() => PAGES);
    const q = document.getElementById('bhQ'), res = document.getElementById('bhRes');
    let sel = 0, hits = [];
    const draw = () => {
      const w = norm(q.value.trim());
      if (!w) { res.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
      const words = w.split(/\s+/);
      hits = index().filter((x) => words.every((v) => norm(`${x.t} ${x.s || ''}`).includes(v))).slice(0, 8);
      sel = Math.min(sel, Math.max(0, hits.length - 1));
      res.innerHTML = hits.length
        ? hits.map((x, i) => `<button type="button" role="option" class="bh-hit" style="--c:${COLOR[x.k] || '#7b3fe4'}" aria-selected="${i === sel}" data-i="${i}"><span class="ri"><span class="ms" aria-hidden="true">${esc(ICON[x.icon || x.k] || x.icon || 'search')}</span></span><span><b>${hl(x.t, words[0])}</b><small>${hl(x.s || '', words[0])}</small></span></button>`).join('')
        : `<p class="bh-none">Nincs találat erre: „${esc(q.value.trim())}”${opts.index ? '' : ' – Enter: keresés a Központban'}</p>`;
      res.hidden = false; q.setAttribute('aria-expanded', 'true');
    };
    const go = (i) => {
      const x = hits[i];
      if (!x) { if (!opts.index && q.value.trim()) location.href = HOME + (HOME.includes('?') ? '&' : '?') + 'q=' + encodeURIComponent(q.value.trim()); return; }
      if (/^https?:/.test(x.u) && !x.u.startsWith(location.origin)) window.open(x.u, '_blank', 'noopener'); else location.href = x.u;
      res.hidden = true;
    };
    q.addEventListener('input', () => { sel = 0; draw(); });
    q.addEventListener('focus', draw);
    q.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(sel); }
      else if (e.key === 'Escape') { q.value = ''; draw(); q.blur(); }
    });
    res.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) go(Number(b.dataset.i)); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#bhSearch')) res.hidden = true; });
    window.BH.redraw = () => { if (q.value.trim() && document.activeElement === q) draw(); };
  }
  // Ctrl+K: a kereső (minden oldalon)
  addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { const q = document.getElementById('bhQ'); if (q) { e.preventDefault(); q.focus(); q.select(); } } });

  // ÚJ VERZIÓ – MAGÁTÓL FRISSÜL (2026. dec. 21., Alex: „ne kelljen mindig újra kirakni a home screenre”).
  // A telefonos kezdőképernyő-ikon a régi lapot a memóriában tartja; egy élesítés után a régi kód az új
  // adattal fehér lapot adhat. Ezért: a lap saját fájljainak (oldal + /*.js, /*.css) ETag-jét megjegyezzük,
  // és ha az oldalra visszatérsz (≥ 1 perc után), újra megnézzük. Változott → újratölt (ha épp nem gépelsz;
  // akkor csak egy „Új verzió – Frissítés” gomb jön). Látható lapon 15 percenként csak a gomb jön.
  // A helyi Központ (47801) a Teendőimmel frissül, ott nem kell.
  if (!HELYI && window.fetch && window.performance && performance.getEntriesByType) {
    const own = () => [...new Set([location.pathname, ...performance.getEntriesByType('resource')
      .map((e) => e.name).filter((u) => u.startsWith(location.origin + '/'))
      .map((u) => new URL(u).pathname).filter((p) => /\.(js|css)$/.test(p) && !p.startsWith('/api/'))])];
    const etag = (p) => fetch(p, { cache: 'no-cache', credentials: 'same-origin' })
      .then((r) => (r.ok ? r.headers.get('etag') || '' : '')).catch(() => '');
    const snap = async () => { const o = {}; await Promise.all(own().map(async (p) => { o[p] = await etag(p); })); return o; };
    const busy = () => { const a = document.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };
    const banner = () => {
      if (document.getElementById('bhUpd')) return;
      const b = document.createElement('button');
      b.id = 'bhUpd'; b.type = 'button'; b.className = 'bh-upd';
      b.innerHTML = '<span class="ms" aria-hidden="true">refresh</span>Új verzió – Frissítés';
      b.addEventListener('click', () => location.reload());
      document.body.appendChild(b);
    };
    let base = null, checking = false, hiddenAt = 0;
    const check = async (auto) => {
      if (!base || checking || !navigator.onLine) return;
      checking = true;
      try {
        const now = await snap();
        const changed = Object.keys(now).some((p) => base[p] && now[p] && base[p] !== now[p]);
        for (const p in now) if (!base[p]) base[p] = now[p];           // később betöltött fájl: csak megjegyezzük
        if (changed) { if (auto && !busy()) location.reload(); else banner(); }
      } finally { checking = false; }
    };
    addEventListener('load', () => setTimeout(async () => { base = await snap(); }, 2000));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60e3) check(true);
    });
    addEventListener('pageshow', (e) => { if (e.persisted) check(true); });
    setInterval(() => { if (!document.hidden) check(false); }, 15 * 60e3);
    window.BH_UPD = { check, snap };
  }

  window.BH = { home: HOME, web: WEB, pages: PAGES, wire, claim() { claimed = true; }, redraw() {} };
  document.addEventListener('DOMContentLoaded', () => { if (!claimed) wire(); });
})();
