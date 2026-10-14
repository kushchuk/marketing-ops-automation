#!/usr/bin/env python3
"""Compare a staging webstore catalogue with the price sheet, in code rather than by eye.

  python3 scripts/compare_catalogue.py data/sample/staging_catalogue.csv data/sample/price_sheet.csv

Both files need a product code column. Fields compared: unit and min_qty (change FIELDS for yours).
Reports: products in both that match, products in both that differ (field by field),
products only in the store, products only on the sheet. Exit code 1 if anything differs.
No packages needed. MIT License (c) 2026 Valeriya Kushchuk
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

FIELDS = ["unit", "min_qty"]


def load(path: Path) -> dict[str, dict]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        return {r["code"].strip().upper(): r for r in csv.DictReader(f) if r.get("code", "").strip()}


def norm(v) -> str:
    return " ".join(str(v or "").split()).lower()


def compare(store: dict, sheet: dict, fields=FIELDS) -> dict:
    both = sorted(set(store) & set(sheet))
    diffs = []
    for code in both:
        for fld in fields:
            if norm(store[code].get(fld)) != norm(sheet[code].get(fld)):
                diffs.append((code, fld, store[code].get(fld), sheet[code].get(fld)))
    differing = {d[0] for d in diffs}
    return {"both": both, "match": [c for c in both if c not in differing], "diffs": diffs,
            "only_store": sorted(set(store) - set(sheet)), "only_sheet": sorted(set(sheet) - set(store))}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("store", type=Path)
    ap.add_argument("sheet", type=Path)
    a = ap.parse_args(argv)
    r = compare(load(a.store), load(a.sheet))
    print(f"In both: {len(r['both'])} · match: {len(r['match'])} · differ: {len({d[0] for d in r['diffs']})}")
    for code, fld, s, p in r["diffs"]:
        print(f"  DIFFERS  {code}  {fld}: store {s!r} vs sheet {p!r}")
    print(f"Only in the store ({len(r['only_store'])}): " + (", ".join(r["only_store"]) or "none"))
    print(f"Only on the sheet ({len(r['only_sheet'])}): " + (", ".join(r["only_sheet"]) or "none"))
    print("\nRemember: these are staging findings. Say \"works on staging\", not \"works\".")
    return 1 if r["diffs"] or r["only_sheet"] else 0


if __name__ == "__main__":
    sys.exit(main())
