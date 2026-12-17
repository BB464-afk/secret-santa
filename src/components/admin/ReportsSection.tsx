"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText, ShieldCheck } from "lucide-react";
import type { ReportKind } from "@/lib/export-service";
import { useToast } from "@/components/ui/ToastProvider";

interface ReportCardDef {
  kind: ReportKind;
  title: string;
  description: string;
  formats: Array<"xlsx" | "csv">;
}

const REPORTS: ReportCardDef[] = [
  {
    kind: "participation",
    title: "Report 1 · Employee Participation",
    description:
      "Employee name, email, department, availability, response status, submitted date, and updated date.",
    formats: ["xlsx", "csv"],
  },
  {
    kind: "preferences",
    title: "Report 2 · Gift Preferences",
    description:
      "Available employees with selected gift categories, notes for Santa, and product wishlist links.",
    formats: ["xlsx", "csv"],
  },
  {
    kind: "assignments",
    title: "Report 3 · Secret Santa Assignment Mapping",
    description:
      "Complete Secret Santa to recipient mapping, recipient wishlist details, method, override flags, and message status.",
    formats: ["xlsx", "csv"],
  },
  {
    kind: "pending",
    title: "Report 4 · Pending Employee Responses",
    description:
      "Active, invited employees who have not yet submitted their availability response.",
    formats: ["xlsx", "csv"],
  },
  {
    kind: "consolidated",
    title: "Report 5 · Consolidated Excel Workbook",
    description:
      "All four Secret Santa reports organized into separate styled worksheets inside one .xlsx workbook.",
    formats: ["xlsx"],
  },
];

export function ReportsSection() {
  const { showToast } = useToast();
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const triggerDownload = async (kind: ReportKind, format: "xlsx" | "csv") => {
    const key = `${kind}-${format}`;
    setDownloadingKey(key);
    try {
      const res = await fetch(
        `/api/admin/exports?kind=${encodeURIComponent(kind)}&format=${encodeURIComponent(format)}`
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast({
          variant: "error",
          title: "Export failed",
          description: data.error || "Unable to generate report.",
        });
        return;
      }

      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `hb-secret-santa-${kind}.${format}`;

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      showToast({
        variant: "success",
        title: "Report downloaded",
        description: filename,
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#123C2D]">
          Reports &amp; Exports
        </h1>
        <p className="text-sm text-[#10221C]/70">
          Download Super Admin-protected Excel (.xlsx) and CSV reports with
          IST timestamps and formula-injection sanitization.
        </p>
      </div>

      <div className="flex items-center gap-2.5 rounded-2xl border border-[#123C2D]/15 bg-white p-4 text-xs text-[#10221C]/80">
        <ShieldCheck className="h-5 w-5 shrink-0 text-[#123C2D]" aria-hidden="true" />
        <span>
          Every exported cell is automatically sanitized against spreadsheet
          formula injection, and all downloads require verified Super Admin
          session authorization.
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map((rep) => (
          <article
            key={rep.kind}
            className="flex flex-col justify-between rounded-2xl border border-[#D4AF37]/35 bg-white p-5 shadow-sm"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-[#123C2D]">
                {rep.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#10221C]/75">
                {rep.description}
              </p>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {rep.formats.map((fmt) => {
                const key = `${rep.kind}-${fmt}`;
                const busy = downloadingKey === key;
                return (
                  <button
                    key={fmt}
                    type="button"
                    disabled={Boolean(downloadingKey)}
                    onClick={() => triggerDownload(rep.kind, fmt)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      fmt === "xlsx"
                        ? "bg-[#123C2D] text-[#FFF8ED] hover:bg-[#10221C]"
                        : "border border-[#123C2D]/25 bg-[#FFF8ED] text-[#123C2D] hover:bg-[#D4AF37]/15"
                    }`}
                  >
                    {fmt === "xlsx" ? (
                      <FileSpreadsheet className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                    ) : (
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    )}
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {busy ? "Generating..." : `Download ${fmt.toUpperCase()}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
