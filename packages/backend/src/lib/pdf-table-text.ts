const LINE_TOLERANCE_PT = 2.5;
const COLUMN_GAP_PT = 6;

interface TextItem {
  str: string;
  transform: number[];
  width: number;
}

/** One printed cell: its text and how far from the left edge it starts, in points. */
export interface PdfCell {
  x: number;
  text: string;
}

/**
 * The PDF's text, one printed row per line and " | " between columns, plus
 * every cell with its position. A programme is a table whose outline is shown
 * by indentation, which the positions keep and plain text loses.
 */
export async function pdfTextPages(buffer: Buffer, maxPages: number): Promise<{ pages: string[]; cells: PdfCell[]; pageCount: number }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true }).promise;
  const pages: string[] = [];
  const cells: PdfCell[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const items = (content.items as unknown[]).filter((i): i is TextItem => typeof (i as TextItem).str === "string" && (i as TextItem).str.trim() !== "");
    const lines: { y: number; items: TextItem[] }[] = [];
    for (const item of items) {
      const y = item.transform[5]!;
      const line = lines.find((l) => Math.abs(l.y - y) <= LINE_TOLERANCE_PT);
      if (line) line.items.push(item);
      else lines.push({ y, items: [item] });
    }
    lines.sort((a, b) => b.y - a.y);
    const text: string[] = [];
    for (const line of lines) {
      const row: PdfCell[] = [];
      let lastEnd = -Infinity;
      for (const item of line.items.sort((a, b) => a.transform[4]! - b.transform[4]!)) {
        const x = item.transform[4]!;
        if (row.length === 0 || x - lastEnd > COLUMN_GAP_PT) row.push({ x, text: item.str });
        else row[row.length - 1]!.text += ` ${item.str}`;
        lastEnd = x + item.width;
      }
      for (const cell of row) cell.text = cell.text.replace(/\s+/g, " ").trim();
      cells.push(...row);
      text.push(row.map((c) => c.text).join(" | "));
    }
    pages.push(text.join("\n"));
  }
  const pageCount = doc.numPages;
  await doc.cleanup();
  return { pages, cells, pageCount };
}
