# Excellence Award: who wins it (season 2026-27)

> Every finished VIQRC + V5RC event up to 1 Jan 2027: 1,243 events, 869 Excellence awards with usable numbers (IQ 428, V5 441). Use these numbers, don't collect them again.

<!-- toc -->
**Contents** (3)
- Rules (library.globalrobotics.org, read 1 Jan 2027)
- Findings
- Data and scripts
<!-- /toc -->

---

## Rules (library.globalrobotics.org, read 1 Jan 2027)
- Top 40% in qualification, Robot Skills and coding skills = a gate. No rule says a higher rank wins among teams that passed.
- Judges choose from notebook, interview and the other criteria; rankings are evidence only ("No single number decides an award").
- One judged award per team per event, so an Excellence winner never also gets Design. That is a rule, not a finding (owner, 1 Jan 2027).

## Findings
| | IQ | V5 |
|---|---|---|
| Winner passed all three gates | 96% | 97% |
| Winner in the top 3 of all three | 54% | 49% |
| Winner first in none of the three | 41% | 39% |
| Winner also event champion | 37% | 33% |
| Only one team passed the gate: it won | 86% (31/36) | 91% (30/33) |
| Won Excellence earlier this season: winners / passed but lost | 13% / 8% | 20% / 9% |

Share of teams that won, among teams that passed the gate, by number of top-3 places (qualification, skills, coding):

| Top-3 places | IQ | V5 |
|---|---|---|
| 0 | 5% | 4% |
| 1 | 14% | 11% |
| 2 | 19% | 21% |
| 3 | 35% | 45% |

- Same event, both passed the gate: the Excellence winner had the better combined rank than the Design winner in 64% (IQ, 166 pairs) / 76% (V5, 182 pairs). Notebook quality is not in the data, so rank is a link, not a proven cause.
- Predicting on events the model had not seen: right team 37-40% (IQ) / 46-47% (V5); winner among the three picked 77-80% / 81-86%. Picking at random from teams that passed: 23% and 62-63%. So never show "this team will win".

## Data and scripts
- Raw results: `data/excellence/` (git-ignored, this Mac only, 8.6 MB). Finished events never change.
- `node scripts/excellence/collect.mjs` adds only new events (`--dry` = count). One request at a time: bursts get 429 and the quota is shared with the live site.
- `report.mjs` `top3.mjs` `design.mjs` `model.mjs` print the numbers above; `cases.mjs` holds the definitions.
