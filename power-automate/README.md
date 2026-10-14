# Power Automate: publish to SharePoint and announce in Teams

One manually triggered cloud flow. It replaces two manual steps: uploading the updated PDF to the shared SharePoint library, and writing the announcement in Teams.

## Inputs at trigger time

| Input | Example | Notes |
|---|---|---|
| Document name (no date) | `Product brochure` | Must match the SharePoint file name exactly |
| Dated folder name | `Product brochure May 2026` | The package folder on the Desktop |
| Document type | `Technical note` or `Brochure / catalog` | A dropdown; decides the SharePoint folder and the link in the message |
| Change summary | `Two figures added, ordering table updated.` | One sentence, written by a person |

## Steps

1. **Get file content** (OneDrive): `/Desktop/<Dated folder name>/<Document name>.pdf`. This is the no-date copy made by `export-pdf-versions.jsx`.
2. **Condition** on the document type.
3. **Update file** (SharePoint) in the matching folder: `Technical notes/` or `Catalogs and brochures/`. *Update* replaces the file in place, so SharePoint keeps the version history and nobody ends up with "Product brochure (1).pdf".
4. **Post message in a chat or channel** (Teams), in the materials-updates channel:

```
<Document name> updated

<Document name> has been updated. <Change summary> The new version is on the intranet and the websites.

Marketing materials on the intranet: <SharePoint library link>
<Technical notes | Product literature> on the website: <website link>
```

The message is posted **as the person running the flow, not as a bot**, so it can be edited afterwards like any other message.

## Decisions

- **One flow, two branches,** rather than two flows. One place to trigger, one place to change.
- **The change summary is written by a person.** An automatic summary from comparing the old and new PDFs was planned. Even then, a person should read it before it goes out, because a layout shift can look like a content change.

## Known limits

- **New documents:** *Update file* needs the file to exist already, so a brand-new document is uploaded by hand once; every later update goes through the flow.
- **OneDrive sync:** let OneDrive finish syncing before triggering. The flow reads the cloud copy, so triggering too early publishes the previous version.
- **Document types:** a document that is neither type is uploaded by hand.

## Planned, not built

- Also upload the whole InDesign package to an archive library. SharePoint doesn't accept folder uploads from a flow, so each file needs its own upload in a loop.
- Upload to the two websites. This depends on API access to the CMS.
