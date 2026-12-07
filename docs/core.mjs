// Research Evidence Engine: pure, deterministic, dependency-free. No I/O, no clock, no network.
export const SCHEMA_VERSION = '1.0';
export const MODULE_ID = 'research-evidence-engine';
export const VERSION = '0.1.0';
export const LIMITS = Object.freeze({ bytes: 2_000_000, sources: 500, claims: 1000, questions: 200, list: 100, text: 5000, depth: 8, nodes: 50_000 });
export const LIMITATIONS = Object.freeze([
  'Structural evidence validation is not independent fact-checking.',
  'Evidence relationships are declared by the user; the engine does not read prose for agreement or disagreement.',
  'URLs are checked for structure only and are never fetched; accessibility is unverified.',
  'Metadata completeness is not source reliability. No metric is a probability of truth, accuracy or credibility.',
  'Source independence is detected only from identical URLs/references and declared dependencies.'
]);
const RELATIONS = ['supports', 'contradicts', 'contextualizes'];
const IMPORTANCE = ['mandatory', 'high', 'medium', 'low'];
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DEFAULT_MAX_AGE = 730;

export class InputError extends Error { constructor(m) { super(m); this.name = 'InputError'; } }
const fail = m => { throw new InputError(m); };
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const clean = v => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim() : '';
const key = v => clean(v).toLowerCase().replace(/\s+/g, ' ');
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const uniq = a => [...new Set(a)].sort(cmp);
const pct = (n, d) => d ? Math.round(n / d * 10000) / 100 : null;

export function parse(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > LIMITS.bytes) fail('Input exceeds the size limit.');
  try { return JSON.parse(text); } catch { return fail('Input is not valid JSON.'); }
}

function bounds(root) {
  let nodes = 0, chars = 0;
  (function walk(v, depth) {
    if (++nodes > LIMITS.nodes) fail('Input has too many values.');
    if (depth > LIMITS.depth) fail('Input is nested too deeply.');
    if (typeof v === 'string') {
      if (v.length > LIMITS.text) fail('A text value exceeds the length limit.');
      if ((chars += v.length) > LIMITS.bytes) fail('Input exceeds the size limit.');
    } else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, depth + 1);
  })(root, 0);
}

function list(v, name, max = LIMITS.list) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) fail(`${name} must be an array.`);
  if (v.length > max) fail(`${name} exceeds ${max} items.`);
  return v;
}

function records(v, name, max) {
  const seen = new Set();
  return list(v, name, max).map((r, i) => {
    if (!isObj(r)) fail(`${name}[${i}] must be an object.`);
    if (typeof r.id !== 'string' || !ID.test(r.id)) fail(`${name}[${i}] has a missing or invalid id.`);
    if (seen.has(r.id)) fail(`${name}[${i}] has a duplicate id.`);
    seen.add(r.id);
    return r;
  }).sort((a, b) => cmp(a.id, b.id));
}

function day(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v ? null : t / 86_400_000;
}

function url(raw) {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol) || !/^https?:\/\//i.test(raw) || /\s/.test(raw)) return { valid: false };
    const credentials = Boolean(u.username || u.password);
    u.username = ''; u.password = ''; u.hash = '';
    return { valid: true, credentials, shown: u.href, key: `${u.host}${u.pathname.replace(/\/+$/, '')}${u.search}` };
  } catch { return { valid: false }; }
}

