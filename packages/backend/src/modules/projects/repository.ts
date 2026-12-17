import { isWorkspaceAdmin } from "../../lib/authorization.ts";
import type { ProjectStatus, RiskLevel } from "./types.ts";
import type { BuildingPhaseRow } from "../building-phases/types.ts";
import type { Knex } from "knex";
import type { CurrencyCode } from "../../lib/currencies.ts";
import type {
  AiUpdateCadence,
  ProjectDatesRow,
  ProjectPhaseRow,
  ProjectRow,
  ProjectSetup,
  ProjectListQuery,
} from "./types.ts";

export interface NewProjectRecord {
  id: string;
  owner_id: string | null;
  organization_id: string | null;
  name: string;
  address: string;
  status: "On Track";
  health_score: number;
  risk: "Low";
  progress_percent: number;
  budget_total: number;
  budget_used: number;
  currency: CurrencyCode;
  pending_approvals: number;
  folder_tone: "orange" | "brand" | "green" | "purple";
  budget_min: number;
  budget_max: number;
  start_date?: string | null;
  completion_date?: string | null;
  setup: ProjectSetup;
  project_type: string | null;
}

export interface ProjectUpdatePatch {
  budget_total?: number;
  budget_min?: number;
  budget_max?: number;
  currency?: CurrencyCode;
  ai_update_cadence?: AiUpdateCadence;
  name?: string;
  address?: string;
  start_date?: string | null;
  completion_date?: string | null;
  revised_completion_date?: string | null;
  client_name?: string | null;
  contractor_entity?: string | null;
  project_type?: string | null;
  working_days?: string;
  holidays?: string;
}

export interface NewPhaseRecord {
  building_phase_id?: string; start_date?: string | null; end_date?: string | null; baseline_start_date?: string | null; baseline_end_date?: string | null; created_by_id?: string | null;
  id: string;
  project_id: string;
  building_id: string;
  name: string;
  status: "Pending";
  date_range: string;
  sort_order: number;
}

export interface NewProjectBuildingRecord {
  id: string;
  project_id: string;
  name: string;
  kind: "real" | "shared";
  status: "active";
  sort_order: number;
  progress_percent: number;
}

export interface NewFinancesRecord {
  project_id: string;
  currency: CurrencyCode;
  total_budget: number;
  amount_paid_to_date?: number;
  contract_sum?: number;
  variations_total?: number;
  certified_gross_to_date?: number;
  /** A fraction, e.g. 0.075; 0 when the company does not charge VAT. */
  vat_rate?: number;
}

/**
 * Template-seeded task board created alongside the project. Mirrors the shape
 * the tasks module's ensureDefaultBoard produces so it is picked up as the
 * project's default board.
 */
export interface TaskSeed {
  board: {
    id: string;
    project_id: string;
    building_id: string;
    name: string;
    is_default: boolean;
    created_by_id: string | null;
  };
  columns: Array<{
    id: string;
    board_id: string;
    name: string;
    status: string | null;
    position: number;
  }>;
  tasks: Array<{
    id: string;
    project_id: string;
    building_id: string;
    board_id: string;
    column_id: string;
    title: string;
    description: string | null;
    description_html: string | null;
    assignee_id: string | null;
    assignee_team_member_id: string | null;
    due_date: string | null;
    priority: string;
    labels: string;
    position: number;
    source_type: string | null;
    source_id: string | null;
    created_by_id: string | null;
  }>;
}

