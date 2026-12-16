import { formatMoney } from "@/lib/money";
import { Section } from "@/components/molecules/list-row";
import { DetailFields } from "@/components/molecules/schedule/detail-fields";
import { CommentList } from "@/components/molecules/comment-list";
import { RecordHeader } from "@/components/molecules/record-header";
import { RichContent } from "@/components/rich-text/rich-content";
import { ImageTextInput } from "@/components/rich-text/image-text-input";
import { useProjectAccess } from "@/lib/project-access-provider";
import { features } from "@/lib/feature-access";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import { goBack } from "@/lib/navigation";
import Ionicons from "@/components/atoms/icon";
import { router, useLocalSearchParams } from "@/navigation";
import { useState } from "react";
import { Alert } from "@/platform/browser";
import { Button, CONTROL_CLASS, EmptyState, Spinner, Text } from "@/components/atoms";
import { ICON_SUBTLE } from "@/constants/colors";
import { HeaderIconButton } from "@/components/molecules/header-icon-button";
import { Page } from "@/components/molecules/page";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useAddChangeRequestComment, useChangeRequestComments } from "@/hooks/use-change-request-comments";
import { useLocalChangeRequests, useDeleteChangeRequest, useLocalChangeRequest } from "@/hooks/use-local-change-requests";
import { useFieldSession } from "@/lib/field-session";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
function CRDetailContent({ db, projectId, changeId }: {
    db: Db;
    projectId: string;
    changeId: string;
}) {
    const { data: cr } = useLocalChangeRequest(db, changeId);
    // The list hook is what fetches. Without it a link straight to this record finds nothing.
    useLocalChangeRequests(db, projectId);
    if (!cr) {
        return (<EmptyState title="Not on this device yet" description="It appears here as soon as it downloads."/>);
    }
    return (<div className="field-stack gap-4">
      <RecordHeader title={cr.title} status={cr.status} pending={cr.isPendingSync}>
        {cr.description || cr.descriptionHtml ? <RichContent html={cr.descriptionHtml} text={cr.description}/> : null}
      </RecordHeader>
      <DetailFields fields={[
            { label: "Cost impact", value: cr.costImpact ? formatMoney(cr.costImpact, cr.currency) : "None" },
            { label: "Time impact", value: cr.timeImpactDays ? `${cr.timeImpactDays} ${cr.timeImpactDays === 1 ? "day" : "days"}` : "None" },
        ]}/>
      <Comments db={db} projectId={projectId} changeId={cr.id}/>
    </div>);
}
function Comments({ db, projectId, changeId }: { db: Db; projectId: string; changeId: string }) {
    const { data, isPending } = useChangeRequestComments(db, projectId, changeId);
    return <Section title="Comments"><CommentList comments={data} isPending={isPending} emptyText="No comments yet. Yours is saved on this device and uploads when you have signal."/></Section>;
}
function ChangeRequestDetail() {
    const { id } = useLocalSearchParams<{
        id: string;
    }>();
    const { projectId } = useFieldSession();
    const { db, ready } = useLocalDb();
    const removeRecord = useDeleteChangeRequest(db, projectId);
    const addComment = useAddChangeRequestComment(db, projectId);
    const { data: session } = useSession();
    // Native confirm: deleting a site record is destructive and the app has no
    // undo, so it must not happen on a single stray tap.
    function confirmDelete() {
        if (!id)
            return;
        Alert.alert("Delete this change request?", "This cannot be undone.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Delete",
                style: "destructive",
                onPress: () => {
                    void removeRecord(id).then(() => goBack()).catch((error: unknown) => {
                        Alert.alert("Could not delete this record", error instanceof Error ? error.message : "Please try again.");
                    });
                },
            },
        ]);
    }
    const [body, setBody] = useState("");
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState<string | null>(null);
    const { allows } = useProjectAccess();
    const canSend = body.trim().length > 0 && !sending;
    // The comment is written to SQLite and queued; no signal needed. A failure
    // here is a local write failing, so what was typed stays in the box.
    async function handleSend() {
        if (!canSend || !id)
            return;
        setSending(true);
        setSendError(null);
        try {
            await addComment(id, body.trim(), session?.user.name ?? "You");
            setBody("");
        }
        catch (err) {
            setSendError(err instanceof Error ? err.message : "Could not save that comment.");
        }
        finally {
            setSending(false);
        }
    }
    return (<Page title="Change request" onBack={() => goBack()} rightButtons={id ? (<>
            <HeaderIconButton permission={features.changeRequests.actions.edit} icon="create-outline" label="Edit change request" onPress={() => router.push(`/tools/change-requests/edit/${id}` as never)}/>
            <HeaderIconButton permission={features.changeRequests.actions.remove} icon="trash-outline" label="Delete change request" onPress={confirmDelete}/>
          </>) : null} scroll footer={id && allows(features.changeRequests.actions.comment) ? (<div className="field-stack gap-2">
            {sendError ? (<Text tone="danger" className="px-1 text-xs">
                {sendError}
              </Text>) : null}
            <ImageTextInput value={body} onChangeText={setBody} placeholder="Add a comment" placeholderTextColor={ICON_SUBTLE} multiline className={cn(CONTROL_CLASS, "max-h-40")} action={<Button icon="arrow-up" disabled={!canSend} loading={sending} onPress={() => void handleSend()} aria-label="Send comment" className="min-h-11 px-4 py-2">Send</Button>}/>
          </div>) : undefined}>
      {ready && db && projectId && id ? (<CRDetailContent db={db} projectId={projectId} changeId={id}/>) : (<div className="field-stack items-center py-12"><Spinner size="md"/></div>)}
    </Page>);
}
export default withProjectPermission(ChangeRequestDetail, "/tools/change-requests/[id]");
