// make-claims.mjs — witness's claims, each verdict COMPUTED from witness's own record: the gate receipts CI
// commits verbatim under receipts/ci/, the bytes of the files those receipts name, and a live run of witness
// on its own theatre fixture. Writes claims.json; `--check` fails if claims.json is not what the record forces.
//
// HONEST LABEL: these claims were written on 2026-11-27, AFTER the receipts they rule on (CI run of commit
// 5c5da26). They are a post-hoc CHECK of the record, not bars pre-registered before the run. The test proves
// each can fail on a tampered record, which is the risk that matters for a claim written after its result.
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p));
const sha = (b) => createHash('sha256').update(b).digest('hex');

export const NAMES = {
  W1: 'witness gates itself, and comes out clean',
  W2: 'every exemption it grants itself carries a written reason',
  W3: 'every organ it gates comes out clean',
  W4: 'the receipts cover the code as it is now',
  W5: 'it refuses test theatre and passes a real suite',
  W6: 'no exemption it claimed was rejected',
  W7: 'the receipts come from GitHub’s runner, not a laptop',
};

// the committed CI receipts: [{ file, receipt }]
export function receipts(root = ROOT) {
  const dir = join(root, 'receipts/ci');
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => ({ file: f, receipt: JSON.parse(readFileSync(join(dir, f), 'utf8')) }));
}

