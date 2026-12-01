import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import type { PreconSnapshot } from "@/api/precon";
import { usePreconPresence } from "@/hooks/use-precon";
import { useMeasureProfile } from "@/lib/measure-profile";
import { PRECON_STATUS_LABEL, PRECON_STATUS_TONE, describeScope } from "@/lib/precon-meta";
import { cn } from "@/lib/utils";
import { NotificationsMenu } from "@/components/molecules/notifications-menu";
import { UserMenu } from "@/components/molecules/user-menu";
import { useAuthGuard } from "@/hooks/use-auth-guard";
import { PresenceAvatars } from "./presence-avatars";
import type { PreconStep, PreconStepKey } from "./precon-stepper";

interface Props {
  snapshot: PreconSnapshot;
  step: PreconStepKey;
  steps: readonly PreconStep[];
  reachable: ReadonlySet<PreconStepKey>;
  reviewing: boolean;
  onSelectStep: (step: PreconStepKey) => void;
  /** The view switch for the sheet step; absent on the other steps. */
  viewControl?: ReactNode;
  /** Off the sheet there is no request bar, so the bar offers the drawer instead. */
  onAskPanda?: () => void;
  /** The take-off this drawing belongs to; the bar leads with it when known. */
  takeoffTitle?: string | null;
}

/**
 * The one row above the workspace: where you are, the three steps, who else is
 * here and the next action. Everything else on the screen is the work itself.
 */
export function WorkspaceBar({ snapshot, step, steps, reachable, reviewing, onSelectStep, viewControl, onAskPanda, takeoffTitle = null }: Props) {
  const { session, progress } = snapshot;
  const { plain } = useMeasureProfile();
  const presence = usePreconPresence(session.id);
  const { session: auth, logout } = useAuthGuard();
  // your own avatar is the user menu; the stack is for the other people here
  const others = presence.filter((user) => user.id !== auth?.user?.id);
  const manual = session.takeoffKind === "manual";
  const running = session.status === "generating" || session.status === "uploading";
  // back goes where the person came from: the proposal when there is one, else the take-off folder
  const back = session.proposalId
    ? { to: `/sales/proposals/${session.proposalId}?tab=drawings`, label: "Back to proposal" }
    : session.takeoffId
      ? { to: `/measure/${session.takeoffId}`, label: "Back to take-off" }
      : { to: "/measure", label: "Back to take-offs" };

  const index = steps.findIndex((s) => s.key === step);
  const next = index >= 0 ? steps[index + 1] : undefined;
  const count = `${progress.total} measurement${progress.total === 1 ? "" : "s"}`;
  // under a take-off's name the drawing is the detail; alone it is the title
  const meta = plain
    ? takeoffTitle ? `${session.title} · ${count}` : count
    : [manual ? "By hand" : "Panda AI", describeScope(session.scope), session.planId ? `Rev ${session.revision}` : null, reviewing && !manual ? `${progress.verified}/${progress.total} verified` : null]
        .filter(Boolean)
        .join(" · ");

  return (
    <header className="grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-line bg-white px-3">
      <div className="flex min-w-0 items-center gap-3">
      <Link
        to={back.to}
        aria-label={back.label}
        title={back.label}
        className="flex size-8 shrink-0 items-center justify-center rounded-none text-ink-muted outline-none hover:bg-grey-100 focus-visible:shadow-focus"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
      </Link>
      <div className="min-w-0 shrink">
        <h1 className="truncate text-caption-l font-semibold leading-tight text-ink">{takeoffTitle ?? session.title}</h1>
        <p className="truncate text-caption-m leading-tight text-ink-muted">{meta}</p>
      </div>
      {/* a take-off that is working or has failed says so; a ready one needs no badge */}
      {reviewing ? null : (
        <Badge tone={PRECON_STATUS_TONE[session.status]} dot={running}>
          {manual && running ? "Preparing the drawing" : PRECON_STATUS_LABEL[session.status]}
        </Badge>
      )}
      </div>

      <nav aria-label="Take-off steps" className="flex shrink-0 items-center gap-1">
        {steps.map((s) => {
          const active = s.key === step;
          const open = reachable.has(s.key) || active;
          return (
            <button
              key={s.key}
              type="button"
              title={s.hint}
              aria-current={active ? "step" : undefined}
              disabled={!open}
              onClick={() => onSelectStep(s.key)}
              className={cn(
                "h-8 rounded-none px-3 text-caption-m font-semibold outline-none focus-visible:shadow-focus",
                active ? "bg-primary-50 text-primary-700" : open ? "text-ink-subtle hover:bg-grey-100" : "text-ink-disabled",
              )}
            >
              {s.label}
            </button>
          );
        })}
      </nav>

      <div className="flex min-w-0 items-center justify-end gap-2">
        {reviewing ? <PresenceAvatars users={others} currentUserId={auth?.user?.id ?? null} /> : null}
        {viewControl}
        {reviewing && onAskPanda ? (
          <Button size="sm" variant="secondary" onClick={onAskPanda}>
            <Sparkles className="mr-1.5 size-3.5" aria-hidden="true" />
            Ask Panda
          </Button>
        ) : null}
        {reviewing && next && reachable.has(next.key) ? (
          <Button size="sm" className="max-2xl:hidden" onClick={() => onSelectStep(next.key)}>
            {next.label}
            <ArrowRight className="ml-1.5 size-3.5" aria-hidden="true" />
          </Button>
        ) : null}
        {/* the same bell and account pairing as every other top bar */}
        <NotificationsMenu />
        {auth ? <UserMenu name={auth.user.name} email={auth.user.email} avatarUrl={auth.user.image} onLogout={logout} showName={false} /> : null}
      </div>
    </header>
  );
}
WorkspaceBar.displayName = "WorkspaceBar";
