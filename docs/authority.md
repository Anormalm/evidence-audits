# Paired authority-report evaluation

This module implements the core categorical estimand from *Same Claim, Opposite Effects: Forensic Authority Cues in Multimodal Image-Origin Judgments*: how much an authority-enhanced report changes error relative to a matched plain report making the same origin claim about the same image.

`examples/authority_pairs.csv` is a **fictional teaching example**, not model observations or a subset of either paper. The module analyzes supplied outcomes; it makes no inference-service requests.

For a compact view of actual findings, `data/authority/study2_baseline_transitions.csv` preserves nine frozen aggregate rows with provenance. Those aggregates cannot substitute for the image-level input required by this module.

## Input

Use one row per image, model, and wording comparison:

| Field | Meaning |
|---|---|
| `source_id` | Cluster sampled as one unit; the paper pairs a photograph and a generated image. |
| `image_id` | Stable globally unique image identifier. |
| `plain_error` | `0` for a correct plain-report decision; `1` for an incorrect decision. |
| `authority_error` | The corresponding error under the authority report. |
| `model` | Optional endpoint identifier. Different models are analyzed separately. |
| `wording` | Optional paired report variant. Different variants are analyzed separately. |
| `class` | Optional image class, such as `photograph` or `generated`. |

The two errors must describe the same image and fixed claim. Class labels are reported as counts; they do not create separate inferential groups. Omitted model, wording, or class values become `unspecified`. An explicitly specified model must be consistent throughout its rows.

Errors can be integer `0`/`1`, booleans, or CSV strings `"0"`/`"1"`. Missing, abstaining, or malformed outcomes are rejected. Supply an explicitly justified complete-case dataset, and assess missing-data sensitivity separately. The utility cannot discover entirely absent observations from an unknown roster. `expected_images_per_source=2` catches incomplete two-image clusters within each group.

```python
import csv
from evidence_audits.authority import analyze_pairs, compare_wordings

with open("examples/authority_pairs.csv", newline="") as handle:
    records = list(csv.DictReader(handle))

summary = analyze_pairs(
    records,
    bootstrap_samples=20_000,
    seed=42,
    expected_images_per_source=2,
)
contrast = compare_wordings(
    records, "original", "alternative",
    bootstrap_samples=20_000,
    seed=42,
    expected_images_per_source=2,
)
print(contrast["difference_pp"])  # 50.0 for this fictional example
```

## Estimand and uncertainty

For each source, average `authority_error - plain_error` over its images. Then average those source means equally. Multiply by 100 to express the authority increment in percentage points. A positive value means more errors with the authority report. Both source-weighted baseline error rates are reported too.

Each bootstrap draw samples source clusters with replacement, keeping all images and both conditions together. The interval uses linearly interpolated empirical percentiles. The function sorts cluster identifiers before sampling, so the result is invariant to input row order for a fixed seed. A one-cluster interval is necessarily degenerate and is flagged as `single_cluster`; it does not establish population certainty.

The default `alpha=0.05` gives a per-comparison 95% interval. Multiplicity adjustment is a design decision: for a predeclared Bonferroni family of `m` comparisons, pass `alpha=0.05/m`. The function does not choose a family after seeing results. Small datasets and extreme bootstrap quantiles warrant particular caution.

`image_weighted_counts` separately reports plain/authority errors, all four transition cells, denominators, and conditional correction/harm rates. Its percentages weight images equally. They equal the primary estimand when clusters have equal size; otherwise the distinction is intentional. Undefined conditional rates are JSON `null`, not zero.

`compare_wordings` computes the paired **difference in increments**, alternative minus reference, before resampling source clusters. A difference can range from −200 to +200 pp. It requires identical image rosters and consistent source/class assignments. If multiple models are present, select one explicitly. Other models and wordings are excluded; no unmatched observations are silently dropped. Comparing two separate interval overlaps is not a substitute for this direct paired test.

## Scope and provenance

These functions follow the estimands and source-cluster resampling convention of the study and its reviewer-driven paired reanalysis. They are portable analysis utilities, not a claim to reproduce every manuscript table. The paper's neutral controls, numeric-score policies, missing-data bounds, full experimental masks, C2PA verification, and original study-specific bootstrap streams remain in the separate frozen reproducibility records. The Python standard-library random stream used here is not asserted to match the study's NumPy random stream draw for draw.

The tool does not distinguish badge effects from narrative effects by itself. That requires a study crossing those components. A matched authority/plain contrast identifies the supplied report substitution; it does not identify an internal psychological mechanism or a universal model response.
