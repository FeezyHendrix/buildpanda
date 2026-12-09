import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { DailyLogCard, MaterialLogCard, TasksCard } from "@/components/home/field-cards";
import { ExpensesCard, ScheduleCard, UpdatesCard } from "@/components/home/project-cards";
import { QuickToolsBar } from "@/components/home/quick-tools-bar";
import { StatCards, type Stat } from "@/components/home/stat-cards";
import { HeaderIconButton } from "@/components/molecules/header-icon-button";
import { Page } from "@/components/molecules/page";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useHomeSummary } from "@/hooks/use-home-summary";
import { useHomeToolOrder } from "@/hooks/use-home-tools";
import { useProjectBuilding } from "@/hooks/use-project-building";
import { useProject } from "@/hooks/use-projects";
import { localIsoDate } from "@/lib/dates";
import { useFieldSession } from "@/lib/field-session";
import type { HomeToolKey } from "@/lib/home-tools";

const dateFormat = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
});

function OverviewLoading() {
    return (
        <div className="h-52 rounded-2xl bg-primary-50 motion-safe:animate-pulse" role="status">
            <span className="sr-only">Loading overview</span>
        </div>
    );
}

function Dashboard({ db, projectId, buildingId }: {
    db: Db;
    projectId: string;
    buildingId: string | undefined;
}) {
    const { tools, isPending } = useHomeToolOrder(db);
    const summary = useHomeSummary(db, projectId, buildingId ?? "");

    if (isPending) return <OverviewLoading />;

    const keys = tools.map((tool) => tool.key)
        .filter((key) => buildingId || (key !== "tasks" && key !== "dailyLog"));
    const stats: Partial<Record<HomeToolKey, Stat>> = {
        tasks: {
            label: "My tasks", value: summary.myOpen.length, href: "/tools/tasks",
            detail: summary.overdue ? `${summary.overdue} overdue` : "None overdue",
            tone: summary.overdue ? "warning" : undefined,
        },
        dailyLog: {
            label: "Today's log", value: summary.todaysEntries, href: "/tools/daily-log",
            detail: summary.todaysEntries ? "Entries today" : "No entries today",
        },
        materialLog: {
            label: "Deliveries", value: summary.awaiting, href: "/tools/material-log",
            detail: "Awaiting approval",
        },
    };
    const upload: Stat = {
        label: "To upload", value: summary.toSync + summary.failed, href: "/sync",
        detail: summary.failed ? `${summary.failed} failed` : summary.toSync ? "Waiting to upload" : "All uploaded",
        tone: summary.failed ? "danger" : undefined,
    };
    const visibleStats = keys.flatMap((key) => {
        const stat = stats[key];
        return stat ? [stat] : [];
    });
    if (summary.failed) visibleStats.unshift(upload);
    else visibleStats.push(upload);

    const cards: Partial<Record<HomeToolKey, ReactNode>> = {
        ...(buildingId ? {
            dailyLog: <DailyLogCard db={db} projectId={projectId} buildingId={buildingId} />,
            tasks: <TasksCard db={db} projectId={projectId} buildingId={buildingId} myOpen={summary.myOpen} />,
        } : {}),
        materialLog: <MaterialLogCard db={db} projectId={projectId} awaiting={summary.awaiting} />,
        expenses: <ExpensesCard db={db} projectId={projectId} />,
        schedule: <ScheduleCard projectId={projectId} />,
        updates: <UpdatesCard db={db} projectId={projectId} />,
    };
    const visibleCards = keys.filter((key) => cards[key]);

    return (
        <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.55fr)]">
                <StatCards stats={visibleStats} />
                <QuickToolsBar tools={tools} />
            </div>
            {visibleCards.length > 0 ? (
                <section aria-labelledby="overview-activity">
                    <h2 id="overview-activity" className="mb-3 font-heading-bold text-xl text-ink">Project activity</h2>
                    <div className="grid items-start gap-4 md:grid-cols-2">
                        {visibleCards.map((key) => <div className="min-w-0" key={key}>{cards[key]}</div>)}
                    </div>
                </section>
            ) : null}
        </>
    );
}

function Overview() {
    const navigate = useNavigate();
    const { projectId } = useFieldSession();
    const project = useProject(projectId);
    const { buildingId } = useProjectBuilding();
    const { db, ready } = useLocalDb();
    const today = new Date();

    return (
        <Page
            buildingScope
            buildingOptional
            stageScope
            compactScope
            projectName={project.data?.name}
            projectPending={project.isPending}
            onPressProject={() => navigate("/select-project")}
            rightButtons={<HeaderIconButton icon="options-outline" label="Customise Home" onPress={() => navigate("/tools/customise-home")} />}
            className="sm:px-6 sm:pt-6"
        >
            <div className="mx-auto grid w-full max-w-6xl gap-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h1 className="font-heading-bold text-3xl leading-tight tracking-tight text-ink sm:text-4xl">Overview</h1>
                    <time className="text-sm font-medium text-ink-muted" dateTime={localIsoDate(today)}>
                        {dateFormat.format(today)}
                    </time>
                </div>
                {ready && db && projectId ? (
                    <Dashboard key={`${projectId}:${buildingId ?? ""}`} db={db} projectId={projectId} buildingId={buildingId} />
                ) : <OverviewLoading />}
            </div>
        </Page>
    );
}

export default withProjectPermission(Overview, "/(tabs)/overview");