function analyze(input) {
  if (!isObj(input)) fail('Input must be a JSON object.');
  bounds(input);
  const rawSources = records(input.sources, 'sources', LIMITS.sources);
  const rawClaims = records(input.claims, 'claims', LIMITS.claims);
  const rawQuestions = records(input.questions, 'questions', LIMITS.questions);
  const now = day(input.evaluationDate);
  if (now === null && (input.evaluationDate !== undefined || rawSources.length || rawClaims.length)) fail('evaluationDate is required as a valid YYYY-MM-DD date.');
  const fresh = input.freshness ?? {};
  if (!isObj(fresh) || (fresh.byType !== undefined && !isObj(fresh.byType))) fail('freshness must be an object.');
  const age = v => Number.isInteger(v) && v >= 0 ? v : fail('freshness ages must be non-negative integers.');
  const maxAge = fresh.maxAgeDays === undefined ? DEFAULT_MAX_AGE : age(fresh.maxAgeDays);
  const byType = new Map(Object.entries(fresh.byType ?? {}).map(([k, v]) => [key(k), age(v)]));

  const findings = [];
  const add = (code, severity, ref, message) => findings.push({ code, severity, ref, message });

  // Sources, plus union-find over identical references and declared dependencies.
  const parent = new Map(rawSources.map(s => [s.id, s.id]));
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (a, b) => { const [x, y] = [find(a), find(b)].sort(cmp); parent.set(y, x); };
  const refs = new Map();
  const sources = rawSources.map(r => {
    const s = { id: r.id };
    for (const f of ['title', 'author', 'url', 'reference', 'publicationDate', 'accessDate', 'sourceType', 'classification', 'excerpt']) s[f] = clean(r[f]);
    s.limitations = list(r.limitations, 'limitations').map(clean).filter(Boolean);
    s.dependsOn = uniq(list(r.dependsOn, 'dependsOn').map(clean).filter(Boolean));
    const keys = [];
    if (s.url) {
      const u = url(s.url);
      if (!u.valid) { add('INVALID_URL', 'warning', s.id, 'URL structure is not a valid http(s) URL.'); keys.push(`ref:${key(s.url)}`); s.url = s.url.replace(/\/\/[^/\s]*@/, '//'); }
      else { if (u.credentials) add('URL_CREDENTIALS', 'warning', s.id, 'Credentials were removed from the URL.'); s.url = u.shown; keys.push(`url:${u.key}`); }
    }
    if (s.reference) keys.push(`ref:${key(s.reference)}`);
    for (const k of keys) {
      const other = refs.get(k);
      if (other === undefined) refs.set(k, s.id);
      else if (other !== s.id) { add('DUPLICATE_REFERENCE', 'warning', s.id, `Same reference as source ${other}; not counted as independent.`); union(other, s.id); }
    }
    if (!s.author) add('MISSING_ATTRIBUTION', 'warning', s.id, 'No author or organization.');
    const missing = [!s.title && 'title', !s.url && !s.reference && 'url or reference', !s.accessDate && 'accessDate', !s.sourceType && 'sourceType'].filter(Boolean);
    if (missing.length) add('INCOMPLETE_CITATION', 'warning', s.id, `Missing: ${missing.join(', ')}.`);
    if (!['primary', 'secondary'].includes(s.classification)) add('MISSING_CLASSIFICATION', 'info', s.id, 'Not classified as primary or secondary.');
    if (!s.excerpt) add('MISSING_CONTEXT', 'info', s.id, 'No relevant excerpt.');
    if (s.accessDate && day(s.accessDate) === null) { add('INVALID_DATE', 'warning', s.id, 'accessDate is not a valid YYYY-MM-DD date.'); }
    const published = day(s.publicationDate);
    s.maxAgeDays = byType.get(key(s.sourceType)) ?? maxAge;
    s.ageDays = null; s.freshness = 'unknown';
    if (!s.publicationDate) add('MISSING_PUBLICATION_DATE', 'warning', s.id, 'No publication date; freshness unknown.');
    else if (published === null) add('INVALID_DATE', 'warning', s.id, 'publicationDate is not a valid YYYY-MM-DD date.');
    else if (published > now) add('FUTURE_DATE', 'warning', s.id, 'Publication date is after the evaluation date.');
    else {
      s.ageDays = now - published;
      s.freshness = s.ageDays > s.maxAgeDays ? 'stale' : 'fresh';
      if (s.freshness === 'stale') add('STALE_SOURCE', 'warning', s.id, `Age ${s.ageDays} days exceeds ${s.maxAgeDays}.`);
    }
    return s;
  });
  const byId = new Map(sources.map(s => [s.id, s]));
  for (const s of sources) for (const d of s.dependsOn) {
    if (!byId.has(d)) add('UNKNOWN_DEPENDENCY', 'warning', s.id, 'dependsOn names a source that was not supplied.');
    else if (d !== s.id) { add('DECLARED_DEPENDENCY', 'info', s.id, `Declared dependency on ${d}.`); union(d, s.id); }
  }
  for (const s of sources) s.independenceGroup = find(s.id);

  let dangling = 0;
  const claims = rawClaims.map(r => {
    const c = { id: r.id, statement: clean(r.statement), category: clean(r.category), importance: key(r.importance) || 'medium', timeframe: clean(r.timeframe), applicable: r.applicable !== false, numeric: null };
    if (!c.statement) fail('Every claim needs a statement.');
    if (!IMPORTANCE.includes(c.importance)) fail(`importance must be one of: ${IMPORTANCE.join(', ')}.`);
    const links = new Map();
    for (const e of list(r.evidence, 'evidence')) {
      if (!isObj(e)) fail('Each evidence link must be an object.');
      const sourceId = clean(e.sourceId), relationship = key(e.relationship);
      if (!byId.has(sourceId)) { dangling++; add('MISSING_SOURCE', 'error', c.id, 'Evidence references a source ID that was not supplied.'); continue; }
      if (!RELATIONS.includes(relationship)) { add('NO_RELATIONSHIP', 'warning', c.id, `Citation of ${sourceId} has no valid relationship and is not counted.`); continue; }
      links.set(`${sourceId} ${relationship}`, { sourceId, relationship });
    }
    c.evidence = [...links.keys()].sort(cmp).map(k => links.get(k));
    if (r.numeric !== undefined && r.numeric !== null) {
      const n = isObj(r.numeric) ? r.numeric : {};
      const v = { subject: clean(n.subject), metric: clean(n.metric), timeframe: clean(n.timeframe), unit: clean(n.unit), value: n.value };
      if (v.subject && v.metric && v.timeframe && v.unit && Number.isFinite(v.value)) c.numeric = v;
      else add('INCOMPLETE_NUMERIC', 'info', c.id, 'numeric needs subject, metric, timeframe, unit and a finite value; not compared.');
    }
    return c;
  });

  const numeric = new Map();
  for (const c of claims) if (c.numeric && c.applicable) {
    const k = JSON.stringify([c.numeric.subject, c.numeric.metric, c.numeric.timeframe, c.numeric.unit].map(key));
    (numeric.get(k) ?? numeric.set(k, []).get(k)).push(c);
  }
  const conflicts = new Map();
  for (const group of numeric.values()) for (const c of group) {
    const others = group.filter(o => o.numeric.value !== c.numeric.value).map(o => o.id);
    if (others.length) conflicts.set(c.id, others);
  }

  for (const c of claims) {
    const of = rel => c.evidence.filter(e => e.relationship === rel).map(e => e.sourceId);
    const pro = of('supports'), con = of('contradicts');
    const groups = ids => uniq(ids.map(i => byId.get(i).independenceGroup));
    c.numericConflicts = conflicts.get(c.id) ?? [];
    c.independentSupport = groups(pro).length;
    c.independentContradiction = groups(con).length;
    const against = con.length > 0 || c.numericConflicts.length > 0;
    c.status = pro.length && against ? 'MIXED EVIDENCE'
      : against ? 'CONTRADICTED'
      : !pro.length ? 'UNSUPPORTED'
      : pro.some(i => byId.get(i).freshness === 'fresh') ? 'SUPPORTED BY SUPPLIED EVIDENCE'
      : pro.every(i => byId.get(i).freshness === 'stale') ? 'STALE' : 'UNKNOWN';
    if (!c.applicable) { if (c.importance === 'mandatory') add('MANDATORY_EXCLUDED', 'warning', c.id, 'Mandatory claim is declared not applicable and is excluded.'); continue; }
    const severity = c.importance === 'mandatory' ? 'error' : 'warning';
    if (c.status !== 'SUPPORTED BY SUPPLIED EVIDENCE') add(`CLAIM_${c.status.split(' ')[0]}`, severity, c.id, `Claim is ${c.status}.`);
    if (c.numericConflicts.length) add('NUMERIC_CONFLICT', severity, c.id, `Incompatible value with: ${c.numericConflicts.join(', ')}.`);
    if (pro.length > c.independentSupport) add('DUPLICATE_DEPENDENCE', 'warning', c.id, `${pro.length} supporting sources reduce to ${c.independentSupport} independent group(s).`);
    if (c.independentSupport === 1) add('SINGLE_SOURCE', 'info', c.id, 'Support rests on one independent source group.');
  }

  const assumptions = list(input.assumptions, 'assumptions').map(clean).filter(Boolean);
  if (claims.length && !assumptions.length) add('MISSING_ASSUMPTIONS', 'info', 'dataset', 'No research assumptions were declared.');
  const questions = rawQuestions.map(q => ({ id: q.id, question: clean(q.question), importance: key(q.importance) || 'medium', resolved: q.resolved === true }));
  const open = questions.filter(q => !q.resolved && ['mandatory', 'high'].includes(q.importance));
  for (const q of open) add('OPEN_QUESTION', 'warning', q.id, 'Important question is unresolved.');

  const applicable = claims.filter(c => c.applicable);
  const supported = applicable.filter(c => c.status === 'SUPPORTED BY SUPPLIED EVIDENCE');
  const completeness = pct(supported.length, applicable.length);
  const present = sources.reduce((n, s) => n + [s.title, s.author, s.url || s.reference, day(s.publicationDate) !== null, day(s.accessDate) !== null, s.sourceType, ['primary', 'secondary'].includes(s.classification)].filter(Boolean).length, 0);
  const count = (a, f) => a.filter(f).length;
  const metrics = {
    applicableClaims: applicable.length,
    supportedClaims: supported.length,
    evidenceCompleteness: completeness,
    citationMetadataCompleteness: pct(present, sources.length * 7),
    unsupportedClaims: count(applicable, c => c.status === 'UNSUPPORTED'),
    conflictingClaims: count(applicable, c => ['CONTRADICTED', 'MIXED EVIDENCE'].includes(c.status)),
    sourceCount: sources.length,
    independentSourceGroups: uniq(sources.map(s => s.independenceGroup)).length,
    distinctAuthors: uniq(sources.map(s => key(s.author)).filter(Boolean)).length,
    primarySources: count(sources, s => s.classification === 'primary'),
    secondarySources: count(sources, s => s.classification === 'secondary'),
    freshSources: count(sources, s => s.freshness === 'fresh'),
    staleSources: count(sources, s => s.freshness === 'stale'),
    unknownFreshnessSources: count(sources, s => s.freshness === 'unknown'),
    singleSourceClaims: count(supported, c => c.independentSupport === 1),
    declaredAssumptions: assumptions.length,
    openImportantQuestions: open.length
  };
  const status = !applicable.length || completeness < 50 || applicable.some(c => c.importance === 'mandatory' && c.status === 'UNSUPPORTED') ? 'INSUFFICIENT EVIDENCE'
    : supported.length < applicable.length || dangling || open.length || claims.some(c => !c.applicable && c.importance === 'mandatory') ? 'REVIEW REQUIRED'
    : 'EVIDENCE COMPLETE';

  const todo = {
    'MIXED EVIDENCE': 'Reconcile conflicting evidence', CONTRADICTED: 'Revisit contradicted claim', UNSUPPORTED: 'Find and link supporting evidence',
    STALE: 'Obtain current evidence', UNKNOWN: 'Establish publication dates for supporting sources'
  };
  const actions = [
    ...applicable.filter(c => todo[c.status]).map(c => ({ priority: IMPORTANCE.indexOf(c.importance) + 1, ref: c.id, action: todo[c.status] })),
    ...open.map(q => ({ priority: IMPORTANCE.indexOf(q.importance) + 1, ref: q.id, action: 'Resolve open question' })),
    ...findings.filter(f => f.code === 'MISSING_SOURCE').map(f => ({ priority: 1, ref: f.ref, action: 'Supply or correct the referenced source ID' })),
    ...uniq(findings.filter(f => ['MISSING_ATTRIBUTION', 'INCOMPLETE_CITATION', 'INVALID_URL', 'MISSING_PUBLICATION_DATE', 'INVALID_DATE'].includes(f.code)).map(f => f.ref)).map(ref => ({ priority: 5, ref, action: 'Complete source metadata' }))
  ].sort((a, b) => a.priority - b.priority || cmp(a.ref, b.ref) || cmp(a.action, b.action));

  const rank = ['error', 'warning', 'info'];
  findings.sort((a, b) => rank.indexOf(a.severity) - rank.indexOf(b.severity) || cmp(a.ref, b.ref) || cmp(a.code, b.code) || cmp(a.message, b.message));
  return { status, findings, assumptions, results: { objective: clean(input.objective), evaluationDate: now === null ? null : input.evaluationDate, metrics, sources, claims, questions, actions } };
}

