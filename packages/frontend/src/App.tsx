import { createBrowserRouter, Navigate, RouterProvider, useLocation, useParams, useRouteError } from "react-router-dom";
import * as Sentry from "@sentry/react";
import { lazy as reactLazy, type ComponentType, type ReactElement } from "react";
import type { FeatureFlagKey } from "@/lib/feature-flags";
import { LEGACY_FINANCE_PATHS, resolveLegacyFinancePath } from "@/lib/finance-routes";
import {
  HomeRedirect,
  RequireAuth,
  RequireCompany,
  RequireOnboarding,
  ProjectFeatureFlagGate,
  ProjectPermissionGate,
  OrgPermissionGate,
  SalesFeatureFlagGate,
} from "@/lib/route-guards";
import { Toaster } from "@/components/atoms/toaster";
import { withMaintenanceMode } from "@/lib/with-maintenance-mode";
import { ErrorFallback } from "@/components/atoms/error-fallback";

function RouterErrorPage() {
  const routeError = useRouteError();
  const error =
    routeError instanceof Error
      ? routeError
      : new Error(
          typeof (routeError as { statusText?: string; message?: string })?.statusText === "string"
            ? (routeError as { statusText: string }).statusText
            : typeof (routeError as { message?: string })?.message === "string"
              ? (routeError as { message: string }).message
              : "An unexpected error occurred",
        );
  return <ErrorFallback error={error} reset={() => window.location.reload()} />;
}

// After a deploy, Vite emits new hashed chunk filenames. A browser holding a
// stale index.html (or an open tab) requests an old chunk that no longer exists
// and the dynamic import rejects. Reload once to fetch the fresh entry + chunks
// instead of crashing the route; a session flag prevents an infinite loop.
function lazy<T extends ComponentType<unknown>>(factory: () => Promise<{ default: T }>) {
  const RELOAD_KEY = "buildpanda:chunk-reloaded";
  return reactLazy(() =>
    factory()
      .then((mod) => {
        sessionStorage.removeItem(RELOAD_KEY);
        return mod;
      })
      .catch((error: unknown) => {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, "1");
          window.location.reload();
          return new Promise<{ default: T }>(() => {}); // hold render until reload
        }
        throw error;
      }),
  );
}

const AuthLayout = lazy(() => import("@/layouts/auth-layout"));
const SignUp = lazy(() => import("@/pages/auth/sign-up"));
const SignIn = lazy(() => import("@/pages/auth/sign-in"));
const ForgotPassword = lazy(() => import("@/pages/auth/forgot-password"));
const ResetPassword = lazy(() => import("@/pages/auth/reset-password"));
const VerifyEmail = lazy(() => import("@/pages/auth/verify-email"));

const OnboardingLayout = lazy(() => import("@/layouts/onboarding-layout"));
const OnboardingCompanyInfo = lazy(() => import("@/pages/onboarding/company-info"));
const OnboardingRepresentative = lazy(() => import("@/pages/onboarding/representative"));
const OnboardingUsage = lazy(() => import("@/pages/onboarding/use-of-buildpanda"));

const DashboardLayout = lazy(() => import("@/layouts/dashboard-layout"));
const SalesLayout = lazy(() => import("@/layouts/sales-layout"));
const MeasureLayout = lazy(() => import("@/layouts/measure-layout"));
const MeasurePage = lazy(() => import("@/pages/measure/index"));
const TakeoffFolderPage = lazy(() => import("@/pages/measure/takeoff"));
const TakeoffDocumentPage = lazy(() => import("@/pages/measure/document"));
const ProgrammeSheetPage = lazy(() => import("@/pages/measure/programme-sheet"));
const SalesDashboard = lazy(() => import("@/pages/sales/index"));
const SalesLeads = lazy(() => import("@/pages/sales/leads"));
const SalesProposals = lazy(() => import("@/pages/sales/proposals"));
const SalesPreconSession = lazy(() => import("@/pages/sales/precon-session"));
const SalesProposalWorkspace = lazy(() => import("@/pages/sales/proposal-workspace"));
const SalesSettings = lazy(() => import("@/pages/sales/settings"));
const SalesRateLibrary = lazy(() => import("@/pages/sales/settings/rate-library"));
const SalesComplianceDocs = lazy(() => import("@/pages/sales/settings/compliance-docs"));
const SalesProposalTemplates = lazy(() => import("@/pages/sales/settings/templates"));
const ProjectLayout = lazy(() => import("@/layouts/project-layout"));
const Dashboard = lazy(() => import("@/pages/dashboard"));
const SettingsPage = lazy(() => import("@/pages/dashboard/settings"));
const TeamSettings = lazy(() => import("@/pages/dashboard/settings/team"));
const NotificationSettings = lazy(() => import("@/pages/dashboard/settings/notifications"));
const AcceptInvitation = lazy(
  () => import("@/pages/accept-invitation"),
);
const CreateProject = lazy(() => import("@/pages/project/create"));
const ImportWizard = lazy(() => import("@/pages/import"));

