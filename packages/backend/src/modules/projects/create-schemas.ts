import { PROJECT_TEMPLATE_IDS } from "./templates.ts";
import { currencyCodeSchema } from "../../lib/currencies.ts";
export const createProjectBody = {
  type: "object",
  required: ["title", "projectType", "location", "details", "management"],
  additionalProperties: false,
  properties: {
    title: { type: "string", minLength: 1, maxLength: 200 },
    projectType: { type: "string", minLength: 1, maxLength: 100 },
    startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    endDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    phases: { type: "array", maxItems: 50, items: { type: "object", additionalProperties: false, required: ["name", "stages"], properties: {
      name: { type: "string", minLength: 1, maxLength: 80 }, sortOrder: { type: "integer", minimum: 0, maximum: 1000 },
      stages: { type: "array", maxItems: 100, items: { type: "object", additionalProperties: false, required: ["name"], properties: {
        name: { type: "string", minLength: 1, maxLength: 80 }, startDate: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, targetDate: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      } } },
    } } },
    templateId: { type: "string", enum: PROJECT_TEMPLATE_IDS },
    location: {
      type: "object",
      required: ["state", "city", "ownsLand"],
      additionalProperties: false,
      properties: {
        country: { type: "string", minLength: 1, maxLength: 100 },
        state: { type: "string", maxLength: 100 },
        city: { type: "string", minLength: 1, maxLength: 100 },
        ownsLand: { type: "boolean" },
      },
    },
    details: {
      type: "object",
      required: [
        "buildingType",
        "currency",
        "budgetMin",
        "budgetMax",
        "timeline",
        "fundingMethod",
      ],
      additionalProperties: false,
      properties: {
        buildingType: { type: "string", minLength: 1, maxLength: 100 },
        currency: currencyCodeSchema,
        budgetMin: { type: "number", minimum: 0 },
        budgetMax: { type: "number", minimum: 0 },
        timeline: { type: "string", minLength: 1, maxLength: 100 },
        fundingMethod: { type: "string", minLength: 1, maxLength: 100 },
      },
    },
    management: {
      type: "object",
      required: ["involvementLevel", "riskOptions"],
      additionalProperties: false,
      properties: {
        involvementLevel: { type: "string", minLength: 1, maxLength: 100 },
        riskOptions: {
          type: "array",
          items: { type: "string", minLength: 1, maxLength: 100 },
          maxItems: 20,
        },
      },
    },
  },
} as const;

export const updateBudgetBody = {
  type: "object",
  required: ["budgetMin", "budgetMax"],
  additionalProperties: false,
  properties: {
    budgetMin: { type: "number", minimum: 0 },
    budgetMax: { type: "number", minimum: 0 },
    currency: currencyCodeSchema,
  },
} as const;

export const listTemplatesResponse = {
  200: {
    type: "array",
    items: {
      type: "object",
      properties: {
        id: { type: "string" },
        projectType: { type: "string", enum: ["build", "renovate"] },
        name: { type: "string" },
        description: { type: "string" },
        stageCount: { type: "integer" },
        taskCount: { type: "integer" },
        totalWeeks: { type: "integer" }, minWeeks: { type: "integer" }, maxWeeks: { type: "integer" }, phaseCount: { type: "integer" },
        phases: { type: "array", items: { type: "object", properties: { name: { type: "string" }, sortOrder: { type: "integer" }, durationWeeks: { type: "integer" }, stages: { type: "array", items: { type: "object", properties: { name: { type: "string" }, durationWeeks: { type: "integer" } } } } } } },
        stages: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              durationWeeks: { type: "integer" },
              dateRange: { type: "string" },
            },
          },
        },
      },
    },
  },
} as const;

