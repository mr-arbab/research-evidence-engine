# Release checklist

- [ ] `npm test` passes on Node.js 20+
- [ ] Version matches in `package.json`, `module.json`, `docs/core.mjs`, `docs/index.html`, `README.md`
- [ ] Browser check: demo, import, edit, comparison, copy, export, narrow screen, no console or CSP errors
- [ ] Browser check: no network requests beyond the static files
- [ ] No secrets, private data or `HANDOFF.md` in the commit
- [ ] Examples are synthetic
- [ ] Repository created and pushed after approval
- [ ] GitHub Pages enabled from `docs/` and the live URL verified
- [ ] Only verified URLs added to `publication.md` and `README.md`
- [ ] Release tagged `v0.1.0`
