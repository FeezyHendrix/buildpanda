import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CreateButton } from "@/components/molecules/create-button";
import { ConfirmDialog } from "@/components/atoms/confirm-dialog";
import { SearchInput } from "@/components/atoms/search-input";
import { NumberedPagination } from "@/components/molecules/numbered-pagination";
import { useSetPageTitle } from "@/contexts/page-title-context";
import { useContracts, useDeleteContract, type Contract } from "@/hooks/use-contracts";
import { useProjectFinances } from "@/hooks/use-finances";
import { useStages } from "@/hooks/use-stages";
import { useProjectContext } from "@/layouts/project-layout";
import { useStageScope } from "@/contexts/stage-scope-context";
import { matchesStage } from "@/lib/stage-filter";
import { getApiErrorMessage } from "@/lib/api-error";
import { CONTRACTS_PHASES_TABS } from "@/lib/finance-routes";
import { canResourceAction, type Stage } from "@/lib/project-types";
import { toast } from "@/lib/toast";
import { ContractDrawer, isContractView, type ContractView } from "./contracts-phases/contract-drawer";
import {
  contractOfStage,
  MAIN_CONTRACT_KEY,
  mainContractOf,
  matchesContractSearch,
  phasesOfContract,
  resolveMainContract,
} from "./contracts-phases/contract-model";
import { ContractsTable } from "./contracts-phases/contracts-table";
import { popEntry, pushEntry, topContractId, topPhaseId, type DrawerEntry } from "./contracts-phases/drawer-stack";
import { PhaseDrawer } from "./contracts-phases/phase-drawer";
import { PhasesTable } from "./contracts-phases/phases-table";
import { SectionTabs } from "@/components/molecules/section-tabs";
import { UpsertContractDialog } from "./contracts-phases/upsert-contract-dialog";
import { useFinanceTab } from "./finance-tabs";
import { ScheduleOfValuesDrawer } from "./schedule-of-values-drawer";
import { StageValueDrawer } from "./stage-value-drawer";

const PAGE_SIZE = 10;

/**
 * Contracts & phases: the agreements that price this build and the phases
 * they price. `?drawer=main&view=final-account` opens the main contract on
 * its Final account section (where the old page used to be).
 */
