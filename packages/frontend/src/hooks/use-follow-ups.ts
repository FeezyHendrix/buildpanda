import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import type { FollowUpKind, FollowUpSuggestion } from "@/api/daily-logs";

/** What a suggestion hands to the form that records it. */
export interface FollowUpPrefill {
  kind: FollowUpKind;
  /** The day of the log the suggestion came from. */
  logDate: string;
  title: string;
  fields: Record<string, string | number>;
}

interface PendingFollowUps {
  logDate: string;
  suggestions: FollowUpSuggestion[];
}

const key = (projectId: string) => ["daily-log-follow-ups", projectId] as const;

/**
 * The suggestions still waiting after a log is saved. They live in the query
 * cache, not on the daily log page, so the card stays up while the person goes
 * from form to form working through them. They are gone on a refresh: they are
 * reminders, and the records they lead to are the record.
 */
export function usePendingFollowUps(projectId: string) {
  const queryClient = useQueryClient();
  const { data } = useQuery<PendingFollowUps | null>({ queryKey: key(projectId), queryFn: () => null, enabled: false, initialData: null });
  return {
    pending: data,
    set: (next: PendingFollowUps | null) => queryClient.setQueryData(key(projectId), next),
    remove: (suggestion: FollowUpSuggestion) =>
      queryClient.setQueryData<PendingFollowUps | null>(key(projectId), (current) =>
        current ? { ...current, suggestions: current.suggestions.filter((s) => s !== suggestion) } : current,
      ),
  };
}

const text = (value: string | number | undefined): string => (value === undefined ? "" : String(value));

/** Reads one field of a prefill as form text; blank when the entry did not state it. */
export function prefillText(prefill: FollowUpPrefill | null | undefined, field: string): string {
  return text(prefill?.fields[field]);
}

/**
 * Hands a page the suggestion it was opened for, once. The suggestion arrives
 * as navigation state, never in the URL, and is cleared at once so a refresh
 * or the back button does not open the form again.
 */
export function useFollowUpPrefill(kind: FollowUpKind, allowed = true): { prefill: FollowUpPrefill | null; clear: () => void } {
  const location = useLocation();
  const navigate = useNavigate();
  const incoming = (location.state as { followUp?: FollowUpPrefill } | null)?.followUp;
  const [prefill, setPrefill] = useState<FollowUpPrefill | null>(null);

  useEffect(() => {
    if (incoming?.kind !== kind) return;
    // a person without the permission never gets the form opened for them
    if (allowed) setPrefill(incoming);
    navigate(location.pathname + location.search, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming, kind, allowed]);

  // cleared when the form closes, so the next blank form is blank
  return { prefill, clear: () => setPrefill(null) };
}
