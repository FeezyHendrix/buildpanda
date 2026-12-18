import type { ReactElement } from "react";
import type { RouteObject } from "react-router-dom";
import type { FeatureFlagKey } from "@/lib/feature-flags";
import { lazyRoute as lazy } from "@/lib/lazy-route";
import { OrgPermissionGate, RequireCompany, SalesFeatureFlagGate } from "@/lib/route-guards";
import { LegacySalesRedirect, PreconHome } from "@/pages/precon/redirects";

const PreconLayout = lazy(() => import("@/layouts/precon-layout"));
const Estimates = lazy(() => import("@/pages/precon/estimates"));
const EstimateWorkspace = lazy(() => import("@/pages/precon/estimate-workspace"));
const Enquiries = lazy(() => import("@/pages/precon/enquiries"));
const Library = lazy(() => import("@/pages/precon/settings/rate-library"));
const Settings = lazy(() => import("@/pages/precon/settings"));
const ComplianceDocs = lazy(() => import("@/pages/precon/settings/compliance-docs"));
const Templates = lazy(() => import("@/pages/precon/settings/templates"));
const TeamSettings = lazy(() => import("@/pages/dashboard/settings/team"));

/** A page behind a product switch and one permission; either one missing sends the person to a page they can use. */
function gated(el: ReactElement, permission: [resource: string, action: string], flag?: FeatureFlagKey) {
  const allowed = (
    <OrgPermissionGate resource={permission[0]} action={permission[1]}>
      {el}
    </OrgPermissionGate>
  );
  return flag ? <SalesFeatureFlagGate flag={flag}>{allowed}</SalesFeatureFlagGate> : allowed;
}

/**
 * Preconstruction: an estimate from the enquiry to the accepted proposal.
 * The estimate's id and its open tab are in the address, so Back, a reload and
 * a shared link all land where the person was.
 */
export const preconRoutes: RouteObject[] = [
  {
    path: "/precon",
    element: (
      <RequireCompany>
        <PreconLayout />
      </RequireCompany>
    ),
    children: [
      { index: true, element: <PreconHome /> },
      { path: "estimates", element: gated(<Estimates />, ["proposals", "view"], "sales.proposals") },
      { path: "estimates/:id", element: gated(<EstimateWorkspace />, ["proposals", "view"], "sales.proposals") },
      { path: "estimates/:id/:tab", element: gated(<EstimateWorkspace />, ["proposals", "view"], "sales.proposals") },
      { path: "enquiries", element: gated(<Enquiries />, ["leads", "view"], "sales.leads") },
      { path: "library", element: gated(<Library />, ["rateCards", "view"]) },
      { path: "team", element: gated(<TeamSettings />, ["teamMembers", "manage"]) },
      { path: "settings", element: <Settings /> },
      { path: "settings/compliance-docs", element: <SalesFeatureFlagGate flag="compliance.companyDocuments"><ComplianceDocs /></SalesFeatureFlagGate> },
      { path: "settings/templates", element: gated(<Templates />, ["proposals", "view"], "sales.proposals") },
    ],
  },
  // The area was called Sales; bookmarks, emails and notifications still point there.
  { path: "/sales/*", element: <LegacySalesRedirect /> },
];
