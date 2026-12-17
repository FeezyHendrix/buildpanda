import { imageError } from "@buildpanda/rich-content";
import { blobDataUrl } from './blob-data-url';
import type { AccessScope } from './access-policy';
import { scopeKey } from './access-policy';
import type { LoadedContentImage, PickedContentImage, StoredContentImage } from './content-image-types';
interface Row extends StoredContentImage {
    key: string;
    scope: string;
    dataUrl: string;
}
// Pictures in the text being written or read, in memory for as long as the page is open.
const images = new Map<string, Row>();
const remember = (row: Row) => { images.set(row.key, row); };
async function dataUrl(uri: string, mimeType: string) {
    const response = await fetch(uri);
    if (!response.ok)
        throw new Error('Could not read this image.');
    const blob = await response.blob();
    const invalid = imageError(mimeType, blob.size);
    if (invalid)
        throw new Error(invalid);
    return blobDataUrl(blob);
}
const key = (scope: AccessScope, id: string) => `${scopeKey(scope)}:${id}`;
export async function savePickedContentImage(scope: AccessScope, id: string, picked: PickedContentImage): Promise<void> {
    const row: Row = { key: key(scope, id), scope: scopeKey(scope), id, name: picked.fileName, mimeType: picked.mimeType, dataUrl: await dataUrl(picked.uri, picked.mimeType) };
    remember(row);
}
export async function loadContentImage(scope: AccessScope, id: string): Promise<LoadedContentImage | null> {
    const row = images.get(key(scope, id));
    return row ? { ...row, uri: row.dataUrl } : null;
}
export async function rememberContentUpload(scope: AccessScope, id: string, uploadedId: string, fingerprint: string): Promise<void> {
    const row = images.get(key(scope, id));
    if (!row)
        throw new Error('This image is no longer open. Add it again.');
    remember({ ...row, uploadedId });
    remember({ ...row, id: uploadedId, key: key(scope, uploadedId), fingerprint, verifiedAt: Date.now() });
}
export async function cacheContentImage(scope: AccessScope, info: StoredContentImage, url: string): Promise<void> {
    const row: Row = { ...info, key: key(scope, info.id), scope: scopeKey(scope), dataUrl: await dataUrl(url, info.mimeType) };
    remember(row);
}
export async function verifyCachedContentImage(scope: AccessScope, id: string): Promise<void> {
    const row = images.get(key(scope, id));
    if (row)
        remember({ ...row, verifiedAt: Date.now() });
}
export async function clearContentImages(scope?: AccessScope): Promise<void> {
    for (const row of images.values())
        if (!row.id.startsWith('local_image_') && (!scope || row.scope === scopeKey(scope)))
            images.delete(row.key);
}
