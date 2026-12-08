// Egységes fejléc (2026. dec. 8.): minden oldal ugyanazt a keretet használja (public/fejlec.css),
// a Központ gomb mindenhol a fejléc utolsó gombja (jobb felső sarok).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILES } from '../scripts/frissites.mjs';

const PAGES = ['public/index.html', 'public/valk/index.html', 'public/naplo/index.html', 'public/arceye/index.html', 'helyi/web/index.html'];

for (const p of PAGES) {
  test(`${p}: közös fejléc`, () => {
    const s = readFileSync(new URL('../' + p, import.meta.url), 'utf8');
    assert.match(s, /<link rel="stylesheet" href="\/fejlec\.css">\s*<\/head>/, 'a fejlec.css a lap saját stílusa után jön');
    const hdr = s.match(/<header class="bh"[^>]*>([\s\S]*?)<\/header>/);
    assert.ok(hdr, 'van <header class="bh">');
    assert.equal(s.match(/<header class="bh"/g).length, 1, 'egy közös fejléc');
    const h = hdr[1];
    assert.match(h, /<div class="bh-in[^"]*">/);
    assert.match(h, /<a class="bh-brand" [^>]*>.*BREMAT <span>[^<]+<\/span><\/b>/s, 'BREMAT <Oldal> logó');
    assert.equal((h.match(/class="bh-kp"/g) || []).length, 1, 'egy Központ gomb');
    // A Központ gomb után legfeljebb a teljes szélességű második sor (.bh-row) jön
    const after = h.slice(h.indexOf('class="bh-kp"'));
    assert.doesNotMatch(after.replace(/<div class="[^"]*bh-row[^"]*"[^>]*><\/div>/, ''), /<(a|button)\b/, 'a Központ gomb az utolsó');
  });
}

test('a helyi Központ is megkapja a fejlec.css-t (önfrissítés)', () => {
  assert.ok(FILES.some(([to, from]) => to === 'BrematKozpont/web/fejlec.css' && from === 'public/fejlec.css'));
});
