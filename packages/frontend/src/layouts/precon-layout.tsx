import { Fragment, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ErrorBoundary } from "@/components/atoms/error-boundary";
import { Spinner } from "@/components/atoms/spinner";
import { Navbar } from "@/components/organisms/navbar";
import { UserMenu } from "@/components/molecules/user-menu";
import {
  SuiteSwitcher,
  LAST_SUITE_KEY,
  SUITE_SALES,
} from "@/components/molecules/suite-switcher";
import { authClient } from "@/lib/auth-client";
import { AbilityProvider } from "@/contexts/ability-context";
import { useFeatureFlag, useFeatureFlags } from "@/hooks/use-feature-flags";
import { useOrgPermissions } from "@/hooks/use-organization";
import logo from "@/assets/images/logo.svg";
import { icons2 } from "@/assets/icons2/icon2";
import { ProjectNavLink } from "@/components/organisms/project-sidebar/nav-components";

export { LAST_SUITE_KEY, SUITE_SALES };
export { SUITE_CONSTRUCTION } from "@/components/molecules/suite-switcher";

const preconNav: Array<{
  label: string;
  to: string;
  flag?: string;
  permission?: { resource: string; action: string };
  section?: string;
  /** An icons2 asset, the same set the project sidebar draws from. */
  Icon: string;
}> = [
  {
    label: "Estimates",
    to: "/precon/estimates",
    flag: "sales.proposals",
    permission: { resource: "proposals", action: "view" },
    Icon: icons2.agreement,
  },
  {
    label: "Enquiries",
    to: "/precon/enquiries",
    flag: "sales.leads",
    permission: { resource: "leads", action: "view" },
    Icon: icons2.addUser,
  },
  {
    label: "Library",
    to: "/precon/library",
    permission: { resource: "rateCards", action: "view" },
    Icon: icons2.list,
  },
  {
    label: "Team",
    to: "/precon/team",
    permission: { resource: "teamMembers", action: "manage" },
    section: "People & Admin",
    Icon: icons2.team,
  },
  {
    label: "Settings",
    to: "/precon/settings",
    section: "People & Admin",
    Icon: icons2.settings,
  },
];

interface SidebarUser {
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
}

function ChevronRightIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 4l4 4-4 4" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 4l10 10M14 4L4 14" />
    </svg>
  );
}

