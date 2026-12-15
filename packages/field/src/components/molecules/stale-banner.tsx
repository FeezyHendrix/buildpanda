import { Text } from "@/components/atoms";
/**
 * The one notice for data served from the last sync because there is no
 * signal. Same box as the offline notice on a form, so "you're offline" looks
 * the same whether the crew member is reading or writing.
 */
export function StaleBanner({ what = "data" }: {
    what?: string;
}) {
    return (<div className="field-stack mb-3 border border-line bg-surface-alt px-4 py-3">
      <Text tone="secondary" className="text-sm">
        Showing your last synced {what} because you are offline.
      </Text>
    </div>);
}
StaleBanner.displayName = "StaleBanner";
