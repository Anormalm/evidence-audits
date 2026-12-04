# What this release establishes

How should an AI system use supporting evidence when a report sounds
authoritative, or several reports repeat the same original source? Evidence
Audits gives researchers controlled comparisons and exact reference answers
for studying those questions.

Evidence Audits extracts reusable evaluation components from two research
projects:

1. **Same Claim, Opposite Effects: Forensic Authority Cues in Multimodal
   Image-Origin Judgments.** Matched plain and authority-enhanced reports hold
   the image and asserted origin fixed. The primary analysis asks how many
   errors the added authority introduces or corrects, with source-pair
   clustering and comparisons across authored wordings.
2. **Inference with Unknown Source Dependence: From Posterior Probabilities
   to Warranted Bounds.** Exact-copy synthetic records permit an exact Bayesian
   posterior when a source prior is supplied, or tight bounds over compatible
   partitions when it is not. Decision regret separates costly choices from
   equally good actions at a loss tie.

Both manuscripts are under review as of December 2026. This release contains
reusable methods and documented fixtures. The submitted results remain frozen;
optional visitor-triggered model runs are separate exploratory interactions.

## Scope of the tools

The authority tool analyzes already-labeled paired outputs; it does not judge
whether a photograph is genuine. The dependence solver assumes exact copying,
a shared symmetric source reliability, and a specified binary event prior.
Its probability bounds are conditional on those assumptions. They are not
validated confidence intervals for arbitrary web evidence.

## The interactive example

The opening example asks whether a bridge is closed. Several fictional websites
give the same answer, and a source check reveals whether they copied one
announcement. This story makes source dependence concrete: the visible reports
stay the same while our knowledge of their origins changes.

The explorer displays precomputed references for 48 fictional cases at three
audit levels. Browsing these references and revealing source relationships
does not use an API key or call a model. Solving a new mathematical case is
supported through the local Python API. The Python core remains offline.

The bridge wording is an illustration of the declared binary-event model.
The page supplies a reference for testing AI reasoning; the reference display
itself is not an observation of how an AI system behaves.

## Optional model checks and evaluation reports

A visitor may enter their own OpenRouter API key and explicitly ask a selected
model to answer one fictional case or a fixed evaluation suite. The browser
sends case inputs directly to the fixed OpenRouter endpoint. The password-field
key remains in page memory and is not saved to browser storage or forwarded
through a site backend.

The visitor starts a run with its request count visible. Suite requests execute
sequentially, with one completion per case–audit row, a 1,024-output-token cap,
and no retries. A failure or cancellation stops the run and preserves a partial
report. Usage is charged to the visitor's OpenRouter account under the selected
model's pricing.

The practical output is a report of where a model's probability bounds or
decisions differ from the exact references. A researcher can save a baseline,
change the model or optional instruction, and compare the same case roster.
Comparisons retain only paired valid answers and expose their denominator and
exclusions. The JSON, HTML, and Markdown exports carry the configuration and
case-level evidence needed to inspect those results.

These are descriptive diagnostics from a fixed suite, not a claim of general
model performance or statistical significance. The sampled and designed cohorts
are kept separate; three audit versions of one case are related measurements.
Live answers are separate from the frozen manuscript results, and the sample
report is explicitly simulated. See the [evaluation guide](evaluation.md) for
the workflow, metrics, and interpretation.

A retrieval or fact-checking team can adapt the controlled problems to its own
evaluation process. Testing an actual deployed assistant still requires an
adapter for that system's retrieval and answering workflow; the website's
model checks do not perform that integration.

## Reproduction boundary

This compact repository is a reusable software release. The frozen manuscript
reproduction archives retain original prompts, response records, analysis
scripts, and version-specific outputs. They have separate release and asset
terms; copying this repository is not a substitute for reproducing every
reported paper table from those archives.

The repository records provenance for any exported study cases and tests
their references against the reusable solver. Newly authored toy examples are
labeled as such. The software and fixture tests do not constitute new
empirical evidence about model performance.

## Review artifacts and public code

An author-branded public software repository and a double-anonymous review
artifact serve different purposes. Reviewer-facing links must follow each
venue's anonymity requirements. Do not replace a review artifact with an
identifying link without checking those requirements.

