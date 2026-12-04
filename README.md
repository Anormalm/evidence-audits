<div align="center">

# Evidence Audits

### Same claim. Different authority. Same reports. Different origins.

Evaluation tools for researchers studying how AI systems use evidence.

[![Offline checks](https://github.com/Anormalm/evidence-audits/actions/workflows/tests.yml/badge.svg)](https://github.com/Anormalm/evidence-audits/actions/workflows/tests.yml)
[![Release](https://img.shields.io/badge/release-v0.1.0rc1-315b6a)](https://github.com/Anormalm/evidence-audits/releases/tag/v0.1.0rc1)
[![Python](https://img.shields.io/badge/python-3.10%2B-315b6a)](pyproject.toml)
[![Code license: MIT](https://img.shields.io/badge/code-MIT-69736b)](LICENSE)

**[Try the live demo →](https://anormalm.com/evidence-audits/)**
&nbsp; · &nbsp; [Evaluate a model](https://anormalm.com/evidence-audits/evaluate.html)
&nbsp; · &nbsp; [Quick start](#quick-start)
&nbsp; · &nbsp; [Download](https://github.com/Anormalm/evidence-audits/releases/tag/v0.1.0rc1)
&nbsp; · &nbsp; [Data](#research-data)
&nbsp; · &nbsp; [Contribute](#help-improve-the-tools)

</div>

**Does AI treat a repeated claim as stronger evidence?** Four websites can repeat
one original announcement. That creates four reports, but only one original
account to assess. A second question concerns authority cues: how does a report's
claimed authority change judgments when the image and origin claim stay fixed.

Evidence Audits gives researchers and evaluation engineers **paired-outcome
analysis and exact reference answers** for studying those effects. Use it to
measure what an authority-enhanced report changes, or to check a system's
probability bounds and decisions against a controlled source-dependence problem.

<a href="https://anormalm.com/evidence-audits/">
  <img src="assets/source-dependence.svg" width="1100" alt="Same four positive reports, different source histories: one copied original gives an 80% posterior; four independent originals give 99.61%, under the stated illustrative model with prior one half and source reliability four fifths.">
</a>

*A mathematical example under a declared copying model. The reports agree in
both cases; their source histories change how much that agreement warrants.*

## Who is this for?

- **MLLM evaluation and media-forensics researchers:** compare the same image
  and origin claim under plain and authority-enhanced reports; measure introduced
  and corrected errors across report wordings.
- **Evidence-aggregation and uncertainty researchers:** study known or unknown
  source dependence using exact answers, audit constraints, and decision regret.
- **Teams designing retrieval or fact-checking evaluations:** use the fictional
  cases as controlled tests of evidence aggregation, then assess whether the
  observation model fits the setting they want to study.

## What is the contribution?

The reusable contribution is a **paired audit plus an exact reference solver**.
The audit measures a report substitution while holding the image and claim
fixed. The solver supplies checkable answers when source relationships are
known, partly known, or unspecified, including whether a decision mismatch
actually incurs loss. Together they support evaluations that separate changes
in evidence presentation from the inference warranted by a declared source model.

| | Authority-cue audit | Source-dependence solver |
| :--- | :--- | :--- |
| **Ask** | Does an authority-enhanced report introduce or correct errors? | What probability is warranted when reports may share a source? |
| **Supply** | Matched plain/authority error labels for the same image and claim. | Binary readings, a prior, source reliability, and any verified source relationships. |
| **Get** | Paired error transitions, source-clustered intervals, and direct wording comparisons. | Exact bounds, attaining source partitions, optimal decisions, and regret diagnostics. |
| **Go deeper** | [Authority analysis guide](docs/authority.md) | [Source-dependence guide](docs/dependence.md) |

**Python 3.10+ · Standard-library runtime · Runs locally · No API key or GPU**

## Try it in your browser

**[Open the reference explorer](https://anormalm.com/evidence-audits/)** — no installation.

1. Start with the default case: four reports supporting the same event.
2. Click **Check the original sources** to see that all four repeat one original account.
3. Watch the warranted interval narrow. Open **Explore all 48 cases** to try other
   cases and audit levels.

The explorer displays precomputed exact references for 48 fictional cases.
Open **Try your own model** to compare an OpenRouter model's answer with the
reference. This optional playground uses your key for one explicitly requested
call, capped at 1,024 output tokens and billed to your account. Browsing the
reference cases remains API-free. To solve a case of your own, use Python below.

## Evaluate a model, then compare a change

**[Run an evaluation](https://anormalm.com/evidence-audits/evaluate.html)**
· [See a simulated report without a key](https://anormalm.com/evidence-audits/evaluate.html?sample=1)

1. Choose a fixed test set and an OpenRouter model. The quick check makes
   12 requests: four cases, each with three levels of source information.
2. Inspect the largest probability-range errors, costly decisions, and failed
   requests. Download a readable report and JSON for later comparison.
3. Change the model or add an instruction, run the same set, and load your
   previous JSON report. The comparison matches valid answers on identical
   problems and reports what improved or worsened.

The sampled and stress sets each make 72 requests and are kept separate.
Requests run sequentially, stop at the first failure or cancellation, and keep
partial results. Each request is capped at 1,024 output tokens and billed to the
visitor's OpenRouter account. Keys stay out of saved reports.

This is a diagnostic on controlled evidence problems, with one completion per
problem. The [evaluation guide](docs/evaluation.md) explains the metrics,
comparison rules, and what integrating a real retrieval system would require.

## Quick start

Clone and install with Python 3.10 or newer:

```bash
git clone https://github.com/Anormalm/evidence-audits.git
cd evidence-audits
python -m pip install .
```

Run either example:

```bash
# Compare paired outcomes under plain and authority-enhanced reports
evidence-audits authority examples/authority_pairs.csv --bootstrap-samples 2000

# Compute exact bounds and score a proposed answer
evidence-audits dependence examples/dependence_case.json
```

Both commands print JSON. Add `--output result.json` to save the result.
The CSV is a fictional teaching example; the JSON is a mathematical case with
declared assumptions. The [release](https://github.com/Anormalm/evidence-audits/releases/tag/v0.1.0rc1)
also includes an installable wheel and source ZIP.

## Same reports. One additional fact.

What happens when we learn that four positive reports all copied one source?

```python
from evidence_audits.dependence import solve_case

case = {
    "readings": [1, 1, 1, 1],
    "prior": "1/2",
    "reliability": "4/5",
}

unknown = solve_case(case)
shared = solve_case({
    **case,
    "same_source": [[0, 1], [0, 2], [0, 3]],
})

print(unknown["lower_exact"], unknown["upper_exact"])  # 4/5 256/257
print(shared["lower_exact"], shared["upper_exact"])    # 4/5 4/5
```

The reports stay fixed. Revealing their shared origin narrows the warranted
interval from **80%–99.61%** to **80%**. These are exact bounds over compatible
source partitions, conditional on the observation model.

For the authority tool, start with the [CSV schema and paired-analysis example](docs/authority.md#input).
It analyzes supplied outcomes, preserving source clusters and keeping model/wording
groups separate. Positive authority increments mean more errors; negative
increments mean fewer.

## Research data

| Resource | Contents | Start here |
| :--- | :--- | :--- |
| **Fictional cases** | 48 cases: 24 sampled four-report cases and 24 designed eight-report stress cases. | [Cases JSONL](data/dependence/cases.jsonl) |
| **Exact references** | 144 case-by-audit problems, with separate inputs and answers. | [References JSONL](data/dependence/references.jsonl) · [Provenance](data/dependence/provenance.json) |
| **Authority-study aggregates** | 9 frozen rows summarizing paired error transitions. | [CSV](data/authority/study2_baseline_transitions.csv) · [Data notes](data/authority/README.md) |
| **Hugging Face packages** | Standalone dataset and Static Space exports, ready for separate deployment. | [Download packages](https://github.com/Anormalm/evidence-audits/releases/tag/v0.1.0rc1) |

The four- and eight-report cohorts differ in construction as well as size.
The reference answers are mathematical labels, distinct from empirical model
predictions. Original image bytes and raw provider responses are outside this
compact release.

<details>
<summary><strong>Build and run the explorer locally</strong></summary>

```bash
python scripts/build_huggingface.py
python -m http.server 8765 --directory dist/huggingface-space
```

Open `http://localhost:8765`. The browser reads the generated local JSON file.
The build also creates `dist/huggingface-dataset`, with its dataset card and two
configurations. See the [deployment guide](docs/publishing.md).

</details>

## Checked, documented, and open to inspection

**32 Python tests**, checked in CI on **Python 3.10, 3.12, and 3.13**, plus
offline browser-client and evaluation-report tests. Coverage includes
analytic cases, source constraints, decision ties, paired transitions,
clustering, invalid inputs, and consistency with all 144 frozen references.

```bash
PYTHONPATH=src python -m unittest discover -s tests -v
node --test tests/*.test.mjs
python scripts/build_huggingface.py
python scripts/check_release.py
```

[View CI results](https://github.com/Anormalm/evidence-audits/actions/workflows/tests.yml)
· [Inspect the tests](tests/)
· [Read the research scope](docs/research_scope.md)

The authority tool consumes labeled decisions. The dependence solver supports
up to eight reports under an exact-copy model with a specified prior, shared
symmetric source reliability, and accurate audits. The methods guides spell out
the estimands, assumptions, and reproduction boundary.

## Help improve the tools

Try your own paired outcomes, check a reference case independently, or propose
an adapter for your evaluation records. A small example with expected and
observed results makes a useful starting point.

- **Found a problem?** [Open an issue](https://github.com/Anormalm/evidence-audits/issues/new).
- **Have a useful extension?** Read the [contribution guide](CONTRIBUTING.md).
- **Using the methods in research?** Cite the software and the relevant manuscript.

## Research behind the release

- **Authority cues:** *Same Claim, Opposite Effects: Forensic Authority Cues in
  Multimodal Image-Origin Judgments* — manuscript under review.
- **Source dependence:** *Inference with Unknown Source Dependence: From Posterior
  Probabilities to Warranted Bounds* — manuscript under review.

Author: **Lifan Hu**. Citation metadata is available in [CITATION.cff](CITATION.cff)
and GitHub's **Cite this repository** menu.

<details>
<summary><strong>Copy a software citation</strong></summary>

```bibtex
@software{hu2026evidenceaudits,
  author  = {Hu, Lifan},
  title   = {Evidence Audits: Authority Cues and Source Dependence},
  year    = {2026},
  version = {0.1.0rc1},
  url     = {https://github.com/Anormalm/evidence-audits}
}
```

</details>

OpenAI ChatGPT/Codex assisted the research engineering, analysis implementation,
and preparation of this software. The author is responsible for the released
methods and claims.

---

**Code and documentation:** [MIT](LICENSE) · **Included author-owned data:**
[scoped CC BY 4.0](DATA_LICENSE.md) · **Status:** research prerelease `0.1.0rc1`

The live demo is hosted on GitHub Pages. Hugging Face exports are available as
downloadable packages; hosted Hugging Face repositories are a separate deployment.
See [data and third-party asset terms](docs/data_sources.md) for the release boundaries.
