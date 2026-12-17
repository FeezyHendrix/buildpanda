import { OptionCard } from "@/components/atoms/option-card";
import milestoneIcon from "@/assets/icons/milestone-icon.svg";
import buildHomeIcon from "@/assets/icons/build-a-new-home-icon.svg";
import folderIcon from "@/assets/icons/folder.colored.icon.svg";
import { useFeatureFlag } from "@/hooks/use-feature-flags";

interface StartStepProps {
  onSelect: (mode: "programme" | "shell" | "file") => void;
  isCreating: boolean;
}

export function StartStep({ onSelect, isCreating }: StartStepProps) {
  const isProgrammeImportEnabled = useFeatureFlag("ai.programmeImport");
  const isProjectFileImportEnabled = useFeatureFlag("ai.projectFileImport");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center text-center mt-12">
      <h1 className="mb-3 text-h6 font-semibold text-ink text-balance">
        Set up a project
      </h1>
      <p className="text-ink-muted mb-12 max-w-2xl">
        Choose how you want to start. You can build your project from an existing schedule, or start from scratch.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full text-left">
        {isProjectFileImportEnabled && (
          <OptionCard
            title="I have a project file"
            subtitle="Upload an Excel handover doc or workbook. We'll extract the structured details automatically."
            icon={<img src={folderIcon} alt="" className="size-12" />}
            selected={false}
            onClick={() => {
              if (!isCreating) onSelect("file");
            }}
          />
        )}
        {isProgrammeImportEnabled && (
          <OptionCard
            title="Start from a programme"
            subtitle="Upload your programme of work as a PDF, photo, Excel, Word or Microsoft Project XML file. Panda AI arranges it into phases, activities and milestones."
            icon={<img src={milestoneIcon} alt="" className="size-12" />}
            selected={false}
            onClick={() => {
              if (!isCreating) onSelect("programme");
            }}
          />
        )}
        <OptionCard
          title="Start from scratch / details"
          subtitle="Enter manual details. Best if you don't have a schedule yet, or if you only have a BoQ or drawings."
          icon={<img src={buildHomeIcon} alt="" className="size-12" />}
          selected={false}
          onClick={() => {
            if (!isCreating) onSelect("shell");
          }}
        />
      </div>
    </div>
  );
}
