import { bindErrorQueue } from "../modules/error-reports/runtime.ts";
import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { QueueManager } from "../lib/queue/index.ts";
import { config } from "../config/index.ts";
import { registerPandaAiWorker } from "../modules/panda-ai/job.ts";
import { registerPandaAiPeriodicScheduler } from "../modules/panda-ai/periodic-scheduler.ts";
import { registerNotificationEmailWorker } from "../modules/notifications/email-job.ts";
import { registerNotificationPushWorker } from "../modules/notifications/push-job.ts";
import { registerChatEmailWorker } from "../modules/messaging/chat-email-job.ts";
import { registerInvoiceOverdueWorker } from "../modules/invoices/overdue-job.ts";
import { registerInvoiceEmailWorker } from "../modules/invoices/invoice-send-job.ts";
import { registerPermitExpiryWorker } from "../modules/permits/expiry-job.ts";
import { registerComplianceExpiryWorker } from "../modules/compliance-docs/expiry-job.ts";
import { registerKeyDateReminderWorker } from "../modules/key-dates/reminder-job.ts";
import { registerLifecycleEmailWorker } from "../modules/lifecycle/index.ts";
import { registerDecisionChasingWorker } from "../modules/lifecycle/decision-chasing-job.ts";
import { registerProposalExpiryWorker } from "../modules/proposals/expiry-job.ts";
import { registerRfiReminderWorker } from "../modules/rfis/reminder-job.ts";
import { registerOrphanFileWorker } from "../modules/files/orphan-sweep.ts";
import { registerBimProcessingWorker } from "../modules/bim/job.ts";
import { registerBoqImportWorker } from "../modules/materials-equipment/boq-job.ts";
import { registerProgrammeImportWorker } from "../modules/panda-ai/programme/job.ts";
import { registerDwgTakeoffWorker } from "../modules/panda-ai/dwg-takeoff/job.ts";
import { registerPdfTakeoffWorker } from "../modules/panda-ai/pdf-takeoff/job.ts";
import { registerProjectFileImportWorker } from "../modules/panda-ai/project-file-job.ts";
import { registerProgressRecomputeWorker } from "../modules/activities/progress-job.ts";
import { registerWeatherImpactWorker } from "../modules/weather/impact-job.ts";
import { registerWeeklyUpdateDraftWorker } from "../modules/updates/weekly-draft-job.ts";
import { registerDailyLogReportScheduleWorker } from "../modules/daily-log-report-schedules/job.ts";
import { registerActivityProgressWorker } from "../modules/activity-progress/job.ts";
import { registerPossibleDelaysWorker } from "../modules/possible-delays/job.ts";
import { registerDailyDigestWorker } from "../modules/updates/daily-digest-job.ts";
import { registerMessagingWorker } from "../modules/messaging-agent/jobs.ts";

declare module "fastify" {
  interface FastifyInstance {
    queue: QueueManager;
  }
}

const queuePlugin: FastifyPluginAsync = async (fastify) => {
  const manager = new QueueManager(config.redis.url || null, fastify.log);

  const inlineModeRequiresLocalWorkers = manager.mode === "inline";
  const runWorkers = inlineModeRequiresLocalWorkers || config.worker.runWorkers;

  await bindErrorQueue(manager, runWorkers);
  if (runWorkers) {
    registerPandaAiWorker(fastify.db, manager);
    registerProposalExpiryWorker(fastify.db, manager);
    registerRfiReminderWorker(fastify.db, manager);
    registerBimProcessingWorker(fastify.db, manager);
    registerBoqImportWorker(fastify.db, manager);
    registerProgrammeImportWorker(fastify.db, manager);
    registerDwgTakeoffWorker(fastify.db, manager);
    registerPdfTakeoffWorker(fastify.db, manager, (payload) => fastify.realtime.publish(payload));
    registerProjectFileImportWorker(fastify.db, manager);
    registerProgressRecomputeWorker(fastify.db, manager);
    registerPandaAiPeriodicScheduler(fastify.db, manager, fastify.log);
    registerNotificationEmailWorker(fastify.db, manager);
    registerNotificationPushWorker(fastify.db, manager);
    registerChatEmailWorker(fastify.db, manager);
    registerInvoiceOverdueWorker(fastify.db, manager);
    registerInvoiceEmailWorker(fastify.db, manager);
    registerPermitExpiryWorker(fastify.db, manager);
    registerComplianceExpiryWorker(fastify.db, manager);
    registerKeyDateReminderWorker(fastify.db, manager);
    registerOrphanFileWorker(fastify.db, manager, fastify.log);
    registerLifecycleEmailWorker(fastify.db, manager);
    registerDecisionChasingWorker(fastify.db, manager, fastify.log);
    registerWeatherImpactWorker(fastify.db, manager, fastify.log);
    registerWeeklyUpdateDraftWorker(fastify.db, manager, fastify.log);
    registerDailyLogReportScheduleWorker(fastify.db, manager, fastify.log);
    registerActivityProgressWorker(fastify.db, manager);
    registerPossibleDelaysWorker(fastify.db, manager);
    registerDailyDigestWorker(fastify.db, manager, fastify.log);
    registerMessagingWorker(fastify.db, manager, fastify.log);
    manager.startWorkers();
  }

  fastify.decorate("queue", manager);

  fastify.addHook("onClose", async () => {
    await manager.close();
  });

  fastify.log.info({ mode: manager.mode, runWorkers }, "Queue manager ready");
};

export default fp(queuePlugin, { name: "queue", dependencies: ["database"] });
