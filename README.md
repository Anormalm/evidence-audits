---
title: Evidence Audits
emoji: 🔎
colorFrom: gray
colorTo: blue
sdk: static
app_file: index.html
pinned: false
license: mit
short_description: Explore exact bounds when reports can share a source
---

# Evidence Audits reference explorer

A static explorer for 48 fictional evidence cases at three audit levels. The
displayed bounds and decisions are precomputed by the accompanying exact Python
solver. There is no model backend, API key, or paid inference.

This demo makes the source-dependence model inspectable; it does not classify
real-world events. The 24 four-report sampled cases and 24 eight-report designed
stress cases have different construction. They are not a clean report-count
ablation. Source constraints use exact copying and accurate audits.

Code is MIT-licensed. `cases.json` contains data under the scoped CC BY 4.0 terms
in `DATA_LICENSE.md`; the code license does not replace those data terms.

Built from [Evidence Audits](https://github.com/Anormalm/evidence-audits).
See `CITATION.cff` for software attribution and `provenance.json` for the dataset
source and checks.

