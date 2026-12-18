import type { ConstraintType, IsoDate, Link, ScheduleDriver } from "./types.ts";

const plural = (n: number) => `${n} working ${n === 1 ? "day" : "days"}`;

/** The wait or overlap on a link, in words: ", then 2 working days" or ", overlapping by 1 working day". */
export function lagWords(lag: number): string {
  if (lag > 0) return `, then ${plural(lag)}`;
  if (lag < 0) return `, overlapping by ${plural(-lag)}`;
  return "";
}

/** What a link asks of its successor, in words, with the predecessor named. */
export function linkWords(link: Pick<Link, "type" | "lag">, predecessor: string): string {
  const base = {
    FS: `starts after ${predecessor} finishes`,
    SS: `starts when ${predecessor} starts`,
    FF: `finishes when ${predecessor} finishes`,
    SF: `finishes when ${predecessor} starts`,
  }[link.type];
  return `${base}${lagWords(link.lag)}`;
}

/** A constraint in words, the way a site team would say it. */
export function constraintWords(type: ConstraintType, date: string): string {
  return {
    ASAP: "as soon as its links allow",
    SNET: `not before ${date}`,
    FNET: `finishes no earlier than ${date}`,
    SNLT: `must start by ${date}`,
    FNLT: `must finish by ${date}`,
    MSO: `must start on ${date}`,
    MFO: `must finish on ${date}`,
  }[type];
}

/**
 * Why a task starts when it does, as one sentence for a person:
 * "Starts after Blinding finishes, then 2 working days."
 */
export function startReason(
  driver: ScheduleDriver,
  nameOf: (id: string) => string | undefined,
  formatDate: (date: IsoDate) => string = (d) => d,
): string {
  switch (driver.kind) {
    case "link": {
      const words = linkWords(driver, nameOf(driver.predecessorId) ?? "another task");
      return `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
    }
    case "constraint":
      return `Held by a pinned date: ${constraintWords(driver.type, formatDate(driver.date))}.`;
    case "actual":
      return `Work began on ${formatDate(driver.date)}.`;
    case "manual":
      return "Its dates are set by hand and do not follow its links.";
    case "summary":
      return "Spans the work under it.";
    default:
      return "Nothing comes before it, so it starts with the programme.";
  }
}
