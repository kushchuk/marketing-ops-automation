# Results, honestly

| What | Result |
|---|---|
| InDesign scripts | Five scripts **deployed and in use** |
| Power Automate flow | **Live:** SharePoint updated in place, announcement posted |
| Page editing tool | **In use** for long CMS pages; every edit verified |
| Asset reorganisation | **Designed and tested** on a full replica of the library; **not yet run** on the real folders |
| Time per document update | **Not much shorter yet** |

## Why "not much faster" is still worth it

The scripts take over steps that are mechanical and easy to get slightly wrong:
- a preset picked wrongly;
- a date left in a SharePoint file name, which breaks the version history;
- an *in vitro* left upright;
- one business card out of line with the rest.

What they buy is **consistency, fewer slips and less to keep in your head**, not hours.

That's also how I'd pitch automation like this internally: on error rates and cognitive load, not on inflated time savings.

## What would make it faster

- **Uploading to the websites** is the biggest remaining manual step per document. It waits on API access to the CMS.
- **A change summary drafted from the old and new PDF.** Text extraction plus an image count, read by a person before posting.
- **Moving the archive copies on the shared drive** with the same safety rules as `safe-reorg.ps1`.
