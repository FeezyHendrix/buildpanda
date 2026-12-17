import type { ReportDelivery } from "@/api/daily-log-report-schedule";
import { Badge, type BadgeTone } from "@/components/atoms/badge";

const STATUS: Record<ReportDelivery["status"], { label: string; tone: BadgeTone }> = {
  sent: { label: "Sent", tone: "success" },
  partial: { label: "Partly sent", tone: "warning" },
  failed: { label: "Not sent", tone: "danger" },
};

function day(date: string, withYear = false): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

function range(d: ReportDelivery): string {
  return d.rangeFrom === d.rangeTo ? day(d.rangeTo, true) : `${day(d.rangeFrom)} to ${day(d.rangeTo, true)}`;
}

function DeliveryRow({ delivery }: { delivery: ReportDelivery }) {
  const status = STATUS[delivery.status];
  const who = delivery.trigger === "manual" ? `Sent now by ${delivery.sentByName ?? "a manager"}` : "On schedule";
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-[#1E1E1E]">{range(delivery)}</span>
        <Badge tone={status.tone} dot>{status.label}</Badge>
      </div>
      <p className="text-xs text-ink-muted">
        {who}. {delivery.recipientCount === 1 ? "1 person" : `${delivery.recipientCount} people`} received it.{" "}
        {delivery.daysLogged === 0 ? "Nobody logged in this period." : `${delivery.daysLogged} ${delivery.daysLogged === 1 ? "day" : "days"} logged.`}
      </p>
      {delivery.missed.length > 0 ? (
        <p className="text-xs text-warning-700">
          Not logged: {delivery.missed.map((m) => `${m.name} (${m.dates.map((d) => day(d)).join(", ")})`).join("; ")}
        </p>
      ) : null}
    </li>
  );
}

export function DeliveryList({ deliveries }: { deliveries: ReportDelivery[] }) {
  if (deliveries.length === 0) {
    return <p className="py-3 text-xs text-ink-muted">No report has gone out yet.</p>;
  }
  return (
    <ul className="divide-y divide-[#F0F0F0]">
      {deliveries.map((d) => <DeliveryRow key={d.id} delivery={d} />)}
    </ul>
  );
}

DeliveryList.displayName = "DeliveryList";
