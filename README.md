---
title: Evidence Audits
emoji: 🔎
colorFrom: gray
colorTo: blue
sdk: static
app_file: index.html
pinned: false
license: mit
short_description: Test AI evidence reasoning and compare evaluation reports
---

# Evidence Audits: inspect evidence, evaluate a model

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

## Optional: evaluate a model

The playground lets a visitor supply an OpenRouter API key and explicitly run
one selected case or a fixed suite. A quick suite covers four sampled cases at
three source-information levels: 12 requests. The complete sampled and stress
cohorts each contain 24 cases at three levels: 72 requests per suite. The two
cohorts are evaluated separately.

Use the resulting report to inspect errors, save a baseline, and compare a
model or prompt revision on the same inputs. An optional instruction, up to
1,000 characters, is sent to the model and preserved in the report. Reports can
be downloaded as JSON, HTML, or Markdown. Importing a previous JSON report for
comparison happens locally in the browser.

The report measures probability-range error and avoidable worst-case decision
cost. It distinguishes costly mistakes from equally good choices at a loss
tie. Comparisons show changes on paired valid answers, together with the
excluded rows. The sample report is explicitly simulated and uses no API.

The browser sends model requests directly to the fixed OpenRouter endpoint.
The key is entered in a password field and kept in page memory; it is not saved
to browser storage, sent through a site backend, or included in reports.

Each run requires the visitor's action, with its request count visible before
starting. Requests execute one at a time and allow at most 1,024 output tokens
each. There are no automatic retries. A failure, timeout, or cancellation stops
the run and leaves a partial report showing completed, failed or cancelled,
and skipped rows. A provider may still charge for a request already received
when the visitor cancels.

Input and output usage are billed to the visitor's OpenRouter account at the
selected model's rate. The output cap is not a dollar limit; the visitor can
set a credit limit on the key in OpenRouter. The reference explorer and simulated
sample remain usable without a key.

Results describe the selected run, with one completion per case–audit row. They
are separate from the frozen study results and do not establish statistical
significance or a model's overall performance. The three versions of a case are
related measurements. Integration with a real retrieval assistant is a separate
task. The accompanying Python core continues to run offline.

Read the [evaluation guide](https://github.com/Anormalm/evidence-audits/blob/codex/open-source-release/docs/evaluation.md)
for a practical workflow and report interpretation.

## Attribution and data

Code is MIT-licensed. `cases.json` contains data under the scoped CC BY 4.0 terms
in `DATA_LICENSE.md`; the code license does not replace those data terms.

Built from [Evidence Audits](https://github.com/Anormalm/evidence-audits).
See `CITATION.cff` for software attribution and `provenance.json` for the dataset
source and checks.

