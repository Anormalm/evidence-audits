#!/usr/bin/env python3
"""Assemble two local, standalone Hugging Face upload directories."""

import hashlib
import json
from pathlib import Path
import shutil


ROOT = Path(__file__).resolve().parents[1]
DATASET_FILES = {"DATA_LICENSE.md", "CITATION.cff", "provenance.json", "README.md",
                 "cases.jsonl", "references.jsonl", "SHA256SUMS.json"}
SPACE_FILES = {"DATA_LICENSE.md", "CITATION.cff", "provenance.json", "README.md",
               "index.html", "model-client.mjs", "evaluate.html", "evaluation.mjs", "evaluation-ui.mjs",
               "LICENSE", "cases.json", "SHA256SUMS.json"}


def check_destination(destination, allowed):
    """Reject unknown files instead of silently including stale local material."""
    if destination.is_symlink():
        raise ValueError(f"Destination must not be a symlink: {destination.name}")
    if destination.exists():
        for path in destination.iterdir():
            if path.is_symlink() or not path.is_file() or path.name not in allowed:
                raise ValueError(f"Unexpected existing export member: {destination.name}/{path.name}")


def build():
    if (ROOT / "dist").is_symlink():
        raise ValueError("Export root must not be a symlink")
    source = ROOT / "data" / "dependence"
    references = [json.loads(line) for line in (source / "references.jsonl").read_text().splitlines()]
    if len(references) != 144 or len({row["case_id"] for row in references}) != 48:
        raise ValueError("Unexpected frozen dataset; inspect provenance before exporting")
    provenance = json.loads((source / "provenance.json").read_text())
    for name, expected in provenance["output_files"].items():
        if hashlib.sha256((source / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f"Frozen dataset hash mismatch: {name}")
    dataset = ROOT / "dist" / "huggingface-dataset"
    space = ROOT / "dist" / "huggingface-space"
    check_destination(dataset, DATASET_FILES)
    check_destination(space, SPACE_FILES)
    for destination in (dataset, space):
        destination.mkdir(parents=True, exist_ok=True)
        for name in ("DATA_LICENSE.md", "CITATION.cff"):
            shutil.copyfile(ROOT / name, destination / name)
        shutil.copyfile(source / "provenance.json", destination / "provenance.json")
    shutil.copyfile(ROOT / "huggingface/dataset/README.md", dataset / "README.md")
    for name in ("cases.jsonl", "references.jsonl"):
        shutil.copyfile(source / name, dataset / name)
    for name in ("README.md", "index.html", "model-client.mjs", "evaluate.html", "evaluation.mjs", "evaluation-ui.mjs"):
        shutil.copyfile(ROOT / "huggingface/space" / name, space / name)
    shutil.copyfile(ROOT / "LICENSE", space / "LICENSE")
    (space / "cases.json").write_text(json.dumps(references, separators=(",", ":")) + "\n")
    for destination in (dataset, space):
        manifest = {path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                    for path in sorted(destination.iterdir())
                    if path.is_file() and path.name != "SHA256SUMS.json"}
        (destination / "SHA256SUMS.json").write_text(json.dumps(manifest, indent=2) + "\n")
    check_destination(dataset, DATASET_FILES)
    check_destination(space, SPACE_FILES)
    print("Built dist/huggingface-dataset and dist/huggingface-space; nothing uploaded.")


if __name__ == "__main__":
    build()

