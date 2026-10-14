#target "InDesign"
// Reference list formatting: first authors bold, "et al." bold italic.
// Select the reference list text frame (or text), then run.
// The three character styles below must exist in the named style group.

(function () {
    if (app.documents.length === 0) {
        alert("Open an InDesign document first.");
        return;
    }

    var doc = app.activeDocument;

    if (app.selection.length === 0) {
        alert("Select the references text frame or the reference text first.");
        return;
    }

    /*
        Character Style Group and Character Style names.
        These must match your InDesign document exactly.
    */

    var STYLE_GROUP_NAME = "References 07/2026 script";

    var REGULAR_STYLE_NAME = "Reference Regular";
    var ETAL_STYLE_NAME = "Reference Et Al Bold Italic";
    var AUTHOR_STYLE_NAME = "Reference Author Bold";

    function getCharacterStyleFromGroup(groupName, styleName) {
        var group = doc.characterStyleGroups.itemByName(groupName);

        if (!group.isValid) {
            alert(
                "Missing Character Style group: " + groupName + "\n\n" +
                "Check that the group exists under Window > Styles > Character Styles."
            );
            throw new Error("Missing character style group: " + groupName);
        }

        var style = group.characterStyles.itemByName(styleName);

        if (!style.isValid) {
            alert(
                "Missing Character Style inside '" + groupName + "': " + styleName
            );
            throw new Error("Missing character style: " + styleName);
        }

        return style;
    }

    var regularStyle = getCharacterStyleFromGroup(STYLE_GROUP_NAME, REGULAR_STYLE_NAME);
    var etalStyle = getCharacterStyleFromGroup(STYLE_GROUP_NAME, ETAL_STYLE_NAME);
    var authorStyle = getCharacterStyleFromGroup(STYLE_GROUP_NAME, AUTHOR_STYLE_NAME);

    function getTextFromSelection(sel) {
        var item = sel[0];

        if (item.constructor.name === "TextFrame") {
            return item.parentStory;
        }

        if (
            item.constructor.name === "Text" ||
            item.constructor.name === "Paragraph" ||
            item.constructor.name === "InsertionPoint" ||
            item.hasOwnProperty("paragraphs")
        ) {
            return item;
        }

        alert("Please select a text frame or text range.");
        throw new Error("Invalid selection.");
    }

    function trimText(text) {
        return text.replace(/^\s+|\s+$/g, "");
    }

    function isLikelyHeading(text) {
        var clean = trimText(text.replace(/\r$/, ""));

        if (clean === "") {
            return true;
        }

        /*
            Skip the References heading if it is included in the selected text frame.
            This keeps the heading unchanged.
        */
        if (/^references$/i.test(clean)) {
            return true;
        }

        return false;
    }

    function getTypedNumberingLength(text) {
        /*
            Handles typed numbering such as:
            1. Reference text
            2) Reference text

            If you are using InDesign automatic numbering, the visible number is not
            normal paragraph text, so this usually returns 0, which is fine.
        */
        var match = text.match(/^\s*\d+[\.\)]\s*/);
        return match ? match[0].length : 0;
    }

    function removeTypedNumbering(text) {
        return text.replace(/^\s*\d+[\.\)]\s*/, "");
    }

    function findFirstFullStop(text) {
        return text.indexOf(".");
    }

    function isOrganisationAuthor(authorText) {
        /*
            Known organisation indicators.
            Add more organisation names/keywords here if needed.
        */
        var orgKeywords = [
            "Organization",
            "Organisation",
            "Commission",
            "Agency",
            "Authority",
            "Institute",
            "Institutes",
            "Association",
            "Society",
            "Committee",
            "Council",
            "Ministry",
            "Department",
            "Administration",
            "Unitaid",
            "European Commission",
            "World Health Organization",
            "World Health Organisation"
        ];

        for (var i = 0; i < orgKeywords.length; i++) {
            if (authorText.indexOf(orgKeywords[i]) !== -1) {
                return true;
            }
        }

        return false;
    }

    function looksLikePersonalAuthor(part) {
        part = trimText(part);

        /*
            ASCII-safe version to avoid ExtendScript encoding errors.

            Accepts examples like:
            Reed KE
            Rice CM
            Smith DB
            Bukh J
            Moradpour D
            O'Brien K
            van der Meer F

            Pattern:
            - surname or surname phrase
            - initials at the end, usually 1-4 capital letters
        */

        return /^[A-Z][A-Za-z'\-]+(?:\s+(?:[A-Z][A-Za-z'\-]+|[a-z][a-z'\-]+))*\s+[A-Z]{1,4}$/.test(part);
    }

    function detectOrganisationAuthor(text) {
        /*
            Organisation author is treated as everything before the first full stop,
            if it looks like a known organisation or an organisation-style phrase.

            Examples:
            Unitaid.
            World Health Organization.
            European Commission.
        */

        var fullStopIndex = findFirstFullStop(text);

        if (fullStopIndex < 0) {
            return null;
        }

        var candidate = trimText(text.substring(0, fullStopIndex));

        if (candidate === "") {
            return null;
        }

        if (isOrganisationAuthor(candidate)) {
            return {
                authorStart: 0,
                authorLength: candidate.length,
                etalStart: -1,
                etalLength: 0
            };
        }

        /*
            Conservative fallback:
            If there is no comma and it does not look like a personal author,
            treat the first phrase before the full stop as an organisation.

            This catches short organisation names such as:
            Unitaid.
        */
        if (
            candidate.indexOf(",") === -1 &&
            candidate.split(/\s+/).length <= 8 &&
            !looksLikePersonalAuthor(candidate)
        ) {
            return {
                authorStart: 0,
                authorLength: candidate.length,
                etalStart: -1,
                etalLength: 0
            };
        }

        return null;
    }

    function detectPersonalAuthors(text) {
        /*
            Detects personal authors at the beginning of the reference.

            Examples:
            Reed KE, Rice CM. Title...
            Moradpour D, Penin F, Rice CM. Title...
            Smith DB, Bukh J, et al. Title...
            Messina JP, Humphreys I, et al. Title...

            Your current rule:
            - bold the first one or two personal authors
            - if et al. appears near the beginning, apply bold italic to et al.
        */

        var etalMatch = text.match(/\bet\s+al\.?/i);
        var etalStart = etalMatch ? etalMatch.index : -1;
        var etalLength = etalMatch ? etalMatch[0].length : 0;

        var beforeEtAl = etalStart >= 0 ? text.substring(0, etalStart) : text;

        var fullStopIndex = findFirstFullStop(beforeEtAl);
        var authorCandidate = fullStopIndex >= 0 ? beforeEtAl.substring(0, fullStopIndex) : beforeEtAl;

        authorCandidate = trimText(authorCandidate);
        authorCandidate = authorCandidate.replace(/,\s*$/g, "");

        if (authorCandidate === "") {
            return null;
        }

        var parts = authorCandidate.split(/\s*,\s*/);
        var validAuthors = [];

        for (var i = 0; i < parts.length; i++) {
            if (looksLikePersonalAuthor(parts[i])) {
                validAuthors.push(parts[i]);
            } else {
                break;
            }
        }

        if (validAuthors.length === 0) {
            return null;
        }

        /*
            Bold only the first one or two authors.
            If there are more authors before the title, authors after the second
            remain regular unless they are et al.
        */
        var authorsToBold = validAuthors.slice(0, 2).join(", ");

        return {
            authorStart: 0,
            authorLength: authorsToBold.length,
            etalStart: etalStart,
            etalLength: etalLength
        };
    }

    function applyToParagraph(paragraph) {
        var originalText = paragraph.contents;

        if (!originalText || originalText.length < 2) {
            return;
        }

        if (isLikelyHeading(originalText)) {
            return;
        }

        /*
            InDesign paragraph contents usually include a final carriage return.
            Remove it from the text used for detection, but not from the paragraph itself.
        */
        var visibleText = originalText.replace(/\r$/, "");

        var numberingOffset = getTypedNumberingLength(visibleText);
        var textWithoutNumbering = removeTypedNumbering(visibleText);

        if (textWithoutNumbering.length < 2) {
            return;
        }

        /*
            Apply regular character style to the whole paragraph first.
            Then override author and et al. parts.
        */
        try {
            paragraph.characters.everyItem().appliedCharacterStyle = regularStyle;
        } catch (e) {
            /*
                If a paragraph contains special characters that resist everyItem(),
                continue rather than stopping the whole script.
            */
        }

        var detection = detectOrganisationAuthor(textWithoutNumbering);

        if (!detection) {
            detection = detectPersonalAuthors(textWithoutNumbering);
        }

        if (!detection) {
            return;
        }

        var authorStart = numberingOffset + detection.authorStart;
        var authorEnd = authorStart + detection.authorLength - 1;

        if (authorEnd >= authorStart && authorEnd < paragraph.characters.length) {
            paragraph.characters.itemByRange(authorStart, authorEnd).appliedCharacterStyle = authorStyle;
        }

        if (detection.etalStart >= 0 && detection.etalLength > 0) {
            var etalStart = numberingOffset + detection.etalStart;
            var etalEnd = etalStart + detection.etalLength - 1;

            if (etalEnd >= etalStart && etalEnd < paragraph.characters.length) {
                paragraph.characters.itemByRange(etalStart, etalEnd).appliedCharacterStyle = etalStyle;
            }
        }
    }

    var textObject = getTextFromSelection(app.selection);
    var paragraphs = textObject.paragraphs;

    for (var i = 0; i < paragraphs.length; i++) {
        applyToParagraph(paragraphs[i]);
    }

    alert("Reference formatting completed.");

})();