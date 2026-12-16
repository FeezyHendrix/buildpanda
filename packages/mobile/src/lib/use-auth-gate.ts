import { useEffect, useState } from "react";
import { useSession } from "@/lib/auth-client";
import { readCachedUser, subscribeCachedUser, writeCachedUser, type CachedUser } from "./session-cache";

interface AuthGate {
  user: CachedUser | null;
  /** True only on a genuinely cold start with nothing cached. */
  isResolving: boolean;
  /** The live session failed but a cached identity is being trusted. */
  isOffline: boolean;
  sessionEnded: boolean;
  hasLiveSession: boolean;
}

/** Keep the saved identity during connection failures until the server denies the session. */
export function useAuthGate(): AuthGate {
  const { data: session, error, isPending, isRefetching } = useSession();
  const [cached, setCached] = useState<CachedUser | null>(readCachedUser);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => subscribeCachedUser(setCached), []);

  // Let a cold start reach sign-in while the session request is still pending.
  useEffect(() => {
    if (!isPending || cached !== null) return;
    const timer = setTimeout(() => setTimedOut(true), 8_000);
    return () => clearTimeout(timer);
  }, [isPending, cached]);

  useEffect(() => {
    const live = session?.user;
    if (!live) return;
    const next: CachedUser = { id: live.id, name: live.name, email: live.email };
    if (cached?.id === next.id && cached.name === next.name && cached.email === next.email) return;
    writeCachedUser(next);
    setCached(next);
  }, [session, cached]);

  const liveUser = session?.user
    ? { id: session.user.id, name: session.user.name, email: session.user.email }
    : null;
  const sessionEnded = !liveUser && !isPending && !isRefetching && (!error || error.status === 401);

  return {
    user: sessionEnded ? null : liveUser ?? cached,
    isResolving: isPending && cached === null && !timedOut,
    isOffline: !sessionEnded && liveUser === null && cached !== null,
    sessionEnded,
    hasLiveSession: Boolean(liveUser) && !isPending && !error,
  };
}
