# What this release establishes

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

Both manuscripts are under review as of December 2026. This release candidate
contains reusable methods and documented fixtures. It does not add model
measurements or change the submitted results.

## Scope of the tools

The authority tool analyzes already-labeled paired outputs; it does not judge
whether a photograph is genuine. The dependence solver assumes exact copying,
a shared symmetric source reliability, and a specified binary event prior.
Its probability bounds are conditional on those assumptions. They are not
validated confidence intervals for arbitrary web evidence.

The interactive demo displays precomputed references for discrete fictional
cases. Solving a different case is supported through the local Python API.
The demo makes no model calls.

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

