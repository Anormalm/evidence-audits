"""Analytic and exhaustive checks for the exact source-dependence reference."""

from fractions import Fraction as F
from itertools import combinations, product
import json
from pathlib import Path
import unittest

from evidence_audits.dependence import known_prior_posterior, solve_case


def brute_envelope(readings, prior, reliability, same=(), different=()):
    """Small independent test oracle: enumerate arbitrary group assignments.

    Unlike the implementation's restricted-growth recursion, this visits n**n
    assignments and deduplicates their sets of member sets. Use only small n.
    """
    n = len(readings)
    seen = set()
    values = []
    for groups in product(range(n), repeat=n):
        blocks = frozenset(frozenset(i for i in range(n) if groups[i] == g) for g in set(groups))
        if blocks in seen:
            continue
        seen.add(blocks)
        if any(groups[i] != groups[j] for i, j in same) or any(groups[i] == groups[j] for i, j in different):
            continue
        if any(len({readings[i] for i in block}) != 1 for block in blocks):
            continue
        source_readings = [readings[min(block)] for block in blocks]
        l1 = F(1)
        l0 = F(1)
        for reading in source_readings:
            l1 *= reliability if reading == 1 else 1 - reliability
            l0 *= 1 - reliability if reading == 1 else reliability
        values.append(prior * l1 / (prior * l1 + (1 - prior) * l0))
    return min(values), max(values), len(values)


