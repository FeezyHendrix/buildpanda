import type { Knex } from "knex";
import type { FastifyBaseLogger } from "fastify";
import { config } from "../../config/index.ts";
import { sendEmail } from "../../lib/mail.ts";
import type { QueueManager } from "../../lib/queue/index.ts";
import { filesRepository } from "../files/repository.ts";
import { filesService } from "../files/service.ts";
import { periodReportService } from "../daily-logs/period-report.ts";
import { dailyReportService } from "../daily-logs/report.ts";
import { buildDailyLogsService } from "../daily-logs/wiring.ts";
import { reportDeliveryService } from "./delivery.ts";
import { reportScheduleRepository } from "./repository.ts";
import { reportScheduleService } from "./service.ts";
import type { ReportBuilders } from "./types.ts";
import { siteNow } from "./window.ts";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function reportBuilders(db: Knex, queue?: Pick<QueueManager, "enqueue">): ReportBuilders {
  const logs = buildDailyLogsService(db, queue);
  const daily = dailyReportService(db, { logs, files: filesService(filesRepository(db)) });
  const period = periodReportService(db, { logs });
  return {
    listDays: (projectId, from, to) => logs.listDays(projectId, from, to),
    dailyPdf: async (projectId, date) => {
      const report = await daily.build(projectId, date);
      return { content: report.pdf, name: report.fileName, mimeType: "application/pdf" };
    },
    // The window decides the range; "weekly" only fills the calendar-period argument it overrides.
    periodDocx: async (projectId, window, actor) => {
      const report = await period.build(projectId, "weekly", window.to, actor ?? undefined, window);
      return { content: report.docx, name: report.fileName, mimeType: DOCX_MIME };
    },
    sendEmail: (options) => sendEmail(options),
  };
}

export function buildReportSchedule(db: Knex, log: FastifyBaseLogger, queue?: Pick<QueueManager, "enqueue">) {
  const repo = reportScheduleRepository(db);
  const today = () => siteNow(new Date(), config.timezone).date;
  return {
    schedules: reportScheduleService(repo, { today }),
    deliveries: reportDeliveryService(repo, reportBuilders(db, queue), {
      appUrl: config.mail.appUrl,
      timeZone: config.timezone,
      now: () => new Date(),
      log,
    }),
  };
}
