/** "Tuesday, 1 December 2026" */
export function formatGreetingDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewGreeting({ firstName, now = new Date() }: { firstName: string; now?: Date }) {
  return (
    <div>
      <h1 className="text-body-m font-semibold text-black-500">
        <span className="font-medium text-grey-450">{greetingFor(now)},</span> {firstName}
      </h1>
      <p className="mt-0.5 text-caption-l text-grey-450">{formatGreetingDate(now)}</p>
    </div>
  );
}

OverviewGreeting.displayName = "OverviewGreeting";
