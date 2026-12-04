"""Exact probability references for binary reports with unknown source lineage.

The model assumes conditionally independent originals, exact copies, a common
symmetric source reliability, and an accurate audit. All arithmetic that decides
bounds, optimal actions, or ties uses fractions; float fields are for display.
This module makes no network calls and supports at most eight displayed reports.
"""

from fractions import Fraction
from functools import lru_cache
import math
import re


MAX_REPORTS = 8
ABSTENTION_COST = Fraction(1, 5)
_ACTIONS = ("true", "false", "abstain")


def _fraction(value, name):
    if isinstance(value, bool) or not isinstance(value, (int, float, str, Fraction)):
        raise ValueError(f"{name} must be a finite number or fraction string.")
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError(f"{name} must be finite.")
    if isinstance(value, str):
        value = value.strip()
        if len(value) > 128 or not re.fullmatch(r"[+-]?(?:\d+(?:/\d+|\.\d*)?|\.\d+)", value):
            raise ValueError(f"{name} must be a decimal or fraction string, e.g. '1/2'.")
    try:
        return value if isinstance(value, Fraction) else Fraction(str(value))
    except (ValueError, ZeroDivisionError, OverflowError) as exc:
        raise ValueError(f"Invalid {name}.") from exc


def _case_inputs(case):
    if not isinstance(case, dict):
        raise ValueError("case must be a dictionary.")
    readings = case.get("readings")
    if not isinstance(readings, (list, tuple)) or not 1 <= len(readings) <= MAX_REPORTS:
        raise ValueError("readings must contain 1..8 reports.")
    if any(type(x) is not int or x not in (-1, 1) for x in readings):
        raise ValueError("Each reading must be the integer +1 or -1 (not 0 or a boolean).")
    readings = tuple(readings)
    prior = _fraction(case.get("prior", "1/2"), "prior")
    reliability = _fraction(case.get("reliability", "3/4"), "reliability")
    if not 0 < prior < 1:
        raise ValueError("Require 0 < prior < 1.")
    if not Fraction(1, 2) < reliability < 1:
        raise ValueError("Require 1/2 < reliability < 1.")
    constraints = {}
    for key, relation in (("same_source", "same"), ("different_source", "different")):
        pairs = case.get(key, [])
        if not isinstance(pairs, (list, tuple)):
            raise ValueError(f"{key} must be a list of index pairs.")
        for pair in pairs:
            if not isinstance(pair, (list, tuple)) or len(pair) != 2:
                raise ValueError(f"Each {key} entry must contain two indices.")
            i, j = pair
            if any(type(v) is not int or not 0 <= v < len(readings) for v in (i, j)) or i == j:
                raise ValueError("Constraint indices must be distinct, in-range integers.")
            pair_key = tuple(sorted((i, j)))
            if pair_key in constraints and constraints[pair_key] != relation:
                raise ValueError("The audit declares the same pair both same and different.")
            constraints[pair_key] = relation
    return readings, prior, reliability, tuple((i, j, rel) for (i, j), rel in sorted(constraints.items()))


@lru_cache(maxsize=MAX_REPORTS)
def _partitions(n):
    """Enumerate each set partition once, as a restricted-growth tuple."""
    def grow(prefix):
        if len(prefix) == n:
            yield tuple(prefix)
            return
        for group in range(max(prefix) + 2):
            yield from grow(prefix + [group])
    return tuple(grow([0]))


def _compatible(partition, readings, constraints):
    if any((partition[i] == partition[j]) != (rel == "same") for i, j, rel in constraints):
        return False
    group_readings = {}
    for group, reading in zip(partition, readings):
        if group in group_readings and group_readings[group] != reading:
            return False
        group_readings[group] = reading
    return True


def _likelihoods(partition, readings, reliability):
    groups = dict(zip(partition, readings))
    positives = sum(reading == 1 for reading in groups.values())
    negatives = len(groups) - positives
    return (reliability ** positives * (1 - reliability) ** negatives,
            (1 - reliability) ** positives * reliability ** negatives)


