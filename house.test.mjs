// house.test.mjs — the page holds to the AI Native house standard and cannot drift back: the seven-rule ship gate and
// the reading check (vendored byte for byte from house-standard); index.html is exactly what tools/build-house.mjs builds
// from page/legacy.html and claims.json; nothing the old page said is lost; the old script is kept byte for byte and still
// reads the gate live; every failed claim is named in a red row before any fold; the credit and supplier are on it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import STANDARD from './vendor/house/standard.mjs';
import { check as plain } from './vendor/house/plain.mjs';
import { build } from './tools/build-house.mjs';

const read = (p) => readFileSync(new URL(`./${p}`, import.meta.url), 'utf8').split('\r\n').join('\n');
const html = read('index.html'), legacy = read('page/legacy.html');
const flat = (h) => h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const beforeFolds = (h) => { let o = h.slice(h.indexOf('<body')); for (;;) { const t = o.replace(/<details\b(?:(?!<details\b)[\s\S])*?<\/details>/g, ' '); if (t === o) return o; o = t; } };

test('house: the page passes all seven house-standard rules and the reading check', () => {
  const r = STANDARD.check(html), p = plain(html);
  assert.equal(r.pass, true, r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join('\n'));
  assert.equal(p.pass, true, p.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join('\n'));
});
test('house: index.html is exactly what tools/build-house.mjs builds', () => { assert.equal(html, build(), 'run node tools/build-house.mjs'); });
test('house: nothing the old page said is lost, every id is kept, and the old script is kept byte for byte', () => {
  const have = flat(html), lost = [...new Set(flat(legacy.slice(legacy.indexOf('<body'))).split(' ').filter((w) => w.length > 3 && !have.includes(w)))];
  assert.deepEqual(lost, []);
  const ids = [...legacy.matchAll(/\sid="([\w-]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 30);
  for (const id of ids) assert.ok(html.includes(` id="${id}"`), id);
  const mod = legacy.match(/<script type="module">[\s\S]*<\/script>/)[0];
  assert.ok(html.includes(mod), 'the page script');
  assert.ok(mod.includes("getText('./witness.mjs')") && mod.includes("getText('./runner.mjs')"), 'it reads the gate live');
  for (const id of ['sec-lines', 'sec-sha', 'bp-lines-w', 'bp-lines-r']) assert.ok(html.includes(` id="${id}"`), id);
});
test('house: every claim claims.json marks failed is named before any fold, in a red row marked FAILED, and the rest HELD', () => {
  const C = JSON.parse(read('claims.json')), open = beforeFolds(html);
  const row = (id) => { const at = open.indexOf(`data-claim="${id}"`); if (at < 0) return ''; return open.slice(open.lastIndexOf('<div', at), open.indexOf('</div></div>', at)); };
  const failed = C.claims.filter((c) => c.pass === false);
  assert.ok(failed.length > 0, 'the record has a failed claim, so this test must see it');
  for (const c of failed) { const r = row(c.id); assert.ok(r.startsWith('<div class="srow red"'), c.id); assert.ok(r.includes('<span class="tag rd">FAILED</span>'), c.id); }
  for (const c of C.claims.filter((x) => x.pass)) assert.ok(row(c.id).includes('HELD'), c.id);
  const w4 = C.claims.find((c) => c.id === 'W4'), m = w4.result.match(/(\d+) of (\d+) gated files/);
  assert.ok(row('W4').includes(`${m[1]} of ${m[2]} files match their record`) && row('W4').includes(`Bar: all ${m[2]}`), 'W4 shows its number against its bar');
});
test('house: the cost box is the glass, and all seven of its inputs are on the page', () => {
  const glass = html.slice(html.indexOf('<div class="glass">'), html.indexOf('</section>', html.indexOf('<div class="glass">')));
  for (const id of ['in-review', 'in-share', 'in-changes', 'in-tin', 'in-tout', 'in-gate', 'in-years']) assert.ok(glass.includes(`id="${id}"`), id);
});
test('house: the credit line, the supplier, support and the name Kar are on the page', () => {
  const t = flat(html);
  for (const s of ['Powered by the Konomi architecture, created by Thomas Frumkin.', 'AI Native Solutions', 'Built by Kar', 'Support is agreed per deployment']) assert.ok(t.includes(s), s);
});
