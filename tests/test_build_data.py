#!/usr/bin/env python3
"""Unit tests for content integrity and scripts/build_data.py."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import tempfile
import unittest

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_data  # noqa: E402


class BuildDataTests(unittest.TestCase):
    def test_content_bundle_and_strict_build(self) -> None:
        bundle = build_data.load_content_bundle(REPO_ROOT / "content")
        self.assertEqual(len(bundle["keys"]), 25)
        self.assertEqual(len({k["key"] for k in bundle["keys"]}), 25)
        self.assertGreaterEqual(len(bundle["articles"]), 25)
        self.assertGreaterEqual(len(bundle["highFreqGroups"]), 6)
        self.assertGreaterEqual(len(bundle["fusionSentences"]), 50)

        codes = build_data.load_existing_codes(REPO_ROOT / "web" / "data" / "codes.json")
        self.assertGreater(len(codes), 20000)

        cached = build_data.load_cached_chars(REPO_ROOT / "web" / "assets" / "gif")
        self.assertGreater(len(cached), 4000)

        warnings = build_data.validate_dataset(bundle, codes, set(cached))
        self.assertEqual(warnings, [])

    def test_build_datasets_outputs_split_json(self) -> None:
        codes = build_data.load_existing_codes(REPO_ROOT / "web" / "data" / "codes.json")
        with tempfile.TemporaryDirectory(prefix="86wubi-build-test-") as tmp:
            out_dir = Path(tmp)
            # Seed existing codes.json to test dict-less incremental rebuild
            (out_dir / "codes.json").write_text(json.dumps({"charCodes": codes}), encoding="utf-8")
            core_path, codes_path = build_data.build_datasets(
                dict_path=None,
                strict=True,
                content_dir=REPO_ROOT / "content",
                gif_dir=REPO_ROOT / "web" / "assets" / "gif",
                out_dir=out_dir,
            )
            self.assertTrue(core_path.is_file())
            self.assertTrue(codes_path.is_file())
            core = json.loads(core_path.read_text(encoding="utf-8"))
            self.assertIn("articles", core)
            self.assertIn("keys", core)
            self.assertIn("highFreqGroups", core)
            self.assertIn("fusionSentences", core)
            self.assertIn("cachedChars", core)


if __name__ == "__main__":
    unittest.main()
