import { useState } from "react";
import { Label } from "@/components/atoms/label";
import { SearchableSelect } from "@/components/atoms/searchable-select";
import { FormDialog } from "@/components/molecules/form-dialog";
import { useProposals } from "@/hooks/use-proposals";
import { useLinkTakeoffProposal } from "@/hooks/use-takeoffs";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";

interface Props {
  takeoffId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Puts the take-off on a proposal. Its drawings and measurements move with it
 * and then show on the proposal's own tabs. The link cannot be undone here.
 */
export function LinkProposalDialog({ takeoffId, open, onOpenChange }: Props) {
  const { data, isPending } = useProposals({ limit: 100 });
  const link = useLinkTakeoffProposal(takeoffId);
  const [choice, setChoice] = useState<string | null>(null);

  // the picker works on text, so each option carries the proposal number to stay unique
  const options = (data?.rows ?? []).map((p) => ({ id: p.id, text: `${p.numberLabel} · ${p.title}` }));
  const chosen = options.find((o) => o.text === choice) ?? null;

  function close(next: boolean) {
    if (!next) {
      setChoice(null);
      link.reset();
    }
    onOpenChange(next);
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={close}
      title="Link to a proposal"
      description="The drawings and measurements in this take-off move onto the proposal. You cannot unlink them afterwards."
      submitLabel="Link take-off"
      submitDisabled={!chosen}
      submitting={link.isPending}
      error={link.isError ? getApiErrorMessage(link.error, "Could not link the take-off.") : null}
      onSubmit={() => {
        if (!chosen) return;
        link.mutate(chosen.id, {
          onSuccess: () => {
            toast("Take-off linked to the proposal.", "success");
            close(false);
          },
        });
      }}
    >
      <Label htmlFor="link-proposal">Proposal</Label>
      <SearchableSelect
        id="link-proposal"
        items={options.map((o) => o.text)}
        value={choice}
        onChange={setChoice}
        placeholder={isPending ? "Loading proposals" : "Choose a proposal"}
        searchPlaceholder="Search proposals"
        emptyText="No proposal matches. Create one in Pre-Construction first."
        disabled={isPending}
      />
    </FormDialog>
  );
}
LinkProposalDialog.displayName = "LinkProposalDialog";
