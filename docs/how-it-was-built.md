# How it was built

## Roles

| I did | Claude (Anthropic) did, under my direction |
|---|---|
| Mapped the manual publishing workflow, step by step | Proposed which steps could be scripted and in what order |
| Decided what to automate and what stays human (visual QA, filing decisions) | Wrote the InDesign scripts, the flow design, the page tool and the reorganization script |
| Set the safety rules before any script touched shared folders | Built the safety rules into each script |
| Tested each script on real documents and deployed it | Diagnosed platform quirks and fixed them |
| Set the house rules the scripts apply (italics, reference style, card formatting) | Wrote the tests and generalized everything for this repository |

## Platform quirks worth knowing

- **ExtendScript `Folder.name` is URI-encoded.** A space becomes `%20`, and a batch file reads `%2` as an empty argument plus "0". Use `Folder.fsName` for anything going to the shell.
- **`itemByName()` doesn't look inside style groups.** Search the groups recursively.
- **Some InDesign properties go stale.** A font family read off a character range can come back empty. Read it from one concrete character, and turn values into plain strings and numbers before the source document closes.
- **Word imports keep local formatting** on top of the mapped styles. Clear overrides first, or the next step reads the wrong font.
- **The CMS editor sanitizes on view, not on save.** Inline styles survive if the HTML is pasted in code view and saved immediately; opening the rich-text view strips them.
- **European Excel saves CSV with semicolons.** Detect the delimiter instead of assuming one.

## Working method

1. Write the safety rules first.
2. Build the smallest useful script.
3. Test it on a copy, then on one real document.
4. Fix, and record why in the script's header comment, so the next person knows what each odd-looking line protects against.
