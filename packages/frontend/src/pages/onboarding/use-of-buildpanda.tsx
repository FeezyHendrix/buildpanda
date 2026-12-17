import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { clearOnboardingDraft, useOnboardingContext } from "@/layouts/onboarding-layout";
import { useCompleteOnboarding } from "@/hooks/use-onboarding";
import { toast } from "@/lib/toast";
import { Button } from "@/components/atoms/button";
import { icons2 } from "@/assets/icons2/icon2";
import { ReactSVG } from "react-svg";

// ── Options ───────────────────────────────────────────────────────────────────

const USAGE_OPTIONS = [
  {
    id: "manage-projects",
    label: "Manage Construction Projects",
    description: "Track milestones, payments and inspections.",
    Icon: icons2.crane,
  },
  {
    id: "proposals",
    label: "Create Proposals & Estimates",
    description: "Win more work with professional proposals.",
    Icon: icons2.folderBlack,
  },
  {
    id: "budgets",
    label: "Manage Budgets",
    description: "Track project costs and spending.",
    Icon: icons2.moneyBag,
  },
  {
    id: "site-progress",
    label: "Monitor Site Progress",
    description: "Daily logs, drone updates and inspections.",
    Icon: icons2.builder,
  },
  {
    id: "abroad",
    label: "Build from Abroad",
    description: "Monitor Nigerian projects remotely.",
    Icon: icons2.globe,
  },
] as const;

// ── Page ──────────────────────────────────────────────────────────────────────

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-8 flex items-center gap-1.5 text-[13px] font-medium text-[#767676] transition-colors hover:text-[#1E1E1E]"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 12L6 8l4-4" />
      </svg>
      Back
    </button>
  );
}

export default function OnboardingUsage() {
  const { data, update } = useOnboardingContext();
  const navigate = useNavigate();
  const completeOnboarding = useCompleteOnboarding();
  const { usage } = data;

  function toggle(id: string) {
    update({
      usage: usage.includes(id)
        ? usage.filter((u) => u !== id)
        : [...usage, id],
    });
  }

  function handleComplete() {
    // Without this a missing answer only came back as "Request failed" on the last step.
    if (!data.companyName.trim() || !data.country || !data.companySize) {
      toast("Your company details are missing. Fill in step 1 again.", "error");
      navigate("/onboarding");
      return;
    }
    if (!data.firstName.trim() || !data.lastName.trim()) {
      toast("Your name is missing. Fill in step 2 again.", "error");
      navigate("/onboarding/representative");
      return;
    }
    completeOnboarding.mutate(
      {
        companyName: data.companyName,
        country: data.country?.code ?? "",
        state: data.state,
        companySize: data.companySize ?? "",
        firstName: data.firstName,
        lastName: data.lastName,
        phoneCountryCode: data.phoneCountryCode,
        phone: data.phone,
        usage: data.usage,
      },
      {
        // The mutation seeds the status cache from the response, so the guard on
        // /dashboard already sees completed:true by the time we land.
        onSuccess: () => { clearOnboardingDraft(); navigate("/dashboard"); },
        onError: (err) => {
          const msg = err instanceof Error ? err.message : "Could not save onboarding data";
          toast(msg, "error");
        },
      },
    );
  }

  return (
    <div>
      <BackButton onClick={() => navigate("/onboarding/representative")} />

      <h4 className="font-heading text-h4 font-bold text-black-500">
        How will you use BuildPanda?
      </h4>
      <p className="mt-2 text-caption-l font-medium text-grey-450">
        Choose the option(s) that best matches your workflow
      </p>

      <div className="mt-8 space-y-3">
        {USAGE_OPTIONS.map(({ id, label, description, Icon }) => {
          const selected = usage.includes(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => toggle(id)}
              className={cn(
                "flex w-full flex-col items-start gap-4 border p-6 text-left transition-colors",
                selected
                  ? "border-none bg-primary-50"
                  : "border border-border bg-white hover:border-border hover:bg-transparent",
              )}
            >
              {/* Icon */}
              <ReactSVG
                src={Icon}
                className={cn("transition-colors", selected ? "[&_path]:fill-primary" : "[&_path]:fill-black")}
              />

              {/* Text */}
              <span className="flex flex-col gap-2">
                <span
                  className={cn(
                    "text-body-s font-semibold",
                    selected ? "text-primary" : "text-black-500",
                  )}
                >
                  {label}
                </span>
                <span className={cn("text-text-caption-l", selected ? "text-primary" : "text-grey-450")}>{description}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-10">
        <Button
          className="w-full h-11.5 disabled:bg-grey-50 disabled:text-black-500"
          disabled={usage.length === 0}
          loading={completeOnboarding.isPending}
          onClick={handleComplete}
        >
          Continue
        </Button>
      </div>
    </div>
  );
}
