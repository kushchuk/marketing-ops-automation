// =============================================================
// Technical note body finishing (after a Word import)
// Run from: Window > Utilities > Scripts panel in InDesign
//
// Run this AFTER placing the Word doc with Customize Style Import
// mapping (Normal -> body-text, Heading2/3 -> H2/H3/H4 as needed).
//
// What it does (confirmed scope):
//   1. Flags stray Figure N./Table N. captions that got swept into
//      "body-text" by the import mapping, WITHOUT touching real
//      body-text sentences that merely mention a figure/table
//      (e.g. "Figure 8 illustrates..." or "...see Figure 3").
//      Detection requires a period immediately after the number,
//      which only true captions have.
//   2. Italicizes "in vitro", "in vivo", and "E. coli" -- plus the
//      variants in-vitro/invitro, in-vivo/invivo, E.coli -- inside
//      body-text, H2 capital letters, H3 regular letters, and
//      H4 regular letters. Matches the CURRENT font weight of each
//      instance at runtime (regular stays regular-italic, bold
//      stays bold-italic, etc.) rather than assuming one weight per
//      style. Spelling/hyphenation of the source text is never
//      changed -- only italics are applied.
//   3. Applies a 0.5pt black stroke to every table and every
//      graphic frame that contains a placed image/object. Plain
//      filled rectangles with no placed content (e.g. the title
//      background, the highlight box) are untouched by
//      construction, since they don't match "contains a graphic."
//
// Explicitly OUT of scope (untouched by this script): colors,
// master pages, document title, highlight box text/position,
// figure/table caption text & positioning, building/styling tables
// beyond the border, placing images or charts.
//
// This is a v1 draft. InDesign scripting almost always needs one
// iteration pass against the real document -- run it on a COPY of
// the test file first, read the summary dialog, and let's fix
// anything that doesn't match before running it on production docs.
// =============================================================

