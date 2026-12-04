# Evaluate a model, save a report, compare a revision

Use this workflow when you want to check whether a model handles shared evidence
sources under a defined set of assumptions. It is aimed at researchers and
evaluation engineers who need concrete failure cases and a consistent way to
compare a model or prompt change.

For example, an AI research assistant may encounter several websites repeating
one announcement. The controlled cases let you ask the underlying reasoning
question: does the model give an answer warranted by the stated source
relationships? Connecting these tests to an assistant's actual retrieval and
answering pipeline is a separate integration task.

## A practical workflow

1. **Choose a fixed suite.** Start with the quick check to inspect the workflow.
   Use a larger suite when you need to cover the full sampled or stress cohort.
2. **Choose the model and instruction.** Enter an OpenRouter model ID and your
   key. An optional instruction, up to 1,000 characters, lets you test a prompt
   revision while preserving the same case inputs and answer format.
3. **Run the evaluation.** The browser sends the cases one at a time. It records
   each returned answer and compares it with that case's exact reference.
4. **Inspect the failures.** Look at probability-range discrepancies, decisions
   with avoidable worst-case cost, and requests that produced no scorable answer.
5. **Download the report.** Keep JSON for later comparison, HTML for a readable
   standalone report, or Markdown for notes and review.
6. **Change one thing and compare.** Run the same suite after changing the model
   or instruction. Load the earlier JSON report locally to see paired changes on
   the rows where both runs produced valid answers.

The sample report is an explicitly simulated illustration of the output. It
uses no key or API calls and contains no measurements of a real model.

## Fixed suites and request counts

| Suite | Cases | Audit versions | Maximum requests |
| :--- | :--- | :--- | ---: |
| Quick check | R001, R002, R013, R024 from the sampled four-report cohort | None, partial, full for each case | 12 |
| Sampled cohort | All 24 sampled four-report cases | None, partial, full for each case | 72 |
| Stress cohort | All 24 designed eight-report cases | None, partial, full for each case | 72 |

Each row receives one completion, with an output limit of 1,024 tokens. The
suite order and case roster are fixed. The three audit versions of a case share
the same underlying observations, so they are related measurements. The sampled
and stress cohorts also differ in construction; their contrast does not isolate
the effect of report count.

## Read the results

**Probability-range error** measures how far the model's lower and upper bounds
are from the reference. It is the mean absolute difference of the two endpoints,
expressed in percentage points. A reference interval is a range over possible
source groupings under the declared model, rather than a sampling confidence
interval.

**Decision regret** measures the avoidable worst-case cost of the model's chosen
action. A wrong commitment costs 1 and holding off costs 0.2. If two actions
have the same minimum worst-case cost, choosing either has zero regret. This
keeps an equally good choice from being counted as a costly mistake just because
it differs from the study's fixed tie-breaking rule.

Summaries report valid-answer counts alongside the planned and attempted
counts. Failed, cancelled, and skipped rows are visible and receive no numerical
score. They are not silently treated as correct answers or as zero error.
Results are shown overall and by audit level within the selected cohort.

The figures describe this run. A single completion per row and a small fixed
suite do not establish statistical significance, a population error rate, or a
general ranking of models. Reusing visible reference answers for prompt tuning
also changes how an evaluation should be interpreted.

## Compare two reports

A comparison requires matching report schemas, dataset identity, suite roster,
case inputs, and reference answers. Model choices and the optional instruction
may differ. The comparison uses only rows with valid answers in both reports
and shows the excluded rows and valid-pair denominator.

Changes are **new run minus previous run**. Negative changes in range error or
decision regret mean a lower measured error or cost on those paired rows.
Inspect individual cases as well as averages: an average can hide a few large
failures, and incomplete runs can leave an unrepresentative paired subset.

The JSON report retains the requested and returned model identifiers, prompt
configuration, dataset identity, case roster, timestamps, answers, reference
values, metrics, and available usage information. Keeping these settings makes
the protocol repeatable; model responses may still vary between runs.

## Requests, keys, and partial runs

Only an explicit click starts paid requests. The browser calls the fixed
OpenRouter endpoint directly with the visitor's key. The page keeps the key in
memory, clears it when requested or when leaving the page, and excludes it from
storage, prompts, logs, and exported reports. Optional instruction text is sent
to the model and included in the report.

The selected suite's request count is displayed before running. Usage is billed
to the visitor's OpenRouter account at the chosen model's rate. The token cap is
not a dollar spending limit; a key-level credit limit can be set in OpenRouter.
Reported usage or cost may be unavailable for a failed or interrupted request.

There are no automatic retries. Evaluation stops at the first failed request,
a cancellation, or a request timeout. Completed results remain available in a
partial report, with the unsuccessful attempt and unattempted rows identified.
Cancelling stops the browser from scheduling more requests; a provider may
still complete and charge for a request it already received.

Report import is local to the browser. Loading a report for comparison neither
uploads it to the site nor calls a model.

## Scope and reproduction

These evaluations use the frozen fictional cases and exact references from the
repository. They do not discover source relationships on the web, estimate the
reliability of news organizations, or classify actual events. Each live run is
a new exploratory evaluation, separate from the frozen manuscript results.

See the [source-dependence guide](dependence.md) for the observation model and
reference method, and the [research scope](research_scope.md) for the connection
to the two manuscripts. The local Python analysis tools remain offline.
