import { Badge } from "./badge";
/**
 * A record written on site that has not reached the server yet.
 *
 * One badge everywhere: an unlabelled cloud icon is not something a crew
 * member can be expected to read, and the app had four different versions of
 * this in five places.
 */
export function PendingBadge() {
    return (<Badge tone="warning" aria-label="Waiting to upload">Pending</Badge>);
}
PendingBadge.displayName = "PendingBadge";
