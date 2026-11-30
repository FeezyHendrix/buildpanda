import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Input } from "@/components/atoms/input";
import { Label } from "@/components/atoms/label";
import { RadioCard } from "@/components/atoms/radio-card";
import { FormDrawer } from "@/components/molecules/form-drawer";
import type { TakeoffAudience } from "@/api/takeoffs";
import { useCreateTakeoff } from "@/hooks/use-takeoffs";
import { getApiErrorMessage } from "@/lib/api-error";
import { TAKEOFF_AUDIENCE_META, TAKEOFF_AUDIENCE_ORDER } from "@/lib/takeoff-meta";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * A take-off starts with a name and one question. No proposal, no lead: the
 * drawings are added on the next screen.
 */
export function NewTakeoffDrawer({ open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const create = useCreateTakeoff();
  const [title, setTitle] = useState("");
  const [audience, setAudience] = useState<TakeoffAudience>("interiors");

  function close(next: boolean) {
    if (!next) {
      setTitle("");
      setAudience("interiors");
      create.reset();
    }
    onOpenChange(next);
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={close}
      title="New take-off"
      description="Name the job and say what you are measuring. You add the drawings next."
      submitLabel="Create take-off"
      submitDisabled={title.trim() === ""}
      submitting={create.isPending}
      dirty={title.trim() !== ""}
      onDiscard={() => close(false)}
      error={create.isError ? getApiErrorMessage(create.error, "Could not create the take-off.") : null}
      onSubmit={() =>
        create.mutate(
          { title: title.trim(), audience },
          {
            onSuccess: (takeoff) => {
              close(false);
              navigate(`/measure/${takeoff.id}`);
            },
          },
        )
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <Label htmlFor="takeoff-title">Name</Label>
          <Input id="takeoff-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Adeyemi kitchen" maxLength={200} autoFocus />
        </div>
        <fieldset>
          <legend className="text-caption-l font-medium text-ink">What are you measuring?</legend>
          <p className="mt-0.5 text-caption-m text-ink-muted">This sets the words and units you see.</p>
          <div className="mt-3 flex flex-col gap-2">
            {TAKEOFF_AUDIENCE_ORDER.map((value) => (
              <RadioCard
                key={value}
                title={TAKEOFF_AUDIENCE_META[value].label}
                description={TAKEOFF_AUDIENCE_META[value].hint}
                selected={audience === value}
                onClick={() => setAudience(value)}
              />
            ))}
          </div>
        </fieldset>
      </div>
    </FormDrawer>
  );
}
NewTakeoffDrawer.displayName = "NewTakeoffDrawer";
