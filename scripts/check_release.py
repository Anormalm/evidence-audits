#!/usr/bin/env python3
"""Check the bounded public release tree and frozen dataset integrity."""

import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SKIP_DIRS = {".git", ".venv", "__pycache__", "dist", "build"}
TEXT_SUFFIXES = {".py", ".md", ".json", ".jsonl", ".csv", ".toml", ".yml", ".yaml", ".html", ".cff", ".txt", ".js", ".mjs", ".svg"}


def check():
    failures = []
    checked = 0
    forbidden_names = re.compile(r"(^\.env(?:\.|$)|(?:private|reviewer_response|account_ledger)|\.(?:pem|key)$)", re.I)
    secret_pattern = re.compile(r"\b(?:sk-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{30,}|hf_[A-Za-z0-9]{28,})\b")
    for path in sorted(ROOT.rglob("*")):
        rel = path.relative_to(ROOT)
        if any(part in SKIP_DIRS or part.endswith(".egg-info") for part in rel.parts):
            continue
        if path.is_symlink():
            failures.append(f"Symlink outside a self-contained release: {rel}")
            continue
        if not path.is_file():
            continue
        checked += 1
        if forbidden_names.search(path.name):
            failures.append(f"Excluded file category: {rel}")
        if path.stat().st_size > 5_000_000:
            failures.append(f"Unexpected file larger than 5 MB: {rel}")
        if path.suffix in TEXT_SUFFIXES or path.name in {"LICENSE", ".gitignore"}:
            text = path.read_text(encoding="utf-8")
            if secret_pattern.search(text):
                failures.append(f"Possible credential pattern: {rel}")
            # Construct the pattern so this check does not flag its own source.
            if ("/" + "Users/") in text or ("/" + "home/") in text:
                failures.append(f"Host-specific absolute path: {rel}")
    data = ROOT / "data/dependence"
    provenance = json.loads((data / "provenance.json").read_text())
    for name, expected in provenance["output_files"].items():
        if hashlib.sha256((data / name).read_bytes()).hexdigest() != expected:
            failures.append(f"Dataset hash mismatch: {name}")
    cases = [json.loads(line) for line in (data / "cases.jsonl").read_text().splitlines()]
    refs = [json.loads(line) for line in (data / "references.jsonl").read_text().splitlines()]
    if len(cases) != 48 or len(refs) != 144:
        failures.append("Expected 48 cases and 144 reference problems")
    allowed_input = {"readings", "prior", "reliability", "same_source", "different_source"}
    for row in cases + refs:
        if set(row["input"]) - allowed_input:
            failures.append(f"Unexpected model-input field: {row['case_id']}")
    authority = ROOT / "data/authority"
    for name in ("study2_baseline_transitions.csv", "provenance.json"):
        if not (authority / name).is_file():
            failures.append(f"Missing aggregate authority artifact: {name}")
    expected_exports = {
        "huggingface-dataset": {"README.md", "DATA_LICENSE.md", "CITATION.cff", "provenance.json", "cases.jsonl", "references.jsonl", "SHA256SUMS.json"},
        "huggingface-space": {"README.md", "DATA_LICENSE.md", "CITATION.cff", "provenance.json", "index.html", "model-client.mjs", "evaluate.html", "evaluation.mjs", "evaluation-ui.mjs", "LICENSE", "cases.json", "SHA256SUMS.json"},
    }
    for folder, expected in expected_exports.items():
        directory = ROOT / "dist" / folder
        if not directory.exists():
            continue
        if directory.is_symlink() or {p.name for p in directory.iterdir()} != expected:
            failures.append(f"Unexpected export members: {folder}")
            continue
        if any(p.is_symlink() or not p.is_file() for p in directory.iterdir()):
            failures.append(f"Non-regular export member: {folder}")
            continue
        manifest = json.loads((directory / "SHA256SUMS.json").read_text())
        if set(manifest) != expected - {"SHA256SUMS.json"}:
            failures.append(f"Incomplete export manifest: {folder}")
        for name, expected_hash in manifest.items():
            if name not in expected or hashlib.sha256((directory / name).read_bytes()).hexdigest() != expected_hash:
                failures.append(f"Export hash mismatch: {folder}/{name}")
    if failures:
        raise SystemExit("\n".join(failures))
    print(json.dumps({"files_checked": checked, "case_count": len(cases),
                      "reference_count": len(refs), "targeted_scan": "passed",
                      "scope": "Known exclusion patterns and dataset hashes; not a universal secret detector"}, indent=2))


if __name__ == "__main__":
    check()

