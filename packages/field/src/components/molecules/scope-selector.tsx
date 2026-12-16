import { memo } from "react";
import { Spinner } from "@/components/atoms";
import Icon from "@/components/atoms/icon";

interface ScopeSelectorProps {
    projectName?: string;
    projectPending?: boolean;
    onPressProject?: () => void;
    /** Home is the project, so its name is the page title there. */
    prominent?: boolean;
}

export const ScopeSelector = memo(function ScopeSelector({ projectName, projectPending = false, onPressProject, prominent = false }: ScopeSelectorProps) {
    return (
        <button
            type="button"
            onClick={onPressProject}
            disabled={!onPressProject}
            aria-label={projectName ? `Project: ${projectName}. Tap to switch project.` : undefined}
            className={prominent
                ? "-mx-1 min-h-9 max-w-full justify-start gap-1.5 px-1 text-left font-heading-bold text-2xl leading-7 text-ink active:opacity-60"
                : "-mx-1 -my-1 min-h-9 max-w-full justify-start gap-1 px-1 text-left text-sm font-medium text-ink-muted active:opacity-60"}
        >
            {projectPending && !projectName ? <Spinner size="xs" /> : <span className={prominent ? "line-clamp-2" : "truncate"}>{projectName ?? "Choose a project"}</span>}
            {onPressProject ? <Icon name="chevron-down" size={prominent ? 18 : 14} /> : null}
        </button>
    );
});
export type { ScopeSelectorProps };
