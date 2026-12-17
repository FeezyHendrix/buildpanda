import { csv } from "../../lib/csv.ts";
import { invoiceAccessHook, canReadInvoiceCosts } from "./access.ts";
import { invoiceSummary } from "./summary.ts";
import { registerResult, registerQuery, type RegisterQuery } from "../../lib/register.ts";
import { requireFileAttachments } from "../files/access.ts";
import { filesRepository } from "../files/repository.ts";
import { fileAccessRepository } from "../files/access-repository.ts";
import type { FastifyPluginAsync } from "fastify";
import type { StageListQuery } from "../../lib/stage-filter-types.ts";
import { assertProjectPermission } from "../../lib/authorization.ts";
import { idParams as projectIdParams } from "../../lib/schemas.ts";
import { buildMaterialsServices } from "../materials-equipment/wiring.ts";
import { contractsRepository } from "../contracts/repository.ts";
import { toContractTerms } from "../finances/contract-terms.ts";
import { financesRepository } from "../finances/repository.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { notificationsService } from "../notifications/service.ts";
import invoiceCertificateRoutes from "./certificate-routes.ts";
import { createInvoiceBody, editInvoiceBody, sendInvoiceBody } from "./invoice-schemas.ts";
import { invoiceCertificateRepository } from "./certificate-repository.ts";
import { invoiceCertificateService } from "./certificate.ts";
import { invoiceNotifier } from "./invoice-notifier.ts";
import { INVOICE_EMAIL_QUEUE, type InvoiceEmailJobData } from "./invoice-send-job.ts";
import { invoiceMaterialSyncer } from "./invoice-material-sync.ts";
import { renderInvoicePdf } from "./invoice-pdf.ts";
import { invoicesRepository } from "./repository.ts";
import { invoicesScanService } from "./scan-service.ts";
import { invoicesService } from "./service.ts";
import {
  type CreateInvoiceInput,
  type EditInvoiceInput,
  type SendInvoiceInput,
} from "./types.ts";

const invoiceParams = {
  type: "object",
  required: ["id", "invoiceId"],
  additionalProperties: false,
  properties: {
    id: { type: "string", minLength: 1 },
    invoiceId: { type: "string", minLength: 1 },
  },
} as const;

const allocationsBody = {
  type: "object",
  required: ["allocations"],
  additionalProperties: false,
  properties: {
    allocations: {
      type: "array",
      items: {
        type: "object",
        required: ["budgetCategoryId", "amount"],
        additionalProperties: false,
        properties: {
          budgetCategoryId: { type: "string", minLength: 1 },
          amount: { type: "number", minimum: 0 },
        },
      },
    },
  },
} as const;

const scanInvoiceBody = {
  type: "object",
  required: ["fileId"],
  additionalProperties: false,
  properties: {
    fileId: { type: "string", minLength: 1, maxLength: 100 },
  },
} as const;

