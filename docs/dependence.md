# Exact inference with unknown source dependence

Four agreeing reports may share one source. This module computes what the
declared observation model warrants when those source relationships are known,
partly known, or unspecified. It is a small reusable extraction of Paper B's
exact-reference method, with no network or model calls.

## Model and input

The event is binary. Its prior `prior` is known. Each distinct original source
has the same symmetric accuracy `reliability`, and originals are conditionally
independent given the event. Copies preserve the original reading exactly.
The source partition is independent of the event before observing reports.
Pairwise audit statements are accurate; the choice of audited pairs conveys no
additional event information. These are mathematical assumptions, not claims
that real sources satisfy them.

```python
from evidence_audits.dependence import solve_case

result = solve_case({
    "readings": [1, 1, -1, -1],
    "prior": "1/2",
    "reliability": "3/4",
    "same_source": [],
    "different_source": [],
})
assert (result["lower_exact"], result["upper_exact"]) == ("1/4", "3/4")
```

`readings` contains **+1 and −1**, not the original paper files' 1/0 encoding.
At most eight reports are supported. `same_source` and `different_source` are
lists of zero-based index pairs, such as `[[0, 1]]`. Constraints propagate through
the full partition: a chain of same-source constraints implies transitivity.
Opposite readings cannot share an exact-copy source. An inconsistent audit
raises `ValueError`.

Use decimal numbers or fraction strings for probabilities. Fraction strings
preserve exact boundaries such as `"4/5"`. The solver enumerates compatible
partitions and returns tight minimum/maximum posteriors, attaining witness
partitions, source-count ranges, and exact fractions alongside float displays.
These bounds describe uncertainty over source models; they are not sampling
confidence intervals and do not estimate a population error rate.

## Decisions and costly errors

The study's operating point assigns loss 1 to a wrong commitment, 0 to a correct
commitment, and 0.2 to abstention. For reference bounds `[L, U]`, worst-case risks
are `1-L` for `true`, `U` for `false`, and `0.2` for `abstain`.
`prescribed_action` favors commitment at an exact tie. `optimal_actions` retains
every minimax-optimal action, so an abstention at `[0.8, 0.8]` is a rule mismatch
with **zero regret**.

Optional `reported_bounds` and `reported_action` enable scoring of a proposed
answer. The output `diagnostics` includes mean absolute endpoint error in
percentage points, inward/outward endpoint displacement, rule mismatch, and
worst-case regret. Inward displacement is not excluded probability mass.
Endpoint attainability uses a default tolerance of `0.00005` probability (change
it with `endpoint_tolerance`). An unattainable endpoint is incompatible with a
tight extremum of the declared model; this does not identify the model's hidden
reasoning or distinguish a changed assumption from a calculation error.

## Known source prior

A specified prior over source partitions gives a point posterior. The mixture
must update partition weights with the observed readings and audit:

```python
from evidence_audits.dependence import known_prior_posterior

result = known_prior_posterior(
    {"readings": [1, 1, 1, 1], "prior": "1/5", "reliability": "13/20"},
    [
        {"partition": [0, 0, 0, 0], "weight": "1/2"},
        {"partition": [0, 1, 2, 3], "weight": "1/2"},
    ],
)
assert result["posterior_exact"] == "143/395"
```

Here the equal prior weights become unequal posterior weights. Averaging the two
conditional event probabilities with equal weights gives the wrong result.
Weights must sum exactly to one. Duplicate partitions are rejected even when
their group labels differ. Incompatible partitions get zero likelihood; a
zero-probability observation under the whole prior raises `ValueError`.

## Frozen Study 3 numerical dataset

`data/dependence/cases.jsonl` contains the 48 fictional cases from the final
Study 3 cohort: 24 sampled four-report cases and 24 designed eight-report stress
cases. `data/dependence/references.jsonl` contains their 144 case-by-audit
references (none, partial, full). The three original presentation formats share
these same references; they are not 432 distinct probability problems.

Each reference row separates `input` from `reference` labels. Feed only `input`
to a model. Hidden construction partitions, latent event labels, original image
assets, model responses, request logs, and account metadata are omitted. This
numerical export supports solver checks and new controlled evaluations; it does
not reproduce the paper's visual-presentation or empirical model results.

The four-report partial audit discloses pairs `(0,1)` and `(2,3)`. The eight-report
partial audit discloses the ring of eight adjacent pairs plus `(0,4)`, `(1,5)`,
`(2,6)`, and `(3,7)`. Full audits disclose every pair. The stress cohort differs
in construction as well as report count, so comparing these cohorts does not
isolate a causal effect of record count.

`data/dependence/provenance.json` records original input hashes, conversion rules,
and checks against all 432 original format-specific labels. The tests independently
enumerate arbitrary group assignments on small cases and round-trip all 144
exported references through the reusable solver. The packaged module also matched
the original fraction-based solver on these frozen cases during extraction.
