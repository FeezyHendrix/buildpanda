export const depositBody = {
  type: "object",
  required: ["amount"],
  additionalProperties: false,
  properties: {
    proofFileId: { type: ["string", "null"], minLength: 1, maxLength: 100 },
    amount: { type: "number", exclusiveMinimum: 0 },
    description: { type: "string", minLength: 1, maxLength: 200 },
    entryDate: { type: "string", minLength: 1, maxLength: 30 },
  },
} as const;

export const cashFlowBody = {
  type: "object",
  required: ["category", "amount"],
  additionalProperties: false,
  properties: {
    category: { type: "string", enum: ["valuation", "milestone_payment", "claims_payment"] },
    amount: { type: "number", exclusiveMinimum: 0 },
    isCredit: { type: "boolean" },
    description: { type: "string", minLength: 1, maxLength: 500 },
    entryDate: { type: "string", minLength: 1, maxLength: 30 },
  },
} as const;

