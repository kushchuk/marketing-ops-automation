# 1. Brand tokens from a live site

## The situation

Campaign pages were built in an AI app builder, outside the company's CMS. They had to look like part of the main website. The brand book gave colors and fonts, but not the real sizes, line heights, spacing and button shapes the site uses. Copying from the brand book alone gives a page that looks "nearly" right, which is noticeable next to the real site.

## The method

1. **Read the brand book** for the intent: colors, typefaces, logo rules.
2. **Measure the live site's computed styles** at three widths (mobile, tablet, desktop) in a real browser. Computed styles are what the browser actually applies, after every stylesheet and override. `scripts/measure_tokens.py` does this.
3. **Write a token block:** CSS variables to paste into the app builder, so its pages use the same values.
4. **List the deliberate departures.** Where the new pages should **not** copy the live site, write it down with the reason. The real list had **10**, including line height, spacing and focus states for keyboard users.
5. **Check contrast** (WCAG) for every text color on its background, and fix failures in the tokens, not page by page.

## What the measurement found

On the real site, **16 third-level and 24 fourth-level headings on the webstore fell back to a default system font.** Their web font wasn't loading, and there was no fallback stack. It's an easy one to miss: a brand book says which font to use, not which font the browser ends up showing.

The fictional demo page in `samples/` has the same kind of bug, and the script reports it:

```
Contrast (desktop):
  PASS  body    #1f2a44 on #ffffff  14.26:1 (needs 4.5:1)
  ...
  FAIL  button  #ffffff on #9cc23a  2.06:1 (needs 4.5:1)

Font warnings:
  - h3 (mobile, tablet, desktop): font-family is "Examplab Display". If that font isn't loaded,
    the browser falls back to a default serif, often Times New Roman. Add a fallback stack.
```

## Result

**A reusable design reference for pages built outside the CMS:**
- the token block;
- the departures with reasons;
- the contrast checks.

## Run it

```bash
pip install playwright && python -m playwright install chromium
python3 scripts/measure_tokens.py samples/example-site.html --out out
```

It writes `out/tokens.css` (paste-ready variables, with mobile sizes in a media query) and `out/tokens.json` (everything measured, plus the checks).

## My role and Claude's

| I did | Claude (Anthropic) did, under my direction |
|---|---|
| Decided the purpose: campaign pages that read as part of the main site | Analyzed the brand book and measured the live site at three widths |
| Asked for the measurement of the live site | Wrote the token block and the list of departures |
| Co-authored the conventions document | Found the heading font bug |
