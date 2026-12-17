"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, MailCheck, Search } from "lucide-react";
import type { EnrichedAssignment } from "./AssignmentsSection";
import { CopyButton } from "@/components/ui/CopyButton";
import { useToast } from "@/components/ui/ToastProvider";

interface MessageCenterSectionProps {
  assignments: EnrichedAssignment[];
  onRefresh: () => Promise<void>;
}

export function MessageCenterSection({
  assignments,
  onRefresh,
}: MessageCenterSectionProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (
        q &&
        !a.giverName.toLowerCase().includes(q) &&
        !a.giverEmail.toLowerCase().includes(q) &&
        !a.recipientName.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (statusFilter !== "all" && a.messageStatus !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [assignments, search, statusFilter]);

  const markStatus = async (
    id: string,
    action: "markCopied" | "markShared"
  ) => {
    const res = await fetch(`/api/admin/assignments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await onRefresh();
      if (action === "markShared") {
        showToast({
          variant: "success",
          title: "Marked as shared",
        });
      }
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#123C2D]">
          Message Center
        </h1>
        <p className="text-sm text-[#10221C]/70">
          Copy personalized Secret Santa messages one by one and explicitly mark
          them as shared once delivered.
        </p>
      </div>

      <search className="grid gap-3 rounded-2xl border border-[#D4AF37]/30 bg-white p-4 shadow-sm sm:grid-cols-2">
        <div className="relative">
          <label htmlFor="msg-search" className="visually-hidden">
            Search messages
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#10221C]/45"
            aria-hidden="true"
          />
          <input
            id="msg-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Secret Santa or recipient..."
            className="min-h-[42px] w-full rounded-xl border border-[#123C2D]/20 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          aria-label="Filter by message status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[42px] rounded-xl border border-[#123C2D]/20 bg-white px-3 text-sm"
        >
          <option value="all">All Message Statuses</option>
          <option value="NOT_COPIED">Not Copied</option>
          <option value="COPIED">Copied (Not Shared Yet)</option>
          <option value="MARKED_SHARED">Marked as Shared</option>
          <option value="REQUIRES_UPDATE">Requires Update</option>
        </select>
      </search>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#D4AF37]/30 bg-white p-8 text-center text-sm text-[#10221C]/65">
          No assignments match your message filter.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {filtered.map((a) => (
            <article
              key={a.id}
              className="flex flex-col justify-between rounded-2xl border border-[#D4AF37]/35 bg-white p-5 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#123C2D]/10 pb-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#123C2D]">
                      To: {a.giverName}
                    </h2>
                    <p className="text-xs text-[#10221C]/65">
                      {a.giverEmail} · Secret Santa for{" "}
                      <strong>{a.recipientName}</strong>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      a.messageStatus === "MARKED_SHARED"
                        ? "bg-[#123C2D] text-[#FFF8ED]"
                        : a.messageStatus === "REQUIRES_UPDATE"
                        ? "bg-[#A61B29] text-white"
                        : a.messageStatus === "COPIED"
                        ? "bg-[#D4AF37]/25 text-[#7A5E08]"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {a.messageStatus}
                  </span>
                </div>

                {a.messageStatus === "REQUIRES_UPDATE" && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#A61B29]/10 px-3 py-2 text-xs font-semibold text-[#A61B29]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Assignment or recipient wishlist updated — re-copy &amp;
                      share!
                    </span>
                  </div>
                )}

                <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#123C2D]/10 bg-[#FFF8ED]/70 p-3.5 font-sans text-xs leading-relaxed text-[#10221C]">
                  {a.personalizedMessage}
                </pre>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                <CopyButton
                  text={a.personalizedMessage}
                  label="Copy Message"
                  copiedLabel="Copied!"
                  ariaLabel={`Copy personalized message for ${a.giverName}`}
                  onCopied={() => markStatus(a.id, "markCopied")}
                />

                {a.messageStatus !== "MARKED_SHARED" && (
                  <button
                    type="button"
                    onClick={() => markStatus(a.id, "markShared")}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#123C2D] px-3 py-1.5 text-xs font-semibold text-[#FFF8ED] hover:bg-[#10221C]"
                  >
                    <MailCheck className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                    <span>Mark Message as Shared</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
