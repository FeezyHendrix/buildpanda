import { DELIVERY_STATUSES, DELIVERY_TRIGGERS, REPORT_FREQUENCIES } from "./types.ts";
import { MAX_EXTERNAL_EMAILS } from "./service.ts";

const weekdays = { type: "array", maxItems: 7, items: { type: "integer", minimum: 1, maximum: 7 } } as const;
const ids = { type: "array", maxItems: 200, items: { type: "string", minLength: 1, maxLength: 100 } } as const;
const dateOrNull = { type: ["string", "null"] } as const;

export const projectParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string" } },
  additionalProperties: false,
} as const;

export const saveBody = {
  type: "object",
  required: ["frequency", "sendWeekdays", "siteWeekdays", "sendHour", "contributorIds", "recipientIds", "externalEmails"],
  additionalProperties: false,
  properties: {
    frequency: { type: "string", enum: REPORT_FREQUENCIES },
    sendWeekdays: weekdays,
    siteWeekdays: weekdays,
    sendHour: { type: "integer", minimum: 0, maximum: 23 },
    contributorIds: ids,
    recipientIds: ids,
    externalEmails: {
      type: "array",
      maxItems: MAX_EXTERNAL_EMAILS,
      items: { type: "string", maxLength: 320, pattern: "^\\s*[^@\\s]+@[^@\\s]+\\.[^@\\s]+\\s*$" },
    },
  },
} as const;

const missed = {
  type: "array",
  items: {
    type: "object",
    properties: { userId: { type: "string" }, name: { type: "string" }, dates: { type: "array", items: { type: "string" } } },
  },
} as const;

export const deliveryResponse = {
  type: "object",
  properties: {
    id: { type: "string" },
    rangeFrom: { type: "string" },
    rangeTo: { type: "string" },
    trigger: { type: "string", enum: DELIVERY_TRIGGERS },
    status: { type: "string", enum: DELIVERY_STATUSES },
    recipientCount: { type: "integer" },
    missed,
    daysLogged: { type: "integer" },
    sentAt: { type: "string" },
    sentByName: { type: ["string", "null"] },
  },
} as const;

export const viewResponse = {
  type: "object",
  properties: {
    schedule: {
      type: "object",
      properties: {
        frequency: { type: "string", enum: REPORT_FREQUENCIES },
        sendWeekdays: weekdays,
        siteWeekdays: weekdays,
        sendHour: { type: "integer" },
        startsOn: { type: "string" },
        contributorIds: { type: "array", items: { type: "string" } },
        recipientIds: { type: "array", items: { type: "string" } },
        externalEmails: { type: "array", items: { type: "string" } },
        lastSentFor: dateOrNull,
        lastSentAt: dateOrNull,
        updatedAt: dateOrNull,
        updatedByName: { type: ["string", "null"] },
      },
    },
    people: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userId: { type: "string" },
          name: { type: "string" },
          email: { type: "string" },
          inWorkspace: { type: "boolean" },
          onProject: { type: "boolean" },
        },
      },
    },
    deliveries: { type: "array", items: deliveryResponse },
  },
} as const;
