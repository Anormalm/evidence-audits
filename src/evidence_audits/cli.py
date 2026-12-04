"""Small file-based command line interface. All computations run locally."""

import argparse
import csv
import json
import sys
from pathlib import Path

from . import __version__


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", required=True)
    authority = commands.add_parser("authority", help="Analyze a paired-error CSV")
    authority.add_argument("input", type=Path)
    authority.add_argument("--bootstrap-samples", type=int, default=20000)
    authority.add_argument("--seed", type=int, default=0)
    authority.add_argument("--alpha", type=float, default=0.05)
    authority.add_argument("--output", type=Path)
    dependence = commands.add_parser("dependence", help="Solve an exact-copy evidence case")
    dependence.add_argument("input", type=Path)
    dependence.add_argument("--output", type=Path)
    args = parser.parse_args(argv)
    try:
        if args.command == "authority":
            from .authority import analyze_pairs
            with args.input.open(newline="", encoding="utf-8") as stream:
                result = analyze_pairs(list(csv.DictReader(stream)),
                                       bootstrap_samples=args.bootstrap_samples,
                                       seed=args.seed, alpha=args.alpha)
        else:
            from .dependence import solve_case
            result = solve_case(json.loads(args.input.read_text(encoding="utf-8")))
        encoded = json.dumps(result, indent=2, allow_nan=False) + "\n"
        if args.output:
            args.output.write_text(encoded, encoding="utf-8")
        else:
            sys.stdout.write(encoded)
    except (OSError, ValueError, TypeError, KeyError) as exc:
        parser.error(str(exc))
    return 0

