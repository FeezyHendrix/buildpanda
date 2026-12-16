import Ionicons from "@/components/atoms/icon";
import { router } from "@/navigation";
import { useState } from "react";
import { PendingBadge, Spinner } from "@/components/atoms";
import { ListRow, StatusBadge } from "./list-row";
import type { LocalDocument } from "@/db/documents-repository";
import { isReviewableFile } from "@/lib/reviewable-file";
function iconFor(fileName: string): React.ComponentProps<typeof Ionicons>["name"] {
    if (/\.pdf$/i.test(fileName))
        return "document-outline";
    if (/\.(xlsx?|csv)$/i.test(fileName))
        return "grid-outline";
    if (/\.(png|jpe?g|gif|webp|heic)$/i.test(fileName))
        return "image-outline";
    return "document-text-outline";
}
/**
 * One file in a folder or the recent list.
 *
 * A row still waiting to upload opens the copy staged on this device; there
 * is no server record to review or version yet, so it goes to the viewer
 * rather than the plan or document screen.
 */
export function DocumentFileRow({ doc, onOpen, }: {
    doc: LocalDocument;
    onOpen: (id: string) => Promise<void>;
}) {
    const [busy, setBusy] = useState(false);
    const missingFile = !doc.currentVersionId && !doc.isPendingSync;
    async function handlePress() {
        if (doc.isPendingSync) {
            // On web a staged uri is an IndexedDB key the native viewer cannot read;
            // the file opens from its own tab once the upload lands.
            if (!doc.stagedUri || "web" === "web")
                return;
            router.push(`/tools/documents/view?uri=${encodeURIComponent(doc.stagedUri)}&name=${encodeURIComponent(doc.fileName)}` as never);
            return;
        }
        setBusy(true);
        try {
            await onOpen(doc.id);
        }
        catch {
            return; // The browser shows the download error beside the file list.
        }
        finally {
            setBusy(false);
        }
        {
            // Reviewable files were cached for the annotation canvas; anything else
            // already opened in its own browser tab inside onOpen.
            if (isReviewableFile(doc.fileName))
                router.push(`/tools/plan-review?documentId=${doc.id}` as never);
            return;
        }
    }
    const offline = doc.isAvailableOffline || Boolean(doc.stagedUri);
    const facts = [doc.size, doc.versionNo > 1 ? `Version ${doc.versionNo}` : null, missingFile ? "No file attached" : offline ? "On this device" : null].filter(Boolean).join(" · ");
    return (<ListRow title={doc.fileName} titleClassName="break-all" meta={facts} onPress={handlePress} disabled={busy || missingFile}
        leading={<span className="flex w-7 justify-center text-primary-500"><Ionicons name={iconFor(doc.fileName)} size={25}/></span>}
        trailing={doc.isPendingSync ? <PendingBadge /> : busy ? <Spinner size="sm"/> : doc.status && doc.status !== "Verified" ? <StatusBadge status={doc.status}/> : undefined}/>);
}
DocumentFileRow.displayName = "DocumentFileRow";
