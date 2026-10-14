// =============================================================
// Move the package folder to the next workflow stage
// Run from: Window > Utilities > Scripts panel in InDesign
//
// What it does:
//   Saves and closes the open document, writes a batch file
//   to the Desktop, and opens Explorer there. You double-click
//   it once to move the folder. It self-deletes after running.
//
// Why this approach:
//   InDesign's File.execute() does not reliably trigger batch
//   files in corporate Windows environments. Letting the user
//   double-click the batch file directly gives it proper
//   execution context.
//
// Why folderName is derived from fsName:
//   Folder.name in ExtendScript returns URI-encoded names where
//   spaces become %20. In a batch file %20 is interpreted as
//   command-line argument %2 (empty) + "0", turning every space
//   into a zero. Using fsName and splitting on the last backslash
//   gives the real Windows folder name with spaces intact.
// =============================================================

(function() {

    // --- SAFETY: make sure a document is open ---
    if (app.documents.length === 0) {
        alert("No document is open. Open the .indd file from the Package folder you want to move, then run this script.");
        exit();
    }

    var doc = app.activeDocument;
    var docFile      = File(doc.fullName);
    var sourceFolder = docFile.parent;

    // Derive folder name from fsName to avoid URI-encoding issues.
    // Folder.name returns "My%20Folder" — fsName returns "My Folder".
    var sourcePath = sourceFolder.fsName.replace(/\\$/, "");
    var lastSlash  = sourcePath.lastIndexOf("\\");
    var folderName = sourcePath.substring(lastSlash + 1);

    // --- Fixed destination ---
    // SETTING: where finished packages go. The deployed version had the
    // full path typed in here; set this to your own workflow folder.
    var destination = Folder.desktop.fsName + "\\Publishing workflow\\1 Published";
    var destFolder  = Folder(destination);

    // --- Check destination exists ---
    if (!destFolder.exists) {
        alert("Destination folder not found:\n\n" + destination + "\n\nCheck that OneDrive is synced and the folder path is correct.");
        exit();
    }

    // --- Check a folder with the same name does not already exist at destination ---
    var targetFolder = Folder(destination + "\\" + folderName);
    if (targetFolder.exists) {
        alert("A folder named:\n\n'" + folderName + "'\n\nalready exists at the destination. Move cancelled.\n\nRename or remove the existing folder first.");
        exit();
    }

    // --- Confirmation ---
    var confirmMsg =
        "Move this folder:\n\n" +
        sourcePath + "\n\n" +
        "To:\n" +
        destination + "\n\n" +
        "The document will be saved and closed.\n" +
        "A batch file will be placed on your Desktop.\n" +
        "Double-click it once to complete the move.\n\n" +
        "Proceed?";

    if (!confirm(confirmMsg)) {
        exit();
    }

    // --- Save and close the document ---
    try {
        if (doc.modified) {
            doc.save();
        }
        doc.close();
    } catch (e) {
        alert("Could not close the document:\n" + e.message + "\n\nFolder has not been moved.");
        exit();
    }

    // --- Build destination path including folder name ---
    var destWithName = destination + "\\" + folderName;

    // --- Desktop path ---
    var desktopPath = Folder.desktop.fsName;

    // --- Write the batch file to the Desktop ---
    try {
        var batPath = desktopPath + "\\MOVE - " + folderName + ".bat";
        var batFile = File(batPath);

        var batContent =
            "@echo off\r\n" +
            "echo Moving " + folderName + "...\r\n" +
            "robocopy \"" + sourcePath + "\" \"" + destWithName + "\" /E /MOVE /R:3 /W:5 /NFL /NDL /NJH /NJS\r\n" +
            "if exist \"" + sourcePath + "\" rmdir /s /q \"" + sourcePath + "\"\r\n" +
            "echo Done. This window will close in 3 seconds.\r\n" +
            "timeout /t 3 /nobreak > nul\r\n" +
            "del \"%~f0\"\r\n";

        batFile.open("w");
        batFile.write(batContent);
        batFile.close();

        // --- Open Explorer at the Desktop so the .bat file is visible ---
        var desktopFolder = Folder(desktopPath);
        desktopFolder.execute();

        alert(
            "Document closed.\n\n" +
            "A file named:\n" +
            "MOVE - " + folderName + ".bat\n\n" +
            "has been placed on your Desktop.\n\n" +
            "Double-click it to move the folder.\n" +
            "It will delete itself when done."
        );

    } catch (e) {
        alert("Could not create the batch file:\n" + e.message);
    }

})();
