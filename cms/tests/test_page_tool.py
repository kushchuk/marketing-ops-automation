"""Run with:  python3 -m unittest discover cms/tests"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import page_tool as pt  # noqa: E402

SAMPLE = HERE.parent / "samples" / "posters_page.html"
PLAN = HERE.parent / "samples" / "add_new_event.json"


def quiet(fn, *args):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        fn(*args)
    return buf.getvalue()


class Inventory(unittest.TestCase):
    def test_finds_debris_and_duplicates(self):
        text, _ = pt.read(str(SAMPLE))
        p = pt.parse(text)
        d = pt.debris(text, p)
        self.assertEqual(d["data-mce-href attributes"], 4)
        self.assertEqual(d['title="Link: …" attributes'], 3)
        self.assertEqual(d["empty links (no visible text)"], 1)
        s = "\n".join(pt.suspects(p))
        self.assertIn("Label appears 2 times: 'CLINICAL CHEMISTRY MEETING 2024'", s)
        self.assertIn("Identical link appears 2 times", s)


class StripDebris(unittest.TestCase):
    def test_visible_text_and_links_unchanged(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "clean.html"
            quiet(pt.cmd_strip, SimpleNamespace(file=str(SAMPLE), out=str(out)))
            before, _ = pt.read(str(SAMPLE))
            after, _ = pt.read(str(out))
            self.assertNotIn("data-mce-href", after)
            self.assertNotIn('title="Link:', after)
            self.assertNotIn("<strong></strong>", after)
            p0, p1 = pt.parse(before), pt.parse(after)
            self.assertEqual(pt.norm("".join(p0.text)), pt.norm("".join(p1.text)))
            self.assertEqual(pt.visible_links(p0), pt.visible_links(p1))


class Apply(unittest.TestCase):
    def test_insert_changes_only_the_new_block(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "edited.html"
            log = quiet(pt.cmd_apply, SimpleNamespace(file=str(SAMPLE), plan=str(PLAN), out=str(out)))
            before, _ = pt.read(str(SAMPLE))
            after, _ = pt.read(str(out))
            self.assertIn("EUROPEAN DIAGNOSTICS FORUM 2026", after)
            # Everything that was there before is still there, byte for byte.
            new = json.load(open(PLAN))["edits"][0]["text"]
            self.assertEqual(after.replace(new, "", 1), before)
            self.assertIn("Visible links: 5 -> 6", log)
            self.assertIn("Removed links: none", log)

    def test_ambiguous_anchor_stops_without_writing(self):
        with tempfile.TemporaryDirectory() as d:
            plan = Path(d) / "plan.json"
            plan.write_text(json.dumps({"edits": [{"op": "replace",
                "find": "<p><strong>CLINICAL CHEMISTRY MEETING 2024</strong></p>",
                "replace": "<p><strong>X</strong></p>"}]}))
            out = Path(d) / "edited.html"
            with self.assertRaises(SystemExit) as cm:
                quiet(pt.cmd_apply, SimpleNamespace(file=str(SAMPLE), plan=str(plan), out=str(out)))
            self.assertIn("found 2", str(cm.exception))
            self.assertFalse(out.exists())


class Encoding(unittest.TestCase):
    def test_crlf_and_bom_preserved(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "page.html"
            src.write_bytes(b"\xef\xbb\xbf<p>caf\xc3\xa9</p>\r\n<p>b</p>\r\n")
            text, meta = pt.read(str(src))
            self.assertTrue(meta["bom"])
            self.assertEqual(meta["nl"], "\r\n")
            out = Path(d) / "out.html"
            pt.write(str(out), text, meta)
            self.assertEqual(out.read_bytes(), src.read_bytes())


if __name__ == "__main__":
    unittest.main()
