import { PersonalWork } from "@/components/molecules/personal-work";
import { QueryError } from "@/components/molecules/query-error";
import { Link, useNavigate } from "react-router-dom";
import { Card } from "@/components/atoms/card";
import { Badge } from "@/components/atoms/badge";
import { useMyProjects } from "@/hooks/use-participants";
import { authClient } from "@/lib/auth-client";
import { formatWholeCurrency } from "@/lib/formatters";
import logo from "@/assets/images/logo.svg";

function money(amount: number | null, currency: string): string {
  return amount == null ? "-" : formatWholeCurrency(amount, currency);
}

export default function MyBuild() {
  const { data: projects = [], isLoading, error, refetch } = useMyProjects();
  const { data: session } = authClient.useSession();
  // A homeowner follows their build; anyone else here was invited onto a team.
  const homeowner = (session?.user as { accountType?: string | null } | undefined)?.accountType === "project_owner";
  const navigate = useNavigate();

  async function signOut() {
    await authClient.signOut();
    navigate("/auth/sign-in", { replace: true });
  }

  return (
    <div className="min-h-screen bg-surface-alt">
      <header className="flex h-16 items-center justify-between border-b border-line-hair bg-white px-6">
        <img src={logo} alt="BuildPanda" className="h-8 w-auto" />
        <button type="button" onClick={signOut} className="text-sm font-medium text-gray-500 hover:text-gray-900">
          Sign out
        </button>
      </header>

      <main className="mx-auto w-full max-w-7xl px-6 py-10">
        <h1 className="text-2xl font-medium text-gray-900">My Build</h1>
        <p className="mt-1 text-sm text-gray-500">
          {homeowner ? "Follow your project's progress, approve selections and ask questions." : "The projects you have been invited to work on."}
        </p>
        {!homeowner ? (
          <Link to="/onboarding" className="mt-2 inline-block text-sm font-medium text-primary-500 hover:text-primary-600">
            Set up your own company
          </Link>
        ) : null}

      <PersonalWork projects={projects} />
        <div className="mt-8">
          {error ? <QueryError error={error} retry={refetch} noun="projects" /> : isLoading ? (
            <p className="py-10 text-center text-sm text-gray-500">Loading…</p>
          ) : projects.length === 0 ? (
            <Card padding="lg" className="text-center">
              <p className="text-sm font-medium text-gray-900">No projects yet</p>
              <p className="mt-1 text-sm text-gray-500">
                When your builder invites you to a project, it will appear here.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {projects.map((p) => (
                <Link key={p.id} to={`/project/${p.id}/overview`}>
                  <Card padding="md" interactive className="flex h-full flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">{p.name}</p>
                        <p className="truncate text-xs text-gray-500">{p.address ?? ""}</p>
                      </div>
                      <Badge tone="success" size="sm">{p.status}</Badge>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>Progress</span>
                        <span>{p.progress_percent ?? 0}%</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-primary-500" style={{ width: `${p.progress_percent ?? 0}%` }} />
                      </div>
                    </div>
                    <p className="text-xs text-gray-500">Budget {money(p.budget_total, p.currency)}</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
