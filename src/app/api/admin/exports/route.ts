import { NextResponse } from "next/server";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import { getRepository } from "@/lib/db";
import {
  buildExportFilename,
  generateCsvReport,
  generateExcelReport,
  type ReportKind,
} from "@/lib/export-service";
import { checkRateLimit } from "@/lib/rate-limit";

const VALID_KINDS = new Set<ReportKind>([
  "participation",
  "preferences",
  "assignments",
  "pending",
  "consolidated",
]);

export async function GET(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const limit = checkRateLimit(`export:${admin.uid}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Export rate limit reached. Try again shortly.", code: "RATE_LIMITED" },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const kind = (searchParams.get("kind") || "consolidated") as ReportKind;
    const format = (searchParams.get("format") || "xlsx").toLowerCase();

    if (!VALID_KINDS.has(kind)) {
      return NextResponse.json(
        { error: "Invalid report kind.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    if (format !== "xlsx" && format !== "csv") {
      return NextResponse.json(
        { error: "Format must be xlsx or csv.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    if (kind === "consolidated" && format === "csv") {
      return NextResponse.json(
        {
          error:
            "Consolidated multi-sheet report is available in Excel (.xlsx) format.",
          code: "BAD_REQUEST",
        },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const [event, employees, responses, assignments] = await Promise.all([
      repo.getEventConfig(),
      repo.listEmployees(),
      repo.listAllResponses(),
      repo.listAssignments(),
    ]);

    const dataset = { event, employees, responses, assignments };
    const filename = buildExportFilename(
      event.name,
      kind,
      format as "xlsx" | "csv"
    );

    if (format === "csv") {
      const csv = generateCsvReport(
        dataset,
        kind as Exclude<ReportKind, "consolidated">
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const xlsxBuffer = await generateExcelReport(dataset, kind);
    return new NextResponse(new Uint8Array(xlsxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
