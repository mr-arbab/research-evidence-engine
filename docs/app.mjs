import { report, compare, parse, LIMITS } from './core.mjs';
import { before, after } from './demo.mjs';

const $ = id => document.getElementById(id);
let current = null;

// All imported content is rendered through textContent only.
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const say = text => { $('message').textContent = text; };
const pct = v => v === null ? 'n/a' : `${v}%`;
const exportable = on => ['copy', 'copyJson', 'saveMd', 'saveJson'].forEach(i => { $(i).disabled = !on; });

function table(title, head, rows) {
  const s = el('section'); s.append(el('h2', title));
  if (!rows.length) { s.append(el('p', 'None.')); return s; }
  const t = el('table'), h = el('tr');
  head.forEach(x => h.append(el('th', x))); t.append(h);
  for (const row of rows) {
    const tr = el('tr');
    row.forEach(x => tr.append(el('td', String(x), x === 'stale' || x === 'STALE' ? 'warn' : /CONTRADICTED|MIXED|UNSUPPORTED/.test(x) ? 'bad' : '')));
    t.append(tr);
  }
  const wrap = el('div', undefined, 'scroll'); wrap.append(t); s.append(wrap);
  return s;
}

function show({ results: r, status, findings, limitations }) {
  const m = r.metrics, dash = el('section');
  dash.append(el('h2', 'Evidence completeness'), el('p', status, 'status'), el('p', pct(m.evidenceCompleteness), 'big'));
  const bar = el('progress'); bar.max = 100; bar.value = m.evidenceCompleteness ?? 0;
  dash.append(bar, el('p', `${m.supportedClaims} of ${m.applicableClaims} applicable claims supported · citation metadata ${pct(m.citationMetadataCompleteness)} · ${m.independentSourceGroups} independent group(s) from ${m.sourceCount} source(s) · ${m.freshSources} fresh, ${m.staleSources} stale, ${m.unknownFreshnessSources} unknown`));
  const links = c => c.evidence.map(e => `${e.relationship} ${e.sourceId}`).join('; ') || 'none';
  $('out').replaceChildren(dash,
    table('Prioritized research actions', ['Priority', 'Ref', 'Action'], r.actions.map(a => [`P${a.priority}`, a.ref, a.action])),
    table('Claim-to-evidence mapping', ['ID', 'Claim', 'Importance', 'Status', 'Evidence'], r.claims.map(c => [c.id, c.statement, c.importance, c.status, links(c)])),
    table('Contradiction report', ['ID', 'Status', 'Evidence', 'Numeric conflicts'], r.claims.filter(c => c.applicable && /CONTRADICTED|MIXED/.test(c.status)).map(c => [c.id, c.status, links(c), c.numericConflicts.join(', ') || 'none'])),
    table('Source inventory and freshness', ['ID', 'Title', 'Author', 'Reference', 'Published', 'Freshness', 'Group'], r.sources.map(s => [s.id, s.title, s.author || '—', s.url || s.reference || '—', s.publicationDate || '—', s.freshness, s.independenceGroup])),
    table('Findings', ['Severity', 'Ref', 'Finding'], findings.map(f => [f.severity, f.ref, f.message])),
    table('Limitations', ['Scope'], limitations.map(x => [x])));
}

function showComparison({ results: r }) {
  const c = r.evidenceCompleteness, list = v => v.join(', ') || 'none';
  $('out').replaceChildren(table('Before/after comparison', ['Measure', 'Result'], [
    ['Status', `${r.statusChange.before} → ${r.statusChange.after}`], ['Evidence completeness', `${pct(c.before)} → ${pct(c.after)}`],
    ['Newly supported', list(r.newlySupported)], ['New contradictions', list(r.newContradictions)], ['Resolved gaps', list(r.resolvedGaps)],
    ['Added claims', list(r.addedClaims)], ['Removed claims', list(r.removedClaims)], ['Excluded claims', list(r.excludedClaims)],
    ['Changed statements', list(r.changedStatements)], ['Changed claim references', list(r.changedReferences.map(x => x.claimId))], ['Changed sources', list(r.changedSources)]]));
}

function attempt(make, render) {
  try { current = make(); render(current); say('Done.'); exportable(true); }
  catch (e) { current = null; $('out').replaceChildren(); exportable(false); say(e.name === 'InputError' ? e.message : 'Processing failed.'); }
}

const invalidate = () => { current = null; exportable(false); $('out').replaceChildren(); say(''); };
$('input').addEventListener('input', invalidate);
$('baseline').addEventListener('input', invalidate);
$('run').onclick = () => attempt(() => report(parse($('input').value)), show);
$('compare').onclick = () => attempt(() => compare({ before: parse($('baseline').value), after: parse($('input').value) }), showComparison);
$('demo').onclick = () => {
  $('input').value = JSON.stringify(after, null, 2);
  $('baseline').value = JSON.stringify(before, null, 2);
  $('run').click();
};
$('file').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  invalidate();
  if (f.size > LIMITS.bytes) return say('Input exceeds the size limit.');
  $('input').value = await f.text();
  $('run').click();
};
const copy = async text => { try { await navigator.clipboard.writeText(text); say('Copied.'); } catch { say('Copy failed; use export.'); } };
const save = (text, name, type) => {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('copy').onclick = () => copy(current.results.markdown);
$('copyJson').onclick = () => copy(JSON.stringify(current, null, 2));
$('saveMd').onclick = () => save(current.results.markdown, 'research-report.md', 'text/markdown');
$('saveJson').onclick = () => save(JSON.stringify(current, null, 2), 'research-report.json', 'application/json');
