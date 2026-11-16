# Brand systems in practice: tokens from a live site, and a template rebuild

**Two small brand-system problems a marketing team actually has:**
- How do you make pages built outside the CMS look like the real website, not almost like it?
- How do you get colleagues to stop building off-brand slides?

*Part of [marketing-ops-automation](../README.md). Run the commands below from inside this `brand-system` folder.*

> **Fictional demo, real method.** The demo site (`samples/example-site.html`) and the brand "Examplab" are invented. The two case studies come from work for a life-science raw-materials supplier in 2026.

## What's inside

| | |
|---|---|
| [1. Brand tokens from a live site](docs/01-brand-tokens-from-a-live-site.md) | Measure the computed styles at three widths, write a token block, list deliberate departures, check contrast. On the real site it found headings falling back to a default font |
| [2. Presentation template rebuild](docs/02-presentation-template-rebuild.md) | 26 → 20 layouts, 3.5 → 1.2 MB, 8 new content layouts, a filled-in layout guide and a deck-building AI skill. Adoption honestly reported: one user so far |
| [`scripts/measure_tokens.py`](scripts/measure_tokens.py) | URL or HTML file → `tokens.css`, `tokens.json`, WCAG contrast and font-fallback warnings |

## Run it

```bash
cd brand-system                          # from the repository root
pip install playwright && python -m playwright install chromium
python3 scripts/measure_tokens.py samples/example-site.html --out out
python3 -m unittest discover tests      # 6 tests, no browser needed
```

On Windows, type `python` instead of `python3`. The demo page has two planted problems: a button whose text fails contrast, and a heading font with no fallback. The script reports both.

## How it was built

I set the purpose, made the decisions and own the outcomes. Claude (Anthropic) did the measuring, building and writing under my direction. Each case study has a role table.

---
Part of marketing-ops-automation · MIT License · © 2026 Valeriya Kushchuk