const invoiceRoutes: FastifyPluginAsync = async (fastify) => {
  invoiceAccessHook(fastify);
  const repository = invoicesRepository(fastify.db);
  const contracts = contractsRepository(fastify.db);
  // A receivable certificate bills against the main contract unless it names
  // another one, so the contract waterfall can actually see it.
  const service = invoicesService(repository, {
    mainContractId: async (projectId) => (await contracts.findMain(projectId))?.id ?? null,
  });
  const finances = financesRepository(fastify.db);
  const notifier = invoiceNotifier(
    notificationsService(notificationsRepository(fastify.db), fastify.queue),
    fastify.db,
  );
  const certificates = invoiceCertificateService({
    invoices: repository,
    certificates: invoiceCertificateRepository(fastify.db),
    terms: async (projectId) => {
      const row = await finances.findSummary(projectId);
      return row ? toContractTerms(row) : null;
    },
    adjustedContract: async (projectId) => {
      const row = await finances.findSummary(projectId);
      return row ? Number(row.contract_sum) + Number(row.variations_total) : 0;
    },
    onEvent: (projectId, invoice, type, actor, reason) =>
      notifier.statusChanged(projectId, invoice, type, actor, reason),
  });
  await fastify.register(invoiceCertificateRoutes);
  const scanService = invoicesScanService(fastify.db);
  const procurement = buildMaterialsServices(fastify);
  const materialSyncer = invoiceMaterialSyncer({
    db: fastify.db,
    materialsEquipment: procurement.service,
    deliveries: procurement.deliveries,
  });

  fastify.get<{ Params: { id: string }; Querystring: RegisterQuery & StageListQuery }>(
    "/projects/:id/invoices",
    { schema: { params: projectIdParams, querystring: { ...registerQuery, properties: { ...registerQuery.properties, stageId: { type: "string", minLength: 1, maxLength: 200 } } } } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      const { stageId, ...query } = request.query;
      const invoices = (await service.listByProject(project.id, stageId)).filter((invoice) => invoice.direction === "receivable" || canReadInvoiceCosts(request, project));
      return registerResult(invoices, query, (invoice) => `${invoice.number ?? ""} ${invoice.vendorName} ${invoice.trade}`, (invoice) => invoice.issueDate, (invoice) => invoice.status);
    },
  );

  fastify.get<{ Params: { id: string }; Querystring: RegisterQuery }>("/projects/:id/invoices/export.csv", { schema: { params: projectIdParams, querystring: registerQuery } }, async (request, reply) => {
    const project = await request.requireProjectPermission(request.params.id, "finances", "view");
    await request.requireProjectPermission(project.id, "finances", "manage");
    const readable = (await service.listByProject(project.id)).filter((invoice) => invoice.direction === "receivable" || canReadInvoiceCosts(request, project));
    const rows = registerResult(readable, { ...request.query, page: undefined }, (row) => `${row.number ?? ""} ${row.vendorName} ${row.trade}`, (row) => row.issueDate, (row) => row.status);
    if (!Array.isArray(rows)) throw new Error("Export cannot be paged");
    return reply.type("text/csv").header("Content-Disposition", 'attachment; filename="invoices.csv"').send(csv([["Invoice", "Vendor", "Status", "Issued", "Amount", "Paid", "Balance"], ...rows.map((row) => [row.number, row.vendorName, row.status, row.issueDate, row.totalInvoiced, row.amountPaid, row.balanceDue])]));
  });

  fastify.get<{ Params: { id: string } }>("/projects/:id/invoices/summary", { schema: { params: projectIdParams } }, async (request) => {
    const project = await request.requireProjectPermission(request.params.id, "finances", "view");
    return invoiceSummary((await service.listByProject(project.id)).filter((invoice) => invoice.direction === "receivable" || canReadInvoiceCosts(request, project)));
  });

  fastify.get<{ Params: { id: string; invoiceId: string } }>("/projects/:id/invoices/:invoiceId", { schema: { params: invoiceParams } }, async (request) => {
    const project = await request.requireProjectPermission(request.params.id, "finances", "view");
    return service.get(project.id, request.params.invoiceId);
  });

  fastify.post<{ Params: { id: string }; Body: CreateInvoiceInput }>(
    "/projects/:id/invoices",
    { schema: { params: projectIdParams, body: createInvoiceBody } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: request.user!.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      const user = request.requireAuth();
      const status = request.body.status;
      if (status === "Approved") {
        assertProjectPermission(
          { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
          { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
          "finances", "approve",
        );
      }
      await requireFileAttachments(request, project.id, [request.body.sourceFileId], filesRepository(fastify.db), fileAccessRepository(fastify.db));
      const invoice = await service.create(project.id, request.body);
      if (invoice.invoiceType === "material") {
        try {
          const syncResult = await materialSyncer.sync(project.id, invoice, user.id);
          if (syncResult.warnings.length > 0) {
            request.log.warn(
              { invoiceId: invoice.id, syncResult },
              "Invoice → materials sync completed with warnings",
            );
          }
        } catch (err) {
          request.log.error(
            { err, invoiceId: invoice.id },
            "Invoice → materials sync failed; invoice was still saved",
          );
        }
      }
      return reply.status(201).send(invoice);
    },
  );

  fastify.post<{ Params: { id: string }; Body: { fileId: string } }>(
    "/projects/:id/invoices/scan",
    { schema: { params: projectIdParams, body: scanInvoiceBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      return scanService.scanUploadedFile(project.id, request.body.fileId);
    },
  );

  fastify.put<{ Params: { id: string; invoiceId: string }; Body: EditInvoiceInput }>(
    "/projects/:id/invoices/:invoiceId",
    { schema: { params: invoiceParams, body: editInvoiceBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: request.user!.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      const user = request.requireAuth();
      const status = request.body.status;
      if (status === "Approved") {
        assertProjectPermission(
          { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
          { userId: user.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
          "finances", "approve",
        );
      }
      const before = await repository.findById(request.params.invoiceId);
      const invoice = await service.edit(project.id, request.params.invoiceId, request.body);
      const row = await repository.findById(invoice.id);
      if (row && before && status !== undefined && row.status !== before.status) {
        await certificates.logStatusChange(
          row,
          status === "Approved" ? "approved" : "sent",
          { id: user.id, name: user.name },
          before.status,
          row.status,
        );
      }
      return invoice;
    },
  );

  fastify.delete<{ Params: { id: string; invoiceId: string } }>(
    "/projects/:id/invoices/:invoiceId",
    { schema: { params: invoiceParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: request.user!.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      // A certificate with money recorded against it is voided, never deleted.
      await certificates.assertRemovable(project.id, request.params.invoiceId);
      await service.remove(project.id, request.params.invoiceId);
      return reply.status(204).send();
    },
  );

  fastify.get<{ Params: { id: string; invoiceId: string } }>(
    "/projects/:id/invoices/:invoiceId/pdf",
    { schema: { params: invoiceParams } },
    async (request, reply) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      const invoice = await service.get(project.id, request.params.invoiceId);
      const org = await repository.organizationForProject(project.id);
      const pdf = await renderInvoicePdf(invoice, org ?? null);
      reply.header("Content-Type", "application/pdf");
      reply.header("Content-Disposition", `inline; filename="invoice-${encodeURIComponent(invoice.number ?? invoice.id)}.pdf"`);
      return reply.send(pdf);
    },
  );

  fastify.post<{
    Params: { id: string; invoiceId: string };
    Body: SendInvoiceInput;
  }>(
    "/projects/:id/invoices/:invoiceId/send",
    { schema: { params: invoiceParams, body: sendInvoiceBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "manage");
      assertProjectPermission(
        { id: project.id, ownerId: project.owner_id, organizationId: project.organization_id },
        { userId: request.user!.id, orgRoles: request.orgRoles, projectMemberships: request.projectMemberships, projectRoles: request.projectRoles, projectGrants: request.projectGrants, projectSectionPermissions: request.projectSectionPermissions, orgPermissions: request.orgPermissions },
        "finances",
        "view",
      );
      const before = await repository.findById(request.params.invoiceId);
      const invoice = await service.markSent(project.id, request.params.invoiceId, request.body);
      const sentRow = await repository.findById(invoice.id);
      if (sentRow && before) {
        const user = request.requireAuth();
        await certificates.logStatusChange(
          sentRow,
          "sent",
          { id: user.id, name: user.name },
          before.status,
          sentRow.status,
        );
      }
      await fastify.queue.enqueue<InvoiceEmailJobData>(INVOICE_EMAIL_QUEUE, "send", {
        invoiceId: invoice.id,
        recipientEmail: invoice.recipientEmail ?? request.body.recipientEmail,
        cc: invoice.ccEmails,
        bcc: invoice.bccEmails,
        coverNote: invoice.coverNote,
        headerText: invoice.headerText,
        footerText: invoice.footerText,
      });
      return invoice;
    },
  );

  fastify.get<{ Params: { id: string; invoiceId: string } }>(
    "/projects/:id/invoices/:invoiceId/allocations",
    { schema: { params: invoiceParams } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "view");
      return service.getAllocations(project.id, request.params.invoiceId);
    },
  );

  fastify.put<{
    Params: { id: string; invoiceId: string };
    Body: { allocations: { budgetCategoryId: string; amount: number }[] };
  }>(
    "/projects/:id/invoices/:invoiceId/allocations",
    { schema: { params: invoiceParams, body: allocationsBody } },
    async (request) => {
      const project = await request.requireProjectPermission(request.params.id, "finances", "approve");
      return service.setAllocations(
        project.id,
        request.params.invoiceId,
        request.body.allocations,
      );
    },
  );
};

export default invoiceRoutes;
