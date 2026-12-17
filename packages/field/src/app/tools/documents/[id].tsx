import { ContentText } from "@/components/rich-text/rich-content";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import Ionicons from "@/components/atoms/icon";
import { router, useLocalSearchParams } from "@/navigation";
import { useEffect, useState } from "react";
import { documentsApi, type DocumentVersion } from "@/api/documents";
import { Badge, Button, Card, EmptyState, Spinner, Text } from "@/components/atoms";
import { documentsRepository } from "@/db/documents-repository";
import { ICON_BRAND } from "@/constants/colors";
import { HeaderIconButton } from "@/components/molecules/header-icon-button";
import { Page } from "@/components/molecules/page";
import { useLocalDb } from "@/db/provider";
import { cacheDocument, cacheVersionFile } from "@/lib/download-file";
import { formatDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
import { useSyncState } from "@/lib/sync-provider";
function VersionRow({ version, projectId, documentId, onError, }: {
    version: DocumentVersion;
    projectId: string;
    documentId: string;
    onError: (message: string) => void;
}) {
    const [busy, setBusy] = useState(false);
    async function handleView() {
        setBusy(true);
        try {
            const uri = await cacheVersionFile(projectId, documentId, version.id, version.fileName);
            if (!uri)
                return;
            router.push(`/tools/documents/view?uri=${encodeURIComponent(uri)}&name=${encodeURIComponent(version.fileName)}` as never);
        }
        catch (err) {
            console.error("version download failed", err);
            onError(err instanceof Error && err.message
                ? `Couldn't open this version: ${err.message}`
                : "Couldn't open this version. Try again.");
        }
        finally {
            setBusy(false);
        }
    }
    return (<button onClick={handleView} disabled={busy} role="button" className="min-h-16 flex-row items-center gap-3 border-b border-hairline px-4 py-3 active:bg-surface-alt" type="button">
      <div className="field-stack min-w-0 flex-1">
        <div className="field-stack flex-row items-center gap-2">
          <Text weight="semibold" className="text-sm">
            v{version.versionNo}
            {version.revisionLabel ? ` · ${version.revisionLabel}` : ""}
          </Text>
          {version.isCurrent ? (<Badge tone="success">Current</Badge>) : null}
        </div>
        <Text tone="secondary" className="pt-0.5 text-xs">
          {version.fileName} · {version.size} · {formatDate(version.createdAt)}
        </Text>
        {version.notes ? (<ContentText tone="secondary" className="pt-1 text-xs" value={version.notes}/>) : null}
      </div>
      {busy ? <Spinner size="xs"/> : <Ionicons name="open-outline" size={18} color={ICON_BRAND}/>}
    </button>);
}
function DocumentDetail() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const { db } = useLocalDb();
    const { isOnline } = useSyncState();
    const [versions, setVersions] = useState<DocumentVersion[]>([]);
    const [loading, setLoading] = useState(true);
    const [historyUnavailable, setHistoryUnavailable] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!projectId || !id)
            return;
        let cancelled = false;
        setVersions([]);
        setLoading(true);
        setHistoryUnavailable(false);
        documentsApi
            .versions(projectId, id)
            .then((v) => {
            if (!cancelled)
                setVersions(v);
        })
            .catch(() => {
            if (!cancelled)
                setHistoryUnavailable(true);
        })
            .finally(() => {
            if (!cancelled)
                setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [projectId, id, isOnline]);
    return (<Page title="Document" onBack={() => goBack()}>
      {error ? (<div className="field-stack mb-4 border border-error-100 bg-error-50 px-4 py-3">
          <Text tone="danger" className="text-sm">{error}</Text>
        </div>) : null}

      {loading ? (<div className="field-stack items-center py-12"><Spinner size="md"/></div>) : historyUnavailable ? (<EmptyState title="Could not load the versions" description="Check your connection. They load on their own when it returns."/>) : versions.length === 0 ? (<EmptyState title="No versions yet" description="Versions appear here each time this document is re-uploaded."/>) : (<div className="field-stack gap-3">
          <Text weight="bold" className="text-base">Version history</Text>
          <Card>
            {versions.map((v) => (<VersionRow key={v.id} version={v} projectId={projectId!} documentId={id!} onError={setError}/>))}
          </Card>
        </div>)}
    </Page>);
}
export default withProjectPermission(DocumentDetail, "/tools/documents/[id]");
