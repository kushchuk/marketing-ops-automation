// =============================================================
// Business card formatting sync (v5)
//
// What it does:
//   1. Asks you to select a TEMPLATE business card file (the
//      correct, up-to-date one).
//   2. Reads the formatting (font family, font style, size, and
//      All Caps setting) used for each field on the template:
//      Name, Title-block, Email, Tel./Mob. labels, and phone
//      numbers.
//   3. Asks you to select one or more OLDER business card files.
//   4. For each file, standardizes any known degree abbreviation
//      found after the last comma on the Name line (see DEGREE
//      TEXT FIX below) - the ONLY text content this script ever
//      touches.
//   5. Applies the template's formatting to the matching fields
//      on each selected file.
//   6. Saves and closes each updated file, then shows a summary
//      report of what happened - TEXT CHANGES and FORMATTING
//      WARNINGS are always reported separately for auditability.
//
// NOT IN SCOPE: color/swatch is left untouched on target files -
// each file keeps whatever color it already has.
//
// Card structure assumed (page 1 only - page 2/back is untouched):
//   First non-blank line   -> Name (may end with ", DEGREE")
//   Next non-blank line(s)
//   before Email           -> Title-block (1 line, OR 2 lines:
//                             Regions then Job title - both get
//                             the same format)
//   Next non-blank line
//   with "@"                -> Email
//   Next non-blank line
//   starting with "Tel."    -> Tel./Mob. line. "Tel." and "Mob."
//                             get one format; the phone numbers
//                             (and the "*" separator, if present)
//                             get another.
//
// Fields are identified by PATTERN, not fixed line position, so
// blank/spacer paragraphs anywhere in the frame are automatically
// ignored, and the 1-line vs 2-line title case is handled without
// any extra configuration.
//
// -------------------------------------------------------------
// DEGREE TEXT FIX (the only text-content edit this script makes)
// -------------------------------------------------------------
// If the Name line contains a comma, the text after the LAST comma
// is checked against a fixed whitelist of known degree abbreviations
// (case/period/spacing-insensitive matching, but must match the
// WHOLE suffix exactly - no partial matches):
//
//     PhD, MSc, BSc, MA, BA, MD, MBA   (canonical form: no periods)
//
// If the suffix matches one of these, it is rewritten to the
// canonical spelling (e.g. "Ph.D." -> "PhD", "M.Sc" -> "MSc").
// If the suffix does NOT match any whitelist entry (e.g. a
// degree+field combination like "B.Sc.Bioengineering"), it is
// left completely untouched and flagged in the report for manual
// review - the script never guesses at unlisted text.
// -------------------------------------------------------------
//
// v5 CHANGES:
//   - Fixed font family extraction for Tel./Mob. label and Phone
//     number: .appliedFont.fontFamily was silently returning nothing
//     when read directly off a characters.itemByRange() collection,
//     causing the literal text "undefined" to be applied as a font
//     name. Now reads font info from a single concrete Character at
//     a known position within that range instead.
//   - doc.close(SaveOptions.NO) changed to doc.close(SaveOptions.YES)
//     as a safety net, so the close step itself guarantees nothing
//     pending is discarded regardless of save() timing.
//
// v4 CHANGES:
//   - Added the DEGREE TEXT FIX described above.
//   - All prior v3 fixes retained: blank-paragraph filtering for
//     field identification, and explicit String()/Number()
//     conversion of every extracted formatting value so nothing
//     stays tied to the (closed) template document.
//
// SAFETY: Other than the narrowly-scoped degree fix above, this
// script only ever reads/writes character-level FORMATTING
// properties. It never edits, inserts, or deletes any other text.
// If it can't confidently identify a file's structure, it skips
// that file and reports it rather than guessing.
//
// BEFORE RUNNING: back up the folder containing your business
// card files. This script saves and closes each file it updates
// automatically.
// =============================================================

