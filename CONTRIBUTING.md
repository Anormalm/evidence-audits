# Contributing

Useful contributions include small failing examples, independent reference
checks, clearer examples, and adapters for evaluation records.

Start with an issue describing the input, expected result, and observed result.
For a mathematical change, state the assumptions and include an independently
checkable case. Keep empirical measurements separate from synthetic fixtures.

Run `PYTHONPATH=src python -m unittest discover -s tests -v` before opening a
pull request. New functionality should include a meaningful regression test.
Preserve the default offline behavior. The optional OpenRouter playground needs
an explicit visitor action and key. Run `node --test tests/*.test.mjs`
when changing the client or evaluation workflow; their network calls are simulated. Tests must never
call paid providers. Keep keys out of storage, logs, downloaded results, and
model prompts.

Please do not upload API keys, private review correspondence, personally
identifying data, or third-party media without redistribution rights. Do not
include model/API account logs as examples. Describe AI assistance when it
materially affected a contribution and verify the submitted code yourself.

