# Finding the unsupported claim before your reader does

*PhynixClub Explore. All organizations, sources and figures below are synthetic.*

A research note can look well cited and still leave its most important claim unproven. Our fictional example asks whether riders would subscribe to a bicycle repair kit.

The note says: **"Riders will pay a monthly fee."** It cites a rider survey. But the survey only gives context about interest; nobody declared that it supports willingness to pay.

```json
{ "id": "C3", "statement": "Riders will pay a monthly fee.", "importance": "mandatory",
  "evidence": [{ "sourceId": "S1", "relationship": "contextualizes" }] }
```

Run the earlier dataset:

```sh
node bin/research-evidence.mjs inspect examples/before.json
```

C3 is `UNSUPPORTED`. Because it is mandatory, the whole dataset is `INSUFFICIENT EVIDENCE`. A citation is not support.

## Two sources that are really one

Claim C1 cites a survey and a trade recap of that survey. The recap declares `dependsOn: ["S1"]`, so the two count as one independent group.

## A fix that reveals a new problem

The later dataset adds a fictional payment pilot, which supports C3. It also introduces a 2025 sales figure of 900 units, against an earlier 1200 for the same subject, metric, timeframe and unit.

```sh
node bin/research-evidence.mjs compare examples/before.json examples/after.json
```

C3 is newly supported, C2 and C5 are newly in conflict, and evidence completeness falls from 50% to 40%.

## A short checklist

1. Which claims must be true for the decision?
2. Does each have a source you declared as *supporting* it?
3. Do your sources share an origin?
4. Are they recent enough for the question?
5. Do any of your numbers disagree?

These checks cover structure only. Whether a source is right still takes reading and judgment.

## Release links

[Repository](https://github.com/mr-arbab/research-evidence-engine) · [Online tool](https://mr-arbab.github.io/research-evidence-engine/) · [Agent Skill](https://raw.githubusercontent.com/mr-arbab/research-evidence-engine/main/skills/research-evidence-engine/SKILL.md) · [PhynixClub Resource](https://joinphynixclub.com/explore/p/6cfc6802-1baf-4dd1-b2ae-4eb5342de769)
