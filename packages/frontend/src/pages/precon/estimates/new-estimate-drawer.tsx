import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Input, INPUT_CLASS } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { FormDrawer } from "@/components/molecules/form-drawer";
import { ImageTextarea } from "@/components/molecules/image-textarea";
import { JobProfilePicker } from "@/components/molecules/job-profile-picker";
import { JOB_PROFILE_LABEL } from "@/api/proposal-templates";
import type { JobProfile } from "@/api/proposals";
import { useCreateProposal } from "@/hooks/use-proposals";
import { useCreateProposalFromTemplate, useProposalTemplates } from "@/hooks/use-proposal-templates";
import { cn } from "@/lib/utils";

export interface EstimatePrefill {
  leadId?: string;
  title?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  location?: string;
  brief?: string;
  templateId?: string;
}

/**
 * Opens an estimate: the client and the job. Documents, the decision to
 * pursue it and the price all come after, inside the estimate.
 */
export function NewEstimateDrawer({
  open,
  onOpenChange,
  prefill,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  prefill?: EstimatePrefill;
}) {
  const navigate = useNavigate();
  const create = useCreateProposal();
  const createFromTemplate = useCreateProposalFromTemplate();
  const { data: templates = [] } = useProposalTemplates();
  const template = prefill?.templateId ? templates.find((t) => t.id === prefill.templateId) ?? null : null;

  const [title, setTitle] = useState(prefill?.title ?? "");
  const [clientName, setClientName] = useState(prefill?.clientName ?? "");
  const [clientEmail, setClientEmail] = useState(prefill?.clientEmail ?? "");
  const [clientPhone, setClientPhone] = useState(prefill?.clientPhone ?? "");
  const [location, setLocation] = useState(prefill?.location ?? "");
  const [brief, setBrief] = useState(prefill?.brief ?? "");
  const [jobProfile, setJobProfile] = useState<JobProfile>("full_contract");

  useEffect(() => {
    if (!open) return;
    setJobProfile("full_contract");
    setTitle(prefill?.title ?? "");
    setClientName(prefill?.clientName ?? "");
    setClientEmail(prefill?.clientEmail ?? "");
    setClientPhone(prefill?.clientPhone ?? "");
    setLocation(prefill?.location ?? "");
    setBrief(prefill?.brief ?? "");
  }, [open, prefill]);

  const isValid = title.trim().length > 0 && clientName.trim().length > 0;

  function reset() {
    setTitle("");
    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setLocation("");
    setBrief("");
  }

  function handleOpenChange(v: boolean) {
    if (!v) reset();
    onOpenChange(v);
  }

  async function handleSubmit() {
    if (!isValid) return;
    const input = {
      title: title.trim(),
      clientName: clientName.trim(),
      clientEmail: clientEmail.trim() || undefined,
      clientPhone: clientPhone.trim() || undefined,
      location: location.trim() || undefined,
      brief: brief.trim() || undefined,
      leadId: prefill?.leadId,
      jobProfile,
    };
    // a template creates the estimate and its first revision in one call
    const proposalId = prefill?.templateId
      ? (await createFromTemplate.mutateAsync({ ...input, templateId: prefill.templateId })).proposal.id
      : (await create.mutateAsync(input)).id;
    onOpenChange(false);
    navigate(`/precon/estimates/${proposalId}`);
  }

  const inputClass = "w-full";

  return (
    <FormDrawer
      open={open}
      onOpenChange={handleOpenChange}
      title="New estimate"
      description="Start with the client and the job. Add documents and decide whether to pursue it from the estimate."
      submitLabel="Create estimate"
      submitDisabled={!isValid}
      submitting={create.isPending || createFromTemplate.isPending}
      error={create.isError || createFromTemplate.isError ? "The estimate was not created. Check your connection and try again." : null}
      onSubmit={handleSubmit}
    >
      {template ? (
        <p className="bg-primary-50 px-3 py-2 text-xs text-primary-800">
          Starting from the <strong>{template.name}</strong> template ({JOB_PROFILE_LABEL[template.jobProfile]}). Its payment stages, terms and pack text are applied to the first revision.
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="prop-title">Job title *</Label>
        <Input
          id="prop-title"
          className={inputClass}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. 3-bedroom residential build"
          autoFocus
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="prop-client-name">Client name *</Label>
        <Input
          id="prop-client-name"
          className={inputClass}
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          placeholder="Full name or company"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="prop-client-email">Client email</Label>
        <Input
          id="prop-client-email"
          type="email"
          className={inputClass}
          value={clientEmail}
          onChange={(e) => setClientEmail(e.target.value)}
          placeholder="client@example.com"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="prop-client-phone">Client phone</Label>
        <Input
          id="prop-client-phone"
          className={inputClass}
          value={clientPhone}
          onChange={(e) => setClientPhone(e.target.value)}
          placeholder="+234 800 000 0000"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="prop-location">Site</Label>
        <Input
          id="prop-location"
          className={inputClass}
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="City, State"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Job profile *</Label>
        <JobProfilePicker value={jobProfile} onChange={setJobProfile} />
      </div>
      <div className="flex flex-col gap-1.5">
        {/* This text is printed on the client's proposal as the scope of works, so it must not read as private notes. */}
        <Label htmlFor="prop-brief">Scope of works</Label>
        <p className="text-xs text-gray-500">The client sees this on the proposal. Keep private notes in the activity log.</p>
        <ImageTextarea
          id="prop-brief"
          rows={3}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="Short description of the project scope…"
          className={cn(INPUT_CLASS, "h-auto min-h-24 resize-none py-3")}
        />
      </div>
    </FormDrawer>
  );
}
NewEstimateDrawer.displayName = "NewEstimateDrawer";