(function () {

    // ---- Helper: find the main content text frame on page 1 ----
    function getMainFrame(doc) {
        var page1 = doc.pages[0];
        var candidate = null;
        var maxParas = 0;
        for (var i = 0; i < page1.textFrames.length; i++) {
            var tf = page1.textFrames[i];
            var count = tf.paragraphs.length;
            if (count > maxParas) {
                maxParas = count;
                candidate = tf;
            }
        }
        if (candidate && maxParas >= 4) return candidate;
        return null;
    }

    // ---- Helper: is a paragraph blank/whitespace-only? ----
    function isBlank(paragraph) {
        var text = paragraph.contents;
        return text.replace(/[\s\r\n]/g, "").length === 0;
    }

    // ---- Helper: classify paragraph indices by pattern ----
    function classify(paragraphs) {
        var contentIndices = [];
        for (var i = 0; i < paragraphs.length; i++) {
            if (!isBlank(paragraphs[i])) {
                contentIndices.push(i);
            }
        }

        if (contentIndices.length < 4) return null;

        var nameIndex = contentIndices[0];

        var emailIndex = -1;
        var telIndex = -1;
        for (var k = 1; k < contentIndices.length; k++) {
            var origIdx = contentIndices[k];
            var t = paragraphs[origIdx].contents;
            if (emailIndex === -1 && t.indexOf("@") !== -1) {
                emailIndex = origIdx;
            }
            if (/^Tel\./.test(t)) {
                telIndex = origIdx;
            }
        }

        if (emailIndex === -1 || telIndex === -1 || telIndex <= emailIndex) {
            return null;
        }

        var titleIndices = [];
        for (var m = 0; m < contentIndices.length; m++) {
            var idx = contentIndices[m];
            if (idx > nameIndex && idx < emailIndex) {
                titleIndices.push(idx);
            }
        }

        if (titleIndices.length === 0) return null;

        return {
            nameIndex: nameIndex,
            titleIndices: titleIndices,
            emailIndex: emailIndex,
            telIndex: telIndex
        };
    }

    // ---- Helper: fix known degree abbreviations after the last
    // ---- comma on the Name line. This is the ONLY text-content
    // ---- edit this script ever makes, and it only ever touches
    // ---- text that exactly matches a whitelisted degree.
    function fixDegreeText(namePara, textChanges) {
        var whitelist = [
            { pattern: /^Ph\.?\s?D\.?$/i, canonical: "PhD" },
            { pattern: /^M\.?\s?B\.?\s?A\.?$/i, canonical: "MBA" },
            { pattern: /^M\.?\s?Sc\.?$/i, canonical: "MSc" },
            { pattern: /^B\.?\s?Sc\.?$/i, canonical: "BSc" },
            { pattern: /^M\.?\s?A\.?$/i, canonical: "MA" },
            { pattern: /^B\.?\s?A\.?$/i, canonical: "BA" },
            { pattern: /^M\.?\s?D\.?$/i, canonical: "MD" }
        ];

        var text = namePara.contents;
        var lastComma = text.lastIndexOf(",");
        if (lastComma === -1) return;

        var afterComma = text.substring(lastComma + 1);
        var leadingWs = afterComma.length - afterComma.replace(/^\s+/, "").length;
        var suffixTrimmed = afterComma.replace(/^\s+|\s+$/g, "");

        if (suffixTrimmed.length === 0) return;

        var suffixStartIndex = lastComma + 1 + leadingWs;
        var suffixEndIndex = suffixStartIndex + suffixTrimmed.length - 1;

        var matchedEntry = null;
        for (var i = 0; i < whitelist.length; i++) {
            if (whitelist[i].pattern.test(suffixTrimmed)) {
                matchedEntry = whitelist[i];
                break;
            }
        }

        if (!matchedEntry) {
            textChanges.push("Unrecognized credential text ('" + suffixTrimmed + "') - left unchanged, please verify manually.");
            return;
        }

        if (suffixTrimmed === matchedEntry.canonical) {
            return; // already correct
        }

        try {
            namePara.characters.itemByRange(suffixStartIndex, suffixEndIndex).contents = matchedEntry.canonical;
            textChanges.push("Degree text updated: '" + suffixTrimmed + "' -> '" + matchedEntry.canonical + "'");
        } catch (e) {
            textChanges.push("Could not update degree text ('" + suffixTrimmed + "') - " + e.message);
        }
    }

    // ---- Helper: map a stringified Capitalization value back to
    // ---- the real enum, since the enum itself goes stale once the
    // ---- source document closes.
    function capitalizationFromName(name) {
        switch (String(name)) {
            case "ALL_CAPS": return Capitalization.ALL_CAPS;
            case "SMALL_CAPS": return Capitalization.SMALL_CAPS;
            case "ALL_SMALL_CAPS": return Capitalization.ALL_SMALL_CAPS;
            case "CAP_TO_SMALL_CAP": return Capitalization.CAP_TO_SMALL_CAP;
            case "NORMAL": return Capitalization.NORMAL;
            default: return Capitalization.NORMAL;
        }
    }

    // ---- Helper: extract formatting from a text range ----
    function extractFormat(range) {
        var familyName, styleName, size, capName;

        try { familyName = String(range.appliedFont.fontFamily); }
        catch (e) { familyName = undefined; }

        try { styleName = String(range.fontStyle); }
        catch (e) { styleName = undefined; }

        try { size = Number(range.pointSize); }
        catch (e) { size = undefined; }

        try { capName = String(range.capitalization); }
        catch (e) { capName = undefined; }

        return {
            fontFamily: familyName,
            fontStyle: styleName,
            pointSize: size,
            capitalizationName: capName
        };
    }

    // ---- Helper: apply formatting to a text range ----
    function applyFormat(range, format, warnings, label) {
        if (format.fontFamily) {
            try {
                range.appliedFont = format.fontFamily;
            } catch (e) {
                warnings.push(label + ": could not set font family ('" + format.fontFamily + "') - " + e.message);
            }
        } else {
            warnings.push(label + ": template font family was not readable - font not updated.");
        }

        if (format.fontStyle) {
            try {
                range.fontStyle = format.fontStyle;
            } catch (e) {
                warnings.push(label + ": could not set font style ('" + format.fontStyle + "') - " + e.message);
            }
        } else {
            warnings.push(label + ": template font style was not readable - style not updated.");
        }

        if (format.pointSize !== undefined && !isNaN(format.pointSize)) {
            try {
                range.pointSize = format.pointSize;
            } catch (e) {
                warnings.push(label + ": could not set point size (" + format.pointSize + ") - " + e.message);
            }
        } else {
            warnings.push(label + ": template point size was not readable - size not updated.");
        }

        if (format.capitalizationName) {
            try {
                range.capitalization = capitalizationFromName(format.capitalizationName);
            } catch (e) {
                warnings.push(label + ": could not set All Caps setting - " + e.message);
            }
        } else {
            warnings.push(label + ": template All Caps setting was not readable - not updated.");
        }
    }

    // ---- Helper: split the Tel./Mob. line into label vs number ranges ----
    function getTelLineRanges(paragraph) {
        var text = paragraph.contents;
        var labelPattern = /Tel\.|Mob\./g;
        var labelSpans = [];
        var match;

        while ((match = labelPattern.exec(text)) !== null) {
            labelSpans.push({ start: match.index, end: match.index + match[0].length });
        }

        if (labelSpans.length === 0) return null;

        var numberSpans = [];
        var cursor = 0;
        for (var i = 0; i < labelSpans.length; i++) {
            if (labelSpans[i].start > cursor) {
                numberSpans.push({ start: cursor, end: labelSpans[i].start });
            }
            cursor = labelSpans[i].end;
        }
        if (cursor < text.length) {
            numberSpans.push({ start: cursor, end: text.length });
        }

        function toRange(span) {
            return paragraph.characters.itemByRange(span.start, span.end - 1);
        }

        var ranges = { labels: [], numbers: [], labelSpans: labelSpans, numberSpans: numberSpans };
        for (var l = 0; l < labelSpans.length; l++) ranges.labels.push(toRange(labelSpans[l]));
        for (var n = 0; n < numberSpans.length; n++) ranges.numbers.push(toRange(numberSpans[n]));

        return ranges;
    }

    // =========================================================
    // STEP 1 - Read formatting from the template file
    // =========================================================

    var templateFile = File.openDialog(
        "Select the TEMPLATE business card file (the correct, up-to-date one)",
        "*.indd"
    );
    if (!templateFile) {
        alert("No template selected. Exiting.");
        return;
    }

    var templateDoc = app.open(templateFile);

    var templateFrame = getMainFrame(templateDoc);
    if (!templateFrame) {
        alert("Could not find the main content frame on page 1 of the template.\nExiting - nothing was changed.");
        templateDoc.close(SaveOptions.NO);
        return;
    }

    var templateClassified = classify(templateFrame.paragraphs);
    if (!templateClassified) {
        alert("Could not identify the Name / Title / Email / Tel. structure in the template.\nExiting - nothing was changed.");
        templateDoc.close(SaveOptions.NO);
        return;
    }

    var nameFormat = extractFormat(templateFrame.paragraphs[templateClassified.nameIndex]);
    var titleFormat = extractFormat(templateFrame.paragraphs[templateClassified.titleIndices[0]]);
    var emailFormat = extractFormat(templateFrame.paragraphs[templateClassified.emailIndex]);

    var templateTelRanges = getTelLineRanges(templateFrame.paragraphs[templateClassified.telIndex]);
    if (!templateTelRanges || templateTelRanges.labels.length === 0 || templateTelRanges.numbers.length === 0) {
        alert("Could not parse the Tel./Mob. line structure in the template.\nExiting - nothing was changed.");
        templateDoc.close(SaveOptions.NO);
        return;
    }

    // Read font info from a single, concrete character at a known
    // position rather than the itemByRange() collection itself -
    // .appliedFont.fontFamily was found to silently return nothing
    // when read directly off that kind of multi-character range.
    var telParagraphForExtraction = templateFrame.paragraphs[templateClassified.telIndex];
    var labelFormat = extractFormat(telParagraphForExtraction.characters[templateTelRanges.labelSpans[0].start]);
    var numberFormat = extractFormat(telParagraphForExtraction.characters[templateTelRanges.numberSpans[0].start]);

    templateDoc.close(SaveOptions.NO);

    // =========================================================
    // STEP 2 - Select the older cards to update
    // =========================================================

    var targetFiles = File.openDialog(
        "Select the OLDER business card files to update (you can select multiple)",
        "*.indd",
        true
    );
    if (!targetFiles || targetFiles.length === 0) {
        alert("No files selected. Exiting - nothing was changed.");
        return;
    }

    var report = [];

    for (var f = 0; f < targetFiles.length; f++) {
        var warnings = [];
        var textChanges = [];
        var fileName = targetFiles[f].name;
        var doc;

        try {
            doc = app.open(targetFiles[f]);
        } catch (e) {
            report.push(fileName + ": FAILED TO OPEN - " + e.message);
            continue;
        }

        var frame = getMainFrame(doc);
        if (!frame) {
            report.push(fileName + ": SKIPPED - could not find the main content frame on page 1. Please check manually.");
            doc.close(SaveOptions.NO);
            continue;
        }

        var classified = classify(frame.paragraphs);
        if (!classified) {
            report.push(fileName + ": SKIPPED - could not identify Name/Title/Email/Tel. structure. Please check manually.");
            doc.close(SaveOptions.NO);
            continue;
        }

        // Degree text fix runs BEFORE formatting, so the corrected
        // text ends up with the correct formatting applied to it.
        fixDegreeText(frame.paragraphs[classified.nameIndex], textChanges);

        applyFormat(frame.paragraphs[classified.nameIndex], nameFormat, warnings, "Name");

        for (var t = 0; t < classified.titleIndices.length; t++) {
            applyFormat(frame.paragraphs[classified.titleIndices[t]], titleFormat, warnings, "Title line " + (t + 1));
        }

        applyFormat(frame.paragraphs[classified.emailIndex], emailFormat, warnings, "Email");

        var telRanges = getTelLineRanges(frame.paragraphs[classified.telIndex]);
        if (!telRanges || telRanges.labels.length === 0 || telRanges.numbers.length === 0) {
            warnings.push("Tel./Mob. line - could not parse label/number structure. Left unchanged.");
        } else {
            for (var li = 0; li < telRanges.labels.length; li++) {
                applyFormat(telRanges.labels[li], labelFormat, warnings, "Tel./Mob. label");
            }
            for (var ni = 0; ni < telRanges.numbers.length; ni++) {
                applyFormat(telRanges.numbers[ni], numberFormat, warnings, "Phone number");
            }
        }

        try {
            doc.save();
        } catch (e) {
            warnings.push("Save failed: " + e.message);
        }
        doc.close(SaveOptions.YES);

        var entry = fileName + ":";
        if (textChanges.length > 0) {
            entry += "\n   TEXT CHANGES -\n      " + textChanges.join("\n      ");
        }
        if (warnings.length > 0) {
            entry += "\n   FORMATTING WARNINGS -\n      " + warnings.join("\n      ");
        }
        if (textChanges.length === 0 && warnings.length === 0) {
            entry += " Updated successfully, no issues.";
        }
        report.push(entry);
    }

    alert("Business card formatting sync complete.\n\n" + report.join("\n\n"));

})();
