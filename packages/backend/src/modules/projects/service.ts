import { billedVatPct } from "../../lib/company-vat.ts";
import { canProjectPermission, type EnrichedAccessContext } from "../../lib/authorization.ts";
import { mapAllows } from "../../lib/permissions.ts";
import { config } from "../../config/index.ts";
import type { CurrencyCode } from "../../lib/currencies.ts";
import { toIso } from "../../lib/dates.ts";
import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import {
  assertCanAccessProject,
  assertCanDeleteProject,
  assertCanModifyProject,
  type AccessContext,
} from "../../lib/authorization.ts";
import { toCalendar } from "../../lib/working-days.ts";
import type { ProjectsRepository, ProjectUpdatePatch } from "./repository.ts";
import { buildCreate } from "./create.ts";
import type {
  CreateProjectInput,
  Project,
  ProjectPhase,
  ProjectPhaseRow,
  ProjectProfile,
  ProjectRow,
  ProjectSettings,
  UpdateProjectBudgetInput,
  UpdateProjectProfileInput,
  ProjectListQuery,
} from "./types.ts";

function toProfile(row: ProjectRow): ProjectProfile {
  const calendar = toCalendar(row.working_days, row.holidays);
  return {
    name: row.name,
    address: row.address,
    startDate: row.start_date,
    completionDate: row.completion_date,
    revisedCompletionDate: row.revised_completion_date,
    clientName: row.client_name,
    contractorEntity: row.contractor_entity,
    projectType: row.project_type,
    workingDays: [...calendar.workingDays],
    holidays: [...calendar.holidays],
    aiUpdateCadence: row.ai_update_cadence,
  };
}

const isoDay = (v: Date | string | null) => (v ? new Date(v).toISOString().slice(0, 10) : null);

function toPhase(row: ProjectPhaseRow): ProjectPhase {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    dateRange: row.date_range ?? "",
    startDate: isoDay(row.start_date),
    endDate: isoDay(row.end_date),
  };
}

function toProject(row: ProjectRow, phases: ProjectPhaseRow[], spendToDate = 0): Project {
  return {
    id: row.id,
    ownerId: row.owner_id,
    startDate: isoDay(row.start_date), endDate: isoDay(row.completion_date),
    name: row.name,
    address: row.address,
    status: row.status,
    healthScore: row.health_score,
    risk: row.risk,
    progressPercent: row.progress_percent,
    budgetTotal: Number(row.budget_total),
    budgetUsed: spendToDate,
    budgetMin: row.budget_min === null ? null : Number(row.budget_min),
    budgetMax: row.budget_max === null ? null : Number(row.budget_max),
    currency: row.currency,
    pendingApprovals: row.pending_approvals,
    nextInspection: {
      type: row.next_inspection_type ?? "",
      date: row.next_inspection_date ?? "",
    },
    folderTone: row.folder_tone,
    updatedAt: toIso(row.updated_at),
    createdAt: toIso(row.created_at),
    timeline: phases.map(toPhase),
  };
}

