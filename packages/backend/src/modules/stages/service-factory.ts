import type { Knex } from "knex";
import { canRequestProjectPermission } from "../../lib/authorization.ts";
import type { AuthorizationRequest } from "../../lib/authorization-request.ts";
import type { ProjectRow } from "../projects/types.ts";
import type { Stage } from "./types.ts";
import { expenseReaderId } from "../transactions/access.ts";
import { EMPTY_ROLLUP } from "./stage-mapper.ts";
import { buildingPhasesRepository } from "../building-phases/repository.ts";
import { buildingPhasesService } from "../building-phases/service.ts";
import { activitiesRepository } from "../activities/repository.ts";
import { buildingsRepository } from "../buildings/repository.ts";
import { contractsRepository } from "../contracts/repository.ts";
import { contractsService } from "../contracts/service.ts";
import { dailyLogsRepository } from "../daily-logs/repository.ts";
import { documentsRepository } from "../documents/repository.ts";
import { claimChain } from "../finances/claim-chain.ts";
import { financesRepository } from "../finances/repository.ts";
import { purchaseOrdersRepository } from "../purchase-orders/repository.ts";
import { transactionsRepository } from "../transactions/repository.ts";
import { phaseRollup } from "./phase-rollup.ts";
import { stagesRepository } from "./repository.ts";
import { stagesService } from "./service.ts";

export function stageServiceFactory(db: Knex) {
  const buildings = buildingsRepository(db);
  const finances = financesRepository(db);
  const stages = stagesRepository(db);
  const contracts = contractsService(contractsRepository(db), {
    finances,
    stages,
    documents: documentsRepository(db),
  });
  const serviceFor = (request: AuthorizationRequest, project: ProjectRow) => stagesService(
    stages,
    (projectId) => buildings.soleRealBuildingId(projectId),
    async (projectId) => {
      const summary = await finances.findSummary(projectId);
      return summary ? Number(summary.contract_sum) : 0;
    },
    async (projectId, stage) => {
      await claimChain(finances).markStageMilestonesClaimable(projectId, stage, null);
    },
    {
      rollup: canRequestProjectPermission(request, project, "finances", "viewCosts") ? phaseRollup({
        dailyLogs: canRequestProjectPermission(request, project, "dailyLog", "view") ? dailyLogsRepository(db) : { hoursByPhase: async () => [] },
        purchaseOrders: purchaseOrdersRepository(db),
        transactions: transactionsRepository(db, expenseReaderId(request, project)),
        mainContractId: (projectId) => contracts.mainContractId(projectId),
      }) : { forProject: async () => EMPTY_ROLLUP },
      contractBelongsToProject: (projectId, contractId) => contracts.belongsToProject(projectId, contractId),
    },
    (stageId) => activitiesRepository(db).countByPhase(stageId),
    buildingPhasesService(buildingPhasesRepository(db), { buildingBelongs: async (projectId, buildingId) => (await buildingsRepository(db).findById(buildingId))?.project_id === projectId }),
  );
  return serviceFor;
}

export function stageReadData(request: AuthorizationRequest, project: ProjectRow, value: Stage | Stage[]): unknown {
  if (Array.isArray(value)) return value.map((stage) => stageReadData(request, project, stage));
  if (canRequestProjectPermission(request, project, "finances", "viewCosts")) return value;
  const { expectedCost, estimatedLaborHours, laborBudget, materialBudget, usedLaborHours, usedMaterialCost, totalCost, ...publicStage } = value;
  return publicStage;
}
