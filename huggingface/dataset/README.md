---
pretty_name: Evidence Audits — Exact Source Dependence
language:
  - en
license: cc-by-4.0
size_categories:
  - n<1K
tags:
  - synthetic
  - evidence-aggregation
  - uncertainty
  - source-dependence
configs:
  - config_name: cases
    data_files:
      - split: test
        path: cases.jsonl
  - config_name: references
    data_files:
      - split: test
        path: references.jsonl
---

# Exact source-dependence cases

This controlled evaluation resource contains **48 fictional checkpoint cases**
and **144 case–audit reference problems** from *Inference with Unknown Source
Dependence: From Posterior Probabilities to Warranted Bounds* (manuscript under
review). Each case has no, partial, or full disclosed source-lineage information.

## Contents and construction

- `cases`: 24 sampled four-report cases (`fresh4`) and 24 designed eight-report
  stress cases (`stress8`). Each row contains a case identifier, cohort,
  construction description, and visible numeric input.
- `references`: one row per case and audit level, containing separate `input`
  and `reference` objects. The input contains readings, a binary-event prior,
  shared source reliability, and disclosed same-source/different-source pairs.
  The reference contains exact posterior bounds and decision information.

Probabilities represented as fraction strings preserve their declared rational
values. Constraint pairs use zero-based report indices. Readings are +1 or -1.
Each original case appeared in multiple presentation formats; these are
deduplicated here to mathematical case–audit problems. Three audit levels are
related versions of the same case, not independent observations.

## Intended use

Use the inputs to test reasoning about dependent evidence, verify a solver, or
teach partial identification and abstention. Keep the `reference` object out
of a model's prompt when using the data for evaluation. The label-bearing
configuration is explicitly named `references` to make this separation visible.

The repository contains exact reference labels, not predictions from a new model
evaluation. There is no train split. This small, frozen evaluation set is
unsuitable for a claim of unseen performance after tuning on its answers.

## Assumptions and limitations

Records are fictional, copying is exact, source reliability is common and
symmetric, and audits are accurate. The cohorts differ in construction as well
as report count. The data do not estimate the prevalence of real misinformation
or the reliability of real news sources. Numeric inputs omit the original image
renderings and thus do not reproduce a multimodal presentation experiment.

## Provenance, rights, and citation

See `provenance.json` for source hashes and export checks. No original image
datasets, raw provider responses, hidden world labels, or personal records are
included. Lifan Hu created the underlying research resource with disclosed
ChatGPT/Codex assistance. Author-owned data selection and documentation are
licensed under CC BY 4.0; mathematical facts are not claimed as exclusive property.

Credit Lifan Hu, *Evidence Audits*, and the companion manuscript. Software
citation metadata is provided in `CITATION.cff`. The software is available at
[Anormalm/evidence-audits](https://github.com/Anormalm/evidence-audits).
Permanent paper identifiers will be added when a public version is available.

