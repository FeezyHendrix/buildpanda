import { projectAccess } from "./project-access-store";
import { clearSavedProjectAccess } from "./access-storage";
import { clearDocumentCache } from "@/lib/download-file";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { storage } from "@/lib/storage";
import { authClient, useSession } from "@/lib/auth-client";
import { readCachedUser, writeCachedUser } from "./session-cache";
import { useAuthGate } from "./use-auth-gate";

/**
 * Which project this device is working out of.
 *
 * Persisted because a phone cold-starts on site with no navigation history, and
 * because it is the partition key for offline data. The record carries the
 * identity and workspace that chose it so a different sign-in can never inherit
 * the previous person's project.
 */
const STORAGE_KEY = "buildpanda_field_scope";

interface PersistedScope {
  userId: string;
  organizationId: string;
  projectId: string;
  // Optional so a scope persisted before buildings existed still validates —
  // making it required would fail isPersistedScope and silently drop the
  // crew member's project on upgrade.
  buildingId?: string;
}

interface FieldSession {
  userId: string | undefined;
  organizationId: string | undefined;
  projectId: string | undefined;
  /** The block being worked on. Undefined until chosen on a multi-building project. */
  buildingId: string | undefined;
  /** Owner of any locally cached rows. Offline storage partitions on this alone. */
  storageOwnerId: string | undefined;
  isReady: boolean;
  hasLiveSession: boolean;
  selectProject: (projectId: string) => void;
  selectBuilding: (buildingId: string | undefined) => void;
  clearProject: () => void;
}

const FieldSessionContext = createContext<FieldSession>({
  userId: undefined,
  organizationId: undefined,
  projectId: undefined,
  buildingId: undefined,
  storageOwnerId: undefined,
  isReady: false,
  hasLiveSession: false,
  selectProject: () => undefined,
  selectBuilding: () => undefined,
  clearProject: () => undefined,
});

function isPersistedScope(value: unknown): value is PersistedScope {
  if (typeof value !== "object" || value === null) return false;
  const scope = value as Record<string, unknown>;
  return (
    typeof scope.userId === "string" &&
    typeof scope.organizationId === "string" &&
    typeof scope.projectId === "string" &&
    (scope.buildingId === undefined || typeof scope.buildingId === "string")
  );
}

function readScope(): PersistedScope | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isPersistedScope(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeScope(scope: PersistedScope | null): void {
  try {
    if (scope) storage.setItem(STORAGE_KEY, JSON.stringify(scope));
    else storage.removeItem(STORAGE_KEY);
  } catch {
    // Keychain unavailable — the scope still works for this app session.
  }
}

export function FieldSessionProvider({ children }: { children: ReactNode }) {
  const { user, isResolving, sessionEnded, hasLiveSession } = useAuthGate();
  const { data: liveSession } = useSession();

  const [scope, setScope] = useState<PersistedScope | null>(readScope);

  useEffect(() => {
    if (!sessionEnded || !readCachedUser()) return;
    writeCachedUser(null);
    clearSavedProjectAccess();
    void clearDocumentCache().catch(() => undefined);
  }, [sessionEnded]);

  const liveOrganizationId = liveSession?.session.activeOrganizationId ?? undefined;

  // Offline the live session is absent, so the persisted workspace stands in.
  // Without this the org reads as `undefined`, the scope looks stale, and the
  // crew member loses their project the moment they lose signal.
  const ownedScope = scope?.userId === user?.id ? scope : null;
  const organizationId = user ? liveOrganizationId ?? ownedScope?.organizationId : undefined;

  // Only a *confirmed* mismatch invalidates the scope — never a missing session.
  const isStale =
    scope !== null &&
    user !== null &&
    (scope.userId !== user.id ||
      (liveOrganizationId !== undefined && scope.organizationId !== liveOrganizationId));

  const projectId = ownedScope && !isStale ? ownedScope.projectId : undefined;
  const buildingId = ownedScope && !isStale ? ownedScope.buildingId : undefined;

  useEffect(() => {
    if (isStale) {
      writeScope(null);
      setScope(null);
    }
  }, [isStale]);

  const selectProject = useCallback(
    (nextProjectId: string) => {
      if (!user || !organizationId) return;
      const next: PersistedScope = {
        userId: user.id,
        organizationId,
        projectId: nextProjectId,
      };
      clearSavedProjectAccess();
      projectAccess.setScope(next);
      setScope(next);
      writeScope(next);
    },
    [user, organizationId],
  );

  // Buildings belong to a project, so this only ever extends the current scope;
  // selectProject drops it by omission when the project changes.
  const selectBuilding = useCallback((nextBuildingId: string | undefined) => {
    setScope((current) => {
      if (!current) return current;
      const next: PersistedScope = { ...current, buildingId: nextBuildingId };
      writeScope(next);
      return next;
    });
  }, []);

  const clearProject = useCallback(() => {
    clearSavedProjectAccess();
    projectAccess.setScope(null);
    setScope(null);
    writeScope(null);
  }, []);

  const value = useMemo<FieldSession>(
    () => ({
      userId: user?.id,
      organizationId,
      projectId,
      buildingId,
      storageOwnerId: user?.id,
      isReady: !isResolving,
      hasLiveSession,
      selectProject,
      selectBuilding,
      clearProject,
    }),
    [user, organizationId, projectId, buildingId, isResolving, hasLiveSession, selectProject, selectBuilding, clearProject],
  );

  return <FieldSessionContext.Provider value={value}>{children}</FieldSessionContext.Provider>;
}

export function useFieldSession(): FieldSession {
  return useContext(FieldSessionContext);
}

/** Sign out and remove the remembered project from this device. */
export async function signOutAndClearScope(): Promise<void> {
  clearSavedProjectAccess();
  projectAccess.setScope(null);
  void clearDocumentCache().catch(() => undefined);
  try {
    // The Expo auth plugin clears its local cookie and live session before
    // sending the request. A missing connection must not prevent local logout.
    await authClient.signOut();
  } finally {
    writeScope(null);
    writeCachedUser(null);
  }
}
