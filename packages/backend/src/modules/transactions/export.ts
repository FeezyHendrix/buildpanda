import type { Transaction } from "./types.ts";
import { csvEscape } from "./mappers.ts";
export function transactionsCsv(rows: Transaction[]) {
      const header = [
        "Date",
        "Title",
        "Category",
        "Stage",
        "Amount",
        "Vendor",
        "Reference",
        "Description",
        "Logged By",
        "Logged At",
      ];
      const body = rows.map((r) =>
        [
          r.transactedAt,
          r.title,
          r.categoryLabel,
          r.stageName ?? "",
          r.amount.toFixed(2),
          r.vendor ?? "",
          r.reference ?? "",
          r.description ?? "",
          r.createdByName ?? "",
          r.createdAt,
        ]
          .map(csvEscape)
          .join(","),
      );
      return [header.map(csvEscape).join(","), ...body].join("\n");
}
