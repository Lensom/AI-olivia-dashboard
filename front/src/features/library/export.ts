import type { LibraryItem, LibraryKind } from "@/features/library/types";

/** Type words the importer (back/app/library/router.py, _KIND_WORDS) maps back to the same kind. */
const KIND_WORDS: Record<LibraryKind, string> = { book: "Book", comic: "Comic", manga: "Manga", magazine: "Magazine" };

/** Headers the importer knows (_IMPORT_COLUMNS), so an export loads back through "Import CSV / XLSX". */
const COLUMNS: [string, (t: LibraryItem) => string | number | null][] = [
  ["Title", (t) => t.title],
  ["Original title", (t) => t.original_title],
  ["Type", (t) => KIND_WORDS[t.kind]],
  ["Status", (t) => (t.status === "planned" ? "Want to read" : t.status)],
  ["Score", (t) => t.score],
  ["Recommended", (t) => (t.recommended ? "Yes" : "No")],
  ["Authors", (t) => t.authors.join(", ")],
  ["Finish date", (t) => t.finish_date],
  ["Year", (t) => t.year],
  ["Pages", (t) => t.pages],
  ["Volumes", (t) => t.volumes_read],
  ["Genres", (t) => t.genres.join(", ")],
  ["Readers' rating", (t) => t.source_rating],
  ["ISBN", (t) => t.isbn],
  ["Notes", (t) => t.notes],
];

function cell(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Downloads the library as a CSV that opens in Excel (UTF-8 with BOM) and imports back via "Import CSV / XLSX". */
export function downloadLibraryCsv(items: LibraryItem[], fileName: string) {
  const lines = [COLUMNS.map(([h]) => h).join(","), ...items.map((t) => COLUMNS.map(([, get]) => cell(get(t))).join(","))];
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
