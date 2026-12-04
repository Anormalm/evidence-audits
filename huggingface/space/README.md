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

Does AI mistake repetition for stronger evidence? Imagine four websites saying
that a bridge is closed. Four independent accounts and four copies of one
announcement can look alike, but they warrant different conclusions.

This static research demo lets you reveal the reports' source relationships
and see how the reference probability changes. The bridge story is a fictional
illustration of the binary-event model, not a report about an actual bridge.

## Explore the reference answers

The explorer contains 48 fictional cases at three audit levels. Its probability
bounds and decisions are precomputed by the accompanying exact Python solver.
Browsing cases and revealing source relationships uses these local reference
records, with no API key, model request, or inference charge.

The model assumes exact copying, accurate source audits, a specified event
prior, and a shared symmetric source reliability. Its answers show what follows
from those assumptions. The 24 sampled four-report cases and 24 designed
eight-report stress cases differ in construction as well as report count.

## Optional: try a model on one case

The playground lets a visitor supply an OpenRouter API key and explicitly run
one selected fictional case. The browser sends the request directly to the
fixed OpenRouter endpoint. The key is entered in a password field and kept in
page memory; it is not saved to browser storage or sent through a site backend.

Each run requires the visitor's action. There are no automatic runs or retries.
The request allows at most 1,024 output tokens; input and output usage are billed
to the visitor's OpenRouter account according to the selected model's pricing.
The default reference explorer remains usable without this optional feature.

The returned answer is a new, single-case interaction that can be compared with
the exact reference. It is separate from the frozen study results and does not
establish a model's overall performance. The accompanying Python core continues
to run offline.

## Attribution and data

Code is MIT-licensed. `cases.json` contains data under the scoped CC BY 4.0 terms
in `DATA_LICENSE.md`; the code license does not replace those data terms.

Built from [Evidence Audits](https://github.com/Anormalm/evidence-audits).
See `CITATION.cff` for software attribution and `provenance.json` for the dataset
source and checks.

