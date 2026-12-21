// Egységes fejléc (2026. dec. 8., 2. változat): minden oldalon PONTOSAN ugyanaz a fejléc – a /fejlec.js írja be
// (logó, kereső, Központ gomb); az oldal neve és saját gombjai alatta, a .pb sávban.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILES } from '../scripts/frissites.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PAGES = ['public/index.html', 'public/valk/index.html', 'public/naplo/index.html', 'public/arceye/index.html', 'helyi/web/index.html'];

for (const p of PAGES) {
  test(`${p}: közös fejléc`, () => {
    const s = read(p);
    assert.match(s, /<link rel="stylesheet" href="\/fejlec\.css">\s*<\/head>/, 'a fejlec.css a lap saját stílusa után jön');
    assert.equal((s.match(/<header class="bh" id="bh"><\/header>\n<script src="\/fejlec\.js"><\/script>/g) || []).length, 1, 'egy közös fejléc, a fejlec.js tölti');
    assert.doesNotMatch(s, /class="bh-(kp|brand|in)"/, 'saját fejléc-tartalom nincs az oldalban');
  });
}

test('fejlec.js: BREMAT felirat (haza visz), utána a kereső; Központ gomb nincs (2026-12-09, Alex)', () => {
  const s = read('public/fejlec.js');
  const i = (x) => s.indexOf(x);
  assert.ok(i('class="bh-logo"') > 0 && i('class="bh-logo"') < i('id="bhQ"'));
  assert.doesNotMatch(s, /class="bh-kp"/);
});

test('a helyi Központ is megkapja a fejlécet (önfrissítés)', () => {
  for (const f of ['fejlec.css', 'fejlec.js']) assert.ok(FILES.some(([to, from]) => to === `BrematKozpont/web/${f}` && from === `public/${f}`), f);
});

test('fejlec.js: új verzió figyelés – visszatéréskor újratölt, gépelés közben csak gomb; helyin nem (2026-12-21)', () => {
  const s = read('public/fejlec.js');
  assert.match(s, /if \(!HELYI && window\.fetch/, 'a helyi Központban nem fut');
  assert.match(s, /visibilitychange/);
  assert.match(s, /cache: 'no-cache'/, 'ETag-et kérdez, a böngésző 304-et kap');
  assert.match(s, /if \(auto && !busy\(\)\) location\.reload\(\); else banner\(\);/);
  assert.match(read('public/fejlec.css'), /\.bh-upd \{/);
});
