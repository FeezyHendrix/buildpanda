import { useEffect, useState, type ReactNode } from "react";
import { Input, INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { Select } from "@/components/atoms/select";
import { DetailDrawer } from "@/components/molecules/detail-drawer";
import { FormDrawer } from "@/components/molecules/form-drawer";
import { PLAN_DISCIPLINES, type PlanDiscipline } from "@/api/proposals";
import { DOCUMENT_KINDS, type DocumentKind, type RegisteredDocument } from "@/api/tenders";
import { useUpdateDocument } from "@/hooks/use-tender";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCompactFileSize, formatShortDate } from "@/lib/formatters";
import { DISCIPLINE_LABEL, DOCUMENT_KIND_LABEL } from "@/lib/tender-meta";

interface Draft {
  kind: DocumentKind;
  sheetCode: string;
  label: string;
  revision: string;
  discipline: PlanDiscipline | null;
  issueName: string;
  issueDate: string;
  designStage: string;
  receivedOn: string;
  origin: string;
}

const draftOf = (d: RegisteredDocument): Draft => ({
  kind: d.kind,
  sheetCode: d.sheetCode ?? "",
  label: d.label ?? "",
  revision: d.revision ?? "",
  discipline: d.discipline,
  issueName: d.issueName ?? "",
  issueDate: d.issueDate ?? "",
  designStage: d.designStage ?? "",
  receivedOn: d.receivedOn ?? "",
  origin: d.origin ?? "",
});

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-caption-m text-ink-muted">{hint}</p> : null}
    </div>
  );
}

/** What the system knows about the file itself. A person cannot edit these. */
function FileFacts({ document }: { document: RegisteredDocument }) {
  const facts: [string, string][] = [
    ["File", `${document.fileName} · ${formatCompactFileSize(document.sizeBytes)}`],
    ["Added", `${formatShortDate(document.uploadedAt)}${document.uploadedByName ? ` by ${document.uploadedByName}` : ""}`],
    ["Status", document.revisionStatus === "superseded" ? "Superseded by a newer revision" : "Current"],
    // the fingerprint proves which exact file a quantity or price was taken from
    ["Fingerprint", document.contentSha256 ? document.contentSha256.slice(0, 16) : "Not recorded for files added before 18 Dec 2026"],
  ];
  return (
    <dl className="border border-line bg-grey-50 px-3 py-1">
      {facts.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[6rem_1fr] gap-3 py-1.5">
          <dt className="text-caption-m text-ink-muted">{label}</dt>
          <dd className="min-w-0 break-words text-caption-m text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface Props {
  proposalId: string;
  document: RegisteredDocument | null;
  canEdit: boolean;
  onClose(): void;
}

/** One document's details. The file's own facts are fixed; the register fields are a person's to correct. */
export function DocumentDrawer({ proposalId, document, canEdit, onClose }: Props) {
  const update = useUpdateDocument(proposalId);
  const [draft, setDraft] = useState<Draft | null>(document ? draftOf(document) : null);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  useEffect(() => {
    setDraft(document ? draftOf(document) : null);
  }, [document]);

  if (!document || !draft) return null;
  const title = [document.sheetCode, document.label ?? document.fileName].filter(Boolean).join(" · ");

  if (!canEdit) {
    return (
      <DetailDrawer open onOpenChange={(open) => !open && onClose()} title={title}>
        <FileFacts document={document} />
      </DetailDrawer>
    );
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(document));

  async function submit() {
    if (!document || !draft) return;
    await update.mutateAsync({
      planId: document.id,
      kind: draft.kind,
      sheetCode: draft.sheetCode.trim() || null,
      label: draft.label.trim() || null,
      revision: draft.revision.trim() || null,
      discipline: draft.discipline,
      issueName: draft.issueName.trim() || null,
      issueDate: draft.issueDate || null,
      designStage: draft.designStage.trim() || null,
      receivedOn: draft.receivedOn || null,
      origin: draft.origin.trim() || null,
    });
    onClose();
  }

  return (
    <FormDrawer
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description="Correct how this file is listed. The file itself does not change."
      submitLabel="Save details"
      submitDisabled={!dirty}
      submitting={update.isPending}
      dirty={dirty}
      error={update.isError ? getApiErrorMessage(update.error, "The details were not saved. Try again.") : null}
      onSubmit={submit}
    >
      <FileFacts document={document} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Kind">
          <Select options={DOCUMENT_KINDS.map((k) => ({ value: k, label: DOCUMENT_KIND_LABEL[k] }))} value={draft.kind} onChange={(k) => set("kind", (k as DocumentKind | null) ?? draft.kind)} />
        </Field>
        <Field label="Discipline">
          <Select options={PLAN_DISCIPLINES.map((d) => ({ value: d, label: DISCIPLINE_LABEL[d] }))} value={draft.discipline} onChange={(d) => set("discipline", d as PlanDiscipline | null)} placeholder="Not set" />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[9rem_1fr_6rem]">
        <Field label="Number" htmlFor="doc-number">
          <Input id="doc-number" value={draft.sheetCode} maxLength={40} onChange={(e) => set("sheetCode", e.target.value)} placeholder="e.g. A-101" />
        </Field>
        <Field label="Title" htmlFor="doc-title">
          <Input id="doc-title" value={draft.label} maxLength={200} onChange={(e) => set("label", e.target.value)} placeholder="e.g. Ground floor plan" />
        </Field>
        <Field label="Revision" htmlFor="doc-revision">
          <Input id="doc-revision" value={draft.revision} maxLength={20} onChange={(e) => set("revision", e.target.value)} placeholder="e.g. B" />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Issue" htmlFor="doc-issue" hint="The set this file came in, such as Tender issue or Addendum 1.">
          <Input id="doc-issue" value={draft.issueName} onChange={(e) => set("issueName", e.target.value)} />
        </Field>
        <Field label="Issue date" htmlFor="doc-issue-date">
          <input id="doc-issue-date" type="date" value={draft.issueDate} onChange={(e) => set("issueDate", e.target.value)} className={INPUT_CLASS} />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Design stage" htmlFor="doc-stage" hint="As the issuer names it, such as Stage 4 or 50% design.">
          <Input id="doc-stage" value={draft.designStage} onChange={(e) => set("designStage", e.target.value)} />
        </Field>
        <Field label="Received" htmlFor="doc-received">
          <input id="doc-received" type="date" value={draft.receivedOn} onChange={(e) => set("receivedOn", e.target.value)} className={INPUT_CLASS} />
        </Field>
      </div>
      <Field label="Received from" htmlFor="doc-origin" hint="Who sent it and how, such as the architect by email.">
        <Input id="doc-origin" value={draft.origin} onChange={(e) => set("origin", e.target.value)} />
      </Field>
    </FormDrawer>
  );
}
DocumentDrawer.displayName = "DocumentDrawer";
