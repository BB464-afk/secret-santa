import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireSuperAdmin } from "@/lib/auth-server";
import {
  generateSampleImportCsv,
  parseEmployeeImportBuffer,
} from "@/lib/csv-import";
import { getRepository } from "@/lib/db";
import { employeeCreateSchema } from "@/lib/validation";

const commitSchema = z.object({
  rows: z.array(employeeCreateSchema).min(1).max(2000),
});

export async function GET() {
  try {
    await requireSuperAdmin();
    const csv = generateSampleImportCsv();
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="hb-secret-santa-2026-employee-template.csv"',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireSuperAdmin();
    const contentType = request.headers.get("content-type") || "";
    const repo = getRepository();

    if (contentType.includes("application/json")) {
      const body = await request.json().catch(() => null);
      const parsed = commitSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error:
              parsed.error.issues[0]?.message ||
              "No valid employee records to import.",
            code: "VALIDATION_ERROR",
          },
          { status: 400 }
        );
      }

      const result = await repo.importEmployeesBatch({
        rows: parsed.data.rows,
        actor: { email: admin.email, uid: admin.uid, role: admin.role },
      });
      return NextResponse.json(result, { status: 201 });
    }

    // Multipart form upload for previewing CSV / XLSX
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a CSV or Excel (.xlsx) file.", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File size exceeds 5 MB limit.", code: "PAYLOAD_TOO_LARGE" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const existingEmployees = await repo.listEmployees();
    const preview = await parseEmployeeImportBuffer({
      buffer,
      filename: file.name,
      existingEmployees,
    });

    return NextResponse.json({ preview });
  } catch (err) {
    return handleApiError(err);
  }
}
