// Shown on the page and returned by the server. A grade file is refused
// because the only safe writer is the gradebook, which keeps the phone's
// version vector and the conflict history.

export const GRADEBOOK_IMPORT_BLOCK =
  "Gradebook import is not available. A mark is saved from the gradebook so an offline phone keeps its version history. A spreadsheet must not replace a mark or open a conflict on its own.";
