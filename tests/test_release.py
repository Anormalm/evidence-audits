"""Regression tests for the public export boundary."""

import importlib.util
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("hf_build", ROOT / "scripts/build_huggingface.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class ReleaseBoundaryTests(unittest.TestCase):
    def test_unknown_export_file_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory)
            (destination / "unexpected.txt").write_text("This must never reach the upload package.")
            with self.assertRaises(ValueError):
                builder.check_destination(destination, builder.SPACE_FILES)

    def test_export_subdirectory_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory)
            (destination / "README.md").mkdir()
            with self.assertRaises(ValueError):
                builder.check_destination(destination, builder.SPACE_FILES)

    def test_export_symlink_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            destination = base / "export"
            destination.mkdir()
            (base / "outside.txt").write_text("outside")
            (destination / "README.md").symlink_to(base / "outside.txt")
            with self.assertRaises(ValueError):
                builder.check_destination(destination, builder.SPACE_FILES)

    def test_known_regular_files_are_permitted(self):
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory)
            (destination / "README.md").write_text("expected")
            builder.check_destination(destination, builder.SPACE_FILES)


if __name__ == "__main__":
    unittest.main()
