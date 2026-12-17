"use client";

import { useMemo, useState } from "react";
import { History, Search, Shield } from "lucide-react";
import type { AssignmentHistoryEntry, AuditLogEntry } from "@/lib/types";

interface AuditHistorySectionProps {
  auditLogs: AuditLogEntry[];
  assignmentHistory: AssignmentHistoryEntry[];
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "medium",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AuditHistorySection({
  auditLogs,
  assignmentHistory,
}: AuditHistorySectionProps) {
  const [tab, setTab] = useState<"audit" | "assignments">("audit");
  const [search, setSearch] = useState("");

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter(
      (l) =>
        !q ||
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q)
    );
  }, [auditLogs, search]);

  const filteredAssignHist = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignmentHistory.filter(
      (h) =>
        !q ||
        h.action.toLowerCase().includes(q) ||
        h.giverEmail.toLowerCase().includes(q) ||
        (h.reason || "").toLowerCase().includes(q)
    );
  }, [assignmentHistory, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#123C2D]">
          Audit History
        </h1>
        <p className="text-sm text-[#10221C]/70">
          Immutable log of administrative actions, response changes, and
          assignment events.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#123C2D]/20 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("audit")}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
              tab === "audit"
                ? "bg-[#123C2D] text-[#FFF8ED]"
                : "text-[#10221C]/75"
            }`}
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>System Audit Logs ({auditLogs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("assignments")}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold ${
              tab === "assignments"
                ? "bg-[#123C2D] text-[#FFF8ED]"
                : "text-[#10221C]/75"
            }`}
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Assignment History ({assignmentHistory.length})</span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <label htmlFor="audit-search" className="visually-hidden">
            Filter audit logs
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#10221C]/45"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by actor, action..."
            className="min-h-[40px] w-full rounded-xl border border-[#123C2D]/20 bg-white pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Audit timeline"
        className="table-wrapper rounded-2xl border border-[#D4AF37]/30 bg-white shadow-sm"
      >
        {tab === "audit" ? (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#123C2D]/15 bg-[#FFF8ED] font-bold uppercase tracking-wider text-[#123C2D]">
              <tr>
                <th scope="col" className="px-4 py-3">Timestamp (IST)</th>
                <th scope="col" className="px-4 py-3">Actor</th>
                <th scope="col" className="px-4 py-3">Action</th>
                <th scope="col" className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123C2D]/10">
              {filteredAudit.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[#10221C]/60">
                    No audit entries found.
                  </td>
                </tr>
              ) : (
                filteredAudit.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FFF8ED]/50">
                    <td className="whitespace-nowrap px-4 py-3 text-[#10221C]/70">
                      {formatDate(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {log.actorEmail}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-[#123C2D]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3">{log.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#123C2D]/15 bg-[#FFF8ED] font-bold uppercase tracking-wider text-[#123C2D]">
              <tr>
                <th scope="col" className="px-4 py-3">Timestamp (IST)</th>
                <th scope="col" className="px-4 py-3">Giver Email</th>
                <th scope="col" className="px-4 py-3">Action</th>
                <th scope="col" className="px-4 py-3">Performed By</th>
                <th scope="col" className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123C2D]/10">
              {filteredAssignHist.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#10221C]/60">
                    No assignment history recorded yet.
                  </td>
                </tr>
              ) : (
                filteredAssignHist.map((h) => (
                  <tr key={h.id} className="hover:bg-[#FFF8ED]/50">
                    <td className="whitespace-nowrap px-4 py-3 text-[#10221C]/70">
                      {formatDate(h.performedAt)}
                    </td>
                    <td className="px-4 py-3 font-medium">{h.giverEmail}</td>
                    <td className="px-4 py-3 font-mono text-[11px] font-semibold text-[#123C2D]">
                      {h.action}
                    </td>
                    <td className="px-4 py-3">{h.performedBy}</td>
                    <td className="px-4 py-3">{h.reason || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