const envelope = (status, results, findings, assumptions) => ({ schemaVersion: SCHEMA_VERSION, moduleId: MODULE_ID, status, results, findings, assumptions, limitations: [...LIMITATIONS] });

export function inspect(input) {
  const a = analyze(input);
  return envelope(a.status, a.results, a.findings, a.assumptions);
}

// Escape untrusted text so exported Markdown cannot form HTML, links or structure.
export const md = v => clean(String(v ?? '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\\`*_\[\]()|#!~]/g, '\\$&').replace(/:\/\//g, '\\://').replace(/www\./gi, m => `${m.slice(0, 3)}\\.`);
const code = v => `\`${clean(v).replace(/`/g, '%60')}\``;
const shown = v => v === null ? 'n/a' : `${v}%`;
const section = (title, rows) => [`## ${title}`, '', ...(rows.length ? rows : ['- None.']), ''];

function markdown(a) {
  const { results: r, status } = a, m = r.metrics;
  const claimRow = c => `- **${c.id}** (${c.importance}${c.applicable ? '' : ', not applicable'}) ${c.status}: ${md(c.statement)}`;
  const links = c => c.evidence.map(e => `${e.relationship} ${e.sourceId}`).join('; ') || 'no evidence links';
  const live = r.claims.filter(c => c.applicable);
  const ok = live.filter(c => c.status === 'SUPPORTED BY SUPPLIED EVIDENCE');
  return [
    '# Research Evidence Report', '',
    ...section('Research objective', [md(r.objective) || 'Not supplied.']),
    ...section('Executive summary of supplied findings', [
      `Status: **${status}** (evaluated ${r.evaluationDate ?? 'n/a'})`, '',
      `Evidence completeness: ${shown(m.evidenceCompleteness)} (${m.supportedClaims} of ${m.applicableClaims} applicable claims). Citation metadata completeness: ${shown(m.citationMetadataCompleteness)}.`,
      `Sources: ${m.sourceCount} in ${m.independentSourceGroups} independent group(s); ${m.staleSources} stale.`]),
    ...section('Source inventory', r.sources.map(s => `- **${s.id}** ${md(s.title) || 'Untitled'} | ${md(s.author) || 'unattributed'} | ${s.classification ? md(s.classification) : 'unclassified'} | ${s.freshness}`)),
    ...section('Claim-to-evidence mapping', r.claims.map(c => `- **${c.id}**: ${links(c)}`)),
    ...section('Supported claims (by supplied evidence)', ok.map(claimRow)),
    ...section('Unsupported and unresolved claims', live.filter(c => !ok.includes(c)).map(claimRow)),
    ...section('Conflicting evidence', live.filter(c => ['CONTRADICTED', 'MIXED EVIDENCE'].includes(c.status)).map(c => `- **${c.id}**: ${links(c)}${c.numericConflicts.length ? `; numeric conflict with ${c.numericConflicts.join(', ')}` : ''}`)),
    ...section('Assumptions', a.assumptions.map(x => `- ${md(x)}`)),
    ...section('Open questions', r.questions.filter(q => !q.resolved).map(q => `- **${q.id}** ${md(q.question)}`)),
    ...section('Research limitations', [...LIMITATIONS.map(x => `- ${x}`), ...r.sources.flatMap(s => s.limitations.map(x => `- ${s.id} (declared): ${md(x)}`))]),
    ...section('Prioritized next actions', r.actions.map(x => `- P${x.priority} ${x.ref}: ${x.action}`)),
    ...section('References', r.sources.map(s => `- **${s.id}** ${md(s.author) || 'unattributed'}. ${md(s.title) || 'Untitled'}. Published ${md(s.publicationDate) || 'n/a'}, accessed ${md(s.accessDate) || 'n/a'}. ${s.url ? code(s.url) : md(s.reference) || 'No reference.'}`))
  ].join('\n');
}