export function projectsRepository(db: Knex) {
  return {
    /** Whether the company charges VAT, and at what rate, for a new project's contract terms. */
    companyVat: (organizationId: string | null) =>
      organizationId
        ? db("organization").where({ id: organizationId }).first<{ charges_vat: boolean; default_tax_pct: string | null } | undefined>("charges_vat", "default_tax_pct")
        : Promise.resolve(undefined),

    // Lists projects the user can see, scoped to the active workspace(s) passed
    // in orgRoles: projects they own (personal, or in an active org), seed rows,
    // projects in the active orgs where they have org-wide read access (all org
    // member roles, including employee), and projects they participate in within the
    // active orgs. When no workspace is active (orgRoles empty), personal and
    // participant projects remain visible so external stakeholders still see them.
    async listForUser(
      ownerId: string,
      orgRoles: ReadonlyMap<string, string>,
      query: ProjectListQuery = {},
      timeZone = "UTC",
      page = 1,
      pageSize = 1000,
      readableOrgIds?: readonly string[],
      readableParticipantIds?: readonly string[],
      memberOrgIds: readonly string[] = [],
      memberProjectIds: readonly string[] = [],
    ): Promise<{ rows: ProjectRow[]; total: number }> {
      const activeOrgIds = [...orgRoles.keys()];
      // Only an owner or admin sees every company project; others see the ones they were added to.
      const companyWideOrgIds = (readableOrgIds ?? activeOrgIds).filter((id) => isWorkspaceAdmin(orgRoles.get(id)));
      const memberOrgsInScope = activeOrgIds.filter((id) => !isWorkspaceAdmin(orgRoles.get(id)));

      const participantQuery = db("project_participants as pp")
        .join("projects as p", "p.id", "pp.project_id")
        .where("pp.user_id", ownerId)
        .whereNot("pp.status", "revoked");
      // A participant project belongs to the active workspace. With `invited`, it may
      // also sit in a company the caller does not belong to, so it has no other way in.
      if (activeOrgIds.length && query.invited) {
        participantQuery.where((b) => {
          b.whereIn("p.organization_id", activeOrgIds);
          if (memberOrgIds.length) b.orWhereNotIn("p.organization_id", memberOrgIds);
          else b.orWhereNotNull("p.organization_id");
        });
      } else if (activeOrgIds.length) participantQuery.whereIn("p.organization_id", activeOrgIds);
      if (readableParticipantIds) participantQuery.whereIn("pp.project_id", readableParticipantIds);
      const participantProjectIds = await participantQuery.pluck<string[]>("pp.project_id");

      const visible = db<ProjectRow>("projects")
        .where(function () {
          this.where(function () {
            this.where("owner_id", ownerId).andWhere(function () {
              this.whereNull("organization_id");
              if (activeOrgIds.length) this.orWhereIn("organization_id", activeOrgIds);
            });
          }).orWhere(function () {
            this.whereNull("owner_id").whereNull("organization_id");
            if (readableOrgIds) this.whereRaw("false");
          });
          if (companyWideOrgIds.length) this.orWhereIn("organization_id", companyWideOrgIds);
          if (memberProjectIds.length && memberOrgsInScope.length) {
            this.orWhere((b) => b.whereIn("id", memberProjectIds).whereIn("organization_id", memberOrgsInScope));
          }
          if (participantProjectIds.length) this.orWhereIn("id", participantProjectIds);
        });
      if (query.q) {
        const like = `%${query.q.replace(/[%_]/g, (c) => `\\${c}`)}%`;
        visible.andWhere((b) => b.whereILike("name", like).orWhereILike("address", like));
      }
      if (query.createdFrom) visible.whereRaw("(created_at AT TIME ZONE ?)::date >= ?", [timeZone, query.createdFrom]);
      if (query.createdTo) visible.whereRaw("(created_at AT TIME ZONE ?)::date <= ?", [timeZone, query.createdTo]);
      const counted = (await visible.clone().count("id as count")) as { count: string }[];
      const order: Record<NonNullable<ProjectListQuery["sort"]>, [string, "asc" | "desc"]> = {
        recent: ["updated_at", "desc"],
        name_asc: ["name", "asc"],
        name_desc: ["name", "desc"],
        newest: ["created_at", "desc"],
        oldest: ["created_at", "asc"],
      };
      const [column, direction] = order[query.sort ?? "recent"];
      // id breaks ties, so equal names or timestamps cannot repeat or vanish across pages.
      const rows = await visible
        .orderBy([{ column, order: direction }, { column: "id", order: "asc" }])
        .limit(pageSize)
        .offset((page - 1) * pageSize);
      return { rows, total: Number(counted[0]?.count ?? 0) };
    },

    findById(id: string): Promise<ProjectRow | undefined> {
      return db<ProjectRow>("projects").where({ id }).first();
    },

    currencyForShare(id: string): Promise<Pick<ProjectRow, "id" | "currency"> | undefined> {
      if (!db.isTransaction) throw new Error("Confirming an expense requires the caller's transaction");
      return db<ProjectRow>("projects").where({ id }).select("id", "currency").forShare().first();
    },

    /** The contract completion date and where an awarded extension moved it to. */
    dates(projectId: string): Promise<ProjectDatesRow | undefined> {
      return db("projects")
        .where({ id: projectId })
        .select<ProjectDatesRow>("completion_date", "revised_completion_date")
        .first();
    },

    async setRevisedCompletion(projectId: string, date: string | null): Promise<void> {
      await db("projects")
        .where({ id: projectId })
        .update({ revised_completion_date: date, updated_at: new Date().toISOString() });
    },

    /**
     * The derived standing of a project: status from the programme, risk from
     * the register, health from the Panda AI analysis. Not a user edit, so it
     * leaves updated_at alone.
     */
    async setStanding(id: string, patch: { status?: ProjectStatus; risk?: RiskLevel; health_score?: number; progress_percent?: number }): Promise<void> {
      await db("projects").where({ id }).update(patch);
    },

    async update(id: string, patch: ProjectUpdatePatch): Promise<void> {
      await db("projects")
        .where({ id })
        .update({ ...patch, updated_at: db.fn.now() });
    },

    async delete(id: string): Promise<void> {
      await db("projects").where({ id }).delete();
    },

    async updateCurrency(id: string, currency: CurrencyCode): Promise<void> {
      await db.transaction(async (trx) => {
        await trx("projects").where({ id }).update({ currency, updated_at: db.fn.now() });
        await trx("project_finances").where({ project_id: id }).update({ currency });
      });
    },

    findPhasesByProject(projectId: string): Promise<ProjectPhaseRow[]> {
      return db<ProjectPhaseRow>("project_phases")
        .where({ project_id: projectId })
        .orderBy("sort_order", "asc");
    },

    findPhasesByProjects(projectIds: string[]): Promise<ProjectPhaseRow[]> {
      if (projectIds.length === 0) return Promise.resolve([]);
      return db<ProjectPhaseRow>("project_phases")
        .whereIn("project_id", projectIds)
        .orderBy([
          { column: "project_id", order: "asc" },
          { column: "sort_order", order: "asc" },
        ]);
    },

    create(
      project: NewProjectRecord,
      buildings: NewProjectBuildingRecord[],
      phases: NewPhaseRecord[],
      finances: NewFinancesRecord,
      taskSeed?: TaskSeed,
      buildingPhases: BuildingPhaseRow[] = [],
    ): Promise<void> {
      return db.transaction(async (trx) => {
        await trx("projects").insert({
          ...project,
          setup: JSON.stringify(project.setup),
        });
        await trx("buildings").insert(buildings);
        if (buildingPhases.length) await trx("building_phases").insert(buildingPhases);
        if (phases.length) await trx("project_phases").insert(phases);
        await trx("project_finances").insert(finances);
        if (taskSeed) {
          await trx("task_boards").insert(taskSeed.board);
          if (taskSeed.columns.length) await trx("task_columns").insert(taskSeed.columns);
          if (taskSeed.tasks.length) await trx("tasks").insert(taskSeed.tasks);
        }
      });
    },

    /**
     * Logged expenditure per project. `projects.budget_used` is written once at
     * creation and never again, so it is not spend — the transaction ledger is.
     */
    async spendByProjects(projectIds: string[]): Promise<Map<string, number>> {
      if (projectIds.length === 0) return new Map();
      const rows = await db("project_transactions")
        .whereIn("project_id", projectIds)
        .groupBy("project_id")
        .select<{ project_id: string; total: string | null }[]>(
          "project_id",
          db.raw("COALESCE(SUM(amount), 0) as total"),
        );
      return new Map(rows.map((row) => [row.project_id, Number(row.total ?? 0)]));
    },
  };
}

export type ProjectsRepository = ReturnType<typeof projectsRepository>;
