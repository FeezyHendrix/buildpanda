import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { documentsApi } from "@/api/documents";
import { documentsRepository } from "@/db/documents-repository";
import { useLocalDb } from "@/db/provider";
import { AppState } from "@/platform/browser";
import { features } from "./feature-access";
import { useFieldSession } from "./field-session";
import { useProjectAccess } from "./project-access-provider";
import { useSyncState } from "./sync-provider";
const REFRESH_MS = 60000;
const FilesErrorContext = createContext(false);
/** Keeps the project's file list current. A file itself downloads when somebody opens it. */
export function ProjectFilesProvider({ children }: {
    children: ReactNode;
}) {
    const { db, ready } = useLocalDb();
    const { allows, generation } = useProjectAccess();
    const permitted = allows(features.documents.read);
    const { projectId } = useFieldSession();
    const { isOnline } = useSyncState();
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        setFailed(false);
        if (!db || !ready || !projectId || !isOnline || !permitted)
            return;
        let cancelled = false;
        const refresh = async () => {
            if (AppState.currentState && AppState.currentState !== "active")
                return;
            try {
                const rows = await documentsApi.list(projectId);
                if (cancelled)
                    return;
                await documentsRepository.upsertFromServer(db, projectId, rows);
                if (!cancelled)
                    setFailed(false);
            }
            catch {
                if (!cancelled)
                    setFailed(true);
            }
        };
        void refresh();
        const listener = AppState.addEventListener("change", (next) => {
            if (next === "active")
                void refresh();
        });
        const timer = setInterval(() => void refresh(), REFRESH_MS);
        return () => { cancelled = true; listener.remove(); clearInterval(timer); };
    }, [db, ready, projectId, isOnline, permitted, generation]);
    return <FilesErrorContext.Provider value={failed}>{children}</FilesErrorContext.Provider>;
}
export const useProjectFilesFailed = () => useContext(FilesErrorContext);
