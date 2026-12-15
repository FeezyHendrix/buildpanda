import { Button, EmptyState } from "@/components/atoms";
/**
 * Shown where records are keyed by building but the building list has not
 * reached the device. It replaces a spinner that never resolved, which read as
 * a hung screen rather than something the crew could act on.
 */
export function BuildingUnavailable({ onReload, denied = false }: {
    onReload: () => void;
    denied?: boolean;
}) {
    return (<EmptyState icon="business-outline" title={denied ? "Buildings access needed" : "Buildings have not reached this device yet"} description={denied
            ? "Your role can't load this project's buildings, so building-scoped records can't open here. Ask your project manager to grant Buildings access."
            : "Reconnect once, then reload to see these records."}>
      {denied ? null : <Button variant="secondary" onPress={onReload}>Reload buildings</Button>}
    </EmptyState>);
}
BuildingUnavailable.displayName = "BuildingUnavailable";
