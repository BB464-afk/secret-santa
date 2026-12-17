"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  History,
  Search,
  X,
} from "lucide-react";
import type {
  Employee,
  EmployeeResponse,
  ResponseHistoryEntry,
} from "@/lib/types";
import { CopyButton } from "@/components/ui/CopyButton";

export interface JoinedResponseRow {
  employee: Employee;
  response: EmployeeResponse | null;
  responseStatus: "Pending" | "Submitted" | "Updated";
  availabilityStatus: "Available" | "Unavailable" | "Not responded";
  assignmentStatus: "Assigned" | "Unassigned" | "Needs Review";
}

interface ResponsesSectionProps {
  rows: JoinedResponseRow[];
  departments: string[];
  onAcknowledgeReview: (responseId: string) => Promise<void>;
}

function formatShortDate(iso: string | undefined): string {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ResponsesSection({
  rows,
  departments,
  onAcknowledgeReview,
}: ResponsesSectionProps) {
  const [search, setSearch] = useState("");
  const [availFilter, setAvailFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [assignFilter, setAssignFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");

  const [detailRow, setDetailRow] = useState<JoinedResponseRow | null>(null);
  const [history, setHistory] = useState<ResponseHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (
        q &&
        !row.employee.name.toLowerCase().includes(q) &&
        !row.employee.email.toLowerCase().includes(q) &&
        !(row.employee.department || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (availFilter !== "all" && row.availabilityStatus !== availFilter) {
        return false;
      }
      if (statusFilter !== "all" && row.responseStatus !== statusFilter) {
        return false;
      }
      if (assignFilter !== "all" && row.assignmentStatus !== assignFilter) {
        return false;
      }
      if (
        deptFilter !== "all" &&
        (row.employee.department || "Unassigned") !== deptFilter
      ) {
        return false;
      }
      return true;
    });
  }, [rows, search, availFilter, statusFilter, assignFilter, deptFilter]);

  const pendingEmailsText = useMemo(
    () =>
      rows
        .filter(
          (r) =>
            r.employee.active &&
            r.employee.invited &&
            r.responseStatus === "Pending"
        )
        .map((r) => r.employee.email)
        .join(", "),
    [rows]
  );

  const openDetail = async (row: JoinedResponseRow) => {
    setDetailRow(row);
    setHistory([]);
    if (!row.response) return;
    setLoadingHistory(true);
    try {
      const res = await fetch(
        `/api/admin/responses?historyFor=${encodeURIComponent(row.employee.id)}`
      );
      const data = await res.json().catch(() => ({}));
      setHistory(data.history || []);
    } finally {
      setLoadingHistory(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#123C2D]">
            Employee Responses
          </h1>
          <p className="text-sm text-[#10221C]/70">
            Track availability, wishlists, revision history, and pending
            reminder recipients.
          </p>
        </div>

        {pendingEmailsText && (
          <CopyButton
            text={pendingEmailsText}
            label="Copy Pending Employee Emails"
            copiedLabel="Copied Pending Emails"
          />
        )}
      </div>

      {/* Filters */}
      <search className="grid gap-3 rounded-2xl border border-[#D4AF37]/30 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <label htmlFor="resp-search" className="visually-hidden">
            Search responses
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#10221C]/45"
            aria-hidden="true"
          />
          <input
            id="resp-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          aria-label="Filter by availability"
          value={availFilter}
          onChange={(e) => setAvailFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Availability</option>
          <option value="Available">Available</option>
          <option value="Unavailable">Unavailable</option>
          <option value="Not responded">Not responded</option>
        </select>

        <select
          aria-label="Filter by response status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Response Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Submitted">Submitted</option>
          <option value="Updated">Updated</option>
        </select>

        <select
          aria-label="Filter by assignment status"
          value={assignFilter}
          onChange={(e) => setAssignFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Assignment Statuses</option>
          <option value="Assigned">Assigned</option>
          <option value="Unassigned">Unassigned</option>
          <option value="Needs Review">Needs Review</option>
        </select>

        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </search>

      {/* Table */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="resp-table-caption"
        className="table-wrapper rounded-2xl border border-[#D4AF37]/30 bg-white shadow-sm"
      >
        <table className="w-full text-left text-xs sm:text-sm">
          <caption id="resp-table-caption" className="visually-hidden">
            Employee Secret Santa Responses
          </caption>
          <thead className="border-b border-[#123C2D]/15 bg-[#FFF8ED] text-xs font-bold uppercase tracking-wider text-[#123C2D]">
            <tr>
              <th scope="col" className="px-3.5 py-3">Employee</th>
              <th scope="col" className="px-3.5 py-3">Department</th>
              <th scope="col" className="px-3.5 py-3">Response</th>
              <th scope="col" className="px-3.5 py-3">Availability</th>
              <th scope="col" className="px-3.5 py-3">Categories</th>
              <th scope="col" className="px-3.5 py-3">Notes</th>
              <th scope="col" className="px-3.5 py-3">Links</th>
              <th scope="col" className="px-3.5 py-3">Updated</th>
              <th scope="col" className="px-3.5 py-3">Assignment</th>
              <th scope="col" className="px-3.5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#123C2D]/10">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-[#10221C]/60">
                  No responses match the selected filters.
                </td>
              </tr>
            ) : (
              filtered.map((row) => {
                const resp = row.response;
                return (
                  <tr key={row.employee.id} className="hover:bg-[#FFF8ED]/60">
                    <th scope="row" className="px-3.5 py-3 font-medium">
                      <span className="block font-semibold text-[#123C2D]">
                        {row.employee.name}
                      </span>
                      <span className="block text-xs font-normal text-[#10221C]/65">
                        {row.employee.email}
                      </span>
                    </th>
                    <td className="px-3.5 py-3 text-xs">
                      {row.employee.department || "-"}
                    </td>
                    <td className="px-3.5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.responseStatus === "Pending"
                            ? "bg-amber-100 text-amber-900"
                            : row.responseStatus === "Updated"
                            ? "bg-[#D4AF37]/25 text-[#7A5E08]"
                            : "bg-[#123C2D]/10 text-[#123C2D]"
                        }`}
                      >
                        {row.responseStatus}
                      </span>
                    </td>
                    <td className="px-3.5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.availabilityStatus === "Available"
                            ? "bg-[#123C2D] text-[#FFF8ED]"
                            : row.availabilityStatus === "Unavailable"
                            ? "bg-[#A61B29]/15 text-[#A61B29]"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {row.availabilityStatus}
                      </span>
                    </td>
                    <td className="max-w-[180px] truncate px-3.5 py-3 text-xs">
                      {resp?.categoryNames?.length
                        ? `${resp.categoryNames.length} selected`
                        : "-"}
                    </td>
                    <td className="max-w-[160px] truncate px-3.5 py-3 text-xs">
                      {resp?.notes ? resp.notes : "-"}
                    </td>
                    <td className="px-3.5 py-3 text-xs tabular-nums">
                      {resp?.wishlistLinks?.length || 0}
                    </td>
                    <td className="px-3.5 py-3 text-xs text-[#10221C]/70">
                      {formatShortDate(resp?.updatedAt)}
                    </td>
                    <td className="px-3.5 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.assignmentStatus === "Needs Review"
                            ? "bg-[#A61B29] text-white"
                            : row.assignmentStatus === "Assigned"
                            ? "bg-[#123C2D]/10 text-[#123C2D]"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {row.assignmentStatus}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(row)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#123C2D]/20 px-2.5 py-1 text-xs font-semibold text-[#123C2D] hover:bg-[#123C2D]/5"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Response Detail Slide-Over Drawer */}
      {detailRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setDetailRow(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="resp-drawer-title"
            className="h-full w-full max-w-lg overflow-y-auto bg-[#FFF8ED] p-6 text-[#10221C] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#123C2D]/15 pb-4">
              <div>
                <h2
                  id="resp-drawer-title"
                  className="font-display text-xl font-bold text-[#123C2D]"
                >
                  {detailRow.employee.name}
                </h2>
                <p className="text-xs text-[#10221C]/70">
                  {detailRow.employee.email}
                  {detailRow.employee.department
                    ? ` · ${detailRow.employee.department}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                aria-label="Close response details"
                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg hover:bg-[#123C2D]/10"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {!detailRow.response ? (
              <div className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
                This employee has not submitted their Secret Santa response yet.
              </div>
            ) : (
              <div className="mt-5 space-y-5 text-sm">
                {detailRow.response.needsOrganizerReview && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#A61B29]/30 bg-[#A61B29]/10 p-3.5 text-xs">
                    <span className="font-semibold text-[#A61B29]">
                      Flagged for review ({detailRow.response.reviewReason})
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await onAcknowledgeReview(detailRow.response!.id);
                        setDetailRow(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#123C2D] px-3 py-1.5 font-semibold text-[#FFF8ED]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Acknowledge
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 rounded-xl bg-white p-4 text-xs">
                  <div>
                    <span className="text-[#10221C]/60">Availability</span>
                    <p className="mt-0.5 font-bold text-[#123C2D]">
                      {detailRow.availabilityStatus}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#10221C]/60">Revision</span>
                    <p className="mt-0.5 font-bold">
                      #{detailRow.response.revision}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#10221C]/60">Submitted</span>
                    <p className="mt-0.5">
                      {formatShortDate(detailRow.response.submittedAt)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#10221C]/60">Last Updated</span>
                    <p className="mt-0.5">
                      {formatShortDate(detailRow.response.updatedAt)}
                    </p>
                  </div>
                </div>

                {detailRow.response.categoryNames.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                      Selected Gift Categories
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {detailRow.response.categoryNames.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full border border-[#D4AF37]/50 bg-white px-3 py-1 text-xs font-semibold text-[#123C2D]"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                    Additional Note for Santa
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-white p-3.5 text-sm">
                    {detailRow.response.notes || "No note provided."}
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                    Wishlist Links
                  </h3>
                  {detailRow.response.wishlistLinks.length === 0 ? (
                    <p className="mt-1 text-xs text-[#10221C]/65">
                      No product links provided.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {detailRow.response.wishlistLinks.map((link, idx) => (
                        <li key={idx}>
                          <a
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-[#123C2D]/15 bg-white px-3 py-2 text-xs font-semibold text-[#123C2D] hover:border-[#D4AF37]"
                          >
                            <span className="break-all">
                              {link.title || link.url}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Revision History */}
                <div className="border-t border-[#123C2D]/15 pt-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123C2D]/70">
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Revision History</span>
                  </h3>
                  {loadingHistory ? (
                    <p className="mt-2 text-xs text-[#10221C]/60">
                      Loading revision history...
                    </p>
                  ) : history.length === 0 ? (
                    <p className="mt-2 text-xs text-[#10221C]/60">
                      Single revision recorded.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {history.map((h) => (
                        <li
                          key={h.id}
                          className="rounded-xl border border-[#123C2D]/10 bg-white p-3 text-xs"
                        >
                          <div className="flex items-center justify-between font-semibold text-[#123C2D]">
                            <span>
                              Rev #{h.revision} · {h.availability}
                            </span>
                            <span className="font-normal text-[#10221C]/60">
                              {formatShortDate(h.changedAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-[#10221C]/75">
                            {h.changeSummary}
                            {h.categoryNames.length > 0
                              ? ` (${h.categoryNames.length} categories)`
                              : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
