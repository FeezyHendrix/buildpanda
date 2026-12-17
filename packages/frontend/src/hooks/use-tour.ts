import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/stores/auth";
import { useDataCommitmentState } from "@/hooks/use-data-commitment";

export interface TourStep {
  target: string;
  title: string;
  body: string;
  placement?: "top" | "bottom" | "left" | "right";
}

function seenKey(tourKey: string, userId: string): string {
  return `buildpanda:tour:${tourKey}:${userId}`;
}

export function hasSeenTour(tourKey: string, userId: string | undefined): boolean {
  if (!userId) return true;
  try {
    return localStorage.getItem(seenKey(tourKey, userId)) === "1";
  } catch {
    return true;
  }
}

export interface UseTourOptions {
  tourKey: string;
  steps: TourStep[];
  enabled: boolean;
}

export function useTour({ tourKey, steps, enabled }: UseTourOptions) {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);

  // A tour never starts under the data commitment dialog; it waits until the
  // owner has answered it.
  const commitment = useDataCommitmentState();
  const ready = enabled && commitment.settled && !commitment.open;

  useEffect(() => {
    if (!ready || !userId) return;
    if (hasSeenTour(tourKey, userId)) return;
    setIndex(0);
    setActive(true);
  }, [ready, userId, tourKey]);

  const markSeen = useCallback(() => {
    if (!userId) return;
    try {
      localStorage.setItem(seenKey(tourKey, userId), "1");
    } catch {
      setActive(false);
    }
  }, [tourKey, userId]);

  const finish = useCallback(() => {
    setActive(false);
    markSeen();
  }, [markSeen]);

  const next = useCallback(() => {
    setIndex((i) => {
      if (i >= steps.length - 1) {
        finish();
        return i;
      }
      return i + 1;
    });
  }, [steps.length, finish]);

  const back = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1));
  }, []);

  return {
    // Never drawn over the commitment dialog, even if it opens after the tour began.
    active: active && !commitment.open,
    index,
    step: steps[index],
    total: steps.length,
    next,
    back,
    skip: finish,
  };
}
