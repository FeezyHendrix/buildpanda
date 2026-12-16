const RELOADED_AT = "buildpanda_page_reload";
/**
 * Screens download when first opened. One fails to when the connection is down, or when a
 * release replaced the files under an open page. A reload fixes both, once there is a connection.
 */
export async function loadPage<T>(load: () => Promise<T>): Promise<T> {
    try {
        return await load();
    }
    catch (error) {
        if (navigator.onLine) {
            if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < 30000)
                throw error;
            sessionStorage.setItem(RELOADED_AT, String(Date.now()));
            window.location.reload();
        }
        else
            window.addEventListener("online", () => window.location.reload(), { once: true });
        return new Promise<T>(() => undefined);
    }
}
