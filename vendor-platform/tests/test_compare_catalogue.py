"""Run with:  python3 -m unittest discover tests"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
import compare_catalogue as cc  # noqa: E402

D = ROOT / "data" / "sample"


class Compare(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = cc.compare(cc.load(D / "staging_catalogue.csv"), cc.load(D / "price_sheet.csv"))

    def test_counts(self):
        self.assertEqual(len(self.r["both"]), 45)
        self.assertEqual(len(self.r["only_store"]), 15)
        self.assertEqual(self.r["only_sheet"], ["P2001"])

    def test_planted_differences_found(self):
        self.assertEqual(sorted((c, f) for c, f, _, _ in self.r["diffs"]), [("P1004", "unit"), ("P1008", "min_qty")])

    def test_messy_code_still_matches(self):
        self.assertIn("P1013", self.r["match"])


if __name__ == "__main__":
    unittest.main()
