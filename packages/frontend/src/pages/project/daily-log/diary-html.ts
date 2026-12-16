// A diary entry is stored as rich text. Its pictures are shown as a gallery
// under the words, so the two are pulled apart here.

function parseHtml(html: string): HTMLDivElement {
  const div = document.createElement("div");
  div.innerHTML = html;
  return div;
}

/** Pictures uploaded through the editor carry the id of their file. */
export function extractFileIds(html: string): string[] {
  return Array.from(parseHtml(html).querySelectorAll<HTMLImageElement>("img[data-file-id]"))
    .map((img) => img.getAttribute("data-file-id")!)
    .filter(Boolean);
}

/** Pictures pasted by address, with no file behind them. */
export function extractDirectSrcs(html: string): string[] {
  return Array.from(parseHtml(html).querySelectorAll<HTMLImageElement>("img[src]:not([data-file-id])"))
    .map((img) => img.src)
    .filter(Boolean);
}

export function stripImages(html: string): string {
  const div = parseHtml(html);
  div.querySelectorAll("img").forEach((img) => img.remove());
  return div.innerHTML;
}

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** "3 hours ago" for today, the plain date after that: a record reads better with a date than with "9 days ago". */
export function formatEntryTime(iso: string): string {
  const then = new Date(iso);
  const mins = Math.floor((Date.now() - then.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)} hr ago`;
  return then.toLocaleDateString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
