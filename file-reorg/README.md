# safe-reorg.ps1: reorganize an asset library without losing anything

A shared design-asset folder grows for years: built by different people, legacy and live material mixed, the same files in three places. This script restructures it in four phases, following rules kept in a separate config file.

## The four phases

| Phase | What it does | Changes files? |
|---|---|---|
| **Scan** | Looks at the import folders (e.g. Downloads, a desktop dump) and proposes a destination for each item, using the filename rules. Writes `manifest-draft.csv` | No |
| *you* | Open the draft in Excel and fix the **Destination** column: a folder path, `SKIP`, or `REVIEW` (= not decided, stays put). Save it as `manifest.csv` | None |
| **Structure** | Creates the new folders and moves existing library content into them, following `StructureMap`. Then sweeps loose files from old containers into one visible "_Unsorted" pile | Only with `-Execute` |
| **Import** | Moves the manifest rows into the library | Only with `-Execute` |
| **Quarantine** | Moves confirmed duplicates to a `_to_delete` folder **for you to delete by hand** | Only with `-Execute` |

Run each phase **without** `-Execute` first and read what it would do.

```powershell
.\safe-reorg.ps1 -Config .\my-config.psd1 -Phase Scan
.\safe-reorg.ps1 -Config .\my-config.psd1 -Phase Structure            # dry run
.\safe-reorg.ps1 -Config .\my-config.psd1 -Phase Structure -Execute   # for real
```

If Windows blocks the script, allow it for this window only: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`.

## Safety design

| Rule | How |
|---|---|
| Dry run by default | Nothing moves without `-Execute` |
| Never deletes a file | Duplicates go to `_to_delete`; only a source folder that is completely empty after a merge is removed |
| Never overwrites | If the destination exists, it skips and reports both paths |
| Stays in bounds | Every path is checked against the configured roots first |
| InDesign packages stay whole | Folders move as units, so `.indd`, `Links` and `Document fonts` never separate |
| Nothing hidden | Every run writes a timestamped log to `<Assets>/_reorg/` |
| Re-running is safe | Items already moved report as "missing" and don't move twice |
| Excel-proof | A semicolon CSV (European Excel) is detected; a mangled header stops the run with a readable message |
| Ambiguity goes to a person | `REVIEW` rows never move; loose files with no rule are reported, not guessed |

## The config file

Everything specific to one library is in a `.psd1` file, not in the script. See [`examples/demo-config.psd1`](examples/demo-config.psd1):
- the roots;
- the target folders;
- where each existing folder goes;
- the filename rules;
- the known duplicates.

**Folder or file?** In `StructureMap`:
- a **folder** ends up **at** `To`, and is merged into it if that folder exists;
- a **file** goes **into** the folder `To`.

## Try it on fake data

```powershell
pwsh -File file-reorg/tests/test-safe-reorg.ps1
```

The test builds a fake library of 31 files, including two InDesign packages, a duplicate, screenshots, an invoice and a file no rule can place. It then runs every phase and checks 25 things:
- the file count is the same before and after;
- packages stayed whole;
- dry runs changed nothing;
- re-running is safe;
- collisions, out-of-bounds paths, nested manifest rows, semicolon CSVs and broken headers are all handled.

## A bug the tests caught

The first version moved each folder **into** its destination, keeping its own name. So "Brand assets/Logos" with destination "Brand/Logos" became **"Brand/Logos/Logos"**. Nothing was lost, and the original test (file counts, no errors) passed, so it went unnoticed. The test here checks *where* things land, not just that nothing was lost.

The real version had not been run yet. Folders now land at their destination and merge into it.

**Lesson:** test the outcome you want, not only the absence of damage.

## Real-world scale

The in-house version was written for a library of about 1,600 files in about 400 folders, roughly 40 GB. It was tested on a rebuilt copy of that exact folder tree before any real use.
