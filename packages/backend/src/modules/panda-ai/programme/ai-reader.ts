import { extractDocumentText } from "../../../lib/document-text.ts";
import { pngToDataUrl, renderPdfPagesToPng } from "../../../lib/document-render.ts";
import type { LlmMessage } from "../../../lib/llm.ts";
import { chatLongJsonValidated } from "../../../lib/llm-long-text.ts";
import { chatVisionJsonValidated, isVisionConfigured } from "../../../lib/llm-vision.ts";
import { isPandaAiConfigured } from "../engine.ts";
import { aiPageSchema, indentLevels, rowsToProgramme, type AiRow } from "./ai-rows.ts";
import type { PdfCell } from "../../../lib/pdf-table-text.ts";
import type { ParsedProgramme } from "./parser.ts";
import { pdfTextPages } from "../../../lib/pdf-table-text.ts";

const MAX_TEXT_PAGES = 30;
const MAX_IMAGE_PAGES = 12;
const CHUNK_CHARS = 9_000;
const PARALLEL_CALLS = 3;
// Below this a PDF page has no real text layer: it is a scan or a picture of the chart.
const MIN_TEXT_CHARS_PER_PAGE = 60;

export const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

const READ_SYSTEM = [
  "You are Panda AI reading a construction programme of work: a schedule, often printed from Microsoft Project or Primavera as a Gantt chart, or typed as a table.",
  "Copy every activity row in this part of the document, top to bottom, exactly as written. Never invent, merge, reorder or summarise rows.",
  "Skip repeated column headers, page headers and footers, legends, signatures and the timescale above the bars.",
  "For each row return:",
  "id: the row's ID or task number as printed, else null.",
  "wbs: the WBS or outline number such as 2.3.1, else null.",
  "name: the activity name as written.",
  "level: the indent level, 1 for the outermost rows, from the WBS depth or the indentation; null if unclear.",
  "start and finish: ISO dates YYYY-MM-DD, else null. Programmes in Nigeria and the UK put the day first: 03/02/2026 is 3 February 2026. Read month first only when the document has a date that cannot be day first, such as 02/25/2026. A two-digit year 26 is 2026.",
  "durationDays: the duration in working days as a number (1 week is 5, 1 month is 20, a milestone is 0), else null.",
  "percentComplete: 0 to 100 when a % complete column is printed, else null.",
  "predecessors: the predecessor column copied as text, such as \"3FS+2 days,5SS\", else null.",
  "milestone: true for a zero-duration checkpoint (a diamond, a completion, a handover, an approval).",
  "summary: true for a heading row that groups the rows under it.",
  "Answer ONLY with JSON: {\"projectName\": string or null, \"rows\": [ ... ]}. If this part holds no programme rows, answer {\"projectName\": null, \"rows\": []}.",
].join("\n");

export interface AiReadResult {
  parsed: ParsedProgramme;
  warnings: string[];
}

async function inBatches<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(run))));
  return out;
}

function chunkPages(pages: string[]): { label: string; text: string }[] {
  const chunks: { label: string; text: string }[] = [];
  let from = 1;
  let text = "";
  pages.forEach((page, i) => {
    if (text && text.length + page.length > CHUNK_CHARS) {
      chunks.push({ label: from === i ? `page ${from}` : `pages ${from} to ${i}`, text });
      from = i + 1;
      text = "";
    }
    text += `${text ? "\n\n" : ""}${page}`;
  });
  if (text) chunks.push({ label: from === pages.length ? `page ${from}` : `pages ${from} to ${pages.length}`, text });
  return chunks;
}

async function readText(fileName: string, chunks: { label: string; text: string }[]) {
  return inBatches(chunks, PARALLEL_CALLS, async (chunk) => {
    const messages: LlmMessage[] = [
      { role: "system", content: READ_SYSTEM },
      { role: "user", content: `The file "${fileName}", ${chunk.label}. Columns are separated by " | ".\n\n${chunk.text}` },
    ];
    return (await chatLongJsonValidated(messages, aiPageSchema))?.data ?? null;
  });
}