(function () {

    if (app.documents.length === 0) {
        alert("No document is open. Please open the Technote first.");
        return;
    }

    var doc = app.activeDocument;

    // --- Names of the four in-scope paragraph styles ---
    var STYLE_NAMES = {
        bodyText: "body-text",
        h2: "H2 capital letters",
        h3: "H3 regular letters",
        h4: "H4 regular letters"
    };

    var STROKE_WEIGHT = 0.5; // points
    var STROKE_COLOR_NAME = "[Black]"; // confirmed exact swatch name

    var log = [];
    function logMsg(msg) { log.push(msg); }

    // -----------------------------------------------------------
    // Resolve the four styles up front and bail out clearly if
    // any are missing, rather than failing silently mid-run.
    //
    // Searches recursively through paragraph style GROUPS too --
    // doc.paragraphStyles.itemByName() alone only reliably finds
    // top-level styles, not ones nested inside a folder like
    // "Styles for script".
    // -----------------------------------------------------------
    function findStyleRecursive(container, name) {
        try {
            var direct = container.paragraphStyles.itemByName(name);
            if (direct.isValid) return direct;
        } catch (e) {}

        try {
            var groups = container.paragraphStyleGroups;
            for (var i = 0; i < groups.length; i++) {
                var found = findStyleRecursive(groups[i], name);
                if (found) return found;
            }
        } catch (e) {}

        return null;
    }

    function resolveStyle(name) {
        return findStyleRecursive(doc, name);
    }

    var bodyStyle = resolveStyle(STYLE_NAMES.bodyText);
    var h2Style   = resolveStyle(STYLE_NAMES.h2);
    var h3Style   = resolveStyle(STYLE_NAMES.h3);
    var h4Style   = resolveStyle(STYLE_NAMES.h4);

    var missingStyles = [];
    if (!bodyStyle) missingStyles.push(STYLE_NAMES.bodyText);
    if (!h2Style)   missingStyles.push(STYLE_NAMES.h2);
    if (!h3Style)   missingStyles.push(STYLE_NAMES.h3);
    if (!h4Style)   missingStyles.push(STYLE_NAMES.h4);

    if (missingStyles.length > 0) {
        alert("Cannot find these paragraph styles:\n\n" +
              missingStyles.join("\n") +
              "\n\nCheck the names match exactly (including hyphens/capitalisation), " +
              "then run the script again.");
        return;
    }

    var inScopeStyles = [bodyStyle, h2Style, h3Style, h4Style];
    function isInScopeStyle(para) {
        for (var i = 0; i < inScopeStyles.length; i++) {
            if (para.appliedParagraphStyle === inScopeStyles[i]) return true;
        }
        return false;
    }

    // -----------------------------------------------------------
    // PART 0: Clear local overrides on in-scope paragraphs
    // -----------------------------------------------------------
    // Word's "Preserve Styles and Formatting" import keeps local
    // character-level formatting (e.g. a literal Arial font Word
    // applied directly to the runs) sitting on top of the newly
    // mapped paragraph style. The paragraph style says the brand serif;
    // the local override says Arial; the override wins visually.
    // This forces every in-scope paragraph back to exactly what
    // its named style defines. Must run BEFORE the italic step,
    // or that step would read the wrong (overridden) font.
    function clearOverridesInScope() {
        var clearedCount = 0;
        for (var s = 0; s < doc.stories.length; s++) {
            var paras = doc.stories[s].paragraphs;
            for (var p = 0; p < paras.length; p++) {
                var para = paras[p];
                if (!isInScopeStyle(para)) continue;
                try {
                    para.clearOverrides();
                    clearedCount++;
                } catch (e) {
                    logMsg("Could not clear overrides on a paragraph in story " + s + ": " + e.message);
                }
            }
        }
        return clearedCount;
    }

    // -----------------------------------------------------------
    // PART 1: Flag stray Figure/Table captions sitting in body-text
    // -----------------------------------------------------------
    // Anchored to the START of the paragraph, and requires a period
    // immediately after the number. This is what separates a real
    // caption ("Figure 8.") from body text that begins with or
    // contains a figure/table mention ("Figure 8 illustrates...",
    // "...see Figure 3", "...(Table 2)").
    var CAPTION_PATTERN = /^(Figure|Table)\s+\d+\./i;

    function flagStrayCaptions() {
        var flaggedCount = 0;
        var noStyle = doc.paragraphStyles.item(0); // "[No Paragraph Style]" is always index 0

        for (var s = 0; s < doc.stories.length; s++) {
            var paras = doc.stories[s].paragraphs;
            for (var p = 0; p < paras.length; p++) {
                var para = paras[p];
                try {
                    if (para.appliedParagraphStyle !== bodyStyle) continue;
                    var text = para.contents;
                    if (typeof text === "string" && CAPTION_PATTERN.test(text)) {
                        para.appliedParagraphStyle = noStyle;
                        flaggedCount++;
                    }
                } catch (e) {
                    logMsg("Could not check a paragraph in story " + s + ": " + e.message);
                }
            }
        }
        return flaggedCount;
    }

    // -----------------------------------------------------------
    // PART 2: Italicize in vitro / in vivo / E. coli (+ variants)
    // -----------------------------------------------------------
    // Spaced, hyphenated, and closed-up forms, case-insensitive.
    // Only formatting changes -- spelling/hyphenation is left as-is.
    var LATIN_PATTERNS = [
        /in[\s\-]?vitro/gi,
        /in[\s\-]?vivo/gi,
        /E\.?\s?coli/gi
    ];

    // Given the currently applied font + style name of a run, find
    // the matching italic sibling in the same family. Rather than
    // guessing a naming pattern (which varies: "SemiBold Italic" vs
    // "Semi Bold Italic" vs "SemiBoldItalic"), this enumerates every
    // style actually installed for that family and looks for one
    // that (a) contains "italic" and (b) shares the same weight
    // keyword as the current style -- so it self-adapts to whatever
    // naming convention the brand fonts, or anything else, use on
    // this machine. Returns a STRING identifier ("Family\tStyle"),
    // never a live Font object -- holding onto Font object references
    // across the loop caused an "invalid appliedFont" error in
    // testing, same staleness issue documented in the export script.
    // Returns null (never guesses) if nothing matches.
    var italicFontCache = {};

    function findItalicFont(currentFont, currentStyleName) {
        var family = currentFont.fontFamily;

        if (/italic/i.test(currentStyleName)) {
            return family + "\t" + currentStyleName; // already italic, re-apply as-is
        }

        var cacheKey = family + "|" + currentStyleName;
        if (italicFontCache.hasOwnProperty(cacheKey)) return italicFontCache[cacheKey];

        var weightKeyword = currentStyleName.replace(/\s+/g, "").toLowerCase();
        var isRegular = (weightKeyword === "" || weightKeyword === "regular");

        var bestMatchName = null;
        for (var i = 0; i < app.fonts.length; i++) {
            var f = app.fonts[i];
            try {
                if (f.fontFamily !== family) continue;
                if (f.status !== FontStatus.INSTALLED) continue;
                var styleName = f.fontStyleName.replace(/\s+/g, "").toLowerCase();
                if (styleName.indexOf("italic") === -1) continue;

                if (isRegular) {
                    if (styleName === "italic") {
                        bestMatchName = f.fontFamily + "\t" + f.fontStyleName;
                        break;
                    }
                } else if (styleName.indexOf(weightKeyword) !== -1) {
                    bestMatchName = f.fontFamily + "\t" + f.fontStyleName;
                    break;
                }
            } catch (e) { /* skip problematic font table entries */ }
        }

        italicFontCache[cacheKey] = bestMatchName;
        return bestMatchName;
    }

    function italicizeLatinTerms() {
        var italicizedCount = 0;
        var skippedCount = 0;

        for (var s = 0; s < doc.stories.length; s++) {
            var paras = doc.stories[s].paragraphs;
            for (var p = 0; p < paras.length; p++) {
                var para = paras[p];
                if (!isInScopeStyle(para)) continue;

                var paraText = para.contents;
                if (typeof paraText !== "string") continue;

                for (var pi = 0; pi < LATIN_PATTERNS.length; pi++) {
                    var pattern = LATIN_PATTERNS[pi];
                    pattern.lastIndex = 0;
                    var match;
                    while ((match = pattern.exec(paraText)) !== null) {
                        var startIdx = match.index;
                        var endIdx = startIdx + match[0].length;

                        try {
                            var charRange = para.characters.itemByRange(startIdx, endIdx - 1);
                            var curFont = charRange.appliedFont;
                            var curStyle = charRange.fontStyle;
                            var italicFontName = findItalicFont(curFont, curStyle);

                            if (italicFontName) {
                                charRange.appliedFont = italicFontName;
                                italicizedCount++;
                            } else {
                                logMsg("No italic font found for '" + match[0] + "' (" +
                                       curFont.fontFamily + " / " + curStyle +
                                       ") in story " + s + " -- left unchanged, please check by hand.");
                                skippedCount++;
                            }
                        } catch (e) {
                            logMsg("Error italicizing '" + match[0] + "' in story " + s + ": " + e.message);
                            skippedCount++;
                        }

                        if (pattern.lastIndex === match.index) pattern.lastIndex++;
                    }
                }
            }
        }
        return { italicized: italicizedCount, skipped: skippedCount };
    }

    // -----------------------------------------------------------
    // PART 3: 0.5pt black stroke on tables & placed-graphic frames
    // -----------------------------------------------------------
    function applyBorders() {
        var strokeColor = doc.swatches.itemByName(STROKE_COLOR_NAME);
        if (!strokeColor.isValid) strokeColor = doc.swatches.itemByName("Black");
        if (!strokeColor.isValid) {
            var allSwatchNames = [];
            for (var w = 0; w < doc.swatches.length; w++) {
                try { allSwatchNames.push(doc.swatches[w].name); } catch (e) {}
            }
            logMsg("ERROR: no black swatch found by name. Actual swatches in this document: " +
                   allSwatchNames.join(", ") + ". Borders were not applied.");
            return { frames: 0, tables: 0 };
        }

        var frameCount = 0;
        var tableCount = 0;

        // Graphic frames containing a placed image/object.
        // "allGraphics" only exists/returns content on frame-type
        // items, so this naturally skips plain filled rectangles
        // (title background, highlight box) with no placed
        // content -- no separate exclusion list needed.
        var allItems = doc.allPageItems;
        for (var i = 0; i < allItems.length; i++) {
            var item = allItems[i];
            try {
                if (item.allGraphics && item.allGraphics.length > 0) {
                    item.strokeWeight = STROKE_WEIGHT;
                    item.strokeColor = strokeColor;
                    frameCount++;
                }
            } catch (e) {
                // Item type doesn't support allGraphics (e.g. a line, a group) -- skip silently.
            }
        }

        // Tables: outer border via the boundary cells' edge strokes.
        for (var s = 0; s < doc.stories.length; s++) {
            var tables = doc.stories[s].tables;
            for (var t = 0; t < tables.length; t++) {
                var table = tables[t];
                try {
                    var rowCount = table.rows.length;
                    var colCount = table.columns.length;
                    for (var r = 0; r < rowCount; r++) {
                        for (var c = 0; c < colCount; c++) {
                            var cell = table.rows[r].cells[c];
                            if (r === 0)            cell.topEdgeStrokeWeight = STROKE_WEIGHT;
                            if (r === rowCount - 1) cell.bottomEdgeStrokeWeight = STROKE_WEIGHT;
                            if (c === 0)            cell.leftEdgeStrokeWeight = STROKE_WEIGHT;
                            if (c === colCount - 1) cell.rightEdgeStrokeWeight = STROKE_WEIGHT;
                        }
                    }
                    tableCount++;
                } catch (e) {
                    logMsg("Could not apply border to a table in story " + s + ": " + e.message);
                }
            }
        }

        return { frames: frameCount, tables: tableCount };
    }

    // -----------------------------------------------------------
    // RUN
    // -----------------------------------------------------------
    try {
        app.scriptPreferences.userInteractionLevel = UserInteractionLevels.NEVER_INTERACT;

        var clearedOverrides = clearOverridesInScope();
        var flaggedCaptions = flagStrayCaptions();
        var italicResult = italicizeLatinTerms();
        var borderResult = applyBorders();

        app.scriptPreferences.userInteractionLevel = UserInteractionLevels.INTERACT_WITH_ALL;

        var summary =
            "Done.\n\n" +
            "Paragraphs with overrides cleared: " + clearedOverrides + "\n" +
            "Captions flagged for manual relocation: " + flaggedCaptions + "\n" +
            "Phrases italicized: " + italicResult.italicized + "\n" +
            "Phrases skipped (no italic font found): " + italicResult.skipped + "\n" +
            "Graphic frames bordered: " + borderResult.frames + "\n" +
            "Tables bordered: " + borderResult.tables;

        if (log.length > 0) {
            summary += "\n\n--- Notes ---\n" + log.join("\n");
        }

        alert(summary);

    } catch (e) {
        app.scriptPreferences.userInteractionLevel = UserInteractionLevels.INTERACT_WITH_ALL;
        alert("Script failed:\n" + e.message + "\n\nNo further changes were made after this point.");
    }

})();
