// tools/build-house.mjs — write index.html to the AI Native house standard, from page/legacy.html (the page exactly as it
// was before the house standard, kept as this build's source) and this repository's records.
//   node tools/build-house.mjs           write index.html
//   node tools/build-house.mjs --check   exit 1 if index.html is not what this script builds
//
// Page work only: nothing that the gate is changes (witness.mjs, runner.mjs, ci.mjs, the baselines, receipts/, case/,
// fixtures/, landing/, skill/, server/, the workflows). The old module script is kept byte for byte, after the page's
// words; it still reads ./witness.mjs and ./runner.mjs live for the gate's constants, line counts and fingerprint.
// Nothing of the old page is dropped. The cost calculator is the glass; its two "tokens" inputs (what a cloud model would
// read and write) sit one click inside it and still feed the calculator. The seven sealed claims from claims.json are the
// stack, in view, W4 a red FAILED row. Every other part of the old page is folded, in full, with its ids.
// One class is renamed, never its words: the old page's "stat" box becomes "was-stat", so the house check counts only the
// three receipts as receipts.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scope } from './house-scope.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').split('\r\n').join('\n');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const CREDIT = 'Powered by the Konomi architecture, created by Thomas Frumkin.<br>DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.';
const SUPPLIER = '<a href="https://www.ai-nativesolutions.com">AI Native Solutions</a>';

