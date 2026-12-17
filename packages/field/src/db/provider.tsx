import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import migrations from "../../../mobile/drizzle/migrations";
import { Button, Spinner, Text } from "@/components/atoms";
import { reportRenderError } from "@/instrument";
import { useFieldSession } from "@/lib/field-session";
import { openDb, type Db } from "./client";
interface LocalDb {
    db: Db | null;
    ready: boolean;
    error: Error | null;
}
const emptyDb: LocalDb = { db: null, ready: false, error: null };
const LocalDbContext = createContext<LocalDb>(emptyDb);
const prepared = new Map<string, Promise<Db>>();
/** Remounts share one run per person, so two migrations never overlap. */
function prepareDb(ownerId: string): Promise<Db> {
    const running = prepared.get(ownerId);
    if (running)
        return running;
    const run = openDb(ownerId).then(async (db) => {
        await migrate(db, migrations);
        return db;
    });
    prepared.set(ownerId, run);
    return run;
}
function UserDatabase({ ownerId, children }: {
    ownerId: string;
    children: ReactNode;
}) {
    const [state, setState] = useState<LocalDb>(emptyDb);
    useEffect(() => {
        let active = true;
        prepareDb(ownerId).then((db) => {
            if (active)
                setState({ db, ready: true, error: null });
        }).catch((cause: unknown) => {
            const error = cause instanceof Error ? cause : new Error(String(cause));
            reportRenderError(error);
            if (active)
                setState({ db: null, ready: false, error });
        });
        return () => { active = false; };
    }, [ownerId]);
    if (state.error)
        return (<div role="alert" className="field-stack flex-1 items-center justify-center gap-4 bg-surface px-8">
      <Text weight="semibold" className="text-center text-lg">Field Tools could not start</Text>
      <Text tone="secondary" className="text-center text-sm">Reload the page. If it happens again, update your browser.</Text>
      <Button onPress={() => window.location.reload()}>Reload</Button>
    </div>);
    if (!state.ready)
        return <div className="field-stack flex-1 items-center justify-center bg-surface"><Spinner /></div>;
    return <LocalDbContext.Provider value={state}>{children}</LocalDbContext.Provider>;
}
export function LocalDbProvider({ children }: {
    children: ReactNode;
}) {
    const { storageOwnerId } = useFieldSession();
    if (!storageOwnerId)
        return <LocalDbContext.Provider value={emptyDb}>{children}</LocalDbContext.Provider>;
    return <UserDatabase key={storageOwnerId} ownerId={storageOwnerId}>{children}</UserDatabase>;
}
export function useLocalDb(): LocalDb {
    return useContext(LocalDbContext);
}