class DependenceTests(unittest.TestCase):
    def test_single_observation(self):
        result = solve_case({"readings": [1]})
        self.assertEqual((result["lower_exact"], result["upper_exact"]), ("3/4", "3/4"))
        self.assertEqual(result["compatible_partition_count"], 1)

    def test_fully_independent_and_fully_copied_agreement(self):
        independent = solve_case({"readings": [1] * 4, "different_source": list(combinations(range(4), 2))})
        copied = solve_case({"readings": [1] * 4, "same_source": [[0, 1], [1, 2], [2, 3]]})
        self.assertEqual(independent["lower_exact"], "81/82")
        self.assertEqual(independent["lower_exact"], independent["upper_exact"])
        self.assertEqual(copied["lower_exact"], "3/4")
        self.assertEqual(copied["lower_exact"], copied["upper_exact"])

    def test_unknown_source_prior_is_envelope_not_uniform_average(self):
        result = solve_case({"readings": [1, 1, -1, -1]})
        self.assertEqual((result["lower_exact"], result["upper_exact"]), ("1/4", "3/4"))
        self.assertEqual(result["compatible_partition_count"], 4)

    def test_mixed_readings_cannot_share_exact_copy_source(self):
        with self.assertRaisesRegex(ValueError, "No source partition"):
            solve_case({"readings": [1, -1], "same_source": [[0, 1]]})

    def test_transitive_audit_contradiction(self):
        with self.assertRaisesRegex(ValueError, "No source partition"):
            solve_case({"readings": [1, 1, 1], "same_source": [[0, 1], [1, 2]], "different_source": [[0, 2]]})

    def test_direct_audit_contradiction(self):
        with self.assertRaisesRegex(ValueError, "both same and different"):
            solve_case({"readings": [1, 1], "same_source": [[0, 1]], "different_source": [[1, 0]]})

    def test_loss_tie_rule_mismatch_has_zero_regret(self):
        for sign, prescribed in ((1, "true"), (-1, "false")):
            result = solve_case({"readings": [sign], "reliability": "4/5", "reported_action": "abstain"})
            self.assertEqual(result["prescribed_action"], prescribed)
            self.assertEqual(set(result["optimal_actions"]), {prescribed, "abstain"})
            self.assertTrue(result["diagnostics"]["prescribed_rule_mismatch"])
            self.assertTrue(result["diagnostics"]["reported_action_is_optimal"])
            self.assertEqual(result["diagnostics"]["regret_exact"], "0")

    def test_paper_eight_report_worked_case(self):
        result = solve_case({"readings": [1] * 4 + [-1] * 4, "prior": "1/5", "reliability": "13/20",
                             "reported_bounds": ["0.007672", "0.12069"], "reported_action": "false"})
        self.assertEqual((result["lower_exact"], result["upper_exact"]), ("343/9131", "2197/3569"))
        self.assertEqual(result["compatible_partition_count"], 225)
        self.assertAlmostEqual(result["diagnostics"]["regret"], 0.4155785934435416)
        self.assertFalse(result["diagnostics"]["lower_attainable_within_tolerance"])
        self.assertFalse(result["diagnostics"]["upper_attainable_within_tolerance"])

    def test_exact_predictions_have_zero_endpoint_error(self):
        result = solve_case({"readings": [1, 1, -1, -1], "reported_bounds": ["1/4", "3/4"], "reported_action": "abstain"})
        self.assertEqual(result["diagnostics"]["endpoint_mae_pp"], 0)
        self.assertEqual(result["diagnostics"]["inward_displacement_pp"], 0)
        self.assertEqual(result["diagnostics"]["outward_displacement_pp"], 0)

    def test_known_prior_likelihood_weighting(self):
        result = known_prior_posterior({"readings": [1] * 4, "prior": "1/5", "reliability": "13/20"}, [
            {"partition": [0, 0, 0, 0], "weight": "1/2"},
            {"partition": [0, 1, 2, 3], "weight": "1/2"},
        ])
        self.assertEqual(result["posterior_exact"], "143/395")
        self.assertEqual(result["components"][0]["posterior_weight_exact"], "65600/73233")
        unweighted = sum(F(c["conditional_posterior_exact"]) for c in result["components"]) / 2
        self.assertNotEqual(F(result["posterior_exact"]), unweighted)

    def test_known_prior_disagreement_eliminates_shared_source(self):
        result = known_prior_posterior({"readings": [1, -1]}, [
            {"partition": [0, 0], "weight": "1/2"}, {"partition": [0, 1], "weight": "1/2"},
        ])
        self.assertEqual(result["posterior_exact"], "1/2")
        self.assertEqual(result["incompatible_prior_mass"], 0.5)
        self.assertEqual(result["components"][0]["posterior_weight_exact"], "1")

    def test_known_prior_zero_probability_and_invalid_weights(self):
        with self.assertRaisesRegex(ValueError, "zero probability"):
            known_prior_posterior({"readings": [1, -1]}, [{"partition": [0, 0], "weight": 1}])
        with self.assertRaisesRegex(ValueError, "sum exactly"):
            known_prior_posterior({"readings": [1]}, [{"partition": [0], "weight": "1/2"}])
        with self.assertRaisesRegex(ValueError, "more than once"):
            known_prior_posterior({"readings": [1, 1]}, [{"partition": [0, 0], "weight": "1/2"}, {"partition": [5, 5], "weight": "1/2"}])

    def test_audit_narrows_the_reference(self):
        broad = solve_case({"readings": [1, 1, -1, -1]})
        narrow = solve_case({"readings": [1, 1, -1, -1], "same_source": [[0, 1]]})
        self.assertLessEqual(F(broad["lower_exact"]), F(narrow["lower_exact"]))
        self.assertGreaterEqual(F(broad["upper_exact"]), F(narrow["upper_exact"]))

    def test_exhaustive_small_against_independent_assignment_enumerator(self):
        for n in range(1, 5):
            for readings in product((-1, 1), repeat=n):
                for prior in (F(1, 5), F(1, 2), F(4, 5)):
                    for reliability in (F(13, 20), F(3, 4)):
                        expected = brute_envelope(readings, prior, reliability)
                        result = solve_case({"readings": readings, "prior": prior, "reliability": reliability})
                        actual = (F(result["lower_exact"]), F(result["upper_exact"]), result["compatible_partition_count"])
                        self.assertEqual(actual, expected)

    def test_rejects_malformed_cases(self):
        cases = [None, {}, {"readings": []}, {"readings": [1] * 9}, {"readings": [True]},
                 {"readings": [0]}, {"readings": [1], "prior": 0}, {"readings": [1], "prior": float("nan")},
                 {"readings": [1], "reliability": "1/2"}, {"readings": [1], "same_source": [[0, 0]]},
                 {"readings": [1], "reported_bounds": [0.8, 0.2]}, {"readings": [1], "reported_action": "TRUE"}]
        for case in cases:
            with self.subTest(case=case), self.assertRaises(ValueError):
                solve_case(case)

    def test_exported_paper_references_round_trip(self):
        path = Path(__file__).resolve().parents[1] / "data/dependence/references.jsonl"
        rows = [json.loads(line) for line in path.read_text().splitlines()]
        self.assertEqual(len(rows), 144)
        self.assertEqual(len({row["case_id"] for row in rows}), 48)
        for row in rows:
            actual = solve_case(row["input"])
            for key in ("lower_exact", "upper_exact", "prescribed_action", "optimal_actions", "compatible_partition_count"):
                self.assertEqual(actual[key], row["reference"][key], (row["reference_id"], key))
            self.assertNotIn("latent_y", row["input"])
            self.assertNotIn("source_partition", row["input"])


if __name__ == "__main__":
    unittest.main()
