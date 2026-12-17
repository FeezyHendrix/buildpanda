// The last answers and message drafts last as long as the page does. Nothing is written to the device.
const values = new Map<string, string>();
export const queryStorage = {
    getItem(key: string) { return values.get(key) ?? null; },
    setItem(key: string, value: string) { values.set(key, value); },
    removeItem(key: string) { values.delete(key); },
    clearProtected() {
        for (const key of values.keys())
            if (key.startsWith("buildpanda_cache"))
                values.delete(key);
    }
};
