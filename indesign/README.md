# InDesign scripts

Five ExtendScript (`.jsx`) scripts, run from InDesign's Scripts panel. They are the versions in use, with company names and paths replaced by examples.

## Install (once)

1. In InDesign: **Window → Utilities → Scripts**.
2. In the Scripts panel, right-click **User** → **Reveal in Explorer** (Finder on a Mac).
3. Copy the `.jsx` files into that folder.
4. They appear under **User**. Double-click one to run it.

## The scripts

### `export-pdf-versions.jsx`: four PDFs in one click
Run it on a finished, packaged document. It:
1. exports a **print PDF** with marks and bleed (`_crops`);
2. exports a **light web PDF** (`_small`);
3. exports a **high-quality web PDF** (`_small_high`);
4. exports a **no-date copy** for SharePoint (`Product brochure.pdf` from `Product brochure May 2026.indd`), so the SharePoint file keeps one name and its version history;
5. removes the leftover `.idml` markup file from the package folder;
6. opens every PDF in the folder for visual checking.

**Needs** three PDF presets with these exact names: `Print_with_bleed_and_marks`, `_small for web`, `[High Quality Print]`. Change the names at the top of the script to match yours.

**Safety:**
- It asks before saving unsaved changes.
- It lists the files it will create and delete, and waits for OK.
- If a preset is missing, it stops before creating anything.
- If an export fails, it stops and deletes nothing.

**Assumes** the file is named `Name Month Year` (e.g. `Product brochure May 2026`). If not, the no-date copy keeps the date, and nothing else breaks.

### `move-to-published.jsx`: file the package folder
After visual checking, it saves and closes the document and writes a one-click `.bat` file to the Desktop. The batch file moves the package folder to the next workflow folder and then deletes itself.

**Why a batch file:**
- On locked-down corporate Windows, InDesign can't reliably start a move itself, so the person double-clicks the batch file.
- ExtendScript's `Folder.name` encodes spaces as `%20`, and a batch file reads `%2` as an empty argument, turning every space into a zero. The script uses `Folder.fsName` instead.

**Setting:** the destination folder near the top of the script. The deployed version had the full path typed in; set yours there.

**Safety:** it stops if the destination is missing or already holds a folder with the same name.

### `technote-body-finishing.jsx`: clean up after a Word import
Scientists send Word files with their own formatting. After placing one with style mapping, this script:
1. **clears Word's leftover local formatting** on the body and heading paragraphs, so the template's styles win;
2. **flags stray captions:** a "Figure 3." or "Table 2." paragraph that landed in the body style is set to no style, so it stands out. A sentence that merely mentions a figure is left alone: only a real caption has a period right after the number;
3. **italicises *in vitro*, *in vivo* and *E. coli*** (and their spelling variants), in the weight the text already has: bold stays bold italic. It looks the italic up among the fonts actually installed, and if none matches, it reports the phrase instead of guessing;
4. **puts a 0.5 pt black stroke** on every table and every frame with a placed image.

**Needs** the paragraph style names set at the top. It finds them even inside style groups.

**Out of scope on purpose:** colours, master pages, titles, caption text and position, building tables, placing images. It reports a summary of everything it did.

### `reference-formatting.jsx`: reference list to house style
Select the reference list and run it. It applies a regular character style to each reference, then bolds the first one or two personal authors and sets *et al.* in bold italic. It recognises organisation authors ("World Health Organization.") and typed numbering, and skips the "References" heading.

**Needs** three character styles in one style group; the names are at the top of the script.

### `business-card-format-sync.jsx`: bring old cards in line with the template
1. Pick the up-to-date card as the template.
2. Pick any number of older card files.
3. For each field (name, title, email, phone labels, phone numbers), the script copies the template's font, style, size and capitals onto the old cards, then saves and closes each one.

Fields are found by pattern, not by line position, so blank spacer lines and one- or two-line titles don't matter.

**The only text it ever changes** is a degree after the name, and only to a canonical form from a fixed list ("Ph.D." → "PhD"). Anything not on the list is reported, not changed.

**Safety:**
- Text changes and formatting warnings are reported separately.
- A file whose structure it can't identify is skipped and reported.
- Back up the folder first: it saves files as it goes.

## Why these and not more

Each script takes over a step that is mechanical and was easy to get slightly wrong by hand. **Visual checking of every PDF stays human,** on purpose.
