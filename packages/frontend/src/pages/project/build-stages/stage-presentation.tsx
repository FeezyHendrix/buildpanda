import { Badge } from "@/components/atoms/badge";
import type { StageStatus } from "@/lib/project-types";
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function StatusBadge({ status }: { status: StageStatus }) {
  if (status === "InProgress")
    return (
      <Badge tone="info" size="md">
        In progress
      </Badge>
    );
  if (status === "Done")
    return (
      <Badge tone="success" size="md">
        Completed
      </Badge>
    );
  return (
    <Badge tone="neutral" variant="outline" size="md">
      Not Started
    </Badge>
  );
}

export function PhaseStatusBadge({
  status,
}: {
  status: "Completed" | "In Progress" | "Not started";
}) {
  if (status === "Completed")
    return (
      <Badge tone="success" size="md">
        Completed
      </Badge>
    );
  if (status === "In Progress")
    return (
      <Badge tone="info" size="md">
        In progress
      </Badge>
    );
  return (
    <Badge tone="neutral" variant="outline" size="md">
      Not Started
    </Badge>
  );
}