const ProjectChat = lazy(() => import("@/pages/project/chat"));

const ProjectOverview = lazy(() => import("@/pages/project/overview"));
const ProjectUpdates = lazy(() => import("@/pages/project/updates"));
const ProjectFinances = lazy(() => import("@/pages/project/finances"));
const ProjectContractsPhasesPage = lazy(() => import("@/pages/project/finances/contracts-phases-page"));
const ProjectExpensesPage = lazy(() => import("@/pages/project/finances/expenses-page"));
const ProjectBudgetInvoicesPage = lazy(() => import("@/pages/project/finances/budget-invoices-page"));
const ProjectChangeOrdersPage = lazy(() => import("@/pages/project/finances/change-orders-page"));
const ProjectPandaAi = lazy(() => import("@/pages/project/panda-ai"));
const ProjectMaterials = lazy(() => import("@/pages/project/materials"));
const ProjectMaterialLog = lazy(() => import("@/pages/project/material-log"));
const ProjectMaterialApprovals = lazy(() => import("@/pages/project/material-approvals"));
const ProjectEquipmentRequests = lazy(() => import("@/pages/project/equipment-requests"));
const ProjectSuppliers = lazy(() => import("@/pages/project/suppliers"));
const ProjectLookAheads = lazy(() => import("@/pages/project/look-aheads"));
const ProjectDocuments = lazy(() => import("@/pages/project/documents"));
const ProjectPlans = lazy(() => import("@/pages/project/plans"));
const ProjectMediaLibrary = lazy(() => import("@/pages/project/media-library"));
const DrawingReviewWorkspace = lazy(() => import("@/pages/plan-review"));
const ProjectTeam = lazy(() => import("@/pages/project/team"));
const ProjectInspections = lazy(() => import("@/pages/project/inspections"));
const ProjectSettings = lazy(() => import("@/pages/project/settings"));
const ProjectActivities = lazy(() => import("@/pages/project/activities"));
const ProjectSchedule = lazy(() => import("@/pages/project/schedule"));
const ProjectDailyLog = lazy(() => import("@/pages/project/daily-log"));
const ProjectStages = lazy(() => import("@/pages/project/stages"));
const ProjectBuildings = lazy(() => import("@/pages/project/buildings"));
const ProjectTasks = lazy(() => import("@/pages/project/tasks"));
const ProjectRfis = lazy(() => import("@/pages/project/rfis"));
const ProjectBim = lazy(() => import("@/pages/project/bim"));
const ProjectApprovals = lazy(() => import("@/pages/project/approvals"));
const ProjectSelections = lazy(() => import("@/pages/project/selections"));
const ProjectChangeRequests = lazy(() => import("@/pages/project/change-requests"));
const ProjectPermits = lazy(() => import("@/pages/project/permits"));
const ProjectKeyDates = lazy(() => import("@/pages/project/key-dates"));
const ProjectRisks = lazy(() => import("@/pages/project/risks"));
const NotFound = lazy(() => import("@/pages/not-found"));
const MyBuild = lazy(() => import("@/pages/my-build"));
const AcceptProjectInvite = lazy(() => import("@/pages/accept-project-invite"));
const PublicProposalPage = lazy(() => import("@/pages/public/proposal-page"));
const SharePage = lazy(() => import("@/pages/public/share-page"));
const PrivacyPolicyPage = lazy(() => import("@/pages/public/privacy-page"));
const DataPolicyPage = lazy(() => import("@/pages/public/data-policy-page"));
const TermsOfServicePage = lazy(() => import("@/pages/public/terms-page"));


