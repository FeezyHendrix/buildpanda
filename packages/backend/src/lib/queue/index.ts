import type { QueueWorkerOptions } from "./types.ts";
import { Queue, Worker, type Job } from "bullmq";
import IORedis, { type Redis } from "ioredis";
import type { FastifyBaseLogger } from "fastify";
import { captureBug } from "../sentry.ts";
import { runWithLlmContext } from "../llm-context.ts";

export type JobProcessor<TData = unknown> = (data: TData) => Promise<void>;

export type QueueMode = "redis" | "inline";

function orgIdFromJobData(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const record = data as Record<string, unknown>;
  const candidate = record["orgId"] ?? record["organizationId"] ?? record["org_id"];
  return typeof candidate === "string" ? candidate : undefined;
}

const DEFAULT_JOB_OPTS = {
  attempts: 3,
  backoff: { type: "exponential", delay: 2_000 },
  removeOnComplete: 100,
  removeOnFail: 500,
} as const;

/**
 * QueueManager wraps BullMQ so the rest of the app never imports bullmq
 * directly. When REDIS_URL is configured it uses a real Redis-backed queue and
 * spawns workers; when it is absent it falls back to an inline executor that
 * still runs the *real* processor out-of-band (deferred via setImmediate) so
 * background work happens for real in environments without Redis — it is a
 * degraded transport, never a stub.
 */
export class QueueManager {
  private readonly connection: Redis | null;
  private readonly queues = new Map<string, Queue>();
  private readonly workers = new Map<string, Worker>();
  private readonly workerOptions = new Map<string, QueueWorkerOptions>();
  private readonly processors = new Map<string, JobProcessor>();
  private readonly repeatTimers = new Set<ReturnType<typeof setInterval>>();
  private started = false;

  readonly mode: QueueMode;

  constructor(
    redisUrl: string | null,
    private readonly logger: FastifyBaseLogger,
  ) {
    if (redisUrl) {
      // maxRetriesPerRequest must be null for BullMQ's blocking commands.
      this.connection = new IORedis(redisUrl, {
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
      });
      this.connection.on("error", (err) => {
        this.logger.error({ err }, "Redis connection error");
      });
      this.mode = "redis";
    } else {
      this.connection = null;
      this.mode = "inline";
    }
  }

  /**
   * Register the processor for a queue. Must be called before startWorkers().
   */
  registerProcessor<TData>(
    queueName: string,
    processor: JobProcessor<TData>,
    options: QueueWorkerOptions = {},
  ): void {
    if (this.processors.has(queueName)) {
      throw new Error(`Processor already registered for queue "${queueName}"`);
    }
    this.processors.set(queueName, processor as JobProcessor);
    this.workerOptions.set(queueName, options);
  }

  /**
   * Spin up a Worker per registered processor. No-op in inline mode.
   */
  startWorkers(): void {
    if (this.started) return;
    this.started = true;
    if (!this.connection) return;

    for (const [queueName, processor] of this.processors) {
      if (this.workers.has(queueName)) continue;
      const worker = new Worker(
        queueName,
        async (job: Job) => {
          await runWithLlmContext(
            { orgId: orgIdFromJobData(job.data), jobId: job.id, source: "job" },
            () => processor(job.data),
          );
        },
        { connection: this.connection, concurrency: 2, ...this.workerOptions.get(queueName) },
      );
      worker.on("failed", (job, err) => {
        this.logger.error(
          { err, jobId: job?.id, queue: queueName },
          "Background job failed",
        );
        captureBug(err, {
          tags: { area: "background_job", queue: queueName },
          extra: { jobId: job?.id, attemptsMade: job?.attemptsMade },
        });
      });
      worker.on("completed", (job) => {
        this.logger.info(
          { jobId: job.id, queue: queueName },
          "Background job completed",
        );
      });
      this.workers.set(queueName, worker);
    }
  }

