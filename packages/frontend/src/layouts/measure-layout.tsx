import { useEffect } from "react";
import { Outlet, useMatch } from "react-router-dom";
import { ErrorBoundary } from "@/components/atoms/error-boundary";
import { Spinner } from "@/components/atoms/spinner";
import { Navbar } from "@/components/organisms/navbar";
import { LAST_SUITE_KEY, SUITE_MEASURE, SuiteSwitcher } from "@/components/molecules/suite-switcher";
import { UserMenu } from "@/components/molecules/user-menu";
import { AbilityProvider } from "@/contexts/ability-context";
import { useAuthGuard } from "@/hooks/use-auth-guard";

// Measure has two screens, a list and a folder, so it needs no sidebar: the
// top bar carries the workspace switch and the page carries the rest.
// The bar is the same one the Construction workspace uses.
export default function MeasureLayout() {
  const { session, isPending, logout } = useAuthGuard();
  // The workspace is one focused screen with its own slim bar and a way back;
  // the app bar would take a row from the drawing and give nothing it needs.
  const focused = useMatch("/measure/takeoff/:sessionId") !== null;

  useEffect(() => {
    try {
      localStorage.setItem(LAST_SUITE_KEY, SUITE_MEASURE);
    } catch {
      // private mode: the next visit falls back to the default workspace
    }
  }, []);

  if (isPending) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }
  if (!session) return null;

  return (
    <div className="flex h-dvh flex-col">
      {focused ? null : (
      <Navbar
        className="print:hidden"
        showLogo
        sticky
        centerSlot={<SuiteSwitcher variant="underline-tabs" />}
        userSlot={<UserMenu name={session.user.name} email={session.user.email} avatarUrl={session.user.image} onLogout={logout} />}
      />
      )}
      <main className={focused ? "min-h-0 flex-1 overflow-hidden bg-white" : "flex-1 overflow-y-auto bg-white"}>
        <ErrorBoundary>
          {/* the take-off workspace gates its actions through the ability context */}
          <AbilityProvider>
            <Outlet />
          </AbilityProvider>
        </ErrorBoundary>
      </main>
    </div>
  );
}
