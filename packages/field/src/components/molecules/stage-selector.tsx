import { useState } from "react";
import Icon from "@/components/atoms/icon";
import { useStageScope } from "@/lib/stage-scope";
import { WorkspaceSheet } from "./workspace-sheet";

/** The stage filter costs one header icon until it is used. */
export function StageFilterButton() {
    const scope = useStageScope();
    const [open, setOpen] = useState(false);
    if (!scope.canView)
        return null;
    const unavailable = Boolean(scope.error) && scope.stages.length === 0;
    const label = scope.stage?.name ?? (scope.stageId ? "Selected build stage" : "All build stages");
    return (
        <>
            <button
                type="button"
                aria-label={unavailable ? "Build stages unavailable. Tap to retry." : `Build stage: ${label}`}
                aria-expanded={open}
                onClick={() => unavailable ? scope.refetch() : setOpen(true)}
                className={`relative h-11 w-11 active:bg-surface-alt ${scope.stageId ? "text-primary-500" : "text-ink"}`}
            >
                <Icon name="layers-outline" size={23} />
                {scope.stageId ? <span className="absolute right-2 top-2 size-2.5 rounded-full border-2 border-surface bg-primary-500" /> : null}
            </button>
            <WorkspaceSheet title="Show records for" visible={open} loading={scope.isLoading} workspaces={[{ id: "", name: "All build stages" }, ...scope.stages]} activeId={scope.stageId ?? ""} onSelect={(id) => { scope.selectStage(id || undefined); setOpen(false); }} onClose={() => setOpen(false)} />
        </>
    );
}

/** Shown only while a filter is on, so nobody reads a short list as the whole list. */
export function ActiveStageBar() {
    const scope = useStageScope();
    if (!scope.canView || !scope.stageId)
        return null;
    return (
        <div className="flex min-h-11 shrink-0 items-center gap-2 border-b border-primary-100 bg-primary-50 pl-4 text-sm text-primary-700">
            <span className="min-w-0 flex-1 truncate">Showing <strong className="font-semibold">{scope.stage?.name ?? "one build stage"}</strong> only</span>
            <button type="button" aria-label="Clear build stage filter" onClick={() => scope.selectStage(undefined)} className="min-h-11 px-4 font-semibold active:bg-primary-100">Show all</button>
        </div>
    );
}
