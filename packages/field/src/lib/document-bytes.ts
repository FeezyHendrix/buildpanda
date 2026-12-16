import { scopeKey, type AccessScope } from "./access-policy";
import { blobDataUrl } from "./blob-data-url";
import { features } from "./feature-access";
import { AccessDeniedError, projectAccess, requireAccess, requireCurrentAccess } from "./project-access-store";
// Plans opened since the page loaded, kept in memory so going back to a sheet does not
// download it again. Keys carry the user, workspace and project.
// shortcut: nothing is evicted until the page closes, add a size limit if phones run out of memory
const KEY_PREFIX = "doc-cache:";
const files = new Map<string, Blob>();
const keyFor = (scope: AccessScope, versionId: string) => `${KEY_PREFIX}${scopeKey(scope)}:${versionId}`;
export async function cacheVersionBytes(scope: AccessScope, versionId: string, bytes: Blob): Promise<string> {
    const key = keyFor(scope, versionId);
    files.set(key, bytes);
    return key;
}
export async function cachedVersionUri(scope: AccessScope, versionId: string): Promise<string | null> {
    const key = keyFor(scope, versionId);
    return files.has(key) ? key : null;
}
const removedVersions=new Set<string>();
export async function readCachedDocumentBlob(uri:string):Promise<Blob>{
 const {scope}=projectAccess.getState();
 if(!scope||!uri.startsWith(`${KEY_PREFIX}${scopeKey(scope)}:`)||removedVersions.has(uri))throw new AccessDeniedError();
 const ticket=requireAccess(scope.projectId,features.documents.read);
 const blob=files.get(uri);
 requireCurrentAccess(ticket);
 if(!blob||removedVersions.has(uri))throw new Error('This plan is no longer open. Open it again from Files.');
 return blob;
}
export async function readCachedDocumentDataUrl(uri:string):Promise<string>{
 const {scope}=projectAccess.getState();if(!scope)throw new AccessDeniedError();
 const ticket=requireAccess(scope.projectId,features.documents.read);const blob=await readCachedDocumentBlob(uri);
 const value=await blobDataUrl(blob);
 requireCurrentAccess(ticket);return value;
}
export async function readCachedDocumentBase64(uri:string):Promise<string>{const url=await readCachedDocumentDataUrl(uri);return url.slice(url.indexOf(',')+1);}
export async function removeCachedDocumentVersions(scope:AccessScope,versionIds:readonly string[]){
 for(const id of versionIds){const key=keyFor(scope,id);removedVersions.add(key);files.delete(key);}
}
export async function clearCachedDocuments(scope?: AccessScope): Promise<void> {
    for (const key of files.keys())
        if (!scope || key.startsWith(`${KEY_PREFIX}${scopeKey(scope)}:`))
            files.delete(key);
}
