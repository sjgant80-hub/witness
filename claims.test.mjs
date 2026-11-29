// claims.test.mjs — witness's claims.json is current, and every claim in it can FAIL (none is a tautology).
// The claims are post-hoc (written after the receipts they check), so the tamper tests are the guard that
// matters: each one breaks one part of a passing record and the matching claim must turn false.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluate, receipts, json } from './tools/make-claims.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const clone = (x) => JSON.parse(JSON.stringify(x));
const by = (v) => Object.fromEntries(v.map((c) => [c.id, c]));

// a passing base built from the real receipts: every gated file reports exactly the bytes its receipt names
function base() {
  const rs = receipts(ROOT);
  const want = new Map(rs.flatMap((x) => x.receipt.inputs || []).map((i) => [i.path, i.sha256]));
  return { receipts: rs, fileSha: (p) => want.get(p) ?? null, theatre: { clean: false, killed: 0, total: 1 }, good: { clean: true, killed: 1, total: 1 } };
}

test('claims.json is exactly what witness’s record forces (run: node tools/make-claims.mjs)', () => {
  assert.equal(readFileSync(join(ROOT, 'claims.json'), 'utf8'), json(), 'claims.json is stale — regenerate it with: node tools/make-claims.mjs');
});

test('on a record whose files match their receipts, all seven claims pass', () => {
  const v = by(evaluate(base()));
  for (const id of ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7']) assert.equal(v[id].pass, true, `${id}: ${v[id].result}`);
});

test('W1 fails when the self-gate has a survivor', () => {
  const R = base(); const s = R.receipts.find((x) => x.file === 'witness-gate.json');
  s.receipt = clone(s.receipt); s.receipt.verdict.survived = [{ line: 1, mutation: '< → <=' }];
  assert.equal(by(evaluate(R)).W1.pass, false);
});

test('W2 fails when an exemption has no real reason', () => {
  const R = base(); const s = R.receipts.find((x) => x.file === 'witness-gate.json');
  s.receipt = clone(s.receipt); s.receipt.verdict.ignored[0].reason = 'equivalent';
  assert.equal(by(evaluate(R)).W2.pass, false);
});

test('W3 fails when any organ’s receipt is not clean', () => {
  const R = base(); R.receipts[0] = clone(R.receipts[0]); R.receipts[0].receipt.verdict.clean = false;
  assert.equal(by(evaluate(R)).W3.pass, false);
});

test('W4 fails when a gated file changed after its receipt', () => {
  const R = base(); const real = R.fileSha; R.fileSha = (p) => (p === 'witness.mjs' ? '0'.repeat(64) : real(p));
  assert.equal(by(evaluate(R)).W4.pass, false);
});

test('W5 fails if the theatre suite is let through', () => {
  const R = base(); R.theatre = { clean: true, killed: 1, total: 1 };
  assert.equal(by(evaluate(R)).W5.pass, false);
});

test('W6 fails when an exemption was rejected', () => {
  const R = base(); R.receipts[0] = clone(R.receipts[0]); R.receipts[0].receipt.verdict.rejectedExemptions = [{ line: 3 }];
  assert.equal(by(evaluate(R)).W6.pass, false);
});

test('W7 fails for a receipt that does not name a GitHub Actions run', () => {
  const R = base(); R.receipts[0] = clone(R.receipts[0]); R.receipts[0].receipt.run = { url: 'file:///my-laptop' };
  assert.equal(by(evaluate(R)).W7.pass, false);
});

test('missing fixture evidence is pending, never a pass', () => {
  const R = base(); R.theatre = null;
  assert.equal(by(evaluate(R)).W5.pass, null);
});

// CI run 46268325439 (macOS, 29 Nov 2026): the real suite's gate was refused on a busy runner and the claim said
// "the real suite failed (0/0)". A run that gated nothing is pending, for either suite, never a fail and never a pass.
test('a fixture run that gated nothing is pending: a refused gate or 0 mutants is not a verdict', () => {
  const none = { clean: false, killed: 0, total: 0 };
  for (const [side, x] of [['good', none], ['good', { ...none, refused: true }], ['theatre', none], ['theatre', { clean: false, killed: 0, total: 1, refused: true }]]) {
    const R = base(); R[side] = x;
    const w = by(evaluate(R)).W5;
    assert.equal(w.pass, null, `${side} ${JSON.stringify(x)}: ${w.result}`);
    assert.equal(w.result, 'pending: the fixture run did not complete');
  }
  assert.equal(by(evaluate(base())).W5.pass, true, 'a run that gated something still gives a verdict');
});
