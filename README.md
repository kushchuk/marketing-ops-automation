# Marketing operations in a small team

**How do you run the production, platform and brand side of marketing in a small team, when you can't change how anyone else works?**

I'm the digital marketer in a small marketing team at an established B2B life-science supplier. I produce about 50 technical PDF documents in InDesign, publish them to SharePoint and two websites, keep the web pages up to date, look after the shared asset library, own the agency-built website and webstore on the business side, and keep pages built outside the CMS on brand. Much of this was manual, and one rule shaped everything here: **colleagues' habits are fixed.** R&D send Word files the way they always have. Any automation has to live inside my own workflow.

This repository holds the tools I built for that, with Claude writing the code under my direction. Each folder is independent:

| Folder | What it does | Status |
|---|---|---|
| [`indesign/`](indesign/) | Five InDesign scripts: four PDF versions in one click, filing, Word-import clean-up, reference formatting, business-card formatting sync | **Deployed, in use** |
| [`power-automate/`](power-automate/) | A flow that uploads the finished PDF to SharePoint, replacing the old version, and announces it in Teams | **Live** |
| [`cms/`](cms/) | `page_tool.py`: edits a CMS page's HTML without retyping it, and proves nothing else changed | **In use** |
| [`file-reorg/`](file-reorg/) | `safe-reorg.ps1`: reorganizes a design-asset library in phases, dry run first, never deletes | Tested on a full replica; **not yet run on the real folders** |
| [`vendor-platform/`](vendor-platform/) | Running an agency-built website and webstore in-house: a sourced knowledge base kept current by a weekly AI task, an email-flow map, a staging acceptance-test playbook | **In use** |
| [`brand-system/`](brand-system/) | Brand tokens measured from the live site for pages built outside the CMS, and a presentation template rebuild | Token reference **built**; template shared, **one user so far** |

> **Generalized for publication.** File paths, preset names and style names are examples. Company names, real folder structures and documents are not included.

---

## Production: the publishing chain

```
InDesign                          Desktop folders                SharePoint + Teams
─────────────────────────────     ───────────────────────────    ────────────────────────
Word import ─► technote-body-finishing.jsx
reference list ─► reference-formatting.jsx
finished ─► export-pdf-versions.jsx ─► 4 PDFs, named
          (visual QA: always by a person)
          ─► move-to-published.jsx ─► "1 Published" ─► flow ─► PDF replaced in SharePoint
                                                               └► announcement in Teams
```

## What it did, honestly

- **Fewer manual steps, the same output every time.** Four PDF versions with the right presets and the right names, the no-date copy for SharePoint, the leftover markup file removed, and the PDFs opened for checking: one click instead of a series of manual exports, renames and clean-ups.
- **Rules applied the same way every time.** Latin terms italicized in the right weight, stray captions flagged, references formatted to the house style, business cards brought back in line with the template.
- **Not much faster per document yet.** One document update with the scripts doesn't take much less time than before. The win so far is consistency and fewer chances for a slip, not speed. See [docs/results.md](docs/results.md).
- **The platform knowledge came back in-house.** About 600 agency tickets from 10 years became a sourced knowledge base; 22 automated email flows were mapped and 7 settings changed in admin without a development ticket. Details in [vendor-platform/](vendor-platform/).
- **A brand bug nobody had noticed.** Measuring the live site found headings rendering in Times New Roman because their font never loaded. Details in [brand-system/](brand-system/).
- **A bug caught before it ran.** Building the tests for this repository showed that the first version of the reorganization script would have put folders one level too deep (`Brand/Logos/Logos`). It had not been run on the real folders yet; it's fixed here, and a fixed in-house version was handed over.

## Safety first

Everything that touches files follows the same rules: dry run by default, one explicitly named scope, move rather than delete, never overwrite, a log for every run, and a test on fake data before real use. [docs/safety-rules.md](docs/safety-rules.md) explains each one and why.

## Run the tests

You need Python 3.9+ for the Python tools and PowerShell (Windows PowerShell 5.1 or PowerShell 7) for the file tool. Nothing here touches real files.

```bash
python3 -m unittest discover cms/tests                  # 5 tests
pwsh -File file-reorg/tests/test-safe-reorg.ps1        # 25 checks on a fake folder tree
python3 -m unittest discover vendor-platform/tests      # 3 tests
python3 -m unittest discover brand-system/tests         # 6 tests, no browser needed
```

On Windows, use `python` instead of `python3`, and `powershell` instead of `pwsh` if PowerShell 7 isn't installed.

The InDesign scripts run only inside InDesign. [indesign/README.md](indesign/README.md) says how to install them and what each one needs.

## How it was built

**My part:**
- mapped the manual workflow step by step;
- decided what to automate and in what order, and what stays human: visual QA of every PDF, and filing decisions;
- set the safety rules;
- tested each script on real documents before deploying it;
- deployed them.

For the platform work I was the business-side owner of the website and webstore: I made the admin changes, ran the person-only tests and approved releases. For the brand work I set the purpose and asked for the live-site measurement. Each folder's README has its own role table.

**Claude's part (Anthropic), under my direction:** wrote the scripts, diagnosed the platform quirks (for example, `Folder.name` turning spaces into `%20`, which a batch file reads as zeros), wrote the tests, and generalized everything for this repository.

See [docs/how-it-was-built.md](docs/how-it-was-built.md).

---
MIT License · © 2026 Valeriya Kushchuk
