import { authClient, type useSession } from "@/lib/auth-client";

const session = authClient.$store.atoms.session!;
const readSession = (): ReturnType<typeof useSession> => session.get();
type FieldSession = NonNullable<ReturnType<typeof readSession>["data"]>;

export const currentFieldSession = () => readSession().data;

export async function refreshFieldSession() {
  await readSession().refetch({ query: { disableCookieCache: true } });
  const { data, error, isRefetching } = readSession();
  return error || isRefetching ? null : data;
}

export function requireFieldSignIn(expected: FieldSession) {
  const current = readSession();
  const active = current.data?.session;
  if (current.isRefetching) return;
  if (active && (active.id !== expected.session.id ||
    active.activeOrganizationId !== expected.session.activeOrganizationId)) return;
  session.set({ ...current, data: null, error: null, isPending: false });
}

export async function signInToField(email: string, password: string): Promise<string | null> {
  const result = await authClient.signIn.email({ email, password, fetchOptions: { disableSignal: true } });
  if (result.error || !result.data) {
    return result.error?.message ?? "Invalid email or password.";
  }

  const refreshed = await refreshFieldSession();
  if (refreshed?.user.id !== result.data.user.id) {
    return "Field Tools could not start a session. Try signing in again.";
  }
  return null;
}
