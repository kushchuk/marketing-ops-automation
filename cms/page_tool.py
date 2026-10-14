#!/usr/bin/env python3
"""
page_tool.py - lossless editing helper for CMS page HTML.

Every change is applied by this script to the bytes of the page file you
saved from the CMS's HTML view. Nobody retypes the page, so nothing can be
cut off or silently changed. Subcommands:

  inventory FILE                 list event labels, links, debris, suspects
  apply FILE --plan P --out O    apply exact find/insert/replace/delete edits
  strip-debris FILE --out O      remove invisible editor debris (text-safe)
  show FILE TEXT                 print every occurrence of TEXT with context
  verify ORIGINAL FINAL          prove what changed between two files

Standard library only. MIT License (c) 2026 Valeriya Kushchuk
"""
import argparse
import difflib
import json
import re
import sys
from collections import Counter
from html.parser import HTMLParser

# ---------------------------------------------------------------- file I/O

def read(path):
    raw = open(path, "rb").read()
    bom = raw.startswith(b"\xef\xbb\xbf")
    try:
        text = raw.decode("utf-8-sig")
        enc = "utf-8"
    except UnicodeDecodeError:
        text = raw.decode("cp1252")
        enc = "cp1252"
        print(f"WARNING: {path} is not UTF-8. Read as Windows-1252; output "
              "will be written as UTF-8. Check special characters (™, ’, é) "
              "in the result.", file=sys.stderr)
    nl = "\r\n" if "\r\n" in text else "\n"
    return text, {"bom": bom, "enc": enc, "nl": nl}


def write(path, text, meta):
    data = text.encode("utf-8")
    if meta.get("bom"):
        data = b"\xef\xbb\xbf" + data
    open(path, "wb").write(data)

# ----------------------------------------------------------------- parsing

HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
BOLD = {"strong", "b"}
BLOCKS = {"p", "li", "ul", "ol", "br", "div", "table", "tr", "td",
          "h1", "h2", "h3", "h4", "h5", "h6"}
TRACKED = ["p", "ul", "ol", "li", "a", "strong", "b", "em", "span",
           "h1", "h2", "h3", "h4", "h5", "h6", "div", "table", "tr", "td"]


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


