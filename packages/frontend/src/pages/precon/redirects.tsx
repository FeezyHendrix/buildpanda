import { Navigate, useLocation } from "react-router-dom";
import { Spinner } from "@/components/atoms/spinner";
import { useFeatureFlags } from "@/hooks/use-feature-flags";
import { useOrgPermissions } from "@/hooks/use-organization";

/**
 * Where preconstruction opens: the first page this person may use. Each page
 * sends a person it refuses back here, so this must never pick a page that
 * would refuse them again.
 */
export function PreconHome() {
  const { data: flags, isPending: flagsPending } = useFeatureFlags();
  const { data: access, isPending: accessPending } = useOrgPermissions();
  if (flagsPending || accessPending) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="md" />
      </div>
    );
  }
  const on = (key: string) => flags?.flags.find((f) => f.key === key)?.enabled ?? true;
  const can = (resource: string, action: string) => (access?.permissions?.[resource] ?? []).includes(action);
  if (on("sales.proposals") && can("proposals", "view")) return <Navigate to="/precon/estimates" replace />;
  if (on("sales.leads") && can("leads", "view")) return <Navigate to="/precon/enquiries" replace />;
  if (can("rateCards", "view")) return <Navigate to="/precon/library" replace />;
  return <Navigate to="/precon/settings" replace />;
}
PreconHome.displayName = "PreconHome";

const TAB_FROM_OLD_QUERY: Record<string, string> = { drawings: "documents", takeoffs: "takeoff", estimate: "boq" };

/** The new address for a link written when this area was called Sales. */
export function legacySalesPath(pathname: string, search: string): string {
  const rest = pathname.replace(/^\/sales\/?/, "").replace(/\/$/, "");
  const params = new URLSearchParams(search);
  let to = "/precon";
  const estimate = /^proposals\/([^/]+)$/.exec(rest);
  if (estimate) {
    const tab = TAB_FROM_OLD_QUERY[params.get("tab") ?? ""];
    params.delete("tab");
    to = `/precon/estimates/${estimate[1]}${tab ? `/${tab}` : ""}`;
  } else if (rest === "proposals") to = "/precon/estimates";
  else if (rest === "leads") to = "/precon/enquiries";
  else if (rest.startsWith("takeoff/")) to = `/measure/${rest}`;
  else if (rest === "settings/rate-library") to = "/precon/library";
  else if (rest === "team" || rest === "settings" || rest.startsWith("settings/")) to = `/precon/${rest}`;
  const query = params.toString();
  return `${to}${query ? `?${query}` : ""}`;
}

export function LegacySalesRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={`${legacySalesPath(pathname, search)}${hash}`} replace />;
}
LegacySalesRedirect.displayName = "LegacySalesRedirect";
