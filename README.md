# Research Evidence Engine

**Review supplied research evidence for traceability, freshness, gaps, and conflicts.** By [PhynixClub](https://joinphynixclub.com). Version 0.1.0.

A zero-dependency toolkit that checks how well your **supplied** claims are linked to your **supplied** sources. Here "verified" means structurally checked: it is not independent fact-checking.

## Quick start

Node.js 20+. No install step.

```sh
node bin/research-evidence.mjs inspect examples/research.json
node bin/research-evidence.mjs report examples/research.json
node bin/research-evidence.mjs compare examples/before.json examples/after.json
npm test
```

`--json` prints the full result envelope; `--help` shows usage.

Browser workspace: `python3 -m http.server -d docs 8000`, then open `http://localhost:8000` (ES modules do not load from `file://`). `docs/` is ready for GitHub Pages.

## Example (synthetic)

`inspect examples/research.json` returns, in part:

```
Status: INSUFFICIENT EVIDENCE
Evidence completeness: 40% (2/5)
  C1  SUPPORTED BY SUPPLIED EVIDENCE
  C2  MIXED EVIDENCE
  C3  SUPPORTED BY SUPPLIED EVIDENCE
  C4  STALE
  C5  MIXED EVIDENCE
```

Input fields are documented in [`module.json`](module.json). As a library:

```js
import { inspect, report, compare } from './docs/core.mjs';
compare({ before, after });
```

## Methodology

Claim classification, using only declared relationships and structured numbers:

| Condition | Class |
|---|---|
| Support plus contradiction or numeric conflict | MIXED EVIDENCE |
| Contradiction or numeric conflict, no support | CONTRADICTED |
| No supporting link (a bare or contextual citation does not count) | UNSUPPORTED |
| Support with at least one fresh source | SUPPORTED BY SUPPLIED EVIDENCE |
| All supporting sources stale | STALE |
| Support with no fresh source and at least one undated | UNKNOWN |

- **Freshness:** stale when `evaluationDate - publicationDate > maxAgeDays` (default 730; override per `sourceType` with `freshness.byType`). Missing, invalid or future dates are `unknown`.
- **Numeric conflict:** applicable claims with the same subject, metric, timeframe and unit (case and spacing ignored) but different values. No unit conversion or tolerance.
- **Independence:** sources with the same URL or reference, or connected by `dependsOn` (including shared parents), form one group. Protocol and fragments are ignored; `www` and query strings are significant.

## Formulas

Percentages are rounded to two decimals; an empty denominator gives `null`.

- **Evidence completeness** = supported applicable claims / total applicable claims × 100. Claims are applicable unless `applicable: false`.
- **Citation metadata completeness** = present fields / (sources × 7) × 100. Fields: title, author, URL or reference, publication date, access date, source type, primary/secondary.
- **Diversity:** counts of independent groups, distinct authors, primary and secondary sources.

**Status**, first match wins:

1. `INSUFFICIENT EVIDENCE`: no applicable claims, completeness below 50%, or a mandatory claim is UNSUPPORTED.
2. `REVIEW REQUIRED`: any applicable claim not supported, a missing source ID, an unresolved mandatory or high question, or a mandatory claim marked not applicable.
3. `EVIDENCE COMPLETE`: none of the above. Metadata warnings can still be present.

Actions are prioritized: mandatory (P1), high (P2), medium (P3), low (P4), source metadata (P5).

## Scope and limits

Inputs are JSON: up to 2 MB, 500 sources, 1000 claims, 100 evidence links per claim, 5000 characters per string, 8 levels of nesting. IDs match `[A-Za-z0-9][A-Za-z0-9._-]{0,63}` and are unique per collection. Invalid input is rejected with `InputError`.

## Privacy

No backend, AI API, database, tracking, persistence or URL fetching. The browser workspace processes data in the tab and makes no requests after loading its own files. Exports contain your supplied text, so review them before sharing.

## Limitations

- Structural evidence validation is not independent fact-checking.
- Relationships are declared by you and are not checked against excerpts.
- URLs are checked for structure only; accessibility is unverified.
- No metric measures truth, accuracy or source credibility.
- Undeclared shared origins are not detected.

## License

MIT

## Release links

[Repository](https://github.com/mr-arbab/research-evidence-engine) · [Online tool](https://mr-arbab.github.io/research-evidence-engine/) · [Agent Skill](https://raw.githubusercontent.com/mr-arbab/research-evidence-engine/main/skills/research-evidence-engine/SKILL.md) · [PhynixClub Resource](https://joinphynixclub.com/explore/p/6cfc6802-1baf-4dd1-b2ae-4eb5342de769)