class Inv(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.labels, self.text = [], [], []
        self.starts, self.ends, self.ids = Counter(), Counter(), Counter()
        self._a = None
        self._bold = 0
        self._bold_buf = []
        self._head = None

    def handle_starttag(self, tag, attrs):
        self.starts[tag] += 1
        if tag in BLOCKS:
            self.text.append(" ")
        a = dict(attrs)
        if a.get("id"):
            self.ids[a["id"]] += 1
        if tag == "a":
            self._a = {"href": a.get("href") or "", "text": []}
        elif tag in BOLD:
            self._bold += 1
        elif tag in HEADINGS:
            self._head = []

    def handle_endtag(self, tag):
        self.ends[tag] += 1
        if tag in BLOCKS:
            self.text.append(" ")
        if tag == "a" and self._a is not None:
            self.links.append({"href": self._a["href"],
                               "text": norm("".join(self._a["text"]))})
            self._a = None
        elif tag in BOLD and self._bold:
            self._bold -= 1
            if self._bold == 0:
                t = norm("".join(self._bold_buf))
                if t:
                    self.labels.append(t)
                self._bold_buf = []
        elif tag in HEADINGS and self._head is not None:
            t = norm("".join(self._head))
            if t:
                self.labels.append(t)
            self._head = None

    def handle_data(self, d):
        self.text.append(d)
        if self._a is not None:
            self._a["text"].append(d)
        elif self._bold:
            self._bold_buf.append(d)
        if self._head is not None and self._a is None:
            self._head.append(d)


def parse(text):
    p = Inv()
    p.feed(text)
    p.close()
    return p


def visible_links(p):
    return [(l["text"], l["href"]) for l in p.links if l["text"]]


def debris(text, p):
    return {
        "data-mce-href attributes": len(re.findall(r'\sdata-mce-href="', text)),
        'title="Link: …" attributes': len(re.findall(r'\stitle="Link:', text)),
        "empty inline tags (strong/b/em/span)": len(re.findall(
            r"<(strong|b|em|span)\b[^>]*>\s*</\1>", text)),
        "nested <strong><strong>": text.count("<strong><strong>"),
        "empty links (no visible text)": sum(1 for l in p.links if not l["text"]),
        "duplicated id values": {k: v for k, v in p.ids.items() if v > 1},
    }


def suspects(p):
    out = []
    by_href = {}
    for t, h in visible_links(p):
        by_href.setdefault(h, set()).add(t)
    for h, ts in by_href.items():
        if len(ts) > 1:
            out.append(f"Same file linked under {len(ts)} different titles: "
                       f"{h}\n      titles: " + " | ".join(sorted(ts)))
    lab = Counter(p.labels)
    for l, n in lab.items():
        if n > 1:
            out.append(f"Label appears {n} times: {l!r}")
    tc = Counter(visible_links(p))
    for (t, h), n in tc.items():
        if n > 1:
            out.append(f"Identical link appears {n} times: {t!r}")
    for tag in TRACKED:
        if p.starts[tag] != p.ends[tag]:
            out.append(f"Unbalanced <{tag}>: {p.starts[tag]} opened, "
                       f"{p.ends[tag]} closed")
    return out

# -------------------------------------------------------------- inventory

def cmd_inventory(a):
    text, meta = read(a.file)
    p = parse(text)
    print(f"File: {a.file}")
    print(f"Characters: {len(text)} | encoding: {meta['enc']} | "
          f"line endings: {'CRLF' if meta['nl'] == chr(13)+chr(10) else 'LF'}")
    print(f"Visible links: {len(visible_links(p))} | bold/heading labels: "
          f"{len(p.labels)}")
    print("\nLabels in page order (bold text outside links, and headings):")
    for i, l in enumerate(p.labels, 1):
        print(f"  {i:>3}. {l}")
    if a.links:
        print("\nLinks in page order:")
        for i, (t, h) in enumerate(visible_links(p), 1):
            print(f"  {i:>3}. {t}\n       {h}")
    print("\nDebris (invisible, safe to strip in cleanup mode):")
    for k, v in debris(text, p).items():
        print(f"  - {k}: {v}")
    s = suspects(p)
    print("\nNeeds a human look:" if s else "\nNeeds a human look: nothing found")
    for x in s:
        print("  - " + x)
    if a.json:
        json.dump({"labels": p.labels, "links": visible_links(p)},
                  open(a.json, "w"), ensure_ascii=False, indent=1)

# ------------------------------------------------------------------ apply

def _nl(s, nl):
    s = s.replace("\r\n", "\n")
    return s.replace("\n", nl) if nl != "\n" else s


def cmd_apply(a):
    text, meta = read(a.file)
    plan = json.load(open(a.plan, encoding="utf-8"))
    edits = plan["edits"] if isinstance(plan, dict) else plan
    out = text
    for i, e in enumerate(edits, 1):
        op = e["op"]
        if op == "replace_range":
            st, en = _nl(e["start"], meta["nl"]), _nl(e["end"], meta["nl"])
            n = out.count(st)
            if n != 1:
                sys.exit(f"STOPPED. Edit {i} (replace_range, note: "
                         f"{e.get('note','')}): start marker found {n} times, "
                         "needs exactly 1. Nothing was written.")
            i0 = out.index(st)
            i1 = out.find(en, i0 + len(st))
            if i1 < 0:
                sys.exit(f"STOPPED. Edit {i}: end marker not found after the "
                         "start marker. Nothing was written.")
            i1 += len(en)
            removed = out[i0:i1]
            out = out[:i0] + _nl(e.get("replace", ""), meta["nl"]) + out[i1:]
            print(f"Edit {i} applied (replace_range, {len(removed)} chars "
                  f"replaced): {e.get('note','')}")
            continue
        key = e.get("anchor") if op.startswith("insert") else e.get("find")
        if not key:
            sys.exit(f"Edit {i} ({op}): missing anchor/find")
        key = _nl(key, meta["nl"])
        want = int(e.get("count", 1))
        n = out.count(key)
        if n != want:
            sys.exit(f"STOPPED. Edit {i} ({op}, note: {e.get('note','')}): "
                     f"expected the anchor/find text {want} time(s), found {n}. "
                     "Nothing was written. Make the anchor longer or fix it.")
        new = _nl(e.get("text", e.get("replace", "")), meta["nl"])
        if op == "insert_before":
            out = out.replace(key, new + key)
        elif op == "insert_after":
            out = out.replace(key, key + new)
        elif op == "replace":
            out = out.replace(key, new)
        elif op == "delete":
            out = out.replace(key, "")
        else:
            sys.exit(f"Edit {i}: unknown op {op!r}")
        print(f"Edit {i} applied ({op}, {want}x): {e.get('note','')}")
    write(a.out, out, meta)
    print(f"\nWritten: {a.out}")
    report(text, out, a.file, a.out)

# ---------------------------------------------------------- strip-debris

EMPTY_INLINE = re.compile(r"<(strong|b|em|span)\b[^>]*>(\s*)</\1>")
BR_IN_BOLD = re.compile(r"<(strong|b)>(<br\s*/?>)</\1>")
NESTED = re.compile(r"<strong><strong>([^<]*)</strong></strong>")
EMPTY_A = re.compile(r"<a\b[^>]*>(\s*)</a>")


def cmd_strip(a):
    text, meta = read(a.file)
    out = re.sub(r'\sdata-mce-href="[^"]*"', "", text)
    out = re.sub(r'\stitle="Link:[^"]*"', "", out)
    prev = None
    while prev != out:
        prev = out
        out = EMPTY_INLINE.sub(lambda m: m.group(2), out)
        out = BR_IN_BOLD.sub(lambda m: m.group(2), out)
        out = NESTED.sub(r"<strong>\1</strong>", out)
        out = EMPTY_A.sub(lambda m: m.group(1), out)
    p0, p1 = parse(text), parse(out)
    if norm("".join(p0.text)) != norm("".join(p1.text)):
        sys.exit("STOPPED: stripping would change visible text. Nothing written.")
    if visible_links(p0) != visible_links(p1):
        sys.exit("STOPPED: stripping would change visible links. Nothing written.")
    write(a.out, out, meta)
    print(f"Debris stripped. Visible text and every visible link are identical. "
          f"Characters {len(text)} -> {len(out)}.\nWritten: {a.out}")
    print("Remaining debris:")
    for k, v in debris(out, p1).items():
        print(f"  - {k}: {v}")

# ------------------------------------------------------------------ show

def cmd_show(a):
    text, meta = read(a.file)
    q = _nl(a.text, meta["nl"])
    starts = [m.start() for m in re.finditer(re.escape(q), text)]
    print(f"{len(starts)} occurrence(s) of {a.text!r}")
    for k, i in enumerate(starts, 1):
        seg = text[max(0, i - a.context): i + len(q) + a.context]
        print(f"\n[{k}] at char {i}:\n{seg.replace(chr(13), '')}")

# ----------------------------------------------------------------- verify

def tokens(t):
    return re.split(r"(?<=>)", t)


def short(s, n=400):
    s = s.replace("\r", "").replace("\n", "⏎")
    return s if len(s) <= n else s[: n // 2] + " … " + s[-n // 2:]


def report(a_text, b_text, a_name="original", b_name="final"):
    pa, pb = parse(a_text), parse(b_text)
    print("\n================ VERIFICATION ================")
    print(f"{a_name}: {len(a_text)} chars | {b_name}: {len(b_text)} chars")

    ta, tb = tokens(a_text), tokens(b_text)
    ops = [o for o in difflib.SequenceMatcher(None, ta, tb, autojunk=False)
           .get_opcodes() if o[0] != "equal"]
    print(f"\nChanged spans: {len(ops)}")
    for k, (tag, i1, i2, j1, j2) in enumerate(ops, 1):
        print(f"  [{k}] {tag}")
        if i2 > i1:
            print("      - " + short("".join(ta[i1:i2])))
        if j2 > j1:
            print("      + " + short("".join(tb[j1:j2])))

    la, lb = Counter(visible_links(pa)), Counter(visible_links(pb))
    rem, add = la - lb, lb - la
    print(f"\nVisible links: {sum(la.values())} -> {sum(lb.values())}")
    print("  Removed links: " + ("none" if not rem else ""))
    for (t, h), n in rem.items():
        left = lb[(t, h)]
        print(f"    - {t}  [{h}]" + (f" x{n}" if n > 1 else "")
              + (f"  (still on page {left}x: duplicate removed)" if left
                 else "  (GONE from page)"))
    print("  Added links: " + ("none" if not add else ""))
    for (t, h), n in add.items():
        print(f"    + {t}  [{h}]" + (f" x{n}" if n > 1 else ""))

    ca, cb = Counter(pa.labels), Counter(pb.labels)
    print(f"\nLabels: {len(pa.labels)} -> {len(pb.labels)}")
    print("  Removed: " + (", ".join(repr(x) for x in (ca - cb).elements()) or "none"))
    print("  Added: " + (", ".join(repr(x) for x in (cb - ca).elements()) or "none"))

    wa, wb = norm("".join(pa.text)).split(), norm("".join(pb.text)).split()
    wr = wadd = 0
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(
            None, wa, wb, autojunk=False).get_opcodes():
        if tag in ("replace", "delete"):
            wr += i2 - i1
        if tag in ("replace", "insert"):
            wadd += j2 - j1
    print(f"\nVisible words: {len(wa)} -> {len(wb)} "
          f"(removed {wr}, added {wadd})")

    bal = [f"<{t}> {pa.starts[t]}/{pa.ends[t]} -> {pb.starts[t]}/{pb.ends[t]}"
           for t in TRACKED if (pa.starts[t], pa.ends[t]) != (pb.starts[t], pb.ends[t])]
    print("\nTag counts changed (opened/closed): " + ("none" if not bal else ""))
    for x in bal:
        print("  " + x)
    print(f"\nLast 120 chars of {b_name}: {short(b_text[-120:], 200)}")
    print("==============================================")


def cmd_verify(a):
    t1, _ = read(a.original)
    t2, _ = read(a.final)
    report(t1, t2, a.original, a.final)

# ------------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawTextHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    s = sp.add_parser("inventory"); s.add_argument("file")
    s.add_argument("--links", action="store_true", help="also list every link")
    s.add_argument("--json", help="save labels and links to this JSON file")
    s.set_defaults(fn=cmd_inventory)
    s = sp.add_parser("apply"); s.add_argument("file")
    s.add_argument("--plan", required=True); s.add_argument("--out", required=True)
    s.set_defaults(fn=cmd_apply)
    s = sp.add_parser("strip-debris"); s.add_argument("file")
    s.add_argument("--out", required=True); s.set_defaults(fn=cmd_strip)
    s = sp.add_parser("show"); s.add_argument("file"); s.add_argument("text")
    s.add_argument("--context", type=int, default=150); s.set_defaults(fn=cmd_show)
    s = sp.add_parser("verify"); s.add_argument("original"); s.add_argument("final")
    s.set_defaults(fn=cmd_verify)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
