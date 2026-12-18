import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { EmptyState } from "@/components/molecules/empty-state";
import type { PreconTool } from "@/components/molecules/precon-sheet-viewer";
import { PreconOutputPanel } from "@/components/molecules/precon-output-panel";
import { ProgrammeStep } from "@/components/molecules/precon-programme/programme-step";
import { PreconGenerateFeed } from "@/components/molecules/precon-session/precon-generate-feed";
import { ExtractionReportPanel } from "@/components/molecules/precon-session/extraction-report";
import { PreconSessionSkeleton } from "@/components/molecules/precon-session/precon-session-skeleton";
import { PreconWorkspace, type ZoomRequest } from "@/components/molecules/precon-session/precon-workspace";
import { SourceChooser } from "@/components/molecules/precon-session/source-chooser";
import { useSourceNavigation } from "@/components/molecules/precon-session/use-source-navigation";
import { defaultModeFor, type WorkspaceMode } from "@/components/molecules/precon-session/workspace-mode";
import { AskPandaBar } from "@/components/molecules/precon-assist/ask-panda-bar";
import { AssistDrawer } from "@/components/molecules/precon-assist/assist-drawer";
import { TakeoffRail } from "@/components/molecules/measure/takeoff-rail";
import { WorkspaceBar } from "@/components/molecules/precon-session/workspace-bar";
import { WorkspaceViewControl, type Companion } from "@/components/molecules/precon-session/workspace-view-control";
import { useTakeoffFolder } from "@/hooks/use-takeoffs";
import { MeasureProfileProvider, profileFor } from "@/lib/measure-profile";
import {
  MANUAL_PRECON_STEPS,
  PLAIN_STEP_COPY,
  PRECON_STEPS,
  type PreconStepKey,
} from "@/components/molecules/precon-session/precon-stepper";
import { usePreconChannel, usePreconSnapshot, useRetryPreconSession } from "@/hooks/use-precon";
import { getApiErrorMessage } from "@/lib/api-error";
import { toast } from "@/lib/toast";
import type { PreconSessionStatus, TakeoffKind } from "@/api/precon";

const COMPLETION_HOLD_MS = 1200;

// What Panda AI can do on the sheet today: edit measurements, set a scale,
// pick a tool, move the view. Each starter is a request it already handles.
const PLAIN_STARTERS = ["Set this sheet to 1:50", "Switch to the area tool so I can measure a worktop", "Zoom in"] as const;
const SURVEYOR_STARTERS = ["Verify the door and window lines", "Reject every line under 0.5 m²", "Set this sheet to 1:100"] as const;
const REVIEWABLE: ReadonlySet<PreconSessionStatus> = new Set(["reviewing", "output"]);

function stepForStatus(status: PreconSessionStatus): PreconStepKey {
  return REVIEWABLE.has(status) ? "review" : "measure";
}

// Which steps a finished take-off can jump between. A hand take-off has no
// review step: the sheet is where it is measured and verified in one act.
function reachableSteps(reviewing: boolean, manual: boolean, areasOnly: boolean): ReadonlySet<PreconStepKey> {
  if (!reviewing) return new Set();
  const first: PreconStepKey = manual ? "measure" : "review";
  return new Set<PreconStepKey>(areasOnly ? [first, "output"] : [first, "programme", "output"]);
}

