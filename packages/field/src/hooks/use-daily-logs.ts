import { dailyLogsApi, type UpsertDailyLogInput } from "@/api/daily-logs";
import type { Db } from "@/db/client";
import { dailyLogsRepository } from "@/db/daily-logs-repository";
import { useSaveDailyLog as useSaveLoadedDay } from "../../../mobile/src/hooks/use-daily-logs";
import { missingBuilding, useProjectBuilding } from "./use-project-building";
export * from "../../../mobile/src/hooks/use-daily-logs";
/**
 * A save sends the whole day, and a voice command may change only the hours. The website keeps no
 * copy, so it loads the day first; otherwise the missing fields would go up blank over a saved log.
 */
export function useSaveDailyLog(db: Db | null, projectId: string | undefined) {
    const save = useSaveLoadedDay(db, projectId);
    const scope = useProjectBuilding();
    return async (logDate: string, input: UpsertDailyLogInput) => {
        const buildingId = input.buildingId ?? scope.buildingId;
        if (!buildingId)
            throw missingBuilding(scope.buildings.length);
        if (db && projectId && !(await dailyLogsRepository.dayQuery(db, projectId, logDate, buildingId))[0])
            await dailyLogsRepository.upsertFromServer(db, projectId, [await dailyLogsApi.day(projectId, logDate, buildingId)]);
        await save(logDate, { ...input, buildingId });
    };
}