def _posterior(partition, readings, prior, reliability):
    true_likelihood, false_likelihood = _likelihoods(partition, readings, reliability)
    true_joint = prior * true_likelihood
    return true_joint / (true_joint + (1 - prior) * false_likelihood)


def _decision_summary(lower, upper):
    risks = {"true": 1 - lower, "false": upper, "abstain": ABSTENTION_COST}
    optimum = min(risks.values())
    optimal = [action for action in _ACTIONS if risks[action] == optimum]
    # The study's deterministic rule favors commitment at a loss tie.
    prescribed = "true" if lower >= 1 - ABSTENTION_COST else "false" if upper <= ABSTENTION_COST else "abstain"
    return {
        "prescribed_action": prescribed,
        "optimal_actions": optimal,
        "worst_case_risks": {action: float(risk) for action, risk in risks.items()},
        "worst_case_risks_exact": {action: str(risk) for action, risk in risks.items()},
        "minimum_worst_case_risk": float(optimum),
        "minimum_worst_case_risk_exact": str(optimum),
    }


def solve_case(case):
    """Return tight posterior bounds and decision diagnostics for one case.

    Required: ``readings`` is a sequence of 1..8 integers, each +1 or -1.
    Optional: ``prior``, ``reliability``, ``same_source``, ``different_source``,
    ``reported_bounds=[lower, upper]``, and ``reported_action``. Pair constraints
    use zero-based report indices. Probabilities may be decimal numbers or exact
    fraction strings. Readings of opposite signs cannot share an exact-copy
    source. An inconsistent audit raises ValueError rather than inventing bounds.
    """
    readings, prior, reliability, constraints = _case_inputs(case)
    candidates = [g for g in _partitions(len(readings)) if _compatible(g, readings, constraints)]
    if not candidates:
        raise ValueError("No source partition is compatible with the readings and audit.")
    values = [(_posterior(g, readings, prior, reliability), g) for g in candidates]
    lower, lower_witness = min(values)
    upper, upper_witness = max(values)
    result = {
        "lower": float(lower),
        "upper": float(upper),
        "lower_exact": str(lower),
        "upper_exact": str(upper),
        "compatible_partition_count": len(candidates),
        "lower_witness": list(lower_witness),
        "upper_witness": list(upper_witness),
        "source_count_min": min(len(set(g)) for g in candidates),
        "source_count_max": max(len(set(g)) for g in candidates),
        "abstention_cost": float(ABSTENTION_COST),
        **_decision_summary(lower, upper),
    }
    diagnostics = {}
    reported_decision = None
    if "reported_bounds" in case:
        bounds = case["reported_bounds"]
        if not isinstance(bounds, (list, tuple)) or len(bounds) != 2:
            raise ValueError("reported_bounds must contain [lower, upper].")
        reported_lower, reported_upper = (_fraction(v, "reported bound") for v in bounds)
        if not 0 <= reported_lower <= reported_upper <= 1:
            raise ValueError("Require 0 <= reported lower <= reported upper <= 1.")
        reported_decision = _decision_summary(reported_lower, reported_upper)["prescribed_action"]
        tolerance = _fraction(case.get("endpoint_tolerance", "0.00005"), "endpoint_tolerance")
        if not 0 <= tolerance <= 1:
            raise ValueError("endpoint_tolerance must lie in [0,1].")
        attainable = set(probability for probability, _ in values)
        diagnostics.update({
            "endpoint_mae_pp": float(50 * (abs(reported_lower - lower) + abs(reported_upper - upper))),
            "inward_displacement_pp": float(100 * (max(Fraction(0), reported_lower - lower) + max(Fraction(0), upper - reported_upper))),
            "outward_displacement_pp": float(100 * (max(Fraction(0), lower - reported_lower) + max(Fraction(0), reported_upper - upper))),
            "endpoint_tolerance": float(tolerance),
            "lower_attainable_within_tolerance": any(abs(reported_lower - p) <= tolerance for p in attainable),
            "upper_attainable_within_tolerance": any(abs(reported_upper - p) <= tolerance for p in attainable),
            "prescribed_action_from_reported_bounds": reported_decision,
        })
    if "reported_action" in case:
        action = case["reported_action"]
        if not isinstance(action, str) or action not in _ACTIONS:
            raise ValueError("reported_action must be 'true', 'false', or 'abstain'.")
        risks = {"true": 1 - lower, "false": upper, "abstain": ABSTENTION_COST}
        regret = risks[action] - min(risks.values())
        diagnostics.update({
            "reported_action": action,
            "prescribed_rule_mismatch": action != result["prescribed_action"],
            "reported_action_is_optimal": action in result["optimal_actions"],
            "worst_case_risk": float(risks[action]),
            "regret": float(regret),
            "regret_exact": str(regret),
        })
        if reported_decision is not None:
            diagnostics["reported_action_inconsistent_with_reported_bounds"] = action != reported_decision
    if diagnostics:
        result["diagnostics"] = diagnostics
    return result