export default function PreconSessionPage() {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { data: snapshot, isPending, isError, error } = usePreconSnapshot(sessionId);
  usePreconChannel(sessionId || null);
  const retry = useRetryPreconSession(sessionId);

  // a page that belongs to one step (the printable programme) links back to that step
  const [step, setStep] = useState<PreconStepKey | null>(() => (new URLSearchParams(window.location.search).get("step") === "programme" ? "programme" : null));
  const [activeSheetId, setActiveSheetId] = useState<string | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [tool, setTool] = useState<PreconTool>("select");
  // a prompt can ask the viewer to zoom; handed down by value so the same
  // request can be made twice in a row
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest | null>(null);
  const [justCompleted, setJustCompleted] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  // a request typed under the sheet; the drawer sends each one once
  const [assistRequest, setAssistRequest] = useState<{ seq: number; text: string } | null>(null);
  // the folder says who this take-off is for: its words and its unit
  const { data: folder } = useTakeoffFolder(snapshot?.session.takeoffId ?? "");
  const profile = useMemo(() => profileFor(folder?.takeoff.audience, folder?.takeoff.lengthUnit), [folder?.takeoff.audience, folder?.takeoff.lengthUnit]);
  // `null` until the user chooses, so the default can follow the take-off's
  // kind once the snapshot says what kind it is — and stays chosen after.
  const [mode, setMode] = useState<WorkspaceMode | null>(null);
  // beside the drawing: the working list, or the schedule
  const [companion, setCompanion] = useState<Companion>("list");

  // Hold the "ready" card briefly when a run finishes in front of the user,
  // then move them into review. A session already reviewing on first load
  // skips the ceremony, and so does a hand take-off: its sheets simply appear.
  const status = snapshot?.session.status;
  const kind: TakeoffKind | undefined = snapshot?.session.takeoffKind;
  const previousStatus = useRef<PreconSessionStatus | undefined>(undefined);
  useEffect(() => {
    const finished = previousStatus.current === "generating" && status === "reviewing";
    previousStatus.current = status;
    if (!finished || kind === "manual") return;
    setJustCompleted(true);
    const timer = setTimeout(() => {
      setJustCompleted(false);
      setStep((prev) => (prev === null || prev === "measure" ? "review" : prev));
    }, COMPLETION_HOLD_MS);
    return () => clearTimeout(timer);
  }, [status, kind]);

  // Every hook runs before the loading and error returns below. Calling one
  // after them changes the hook count between renders, which React refuses.
  // the spreadsheet is a surveyor's tool; everyone else reviews on the drawing
  const effectiveMode: WorkspaceMode = mode ?? (profile.plain ? "drawings" : defaultModeFor(kind ?? "ai"));

  const source = useSourceNavigation({
    snapshot,
    requestedMode: effectiveMode,
    selectSheet: setActiveSheetId,
    selectRow: (rowId, sheetId) => {
      setSelectedRowId(rowId);
      if (sheetId) setActiveSheetId(sheetId);
    },
    setMode,
  });

  const measurableSheets = useMemo(() => (snapshot?.sheets ?? []).filter((s) => s.status !== "pending"), [snapshot?.sheets]);
  const activeSheet =
    measurableSheets.find((s) => s.id === activeSheetId) ??
    measurableSheets.find((s) => s.status === "measured" && s.kind === "floor-plan") ??
    measurableSheets.find((s) => s.status === "measured") ??
    measurableSheets[0] ??
    null;

  if (isPending) return <PreconSessionSkeleton />;

  if (isError || !snapshot) {
    return (
      <div className="p-6">
        <EmptyState
          title="Take-off not found"
          description={getApiErrorMessage(error, "This take-off may have been deleted or belongs to another workspace.")}
          action={{ label: "Back to take-offs", onClick: () => navigate("/measure") }}
        />
      </div>
    );
  }

  const { session } = snapshot;
  const manual = session.takeoffKind === "manual";
  const reviewing = REVIEWABLE.has(session.status);
  // All sheets, not just measurable ones: a session still generating has only
  // pending sheets and must not be mistaken for a hand-priced one.
  const hasDrawings = snapshot.sheets.length > 0;
  const areasOnly = session.scope.kind === "areas";
  const steps = (manual ? MANUAL_PRECON_STEPS : PRECON_STEPS)
    .filter((s) => (s.key === "measure" ? hasDrawings : s.key === "programme" ? !areasOnly : true))
    .map((s) => (profile.plain ? { ...s, ...PLAIN_STEP_COPY[s.key] } : s));
  const reachable = reachableSteps(reviewing, manual, areasOnly);
  const workspaceStep: PreconStepKey = manual ? "measure" : "review";
  const effectiveStep: PreconStepKey = justCompleted
    ? "measure"
    : (step ?? (manual ? "measure" : hasDrawings ? stepForStatus(session.status) : "review"));
  // A hand take-off's Measure step is the sheet viewer once the sheets have
  // rendered; until then it shows the same feed an AI run does.
  const sheetsReady = manual && reviewing;

  const runRetry = () =>
    retry.mutate(undefined, {
      onSuccess: () => setStep(null),
      onError: (e) => toast(getApiErrorMessage(e, "Could not retry the take-off."), "error"),
    });

  const selectRow = (rowId: string | null, sheetId?: string | null): void => {
    setSelectedRowId(rowId);
    if (sheetId) setActiveSheetId(sheetId);
  };

  // On the sheet the request bar is part of the screen: asking is part of measuring there.
  const onSheet = reviewing && effectiveStep !== "programme" && effectiveStep !== "output" && !(effectiveStep === "measure" && !sheetsReady);

  const workspace = (
    <PreconWorkspace
      sessionId={sessionId}
      snapshot={snapshot}
      view={{
        sheets: measurableSheets,
        activeSheet,
        selectedRowId,
        tool,
        zoomRequest,
        focusGeometry: source.focusGeometry,
        mode: effectiveMode,
        companion,
        collapseTo: source.collapseTo,
      }}
      sheetFooter={
        onSheet ? (
          <AskPandaBar
            starters={profile.plain ? PLAIN_STARTERS : SURVEYOR_STARTERS}
            placeholder={profile.plain ? "Ask Panda to set a scale, pick a tool or tidy your measurements" : "Ask Panda to edit lines, set a scale or pick a tool"}
            onAsk={(text) => {
              setAssistRequest({ seq: Date.now(), text });
              setAssistOpen(true);
            }}
          />
        ) : null
      }
      onSelectSheet={setActiveSheetId}
      onSelectRow={selectRow}
      onToolChange={setTool}
      onSourceAction={source.open}
    />
  );

  const assistSurface = effectiveStep === "programme" ? "programme" : "bill";

  return (
    <MeasureProfileProvider value={profile}>
    <div className="flex h-full min-h-0 flex-col bg-surface-alt">
      <WorkspaceBar
        snapshot={snapshot}
        step={effectiveStep}
        steps={steps}
        reachable={reachable}
        reviewing={reviewing}
        onSelectStep={setStep}
        takeoffTitle={session.proposalId ? null : (folder?.takeoff.title ?? null)}
        onAskPanda={onSheet ? undefined : () => setAssistOpen(true)}
        viewControl={
          reviewing && hasDrawings ? (
            <WorkspaceViewControl
              mode={effectiveMode}
              companion={companion}
              current={onSheet}
              onChange={(nextMode, nextCompanion) => {
                // from the Programme or Results step, a view choice goes back to the workspace
                if (!onSheet) setStep(workspaceStep);
                source.returnToWorkbook();
                setMode(nextMode);
                setCompanion(nextCompanion);
                // the drawing's column changes width with the view: fit it again
                setZoomRequest({ seq: Date.now(), kind: "fit" });
              }}
            />
          ) : null
        }
      />
      {session.supersededBy ? (
        <p className="flex shrink-0 items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-800">
          The drawing was measured again after this revision.
          <Link to={`/measure/takeoff/${session.supersededBy}`} className="font-semibold underline">
            Open the current one
          </Link>
        </p>
      ) : null}
      <AssistDrawer
        open={assistOpen}
        onOpenChange={setAssistOpen}
        sessionId={sessionId}
        request={assistRequest}
        surface={assistSurface}
        surfaceLabel={assistSurface === "programme" ? "Programme" : profile.plain ? "Measurements" : "Bill"}
        context={{ activeSheetId: activeSheet?.id, tool }}
        onViewerCommand={({ tool: nextTool, sheetId, zoom }) => {
          if (sheetId) setActiveSheetId(sheetId);
          if (nextTool) setTool(nextTool);
          if (zoom) setZoomRequest({ seq: Date.now(), kind: zoom });
          setStep(workspaceStep);
        }}
      />

      {effectiveStep === "measure" && !sheetsReady ? (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <PreconGenerateFeed
            session={session}
            justCompleted={justCompleted}
            itemsCount={snapshot.rows.filter((r) => r.rowType === "item").length}
            billsCount={snapshot.bills.length}
            onRetry={runRetry}
            retrying={retry.isPending}
          />
          {session.extraction
            ? Object.entries(session.extraction.sheets).map(([sheetId, report]) => (
                <ExtractionReportPanel key={sheetId} report={report} title={snapshot.sheets.find((s) => s.id === sheetId)?.code ?? undefined} />
              ))
            : null}
        </div>
      ) : effectiveStep === "programme" ? (
        <div className="flex min-h-0 flex-1 flex-col bg-white p-4">
          <ProgrammeStep sessionId={sessionId} sessionTitle={session.title} />
        </div>
      ) : effectiveStep === "output" ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-white px-6 py-8">
          <PreconOutputPanel snapshot={snapshot} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 gap-2 p-2">
          {folder ? <TakeoffRail folder={folder} activeSessionId={sessionId} /> : null}
          {workspace}
        </div>
      )}

      {source.choice ? (
        <SourceChooser
          choice={source.choice}
          sheetCodeOf={(sheetId) => {
            const sheet = snapshot.sheets.find((entry) => entry.id === sheetId);
            return sheet ? `${sheet.code ?? "Sheet"} · ${sheet.title ?? ""}`.trim() : "Drawing";
          }}
          onPick={source.chooseGeometry}
          onClose={source.closeChoice}
        />
      ) : null}
    </div>
    </MeasureProfileProvider>
  );
}
