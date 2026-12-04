# Evidence Audits

[![Offline checks](https://github.com/Anormalm/evidence-audits/actions/workflows/tests.yml/badge.svg)](https://github.com/Anormalm/evidence-audits/actions/workflows/tests.yml)

**Four agreeing reports can contain only one source's worth of evidence.**
This project makes that distinction inspectable, alongside a paired test of
how authority cues change model errors.

**[Try the live reference explorer](https://anormalm.github.io/evidence-audits/)**
· [Quick start](#quick-start) · [Dataset](data/dependence/) · [Contribute](CONTRIBUTING.md)

![The same four agreeing reports can arise from one copied source or four independent originals. Under the stated illustrative model, these give 80% and 99.61% posteriors.](assets/source-dependence.svg)

Two small, offline tools for studying how a system uses evidence:

- **Authority cues:** compare errors under a plain claim and an authority-enhanced
  version of the same claim. Measure introduced errors, corrected errors, and
  the paired increment, with uncertainty clustered by source.
- **Source dependence:** compute exact probability bounds when agreeing reports
  may copy the same source. Check whether a decision is optimal under those
  bounds and distinguish costly errors from harmless loss ties.

The Python core uses only the standard library. It does not require a model,
GPU, API key, or paid service.

## Quick start

With Python 3.10 or newer, install from source:

```bash
git clone https://github.com/Anormalm/evidence-audits.git
cd evidence-audits
python -m pip install .
evidence-audits authority examples/authority_pairs.csv --bootstrap-samples 2000
evidence-audits dependence examples/dependence_case.json
```

You can also run without installing:

```bash
PYTHONPATH=src python -m evidence_audits dependence examples/dependence_case.json
```

The authority CSV is explicitly fictional. The dependence example is a
declared mathematical case, not an assessment of a real event. Both commands
print JSON; add `--output result.json` to save it.

## Use the methods on your own data

```python
from evidence_audits.authority import analyze_pairs
from evidence_audits.dependence import solve_case

paired = analyze_pairs([
    {"source_id": "s1", "image_id": "i1", "plain_error": 0, "authority_error": 1},
    {"source_id": "s2", "image_id": "i2", "plain_error": 1, "authority_error": 0},
], bootstrap_samples=2000, seed=7)

bound = solve_case({
    "readings": [1, 1, 1, 1],
    "prior": "1/2",
    "reliability": "4/5",
    "same_source": [],
    "different_source": [],
})
print(bound["lower"], bound["upper"])
```

For the second example, four agreeing reports can represent one source or four
independent sources. The warranted probability ranges from 0.8 to 256/257.
Adding verified source relationships restricts the possible partitions.

Read the [authority analysis guide](docs/authority.md) for input schemas,
source weighting, direct wording contrasts, and confidence intervals. The
[dependence guide](docs/dependence.md) explains the exact-copy model, known-prior
mixtures, audited constraints, and decision loss.

## Reusable research data

`data/dependence/` contains the final source-dependence study's **48 fictional
cases** and **144 case-by-audit reference problems**, exported as JSONL with
input/answer separation and source provenance. There are 24 sampled four-report
cases and 24 designed eight-report stress cases. Their construction differs;
comparing the cohorts does not isolate report count.

The export contains mathematical reference answers, not new model predictions.
`data/authority/` holds a small aggregate evidence table with provenance. Original
image bytes and raw provider responses are outside this compact release.

## Interactive reference explorer

Build the standalone Hugging Face packages:

```bash
python scripts/build_huggingface.py
python -m http.server 8765 --directory dist/huggingface-space
```

Open `http://localhost:8765`. Choose a fictional case and an audit level to see
the disclosed source relationships, warranted interval, and optimal action.
The browser reads a fixed local JSON file. It never sends evidence to a model.

The build also creates `dist/huggingface-dataset`, including a dataset card and
two dataset configurations. See [release instructions](docs/publishing.md).

## Reproduce and contribute

```bash
PYTHONPATH=src python -m unittest discover -s tests -v
python scripts/check_release.py
```

The tests cover analytic cases, source constraints, decision ties, paired
transitions, clustering, invalid inputs, and frozen reference consistency.
The [CI workflow](https://github.com/Anormalm/evidence-audits/actions/workflows/tests.yml)
checks Python 3.10, 3.12, and 3.13, including the standalone dataset/demo exports.

This repository extracts reusable methods from the papers. Full historical
table reproduction is a separate artifact; the [research scope](docs/research_scope.md)
explains that boundary. See [CONTRIBUTING.md](CONTRIBUTING.md) for useful extensions.

## Companion manuscripts

- *Same Claim, Opposite Effects: Forensic Authority Cues in Multimodal
  Image-Origin Judgments* — manuscript under review.
- *Inference with Unknown Source Dependence: From Posterior Probabilities to
  Warranted Bounds* — manuscript under review.

Use [CITATION.cff](CITATION.cff) to cite the software. OpenAI ChatGPT/Codex
assisted the research engineering, analysis implementation, and preparation of
this software. The author is responsible for the released methods and claims.

## License and release status

Code and documentation: [MIT](LICENSE). Author-owned fictional examples and
dataset selection/documentation: [CC BY 4.0](DATA_LICENSE.md). Third-party media
retain their original terms; they are not bundled here.

Version `0.1.0rc1` is a prerelease. The canonical source is
[Anormalm/evidence-audits](https://github.com/Anormalm/evidence-audits).
The Hugging Face dataset and demo are prepared as standalone export packages;
they have not yet been deployed to a Hugging Face account. See
[third-party boundaries](docs/data_sources.md) before extending the release with
image assets.

