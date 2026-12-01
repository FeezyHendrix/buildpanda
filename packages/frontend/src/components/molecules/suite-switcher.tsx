import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useFeatureFlag } from "@/hooks/use-feature-flags";
import { useHasOrgPermission } from "@/hooks/use-organization";
import { cn } from "@/lib/utils";
import { ReactSVG } from "react-svg";
import { icons2 } from "@/assets/icons2/icon2";
import { Building2, DraftingCompass, Ruler } from "lucide-react";

const SUITE_ICON = { className: "size-4 shrink-0", strokeWidth: 1.7, "aria-hidden": true } as const;

const LAST_SUITE_KEY = "buildpanda:last-suite";
const SUITE_SALES = "sales";
const SUITE_CONSTRUCTION = "construction";
const SUITE_MEASURE = "measure";

const SUITES = [
  {
    id: SUITE_CONSTRUCTION,
    href: "/dashboard",
    label: "Construction",
    icon: <Building2 {...SUITE_ICON} />,
    matches: (pathname: string) =>
      pathname === "/dashboard" ||
      pathname.startsWith("/dashboard/") ||
      pathname.startsWith("/project/"),
  },
  {
    id: SUITE_SALES,
    href: "/sales",
    label: "Pre-Construction",
    icon: <DraftingCompass {...SUITE_ICON} />,
    matches: (pathname: string) => pathname === "/sales" || pathname.startsWith("/sales/"),
  },
  {
    id: SUITE_MEASURE,
    href: "/measure",
    label: "Measure",
    icon: <Ruler {...SUITE_ICON} />,
    matches: (pathname: string) => pathname === "/measure" || pathname.startsWith("/measure/"),
  },
] as const;

const MY_TEAM_HREF = "/dashboard/settings/team";

interface SuiteSwitcherProps {
  variant?: "sidebar" | "navbar" | "segmented" | "tabs" | "underline-tabs";
  className?: string;
}

