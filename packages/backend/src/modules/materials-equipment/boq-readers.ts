import { z } from "zod";
import { extractDocumentText } from "../../lib/document-text.ts";
import { pngToDataUrl, renderPdfPagesToPng } from "../../lib/document-render.ts";
import type { LlmMessage } from "../../lib/llm.ts";
import { chatVisionJsonValidated, isVisionConfigured } from "../../lib/llm-vision.ts";
import { pdfTextPages } from "../../lib/pdf-table-text.ts";
import type { BoqRow } from "./boq-import.ts";

const MAX_TEXT_PAGES = 60;
const MAX_IMAGE_PAGES = 12;
const VISION_PARALLEL = 3;
// Below this a PDF page has no real text layer: it is a scan.
const MIN_TEXT_CHARS_PER_PAGE = 60;

export const BOQ_IMAGE = /\.(png|jpe?g|webp)$/i;
const UNIT = /^(m|m1|m2|m²|m3|m³|lm|l\/m|nr|no\.?|nos\.?|kg|t|tonnes?|tons?|item|items|sum|ls|l\.s\.?|lot|set|sets|pcs?|bags?|trips?|litres?|ltrs?|l|pairs?|days?|hrs?|wks?|weeks?|months?)$/i;

// A lump sum prints one figure, and it is the amount.
const LUMP_SUM = /^(sum|ls|l\.s\.?|lot|item)$/i;

const visionSchema = z.object({
  materials: z.array(
    z.object({
      materialName: z.string(),
      quantity: z.number().nullable().optional(),
      unit: z.string().nullable().optional(),
      estimatedCost: z.number().nullable().optional(),
      supplier: z.string().nullable().optional(),
    }),
  ),
});

function toNumber(cell: string): number | null {
  const clean = cell.replace(/[₦N$£,\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
}

/**
 * One printed BoQ line, cells split by its columns, as a row: the longest
 * worded cell is the description, a unit cell is recognised by name, and the
 * figures after the description are quantity, rate and amount in that order.
 */
export function lineToRow(cells: string[]): BoqRow | null {
  const parts = cells.map((c) => c.trim()).filter(Boolean);
  const letters = (s: string) => (s.match(/[a-z]/gi) ?? []).length;
  let descIdx = -1;
  parts.forEach((c, i) => {
    if (!UNIT.test(c) && letters(c) >= 3 && (descIdx < 0 || c.length > parts[descIdx]!.length)) descIdx = i;
  });
  if (descIdx < 0) return null;
  const unitIdx = parts.findIndex((c, i) => i > descIdx && UNIT.test(c));
  const nums = parts.slice(descIdx + 1).flatMap((c) => {
    const n = toNumber(c);
    return n === null ? [] : [n];
  });
  let quantity = 0;
  let rate = 0;
  let amount = 0;
  if (nums.length >= 3) [quantity, rate, amount] = nums as [number, number, number];
  else if (nums.length === 2) [quantity, rate, amount] = [nums[0]!, nums[1]!, nums[0]! * nums[1]!];
  else if (nums.length === 1) {
    if (unitIdx >= 0 && !LUMP_SUM.test(parts[unitIdx]!)) quantity = nums[0]!;
    else [quantity, amount] = [1, nums[0]!];
  }
  return {
    code: descIdx > 0 && parts[0]!.length <= 10 ? parts[0]! : "",
    description: parts[descIdx]!,
    quantity,
    unit: unitIdx >= 0 ? parts[unitIdx]! : "",
    rate,
    amount,
    line: parts.join(" | "),
  };
}

/** Rows of a PDF BoQ with a text layer, or null when it is a scan. */
export async function pdfBoqRows(buffer: Buffer): Promise<BoqRow[] | null> {
  const { pages } = await pdfTextPages(buffer, MAX_TEXT_PAGES);
  const chars = pages.reduce((sum, p) => sum + p.length, 0);
  if (chars < MIN_TEXT_CHARS_PER_PAGE * pages.length) return null;
  return pages.flatMap((page) => page.split("\n")).flatMap((line) => {
    const row = lineToRow(line.split(" | "));
    return row ? [row] : [];
  });
}

/** Rows of a Word or text BoQ, columns read from tabs or wide gaps. */
export async function documentBoqRows(buffer: Buffer, fileName: string): Promise<BoqRow[]> {
  const { text } = await extractDocumentText(buffer, fileName);
  return text.split("\n").flatMap((line) => {
    const row = lineToRow(line.split(/\t| {2,}/));
    return row ? [row] : [];
  });
}

/** Materials read by the vision model from a scanned BoQ or a photo of one, page by page. */
export async function visionBoqMaterials(buffer: Buffer, fileName: string, systemPrompt: string) {
  if (!isVisionConfigured()) {
    throw new Error("Reading a scanned BoQ or a photo needs Panda AI, which is not set up here. Upload the BoQ as a PDF with text or as Excel.");
  }
  const images = BOQ_IMAGE.test(fileName)
    ? [`data:image/${/\.png$/i.test(fileName) ? "png" : /\.webp$/i.test(fileName) ? "webp" : "jpeg"};base64,${buffer.toString("base64")}`]
    : (await renderPdfPagesToPng(buffer, { maxPages: MAX_IMAGE_PAGES, dpi: 200 })).map(pngToDataUrl);
  const out: z.infer<typeof visionSchema>["materials"] = [];
  for (let i = 0; i < images.length; i += VISION_PARALLEL) {
    const answers = await Promise.all(
      images.slice(i, i + VISION_PARALLEL).map(async (url) => {
        const messages: LlmMessage[] = [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              { type: "text", text: `One page of the Bill of Quantities "${fileName}". Read each line's description, quantity, unit, rate and amount.` },
              { type: "image_url", image_url: { url, detail: "high" } },
            ],
          },
        ];
        return (await chatVisionJsonValidated(messages, visionSchema))?.data.materials ?? [];
      }),
    );
    for (const a of answers) out.push(...a);
  }
  return out;
}
