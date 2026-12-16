import { Text } from "@/components/atoms";
/** The last answer stays on screen when a refresh fails, and says so. */
export function StaleBanner({ what = "data" }: {
    what?: string;
}) {
    return (<div className="field-stack mb-3 border border-line bg-surface-alt px-4 py-3">
      <Text tone="secondary" className="text-sm">
        Could not refresh. This {what} may be out of date.
      </Text>
    </div>);
}
StaleBanner.displayName = "StaleBanner";