function pf(flag: FeatureFlagKey, el: ReactElement) {
  return <ProjectFeatureFlagGate flag={flag}>{el}</ProjectFeatureFlagGate>;
}
/** Feature flag + resource permission (RBAC) gate for project routes. */
/**
 * Every retired finance path (`finances/contract?tab=terms`, `finances/billing`,
 * `finances/invoices/new`, …) hops to its new home; `?tab=` picks the page and
 * the other params (`compose=1&period=`) survive. The map lives in
 * `lib/finance-routes.ts`.
 */
function LegacyFinanceRedirect({ tail }: { tail: string }) {
  const { search } = useLocation();
  const { projectId } = useParams();
  return <Navigate to={`/project/${projectId}/${resolveLegacyFinancePath(tail, search)}`} replace />;
}

/**
 * The flat `/project/:id/stages`-style paths predate the `schedules/` section the
 * sidebar links to. They redirect instead of mounting the page a second time, so
 * one page has one URL. `:activityId` and any query/hash ride along.
 */
function LegacySchedulesRedirect({ tail }: { tail: string }) {
  const { projectId, activityId } = useParams();
  const { search, hash } = useLocation();
  const resolved = tail.replace(":activityId", activityId ?? "");
  return <Navigate to={`/project/${projectId}/schedules/${resolved}${search}${hash}`} replace />;
}

const legacyFinanceRoutes = LEGACY_FINANCE_PATHS.map((tail) => ({
  path: tail,
  element: <LegacyFinanceRedirect tail={tail} />,
}));

function pfr(flag: FeatureFlagKey, resource: string, el: ReactElement) {
  return (
    <ProjectFeatureFlagGate flag={flag}>
      <ProjectPermissionGate resource={resource}>{el}</ProjectPermissionGate>
    </ProjectFeatureFlagGate>
  );
}
function TakeoffRedirect() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const { search } = useLocation();
  return <Navigate to={`/measure/takeoff/${sessionId}${search}`} replace />;
}

function sf(flag: FeatureFlagKey, el: ReactElement) {
  return <SalesFeatureFlagGate flag={flag}>{el}</SalesFeatureFlagGate>;
}

const Messages = lazy(() => import("@/pages/messages"));

// Names Sentry transactions by route pattern ("/project/:projectId/overview")
// instead of by raw URL, which would otherwise be one transaction per project.
// A no-op passthrough when Sentry is disabled.
const sentryCreateBrowserRouter = Sentry.wrapCreateBrowserRouterV7(createBrowserRouter);

