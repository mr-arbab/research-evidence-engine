#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import { inspect, report, compare, parse, InputError, LIMITS } from '../docs/core.mjs';

const HELP = `Usage:
  research-evidence inspect <file.json> [--json]
  research-evidence report <file.json> [--json]
  research-evidence compare <before.json> <after.json> [--json]
Structural evidence validation only; not independent fact-checking.`;

function load(path) {
  let text;
  try {
    const s = statSync(path);
    if (!s.isFile() || s.size > LIMITS.bytes) throw new InputError('Input must be a file within the size limit.');
    text = readFileSync(path, 'utf8');
  } catch (e) { throw e instanceof InputError ? e : new InputError('Cannot read input file.'); }
  return parse(text);
}

const args = process.argv.slice(2);
const json = args.includes('--json');
const [command, ...files] = args.filter(a => a !== '--json');
const need = { inspect: 1, report: 1, compare: 2 };
if (args.includes('--help')) console.log(HELP);
else if (!Object.hasOwn(need, command ?? '') || files.length !== need[command]) { console.error(HELP); process.exitCode = 2; }
else try {
  const out = command === 'compare' ? compare({ before: load(files[0]), after: load(files[1]) }) : { inspect, report }[command](load(files[0]));
  if (json) console.log(JSON.stringify(out, null, 2));
  else if (command !== 'inspect') console.log(out.results.markdown);
  else {
    const m = out.results.metrics;
    console.log([`Status: ${out.status}`, `Evidence completeness: ${m.evidenceCompleteness ?? 'n/a'}% (${m.supportedClaims}/${m.applicableClaims})`,
      ...out.results.claims.map(c => `  ${c.id}  ${c.status}`), 'Findings:', ...out.findings.map(f => `  [${f.severity}] ${f.ref} ${f.code}: ${f.message}`),
      'Not independent fact-checking.'].join('\n'));
  }
} catch (e) {
  console.error(e instanceof InputError ? `Error: ${e.message}` : 'Error: processing failed.');
  process.exitCode = 1;
}
