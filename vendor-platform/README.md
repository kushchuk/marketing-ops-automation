# Running a vendor-built platform in-house

**What does a marketer do when the company website and B2B webstore were built by an agency, the code isn't yours, and the knowledge left with the previous owner?**

You can't take the code back. You can take back the **knowledge**, do the **admin-level work yourself**, and **test changes properly** before approving them. Then the agency's hours go to real development, not to answering the same questions again.

This repository holds the method:
- a sourced knowledge base kept current by a weekly AI task;
- a map of every automated email;
- an acceptance-testing playbook for staging with an AI browser agent;
- the rules for letting AI help with vendor communication.

*Part of [marketing-ops-automation](../README.md). Run the commands below from inside this `vendor-platform` folder.*

> **Generalised for publication.** No platform, vendor, people, addresses or figures from the real setup are included. The sample data is fictional.

## What's inside

| | |
|---|---|
| [1. Knowledge-base kit](docs/01-knowledge-base-kit.md) | Rules (vendor facts with sources; "Our observation" for the rest), structure, the audit against originals, and turning repeated answers into a support guide |
| [2. Email-flow map](docs/02-email-flow-map.md) | Every automated email in one table; admin changes first, sign-off before code |
| [3. Staging acceptance-test playbook](docs/03-staging-uat-playbook.md) | What the AI agent must never do, what it tests, what a person tests, how to write it up |
| [`templates/knowledge-base-template.md`](templates/knowledge-base-template.md) | Ready-to-fill structure with example entries |
| [`templates/email-flow-map.csv`](templates/email-flow-map.csv) | The map's columns, with fictional rows |
| [`prompts/weekly-kb-update.md`](prompts/weekly-kb-update.md) | The weekly scheduled-task prompt, plus the vendor-communication rules |
| [`scripts/compare_catalogue.py`](scripts/compare_catalogue.py) | Staging catalogue vs price sheet, in code |

## What it did on the real platform

- **About 600 agency tickets covering 10 years** became a searchable knowledge base in English, with sources. 52 claims were audited against the originals: 46 matched, 3 adjusted, 3 corrected.
- **22 automated email flows** were mapped; **7 settings were changed in admin** without a development ticket.
- **Staging tests:** 182 products checked against the price sheet. Two cart problems were caught before production. Three tickets moved forward in two days.
- **Support:**
  - repeated answers became guide steps;
  - one question that had gone to the developers as a billed ticket is now answered by the guide;
  - Sales' feedback after the update: the instructions are clear.
- **Spam:** the decision was based on data. The already-paid protection was approved, spam measured for a few weeks, and new development decided only after that.

## Run it

You need Python 3.9+ and nothing else. On Windows, type `python` instead of `python3`.

```bash
cd vendor-platform                       # from the repository root
python3 scripts/compare_catalogue.py data/sample/staging_catalogue.csv data/sample/price_sheet.csv
python3 -m unittest discover tests        # 3 tests
```

## How it was built

**My part:**
- business-side owner of the platform;
- set the knowledge-base rules and scope;
- requested the ticket exports;
- made the admin changes;
- ran the person-only tests and approved releases;
- owns the support guide;
- set the guardrails for every AI task.

**Claude's part (Anthropic), under my direction:**
- read and translated the tickets;
- wrote and audited the knowledge base;
- drafted the questions to the agency;
- turned the answers into the email map;
- ran the staging tests in the browser;
- runs the weekly update task.

**The agency** supplied exports, answers, estimates and the development work.

---
Part of marketing-ops-automation · MIT License · © 2026 Valeriya Kushchuk
