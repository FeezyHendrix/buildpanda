import { calloutBox, escapeHtml, infoRow, metaTable, renderEmail } from "../../lib/email-templates.ts";
import type { MissedLogging, ReportWindow } from "./types.ts";

export function dayLabel(date: string, withYear = false): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

export function rangeLabel(window: ReportWindow): string {
  return window.from === window.to
    ? dayLabel(window.to, true)
    : `${dayLabel(window.from)} to ${dayLabel(window.to, true)}`;
}

function missedHtml(missed: MissedLogging[]): string {
  const lines = missed.map(
    (m) => `<strong>${escapeHtml(m.name)}</strong>: ${escapeHtml(m.dates.map((d) => dayLabel(d)).join(", "))}`,
  );
  return calloutBox(`Not logged on these site days:<br/>${lines.join("<br/>")}`, "warning");
}

export function scheduledReportEmail(args: {
  projectName: string;
  projectUrl: string;
  label: string;
  window: ReportWindow;
  daysLogged: number;
  missed: MissedLogging[];
  attached: boolean;
}): { subject: string; html: string } {
  const range = rangeLabel(args.window);
  const lead = args.attached
    ? `Here is the ${args.label.toLowerCase()} site report for <strong>${escapeHtml(args.projectName)}</strong>. The full report is attached.`
    : `Nobody wrote a daily log for <strong>${escapeHtml(args.projectName)}</strong> in this period, so there is no report to attach.`;
  const rows = [
    infoRow("Project", args.projectName),
    infoRow("Covers", range),
    infoRow("Days logged", String(args.daysLogged)),
  ].join("");
  const html = renderEmail({
    preview: `${args.label} site report, ${range}`,
    eyebrow: `${args.label} site report`,
    heading: args.projectName,
    bodyHtml: `<p style="margin:0 0 16px 0;">${lead}</p>${metaTable(rows)}${args.missed.length > 0 ? missedHtml(args.missed) : ""}`,
    cta: { label: "Open the daily log", url: args.projectUrl },
    footnote: "You receive this because the project sends its daily log report to you. Ask the project manager to change who receives it.",
  });
  return { subject: `${args.label} site report: ${args.projectName}, ${range}`, html };
}
