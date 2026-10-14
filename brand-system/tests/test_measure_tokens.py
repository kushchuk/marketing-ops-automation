"""Run with:  python3 -m unittest discover tests   (no browser needed for these)"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import measure_tokens as mt  # noqa: E402


def style(color="rgb(0, 0, 0)", bg="rgb(255, 255, 255)", size="16px", weight="400", fam="Arial, sans-serif"):
    return {"color": color, "effectiveBackground": bg, "fontSize": size, "fontWeight": weight, "fontFamily": fam}


class Contrast(unittest.TestCase):
    def test_black_on_white_is_21(self):
        self.assertAlmostEqual(mt.contrast((0, 0, 0), (255, 255, 255)), 21.0, places=1)

    def test_white_on_light_green_fails(self):
        r = mt.check({"button": style(color="rgb(255, 255, 255)", bg="rgb(156, 194, 58)", weight="600")})[0]
        self.assertFalse(r["passes"])

    def test_large_text_needs_3(self):
        r = mt.check({"h1": style(size="40px", weight="700")})[0]
        self.assertEqual(r["needs"], 3.0)


class Fonts(unittest.TestCase):
    def test_single_font_without_fallback_is_flagged(self):
        w = mt.font_warnings({"desktop": {"h3": style(fam='"Brand Display"')}, "mobile": {"h3": style(fam='"Brand Display"')}})
        self.assertEqual(len(w), 1)
        self.assertIn("desktop, mobile", w[0])

    def test_stack_is_fine(self):
        self.assertEqual(mt.font_warnings({"desktop": {"body": style()}}), [])

    def test_times_is_flagged(self):
        self.assertTrue(mt.font_warnings({"desktop": {"h4": style(fam='"Times New Roman"')}}))


if __name__ == "__main__":
    unittest.main()
