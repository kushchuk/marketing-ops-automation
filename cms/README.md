# page_tool.py: edit a CMS page without retyping it

## Why it exists

Long CMS pages, such as a list of conference posters or publications, get edited by pasting the page's HTML into an AI chat and asking for a change. The reply is the whole page, retyped.

On one such edit the reply was **cut off two-thirds of the way through, mid-link**. Pasting it back would have deleted most of the page. The complete-looking reply for the second website couldn't be proven identical either: retyped text is regenerated character by character, and on a long page with every link repeated three times, a silent change is easy to miss.

Two rules came out of that:
1. **Never retype a page.** A script edits the saved file's bytes; only the new or changed snippet is written by hand, and it is short enough to check.
2. **A pasted page is not a file.** Save the page as a `.txt` or `.html` file and work on the file.

## The commands

| Command | What it does |
|---|---|
| `inventory FILE` | Lists headings and bold labels in page order, links, editor debris, and things that need a human look: duplicate labels, the same file under two titles, unbalanced tags |
| `apply FILE --plan PLAN.json --out OUT` | Applies exact edits: insert before or after, replace, delete, replace a range. Each anchor must be found exactly as many times as expected, or it **stops and writes nothing** |
| `strip-debris FILE --out OUT` | Removes invisible editor leftovers (`data-mce-href`, `title="Link: …"`, empty tags). It refuses if the visible text or any visible link would change |
| `show FILE TEXT` | Prints every occurrence of TEXT with context, to find a safe anchor |
| `verify ORIGINAL FINAL` | Proves what changed: changed spans, links added or removed, labels, a word count and tag balance |

`apply` runs `verify` automatically.

## Try it

```bash
python3 cms/page_tool.py inventory cms/samples/posters_page.html
python3 cms/page_tool.py apply cms/samples/posters_page.html --plan cms/samples/add_new_event.json --out edited.html
python3 cms/page_tool.py strip-debris cms/samples/posters_page.html --out clean.html
```

The verification after `apply` on the sample ends:

```
Visible links: 5 -> 6
  Removed links: none
  Added links:
    + Long-term stability of a reference material  [https://www.example.com/files/poster-e-2026.pdf]
Labels: 4 -> 5
```

The inventory also points out the planted problems in the sample: a duplicated event block and a link with no visible text.

## Details that matter

- **Encoding:** the file is read as UTF-8. If it isn't UTF-8, it is read as Windows-1252 with a warning.
- **Line endings and BOM:** Windows line endings and a byte-order mark are kept exactly as they were.
- **Dependencies:** standard library only.
- **Tests:** `python3 -m unittest discover cms/tests`.

## How to save a page from the CMS (for non-developers)

1. Open the page in the CMS and switch to the **HTML / code view**.
2. Click in the code, press **Ctrl+A**, then **Ctrl+C**.
3. Open **Notepad**, paste with **Ctrl+V**.
4. **File → Save as**, name it e.g. `posters_page.txt`, with **Encoding: UTF-8**.
