/**
 * The drawing as it stands on screen, with everything measured on it, as one
 * PNG: the sheet raster with each overlay layer drawn on top at the sheet's own
 * resolution. Built in the browser from what is already rendered, so the file
 * shows exactly the shapes the person sees.
 */
export async function markedUpSheetBlob(host: HTMLElement): Promise<Blob> {
  const sheet = host.querySelector("canvas");
  if (!sheet || sheet.width === 0) throw new Error("The drawing has not finished loading.");
  const out = document.createElement("canvas");
  out.width = sheet.width;
  out.height = sheet.height;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the file.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(sheet, 0, 0);

  // overlay layers share the sheet's pixel space through their viewBox; the 1px pointer layer has none
  const layers = [...sheet.parentElement!.querySelectorAll<SVGSVGElement>(":scope > svg[viewBox]")];
  for (const layer of layers) {
    const copy = layer.cloneNode(true) as SVGSVGElement;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      ctx.drawImage(image, 0, 0, out.width, out.height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return new Promise((resolve, reject) => out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not make the file."))), "image/png"));
}

export async function downloadMarkedUpSheet(fileName: string): Promise<void> {
  const host = document.querySelector<HTMLElement>("[data-sheet-canvas]");
  if (!host) throw new Error("Open the drawing first.");
  const url = URL.createObjectURL(await markedUpSheetBlob(host));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
