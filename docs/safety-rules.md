# Safety rules for automation that touches real files

These rules were written down **before** any script that touches shared folders was built. They apply to everything in this repository.

| # | Rule | Why |
|---|---|---|
| 1 | **Dry run first.** Every script that moves files shows what it *would* do, and does nothing until told to | You read the plan before anything happens. Most mistakes show up here |
| 2 | **Explicit scope.** A script touches only the folders or files it is given. No wildcards, and no searching up or across folders | A bug can only damage what the script can reach |
| 3 | **Move, never delete.** "Delete" means "move to a quarantine folder that a person empties" | Every action can be undone by hand |
| 4 | **Never overwrite.** If something already exists at the destination, skip it and report it | Two files with the same name are a decision for a person |
| 5 | **A log for every run.** Timestamp, every action and its result, saved where the person can find it | When something looks odd weeks later, there's a record |
| 6 | **Read it before running it.** A script that touches shared folders gets a line-by-line walk-through in plain language before its first real use | You don't have to write the code to understand what it will do |
| 7 | **Test on fake data first.** Build a copy of the real structure with dummy files, and run against that | The real files are never the test |
| 8 | **Ambiguity goes to a person.** When a rule can't decide, the item is left where it is and listed | A wrong guess is worse than a short to-do list |
| 9 | **Visual QA stays human.** Exported PDFs are always checked by eye before publishing | It is judgement, and it's where errors are actually caught |

## What the rules look like in the code

- `safe-reorg.ps1`: `-Execute` switch (1), allowed-roots check (2), quarantine folder (3), collision skip (4), log file (5), the test suite on a fake tree (7), `REVIEW` rows (8).
- `export-pdf-versions.jsx`: lists what it will create and delete and waits for OK (1); stops before creating anything if a preset is missing, and deletes nothing if an export fails.
- `move-to-published.jsx`: stops if the destination already has a folder with that name (4).
- `business-card-format-sync.jsx`: skips and reports a file whose structure it can't identify (8); reports text changes separately from formatting (5).
- `page_tool.py`: an edit whose anchor isn't found exactly as expected writes nothing; clean-up refuses if visible text or links would change.

## The corporate-IT reality

On a locked-down work laptop, some normal routes are blocked: scripting hosts (VBScript) and some ways for InDesign to start other programs. The tools here work within that:
- a batch file the person double-clicks;
- Power Automate, which is already licensed;
- PowerShell run for one window only.

These are workarounds that stay inside the rules, not attempts to get around security.