export default function ProjectContractsPhasesPage() {
  useSetPageTitle("Contract & Phases", "The agreements that price this build and the phases they price.");
  const { project, access } = useProjectContext();
  const { selectedStageId } = useStageScope();
  const canManage = canResourceAction(access, "finances", "manage");
  const canManageStages = canResourceAction(access, "stages", "manage");
  const currency = project.currency;
  const { tab, setTab, visible } = useFinanceTab(CONTRACTS_PHASES_TABS);
  const [searchParams, setSearchParams] = useSearchParams();

  const { data: contracts = [], isPending: contractsPending } = useContracts(project.id);
  const { data: stages = [], isPending: stagesPending } = useStages(project.id);
  const { data: finances } = useProjectFinances(project.id);
  const deleteContract = useDeleteContract();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [stack, setStack] = useState<DrawerEntry[]>([]);
  const [view, setView] = useState<ContractView>("details");
  const [upsert, setUpsert] = useState<{ open: boolean; initial: Contract | null }>({ open: false, initial: null });
  const [deleteTarget, setDeleteTarget] = useState<Contract | null>(null);
  const [valueTarget, setValueTarget] = useState<Stage | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<Stage | null>(null);

  const mainContract = useMemo(() => resolveMainContract(contracts, finances, stages), [contracts, finances, stages]);
  const mainId = mainContractOf(contracts)?.id;
  // The placeholder main contract is listed until the API knows about one.
  const listed = useMemo(
    () => (mainContractOf(contracts) ? contracts : [mainContract, ...contracts]),
    [contracts, mainContract],
  );
  const query = search.trim().toLowerCase();
  const selectedStage = stages.find((stage) => stage.id === selectedStageId);
  const visibleContracts = useMemo(() => listed.filter((c) => matchesContractSearch(c, query) && (
    !selectedStageId || c.id === (selectedStage?.contractId ?? mainContract.id)
  )), [listed, query, selectedStageId, selectedStage?.contractId, mainContract.id]);
  const visibleStages = useMemo(
    () => stages.filter((stage) => matchesStage(stage.id, selectedStageId) && stage.name.toLowerCase().includes(query)),
    [stages, query, selectedStageId],
  );
  const listLength = tab === "contracts" ? visibleContracts.length : visibleStages.length;
  const pageCount = Math.max(1, Math.ceil(listLength / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagedContracts = useMemo(
    () => visibleContracts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [visibleContracts, currentPage],
  );
  const pagedStages = useMemo(
    () => visibleStages.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [visibleStages, currentPage],
  );

  // Deep link: ?drawer=<contractId|main>&view=<section>, consumed once.
  useEffect(() => {
    const drawer = searchParams.get("drawer");
    if (!drawer) return;
    const wanted = searchParams.get("view");
    setView(isContractView(wanted) ? wanted : "details");
    setStack([{ kind: "contract", contractId: drawer === MAIN_CONTRACT_KEY ? MAIN_CONTRACT_KEY : drawer }]);
    searchParams.delete("drawer");
    searchParams.delete("view");
    setSearchParams(searchParams, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openContract = useCallback((contract: Contract) => {
    setView("details");
    setStack([{ kind: "contract", contractId: contract.id }]);
  }, []);
  const pushPhase = useCallback((stage: Stage) => setStack((current) => pushEntry(current, { kind: "phase", stageId: stage.id })), []);
  const pop = useCallback(() => setStack((current) => popEntry(current)), []);

  const contractId = topContractId(stack);
  const openedContract =
    contractId === MAIN_CONTRACT_KEY || contractId === mainId
      ? mainContract
      : (listed.find((contract) => contract.id === contractId) ?? null);
  const phaseId = topPhaseId(stack);
  const openedPhase = phaseId ? (stages.find((stage) => stage.id === phaseId) ?? null) : null;
  const contractPhases = useMemo(
    () => (openedContract ? phasesOfContract(openedContract, stages, mainId) : []),
    [openedContract, stages, mainId],
  );

  function handleDelete(): void {
    if (!deleteTarget) return;
    deleteContract.mutate(
      { projectId: project.id, contractId: deleteTarget.id },
      {
        onSuccess: () => {
          toast("Contract deleted", "success");
          setDeleteTarget(null);
          setStack([]);
        },
        onError: (error) => toast(getApiErrorMessage(error, "Could not delete the contract"), "error"),
      },
    );
  }

  return (
    <div className="w-full px-4 pb-8 pt-[40px] sm:px-10 lg:px-[40px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTabs items={visible} value={tab} onChange={(next) => { setTab(next); setPage(1); }} ariaLabel="Contract sections" />
        {tab === "contracts" && canManage ? (
          <CreateButton
            onClick={() => setUpsert({ open: true, initial: null })}
            className="h-[36px] gap-[8px] px-[16px] text-[14px] font-semibold"
          >
            Add Contract
          </CreateButton>
        ) : null}
      </div>

      <div className="mt-[32px] w-full border border-[#EEEEEE] bg-white sm:max-w-[396px]">
        <SearchInput
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder={tab === "contracts" ? "Search Contracts" : "Search Phases"}
          aria-label={tab === "contracts" ? "Search contracts" : "Search phases"}
          className="h-[34px] rounded-none pl-[44px] text-caption-l placeholder:text-[#A3A3A3] lg:text-caption-l"
        />
      </div>

      <div className="mt-[16px]">
        {tab === "contracts" ? (
          <ContractsTable
            currency={currency}
            contracts={pagedContracts}
            isLoading={contractsPending}
            isFiltered={query.length > 0}
            canManage={canManage}
            onView={openContract}
            onEdit={(contract) => setUpsert({ open: true, initial: contract })}
            onDelete={setDeleteTarget}
            onAdd={() => setUpsert({ open: true, initial: null })}
          />
        ) : (
          <PhasesTable
            projectId={project.id}
            currency={currency}
            stages={pagedStages}
            contracts={contracts}
            mainContract={mainContract}
            isLoading={stagesPending}
            isFiltered={query.length > 0}
            canManage={canManageStages}
            onView={(stage) => setStack([{ kind: "phase", stageId: stage.id }])}
            onEditValue={setValueTarget}
            onOpenSchedule={setScheduleTarget}
          />
        )}
        {listLength > 0 ? (
          <NumberedPagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            total={listLength}
            noun={tab === "contracts" ? "Contracts" : "Phases"}
            onPageChange={setPage}
          />
        ) : null}
      </div>

      {openedContract ? (
        <ContractDrawer
          open
          onOpenChange={(next) => {
            if (!next) setStack([]);
          }}
          projectId={project.id}
          contract={openedContract}
          phases={contractPhases}
          currency={currency}
          canManage={canManage}
          view={view}
          onViewChange={setView}
          onEdit={(contract) => setUpsert({ open: true, initial: contract })}
          onOpenPhase={pushPhase}
        />
      ) : null}

      {openedPhase ? (
        <PhaseDrawer
          open
          onOpenChange={(next) => {
            if (!next) pop();
          }}
          projectId={project.id}
          stage={openedPhase}
          contract={contractOfStage(openedPhase, contracts, mainContract)}
          currency={currency}
          canManage={canManageStages}
          stacked={stack.length > 1}
          onEditValue={setValueTarget}
          onOpenSchedule={setScheduleTarget}
        />
      ) : null}

      <UpsertContractDialog
        open={upsert.open}
        onOpenChange={(next) => setUpsert((current) => ({ ...current, open: next }))}
        projectId={project.id}
        currency={currency}
        initial={upsert.initial}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Delete ${deleteTarget.title}?` : "Delete contract?"}
        description="Its phases keep their values but no longer point at this contract."
        confirmLabel="Delete contract"
        variant="danger"
        loading={deleteContract.isPending}
        onConfirm={handleDelete}
      />

      <StageValueDrawer
        open={valueTarget !== null}
        onOpenChange={(next) => {
          if (!next) setValueTarget(null);
        }}
        projectId={project.id}
        stage={valueTarget}
        currency={currency}
      />

      <ScheduleOfValuesDrawer
        open={scheduleTarget !== null}
        onOpenChange={(next) => {
          if (!next) setScheduleTarget(null);
        }}
        projectId={project.id}
        stage={scheduleTarget}
        currency={currency}
        canManage={canManageStages}
      />
    </div>
  );
}
