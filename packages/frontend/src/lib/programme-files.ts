/** What the programme import accepts: exact readers for .xml and spreadsheets, Panda AI for the rest. */
export const PROGRAMME_ACCEPT = [
  ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".xls", ".xlsx", ".csv", ".docx", ".txt", ".xml",
  "application/pdf", "image/png", "image/jpeg", "image/webp", "text/xml", "application/xml", "text/csv",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
].join(",");

export const PROGRAMME_FORMATS = "PDF, photo, Excel, Word or Microsoft Project XML";

/** Panda AI copies the rows from these; it takes longer than reading a spreadsheet. */
export function isReadByPandaAi(fileName: string | null | undefined): boolean {
  return Boolean(fileName) && !/\.(xml|xls|xlsx|csv)$/i.test(fileName!);
}
