import { referencedFileIds } from "@buildpanda/rich-content";
import { filesService } from "../files/service.ts";
import { filesRepository } from "../files/repository.ts";
import type { FastifyPluginAsync } from "fastify";
import { estimateItemsService } from "./estimate-items-service.ts";
import { proposalsRepository } from "./repository.ts";
import { proposalTermsRepository } from "./terms-repository.ts";
import { publicViewService } from "./public-view.ts";
import { BadRequestError, NotFoundError } from "../../lib/errors.ts";
import { sendEmail } from "../../lib/mail.ts";
import { notificationsService } from "../notifications/service.ts";
import { notificationsRepository } from "../notifications/repository.ts";
import { proposalResponseEmail } from "../../lib/email-templates.ts";
import { config } from "../../config/index.ts";
import { publicTokenRateLimit } from "../../plugins/security.ts";
import { CLIENT_RESPONSES, type PublicRespondInput } from "./types.ts";

const tokenParams = {
  type: "object",
  properties: { token: { type: "string", minLength: 1 } },
  required: ["token"],
  additionalProperties: false,
} as const;

const respondBody = {
  type: "object",
  required: ["action"],
  additionalProperties: false,
  properties: {
    action: { type: "string", enum: CLIENT_RESPONSES },
    name: { type: "string", maxLength: 200 },
    message: { type: "string", maxLength: 4000 },
  },
} as const;

// The public link is proof of possession, not identity. It can read the offer
// and respond to it, nothing else, and every response is recorded with who
// typed it, when, from where, and against which document.
const publicProposalRoutes: FastifyPluginAsync = async (fastify) => {
  const repo = proposalsRepository(fastify.db);
  const terms = proposalTermsRepository(fastify.db);
  const estimates = estimateItemsService(fastify.db);
  const views = publicViewService(fastify.db, repo, terms);

  fastify.get<{ Params: { token: string } }>(
    "/proposals/public/:token",
    { schema: { params: tokenParams }, config: { rateLimit: publicTokenRateLimit } },
    async (request) => {
      const { view, estimateId, proposal } = await views.byToken(request.params.token);
      // every open is logged, so the workspace can show a count and a last-viewed time
      await repo.logEvent(proposal.id, "client_viewed", null, {
        estimateId,
        ip: request.ip,
        userAgent: request.headers["user-agent"] ?? null,
      });
      return { ...view, viewCount: view.viewCount + 1 };
    },
  );

  fastify.get<{ Params: { token: string; fileId: string } }>(
    "/proposals/public/:token/files/:fileId",
    { config: { rateLimit: publicTokenRateLimit } },
    async (request) => {
      const { view } = await views.byToken(request.params.token);
      // Only material already disclosed by this offer can be opened by its link.
      if (!referencedFileIds(view).includes(request.params.fileId)) throw new NotFoundError("File");
      const files = filesService(filesRepository(fastify.db));
      const file = await files.findRow(request.params.fileId);
      if (!file) throw new NotFoundError("File");
      return { url: await files.presignViewUrl(file) };
    },
  );

  fastify.post<{ Params: { token: string }; Body: PublicRespondInput }>(
    "/proposals/public/:token/respond",
    { schema: { params: tokenParams, body: respondBody }, config: { rateLimit: publicTokenRateLimit } },
    async (request, reply) => {
      const { view, estimateId, orgId, proposal, estimate } = await views.byToken(request.params.token);
      const published = new Set(referencedFileIds(view));
      if (referencedFileIds(request.body).some((id) => !published.has(id))) throw new NotFoundError("Attachment");

      if (estimate.status !== "Sent") {
        throw new BadRequestError("This proposal is no longer open for responses.");
      }

      const { action } = request.body;
      const name = request.body.name?.trim() ?? "";
      const message = request.body.message?.trim() || null;
      if (action === "accept" && !name) throw new BadRequestError("Type your name to accept the proposal.");
      if (action === "change_requested" && !message) {
        throw new BadRequestError("Tell the contractor what you would like changed.");
      }

      const at = new Date().toISOString();
      const responderName = name || proposal.clientName;
      const evidence = {
        action,
        name: responderName,
        message,
        ip: request.ip ?? null,
        userAgent: (request.headers["user-agent"] as string | undefined) ?? null,
        at,
      };
      const eventMeta = {
        estimateId,
        name: responderName,
        message,
        ip: evidence.ip,
        pdfHash: estimate.acceptedPdfHash,
      };

      // The client's answer and the status it moves the estimate to are one
      // record, taken under the estimate's row lock. The Sent check is repeated
      // inside it: the link was read before the lock, and a contractor may have
      // superseded the revision in between.
      await estimates.withEstimateLock(estimateId, async (ctx) => {
        if (ctx.estimate.status !== "Sent") {
          throw new BadRequestError("This proposal is no longer open for responses.");
        }
        await proposalTermsRepository(ctx.trx).recordResponse(estimateId, evidence);
        if (action === "accept") {
          await ctx.estimates.updateEstimateMeta(estimateId, { status: "Accepted", acceptedAt: at, acceptedByName: responderName });
          await ctx.proposals.updateProposal(proposal.id, orgId, { status: "Accepted" });
          await ctx.proposals.logEvent(proposal.id, "client_accepted", null, eventMeta);
        } else if (action === "decline") {
          await ctx.estimates.updateEstimateMeta(estimateId, { status: "Declined" });
          await ctx.proposals.updateProposal(proposal.id, orgId, { status: "Lost" });
          await ctx.proposals.logEvent(proposal.id, "client_declined", null, eventMeta);
        } else {
          // the estimate stays Sent; the contractor decides whether to redraft
          await ctx.proposals.updateProposal(proposal.id, orgId, { status: "UnderReview" });
          await ctx.proposals.logEvent(proposal.id, "client_change_requested", null, eventMeta);
        }
      });

      // The person who sent the proposal hears at once, in the app and by email.
      // The company inbox below is optional and empty for most new companies.
      const sender = await fastify.db("proposals").where({ id: proposal.id }).first<{ created_by: string | null } | undefined>("created_by");
      const recipients = sender?.created_by
        ? [sender.created_by]
        : await fastify.db("member").where({ organizationId: orgId }).whereIn("role", ["owner", "admin"]).pluck("userId");
      const verb = action === "accept" ? "accepted" : action === "decline" ? "declined" : "asked for changes to";
      const notifications = notificationsService(notificationsRepository(fastify.db), fastify.queue);
      for (const userId of recipients) {
        await notifications.notify(userId, "proposal_responded", {
          title: `${responderName} ${verb} ${proposal.numberLabel}`,
          body: message ? `${proposal.title}: "${message}"` : proposal.title,
          ctaUrl: `/precon/estimates/${proposal.id}/proposal`,
          entityId: proposal.id,
        }).catch((err) => fastify.log.error({ err }, "Failed to notify about the proposal response"));
      }

      const org = await fastify.db("organization").where({ id: orgId }).select("contact_email", "name").first();
      const notifyEmail = (org?.contact_email as string | undefined) ?? null;
      if (notifyEmail) {
        const tpl = proposalResponseEmail({
          action,
          clientName: responderName,
          proposalTitle: proposal.title,
          proposalNumber: proposal.numberLabel,
          shareUrl: `${config.mail.appUrl}/precon/estimates/${proposal.id}/proposal`,
        });
        void sendEmail({ to: notifyEmail, ...tpl }).catch((err) =>
          fastify.log.error({ err }, "Failed to send proposal response email"),
        );
      }

      return reply.status(200).send({ ok: true, action, acceptedAt: action === "accept" ? at : null });
    },
  );
};

export default publicProposalRoutes;