function PreconSidebar({
  user,
  onLogout,
  open,
  onClose,
  onOpen,
  collapsed,
  onToggleCollapsed,
}: {
  user: SidebarUser;
  onLogout: () => void;
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const { data: flagsData } = useFeatureFlags();
  const { data: permissionsData } = useOrgPermissions();
  // Not cosmetic: a route the person may not open redirects away, so an
  // unpermitted link would eject them from preconstruction.
  const visibleNav = preconNav.filter((item) => {
    const flagOn =
      !item.flag || (flagsData?.flags.find((f) => f.key === item.flag)?.enabled ?? true);
    const permitted =
      !item.permission ||
      (permissionsData?.permissions?.[item.permission.resource] ?? []).includes(
        item.permission.action,
      );
    return flagOn && permitted;
  });

  return (
    <>
      {/* Mobile backdrop */}
      <div
        aria-hidden="true"
        className={cn(
          "fixed inset-0 z-40 bg-black/50 transition-opacity duration-300 lg:hidden",
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
        )}
        onClick={onClose}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="absolute top-4 left-[256px] flex size-9 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"
        >
          <XIcon />
        </button>
      </div>

      {/* Wrapper handles slide animation; tab hangs off the right edge */}
      <div
        className={cn(
          "relative",
          "fixed inset-y-0 left-0 z-50 transition-transform duration-300 ease-in-out",
          open ? "translate-x-0" : "-translate-x-full",
          "lg:relative lg:inset-auto lg:translate-x-0 lg:max-h-full lg:shrink-0 lg:transition-[width]",
          collapsed ? "lg:w-0" : "lg:w-[260px]",
        )}
      >
        {/* Pull-tab */}
        <button
          type="button"
          onClick={open ? onClose : onOpen}
          aria-label={open ? "Close sidebar" : "Open sidebar"}
          className={cn(
            "absolute right-0 top-1/2 -translate-y-1/2 translate-x-full",
            "flex h-14 w-7 items-center justify-center",
            "border border-l-0 border-line-disabled bg-surface-alt shadow-sm",
            "lg:hidden",
          )}
        >
          <ChevronRightIcon />
        </button>

        {collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Show sidebar"
            aria-expanded={false}
            aria-controls="precon-sidebar"
            className="absolute left-0 top-3 z-30 hidden size-9 items-center justify-center border border-l-0 border-line-disabled bg-surface-alt text-ink-muted shadow-sm outline-none transition-colors hover:bg-grey-100 hover:text-ink focus-visible:shadow-focus lg:flex"
          >
            <ChevronRightIcon />
          </button>
        ) : null}

        <aside id="precon-sidebar" className={cn("flex h-full w-[260px] flex-col border-r border-border bg-[#FAFAFA]", collapsed && "lg:invisible")}>
          <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#EBEBEB] px-4">
            <Link to="/precon/estimates" aria-label="BuildPanda home">
              <img src={logo} alt="BuildPanda" className="h-8 w-auto" />
            </Link>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Hide sidebar"
              aria-expanded={true}
              aria-controls="precon-sidebar"
              className="hidden size-8 shrink-0 rotate-180 items-center justify-center text-ink-muted outline-none transition-colors hover:bg-grey-100 hover:text-ink focus-visible:shadow-focus lg:flex"
            >
              <ChevronRightIcon />
            </button>
          </div>

          <div className="px-4 pt-5">
            <SuiteSwitcher variant="segmented" />
          </div>

          <nav aria-label="Preconstruction" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-4 pb-4 pt-4 no-scrollbar">
            {visibleNav.map((item, index) => (
              <Fragment key={item.to}>
                {item.section && item.section !== visibleNav[index - 1]?.section ? (
                  <p className="pt-2 text-caption-s font-bold uppercase tracking-[20%] text-grey-450">
                    {item.section}
                  </p>
                ) : null}
                <ProjectNavLink item={{ label: item.label, slug: item.to, Icon: item.Icon, to: item.to }} onClose={onClose} />
              </Fragment>
            ))}
          </nav>

          <div className="border-t border-[#EBEBEB] px-4 py-3">
            <UserMenu
              variant="full"
              name={user.name}
              email={user.email}
              avatarUrl={user.avatarUrl}
              onLogout={onLogout}
            />
          </div>
        </aside>
      </div>
    </>
  );
}

function FullPageLoader() {
  return (
    <div className="flex h-dvh items-center justify-center">
      <Spinner size="lg" />
    </div>
  );
}

export default function PreconLayout() {
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { key: locationKey } = useLocation();
  // Hiding the rail reclaims width for a wide table; the choice holds until the person leaves the page.
  const [sidebarPreference, setSidebarPreference] = useState<{ locationKey: string; collapsed: boolean } | null>(null);
  const collapsed = sidebarPreference?.locationKey === locationKey ? sidebarPreference.collapsed : false;
  const notificationsEnabled = useFeatureFlag("collaboration.notifications");

  // Stamp the last suite so the home redirect returns here for company users
  useEffect(() => {
    localStorage.setItem(LAST_SUITE_KEY, SUITE_SALES);
  }, []);

  if (isPending) return <FullPageLoader />;
  if (!session?.user) return null;

  async function handleLogout() {
    await authClient.signOut();
    navigate("/auth/sign-in");
  }

  return (
    <div className="flex h-dvh">
      <PreconSidebar
        user={{
          name: session.user.name,
          email: session.user.email,
          avatarUrl: session.user.image,
        }}
        onLogout={handleLogout}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpen={() => setSidebarOpen(true)}
        collapsed={collapsed}
        onToggleCollapsed={() => setSidebarPreference({ locationKey, collapsed: !collapsed })}
      />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar showLogo={false} sticky showNotifications={notificationsEnabled} />
        <main className="flex-1 overflow-y-auto bg-white no-scrollbar">
          <ErrorBoundary>
            <AbilityProvider>
              <Outlet />
            </AbilityProvider>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
