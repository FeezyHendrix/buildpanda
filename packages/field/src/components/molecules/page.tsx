import type { ReactNode } from 'react';
import { router } from '@/navigation';
import Icon from '@/components/atoms/icon';
import { Button, EmptyState, SyncIndicator } from '@/components/atoms';
import type { AccessRequirement } from '@/lib/access-requirement';
import { useProjectAccess } from '@/lib/project-access-provider';
import { useSyncState } from '@/lib/sync-provider';
import { cn } from '@/lib/utils';
import { BuildingSelector } from './building-selector';
import { ActiveStageBar, StageFilterButton } from './stage-selector';
import { ScopeSelector } from './scope-selector';
import { HeaderIconButton } from './header-icon-button';
import { useProjectBuilding } from '@/hooks/use-project-building';
import { KeyboardRevealContext } from '@/hooks/use-keyboard-avoidance';
interface PageProps {
    /** Retained for callers; v2 headers use a leading title. */
    variant?: "default" | "left";
    title?: string;
    description?: string;
    onBack?: () => void;
    rightButtons?: ReactNode;
    showSync?: boolean;
    /** Set false where nobody is signed in yet. */
    showAccount?: boolean;
    onPressSync?: () => void;
    workspaceName?: string;
    projectName?: string;
    /** Keeps the scope slot in place with a spinner while the project name loads. */
    projectPending?: boolean;
    onPressProject?: () => void;
    /** Home: the project name is the page title. */
    projectTitle?: boolean;
    /** Set false when the child owns scrolling (FlatList screens). */
    scroll?: boolean;
    /** The one thing to add from this page. It sits at the bottom, where a thumb reaches. */
    create?: { label: string; permission: AccessRequirement; onPress: () => void };
    footer?: ReactNode;
    className?: string;
    buildingScope?: boolean;
    /** With `buildingScope`: show the picker but render the page without a building too. */
    buildingOptional?: boolean;
    stageScope?: boolean;
    children: ReactNode;
}
function PageContent({ title, description, onBack, rightButtons, showSync = true, showAccount = true, onPressSync, projectName, projectPending = false, onPressProject, projectTitle = false, scroll = true, create, footer, className, children, buildingScope = false, stageScope = false }: PageProps) {
    const sync = useSyncState();
    const { allows } = useProjectAccess();
    const hasScope = Boolean(projectName || projectPending || onPressProject);
    const hasHeader = hasScope || title || onBack || rightButtons || showSync;
    const reveal = () => { setTimeout(() => document.activeElement?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 100); };
    const bottom = footer ?? (create && allows(create.permission) ? <Button icon="add" permission={create.permission} onPress={create.onPress}>{create.label}</Button> : null);
    const scope = hasScope ? <ScopeSelector projectName={projectName} projectPending={projectPending} onPressProject={onPressProject} prominent={projectTitle}/> : null;
    return (
        <KeyboardRevealContext.Provider value={reveal}>
            <div className="flex min-h-0 flex-1 flex-col bg-surface-alt">
                {hasHeader ? (
                    <header className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line bg-surface py-1.5 pl-4 pr-2">
                        {onBack ? <button type="button" aria-label="Go back" onClick={onBack} className="-ml-3 h-11 w-11 shrink-0 text-ink active:bg-surface-alt"><Icon name="chevron-back" size={24}/></button> : null}
                        <div className="min-w-0 flex-1">
                            {projectTitle ? scope : title ? <h1 className={`truncate font-heading-bold text-ink ${onBack ? "text-lg" : "text-2xl"}`}>{title}</h1> : null}
                            {projectTitle ? null : scope}
                            {description ? <p className="truncate text-sm text-ink-muted">{description}</p> : null}
                        </div>
                        {stageScope ? <StageFilterButton /> : null}
                        {rightButtons}
                        {showSync && sync.state !== "synced" ? <SyncIndicator state={sync.state} pendingCount={sync.pendingCount} onPress={onPressSync ?? (() => router.push("/sync"))}/> : null}
                        {showAccount && !onBack && title !== "Account" ? <HeaderIconButton icon="person-circle-outline" label="Account and workspace settings" onPress={() => router.push("/account")}/> : null}
                    </header>
                ) : null}
                {sync.isOnline ? null : <p role="status" className="shrink-0 bg-grey-800 px-4 py-2.5 text-sm text-white">No connection. You cannot save until you are back online.</p>}
                {buildingScope ? <BuildingSelector /> : null}
                {stageScope ? <ActiveStageBar /> : null}
                <main className={cn("flex min-h-0 flex-1 flex-col px-4 pt-4", scroll ? "overflow-y-auto overscroll-contain pb-8" : "overflow-hidden", className)}>{children}</main>
                {bottom ? <footer className="field-stack border-t border-line bg-surface px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{bottom}</footer> : null}
            </div>
        </KeyboardRevealContext.Provider>
    );
}
function BuildingPage(props: PageProps) {
    const { needsChoice, isLoading } = useProjectBuilding();
    // Only a project with several buildings has a choice to make. Gating on
    // "nothing selected" also blocked the single-building project whose list had
    // not reached the device, telling a crew to choose from an empty picker —
    // and sending no buildingId is safe, the server resolves the sole one.
    const blocked = !props.buildingOptional && (isLoading || needsChoice);
    return (<PageContent {...props} footer={blocked ? undefined : props.footer} create={blocked ? undefined : props.create}>
      {blocked ? (<EmptyState icon="business-outline" title={isLoading ? "Loading buildings…" : "Choose a building"} description={isLoading ? undefined : "Choose a building above to see its records."}/>) : props.children}
    </PageContent>);
}
export function Page(props: PageProps) {
    return props.buildingScope ? <BuildingPage {...props}/> : <PageContent {...props}/>;
}
Page.displayName = "Page";
export type { PageProps };
