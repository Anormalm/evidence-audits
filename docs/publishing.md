# Release and deployment

The intended destinations serve different users:

1. **GitHub:** the canonical Python tools, tests, documentation, provenance, and
   issue tracker.
2. **Hugging Face Dataset:** the whitelisted fictional cases and exact reference
   labels, with construction and intended-use documentation.
3. **Hugging Face Static Space:** a reference explorer that works without a key,
   plus optional visitor-triggered OpenRouter checks and fixed evaluation suites.
   Model requests go directly from the browser using the visitor's key. Report
   export and comparison happen locally; no site backend is involved.

## Prepare locally

```bash
PYTHONPATH=src python -m unittest discover -s tests -v
node --test tests/*.test.mjs
python scripts/build_huggingface.py
python scripts/check_release.py
```

The generated `dist/huggingface-dataset` and `dist/huggingface-space` directories
are standalone upload candidates. Neither command uploads data or creates a
remote repository. Keep the complete working research directory and historical
archives outside the public Git history.

The browser-client and evaluation tests use simulated requests, not paid model
calls. Before deploying UI changes, check the opening example, a partial audit
with a decision tie, the sample report, report downloads and comparison, and the
mobile layout. Check the batch request count and cancellation state without
using a live key. The [evaluation guide](evaluation.md) describes the expected
report contents and failure handling.

Downloaded evaluation reports belong to the visitor's local workflow. They may
contain that visitor's model outputs and optional instructions. Do not add them
to a public release merely because the source code and frozen fixtures are
public. The explicitly simulated sample is a separate teaching artifact.

The author approved the public GitHub repository
[`Anormalm/evidence-audits`](https://github.com/Anormalm/evidence-audits), the MIT
code license, and the scoped CC BY 4.0 data license on 4 December 2026.
A Hugging Face owner has not been selected; these packages are prepared for a
separate deployment.

For each release, record its commit and tag the tested version. Add paper URLs and final
bibliographic metadata when a public version is available. Do not invent a DOI
or acceptance status.

## Review-time links

Keep anonymous reviewer artifacts distinct from this author-branded repository.
AIGCTrustDetect adopts ARR's anonymity instructions for linked repositories;
TIME requires double-blind submissions. Current public instructions do not
establish a blanket embargo on public code, but they do require care with links
provided directly to reviewers.

## Platform references

- [GitHub repository licensing](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
- [GitHub citation files](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-citation-files)
- [Hugging Face dataset cards](https://huggingface.co/docs/hub/datasets-cards)
- [Hugging Face Static Spaces](https://huggingface.co/docs/hub/spaces-sdks-static)
- [Hugging Face Space requirements](https://huggingface.co/docs/hub/spaces-overview)
- [OpenRouter chat-completions requests](https://openrouter.ai/docs/api_reference/overview)
- [OpenRouter authentication and key limits](https://openrouter.ai/docs/api_reference/authentication)
- [ARR anonymous-review instructions](https://aclrollingreview.org/cfp#instructions-for-two-way-anonymized-review)
- [TIME submission instructions](https://time.griffith.edu.au/workshop/time2027/submission/)

Platform rules were checked on 4 December 2026. Hosting eligibility and service
terms may change; the core package remains usable locally.

