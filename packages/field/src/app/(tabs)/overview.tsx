import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/atoms";
import { MaterialLogCard, TasksCard, TodaysLog } from "@/components/home/field-cards";
import { ExpensesCard, ScheduleCard, UpdatesCard } from "@/components/home/project-cards";
import { QuickToolsBar } from "@/components/home/quick-tools-bar";
import { CardEmpty } from "@/components/home/home-card";
import { AttentionRows, type Stat } from "@/components/home/stat-cards";
import { Section } from "@/components/molecules/list-row";
import { Page } from "@/components/molecules/page";
import { withProjectPermission } from "@/components/molecules/permission-gate";
import type { Db } from "@/db/client";
import { useLocalDb } from "@/db/provider";
import { useHomeSummary } from "@/hooks/use-home-summary";
import { useHomeToolOrder } from "@/hooks/use-home-tools";
import { useProjectBuilding } from "@/hooks/use-project-building";
import { useProject } from "@/hooks/use-projects";
import { useFieldSession } from "@/lib/field-session";
import type { HomeToolKey } from "@/lib/home-tools";

const dateFormat = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
});

function OverviewLoading() {
    return (
        <div className="-mx-4 mt-11 h-40 bg-grey-100 sm:mx-0 motion-safe:animate-pulse" role="status">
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
    const shows = (key: HomeToolKey) => keys.includes(key);
    const stats: Stat[] = [
        { key: "failed", label: summary.failed === 1 ? "upload failed" : "uploads failed", value: summary.failed, href: "/sync", icon: "alert-circle-outline", tone: "danger" },
        ...(shows("tasks") ? [{ key: "overdue", label: summary.overdue === 1 ? "task overdue" : "tasks overdue", value: summary.overdue, href: "/tools/tasks", icon: "alert-circle-outline", tone: "danger" } as const] : []),
        ...(shows("materialLog") ? [{ key: "awaiting", label: summary.awaiting === 1 ? "delivery awaiting approval" : "deliveries awaiting approval", value: summary.awaiting, href: "/tools/material-log", icon: "cube-outline", tone: "warning" } as const] : []),
        { key: "waiting", label: "waiting to upload", value: summary.toSync, href: "/sync", icon: "cloud-upload-outline", tone: "neutral" },
    ];
    const hasAttention = stats.some((stat) => stat.value > 0);
    const showsLog = shows("dailyLog") && Boolean(buildingId);

    const cards: Partial<Record<HomeToolKey, ReactNode>> = {
        ...(buildingId ? { tasks: <TasksCard db={db} projectId={projectId} buildingId={buildingId} myOpen={summary.myOpen} /> } : {}),
        materialLog: <MaterialLogCard db={db} projectId={projectId} />,
        expenses: <ExpensesCard db={db} projectId={projectId} />,
        schedule: <ScheduleCard projectId={projectId} />,
        updates: <UpdatesCard db={db} projectId={projectId} />,
    };

    return (
        <>
            <div className="grid gap-4 lg:grid-cols-2">
                <Section title="Today on site">
                    <Card>
                        {showsLog ? <TodaysLog db={db} projectId={projectId} buildingId={buildingId!} /> : null}
                        <AttentionRows stats={stats} />
                        {!showsLog && !hasAttention ? <CardEmpty>Nothing needs you right now.</CardEmpty> : null}
                    </Card>
                </Section>
                <QuickToolsBar tools={tools} />
            </div>
            <div className="grid items-start gap-4 lg:grid-cols-2">
                {keys.filter((key) => cards[key]).map((key) => <div className="min-w-0" key={key}>{cards[key]}</div>)}
            </div>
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
            projectTitle
            description={dateFormat.format(today)}
            projectName={project.data?.name}
            projectPending={project.isPending}
            onPressProject={() => navigate("/select-project")}
            className="pt-2 sm:px-6"
        >
            <div className="mx-auto grid w-full max-w-5xl gap-4">
                {ready && db && projectId ? (
                    <Dashboard key={`${projectId}:${buildingId ?? ""}`} db={db} projectId={projectId} buildingId={buildingId} />
                ) : <OverviewLoading />}
            </div>
        </Page>
    );
}

export default withProjectPermission(Overview, "/(tabs)/overview");
