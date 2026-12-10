/* =====================================================================
   BREMAT – közös megjelenés (2026. dec. 8., Alex kérése)
   A Központ Beállítások oldalán választott téma, betűméret, animációk stb.
   Csak ezen az eszközön (localStorage), olvasói nézetben is. Minden oldal
   (Központ, Munkanapló, Valk heti lap, ARC-EYE) a <head>-ben tölti be, a
   rajzolás előtt, hogy ne villanjon. A kinézet a /tema.css-ben van.
     kozpont-tema:    tabla (alap, 2026. dec. 10.) | vilagos | sotet | rendszer   (?tema=sotet a címben is)
                      tabla = „Üveg tábla”: füstös üveg egy fotó előtt (Alex mintaképe alapján);
                      sötét alapokra épül (data-theme=dark), plusz a <html> „tabla” osztálya.
     kozpont-hatter:  a Üveg tábla háttérfotója (kicsinyített JPEG, data: URL) – ha nincs, a beépített háttér
     kozpont-betu:    normal (alap) | nagy | extra
     kozpont-meret:   az Üveg tábla mérete asztali gépen, %-ban (50–110, alap 80) → --tbz (× betűméret)
     kozpont-ablak:   kézi elrendezés (Beállítások → Elrendezés): {x,y,w,h, rx,ry,rs} – a tábla és a bal sáv helye a
                      képernyő arányában (0–1), rs = a sáv nagyítása → html.tb-ablak + --ax… (csak tablában)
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
    var t = new URLSearchParams(location.search).get('tema') || get('kozpont-tema') || 'tabla';
    var tabla = t === 'tabla';
    var dark = tabla || t === 'sotet' || (t === 'rendszer' && !!dq && dq.matches);
    d.dataset.theme = dark ? 'dark' : 'light';
    d.classList.toggle('tabla', tabla);
    var kep = tabla ? get('kozpont-hatter') : null;
    if (kep && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(kep)) d.style.setProperty('--tb-kep', 'url("' + kep + '")');
    else d.style.removeProperty('--tb-kep');
    if (tabla && !document.getElementById('tbFont')) {   // az Üveg tábla betűje (Work Sans)
      var l = document.createElement('link'); l.id = 'tbFont'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Work+Sans:wght@400;500;600;700&display=swap';
      document.head.appendChild(l);
    }
    var b = get('kozpont-betu');
    d.dataset.betu = b === 'nagy' || b === 'extra' ? b : 'normal';
    var m = parseInt(get('kozpont-meret'), 10); if (!(m >= 50 && m <= 110)) m = 80;
    d.style.setProperty('--tbz', (m / 100 * (b === 'nagy' ? 1.12 : b === 'extra' ? 1.24 : 1)).toFixed(3));
    var ab = null; try { ab = JSON.parse(get('kozpont-ablak') || 'null'); } catch (e) { ab = null; }
    var abOk = tabla && !!ab && ['x', 'y', 'w', 'h', 'rx', 'ry', 'rs'].every(function (k) { return typeof ab[k] === 'number' && isFinite(ab[k]); });
    d.classList.toggle('tb-ablak', abOk);
    [['x', '--ax'], ['y', '--ay'], ['w', '--aw'], ['h', '--ah'], ['rx', '--rx'], ['ry', '--ry'], ['rs', '--rs']].forEach(function (v) {
      if (abOk) d.style.setProperty(v[1], String(ab[v[0]])); else d.style.removeProperty(v[1]);
    });
    d.classList.toggle('calm', get('kozpont-mozgas') === 'ki');
    d.classList.toggle('no-badge', get('kozpont-jelveny') === 'ki');
    d.classList.toggle('kompakt', get('kozpont-kompakt') === '1');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = tabla ? '#1d3650' : dark ? '#14132b' : '#eef0f7';
  }
  apply();
  // Beágyazva (2026. dec. 10.): a Központ Üveg tábla kerete a Munkanaplót, a Valk lapot és az ARC-EYE-t a táblán
  // belül nyitja meg. Ilyenkor az oldal fejléce és háttere rejtve (tema.css), a más oldalra mutató linkek a keretben navigálnak.
  var emb = false;
  try { emb = window.top !== window.self && window.top.location.origin === location.origin && d.dataset.lap !== 'kozpont'; } catch (e) { emb = false; }
  if (emb) {
    d.classList.add('beagyazva');
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var a = e.target.closest && e.target.closest('a[href]'); if (!a || a.target === '_blank') return;
      var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (x) { return; }
      if (u.origin !== location.origin || u.pathname === location.pathname) return;
      var m = u.pathname.match(/^\/(naplo|valk|arceye)\/$/), h = u.hash.replace(/^#\/?/, '');
      var to = u.pathname === '/' ? (u.hash || '#/') : m ? '#/' + m[1] + (h ? '/' + h : '') : null;
      if (!to) return;
      e.preventDefault();
      window.top.location.hash = to;
    }, true);
  }
  if (dq && dq.addEventListener) dq.addEventListener('change', apply);
  addEventListener('storage', function (e) { if (!e.key || /^kozpont-(tema|hatter|betu|meret|ablak|mozgas|jelveny|kompakt)$/.test(e.key)) apply(); });   // másik lapon váltottak
  addEventListener('DOMContentLoaded', apply);   // a theme-color meta a script után jöhet
  window.BREMAT_TEMA = {
    apply: apply,
    // nincs mozgás: a Beállításokban kikapcsolva, vagy a rendszer kéri
    calm: function () { return d.classList.contains('calm') || (!!rq && rq.matches); },
  };
})();
