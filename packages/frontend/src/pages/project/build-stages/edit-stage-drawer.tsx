import { useEffect, useState } from "react";

import { type Stage, type StageStatus } from "@/lib/project-types";
import { TextInput } from "@/components/atoms/text-input";
import { Select } from "@/components/atoms/select";
import { FormDrawer } from "@/components/molecules/form-drawer";

import type { BuildingPhase } from "@/api/building-phases";
export function EditStageDrawer({
  phases,
  open,
  onOpenChange,
  stage,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stage: Stage;
  phases: BuildingPhase[];
  onSubmit: (values: any) => void;
}) {
  const [phase, setPhase] = useState(stage.buildingPhaseId ?? "");
  const [name, setName] = useState(stage.name);
  const [status, setStatus] = useState<StageStatus>(stage.status);
  const [startDate, setStartDate] = useState(stage.startDate ?? "");
  const [endDate, setEndDate] = useState(stage.endDate ?? "");

  useEffect(() => {
    if (open) {
      setPhase(stage.buildingPhaseId ?? "");
      setName(stage.name);
      setStatus(stage.status);
      setStartDate(stage.startDate ?? "");
      setEndDate(stage.endDate ?? "");
    }
  }, [open, stage]);

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Build Stage"
      description=""
      submitLabel="Save Changes"
      submitDisabled={!name.trim()}
      onSubmit={() =>
        onSubmit({
          name: name.trim(), buildingPhaseId: phase,
          status,
          startDate: startDate || null,
          endDate: endDate || null,
          progressPercent: stage.progressPercent,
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
            className="text-xs font-medium text-[#004DE7] hover:underline"
          >
            + Add Building Phase
          </button>
        </div>
        <Select
          options={phases.map((item) => ({ value: item.id, label: item.name }))}
          value={phase || null}
          onChange={(v) => setPhase(v ?? "")}
          placeholder="Select Phase"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label className="text-[13px] font-medium text-[#1E1E1E]">
          Building Stage
        </label>
        <TextInput value={name} onChange={setName} placeholder="Placeholder" />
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
            className="h-11 w-full border border-[#EBEBEB] bg-white px-3.5 text-sm outline-none focus:border-[#004DE7]"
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
            className="h-11 w-full border border-[#EBEBEB] bg-white px-3.5 text-sm outline-none focus:border-[#004DE7]"
          />
        </div>
      </div>
    </FormDrawer>
  );
}

