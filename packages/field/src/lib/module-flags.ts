import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/api/client";
import { storage } from "./storage";

/**
 * The platform switches, matched to this app's routes. The server enforces them;
 * this keeps the app from offering a tool that would only answer with a refusal.
 */
const ROUTE_FLAGS: readonly (readonly [string, readonly string[]])[] = [
    ["files", ["projects.documents"]],
    ["tools/documents", ["projects.documents"]],
    ["tools/plan-review", ["projects.documents"]],
    ["messages", ["collaboration.messaging"]],
    ["schedule", ["projects.schedule"]],
    ["tools/schedule/key-dates", ["compliance.keyDates"]],
    ["tools/schedule", ["projects.schedule"]],
    ["tools/tasks", ["projects.schedule"]],
    ["tools/look-aheads", ["projects.schedule"]],
    ["tools/daily-log", ["quality.dailyLogs"]],
    ["tools/material-log", ["commercial.materialsEquipment", "commercial.materialsLedger"]],
    ["tools/materials", ["commercial.materialsEquipment"]],
    ["tools/material-approvals", ["commercial.materialsEquipment"]],
    ["tools/expenses", ["commercial.transactions"]],
    ["tools/updates", ["project.updates"]],
    ["tools/rfis", ["workflow.rfis"]],
    ["tools/change-requests", ["workflow.changeRequests"]],
    ["tools/panda-ai", ["ai.chatAgent"]],
    ["capture", ["ai.chatAgent"]],
];
const STORAGE_KEY = "buildpanda_module_flags";

type FlagMap = Record<string, boolean>;

export function flagsForPath(path: string): readonly string[] {
    const route = path.split("?")[0]!.split("/").filter((part) => part && !part.startsWith("(")).join("/");
    return ROUTE_FLAGS.find(([prefix]) => route === prefix || route.startsWith(`${prefix}/`))?.[1] ?? [];
}

function remembered(): FlagMap {
    try {
        return JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as FlagMap;
    }
    catch {
        return {};
    }
}

/** Until the server answers, the last answer stands. A switch nobody has told us about counts as on, as it does on the web. */
export function useModuleFlags() {
    const { data } = useQuery({
        queryKey: ["feature-flags"],
        queryFn: async () => {
            const { flags } = await request<{ flags: { key: string; enabled: boolean }[] }>("/feature-flags");
            const map = Object.fromEntries((flags ?? []).map((flag) => [flag.key, flag.enabled]));
            storage.setItem(STORAGE_KEY, JSON.stringify(map));
            return map;
        },
        staleTime: 60_000,
        refetchOnWindowFocus: true,
        initialData: remembered,
        initialDataUpdatedAt: 0,
    });
    const isOn = useCallback((path: string) => flagsForPath(path).every((key) => data?.[key] !== false), [data]);
    return { isOn };
}
