import { isPandaAiConfigured } from "../engine.ts";
import { readProgrammeWithAi } from "./ai-reader.ts";
import { parseMppBuffer, parseXlsBuffer, parseXmlBuffer, type ParsedProgramme } from "./parser.ts";
import { structureProgramme, type StructuredProgramme } from "./structure.ts";

/** Files Panda AI reads; .xml and spreadsheets have exact column readers. */
export const PROGRAMME_FILE_PATTERN = /\.(xml|xls|xlsx|csv|pdf|docx|txt|png|jpe?g|webp)$/i;

function fileBaseName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base || "Imported Project";
}

function detectKind(fileName: string): "mpp" | "xml" | "sheet" | "ai" {
  if (/\.mpp$/i.test(fileName)) return "mpp";
  if (/\.xml$/i.test(fileName)) return "xml";
  if (/\.(xls|xlsx|csv)$/i.test(fileName)) return "sheet";
  return "ai";
}

export async function extractProgramme(
  buffer: Buffer,
  fileName: string,
  tmpDir: string,
): Promise<StructuredProgramme> {
  const kind = detectKind(fileName);
  let parsed: ParsedProgramme;
  let warnings: string[] = [];
  let readBy: StructuredProgramme["readBy"] = "file";
  if (kind === "mpp") {
    parsed = await parseMppBuffer(buffer, tmpDir);
  } else if (kind === "xml") {
    parsed = await parseXmlBuffer(buffer);
  } else {
    parsed = kind === "sheet" ? parseXlsBuffer(buffer) : { projectName: null, start: null, finish: null, tasks: [], sourceTaskCount: 0, skippedTaskCount: 0 };
    // A PDF, scan, photo or document, or a spreadsheet laid out in a way the column reader cannot follow.
    if (parsed.tasks.length === 0 && (kind === "ai" || isPandaAiConfigured())) {
      ({ parsed, warnings } = await readProgrammeWithAi(buffer, fileName));
      readBy = "panda-ai";
    }
  }
  const structured = await structureProgramme(parsed, fileBaseName(fileName));
  return { ...structured, usedAi: structured.usedAi || readBy === "panda-ai", readBy, warnings };
}