async function readImages(fileName: string, images: string[]) {
  if (!isVisionConfigured()) throw new Error("Reading a scanned programme or a photo needs Panda AI's image reading, which is not set up here. Upload the programme as a PDF with text, Excel or Microsoft Project XML.");
  return inBatches(images, PARALLEL_CALLS, async (url) => {
    const messages: LlmMessage[] = [
      { role: "system", content: READ_SYSTEM },
      {
        role: "user",
        content: [
          { type: "text", text: `One page of the programme in the file "${fileName}". Read the table on the left of the bars; small text matters.` },
          { type: "image_url", image_url: { url, detail: "high" } },
        ],
      },
    ];
    return (await chatVisionJsonValidated(messages, aiPageSchema))?.data ?? null;
  });
}

/**
 * Panda AI copies the programme's rows out of a PDF, a scan or photo, a Word
 * file, a CSV or a spreadsheet the column reader could not follow. The rows are
 * then shaped by rule, not by the model: links, outline and dates are checked.
 */
export async function readProgrammeWithAi(buffer: Buffer, fileName: string): Promise<AiReadResult> {
  if (!isPandaAiConfigured()) {
    throw new Error("Reading this kind of file needs Panda AI, which is not set up here. Upload the programme as Excel or Microsoft Project XML.");
  }
  const warnings: string[] = [];
  let answers: ({ projectName?: string | null; rows: AiRow[] } | null)[];
  let cells: PdfCell[] = [];

  if (IMAGE_EXTENSIONS.test(fileName)) {
    const type = /\.png$/i.test(fileName) ? "png" : /\.webp$/i.test(fileName) ? "webp" : "jpeg";
    answers = await readImages(fileName, [`data:image/${type};base64,${buffer.toString("base64")}`]);
  } else if (/\.pdf$/i.test(fileName)) {
    const read = await pdfTextPages(buffer, MAX_TEXT_PAGES);
    const { pages, pageCount } = read;
    cells = read.cells;
    const textChars = pages.reduce((sum, p) => sum + p.length, 0);
    if (textChars >= MIN_TEXT_CHARS_PER_PAGE * pages.length) {
      if (pageCount > MAX_TEXT_PAGES) warnings.push(`Only the first ${MAX_TEXT_PAGES} of ${pageCount} pages were read.`);
      answers = await readText(fileName, chunkPages(pages));
    } else {
      const pngs = await renderPdfPagesToPng(buffer, { maxPages: MAX_IMAGE_PAGES, dpi: 200 });
      if (pageCount > MAX_IMAGE_PAGES) warnings.push(`This PDF is a scan, so only the first ${MAX_IMAGE_PAGES} of ${pageCount} pages were read.`);
      answers = await readImages(fileName, pngs.map(pngToDataUrl));
    }
  } else {
    const extracted = await extractDocumentText(buffer, fileName);
    answers = await readText(fileName, chunkPages([extracted.text]));
  }

  const failed = answers.filter((a) => a === null).length;
  if (failed > 0) warnings.push(`Panda AI could not read ${failed} ${failed === 1 ? "part" : "parts"} of the file. Compare the activities with the file before you rely on them.`);

  const seen = new Set<string>();
  const rows = answers.flatMap((a) => a?.rows ?? []).filter((row) => {
    const id = row.id === null || row.id === undefined ? "" : String(row.id).trim();
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (rows.length === 0) {
    throw new Error("Panda AI found no programme activities in this file. Check that it is the programme of work, or upload it as Excel or Microsoft Project XML.");
  }
  // The outline comes from where each name starts on the page, which the model
  // judges unreliably; its own levels stand for a photo or a scan.
  const levels = indentLevels(rows.map((r) => r.name), cells);
  if (levels) rows.forEach((row, i) => { if (levels[i] !== null) row.level = levels[i]; });
  const projectName = answers.find((a) => a?.projectName)?.projectName ?? null;
  const shaped = rowsToProgramme(rows, projectName);
  return { parsed: shaped.parsed, warnings: [...warnings, ...shaped.warnings] };
}
