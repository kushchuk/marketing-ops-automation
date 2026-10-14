#!/usr/bin/env python3
"""Measure a live website's real styles and turn them into design tokens.

Opens the page at three widths in a real browser, reads the COMPUTED styles of the
elements that carry the brand (body text, h1–h4, links, buttons), and writes:
  - tokens.json and tokens.css   (paste the CSS variables into an AI app builder or a stylesheet)
  - a contrast check (WCAG 2.x ratio) for every text colour on its background
  - font warnings: an element whose font falls back to a default serif is reported

  pip install playwright && python -m playwright install chromium
  python3 scripts/measure_tokens.py samples/example-site.html --out out
  python3 scripts/measure_tokens.py https://www.example.com --out out

MIT License (c) 2026 Valeriya Kushchuk
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

SELECTORS = {"body": "body", "h1": "h1", "h2": "h2", "h3": "h3", "h4": "h4", "link": "main a:not(.btn), p a",
             "button": ".btn, button, a.button, [class*=button]"}
WIDTHS = {"mobile": 390, "tablet": 768, "desktop": 1280}
PROPS = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "color", "backgroundColor", "borderRadius"]

JS = """(args) => {
  const [sels, props] = args;
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c; }
    return 'rgb(255, 255, 255)'; };
  const out = {};
  for (const [name, sel] of Object.entries(sels)) {
    const el = document.querySelector(sel); if (!el) continue;
    const cs = getComputedStyle(el); const o = {};
    for (const p of props) o[p] = cs[p];
    o.effectiveBackground = name === 'button' ? cs.backgroundColor : bgOf(el);
    out[name] = o;
  }
  return out;
}"""


def rgb(s: str) -> tuple[float, float, float]:
    nums = [float(x) for x in s[s.index("(") + 1:s.index(")")].replace(" ", "").split(",")[:3]]
    return tuple(nums)


def luminance(c) -> float:
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = c
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(fg, bg) -> float:
    a, b = sorted([luminance(fg), luminance(bg)], reverse=True)
    return (a + 0.05) / (b + 0.05)


def hexcol(c) -> str:
    return "#%02x%02x%02x" % tuple(int(round(v)) for v in c)


def px(v: str) -> float | None:
    try:
        return float(v.replace("px", ""))
    except ValueError:
        return None


def check(measured: dict) -> list[dict]:
    """Contrast for each text style at desktop width. Large text = 24px+, or 18.66px+ bold."""
    out = []
    for name, s in measured.items():
        fg, bg = rgb(s["color"]), rgb(s["effectiveBackground"])
        ratio = contrast(fg, bg)
        size, weight = px(s["fontSize"]) or 16, int(s["fontWeight"] or 400)
        large = size >= 24 or (size >= 18.66 and weight >= 700)
        need = 3.0 if large else 4.5
        out.append({"element": name, "text": hexcol(fg), "background": hexcol(bg), "ratio": round(ratio, 2),
                    "needs": need, "passes": ratio >= need})
    return out


def font_warnings(by_width: dict) -> list[str]:
    hits: dict[tuple[str, str], list[str]] = {}
    for width, measured in by_width.items():
        for name, s in measured.items():
            fam = s["fontFamily"].strip()
            low = fam.lower()
            no_stack = "," not in low and low.strip('"') not in ("serif", "sans-serif", "monospace", "system-ui")
            if "times" in low or no_stack:
                hits.setdefault((name, fam), []).append(width)
    return [f"{name} ({', '.join(ws)}): font-family is {fam}. If that font isn't loaded, the browser falls back "
            "to a default serif, often Times New Roman. Add a fallback stack." for (name, fam), ws in sorted(hits.items())]


def tokens_css(desktop: dict, mobile: dict) -> str:
    lines = [":root {"]
    for name, s in desktop.items():
        lines += [f"  --{name}-font: {s['fontFamily']};", f"  --{name}-size: {s['fontSize']};",
                  f"  --{name}-weight: {s['fontWeight']};", f"  --{name}-line-height: {s['lineHeight']};",
                  f"  --{name}-color: {hexcol(rgb(s['color']))};"]
        if name == "button":
            lines += [f"  --button-background: {hexcol(rgb(s['backgroundColor']))};", f"  --button-radius: {s['borderRadius']};"]
    lines.append("}")
    lines.append("@media (max-width: 600px) {\n  :root {")
    for name, s in mobile.items():
        if s["fontSize"] != desktop.get(name, {}).get("fontSize"):
            lines.append(f"    --{name}-size: {s['fontSize']};")
    lines.append("  }\n}")
    return "\n".join(lines) + "\n"


def measure(target: str) -> dict:
    from playwright.sync_api import sync_playwright
    url = target if target.startswith("http") else Path(target).resolve().as_uri()
    res = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, w in WIDTHS.items():
            pg = b.new_page(viewport={"width": w, "height": 900})
            pg.goto(url, wait_until="networkidle")
            res[label] = pg.evaluate(JS, [SELECTORS, PROPS])
            pg.close()
        b.close()
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("target", help="a URL or a local .html file")
    ap.add_argument("--out", type=Path, default=Path("out"))
    a = ap.parse_args(argv)
    try:
        by_width = measure(a.target)
    except ImportError:
        print("Needs Playwright: pip install playwright && python -m playwright install chromium")
        return 2
    a.out.mkdir(parents=True, exist_ok=True)
    report = {"measured": by_width, "contrast": check(by_width["desktop"]), "font_warnings": font_warnings(by_width)}
    (a.out / "tokens.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    (a.out / "tokens.css").write_text(tokens_css(by_width["desktop"], by_width["mobile"]), encoding="utf-8")
    print("Contrast (desktop):")
    for c in report["contrast"]:
        print(f"  {'PASS' if c['passes'] else 'FAIL'}  {c['element']:<7} {c['text']} on {c['background']}  "
              f"{c['ratio']}:1 (needs {c['needs']}:1)")
    if report["font_warnings"]:
        print("\nFont warnings:")
        for w in report["font_warnings"]:
            print("  - " + w)
    print(f"\nWritten: {a.out}/tokens.json, {a.out}/tokens.css")
    return 0


if __name__ == "__main__":
    sys.exit(main())
