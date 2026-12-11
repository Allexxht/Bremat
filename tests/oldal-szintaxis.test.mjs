// Az egyfájlos oldalak <script> blokkjai szintaktikailag helyesek-e (dec. 11.: egy rossz idézőjel az egész Központot lelőtte).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const PAGES = ['public/index.html', 'public/valk/index.html', 'public/naplo/index.html'];
const dir = mkdtempSync(join(tmpdir(), 'szint-'));

for (const page of PAGES) {
  test(`${page}: a scriptek lefordulnak`, () => {
    const html = readFileSync(page, 'utf8');
    const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g;
    let m, i = 0;
    while ((m = re.exec(html))) {
      const attrs = m[1] || '', code = m[2];
      if (/\bsrc=/.test(attrs) || !code.trim() || /type="(?!module)[^"]+"/.test(attrs)) continue;
      const f = join(dir, `${page.replace(/\W/g, '_')}_${i++}.${/type="module"/.test(attrs) ? 'mjs' : 'cjs'}`);
      writeFileSync(f, code);
      const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${page} script #${i}: ${r.stderr.split('\n').slice(-4).join(' ')}`);
    }
  });
}