  private getQueue(queueName: string): Queue {
    if (!this.connection) {
      throw new Error("getQueue called without a Redis connection");
    }
    let queue = this.queues.get(queueName);
    if (!queue) {
      queue = new Queue(queueName, { connection: this.connection });
      this.queues.set(queueName, queue);
    }
    return queue;
  }

  /**
   * Enqueue a job. In redis mode it is persisted and picked up by a worker; in
   * inline mode it runs the processor out-of-band so the caller (e.g. an HTTP
   * handler) returns immediately while the work proceeds.
   */
  async enqueue<TData>(
    queueName: string,
    jobName: string,
    data: TData,
    opts?: { delayMs?: number; jobId?: string },
  ): Promise<void> {
    if (this.connection) {
      // A stable jobId lets a newer job replace a still-pending one (used to
      // coalesce chat-email reminders into one per channel/recipient window).
      if (opts?.jobId) {
        await this.getQueue(queueName).remove(opts.jobId).catch(() => undefined);
      }
      await this.getQueue(queueName).add(jobName, data, {
        ...DEFAULT_JOB_OPTS,
        ...(opts?.delayMs ? { delay: opts.delayMs } : {}),
        ...(opts?.jobId ? { jobId: opts.jobId } : {}),
      });
      return;
    }

    const processor = this.processors.get(queueName);
    if (!processor) {
      throw new Error(`No processor registered for queue "${queueName}"`);
    }
    const run = () => {
      void Promise.resolve(
        runWithLlmContext({ orgId: orgIdFromJobData(data), source: "job" }, () =>
          processor(data),
        ),
      ).catch((err) => {
        this.logger.error(
          { err, queue: queueName },
          "Inline background job failed",
        );
        captureBug(err, { tags: { area: "background_job", queue: queueName, mode: "inline" } });
      });
    };
    if (opts?.delayMs) {
      setTimeout(run, opts.delayMs);
    } else {
      setImmediate(run);
    }
  }

  /**
   * Register and start a repeating background job. In redis mode the job is
   * scheduled via BullMQ's repeat option; in inline mode a setInterval drives it.
   * Call before startWorkers() or after — either way is safe.
   */
  startRepeating<TData>(
    queueName: string,
    intervalMs: number,
    processor: JobProcessor<TData>,
    data: TData,
  ): void {
    this.processors.set(queueName, processor as JobProcessor);

    if (this.connection) {
      const worker = new Worker(
        queueName,
        async (job: Job) => {
          await processor(job.data as TData);
        },
        { connection: this.connection, concurrency: 1 },
      );
      worker.on("failed", (job, err) => {
        this.logger.error({ err, jobId: job?.id, queue: queueName }, "Repeating job failed");
        captureBug(err, {
          tags: { area: "background_job", queue: queueName, kind: "repeating" },
          extra: { jobId: job?.id },
        });
      });
      this.workers.set(queueName, worker);

      const queue = new Queue(queueName, { connection: this.connection });
      this.queues.set(queueName, queue);
      void queue.add(queueName, data, {
        repeat: { every: intervalMs },
        removeOnComplete: 10,
        removeOnFail: 50,
      });
    } else {
      this.repeatTimers.add(setInterval(() => {
        void (processor(data) as Promise<void>).catch((err) => {
          this.logger.error({ err, queue: queueName }, "Inline repeating job failed");
          captureBug(err, { tags: { area: "background_job", queue: queueName, kind: "repeating", mode: "inline" } });
        });
      }, intervalMs));
    }
  }

  /**
   * Gracefully drain workers, queues and the Redis connection.
   */
  async close(): Promise<void> {
    for (const timer of this.repeatTimers) clearInterval(timer);
    this.repeatTimers.clear();
    await Promise.all(
      [...this.workers.values()].map((worker) => worker.close()),
    );
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    if (this.connection) {
      await this.connection.quit();
    }
  }
}
