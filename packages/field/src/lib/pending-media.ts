import { scopeKey, type AccessScope } from "./access-policy";
import { blobDataUrl } from "./blob-data-url";
// Attachments wait here, in memory, until their record has uploaded.
const originals = new Map<string, Blob>();
export async function stagePendingMedia(scope: AccessScope, uri: string, id: string, _name: string, maxBytes = 100 * 1024 * 1024): Promise<string> {
    if (!/^(blob:|data:)/.test(uri))
        throw new Error("Choose a file from this browser first.");
    const blob = await fetch(uri).then((response) => response.blob());
    if (!blob.size || blob.size > maxBytes)
        throw new Error("This attachment is empty or too large.");
    const key = `pending-media:${scopeKey(scope)}:${id}`;
    originals.set(key, blob);
    return key;
}
export async function loadPendingMedia(uri: string): Promise<string> {
    const blob = originals.get(uri);
    if (!blob)
        throw new Error("This attachment is no longer open. Add it again.");
    return blobDataUrl(blob);
}
export async function discardPendingMedia(uri: string | null): Promise<void> {
    if (uri)
        originals.delete(uri);
}
