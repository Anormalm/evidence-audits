"""Paired authority-report analysis with source-cluster uncertainty.

This module analyzes supplied binary errors. It does not judge images, call
models, infer missing labels, or claim that the toy data reproduce a paper.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping
import math
import random
from typing import Any


def _identifier(value: Any, field: str, row_number: int) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Row {row_number}: {field} must be a nonempty string")
    return value.strip()


def _binary(value: Any, field: str, row_number: int) -> int:
    if isinstance(value, (int, bool)) and value in (0, 1):
        return int(value)
    if isinstance(value, str) and value.strip() in ("0", "1"):
        return int(value.strip())
    raise ValueError(f"Row {row_number}: {field} must be 0 or 1; missing errors cannot be inferred")


def _optional_identifier(value: Any, field: str, row_number: int) -> str:
    if value is None or value == "":
        return "unspecified"
    return _identifier(value, field, row_number)


def _normalise(records: Iterable[Mapping[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    seen = set()
    image_sources: dict[str, str] = {}
    image_classes: dict[str, str] = {}
    for row_number, record in enumerate(records, start=1):
        if not isinstance(record, Mapping):
            raise ValueError(f"Row {row_number}: expected a mapping")
        row = {
            "source_id": _identifier(record.get("source_id"), "source_id", row_number),
            "image_id": _identifier(record.get("image_id"), "image_id", row_number),
            "plain_error": _binary(record.get("plain_error"), "plain_error", row_number),
            "authority_error": _binary(record.get("authority_error"), "authority_error", row_number),
            "model": _optional_identifier(record.get("model"), "model", row_number),
            "wording": _optional_identifier(record.get("wording"), "wording", row_number),
            "class": _optional_identifier(record.get("class"), "class", row_number),
        }
        key = (row["model"], row["wording"], row["image_id"])
        if key in seen:
            raise ValueError(f"Row {row_number}: duplicate model/wording/image row {key!r}")
        seen.add(key)
        image_id, source_id = row["image_id"], row["source_id"]
        if image_id in image_sources and image_sources[image_id] != source_id:
            raise ValueError(f"Image {image_id!r} is assigned to inconsistent source clusters")
        if image_id in image_classes and image_classes[image_id] != row["class"]:
            raise ValueError(f"Image {image_id!r} has inconsistent class labels")
        image_sources[image_id] = source_id
        image_classes[image_id] = row["class"]
        rows.append(row)
    if not rows:
        raise ValueError("At least one complete paired observation is required")
    return sorted(rows, key=lambda r: (r["model"], r["wording"], r["source_id"], r["image_id"]))


def _validate_settings(bootstrap_samples: int, seed: int, alpha: float,
                       expected_images_per_source: int | None) -> None:
    if isinstance(bootstrap_samples, bool) or not isinstance(bootstrap_samples, int) or bootstrap_samples < 1:
        raise ValueError("bootstrap_samples must be a positive integer")
    if isinstance(seed, bool) or not isinstance(seed, int):
        raise ValueError("seed must be an integer")
    if isinstance(alpha, bool) or not isinstance(alpha, (int, float)) or not math.isfinite(alpha) or not 0 < alpha < 1:
        raise ValueError("alpha must be finite and strictly between 0 and 1")
    if expected_images_per_source is not None and (
        isinstance(expected_images_per_source, bool)
        or not isinstance(expected_images_per_source, int)
        or expected_images_per_source < 1
    ):
        raise ValueError("expected_images_per_source must be a positive integer or None")


def _clusters(rows: list[dict[str, Any]], expected_images_per_source: int | None
              ) -> dict[str, list[dict[str, Any]]]:
    clusters: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        clusters[row["source_id"]].append(row)
    if expected_images_per_source is not None:
        incomplete = {key: len(value) for key, value in clusters.items()
                      if len(value) != expected_images_per_source}
        if incomplete:
            raise ValueError(
                f"Expected {expected_images_per_source} images per source; observed {incomplete!r}"
            )
    return dict(sorted(clusters.items()))


def _mean(values: list[float]) -> float:
    return math.fsum(values) / len(values)


def _percentile(sorted_values: list[float], probability: float) -> float:
    """Linearly interpolated empirical quantile (the common type-7 rule)."""
    position = (len(sorted_values) - 1) * probability
    left = math.floor(position)
    right = math.ceil(position)
    fraction = position - left
    return sorted_values[left] * (1 - fraction) + sorted_values[right] * fraction


def _interval(source_effects: list[float], bootstrap_samples: int, seed: int,
              alpha: float) -> dict[str, Any]:
    # Each draw resamples source clusters, retaining every image/condition in a
    # selected cluster. Values are already within-source paired means.
    rng = random.Random(seed)
    n = len(source_effects)
    draws = sorted(
        100 * math.fsum(source_effects[rng.randrange(n)] for _ in range(n)) / n
        for _ in range(bootstrap_samples)
    )
    return {
        "lower_pp": _percentile(draws, alpha / 2),
        "upper_pp": _percentile(draws, 1 - alpha / 2),
        "confidence_level": 1 - alpha,
        "alpha": alpha,
        "bootstrap_samples": bootstrap_samples,
        "seed": seed,
        "resampling_unit": "source_id",
        "method": "paired source-cluster percentile bootstrap; linear quantiles",
        "multiplicity": "Caller-supplied alpha; no automatic multiple-comparison correction",
        "single_cluster": n == 1,
    }


def _percentage(numerator: int, denominator: int) -> float | None:
    return 100 * numerator / denominator if denominator else None


def _summarise(rows: list[dict[str, Any]], *, bootstrap_samples: int, seed: int,
               alpha: float, expected_images_per_source: int | None) -> dict[str, Any]:
    clusters = _clusters(rows, expected_images_per_source)
    plain_by_source = [_mean([r["plain_error"] for r in group]) for group in clusters.values()]
    authority_by_source = [_mean([r["authority_error"] for r in group]) for group in clusters.values()]
    effects = [_mean([r["authority_error"] - r["plain_error"] for r in group])
               for group in clusters.values()]
    transitions = Counter((r["plain_error"], r["authority_error"]) for r in rows)
    n_images = len(rows)
    plain_errors = sum(r["plain_error"] for r in rows)
    authority_errors = sum(r["authority_error"] for r in rows)
    plain_correct = n_images - plain_errors
    return {
        "model": rows[0]["model"],
        "wording": rows[0]["wording"],
        "n_images": n_images,
        "n_sources": len(clusters),
        "source_sizes": {key: len(value) for key, value in clusters.items()},
        "class_counts": dict(sorted(Counter(r["class"] for r in rows).items())),
        "estimand": "Equal weight per source; equal image weights within each source",
        "plain_error_pct": 100 * _mean(plain_by_source),
        "authority_error_pct": 100 * _mean(authority_by_source),
        "increment_pp": 100 * _mean(effects),
        "increment_interval": _interval(effects, bootstrap_samples, seed, alpha),
        "image_weighted_counts": {
            "plain_errors": plain_errors,
            "authority_errors": authority_errors,
            "plain_error_pct": 100 * plain_errors / n_images,
            "authority_error_pct": 100 * authority_errors / n_images,
            "increment_pp": 100 * (authority_errors - plain_errors) / n_images,
            "correct_to_correct": transitions[0, 0],
            "correct_to_wrong": transitions[0, 1],
            "wrong_to_correct": transitions[1, 0],
            "wrong_to_wrong": transitions[1, 1],
            "plain_correct_denominator": plain_correct,
            "plain_wrong_denominator": plain_errors,
            "harm_given_plain_correct_pct": _percentage(transitions[0, 1], plain_correct),
            "correction_given_plain_wrong_pct": _percentage(transitions[1, 0], plain_errors),
        },
    }


def analyze_pairs(records: Iterable[Mapping[str, Any]], *, bootstrap_samples: int = 20_000,
                  seed: int = 0, alpha: float = 0.05,
                  expected_images_per_source: int | None = None) -> dict[str, Any]:
    """Analyze complete plain/authority errors, separately by model and wording.

    Required fields are ``source_id``, ``image_id``, ``plain_error`` and
    ``authority_error``. Optional ``model``, ``wording`` and ``class`` are
    strings. Errors are 0/1 integers, booleans, or CSV strings ``"0"``/``"1"``.
    Positive increments mean more errors under the authority report.

    Set ``expected_images_per_source=2`` for the photograph/generated paired
    design. Omit it for a general clustered dataset; unequal source sizes
    retain equal-source weighting. Missing records not present in the supplied
    data cannot be detected without such an expected-size declaration.

    Intervals are unadjusted by default. To use a predeclared Bonferroni family
    of m comparisons, supply ``alpha=0.05/m``. Separate group intervals do not
    test differences between wordings; use :func:`compare_wordings` for that.
    """
    _validate_settings(bootstrap_samples, seed, alpha, expected_images_per_source)
    rows = _normalise(records)
    groups: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        groups[row["model"], row["wording"]].append(row)
    return {
        "analysis": "paired_authority_increment",
        "n_records": len(rows),
        "group_count": len(groups),
        "groups": [_summarise(group, bootstrap_samples=bootstrap_samples, seed=seed,
                              alpha=alpha, expected_images_per_source=expected_images_per_source)
                   for _, group in sorted(groups.items())],
    }


def compare_wordings(records: Iterable[Mapping[str, Any]], reference: str, alternative: str,
                     *, model: str | None = None, bootstrap_samples: int = 20_000,
                     seed: int = 0, alpha: float = 0.05,
                     expected_images_per_source: int | None = None) -> dict[str, Any]:
    """Direct paired difference in authority increments: alternative − reference.

    Both wording groups must have exactly the same image/source/class roster.
    No intersection mask or missing-value imputation is silently applied.
    Other wordings and explicitly unselected models are excluded. If multiple
    models are present, the caller must select one with ``model=...``.
    """
    _validate_settings(bootstrap_samples, seed, alpha, expected_images_per_source)
    reference = _identifier(reference, "reference", 0)
    alternative = _identifier(alternative, "alternative", 0)
    if reference == alternative:
        raise ValueError("reference and alternative must name different wordings")
    rows = _normalise(records)
    available_models = {row["model"] for row in rows}
    if model is None:
        if len(available_models) != 1:
            raise ValueError("Select model explicitly when comparing wordings across a multi-model input")
        model = next(iter(available_models))
    else:
        model = _identifier(model, "model", 0)
    if model not in available_models:
        raise ValueError(f"Unknown model {model!r}")
    selected = [row for row in rows if row["model"] == model]
    left = {row["image_id"]: row for row in selected if row["wording"] == reference}
    right = {row["image_id"]: row for row in selected if row["wording"] == alternative}
    if not left or not right:
        raise ValueError("Both requested wording groups must contain observations")
    if set(left) != set(right):
        raise ValueError("Wording comparison requires identical image rosters; no rows are silently dropped")
    clusters = _clusters(list(left.values()), expected_images_per_source)
    effects = []
    reference_effects = []
    alternative_effects = []
    for group in clusters.values():
        left_effect = _mean([row["authority_error"] - row["plain_error"] for row in group])
        right_effect = _mean([right[row["image_id"]]["authority_error"]
                              - right[row["image_id"]]["plain_error"] for row in group])
        reference_effects.append(left_effect)
        alternative_effects.append(right_effect)
        effects.append(right_effect - left_effect)
    return {
        "analysis": "paired_difference_in_authority_increments",
        "model": model,
        "reference_wording": reference,
        "alternative_wording": alternative,
        "n_images": len(left),
        "n_sources": len(clusters),
        "estimand": "Alternative minus reference; equal source weights and within-source image means",
        "reference_increment_pp": 100 * _mean(reference_effects),
        "alternative_increment_pp": 100 * _mean(alternative_effects),
        "difference_pp": 100 * _mean(effects),
        "difference_interval": _interval(effects, bootstrap_samples, seed, alpha),
    }
