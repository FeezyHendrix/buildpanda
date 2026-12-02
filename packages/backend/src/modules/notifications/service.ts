import { NotFoundError } from "../../lib/errors.ts";
import { generateId } from "../../lib/ids.ts";
import type { QueueManager } from "../../lib/queue/index.ts";
import type { ListFilters, NotificationsRepository } from "./repository.ts";
import {
  NOTIFICATION_EMAIL_QUEUE,
  type NotificationEmailJobData,
} from "./email-job.ts";
import {
  NOTIFICATION_PUSH_QUEUE,
  isPushConfigured,
  type NotificationPushJobData,
} from "./push-job.ts";
import {
  NOTIFICATION_TYPES,
  type Notification,
  type NotificationPreference,
  type NotificationRow,
  type NotificationType,
} from "./types.ts";

export interface NotificationListResult {
  notifications: Notification[];
  unreadCount: number;
}

export interface NotifyInput {
  title: string;
  body: string;
  projectId?: string | null;
  ctaUrl?: string | null;
  /** The record this notification is about; resolved to a deep link per type. */
  entityId?: string | null;
  // "skip" creates the in-app notification without sending an email — used by
  // chat, where the email is deferred and only sent if the message stays unread.
  emailMode?: "send" | "skip";
}

export interface PreferencePatch {
  inAppEnabled?: boolean;
  emailEnabled?: boolean;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

function toNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    projectId: row.project_id,
    ctaUrl: row.cta_url ?? null,
    readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function notificationsService(
  repository: NotificationsRepository,
  queue?: Pick<QueueManager, "enqueue">,
) {
  return {
    async list(userId: string, filters: ListFilters): Promise<NotificationListResult> {
      const [rows, unread] = await Promise.all([
        repository.listForUser(userId, filters),
        repository.countUnread(userId),
      ]);
      return {
        notifications: rows.map(toNotification),
        unreadCount: unread,
      };
    },

    async markRead(userId: string, id: string): Promise<Notification> {
      const existing = await repository.findById(id, userId);
      if (!existing) throw new NotFoundError("Notification");
      if (!existing.read_at) {
        await repository.markRead(id, userId);
      }
      const updated = await repository.findById(id, userId);
      if (!updated) throw new NotFoundError("Notification");
      return toNotification(updated);
    },

    async markAllRead(userId: string): Promise<{ updated: number }> {
      const updated = await repository.markAllRead(userId);
      return { updated };
    },

    async notify(userId: string, type: NotificationType, input: NotifyInput): Promise<void> {
      const pref = await repository.findPreference(userId, type);
      const inAppOn = !pref || pref.in_app_enabled;
      const emailOn = !pref || pref.email_enabled;

      if (inAppOn) {
        await repository.create({
          id: generateId("ntf"),
          user_id: userId,
          type,
          title: input.title,
          body: input.body,
          project_id: input.projectId ?? null,
          cta_url: input.ctaUrl ?? null,
        });
      }

      if (emailOn && queue && input.emailMode !== "skip") {
        const jobData: NotificationEmailJobData = {
          userId,
          type,
          title: input.title,
          body: input.body,
          projectId: input.projectId ?? null,
          ctaUrl: input.ctaUrl ?? null,
          entityId: input.entityId ?? null,
        };
        await queue
          .enqueue(NOTIFICATION_EMAIL_QUEUE, "send", jobData)
          .catch(() => undefined);

        // Web push rides the same fan-out as email: preferences have no push
        // channel, so the email preference gates both, and "skip" (deferred
        // chat email) suppresses both. No-op when VAPID keys are unset.
        if (isPushConfigured()) {
          const pushData: NotificationPushJobData = jobData;
          await queue
            .enqueue(NOTIFICATION_PUSH_QUEUE, "send", pushData)
            .catch(() => undefined);
        }
      }
    },

    async getPreferences(userId: string): Promise<NotificationPreference[]> {
      const rows = await repository.listPreferences(userId);
      const byType = new Map(rows.map((r) => [r.type, r]));
      return NOTIFICATION_TYPES.map((t) => {
        const row = byType.get(t.type);
        return {
          type: t.type,
          label: t.label,
          group: t.group,
          inAppEnabled: row ? row.in_app_enabled : true,
          emailEnabled: row ? row.email_enabled : true,
        };
      });
    },

    async setPreference(
      userId: string,
      type: NotificationType,
      patch: PreferencePatch,
    ): Promise<NotificationPreference> {
      const existing = await repository.findPreference(userId, type);
      const inAppEnabled = patch.inAppEnabled ?? existing?.in_app_enabled ?? true;
      const emailEnabled = patch.emailEnabled ?? existing?.email_enabled ?? true;
      await repository.upsertPreference({
        id: existing?.id ?? generateId("np"),
        user_id: userId,
        type,
        in_app_enabled: inAppEnabled,
        email_enabled: emailEnabled,
      });
      const meta = NOTIFICATION_TYPES.find((t) => t.type === type);
      if (!meta) throw new NotFoundError("Notification type");
      return { type, label: meta.label, group: meta.group, inAppEnabled, emailEnabled };
    },

    async subscribePush(
      userId: string,
      input: PushSubscriptionInput,
      userAgent: string | null,
    ): Promise<void> {
      await repository.upsertPushSubscription({
        id: generateId("psub"),
        user_id: userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        user_agent: userAgent,
      });
    },

    async unsubscribePush(userId: string, endpoint: string): Promise<void> {
      await repository.deletePushSubscription(userId, endpoint);
    },
  };
}

export type NotificationsService = ReturnType<typeof notificationsService>;
