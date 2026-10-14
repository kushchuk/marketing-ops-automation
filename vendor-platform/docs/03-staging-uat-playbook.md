# 3. Staging acceptance tests with an AI browser agent

The agency builds a change on staging, and the business has to approve it. With an AI browser agent, one marketer can test more than she could click through by hand, if the agent's limits are written down first.

## Before the session: what the agent must never do

- **No checkout, no orders, no payments,** not even on staging.
- **Never get past a bot check or CAPTCHA.** Those are tested by a person (below).
- **Don't change account or admin settings.**
- **Stop and ask** when something is unclear; don't guess.

## Test types

| Test | Who | How |
|---|---|---|
| **Catalogue vs price sheet** | Agent + script | The agent lists the staging catalogue; `scripts/compare_catalogue.py` compares it with the price sheet. In code, not by eye |
| **Cart rules** (e.g. minimum quantities) | Agent | Add a few products, try below and at the minimum, try to update or delete lines |
| **Logged-in vs logged-out views** | Agent | Compare what each sees, e.g. category lists |
| **Bot protection: negative tests** | **Person** | Submit tampered forms by hand; confirm they are refused |

## What the real session found

- **Catalogue check:** the agent mapped **182 products** on staging and compared them with the price sheet. For the **85 products in both, the unit matched every time.**
- **Cart:** old cart lines below the new minimum **blocked the Update and Delete buttons**, and the minimum was **checked only in the browser**. The change was held back with a concrete request: a server-side check.
- **Bot protection:** two tampered submissions, run by the person, were both refused. Approved.
- **Category fix:** logged-in and logged-out lists compared. Approved.

**Three tickets moved forward in two days:** two approved, one held back with a specific request, not a vague "doesn't work".

## Write-up rules

- **Say "works on staging",** not "works". Staging data can differ from the sheet and from production.
- **Every finding gets:** what was tried, what happened, what was expected, and a screenshot or the exact text.
- **Keep a testing guide** for the next session: what to check first, known staging quirks, the do-not-do list.

## Run the comparison

```bash
python3 scripts/compare_catalogue.py data/sample/staging_catalogue.csv data/sample/price_sheet.csv
```

The fictional sample has a unit mismatch, a different minimum, a product on the sheet but not in the store, and a messy product code that should still match. The script finds all four.
