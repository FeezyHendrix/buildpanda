/**
 * Earlier versions kept plans, answers and the app itself on the device. Those are only copies of
 * server data, so they go. The old record database and unsent photos stay: they can hold work that
 * never uploaded, and only their owner can decide about that.
 */
export async function removeStoredCopies(): Promise<void> {
    try {
        for (const key of Object.keys(localStorage))
            if (key.startsWith("buildpanda_cache"))
                localStorage.removeItem(key);
        indexedDB.deleteDatabase("buildpanda-doc-cache-v1");
        for (const worker of await navigator.serviceWorker?.getRegistrations() ?? [])
            await worker.unregister();
        for (const name of await caches.keys())
            if (name.startsWith("field-shell-") || name === "buildpanda-field-files-v1")
                await caches.delete(name);
    }
    catch { /* Private browsing refuses storage; then there is nothing to remove. */ }
}