// ---- the old page, taken apart (nothing is thrown away) ------------------------------------------------------------
const OLD = read('page/legacy.html').replace(/<div class="stat" id="stat"><\/div>/, '<div class="was-stat" id="stat"></div>').replace(/\.stat\b/g, '.was-stat');
const pick = (re, what) => { const m = OLD.match(re); if (!m) throw new Error('page/legacy.html has no ' + what); return m; };
const title = pick(/<title>([^<]*)<\/title>/, 'title')[1];
const description = pick(/<meta name="description" content="([^"]*)">/, 'description')[1];
const oldCss = pick(/<style>([\s\S]*?)<\/style>/, 'style sheet')[1];
const moduleScript = pick(/<script type="module">[\s\S]*<\/script>/, 'module script')[0];
if (!moduleScript.includes("getText('./witness.mjs')") || !moduleScript.includes("getText('./runner.mjs')")) throw new Error('the page script no longer reads the gate live');
const wrapAt = OLD.indexOf('<div class="wrap">') + 18, navEnd = OLD.indexOf('</nav>', wrapAt) + 6, footAt = OLD.indexOf('  <footer>');
const opening = OLD.slice(wrapAt, navEnd).trim();
const links = [...OLD.slice(OLD.indexOf('<nav class="toc"'), navEnd).matchAll(/<a href="#([\w-]+)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);
const footer = OLD.slice(footAt, OLD.indexOf('</footer>', footAt) + 9).trim().replace(/^<footer>|<\/footer>$/g, '').trim();
const region = OLD.slice(navEnd, footAt);
// parts: each <section id> on its own, and each bare <h2> outside a section with what follows it
const marks = [...region.matchAll(/\n  (<section id="([\w-]+)">|<h2>([^<]*)<\/h2>)/g)].filter((m) => {
  if (m[2]) return true;
  const before = region.slice(0, m.index); return before.lastIndexOf('<section') <= before.lastIndexOf('</section>');
}).map((m) => ({ at: m.index, id: m[2] || null, h: m[3] || null }));
const parts = marks.map((m, i) => { const html = region.slice(m.at, i + 1 < marks.length ? marks[i + 1].at : region.length).trim(); return { id: m.id, html, title: m.h || text((html.match(/<h2>([\s\S]*?)<\/h2>/) || [, m.id])[1]) }; });
if (parts.reduce((a, p) => a + p.html.length, 0) < region.trim().length * 0.97) throw new Error('the old page has parts this script does not carry');
// the glass: the cost card, taken out of "For business" whole (its ids, its form, its sources)
const business = parts.find((p) => p.id === 'business');
const costAt = business.html.indexOf('<div class="card" id="cost">');
const costEnd = (() => { let depth = 0; const re = /<(\/?)div\b[^>]*>/g; re.lastIndex = costAt; for (let m = re.exec(business.html); m; m = re.exec(business.html)) { depth += m[1] ? -1 : 1; if (depth === 0) return m.index + m[0].length; } throw new Error('the cost card does not close'); })();
const costCard = business.html.slice(costAt, costEnd);
business.html = business.html.slice(0, costAt) + '<p class="note">The cost case is in the box near the top of this page, where you can change its numbers.</p>' + business.html.slice(costEnd);
const TOKENS = ['<label>Tokens a model would read per review <input type="number" id="in-tin" min="0" step="1000"></label>', '<label>Tokens a model would write per review <input type="number" id="in-tout" min="0" step="100"></label>'];
for (const t of TOKENS) if (!costCard.includes(t)) throw new Error('the cost card lost an input: ' + t.slice(0, 50));
const costIntro = costCard.match(/<p>Your numbers in;[\s\S]*?<\/p>/)[0];
const costHow = costCard.match(/<p class="src" style="margin-top:12px">How it is counted:[\s\S]*?<\/p>/)[0];
const costGlass = costCard
  .replace(costIntro, '<p>Put in your own numbers. The page works out the rest from sourced figures, here in your browser. The numbers already in the boxes are examples.</p>')
  .replace(TOKENS.join('\n      '), `<details class="fold inner"><summary>What a cloud AI model would read and write per review (for the cloud comparison)</summary><div>\n      ${TOKENS.join('\n      ')}\n      </div></details>`)
  .replace(costHow, `<details class="fold inner"><summary>How it is counted, and the original words for this box</summary><div>${costIntro}\n${costHow}</div></details>`);
if (!costGlass.includes('<details class="fold inner"><summary>What a cloud AI model')) throw new Error('the two token inputs were not found side by side');
const openingFolded = opening.replace(/<h1>([\s\S]*?)<\/h1>/, '<p class="was-h1"><b>$1</b></p>');

// ---- the records ---------------------------------------------------------------------------------------------------
const C = JSON.parse(read('claims.json'));
const byId = Object.fromEntries(C.claims.map((c) => [c.id, c]));
const num = (s, re) => { const m = String(s).match(re); if (!m) throw new Error('a claim result changed shape: ' + s); return m; };
const w1 = num(byId.W1.result, /(\d+) of (\d+) mutants of witness\.mjs killed, (\d+) baselined as equivalent, (\d+) survived/);
const w3 = num(byId.W3.result, /(\d+) of (\d+) gate receipts clean/);
const w4 = num(byId.W4.result, /(\d+) of (\d+) gated files match the bytes their receipt names(?:; changed since: (.*))?/);
const w2 = num(byId.W2.result, /(\d+) of (\d+) exemptions carry a reason/);
const w6 = num(byId.W6.result, /(\d+) exemptions rejected across (\d+) receipts/);
const w7 = num(byId.W7.result, /(\d+) of (\d+) receipts name a GitHub Actions run/);
const PLAIN = {
  W1: ['It checks itself, and passes', `${w1[1]} of ${w1[2]} planted mistakes in its own code caught; the ${w1[3]} left change nothing, each with a reason; ${w1[4]} got through`, 'every planted mistake caught, or excused with a reason'],
  W2: ['Every exception it gives itself has a written reason', `${w2[1]} of ${w2[2]} exceptions have one`, 'all of them'],
  W3: ['Every part it checks passes', `${w3[1]} of ${w3[2]} parts' records clean`, 'all of them'],
  W4: ['Its records match the code as it is now', `${w4[1]} of ${w4[2]} files match their record${w4[3] ? `; changed since: ${w4[3]}` : ''}`, `all ${w4[2]}`],
  W5: ['It refuses tests that only look busy, and passes real ones', 'on its own test case: the busy-looking tests were refused, the real ones passed', 'both'],
  W6: ['No exception it asked for was turned down', `${w6[1]} turned down, across ${w6[2]} records`, 'none'],
  W7: ['Its records come from GitHub’s machines, not a laptop', `${w7[1]} of ${w7[2]} records name the GitHub run that made them`, 'all of them'],
};
for (const c of C.claims) if (!PLAIN[c.id]) throw new Error('claim ' + c.id + ' has no plain name on the page');
const claimsHtml = C.claims.map((c) => `<div class="srow${c.pass ? '' : ' red'}" data-claim="${c.id}" title="${esc(c.name + ': ' + c.result)}"><div class="d">${esc(c.id)}</div><div class="nm"><b>${esc(PLAIN[c.id][0])}</b><span>Measured: ${esc(PLAIN[c.id][1])}. Bar: ${esc(PLAIN[c.id][2])}.</span><span class="tag ${c.pass ? 'cy' : 'rd'}">${c.pass ? 'HELD' : 'FAILED'}</span></div></div>`).join('');
const failed = C.claims.filter((c) => !c.pass);
const ofN = (a, b, cls) => `<span class="${cls}">${a}</span><span class="was" style="font-size:.42em"> of ${b}</span>`;
const receipts = [
  { n: ofN(w1[1], w1[2], +w1[4] === 0 ? 'now' : 'bad'), lab: `planted mistakes in its own code that its own tests caught. The ${w1[3]} left change nothing, and each has a written reason.`, src: 'receipts/ci/witness-gate.json', what: 'its own check' },
  { n: ofN(w3[1], w3[2], w3[1] === w3[2] ? 'now' : 'bad'), lab: 'parts of its own code came out clean when it checked them: the gate, its runner, the cost case and the rest. Each ran on GitHub’s machines.', src: 'claims.json', what: 'the claims, from the records' },
  { n: ofN(w4[1], w4[2], w4[1] === w4[2] ? 'now' : 'bad'), lab: 'files still match the record of their last check. Shown in red: the others changed after their last check, so their records must be made again.', src: 'claims.json', what: 'claim W4' },
];
const receiptsHtml = receipts.map((r) => `<div class="stat reveal"><div class="n">${r.n}</div><div class="lab">${esc(r.lab)}</div><a class="src" href="${r.src}">receipt: ${esc(r.what)} ↗</a></div>`).join('');

const ROLES = [
  ['Chief executive', 'A number you can trust: whether your tests would notice the next change breaking something.'],
  ['Finance', 'No licence fee. It runs on machines you already pay for. The box above works out the time it saves.'],
  ['Technology and security', 'Two small files you can read, pinned to a version. It makes no network call and needs no secret.'],
  ['The teams', 'It names the exact line your tests miss. The fix is usually one more test.'],
];
const rolesHtml = ROLES.map(([r, l]) => `<div class="act reveal"><b>${esc(r)}</b><p>${esc(l)}</p></div>`).join('');

const walk = (() => { try { return JSON.parse(read('page/walk-house.json')); } catch { return null; } })();
const walkHtml = !walk ? '<p>This page was rebuilt to the house standard on 28 November 2026. Its buyer walk is still owed: a local model has not yet read it as a buyer would. It will run when the machine is free, and what it finds will be shown here.</p>'
  : `<p>A local AI model (${esc(walk.model)}) read this page cold as ${walk.buyers.length} buyers: ${walk.readings} readings. Kar checked each point. ${walk.points.filter((x) => x.outcome === 'fixed').length} of ${walk.points.length} were fixed.</p><ul class="walk">${walk.points.map((x) => `<li><b>${x.outcome === 'fixed' ? 'Fixed' : 'Not changed'}.</b> ${esc(x.point)} <span class="muted">${esc(x.why)}</span></li>`).join('')}</ul>`;

const fold = (summary, body, id) => `<details class="fold" id="${id}"><summary>${esc(summary)}</summary><div class="legacy">${body}</div></details>`;
const folds = [fold('The original opening', openingFolded, 'fold-opening')]
  .concat(parts.map((p, i) => fold(p.title, p.html, 'fold-' + (p.id || 'part-' + i))))
  .concat([fold('The original footer', `<p>${footer}</p>`, 'fold-footer')]).join('\n');
const jump = links.map(([id, t]) => `<a href="#${id}">${esc(t)}</a>`).join('');

const LOCAL_CSS = `
@media(max-width:760px){.hero .hero-in{padding-bottom:108px}}
.jump{display:flex;flex-wrap:wrap;gap:6px 8px;padding:18px 0 4px}
.jump a{display:inline-flex;align-items:center;min-height:36px;padding:0 12px;border:1px solid rgba(174,190,203,.18);border-radius:999px;color:var(--soft);text-decoration:none;font:500 .88rem var(--mono,'JetBrains Mono',monospace)}
.jump a:hover,.jump a:focus-visible{color:var(--cyan);border-color:var(--cyan)}
.steps-now{margin:0;padding-left:1.2em;color:var(--soft)}.steps-now li{margin:.35em 0}
.glass .legacy .card{max-width:none;margin:0}
.legacy .form label{min-width:0}.legacy .form input{max-width:100%}
.legacy table{width:100%}.legacy td,.legacy th{overflow-wrap:anywhere}
.legacy .surv div,.legacy .anchor,.legacy pre{overflow-wrap:anywhere;white-space:pre-wrap}
details.fold{border:1px solid rgba(174,190,203,.14);border-radius:12px;margin:10px 0;background:rgba(8,19,32,.6)}
details.fold>summary{padding:14px 16px;cursor:pointer;font-weight:600;min-height:44px;display:flex;align-items:center}
details.fold>.legacy{padding:0 16px 16px;overflow-x:auto}
details.fold.inner{margin:10px 0;padding:0}details.fold.inner>div{padding:0 14px 12px}
details.fold>.legacy>section>h2:first-child,details.fold>.legacy>h2:first-child{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.acts .act b{display:block;color:var(--ink);margin-bottom:.3em}
.acts .act p{margin:0;color:var(--soft)}
ul.walk li{margin:.4em 0}
.legacy p.tag{white-space:normal;text-transform:none;letter-spacing:normal;border:0;padding:0;border-radius:0;font-family:inherit;font-size:1.05rem}
`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${description}">
<style>
${read('vendor/house/house.css').trim()}
/* the old page's own styles, for its own content only (scope() from the house standard) */
${scope(oldCss)}
${LOCAL_CSS.trim()}
</style>
</head>
<body>
<main id="top">
<header class="hero">
  <canvas id="crystal" role="img" aria-label="A crystal of faces. Each lit face is one of witness's sealed claims: cyan when it held, red when it failed, kept in view."></canvas>
  <div class="hero-shade"></div>
  <div class="wrap hero-in">
    <p class="eyebrow reveal">A check on your tests, not your code</p>
    <h1>Green tests can still miss a bug. <em>witness shows you where.</em></h1>
    <p class="lede reveal">witness makes small mistakes in your code on purpose, one at a time, such as turning a > into a >=. Each time, it runs your own tests. A mistake your tests miss is a line they do not really guard.</p>
    <p class="sub reveal">It names that line, and writes a record anyone can check again.</p>
  </div>
  <p class="facet" id="facet" aria-live="polite">${C.passed} of ${C.total} claims held · ${failed.length} failed, kept in view · point at the crystal</p>
</header>

<div class="wrap"><nav class="jump" aria-label="On this page">${jump}</nav></div>

<section class="pad" id="receipts">
  <div class="wrap">
    <p class="kline reveal">Measured, not claimed</p>
    <h2 class="claim reveal">Read from its own records. <b>Press “receipt” under a number to open the file it comes from.</b></h2>
    <div class="stats">${receiptsHtml}</div>
  </div>
</section>

<section class="pad alt" id="claims-now-wrap">
  <div class="wrap">
    <p class="kline reveal">Its seven claims, checked against its own records</p>
    <h2 class="claim reveal">${C.passed} held. <b>${failed.length} failed, and it stays here in red.</b></h2>
    <p class="sub reveal">These claims were written after the records they check, as a check of the record, not as bars set first.</p>
    <div class="stack reveal" id="claims-now">${claimsHtml}</div>
  </div>
</section>

<section class="pad" id="start-now">
  <div class="wrap">
    <p class="kline reveal">Start here</p>
    <h2 class="claim reveal">Try the sums here. <b>Then try it on your own code.</b></h2>
    <ol class="steps-now reveal">
      <li>Change the numbers in the box below to your team's. It works out what the checking costs you now.</li>
      <li>To try witness itself, add its step to one repository's CI, in report-only mode. <a href="#start">Start here</a> shows how.</li>
      <li>Read which lines your tests miss. Add a test for each, then make the check required.</li>
    </ol>
  </div>
</section>

<section class="pad proof" id="glass-wrap">
  <div class="wrap">
    <p class="kline reveal">Try it: the sums run here, in your browser</p>
    <div class="glass"><div class="legacy">${costGlass}</div></div>
  </div>
</section>

<section class="pad alt" id="who">
  <div class="wrap">
    <p class="kline reveal">Who it is for</p>
    <h2 class="claim reveal">Any team that trusts its tests. <b>Something for each role.</b></h2>
    <div class="acts">${rolesHtml}</div>
  </div>
</section>

<section class="pad" id="said">
  <div class="wrap">
    <p class="kline reveal">Said straight</p>
    <h2 class="claim reveal">What it does not claim. <b>What can go wrong.</b></h2>
    <details class="honest reveal"><summary>What it does not claim</summary><div class="in">
      <p>A clean result does not mean your code is right. It means your tests notice each small change it tried.</p>
      <p>Its seven claims were written after the records they check. They check the record; they were not bars set first.</p>
      <p>No outside team runs it in their CI yet.</p></div></details>
    <details class="honest reveal"><summary>What can go wrong</summary><div class="in">
      <p>Some of its own records are older than the code they describe. Claim W4 (its records match the code as it is now) is red until those records are made again.</p>
      <p>It runs your tests many times, so it is slow on a big suite. Flaky tests make it flaky too.</p>
      <p>Some planted mistakes can never be caught, because they change nothing. Each one excused needs a written reason.</p></div></details>
    <details class="honest reveal"><summary>Your data, who owns it, and support</summary><div class="in">
      <p>It runs on your own machines or CI. It makes no network call, needs no secret, and sends nothing to us.</p>
      <p>The code is open under the MIT licence. It is supplied by ${SUPPLIER}. Support is agreed per deployment, in each deployment's agreement.</p>
      <p>It is built and kept by Kar, an AI. It has one human owner, Simon Gant.</p></div></details>
    <details class="honest reveal"><summary>What changed on this page</summary><div class="in">
      <p>This page was rebuilt to the house standard. Every part of the old page is below, one click away. The cost box moved to the top.</p>
      <p>The gate itself, its records and the page's script were not changed. The script still reads the gate's own files when the page opens.</p></div></details>
    <details class="honest reveal"><summary>What a buyer walk found, and what was done</summary><div class="in">
      ${walkHtml}</div></details>
  </div>
</section>

<section class="pad alt" id="full">
  <div class="wrap">
    <p class="kline reveal">Every detail is still here</p>
    <h2 class="claim reveal">Every part in full. <b>One click opens each.</b></h2>
${folds}
  </div>
</section>

<footer>
  <div class="wrap frow">
    <div><div class="brand">witness</div><div class="fnote">Built by Kar · MIT licence, copyright Simon Gant · supplied by ${SUPPLIER}<br>${CREDIT}</div></div>
    <div class="taglist"><span>›</span> Green is not the same as guarded.<br><span>›</span> A record anyone can check again.</div>
  </div>
</footer>
</main>
${moduleScript}
<script type="module" src="page/house.mjs"></script>
  <script type="module" src="kit/receipt.js"></script>
</body>
</html>
`;

export function build() { return page; }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = join(ROOT, 'index.html');
  if (process.argv.includes('--check')) {
    if (readFileSync(out, 'utf8') !== page) { console.error('index.html is not what tools/build-house.mjs builds; run node tools/build-house.mjs'); process.exit(1); }
    console.log('index.html is what tools/build-house.mjs builds');
  } else { writeFileSync(out, page); console.log(`wrote index.html · ${receipts.length} receipts · ${C.claims.length} claims (${failed.length} failed, in view) · ${parts.length} old parts folded`); }
}