export const router = sentryCreateBrowserRouter([
  {
    errorElement: <RouterErrorPage />,
    children: [
  {
    path: "/",
    element: <HomeRedirect />,
  },

  {
    path: "/auth",
    element: <AuthLayout />,
    children: [
      { index: true, element: <SignUp /> },
      { path: "sign-up", element: <SignUp /> },
      { path: "sign-in", element: <SignIn /> },
      { path: "forgot-password", element: <ForgotPassword /> },
      { path: "reset-password", element: <ResetPassword /> },
      { path: "verify-email", element: <VerifyEmail /> },
    ],
  },
  {
    path: "/onboarding",
    element: (
      <RequireOnboarding>
        <OnboardingLayout />
      </RequireOnboarding>
    ),
    children: [
      { index: true, element: <OnboardingCompanyInfo /> },
      { path: "representative", element: <OnboardingRepresentative /> },
      { path: "usage", element: <OnboardingUsage /> },
    ],
  },
  {
    path: "/dashboard",
    element: (
      <RequireCompany>
        <DashboardLayout />
      </RequireCompany>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: "settings", element: <SettingsPage /> },
      {
        path: "settings/team",
        element: (
          <OrgPermissionGate resource="teamMembers" action="manage">
            <TeamSettings />
          </OrgPermissionGate>
        ),
      },
      { path: "settings/notifications", element: <NotificationSettings /> },
    ],
  },
  {
    path: "/sales",
    element: (
      <RequireCompany>
        <SalesLayout />
      </RequireCompany>
    ),
    children: [
      { index: true, element: <SalesDashboard /> },
      { path: "leads", element: sf("sales.leads", <SalesLeads />) },
      { path: "proposals", element: sf("sales.proposals", <SalesProposals />) },
      { path: "proposals/:id", element: sf("sales.proposals", <SalesProposalWorkspace />) },
      // the workspace moved to Measure; old links and bookmarks still land on it
      { path: "takeoff/:sessionId", element: <TakeoffRedirect /> },
      {
        path: "team",
        element: (
          <OrgPermissionGate resource="teamMembers" action="manage">
            <TeamSettings />
          </OrgPermissionGate>
        ),
      },
      { path: "settings", element: <SalesSettings /> },
      { path: "settings/rate-library", element: <SalesRateLibrary /> },
      { path: "settings/compliance-docs", element: sf("compliance.companyDocuments", <SalesComplianceDocs />) },
      { path: "settings/templates", element: sf("sales.proposals", <SalesProposalTemplates />) },
    ],
  },
  {
    // Measure: take-offs with or without a proposal. The route needs the
    // take-off view permission; each write is gated again where it happens.
    path: "/measure",
    element: (
      <RequireCompany>
        <OrgPermissionGate resource="takeoffs" action="view">
          <MeasureLayout />
        </OrgPermissionGate>
      </RequireCompany>
    ),
    children: [
      { index: true, element: sf("ai.automatedTakeoff", <MeasurePage />) },
      { path: "takeoff/:sessionId", element: sf("ai.automatedTakeoff", <SalesPreconSession />) },
      { path: "takeoff/:sessionId/programme", element: sf("ai.automatedTakeoff", <ProgrammeSheetPage />) },
      { path: ":takeoffId", element: sf("ai.automatedTakeoff", <TakeoffFolderPage />) },
      { path: ":takeoffId/documents/:documentId", element: sf("ai.automatedTakeoff", <TakeoffDocumentPage />) },
    ],
  },
  {
    path: "/p/:token",
    element: <PublicProposalPage />,
  },
  {
    path: "/share/:token",
    element: <SharePage />,
  },
  {
    path: "/terms",
    element: <TermsOfServicePage />,
  },
  {
    path: "/privacy",
    element: <PrivacyPolicyPage />,
  },
  {
    path: "/data-policy",
    element: <DataPolicyPage />,
  },
  {
    path: "/dpa",
    element: <DataPolicyPage />,
  },
  {
    path: "/accept-invitation/:invitationId",
    element: <AcceptInvitation />,
  },
  {
    path: "/accept-project-invite/:token",
    element: <AcceptProjectInvite />,
  },
  {
    path: "/messages",
    element: <RequireAuth allowWithoutSetup><Messages /></RequireAuth>,
  },
  {
    path: "/my-build",
    element: (
      <RequireAuth allowWithoutSetup>
        <MyBuild />
      </RequireAuth>
    ),
  },
  {
    path: "/project/:projectId/plans/review",
    element: (
      <RequireAuth>
        <DrawingReviewWorkspace />
      </RequireAuth>
    ),
  },
  {
    path: "/project/create",
    element: (
      <RequireCompany>
        <CreateProject />
      </RequireCompany>
    ),
  },
  {
    path: "/import",
    element: (
      <RequireCompany>
        {sf("projects.importWizard", <ImportWizard />)}
      </RequireCompany>
    ),
  },
  {
    // Both account types may open a project: company staff manage it, owners
    // and other participants get the scoped portal view. The backend's
    // org/participant checks are the real authorization.
    path: "/project/:projectId",
    element: (
      <RequireAuth allowWithoutSetup>
        <ProjectLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="overview" replace /> },
      { path: "overview", element: <ProjectOverview /> },
      { path: "settings", element: <ProjectSettings /> },

      { path: "updates", element: pf("project.updates", <ProjectUpdates />) },
      { path: "chat", element: pf("collaboration.messaging", <ProjectChat />) },
      { path: "messages", element: pf("collaboration.messaging", <ProjectChat />) },
      { path: "panda-ai", element: pf("ai.insights", <ProjectPandaAi />) },
      // One People page. /people and /team listed the same participants with
      // different actions and neither was canonical (finding #17); Team is the
      // page with access, roles and contacts, so /people now lands there.
      { path: "people", element: pf("project.team", <ProjectTeam />) },

      { path: "documents", element: pf("projects.documents", <ProjectDocuments />) },
      { path: "plans", element: pf("projects.documents", <ProjectPlans />) },
      { path: "media-library", element: pf("projects.documents", <ProjectMediaLibrary />) },
      { path: "team", element: pf("project.team", <ProjectTeam />) },
      { path: "inspections", element: pf("quality.inspections", <ProjectInspections />) },
      { path: "daily-log", element: <LegacySchedulesRedirect tail="daily-log" /> },
      { path: "look-aheads", element: pf("projects.schedule", <ProjectLookAheads />) },
      { path: "bim", element: pf("projects.bim", <ProjectBim />) },

      { path: "tasks", element: pf("projects.schedule", <ProjectTasks />) },
      { path: "rfis", element: pf("workflow.rfis", <ProjectRfis />) },
      { path: "approvals", element: pf("workflow.approvals", <ProjectApprovals />) },
      { path: "selections", element: pf("projects.selections", <ProjectSelections />) },
      { path: "change-requests", element: pf("workflow.changeRequests", <ProjectChangeRequests />) },
      { path: "permits", element: pf("compliance.permits", <ProjectPermits />) },
      { path: "risks", element: pf("quality.risks", <ProjectRisks />) },
      { path: "key-dates", element: <LegacySchedulesRedirect tail="key-dates" /> },

      // Finance: an overview plus three tabbed pages (Contract, Billing, Costs). Every
      // retired path below redirects to the tab that now owns it.
      { path: "finances", element: pfr("commercial.finances", "finances", <ProjectFinances />) },
      { path: "finances/contracts-phases", element: pfr("commercial.finances", "finances", <ProjectContractsPhasesPage />) },
      { path: "finances/expenses", element: pfr("commercial.finances", "finances", <ProjectExpensesPage />) },
      { path: "finances/budget-invoices", element: pfr("commercial.finances", "finances", <ProjectBudgetInvoicesPage />) },
      { path: "finances/change-orders", element: pfr("workflow.changeRequests", "change-requests", <ProjectChangeOrdersPage />) },
      ...legacyFinanceRoutes,

      { path: "materials", element: pf("commercial.materialsEquipment", <ProjectMaterials />) },
      { path: "material-log", element: pf("commercial.materialsLedger", <ProjectMaterialLog />) },
      { path: "material-approvals", element: pfr("commercial.materialsEquipment", "materials", <ProjectMaterialApprovals />) },
      { path: "materials/orders", element: pf("commercial.materialsEquipment", <ProjectMaterials />) },
      { path: "materials/requests", element: pf("commercial.materialsEquipment", <ProjectMaterials />) },
      { path: "equipment-requests", element: pf("commercial.materialsEquipment", <ProjectEquipmentRequests />) },
      { path: "equipment-requests/:bucket", element: pf("commercial.materialsEquipment", <ProjectEquipmentRequests />) },
      { path: "suppliers", element: pf("commercial.materialsEquipment", <ProjectSuppliers />) },

      { path: "schedules", element: <Navigate to="stages" replace /> },
      { path: "schedules/activities", element: pf("projects.schedule", <ProjectActivities />) },
      { path: "schedules/activities/:activityId", element: pf("projects.schedule", <ProjectActivities />) },
      { path: "schedules/project-chart", element: pf("projects.schedule", <ProjectSchedule />) },
      { path: "schedules/stages", element: pf("projects.schedule", <ProjectStages />) },
      { path: "schedules/key-dates", element: pf("compliance.keyDates", <ProjectKeyDates />) },
      { path: "schedules/daily-log", element: pf("quality.dailyLogs", <ProjectDailyLog />) },

      { path: "buildings", element: pfr("projects.multiBuilding", "buildings", <ProjectBuildings />) },
      { path: "buildings/:buildingId/stages", element: pf("projects.multiBuilding", <ProjectStages />) },

      // Legacy flat paths kept for deep links: they redirect to the `schedules/`
      // route the sidebar uses, rather than mounting a second copy of the page.
      { path: "activities", element: <LegacySchedulesRedirect tail="activities" /> },
      { path: "activities/:activityId", element: <LegacySchedulesRedirect tail="activities/:activityId" /> },
      { path: "project-chart", element: <LegacySchedulesRedirect tail="project-chart" /> },
      { path: "schedule", element: <LegacySchedulesRedirect tail="project-chart" /> },
      { path: "stages", element: <LegacySchedulesRedirect tail="stages" /> },

      // A mistyped project URL is a 404 inside the project shell, never the
      // crash boundary (finding F19).
      { path: "*", element: <NotFound /> },
    ],
  },
  { path: "*", element: <NotFound /> },
  ], // children of root error-boundary route
  }, // root error-boundary route
]);

function App() {
  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
}

export default withMaintenanceMode(App);
