// Original synthetic data. Every organization, source and figure is fictional.
const src = (id, title, author, publicationDate, classification, extra = {}) => ({ id, title, author, url: `https://example.org/synthetic/${id.toLowerCase()}`, publicationDate, accessDate: '2026-11-30', sourceType: 'report', classification, excerpt: `Synthetic excerpt from ${title}.`, limitations: [], ...extra });
const link = (sourceId, relationship = 'supports') => ({ sourceId, relationship });
const num = value => ({ subject: 'Fictional repair kits', metric: 'units sold', timeframe: '2025', unit: 'units', value });

export const before = {
  objective: 'Assess demand for a fictional bicycle repair kit subscription.',
  evaluationDate: '2026-12-01',
  freshness: { maxAgeDays: 730 },
  assumptions: ['All figures are synthetic.'],
  sources: [
    src('S1', 'Fictional Rider Survey', 'Example Cycling Lab', '2026-03-10', 'primary', { limitations: ['Self-selected respondents.'] }),
    src('S2', 'Fictional Survey Recap', 'Sample Trade Weekly', '2026-04-02', 'secondary', { dependsOn: ['S1'] }),
    src('S3', 'Fictional Sales Ledger', 'Demo Retail Group', '2026-02-01', 'primary'),
    src('S4', 'Fictional Pricing Note', '', '2022-01-15', 'secondary')
  ],
  claims: [
    { id: 'C1', statement: 'Surveyed riders report wanting scheduled repair kits.', importance: 'mandatory', evidence: [link('S1'), link('S2')] },
    { id: 'C2', statement: 'Fictional kit sales were 1200 units in 2025.', importance: 'high', evidence: [link('S3')], numeric: num(1200) },
    { id: 'C3', statement: 'Riders will pay a monthly fee.', importance: 'mandatory', evidence: [link('S1', 'contextualizes')] },
    { id: 'C4', statement: 'The typical kit price is 15 credits.', importance: 'low', evidence: [link('S4')] }
  ],
  questions: [{ id: 'Q1', question: 'What churn would make the subscription unviable?', importance: 'high' }]
};

export const after = {
  ...before,
  sources: [...before.sources, src('S5', 'Fictional Payment Pilot', 'Example Cycling Lab', '2026-10-20', 'primary')],
  claims: [
    before.claims[0], before.claims[1],
    { ...before.claims[2], evidence: [link('S5')] },
    before.claims[3],
    { id: 'C5', statement: 'Fictional kit sales were 900 units in 2025.', importance: 'medium', evidence: [link('S5')], numeric: num(900) }
  ]
};
