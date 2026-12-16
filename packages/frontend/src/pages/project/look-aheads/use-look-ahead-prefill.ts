import { useEffect, useMemo } from "react";
import { prefillText, useFollowUpPrefill } from "@/hooks/use-follow-ups";

/** Opens the look-ahead form for a suggestion that came from a daily log entry. */
export function useLookAheadPrefill(allowed: boolean, open: () => void) {
  const { prefill, clear } = useFollowUpPrefill("lookAhead", allowed);
  useEffect(() => {
    if (prefill) open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);
  const values = useMemo(
    () =>
      prefill
        ? {
            name: prefillText(prefill, "name") || prefill.title,
            description: prefillText(prefill, "description") || `From the daily log of ${prefill.logDate}: ${prefill.title}`,
          }
        : undefined,
    [prefill],
  );
  return { values, clear };
}
