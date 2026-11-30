import { requireDateRange } from "./date-range.ts";
export interface RegisterQuery { page?: number; pageSize?: number; q?: string; search?: string; status?: string; issueFrom?: string; issueTo?: string; expectedFrom?: string; expectedTo?: string }
export function registerResult<T>(rows: T[], query: RegisterQuery, text: (row: T) => string, date?: (row: T) => string | null, status?: (row: T) => string) {
  requireDateRange(query.issueFrom ?? query.expectedFrom, query.issueTo ?? query.expectedTo);
  const term = (query.q ?? query.search ?? "").trim().toLowerCase(), from = query.issueFrom ?? query.expectedFrom, to = query.issueTo ?? query.expectedTo;
  const filtered = rows.filter((row) => (!term || text(row).toLowerCase().includes(term)) && (!query.status || status?.(row) === query.status) && (!from || Boolean(date?.(row) && date(row)! >= from)) && (!to || Boolean(date?.(row) && date(row)! <= to)));
  if (query.page === undefined) return filtered;
  const pageSize = Math.max(1, Math.min(100, query.pageSize ?? 10)), page = Math.max(1, query.page);
  return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
}
export const registerQuery = { type: "object", additionalProperties: false, properties: {
  q: { type: "string", maxLength: 200 }, search: { type: "string", maxLength: 200 }, status: { type: "string", maxLength: 50 },
  issueFrom: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, issueTo: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  expectedFrom: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, expectedTo: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
  page: { type: "integer", minimum: 1 }, pageSize: { type: "integer", minimum: 1, maximum: 100 },
} } as const;

export function pagedRegisterSchema(item: object) { return { anyOf: [{ type: "array", items: item }, { type: "object", properties: { items: { type: "array", items: item }, total: { type: "integer" }, page: { type: "integer" }, pageSize: { type: "integer" } } }] }; }
