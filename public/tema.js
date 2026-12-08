/* =====================================================================
   BREMAT – közös megjelenés (2026. dec. 8., Alex kérése)
   A Központ Beállítások oldalán választott téma, betűméret, animációk stb.
   Csak ezen az eszközön (localStorage), olvasói nézetben is. Minden oldal
   (Központ, Munkanapló, Valk heti lap, ARC-EYE) a <head>-ben tölti be, a
   rajzolás előtt, hogy ne villanjon. A kinézet a /tema.css-ben van.
     kozpont-tema:    vilagos (alap) | sotet | rendszer   (?tema=sotet a címben is)
     kozpont-betu:    normal (alap) | nagy | extra
     kozpont-mozgas:  ki → nincs animáció
     kozpont-jelveny: ki → nincsenek számjelvények a kezdőlapon
     kozpont-kompakt: 1  → kisebb kezdőlap
   ===================================================================== */
(function () {
  var d = document.documentElement;
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var dq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  var rq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  var p = location.pathname;
  d.dataset.lap = /^\/naplo\//.test(p) ? 'naplo' : /^\/valk\//.test(p) ? 'valk' : /^\/arceye\//.test(p) ? 'arceye' : 'kozpont';
  function apply() {
    var t = new URLSearchParams(location.search).get('tema') || get('kozpont-tema') || 'vilagos';
    var dark = t === 'sotet' || (t === 'rendszer' && !!dq && dq.matches);
    d.dataset.theme = dark ? 'dark' : 'light';
    var b = get('kozpont-betu');
    d.dataset.betu = b === 'nagy' || b === 'extra' ? b : 'normal';
    d.classList.toggle('calm', get('kozpont-mozgas') === 'ki');
    d.classList.toggle('no-badge', get('kozpont-jelveny') === 'ki');
    d.classList.toggle('kompakt', get('kozpont-kompakt') === '1');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = dark ? '#14132b' : '#eef0f7';
  }
  apply();
  if (dq && dq.addEventListener) dq.addEventListener('change', apply);
  addEventListener('storage', function (e) { if (!e.key || /^kozpont-(tema|betu|mozgas|jelveny|kompakt)$/.test(e.key)) apply(); });   // másik lapon váltottak
  addEventListener('DOMContentLoaded', apply);   // a theme-color meta a script után jöhet
  window.BREMAT_TEMA = {
    apply: apply,
    // nincs mozgás: a Beállításokban kikapcsolva, vagy a rendszer kéri
    calm: function () { return d.classList.contains('calm') || (!!rq && rq.matches); },
  };
})();
