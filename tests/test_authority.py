"""Hand-computable checks for estimands, pairing, and cluster resampling."""

import csv
from pathlib import Path
import random
import unittest

from evidence_audits.authority import analyze_pairs, compare_wordings


def row(source, image, plain, authority, **metadata):
    return dict(source_id=source, image_id=image, plain_error=plain,
                authority_error=authority, **metadata)


class AuthorityTests(unittest.TestCase):
    def test_counts_transitions_and_zero_increment(self):
        records = [row("a", "a1", 0, 0), row("a", "a2", 0, 1),
                   row("b", "b1", 1, 0), row("b", "b2", 1, 1)]
        result = analyze_pairs(records, bootstrap_samples=40, expected_images_per_source=2)["groups"][0]
        self.assertEqual(result["plain_error_pct"], 50)
        self.assertEqual(result["authority_error_pct"], 50)
        self.assertEqual(result["increment_pp"], 0)
        counts = result["image_weighted_counts"]
        for transition in ("correct_to_correct", "correct_to_wrong", "wrong_to_correct", "wrong_to_wrong"):
            self.assertEqual(counts[transition], 1)
        self.assertEqual(counts["harm_given_plain_correct_pct"], 50)
        self.assertEqual(counts["correction_given_plain_wrong_pct"], 50)

    def test_equal_source_estimand_is_not_silently_image_weighted(self):
        records = [row("a", "a1", 0, 1), row("a", "a2", 0, 1), row("b", "b1", 1, 0)]
        result = analyze_pairs(records, bootstrap_samples=20)["groups"][0]
        self.assertEqual(result["increment_pp"], 0)
        self.assertAlmostEqual(result["image_weighted_counts"]["increment_pp"], 100 / 3)
        self.assertEqual(result["source_sizes"], {"a": 2, "b": 1})

    def test_cluster_bootstrap_matches_hand_enumerated_seeded_draws(self):
        records = [row("a", "a1", 0, 1), row("a", "a2", 0, 1),
                   row("b", "b1", 1, 0), row("b", "b2", 1, 0)]
        result = analyze_pairs(records, bootstrap_samples=61, seed=29, alpha=0.2)["groups"][0]
        rng = random.Random(29)
        # Cluster effects are +1 and -1, with both images moving together.
        draws = sorted(50 * sum((1, -1)[rng.randrange(2)] for _ in range(2)) for _ in range(61))
        self.assertEqual(result["increment_interval"]["lower_pp"], draws[6])
        self.assertEqual(result["increment_interval"]["upper_pp"], draws[54])
        self.assertEqual(set(draws), {-100, 0, 100})

    def test_row_order_and_seed_are_reproducible(self):
        records = [row("b", "b1", 1, 0), row("a", "a1", 0, 1), row("c", "c1", 0, 0)]
        self.assertEqual(analyze_pairs(records, bootstrap_samples=53, seed=102),
                         analyze_pairs(reversed(records), bootstrap_samples=53, seed=102))

    def test_groups_never_pool_models_or_wordings(self):
        records = [row("a", "one", 0, 1, model="m1", wording="w1"),
                   row("a", "one", 1, 0, model="m2", wording="w1"),
                   row("a", "one", 0, 0, model="m1", wording="w2")]
        result = analyze_pairs(records, bootstrap_samples=10)
        self.assertEqual(result["group_count"], 3)
        self.assertEqual([(g["model"], g["wording"], g["increment_pp"]) for g in result["groups"]],
                         [("m1", "w1", 100), ("m1", "w2", 0), ("m2", "w1", -100)])

    def test_undefined_transition_rates_are_null(self):
        all_correct = analyze_pairs([row("a", "i", 0, 0)], bootstrap_samples=2)["groups"][0]
        self.assertIsNone(all_correct["image_weighted_counts"]["correction_given_plain_wrong_pct"])
        self.assertTrue(all_correct["increment_interval"]["single_cluster"])
        all_wrong = analyze_pairs([row("a", "i", 1, 0)], bootstrap_samples=2)["groups"][0]
        self.assertIsNone(all_wrong["image_weighted_counts"]["harm_given_plain_correct_pct"])

    def test_incomplete_labels_and_source_sizes_fail(self):
        for value in (None, "", "abstain", "NaN", 0.5, 2):
            with self.subTest(value=value), self.assertRaises(ValueError):
                analyze_pairs([row("s", "i", value, 0)], bootstrap_samples=2)
        with self.assertRaisesRegex(ValueError, "Expected 2 images"):
            analyze_pairs([row("s", "i", 0, 1)], expected_images_per_source=2, bootstrap_samples=2)

    def test_duplicate_or_inconsistent_identity_fails(self):
        a = row("s", "i", 0, 1)
        for records in ([a, a], [a, row("t", "i", 0, 1, model="other")],
                        [dict(a, **{"class": "photo"}), dict(a, model="other", **{"class": "generated"})]):
            with self.subTest(records=records), self.assertRaises(ValueError):
                analyze_pairs(records, bootstrap_samples=2)

    def test_validation_of_settings(self):
        records = [row("s", "i", 0, 1)]
        for setting in ({"alpha": float("nan")}, {"alpha": 0}, {"alpha": 1},
                        {"bootstrap_samples": 0}, {"bootstrap_samples": True},
                        {"seed": False}, {"expected_images_per_source": -1}):
            with self.subTest(setting=setting), self.assertRaises(ValueError):
                analyze_pairs(records, **setting)

    def test_direct_wording_difference_and_exact_pairing(self):
        records = [row("s", "i", 1, 0, wording="original"),
                   row("s", "i", 0, 1, wording="alternative")]
        result = compare_wordings(records, "original", "alternative", bootstrap_samples=10)
        self.assertEqual(result["reference_increment_pp"], -100)
        self.assertEqual(result["alternative_increment_pp"], 100)
        self.assertEqual(result["difference_pp"], 200)
        self.assertEqual(result["difference_interval"]["lower_pp"], 200)
        with self.assertRaisesRegex(ValueError, "identical image rosters"):
            compare_wordings(records + [row("t", "j", 0, 0, wording="alternative")],
                             "original", "alternative", bootstrap_samples=2)

    def test_comparison_requires_model_selection(self):
        records = [row("s", "i", 0, 1, model=m, wording=w)
                   for m in ("m1", "m2") for w in ("a", "b")]
        with self.assertRaisesRegex(ValueError, "Select model explicitly"):
            compare_wordings(records, "a", "b", bootstrap_samples=2)
        self.assertEqual(compare_wordings(records, "a", "b", model="m1", bootstrap_samples=2)["difference_pp"], 0)

    def test_example_is_parseable_and_explicitly_toy(self):
        path = Path(__file__).resolve().parents[1] / "examples" / "authority_pairs.csv"
        with path.open(newline="") as handle:
            records = list(csv.DictReader(handle))
        self.assertTrue(all(r["model"] == "toy-model" and r["image_id"].startswith("toy-") for r in records))
        result = analyze_pairs(records, bootstrap_samples=20, expected_images_per_source=2)
        self.assertEqual(result["group_count"], 2)
        self.assertEqual(compare_wordings(records, "original", "alternative", bootstrap_samples=20)["difference_pp"], 50)


if __name__ == "__main__":
    unittest.main()
