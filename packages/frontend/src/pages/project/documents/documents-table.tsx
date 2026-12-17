import { useState } from "react";
import { Select } from "@/components/atoms/select";
import { cn } from "@/lib/utils";
import type { DocumentCategory, ProjectDocument } from "@/lib/project-types";
import { DocumentRow } from "./document-row";
import { DateFilterPopover } from "@/components/molecules/date-filter-popover";
import { ToolbarSearch } from "@/components/molecules/toolbar-search";

type StatusFilter = "all" | "Verified" | "Pending" | "Expired";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "Verified", label: "Verified" },
  { value: "Pending", label: "Pending" },
  { value: "Expired", label: "Expired" },
];

const PAGE_SIZE = 10;

export function DocumentsTable({
  documents,
  projectId,
  categories,
  canManage,
  emptyMessage = "No documents found.",
  onOpenDocument,
}: {
  documents: ProjectDocument[];
  projectId: string;
  categories: DocumentCategory[];
  canManage: boolean;
  emptyMessage?: string;
  /** Replaces the built-in viewer when a page opens documents elsewhere (Plans review). */
  onOpenDocument?: (doc: ProjectDocument) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const filtered = documents.filter((d) => {
    const needle = search.toLowerCase();
    const matchSearch = !search || d.fileName.toLowerCase().includes(needle) || (d.category ?? "").toLowerCase().includes(needle);
    const matchStatus = statusFilter === "all" || d.status === statusFilter;
    const matchFrom = !dateFrom || (d.uploadedAt ?? "") >= dateFrom;
    const matchTo = !dateTo || (d.uploadedAt ?? "") <= dateTo;
    return matchSearch && matchStatus && matchFrom && matchTo;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageDocs = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const showFrom = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const showTo = Math.min(currentPage * PAGE_SIZE, total);

  function buildPageNumbers(): (number | "…")[] {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const pages: (number | "…")[] = [1, 2, 3, 4];
    if (totalPages > 5) pages.push("…");
    pages.push(totalPages);
    return pages;
  }

  return (
    <div>
      {/* Search + filters */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ToolbarSearch
          value={search}
          onChange={(value) => { setSearch(value); setPage(1); }}
          placeholder="Search Documents"
        />

        <div className="flex flex-wrap items-center gap-2">
          {/* Date range */}
          <DateFilterPopover
            dateFrom={dateFrom}
            dateTo={dateTo}
            onApply={(from, to) => {
              setDateFrom(from);
              setDateTo(to);
              setPage(1);
            }}
          />

          {/* Status */}
          <Select
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(v) => { if (v) { setStatusFilter(v as StatusFilter); setPage(1); } }}
            placeholder="All Status"
            className="h-10 w-[140px]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden border border-[#EBEBEB] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead className="border-b border-[#EBEBEB] bg-[#FAFAFA]">
              <tr>
                <th className="px-6 py-3 text-xs font-semibold text-[#111827]">File Name</th>
                <th className="px-6 py-3 text-xs font-semibold text-[#111827]">Category</th>
                <th className="px-6 py-3 text-xs font-semibold text-[#111827]">Status</th>
                <th className="px-6 py-3 text-xs font-semibold text-[#111827]">Date Uploaded</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0]">
              {pageDocs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-sm text-[#9CA3AF]">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                pageDocs.map((doc) => (
                  <DocumentRow
                    key={doc.id}
                    doc={doc}
                    projectId={projectId}
                    categories={categories}
                    canManage={canManage}
                    onOpen={onOpenDocument}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs text-[#9CA3AF]">
          Showing {showFrom} to {showTo} of {total} Documents
        </p>

        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="flex size-8 items-center justify-center border border-[#EBEBEB] bg-white text-[#6B7280] hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
            {buildPageNumbers().map((p, i) =>
              p === "…" ? (
                <span key={`ellipsis-${i}`} className="flex size-8 items-center justify-center text-sm text-[#9CA3AF]">…</span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={cn(
                    "flex size-8 items-center justify-center border text-sm",
                    currentPage === p
                      ? "border-[#004DE7] bg-[#004DE7] font-semibold text-white"
                      : "border-[#EBEBEB] bg-white text-[#374151] hover:bg-[#F9FAFB]",
                  )}
                >
                  {p}
                </button>
              ),
            )}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="flex size-8 items-center justify-center border border-[#EBEBEB] bg-white text-[#6B7280] hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