export function projectsService(repository: ProjectsRepository) {
  return {
    async listForUser(
      ownerId: string,
      orgRoles: ReadonlyMap<string, string>,
      query: ProjectListQuery = {},
      access?: EnrichedAccessContext,
      memberOrgIds: readonly string[] = [],
    ): Promise<{ items: Project[]; total: number; page: number; pageSize: number }> {
      const page = Math.max(1, query.page ?? 1);
      const pageSize = query.page === undefined ? 1000 : Math.min(100, Math.max(1, query.pageSize ?? 12));
      const { rows, total } = await repository.listForUser(ownerId, orgRoles, query, config.timezone, page, pageSize, access ? [...orgRoles.keys()].filter((orgId) => mapAllows(access.orgPermissions.get(orgId) ?? new Map(), "project", "view")) : undefined, access ? [...(access.projectRoles?.keys() ?? [])].filter((id) => canProjectPermission({ id, ownerId: null, organizationId: null }, access, "project", "view")) : undefined, memberOrgIds,
        // Projects a company member was added to, unless their adjusted access there leaves no view.
        access ? [...access.projectMemberships].filter(([, grants]) => !grants || (grants.project ?? []).includes("view")).map(([id]) => id) : []);
      const ids = rows.map((r) => r.id);
      const [phases, spend] = await Promise.all([
        ids.length ? repository.findPhasesByProjects(ids) : [],
        repository.spendByProjects(ids),
      ]);
      const grouped = new Map<string, ProjectPhaseRow[]>();
      for (const phase of phases) {
        const list = grouped.get(phase.project_id) ?? [];
        list.push(phase);
        grouped.set(phase.project_id, list);
      }
      return { items: rows.map((row) => toProject(row, grouped.get(row.id) ?? [], spend.get(row.id) ?? 0)), total, page, pageSize };
    },

    async getById(id: string): Promise<Project> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      const [phases, spend] = await Promise.all([
        repository.findPhasesByProject(id),
        repository.spendByProjects([id]),
      ]);
      return toProject(row, phases, spend.get(id) ?? 0);
    },

    async getByIdForUser(id: string, ctx: AccessContext): Promise<Project> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      assertCanAccessProject(
        { id: row.id, ownerId: row.owner_id, organizationId: row.organization_id },
        ctx,
      );
      const [phases, spend] = await Promise.all([
        repository.findPhasesByProject(id),
        repository.spendByProjects([id]),
      ]);
      return toProject(row, phases, spend.get(id) ?? 0);
    },

    async create(
      input: CreateProjectInput,
      ownerId: string | null,
      organizationId: string | null,
      actorId: string | null = ownerId,
    ): Promise<Project> {
      const { project, buildings, phases, buildingPhases, financesCurrency, taskSeed } = buildCreate(
        input,
        ownerId,
        organizationId, actorId,
      );
      const companyVat = await repository.companyVat(organizationId);
      await repository.create(
        project,
        buildings,
        phases,
        {
      project_id: project.id,
      vat_rate: billedVatPct(companyVat) / 100,
      currency: financesCurrency,
      total_budget: project.budget_total,
      amount_paid_to_date: 0,
      contract_sum: project.budget_total,
      variations_total: 0,
      certified_gross_to_date: 0,
    },
        taskSeed, buildingPhases,
      );
      return this.getById(project.id);
    },

    async updateBudgetForUser(
      id: string,
      input: UpdateProjectBudgetInput,
      ctx: AccessContext,
    ): Promise<Project> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      assertCanModifyProject(
        { ownerId: row.owner_id, organizationId: row.organization_id },
        ctx,
      );
      await repository.update(id, {
        budget_min: input.budgetMin,
        budget_max: input.budgetMax,
        budget_total: input.budgetMax,
        ...(input.currency ? { currency: input.currency } : {}),
      });
      return this.getById(id);
    },

    async updateSettings(id: string, settings: ProjectSettings): Promise<void> {
      await repository.update(id, { ai_update_cadence: settings.aiUpdateCadence });
    },

    async getProfile(id: string): Promise<ProjectProfile> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      return toProfile(row);
    },

    /**
     * The project record a PM actually manages against: contract dates, the
     * parties, and the working calendar every "days missed" and duration figure
     * on the app is counted on.
     */
    async updateProfile(id: string, input: UpdateProjectProfileInput): Promise<ProjectProfile> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      const start = input.startDate !== undefined ? input.startDate : row.start_date;
      const completion =
        input.completionDate !== undefined ? input.completionDate : row.completion_date;
      if (start && completion && start > completion) {
        throw new BadRequestError("Completion date must be on or after the start date");
      }

      const patch: ProjectUpdatePatch = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.address !== undefined) patch.address = input.address;
      if (input.startDate !== undefined) patch.start_date = input.startDate;
      if (input.completionDate !== undefined) patch.completion_date = input.completionDate;
      if (input.revisedCompletionDate !== undefined) {
        patch.revised_completion_date = input.revisedCompletionDate;
      }
      if (input.clientName !== undefined) patch.client_name = input.clientName;
      if (input.contractorEntity !== undefined) patch.contractor_entity = input.contractorEntity;
      if (input.projectType !== undefined) patch.project_type = input.projectType;
      if (input.workingDays !== undefined) {
        if (input.workingDays.length === 0) {
          throw new BadRequestError("A project needs at least one working day a week");
        }
        patch.working_days = JSON.stringify([...new Set(input.workingDays)].sort());
      }
      if (input.holidays !== undefined) patch.holidays = JSON.stringify(input.holidays);
      if (input.aiUpdateCadence !== undefined) patch.ai_update_cadence = input.aiUpdateCadence;

      if (Object.keys(patch).length > 0) await repository.update(id, patch);
      return this.getProfile(id);
    },

    async updateCurrencyForUser(
      id: string,
      currency: CurrencyCode,
      ctx: AccessContext,
    ): Promise<Project> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      assertCanModifyProject(
        { ownerId: row.owner_id, organizationId: row.organization_id },
        ctx,
      );
      await repository.updateCurrency(id, currency);
      return this.getById(id);
    },

    async deleteForUser(id: string, ctx: AccessContext): Promise<void> {
      const row = await repository.findById(id);
      if (!row) throw new NotFoundError("Project");
      assertCanDeleteProject(
        { id: row.id, ownerId: row.owner_id, organizationId: row.organization_id },
        ctx,
      );
      await repository.delete(id);
    },
  };
}

export type ProjectsService = ReturnType<typeof projectsService>;