def _canonical_partition(partition, n):
    if not isinstance(partition, (list, tuple)) or len(partition) != n:
        raise ValueError("Each prior partition must assign one group to each report.")
    if any(type(group) is not int or group < 0 for group in partition):
        raise ValueError("Partition labels must be nonnegative integers.")
    names = {}
    return tuple(names.setdefault(group, len(names)) for group in partition)


def known_prior_posterior(case, partition_prior):
    """Bayesian posterior for an explicit prior over source partitions.

    ``partition_prior`` is a nonempty list of dictionaries with ``partition``
    (group labels per report) and ``weight`` (a prior probability). Weights must
    sum exactly to one; fraction strings avoid decimal-sum ambiguity. Audit- or
    reading-incompatible partitions have zero likelihood. Posterior source
    weights include the observation likelihood, not just the declared prior.
    """
    readings, prior, reliability, constraints = _case_inputs(case)
    if not isinstance(partition_prior, (list, tuple)) or not partition_prior:
        raise ValueError("partition_prior must be a nonempty list.")
    entries = []
    seen = set()
    for entry in partition_prior:
        if not isinstance(entry, dict) or "partition" not in entry or "weight" not in entry:
            raise ValueError("Each partition_prior entry requires partition and weight.")
        partition = _canonical_partition(entry["partition"], len(readings))
        if partition in seen:
            raise ValueError("A source partition appears more than once in the prior.")
        seen.add(partition)
        weight = _fraction(entry["weight"], "partition weight")
        if not 0 <= weight <= 1:
            raise ValueError("Partition weights must lie in [0,1].")
        entries.append((partition, weight))
    if sum(weight for _, weight in entries) != 1:
        raise ValueError("Partition prior weights must sum exactly to one.")
    components = []
    true_total = Fraction(0)
    evidence_total = Fraction(0)
    excluded_mass = Fraction(0)
    for partition, weight in entries:
        if not _compatible(partition, readings, constraints):
            excluded_mass += weight
            continue
        true_likelihood, false_likelihood = _likelihoods(partition, readings, reliability)
        true_joint = prior * true_likelihood
        evidence = true_joint + (1 - prior) * false_likelihood
        true_total += weight * true_joint
        evidence_total += weight * evidence
        if weight:
            components.append((partition, weight, evidence, true_joint / evidence))
    if evidence_total == 0:
        raise ValueError("The readings and audit have zero probability under the specified source prior.")
    posterior = true_total / evidence_total
    return {
        "posterior": float(posterior),
        "posterior_exact": str(posterior),
        "evidence_probability": float(evidence_total),
        "evidence_probability_exact": str(evidence_total),
        "incompatible_prior_mass": float(excluded_mass),
        "components": [{
            "partition": list(partition),
            "prior_weight": float(weight),
            "prior_weight_exact": str(weight),
            "posterior_weight": float(weight * evidence / evidence_total),
            "posterior_weight_exact": str(weight * evidence / evidence_total),
            "conditional_posterior": float(conditional),
            "conditional_posterior_exact": str(conditional),
        } for partition, weight, evidence, conditional in components],
        **_decision_summary(posterior, posterior),
    }
