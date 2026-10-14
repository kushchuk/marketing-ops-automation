// =============================================================
// PDF export: four versions in one click
// Run from: Window > Utilities > Scripts panel in InDesign
//
// What it does:
//   1. Exports _crops PDF       (print quality, bleed + marks)
//   2. Exports _small PDF       (web, lightweight)
//   3. Exports _small_high PDF  (high quality, no marks, with date)
//   4. Exports clean PDF        (same quality, no date — for SharePoint)
//   5. Deletes the .idml Markup Document from the Package folder
//   6. Opens every PDF currently in the Package folder for review
//      (not just the four just created — this also surfaces older
//      test PDFs sitting in the same folder, spaced out so Acrobat
//      has time to launch each one without dropping any)
// =============================================================

(function() {

    // --- SAFETY: make sure a document is open ---
    if (app.documents.length === 0) {
        alert("No document is open. Please open your InDesign package file first.");
        exit();
    }

    var doc = app.activeDocument;

    // --- SAFETY: warn about unsaved changes ---
    if (doc.modified) {
        if (!confirm("The document has unsaved changes. Save now before exporting?")) {
            exit();
        }
        doc.save();
    }

    // --- Get the document name and folder ---
    var docFile   = File(doc.fullName);
    var docFolder = docFile.parent;

    // docName = full name e.g. "Infectious Diseases Brochure May 2026"
    var docName   = doc.name.replace(/\.indd$/i, "");

    // nameWithoutDate = strips " Month Year" from the end
    // e.g. "Infectious Diseases Brochure May 2026" -> "Infectious Diseases Brochure"
    var nameWithoutDate = docName.replace(
        /\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}$/i,
        ""
    );

    // --- Build the four output file paths ---
    var pdfCrops          = File(docFolder + "/" + docName + "_crops.pdf");
    var pdfSmall          = File(docFolder + "/" + docName + "_small.pdf");
    var pdfSmallHigh      = File(docFolder + "/" + docName + "_small_high.pdf");
    var pdfSmallHighClean = File(docFolder + "/" + nameWithoutDate + ".pdf");

    // --- Find a preset by its exact name ---
    function findPreset(name) {
        for (var i = 0; i < app.pdfExportPresets.length; i++) {
            if (app.pdfExportPresets[i].name === name) {
                return app.pdfExportPresets[i];
            }
        }
        return null;
    }

    var presetCrops     = findPreset("Print_with_bleed_and_marks");
    var presetSmall     = findPreset("_small for web");
    var presetSmallHigh = findPreset("[High Quality Print]");

    // --- Check all presets were found ---
    var missing = [];
    if (!presetCrops)     missing.push("Print_with_bleed_and_marks");
    if (!presetSmall)     missing.push("_small for web");
    if (!presetSmallHigh) missing.push("[High Quality Print]");

    if (missing.length > 0) {
        alert("Cannot find these export presets:\n\n" +
              missing.join("\n") +
              "\n\nCheck that the names match exactly (including capitalisation and spaces).");
        exit();
    }

    // --- Show confirmation summary before doing anything ---
    var confirmMsg =
        "Ready to export from:\n" +
        docFolder.fsName + "\n\n" +
        "Will CREATE:\n" +
        "  \u2022 " + docName + "_crops.pdf\n" +
        "  \u2022 " + docName + "_small.pdf\n" +
        "  \u2022 " + docName + "_small_high.pdf\n" +
        "  \u2022 " + nameWithoutDate + ".pdf  \u2190 no date (for SharePoint)\n\n" +
        "Will DELETE:\n" +
        "  \u2022 " + docName + ".idml\n\n" +
        "Will then OPEN every PDF found in this folder for review.\n\n" +
        "Proceed?";

    if (!confirm(confirmMsg)) {
        exit();
    }

    // --- Run the four exports ---
    try {
        app.scriptPreferences.userInteractionLevel = UserInteractionLevels.NEVER_INTERACT;

        doc.exportFile(ExportFormat.PDF_TYPE, pdfCrops,          false, presetCrops);
        doc.exportFile(ExportFormat.PDF_TYPE, pdfSmall,          false, presetSmall);
        doc.exportFile(ExportFormat.PDF_TYPE, pdfSmallHigh,      false, presetSmallHigh);
        doc.exportFile(ExportFormat.PDF_TYPE, pdfSmallHighClean, false, presetSmallHigh);

        app.scriptPreferences.userInteractionLevel = UserInteractionLevels.INTERACT_WITH_ALL;

    } catch(e) {
        app.scriptPreferences.userInteractionLevel = UserInteractionLevels.INTERACT_WITH_ALL;
        alert("Export failed:\n" + e.message + "\n\nNo files have been deleted.");
        exit();
    }

    // --- Delete the .idml Markup Document ---
    var idmlFile    = File(docFolder + "/" + docName + ".idml");
    var idmlDeleted = false;

    if (idmlFile.exists) {
        idmlFile.remove();
        idmlDeleted = true;
    }

    // --- Open every PDF currently in the Package folder ---
    // Scanning the folder (rather than just the four we exported) means
    // any older PDFs left over from previous test runs also get opened,
    // matching what the user actually wants to review.
    //
    // A short pause between each execute() call gives Acrobat time to
    // start launching before the next file is handed to it — firing
    // several execute() calls back-to-back can cause some to get
    // silently dropped.
    var allPdfs = docFolder.getFiles("*.pdf");
    var openFailures = [];

    for (var i = 0; i < allPdfs.length; i++) {
        var pdfFile = allPdfs[i];
        try {
            var opened = pdfFile.execute();
            if (!opened) {
                openFailures.push(pdfFile.name);
            }
        } catch (e) {
            openFailures.push(pdfFile.name);
        }
        // Pause between opens so Acrobat isn't handed several files at once
        $.sleep(800);
    }

    // --- Done ---
    var doneMsg =
        "\u2713 Export complete!\n\n" +
        "Created:\n" +
        "  \u2022 " + docName + "_crops.pdf\n" +
        "  \u2022 " + docName + "_small.pdf\n" +
        "  \u2022 " + docName + "_small_high.pdf\n" +
        "  \u2022 " + nameWithoutDate + ".pdf\n\n" +
        (idmlDeleted
            ? "\u2713 Markup file (.idml) deleted."
            : "\u26A0 .idml file not found \u2014 may already have been deleted.") +
        "\n\nOpened " + (allPdfs.length - openFailures.length) + " of " + allPdfs.length + " PDF(s) found in the folder.";

    if (openFailures.length > 0) {
        doneMsg += "\n\n\u26A0 Could not auto-open:\n  \u2022 " + openFailures.join("\n  \u2022 ") +
                   "\n\nOpen these manually to QA.";
    }

    alert(doneMsg);

})();
