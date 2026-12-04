# Frozen aggregate results for Paper A

`study2_baseline_transitions.csv` contains the nine aggregate rows used in the original-wording baseline/transition analysis: three endpoints, each with overall, photograph (`real`), and generated-image rows. It is a byte-identical copy of the frozen analysis output, identified by SHA-256 in `provenance.json`.

These are **actual frozen study aggregates**. They are distinct from the fictional teaching input in `examples/authority_pairs.csv`. They contain no image bytes, raw response text, provider request/account identifiers, or reviewer correspondence.

The principal all-class increments are +37.50 pp for Gemini, −22.92 pp for Sol, and +3.18 pp for Claude. These are errors under the authority report minus errors under the matched plain report, not errors relative to a neutral context. Claude has 110 complete source pairs; Gemini and Sol have 120. Class rows are descriptive.

This table lets readers inspect the headline counts and both transition directions. It is **not an input to `analyze_pairs`**: that function requires image-level matched observations and source identifiers. Do not reconstruct or bootstrap imaginary observations from these aggregates. The complete frozen reproducibility records are needed for the original confidence intervals and missing-data analyses.

Reuse terms for the released artifacts are specified by the repository's license files. No third-party image licenses are overridden by this aggregate table.