// run witness on its own boundary fixture with a given test file; returns { clean, killed, total }.
// witness mutates the file it gates IN PLACE while it runs, so this runs on a private copy in a temp
// directory: the repo's fixtures/ is never touched, and a test file reading the fixture in parallel
// (suggest.test.mjs does) can never see it mid-mutation.
export function fixture(kind, root = ROOT) {
  const dir = mkdtempSync(join(tmpdir(), 'witness-claims-'));
  try {
    for (const f of ['boundary.mjs', `boundary.${kind}.test.mjs`]) copyFileSync(join(root, 'fixtures', f), join(dir, f));
    // ⚑ The bound is set, not left at witness's 20s default. Witness refuses to gate when its per-mutant bound is not at
    // least twice the suite's own run, and reports 0 mutants. On a busy runner (CI run 46268325439, macOS, 29 Nov 2026,
    // while the other test files ran beside it) this tiny suite crossed 10s: the gate refused, and the claim read the
    // refusal as "the real suite failed (0/0)". A run that ran nothing is now pending (see evaluate), never a verdict.
    const r = spawnSync(process.execPath, [join(root, 'witness.mjs'), 'mutate', 'boundary.mjs', '--timeout', '120000', '--test', 'node', '--test', `boundary.${kind}.test.mjs`], { cwd: dir, encoding: 'utf8', maxBuffer: 16 << 20 });
    const o = r.stdout || '';
    const j = JSON.parse(o.slice(o.indexOf('{'), o.lastIndexOf('}') + 1));
    return { clean: j.clean === true, killed: j.killed, total: j.total, refused: j.baselineFailed === true };
  } catch { return null; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

// evaluate(R) → [{ id, name, pass, result }]. R = { receipts, fileSha(path) → hex|null, theatre, good }
export function evaluate(R) {
  const rs = Array.isArray(R.receipts) ? R.receipts : [];
  const v = (x) => (x && x.receipt && x.receipt.verdict) || {};
  const self = rs.find((x) => x.file === 'witness-gate.json');
  const out = [];
  const sv = v(self), ign = Array.isArray(sv.ignored) ? sv.ignored : [];

  out.push(!self ? { id: 'W1', name: NAMES.W1, pass: null, result: 'pending: no self-gate receipt' } : {
    id: 'W1', name: NAMES.W1,
    pass: sv.clean === true && Array.isArray(sv.survived) && sv.survived.length === 0 && sv.killed + ign.length === sv.total,
    result: `${sv.killed} of ${sv.total} mutants of witness.mjs killed, ${ign.length} baselined as equivalent, ${(sv.survived || []).length} survived` });

  const allIgn = rs.flatMap((x) => (Array.isArray(v(x).ignored) ? v(x).ignored : []));
  const terse = allIgn.filter((e) => typeof e.reason !== 'string' || e.reason.trim().length < 80);
  out.push({ id: 'W2', name: NAMES.W2, pass: allIgn.length > 0 && terse.length === 0,
    result: `${allIgn.length - terse.length} of ${allIgn.length} exemptions carry a reason of at least 80 characters` });

  const dirty = rs.filter((x) => v(x).clean !== true || !Array.isArray(v(x).survived) || v(x).survived.length > 0);
  out.push({ id: 'W3', name: NAMES.W3, pass: rs.length > 0 && dirty.length === 0,
    result: `${rs.length - dirty.length} of ${rs.length} gate receipts clean, none with a survivor` });

  const inputs = rs.flatMap((x) => (Array.isArray(x.receipt.inputs) ? x.receipt.inputs : []));
  const stale = inputs.filter((i) => R.fileSha(i.path) !== i.sha256);
  out.push({ id: 'W4', name: NAMES.W4, pass: inputs.length > 0 && stale.length === 0,
    result: `${inputs.length - stale.length} of ${inputs.length} gated files match the bytes their receipt names${stale.length ? '; changed since: ' + [...new Set(stale.map((s) => s.path))].join(', ') : ''}` });

  // a fixture run counts only when witness gated something: a refused gate, or 0 mutants, ran no test of the suite, so
  // it is neither the theatre suite "refused" nor the real suite "failed"
  const ran = (x) => !!x && x.refused !== true && Number.isInteger(x.total) && x.total > 0;
  out.push(!ran(R.theatre) || !ran(R.good) ? { id: 'W5', name: NAMES.W5, pass: null, result: 'pending: the fixture run did not complete' } : {
    id: 'W5', name: NAMES.W5, pass: R.theatre.clean === false && R.good.clean === true,
    result: `on its own boundary fixture: the theatre suite ${R.theatre.clean ? 'PASSED (it should not)' : 'was refused'} (${R.theatre.killed}/${R.theatre.total} killed); the real suite ${R.good.clean ? 'passed' : 'failed'} (${R.good.killed}/${R.good.total})` });

  const rejected = rs.flatMap((x) => (Array.isArray(v(x).rejectedExemptions) ? v(x).rejectedExemptions : []));
  out.push({ id: 'W6', name: NAMES.W6, pass: rs.length > 0 && rejected.length === 0,
    result: `${rejected.length} exemptions rejected across ${rs.length} receipts` });

  const ci = rs.filter((x) => /^https:\/\/github\.com\/sjgant80-hub\/witness\/actions\/runs\/\d+$/.test(String(x.receipt.run && x.receipt.run.url)) && x.receipt.runner && x.receipt.runner.os);
  out.push({ id: 'W7', name: NAMES.W7, pass: rs.length > 0 && ci.length === rs.length,
    result: `${ci.length} of ${rs.length} receipts name a GitHub Actions run and its runner` });

  return out;
}

export function build() {
  const fileSha = (p) => { try { return sha(read(p)); } catch { return null; } };
  const claims = evaluate({ receipts: receipts(), fileSha, theatre: fixture('theatre'), good: fixture('good') });
  return { build: 'witness', passed: claims.filter((c) => c.pass === true).length, total: claims.length,
    registered: 'post-hoc: written 2026-11-27, after the receipts they check (CI run of 5c5da26) — a check of the record, not pre-registered bars',
    source: 'generated by tools/make-claims.mjs from receipts/ci/*.json, the bytes of the gated files, and a live run on fixtures/boundary.mjs',
    claims: claims.map(({ id, name, pass, result }) => ({ id, name, pass, result })) };
}
export const json = () => JSON.stringify(build(), null, 2) + '\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const j = json(), b = JSON.parse(j);
  if (process.argv.includes('--check')) {
    let cur = ''; try { cur = readFileSync(join(ROOT, 'claims.json'), 'utf8'); } catch { /* missing */ }
    if (cur !== j) { console.error('claims.json is stale — run: node tools/make-claims.mjs'); process.exit(1); }
    console.log('claims.json is current:', b.passed + '/' + b.total);
  } else { writeFileSync(join(ROOT, 'claims.json'), j); console.log('wrote claims.json', b.passed + '/' + b.total); for (const c of b.claims) console.log(' ', c.id, c.pass === true ? 'PASS' : c.pass === false ? 'FAIL' : 'pending', '—', c.result); }
}
