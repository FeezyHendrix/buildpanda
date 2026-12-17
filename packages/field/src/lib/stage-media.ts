import { blobDataUrl } from "./blob-data-url";
// Picked files wait here, in memory, until they have uploaded. The key stands in for a file path.
const KEY_PREFIX = "outbox-media:";
const staged = new Map<string, Blob>();
function extensionOf(fileName: string): string {
    return fileName.includes(".") ? `.${fileName.split(".").pop()}` : "";
}
export async function stageMedia(sourceUri: string, id: string, fileName: string): Promise<string> {
    if (!/^(blob:|data:)/.test(sourceUri))
        throw new Error("Choose a file from this browser first.");
    const blob = await fetch(sourceUri).then((response) => response.blob());
    if (!blob.size)
        throw new Error("This file is empty. Choose another one.");
    const key = `${KEY_PREFIX}${id}${extensionOf(fileName)}`;
    staged.set(key, blob);
    return key;
}
export async function stagedMediaExists(uri: string): Promise<boolean> {
    return uri.startsWith(KEY_PREFIX) ? staged.has(uri) : /^(blob:|data:)/.test(uri);
}
/** A data: url the uploader's web branch can fetch, standing in for a file path. */
export async function loadStagedUploadUri(uri: string): Promise<string> {
    if (!uri.startsWith(KEY_PREFIX))
        return uri;
    const blob = staged.get(uri);
    if (!blob)
        throw new Error("This file is no longer open. Pick it again.");
    return blobDataUrl(blob);
}
export function discardStagedMedia(uri: string | null): void {
    if (uri)
        staged.delete(uri);
}