export function report(input) {
  const a = analyze(input);
  return envelope(a.status, { ...a.results, markdown: markdown(a) }, a.findings, a.assumptions);
}

export function compare(input) {
  if (!isObj(input) || !isObj(input.before) || !isObj(input.after)) fail('compare needs { before, after } datasets.');
  const a = analyze(input.before), b = analyze(input.after);
  const map = x => new Map(x.map(i => [i.id, i]));
  const old = map(a.results.claims), cur = map(b.results.claims);
  const ok = c => c?.status === 'SUPPORTED BY SUPPLIED EVIDENCE';
  const bad = c => ['CONTRADICTED', 'MIXED EVIDENCE'].includes(c?.status);
  const ids = f => [...cur.values()].filter(c => c.applicable && f(c, old.get(c.id))).map(c => c.id);
  const sig = c => c.evidence.map(e => `${e.relationship} ${e.sourceId}`);
  const sa = map(a.results.sources), sb = map(b.results.sources);
  const meta = s => JSON.stringify(['title', 'author', 'url', 'reference', 'publicationDate', 'accessDate', 'sourceType', 'classification', 'excerpt', 'limitations', 'dependsOn'].map(f => s[f]));
  const before = a.results.metrics.evidenceCompleteness, after = b.results.metrics.evidenceCompleteness;
  const results = {
    newlySupported: ids((c, p) => ok(c) && !ok(p)),
    newContradictions: ids((c, p) => bad(c) && !bad(p)),
    resolvedGaps: ids((c, p) => p?.applicable && ok(c) && !ok(p)),
    addedClaims: [...cur.keys()].filter(i => !old.has(i)),
    removedClaims: [...old.keys()].filter(i => !cur.has(i)),
    excludedClaims: [...cur.values()].filter(c => !c.applicable && old.get(c.id)?.applicable).map(c => c.id),
    changedStatements: [...cur.values()].filter(c => old.has(c.id) && old.get(c.id).statement !== c.statement).map(c => c.id),
    changedReferences: [...cur.values()].filter(c => old.has(c.id) && sig(c).join() !== sig(old.get(c.id)).join()).map(c => ({ claimId: c.id, before: sig(old.get(c.id)), after: sig(c) })),
    changedSources: uniq([...sa.keys(), ...sb.keys()]).filter(i => !sa.has(i) || !sb.has(i) || meta(sa.get(i)) !== meta(sb.get(i))),
    evidenceCompleteness: { before, after, delta: before === null || after === null ? null : Math.round((after - before) * 100) / 100 },
    statusChange: { before: a.status, after: b.status }
  };
  const row = (name, v) => `- ${name}: ${v.length ? v.join(', ') : 'none'}`;
  results.markdown = ['# Research Comparison', '', `Status: ${a.status} → ${b.status}`, `Evidence completeness: ${shown(before)} → ${shown(after)}`, '',
    row('Newly supported', results.newlySupported), row('New contradictions', results.newContradictions), row('Resolved gaps', results.resolvedGaps),
    row('Added claims', results.addedClaims), row('Removed claims', results.removedClaims), row('Excluded claims', results.excludedClaims),
    row('Changed statements', results.changedStatements), row('Changed claim references', results.changedReferences.map(x => x.claimId)), row('Changed sources', results.changedSources.map(md)),
    '', ...LIMITATIONS.map(x => `> ${x}`)].join('\n');
  return envelope(b.status, results, b.findings, b.assumptions);
}
