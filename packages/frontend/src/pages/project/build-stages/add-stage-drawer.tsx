import type { BuildingPhase } from "@/api/building-phases";
import { useEffect, useState } from "react";

import { type StageStatus } from "@/lib/project-types";
import { TextInput } from "@/components/atoms/text-input";
import { Select } from "@/components/atoms/select";
import { FormDrawer } from "@/components/molecules/form-drawer";

export function AddStageDrawer({
  open,
  onOpenChange,
  phases,
  onCreatePhase,
  onSubmit,
  isSubmitting,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phases: BuildingPhase[];
  onCreatePhase: (name: string) => Promise<BuildingPhase>;
  onSubmit: (values: {
    name: string;
    buildingPhaseId: string;
    status: StageStatus;
    startDate: string | null;
    endDate: string | null;
    progressPercent: number;
  }) => void;
  isSubmitting: boolean;
  error: string | null;
}) {
  const [view, setView] = useState<"form" | "addPhase">("form");
  const [phase, setPhase] = useState<string>("");
  const [stageName, setStageName] = useState("");
  const [status, setStatus] = useState<StageStatus>("Pending");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [newPhaseName, setNewPhaseName] = useState("");

  useEffect(() => {
    if (open) {
      setView("form");
      setPhase("");
      setStageName("");
      setStatus("Pending");
      setStartDate("");
      setEndDate("");
      setNewPhaseName("");
    }
  }, [open]);

  const isValid = stageName.trim().length > 0 && Boolean(phase);

  async function handleCreatePhase() {
    const name = newPhaseName.trim();
    if (!name) return;
    try { const created = await onCreatePhase(name);
    setPhase(created.id);
    setNewPhaseName("");
    setView("form");
    } catch { /* The parent retains the phase mutation error. */ }
  }

  if (view === "addPhase") {
    return (
      <FormDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="Add Building Phase"
        description=""
        submitLabel="Save"
        submitDisabled={!newPhaseName.trim()}
        onSubmit={handleCreatePhase}
        footerVariant="stacked"
      >
        <button
          type="button"
          onClick={() => setView("form")}
          className="flex items-center gap-1 self-start text-sm font-medium text-[#111827] hover:underline"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5" />
            <path d="M12 19l-7-7 7-7" />
          </svg>
          Go Back
        </button>
        <div className="flex flex-col gap-1.5">
          <label className="text-[13px] font-medium text-[#1E1E1E]">
            Building Stage
          </label>
          <TextInput
            value={newPhaseName}
            onChange={setNewPhaseName}
            placeholder="Placeholder"
            autoFocus
          />
        </div>
      </FormDrawer>
    );
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Add New Stage"
      description="Create a new project stage to organize tasks, milestones, and progress. You can update or reorder stages later."
      submitLabel="Create New Stage"
      submitDisabled={!isValid}
      submitting={isSubmitting}
      error={error}
      onSubmit={() =>
        onSubmit({
          name: stageName.trim(), buildingPhaseId: phase,
          status,
          startDate: startDate || null,
          endDate: endDate || null,
          progressPercent:
            status === "Done" ? 100 : status === "InProgress" ? 50 : 0,
        })
      }
      footerVariant="stacked"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[13px] font-medium text-[#1E1E1E]">
            Building Phase
          </label>
          <button
            type="button"
            onClick={() => setView("addPhase")}
            className="text-xs font-medium text-[#004DE7] hover:underline"
          >
            + Add Building Phase
          </button>
        </div>
        <Select
          options={phases.map((p) => ({ value: p.id, label: p.name }))}
          value={phase || null}
          onChange={(v) => setPhase(v ?? "")}
          placeholder="Select Phase"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-[13px] font-medium text-[#1E1E1E]">
          Building Stage
        </label>
        <TextInput
          value={stageName}
          onChange={setStageName}
          placeholder="Placeholder"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-[13px] font-medium text-[#1E1E1E]">Status</label>
        <Select
          options={[
            { value: "Pending", label: "Not started" },
            { value: "InProgress", label: "In progress" },
            { value: "Done", label: "Completed" },
          ]}
          value={status}
          onChange={(v) => v && setStatus(v as StageStatus)}
          placeholder="Select Status"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label className="text-[13px] font-medium text-[#1E1E1E]">
            Start Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            placeholder="DD/MM/YYYY"
            className="h-11 w-full border border-[#EBEBEB] bg-white px-3.5 text-sm text-[#111827] outline-none placeholder:text-[#9CA3AF] focus:border-[#004DE7] focus:ring-1 focus:ring-[#004DE7]/10"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[13px] font-medium text-[#1E1E1E]">
            End Date
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            placeholder="DD/MM/YYYY"
            className="h-11 w-full border border-[#EBEBEB] bg-white px-3.5 text-sm text-[#111827] outline-none placeholder:text-[#9CA3AF] focus:border-[#004DE7] focus:ring-1 focus:ring-[#004DE7]/10"
          />
        </div>
      </div>
    </FormDrawer>
  );
}