function SuiteSwitcher({ variant = "navbar", className }: SuiteSwitcherProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();

  // Measure is offered only to people who may open it: its route sends anyone
  // else back to the dashboard, so an unpermitted link would be a dead end.
  const canMeasure = useHasOrgPermission("takeoffs", "view");
  const measureOn = useFeatureFlag("ai.automatedTakeoff");
  const suites = SUITES.filter((s) => s.id !== SUITE_MEASURE || (canMeasure && measureOn));
  const active = suites.find((s) => s.matches(location.pathname)) ?? suites[0]!;

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Underline tabs — full-height nav tabs for the dashboard navbar.
  if (variant === "underline-tabs") {
    const isMyTeam = location.pathname.startsWith(MY_TEAM_HREF);
    return (
      <div className={cn("flex h-full items-stretch", className)}>
        {SUITES.map((suite) => {
          const isActive = suite.id === active.id && !isMyTeam;
          const iconSrc = suite.id === SUITE_CONSTRUCTION ? icons2.construction : icons2.preConstruction;
          return (
            <Link
              key={suite.id}
              to={suite.href}
              onClick={() => localStorage.setItem(LAST_SUITE_KEY, suite.id)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-1.5 whitespace-nowrap px-4 text-[14px] font-medium transition-colors",
                "outline-none focus-visible:ring-2 focus-visible:ring-[#004DE7]/20",
                isActive ? "text-[#004DE7]" : "text-[#767676] hover:text-[#1E1E1E]",
              )}
            >
              <ReactSVG
                src={iconSrc}
                className={cn("shrink-0 [&_svg]:size-[18px]", isActive ? "[&_path]:fill-primary" : "[&_path]:fill-grey-450")}
              />
              <span>{suite.label}</span>
              {isActive && (
                <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-primary" />
              )}
            </Link>
          );
        })}
        <Link
          to={MY_TEAM_HREF}
          aria-current={isMyTeam ? "page" : undefined}
          className={cn(
            "relative flex items-center gap-1.5 whitespace-nowrap px-4 text-[14px] font-medium transition-colors",
            "outline-none focus-visible:ring-2 focus-visible:ring-[#004DE7]/20",
            isMyTeam ? "text-[#004DE7]" : "text-[#767676] hover:text-[#1E1E1E]",
          )}
        >
          <ReactSVG
            src={icons2.myTeam}
            className={cn("shrink-0 [&_svg]:size-[18px]", isMyTeam ? "[&_path]:fill-primary" : "[&_path]:fill-grey-450")}
          />
          <span>My Team</span>
          {isMyTeam && (
            <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-primary" />
          )}
        </Link>
      </div>
    );
  }

  // Horizontal pill tabs — used in the dashboard navbar.
  if (variant === "tabs") {
    return (
      <div className={cn("flex items-center gap-1 rounded-full bg-surface-alt p-1", className)}>
        {suites.map((suite) => {
          const isActive = suite.id === active.id;
          return (
            <Link
              key={suite.id}
              to={suite.href}
              onClick={() => localStorage.setItem(LAST_SUITE_KEY, suite.id)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-caption-l font-medium transition-colors",
                "outline-none focus-visible:shadow-focus",
                isActive
                  ? "bg-white text-ink shadow-sm"
                  : "text-ink-muted hover:text-ink-subtle",
              )}
            >
              <span className="text-caption-l leading-none">{suite.icon}</span>
              <span>{suite.label}</span>
            </Link>
          );
        })}
      </div>
    );
  }

  // Every workspace always visible as a segmented toggle — no dropdown needed
  // for a short list. Used in the full-height sidebar.
  if (variant === "segmented") {
    return (
      <div className={cn("flex flex-col gap-0.5 border border-[#EBEBEB] bg-[#F3F3F3] p-1", className)}>
        {suites.map((suite) => {
          const isActive = suite.id === active.id;
          return (
            <Link
              key={suite.id}
              to={suite.href}
              onClick={() => localStorage.setItem(LAST_SUITE_KEY, suite.id)}
              aria-current={isActive ? "true" : undefined}
              className={cn(
                "group flex items-center gap-3 px-3 py-2 text-caption-m font-medium transition-colors",
                "outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10",
                isActive
                  ? "bg-white text-primary shadow-sm"
                  : "text-black-500 hover:text-primary",
              )}
            >
              <span className="text-base leading-none">{suite.icon}</span>
              <span>{suite.label}</span>
            </Link>
          );
        })}
      </div>
    );
  }

  const trigger =
    variant === "sidebar" ? (
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-none px-1 py-1 outline-none focus-visible:shadow-focus"
        aria-haspopup="true"
        aria-expanded={open}
      >
        <span className="text-xl">{active.icon}</span>
        <span className="text-caption-l font-semibold text-ink">{active.label}</span>
        <ChevronDown />
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-2 rounded-full bg-white px-3 text-caption-l font-medium text-ink-subtle outline-none border border-line hover:bg-grey-50 focus-visible:shadow-focus"
        aria-haspopup="true"
        aria-expanded={open}
      >
        <span className="text-base leading-none">{active.icon}</span>
        <span>{active.label}</span>
        <ChevronDown />
      </button>
    );

  return (
    <div ref={ref} className={cn("relative", className)}>
      {trigger}

      {open && (
        <div
          className={cn(
            "absolute z-50 mt-1 w-52 overflow-hidden rounded-none border border-line bg-white py-1 shadow-lg",
            variant === "sidebar" ? "left-3 top-full" : "right-0 top-full",
          )}
          role="menu"
        >
          <p className="px-3 pb-1 pt-2 text-caption-s font-semibold uppercase tracking-widest text-ink-muted">
            Workspaces
          </p>
          {suites.map((suite) => {
            const isActive = suite.id === active.id;
            const baseClass =
              "flex items-center gap-3 px-3 py-2.5 text-caption-l font-medium";
            if (isActive) {
              return (
                <div
                  key={suite.id}
                  className={cn(baseClass, "bg-blue-50 text-primary-500")}
                  aria-current="true"
                >
                  <span className="text-base">{suite.icon}</span>
                  <span>{suite.label}</span>
                  <CheckMark />
                </div>
              );
            }
            return (
              <Link
                key={suite.id}
                to={suite.href}
                onClick={() => {
                  localStorage.setItem(LAST_SUITE_KEY, suite.id);
                  setOpen(false);
                }}
                className={cn(baseClass, "text-ink-muted hover:bg-grey-50")}
                role="menuitem"
              >
                <span className="text-base">{suite.icon}</span>
                <span>{suite.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ChevronDown() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-3.5 text-ink-muted">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="ml-auto size-3.5 opacity-60">
      <polyline points="20 6 9 17 4 12" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

SuiteSwitcher.displayName = "SuiteSwitcher";

export { SuiteSwitcher, LAST_SUITE_KEY, SUITE_SALES, SUITE_CONSTRUCTION, SUITE_MEASURE };
