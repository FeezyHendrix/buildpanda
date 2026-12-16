import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { drizzle } from "@/db/driver";
import { isOffline } from "@/platform/connectivity";
import * as schema from "./schema";
import { setDbOwner } from "./ownership";
export { getDbOwner } from "./ownership";

/**
 * The website's working copy of the project. It lives in memory and goes when the
 * page closes: the server is the only store. The mobile app has its own client.ts,
 * which keeps a file on the phone and works offline.
 */
export class NoConnectionError extends Error {
    constructor() {
        super("No connection. Nothing was saved. Try again when you are back online.");
        this.name = "NoConnectionError";
    }
}
function createDatabase(raw: SQLiteDatabase) {
    const db = drizzle(raw, { schema });
    const transaction = db.transaction.bind(db);
    // Every write queues its upload inside a transaction. Refusing the queue entry rolls the
    // whole write back, so nobody is shown a record that would vanish with the page.
    db.transaction = (work, config) => transaction((tx) => {
        const insert = tx.insert.bind(tx);
        tx.insert = (table) => {
            if ((table as unknown) === schema.outbox && isOffline())
                throw new NoConnectionError();
            return insert(table);
        };
        return work(tx);
    }, config);
    return db;
}
export type Db = ReturnType<typeof createDatabase>;
const databases = new Map<string, Promise<Db>>();
export function openDb(ownerId: string): Promise<Db> {
    const existing = databases.get(ownerId);
    if (existing)
        return existing;
    const opening = (async () => {
        // Without useNewConnection every ":memory:" database is the same one, and the next
        // person to sign in would see the last person's records.
        const raw = await openDatabaseAsync(":memory:", { enableChangeListener: true, useNewConnection: true });
        await raw.execAsync("PRAGMA foreign_keys = ON;");
        const db = createDatabase(raw);
        reloadIfWorkerStalls(raw);
        setDbOwner(db, ownerId);
        return db;
    })();
    databases.set(ownerId, opening);
    opening.catch(() => databases.delete(ownerId));
    return opening;
}
const PING_TIMEOUT_MS = 10000;
/** A phone can kill the database worker while the tab is in the background. Only a reload brings it back. */
function reloadIfWorkerStalls(raw: SQLiteDatabase): void {
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible")
            return;
        const timeout = new Promise<"stalled">((resolve) => setTimeout(() => resolve("stalled"), PING_TIMEOUT_MS));
        void Promise.race([raw.getFirstAsync("SELECT 1"), timeout])
            .then((result) => { if (result === "stalled")
            window.location.reload(); })
            .catch(() => undefined);
    });
}
