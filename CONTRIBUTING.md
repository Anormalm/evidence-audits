# Contributing

Useful contributions include small failing examples, independent reference
checks, clearer examples, and adapters for evaluation records.

Start with an issue describing the input, expected result, and observed result.
For a mathematical change, state the assumptions and include an independently
checkable case. Keep empirical measurements separate from synthetic fixtures.

Run `PYTHONPATH=src python -m unittest discover -s tests -v` before opening a
pull request. New functionality should include a meaningful regression test.
Preserve the default offline behavior. Any future model client must be optional
and require explicit user configuration; tests must never call paid providers.

Please do not upload API keys, private review correspondence, personally
identifying data, or third-party media without redistribution rights. Do not
include model/API account logs as examples. Describe AI assistance when it
materially affected a contribution and verify the submitted code yourself.

